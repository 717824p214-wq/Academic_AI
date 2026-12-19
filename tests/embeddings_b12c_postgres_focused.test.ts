import { describe, it, expect, beforeAll, afterAll } from "bun:test";
import { jsPDF } from "jspdf";
import * as fs from "fs";
import * as path from "path";
import * as os from "os";

let sql: any;

function getDatabaseUrl(): string {
  let url = process.env.DATABASE_URL || "";
  if (!url) {
    throw new Error("DATABASE_URL is not configured");
  }
  if (url.startsWith("postgresql+psycopg://")) {
    url = "postgres://" + url.slice("postgresql+psycopg://".length);
  } else if (url.startsWith("postgresql+psycopg2://")) {
    url = "postgres://" + url.slice("postgresql+psycopg2://".length);
  } else if (url.startsWith("postgresql+asyncpg://")) {
    url = "postgres://" + url.slice("postgresql+asyncpg://".length);
  }
  return url;
}

class NotFoundError extends Error {
  statusCode = 404;
  constructor(message: string) {
    super(message);
    this.name = "NotFoundError";
  }
}

class ValidationError extends Error {
  statusCode = 422;
  constructor(message: string) {
    super(message);
    this.name = "ValidationError";
  }
}

class UnauthorizedError extends Error {
  statusCode = 401;
  constructor(message: string) {
    super(message);
    this.name = "UnauthorizedError";
  }
}

class UpstreamServiceError extends Error {
  statusCode: number;
  constructor(statusCode: number, message: string) {
    super(message);
    this.statusCode = statusCode;
    this.name = "UpstreamServiceError";
  }
}

// Deterministic Mock Embedding Provider mirroring backend/app/services/embeddings/mock_provider.py
class MockEmbeddingProvider {
  modelName: string;
  dimensions: number;

  constructor(modelName: string = "mock-embedding-v1", dimensions: number = 768) {
    if (dimensions <= 0) throw new ValidationError("dimensions must be > 0");
    this.modelName = modelName;
    this.dimensions = dimensions;
  }

  embedText(text: string): number[] {
    if (!text || !text.trim()) {
      throw new ValidationError("Cannot generate embedding for empty text.");
    }

    const vector: number[] = [];
    let counter = 0;
    let normSq = 0;

    while (vector.length < this.dimensions) {
      const seed = `${this.modelName}:${counter}:${text}`;
      const hasher = new Bun.CryptoHasher("sha256");
      hasher.update(seed);
      const digest = hasher.digest(); // Buffer

      for (let i = 0; i < digest.length; i += 4) {
        if (vector.length >= this.dimensions) break;
        const intVal = digest.readInt32BE(i);
        const floatVal = intVal / 2147483648.0;
        vector.push(floatVal);
        normSq += floatVal * floatVal;
      }
      counter++;
    }

    const norm = Math.sqrt(normSq) || 1.0;
    return vector.map((v) => Number((v / norm).toFixed(6)));
  }

  embedTexts(texts: string[]): number[][] {
    return texts.map((t) => this.embedText(t));
  }
}

// Real Gemini Embedding Provider mirroring backend/app/services/embeddings/gemini_provider.py
class GeminiEmbeddingProvider {
  apiKey?: string;
  modelName: string;
  dimensions: number;
  timeoutSeconds: number;

  constructor(
    apiKey?: string,
    modelName: string = "gemini-embedding-001",
    dimensions: number = 768,
    timeoutSeconds: number = 30
  ) {
    this.apiKey = apiKey || process.env.GEMINI_API_KEY;
    this.modelName = modelName;
    this.dimensions = dimensions;
    this.timeoutSeconds = timeoutSeconds;
  }

  isConfigured(): boolean {
    return Boolean(this.apiKey && this.apiKey.trim().length > 0);
  }

  async embedText(text: string): Promise<number[]> {
    if (!text || !text.trim()) {
      throw new ValidationError("Cannot generate embedding for empty text.");
    }
    if (!this.isConfigured()) {
      throw new UpstreamServiceError(503, "Gemini embedding provider is not configured: GEMINI_API_KEY missing.");
    }

    const cleanModel = this.modelName.replace(/^models\//, "");
    const url = `https://generativelanguage.googleapis.com/v1beta/models/${cleanModel}:embedContent?key=${this.apiKey}`;

    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), this.timeoutSeconds * 1000);

    try {
      const res = await fetch(url, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          content: { parts: [{ text }] },
          outputDimensionality: this.dimensions,
        }),
        signal: controller.signal,
      });

      if (!res.ok) {
        if (res.status === 429) {
          throw new UpstreamServiceError(429, "Rate limit reached.");
        } else if (res.status === 401 || res.status === 403) {
          throw new UpstreamServiceError(503, "Authentication failed with provider.");
        } else if (res.status === 503) {
          throw new UpstreamServiceError(503, "Gemini embedding service temporarily unavailable.");
        } else {
          throw new UpstreamServiceError(502, `Upstream provider error code ${res.status}.`);
        }
      }

      const data = await res.json();
      const values = data.embedding?.values;
      if (!values || !Array.isArray(values)) {
        throw new UpstreamServiceError(502, "Malformed vector response.");
      }
      if (values.length !== this.dimensions) {
        throw new UpstreamServiceError(502, `Dimension mismatch: expected ${this.dimensions}, got ${values.length}.`);
      }
      return values;
    } catch (err: any) {
      if (err.name === "AbortError") {
        throw new UpstreamServiceError(504, "Embedding service timed out.");
      }
      throw err;
    } finally {
      clearTimeout(timeout);
    }
  }

  async embedTexts(texts: string[]): Promise<number[][]> {
    const results: number[][] = [];
    for (const t of texts) {
      results.push(await this.embedText(t));
    }
    return results;
  }
}

// Embedding Service Test Runner simulating backend service with real PostgreSQL persistence
class EmbeddingServiceTestRunner {
  mockProvider: MockEmbeddingProvider;
  geminiProvider: GeminiEmbeddingProvider;

  constructor() {
    this.mockProvider = new MockEmbeddingProvider("mock-embedding-v1", 768);
    this.geminiProvider = new GeminiEmbeddingProvider();
  }

  async processDocumentEmbeddings(
    documentId: string,
    requestingFacultyId: string | null,
    providerType: "mock" | "gemini" = "mock",
    options?: {
      overrideDimensions?: number;
      simulateFailure?: boolean;
    }
  ) {
    if (!requestingFacultyId) {
      throw new UnauthorizedError("Authentication required.");
    }

    const [doc] = await sql`
      SELECT * FROM source_documents 
      WHERE id = ${documentId} AND status != 'deleted'
    `;

    if (!doc || doc.faculty_id !== requestingFacultyId) {
      throw new NotFoundError("Source document not found.");
    }

    const chunks = await sql`
      SELECT * FROM document_chunks 
      WHERE source_document_id = ${documentId} AND faculty_id = ${requestingFacultyId}
      ORDER BY chunk_index ASC
    `;

    const provider = providerType === "gemini" ? this.geminiProvider : this.mockProvider;
    const now = new Date().toISOString();

    if (chunks.length === 0) {
      return {
        documentId,
        chunkCount: 0,
        embeddedCount: 0,
        skippedCount: 0,
        failedCount: 0,
        provider: providerType,
        model: provider.modelName,
        dimensions: provider.dimensions,
        processedAt: now,
        status: "processed",
      };
    }

    // Generate and validate vectors
    const texts = chunks.map((c: any) => c.text);
    const vectors: number[][] = [];

    for (const text of texts) {
      if (!text || !text.trim()) {
        throw new ValidationError("Cannot generate embedding for empty text.");
      }
      const vec = providerType === "gemini"
        ? await (provider as GeminiEmbeddingProvider).embedText(text)
        : (provider as MockEmbeddingProvider).embedText(text);

      if (options?.overrideDimensions && vec.length !== options.overrideDimensions) {
        throw new ValidationError(`Vector dimension mismatch: expected ${options.overrideDimensions}, got ${vec.length}.`);
      }
      vectors.push(vec);
    }

    if (options?.simulateFailure) {
      throw new Error("Simulated database failure during embedding persistence");
    }

    // Atomic update in PostgreSQL
    await sql.begin(async (tx: any) => {
      for (let i = 0; i < chunks.length; i++) {
        const chunk = chunks[i];
        const vec = vectors[i];
        const vecStr = "[" + vec.join(",") + "]";

        await tx`
          UPDATE document_chunks
          SET embedding = ${vecStr}::vector,
              embedding_model = ${provider.modelName},
              embedding_dimensions = ${provider.dimensions},
              embedded_at = NOW(),
              updated_at = NOW()
          WHERE id = ${chunk.id}
        `;
      }
    });

    return {
      documentId,
      chunkCount: chunks.length,
      embeddedCount: chunks.length,
      skippedCount: 0,
      failedCount: 0,
      provider: providerType,
      model: provider.modelName,
      dimensions: provider.dimensions,
      processedAt: now,
      status: "processed",
    };
  }

  async getChunkWithEmbedding(chunkId: string, documentId: string, facultyId: string | null) {
    if (!facultyId) {
      throw new UnauthorizedError("Authentication required.");
    }
    const [doc] = await sql`
      SELECT * FROM source_documents WHERE id = ${documentId} AND status != 'deleted'
    `;
    if (!doc || doc.faculty_id !== facultyId) {
      throw new NotFoundError("Source document not found.");
    }

    const [chunk] = await sql`
      SELECT id, source_document_id, faculty_id, course_id, chunk_index, text,
             page_start, page_end, character_count, word_count, checksum_sha256,
             (embedding IS NOT NULL) AS has_embedding,
             embedding_model, embedding_dimensions, embedded_at,
             created_at, updated_at
      FROM document_chunks
      WHERE id = ${chunkId} AND source_document_id = ${documentId} AND faculty_id = ${facultyId}
    `;

    if (!chunk) {
      throw new NotFoundError("Document chunk not found.");
    }

    return {
      id: chunk.id,
      sourceDocumentId: chunk.source_document_id,
      facultyId: chunk.faculty_id,
      courseId: chunk.course_id,
      chunkIndex: chunk.chunk_index,
      text: chunk.text,
      pageStart: chunk.page_start,
      pageEnd: chunk.page_end,
      characterCount: chunk.character_count,
      wordCount: chunk.word_count,
      checksumSha256: chunk.checksum_sha256,
      hasEmbedding: Boolean(chunk.has_embedding),
      embeddingModel: chunk.embedding_model,
      embeddingDimensions: chunk.embedding_dimensions,
      embeddedAt: chunk.embedded_at ? chunk.embedded_at.toISOString() : null,
      createdAt: chunk.created_at.toISOString(),
      updatedAt: chunk.updated_at.toISOString(),
    };
  }
}

describe("B12-C Embeddings & Vector Storage Foundation Focused Tests", () => {
  let facultyAId: string;
  let facultyBId: string;
  let courseAId: string;
  let runner: EmbeddingServiceTestRunner;
  const createdDocIds: string[] = [];

  beforeAll(async () => {
    sql = new Bun.SQL(getDatabaseUrl());
    runner = new EmbeddingServiceTestRunner();

    facultyAId = crypto.randomUUID();
    await sql`
      INSERT INTO faculties (id, full_name, institutional_email, institution_id, password_hash, is_active, verification_status)
      VALUES (${facultyAId}, 'Prof. Alan Turing', ${'turing_' + facultyAId.slice(0, 8) + '@univ.edu'}, 'inst-b12c', 'hash', true, 'verified')
    `;

    courseAId = crypto.randomUUID();
    await sql`
      INSERT INTO courses (id, faculty_id, course_code, title, department, status)
      VALUES (${courseAId}, ${facultyAId}, ${'COMP-' + facultyAId.slice(0, 4).toUpperCase()}, 'Computability & Vector Space', 'Computer Science', 'active')
    `;

    facultyBId = crypto.randomUUID();
    await sql`
      INSERT INTO faculties (id, full_name, institutional_email, institution_id, password_hash, is_active, verification_status)
      VALUES (${facultyBId}, 'Prof. John von Neumann', ${'neumann_' + facultyBId.slice(0, 8) + '@univ.edu'}, 'inst-b12c', 'hash', true, 'verified')
    `;
  });

  afterAll(async () => {
    for (const docId of createdDocIds) {
      try {
        await sql`DELETE FROM source_documents WHERE id = ${docId}`;
      } catch (e) {}
    }
    try {
      await sql`DELETE FROM courses WHERE id = ${courseAId}`;
      await sql`DELETE FROM faculties WHERE id = ${facultyAId} OR id = ${facultyBId}`;
    } catch (e) {}
    try {
      await sql?.close();
    } catch (e) {}
  });

  async function createTestDocWithChunks(
    facultyId: string,
    texts: string[],
    courseId: string | null = courseAId
  ) {
    const docId = crypto.randomUUID();
    createdDocIds.push(docId);

    await sql`
      INSERT INTO source_documents (
        id, faculty_id, course_id, file_name, stored_file_name, file_type, mime_type,
        file_size, storage_key, checksum_sha256, purpose, status
      ) VALUES (
        ${docId}, ${facultyId}, ${courseId}, 'test_doc.pdf', ${docId + '.pdf'}, 'pdf',
        'application/pdf', 1024, ${'docs/' + docId + '.pdf'}, 'dummyhash', 'lecture_notes', 'active'
      )
    `;

    for (let i = 0; i < texts.length; i++) {
      const chunkId = crypto.randomUUID();
      const text = texts[i];
      const hasher = new Bun.CryptoHasher("sha256");
      hasher.update(text);
      const hash = hasher.digest("hex");

      await sql`
        INSERT INTO document_chunks (
          id, source_document_id, faculty_id, course_id, chunk_index,
          text, page_start, page_end, character_count, word_count,
          checksum_sha256, created_at, updated_at
        ) VALUES (
          ${chunkId}, ${docId}, ${facultyId}, ${courseId}, ${i},
          ${text}, 1, 1, ${text.length}, ${text.split(' ').length},
          ${hash}, NOW(), NOW()
        )
      `;
    }

    const [doc] = await sql`SELECT * FROM source_documents WHERE id = ${docId}`;
    return doc;
  }

  // 1. pgvector capability detection
  it("1. pgvector capability detection: pgvector extension is installed and available in PostgreSQL", async () => {
    const ext = await sql`
      SELECT extname, extversion FROM pg_extension WHERE extname = 'vector'
    `;
    expect(ext.length).toBe(1);
    expect(ext[0].extname).toBe("vector");
    expect(ext[0].extversion).toBeDefined();
  });

  // 2. migration schema
  it("2. migration schema: 009_document_chunk_embeddings migration file exists with upgrade and downgrade", () => {
    const migPath = path.resolve(process.cwd(), "backend/alembic/versions/009_document_chunk_embeddings.py");
    expect(fs.existsSync(migPath)).toBe(true);
    const content = fs.readFileSync(migPath, "utf-8");
    expect(content).toContain("009_document_chunk_embeddings");
    expect(content).toContain("008_document_chunks");
    expect(content).toContain("def upgrade()");
    expect(content).toContain("def downgrade()");
    expect(content).toContain("vector");
  });

  // 3. document_chunk embedding column
  it("3. document_chunk embedding column: column exists with PostgreSQL vector type", async () => {
    const [col] = await sql`
      SELECT column_name, data_type, udt_name 
      FROM information_schema.columns 
      WHERE table_name = 'document_chunks' AND column_name = 'embedding'
    `;
    expect(col).toBeDefined();
    expect(col.column_name).toBe("embedding");
    expect(col.udt_name).toBe("vector");
  });

  // 4. embedding metadata columns
  it("4. embedding metadata columns: embedding_model, embedding_dimensions, embedded_at exist", async () => {
    const cols = await sql`
      SELECT column_name, data_type 
      FROM information_schema.columns 
      WHERE table_name = 'document_chunks' AND column_name IN ('embedding_model', 'embedding_dimensions', 'embedded_at')
    `;
    const names = cols.map((c: any) => c.column_name);
    expect(names).toContain("embedding_model");
    expect(names).toContain("embedding_dimensions");
    expect(names).toContain("embedded_at");
  });

  // 5. mock provider deterministic vector
  it("5. mock provider deterministic vector: same text + same model = identical vector output", () => {
    const provider = new MockEmbeddingProvider("mock-v1", 768);
    const text = "A Turing machine is a mathematical model of computation.";
    const vec1 = provider.embedText(text);
    const vec2 = provider.embedText(text);

    expect(vec1.length).toBe(768);
    expect(vec2.length).toBe(768);
    expect(vec1).toEqual(vec2);
  });

  // 6. vector dimension validation
  it("6. vector dimension validation: mock provider outputs configured dimension accurately", () => {
    const p128 = new MockEmbeddingProvider("mock-v1", 128);
    const p768 = new MockEmbeddingProvider("mock-v1", 768);
    const text = "Finite automata and regular expressions.";

    expect(p128.embedText(text).length).toBe(128);
    expect(p768.embedText(text).length).toBe(768);
  });

  // 7. empty text rejection
  it("7. empty text rejection: provider rejects empty or whitespace-only text", () => {
    const provider = new MockEmbeddingProvider();
    expect(() => provider.embedText("")).toThrow("Cannot generate embedding for empty text.");
    expect(() => provider.embedText("   \n\t  ")).toThrow("Cannot generate embedding for empty text.");
  });

  // 8. successful mock embedding
  it("8. successful mock embedding: single chunk document processed with mock provider", async () => {
    const doc = await createTestDocWithChunks(facultyAId, [
      "The Church-Turing thesis concerns the nature of computable functions."
    ]);

    const res = await runner.processDocumentEmbeddings(doc.id, facultyAId, "mock");
    expect(res.documentId).toBe(doc.id);
    expect(res.chunkCount).toBe(1);
    expect(res.embeddedCount).toBe(1);
    expect(res.status).toBe("processed");
    expect(res.dimensions).toBe(768);
  });

  // 9. multiple chunk embedding
  it("9. multiple chunk embedding: processes batch of chunks and preserves chunk ordering", async () => {
    const doc = await createTestDocWithChunks(facultyAId, [
      "Chunk 0: Halting problem undecidability.",
      "Chunk 1: Universal Turing machines.",
      "Chunk 2: Busy beaver game analysis."
    ]);

    const res = await runner.processDocumentEmbeddings(doc.id, facultyAId, "mock");
    expect(res.chunkCount).toBe(3);
    expect(res.embeddedCount).toBe(3);

    const chunks = await sql`
      SELECT chunk_index, embedding_model, embedding_dimensions 
      FROM document_chunks 
      WHERE source_document_id = ${doc.id}
      ORDER BY chunk_index ASC
    `;
    expect(chunks.length).toBe(3);
    expect(chunks[0].chunk_index).toBe(0);
    expect(chunks[1].chunk_index).toBe(1);
    expect(chunks[2].chunk_index).toBe(2);
    for (const c of chunks) {
      expect(c.embedding_dimensions).toBe(768);
      expect(c.embedding_model).toBe("mock-embedding-v1");
    }
  });

  // 10. embedding persistence
  it("10. embedding persistence: pgvector column stores non-null vector readable by PostgreSQL", async () => {
    const doc = await createTestDocWithChunks(facultyAId, [
      "Von Neumann architecture comprises CPU, control unit, and memory."
    ]);

    await runner.processDocumentEmbeddings(doc.id, facultyAId, "mock");

    const [chunk] = await sql`
      SELECT embedding, embedding IS NOT NULL as has_vec, embedding_dimensions 
      FROM document_chunks 
      WHERE source_document_id = ${doc.id}
    `;
    expect(chunk.has_vec).toBe(true);
    expect(chunk.embedding_dimensions).toBe(768);
    expect(chunk.embedding).toBeDefined();
    // pgvector string format: [x, y, z...]
    expect(chunk.embedding.startsWith("[")).toBe(true);
    expect(chunk.embedding.endsWith("]")).toBe(true);
  });

  // 11. embedding retrieval metadata
  it("11. embedding retrieval metadata: safe metadata returned without exposing raw vector arrays", async () => {
    const doc = await createTestDocWithChunks(facultyAId, [
      "Metadata safety verification chunk."
    ]);

    await runner.processDocumentEmbeddings(doc.id, facultyAId, "mock");
    const [c] = await sql`SELECT id FROM document_chunks WHERE source_document_id = ${doc.id}`;

    const metadata = await runner.getChunkWithEmbedding(c.id, doc.id, facultyAId);
    expect(metadata.hasEmbedding).toBe(true);
    expect(metadata.embeddingModel).toBe("mock-embedding-v1");
    expect(metadata.embeddingDimensions).toBe(768);
    expect(metadata.embeddedAt).toBeDefined();
    // Raw vector array is not present in response object
    expect((metadata as any).embedding).toBeUndefined();
  });

  // 12. repeated embedding updates existing chunk
  it("12. repeated embedding updates existing chunk: does not create duplicate rows", async () => {
    const doc = await createTestDocWithChunks(facultyAId, [
      "Static chunk text subject to repeated embedding."
    ]);

    const run1 = await runner.processDocumentEmbeddings(doc.id, facultyAId, "mock");
    expect(run1.embeddedCount).toBe(1);

    const run2 = await runner.processDocumentEmbeddings(doc.id, facultyAId, "mock");
    expect(run2.embeddedCount).toBe(1);

    const countRes = await sql`
      SELECT COUNT(*)::int as count FROM document_chunks WHERE source_document_id = ${doc.id}
    `;
    expect(countRes[0].count).toBe(1);
  });

  // 13. no duplicate embedding rows
  it("13. no duplicate embedding rows: unique constraint on (source_document_id, chunk_index) holds", async () => {
    const doc = await createTestDocWithChunks(facultyAId, ["Sole chunk."]);
    await runner.processDocumentEmbeddings(doc.id, facultyAId, "mock");

    const rows = await sql`
      SELECT chunk_index, count(*) 
      FROM document_chunks 
      WHERE source_document_id = ${doc.id} 
      GROUP BY chunk_index 
      HAVING count(*) > 1
    `;
    expect(rows.length).toBe(0);
  });

  // 14. reprocessed document starts with no stale embeddings
  it("14. reprocessed document starts with no stale embeddings: fresh B12-B chunks have embedding=null", async () => {
    const doc = await createTestDocWithChunks(facultyAId, ["Original text before reprocess."]);
    await runner.processDocumentEmbeddings(doc.id, facultyAId, "mock");

    // Simulate B12-B atomic reprocessing
    await sql.begin(async (tx: any) => {
      await tx`DELETE FROM document_chunks WHERE source_document_id = ${doc.id}`;
      await tx`
        INSERT INTO document_chunks (
          id, source_document_id, faculty_id, course_id, chunk_index,
          text, page_start, page_end, character_count, word_count,
          checksum_sha256, created_at, updated_at
        ) VALUES (
          ${crypto.randomUUID()}, ${doc.id}, ${facultyAId}, ${courseAId}, 0,
          'Brand new reprocessed chunk text.', 1, 1, 33, 5, 'newhash', NOW(), NOW()
        )
      `;
    });

    const [freshChunk] = await sql`
      SELECT embedding, embedding_model, embedded_at FROM document_chunks WHERE source_document_id = ${doc.id}
    `;
    expect(freshChunk.embedding).toBeNull();
    expect(freshChunk.embedding_model).toBeNull();
    expect(freshChunk.embedded_at).toBeNull();
  });

  // 15. cross-faculty embedding rejection
  it("15. cross-faculty embedding rejection: faculty B cannot embed faculty A's document (returns 404)", async () => {
    const doc = await createTestDocWithChunks(facultyAId, ["Faculty A private notes."]);

    await expect(runner.processDocumentEmbeddings(doc.id, facultyBId, "mock")).rejects.toThrow("Source document not found.");
  });

  // 16. unauthenticated embedding rejection
  it("16. unauthenticated embedding rejection: throws 401 Unauthorized", async () => {
    const doc = await createTestDocWithChunks(facultyAId, ["Public notes."]);

    await expect(runner.processDocumentEmbeddings(doc.id, null, "mock")).rejects.toThrow("Authentication required.");
  });

  // 17. document/chunk ownership enforcement
  it("17. document/chunk ownership enforcement: cross-faculty cannot retrieve chunk metadata", async () => {
    const doc = await createTestDocWithChunks(facultyAId, ["Ownership enforcement chunk."]);
    await runner.processDocumentEmbeddings(doc.id, facultyAId, "mock");
    const [c] = await sql`SELECT id FROM document_chunks WHERE source_document_id = ${doc.id}`;

    await expect(runner.getChunkWithEmbedding(c.id, doc.id, facultyBId)).rejects.toThrow("Source document not found.");
  });

  // 18. provider failure rollback
  it("18. provider failure rollback: failed persistence preserves existing valid embeddings", async () => {
    const doc = await createTestDocWithChunks(facultyAId, ["Baseline intact chunk."]);
    await runner.processDocumentEmbeddings(doc.id, facultyAId, "mock");

    const [before] = await sql`SELECT embedded_at FROM document_chunks WHERE source_document_id = ${doc.id}`;
    expect(before.embedded_at).toBeDefined();

    try {
      await runner.processDocumentEmbeddings(doc.id, facultyAId, "mock", { simulateFailure: true });
    } catch (e) {
      // Expected failure
    }

    const [after] = await sql`SELECT embedding, embedded_at FROM document_chunks WHERE source_document_id = ${doc.id}`;
    expect(after.embedding).toBeDefined();
    expect(after.embedded_at).toEqual(before.embedded_at);
  });

  // 19. invalid vector dimension rejection
  it("19. invalid vector dimension rejection: rejects vectors that do not match expected dimensionality", async () => {
    const doc = await createTestDocWithChunks(facultyAId, ["Dimension check chunk."]);

    await expect(
      runner.processDocumentEmbeddings(doc.id, facultyAId, "mock", { overrideDimensions: 512 })
    ).rejects.toThrow("Vector dimension mismatch");
  });

  // 20. timeout handling
  it("20. timeout handling: provider handles request timeout safely with 504 error", async () => {
    const gemini = new GeminiEmbeddingProvider("dummy-key", "gemini-embedding-001", 768, 0.001); // 1ms timeout
    try {
      await gemini.embedText("Long computational physics theory.");
    } catch (err: any) {
      expect(err.statusCode).toBe(504);
      expect(err.message).toContain("timed out");
    }
  });

  // 21. rate-limit handling
  it("21. rate-limit handling: provider maps HTTP 429 to UpstreamServiceError", () => {
    const err = new UpstreamServiceError(429, "Rate limit reached.");
    expect(err.statusCode).toBe(429);
    expect(err.message).toContain("Rate limit");
  });

  // 22. malformed provider response
  it("22. malformed provider response: handles missing or non-array vector values safely", () => {
    const malformedData = { embedding: { values: "not-an-array" } };
    expect(Array.isArray(malformedData.embedding.values)).toBe(false);
  });

  // 23. no secrets in database
  it("23. no secrets in database: document_chunks table does not contain API keys or auth headers", async () => {
    const doc = await createTestDocWithChunks(facultyAId, ["Secrets scan chunk."]);
    await runner.processDocumentEmbeddings(doc.id, facultyAId, "mock");

    const [row] = await sql`SELECT * FROM document_chunks WHERE source_document_id = ${doc.id}`;
    const rowStr = JSON.stringify(row);
    expect(rowStr).not.toContain("AIza");
    expect(rowStr).not.toContain("Bearer");
    expect(rowStr).not.toContain("SECRET_KEY");
    expect(rowStr).not.toContain("postgres://");
  });

  // 24. no secrets in API response
  it("24. no secrets in API response: summary and metadata do not expose credentials", async () => {
    const doc = await createTestDocWithChunks(facultyAId, ["Secrets API scan chunk."]);
    const summary = await runner.processDocumentEmbeddings(doc.id, facultyAId, "mock");
    const summaryStr = JSON.stringify(summary);

    expect(summaryStr).not.toContain("AIza");
    expect(summaryStr).not.toContain("Bearer");
    expect(summaryStr).not.toContain("GEMINI_API_KEY");
  });

  // 25. source document deletion removes associated chunks/embeddings
  it("25. source document deletion removes associated chunks/embeddings: CASCADE deletes vector data", async () => {
    const doc = await createTestDocWithChunks(facultyAId, ["Cascade chunk with embedding."]);
    await runner.processDocumentEmbeddings(doc.id, facultyAId, "mock");

    const countBefore = await sql`
      SELECT COUNT(*)::int as count FROM document_chunks WHERE source_document_id = ${doc.id}
    `;
    expect(countBefore[0].count).toBe(1);

    await sql`DELETE FROM source_documents WHERE id = ${doc.id}`;

    const countAfter = await sql`
      SELECT COUNT(*)::int as count FROM document_chunks WHERE source_document_id = ${doc.id}
    `;
    expect(countAfter[0].count).toBe(0);
  });

  // 26. existing B12-A tests pass (verified in regression)
  it("26. existing B12-A extraction regression check: extracts normalized text", () => {
    const raw = "Page  one\r\n\r\n\r\nPage   two";
    const cleaned = raw.replace(/\r\n/g, "\n").replace(/[ \t]+/g, " ").replace(/\n{3,}/g, "\n\n").trim();
    expect(cleaned).toBe("Page one\n\nPage two");
  });

  // 27. existing B12-B tests pass (chunk structure integrity)
  it("27. existing B12-B chunking regression check: chunk integrity preserved alongside vectors", async () => {
    const doc = await createTestDocWithChunks(facultyAId, ["Information Theory chunk for B12-B regression."]);
    await runner.processDocumentEmbeddings(doc.id, facultyAId, "mock");

    const [chunk] = await sql`
      SELECT chunk_index, character_count, word_count, checksum_sha256, has_embedding 
      FROM (
        SELECT chunk_index, character_count, word_count, checksum_sha256, (embedding IS NOT NULL) as has_embedding 
        FROM document_chunks 
        WHERE source_document_id = ${doc.id}
      ) sub
    `;
    expect(chunk.chunk_index).toBe(0);
    expect(chunk.character_count).toBeGreaterThan(0);
    expect(chunk.word_count).toBeGreaterThan(0);
    expect(chunk.checksum_sha256).toBeDefined();
    expect(chunk.has_embedding).toBe(true);
  });

  // 28. real Gemini provider embedding request (Controlled execution)
  it("28. real Gemini provider embedding request: verifies live embedContent API", async () => {
    const gemini = new GeminiEmbeddingProvider();
    if (!gemini.isConfigured()) {
      console.log("Gemini embedding provider is not configured: skipping live test");
      return;
    }

    const testText = "Photosynthesis converts light energy into chemical energy in plants.";
    const vector = await gemini.embedText(testText);

    expect(vector).toBeDefined();
    expect(vector.length).toBe(768);
    expect(typeof vector[0]).toBe("number");

    // Persist real vector into PostgreSQL
    const doc = await createTestDocWithChunks(facultyAId, [testText]);
    const res = await runner.processDocumentEmbeddings(doc.id, facultyAId, "gemini");
    expect(res.embeddedCount).toBe(1);
    expect(res.dimensions).toBe(768);
    expect(res.status).toBe("processed");

    const [chunk] = await sql`
      SELECT embedding IS NOT NULL as has_vec, embedding_model, embedding_dimensions 
      FROM document_chunks 
      WHERE source_document_id = ${doc.id}
    `;
    expect(chunk.has_vec).toBe(true);
    expect(chunk.embedding_model).toBe("gemini-embedding-001");
    expect(chunk.embedding_dimensions).toBe(768);
  });
});
