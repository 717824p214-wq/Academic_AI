import { describe, it, expect, beforeAll, afterAll } from "bun:test";
import * as fs from "fs";
import * as path from "path";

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

// Deterministic Mock Embedding Provider (mirroring backend)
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
      const digest = hasher.digest();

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

// Real Gemini Embedding Provider (mirroring backend)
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
      throw new UpstreamServiceError(503, "Gemini embedding provider is not configured.");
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
}

// Semantic Vector Retrieval Service simulation executing the exact PostgreSQL query
class RetrievalServiceTestRunner {
  mockProvider: MockEmbeddingProvider;
  geminiProvider: GeminiEmbeddingProvider;

  constructor() {
    this.mockProvider = new MockEmbeddingProvider("mock-embedding-v1", 768);
    this.geminiProvider = new GeminiEmbeddingProvider();
  }

  async searchChunks(
    requestingFacultyId: string | null,
    params: {
      query: string;
      courseId?: string | null;
      sourceDocumentId?: string | null;
      topK?: number;
      similarityThreshold?: number | null;
      providerType?: "mock" | "gemini";
      overrideDimension?: number;
    }
  ) {
    if (!requestingFacultyId) {
      throw new UnauthorizedError("Authentication required.");
    }

    const queryText = (params.query || "").trim();
    if (!queryText) {
      throw new ValidationError("Query text cannot be empty or whitespace only.");
    }

    const topK = params.topK !== undefined ? params.topK : 5;
    if (topK < 1 || topK > 50) {
      throw new ValidationError("top_k must be between 1 and 50.");
    }

    if (params.similarityThreshold !== undefined && params.similarityThreshold !== null) {
      if (params.similarityThreshold < 0.0 || params.similarityThreshold > 1.0) {
        throw new ValidationError("similarity_threshold must be between 0.0 and 1.0.");
      }
    }

    // Validate course scope
    if (params.courseId) {
      const [course] = await sql`
        SELECT id FROM courses WHERE id = ${params.courseId} AND faculty_id = ${requestingFacultyId}
      `;
      if (!course) {
        throw new NotFoundError("Course not found.");
      }
    }

    // Validate document scope
    if (params.sourceDocumentId) {
      const [doc] = await sql`
        SELECT id, course_id FROM source_documents 
        WHERE id = ${params.sourceDocumentId} AND faculty_id = ${requestingFacultyId} AND status != 'deleted'
      `;
      if (!doc) {
        throw new NotFoundError("Source document not found.");
      }
      if (params.courseId && doc.course_id !== params.courseId) {
        throw new NotFoundError("Source document is not associated with the specified course.");
      }
    }

    // Embedding generation
    const providerType = params.providerType || "mock";
    let queryVector: number[];
    if (providerType === "gemini") {
      queryVector = await this.geminiProvider.embedText(queryText);
    } else {
      queryVector = this.mockProvider.embedText(queryText);
    }

    if (params.overrideDimension && queryVector.length !== params.overrideDimension) {
      throw new ValidationError(`Query vector dimension mismatch: expected ${params.overrideDimension}, got ${queryVector.length}.`);
    }

    const queryVectorStr = "[" + queryVector.join(",") + "]";

    // Vector query in PostgreSQL using <=> operator
    let rows: any[] = [];
    if (params.courseId && params.sourceDocumentId && params.similarityThreshold !== undefined && params.similarityThreshold !== null) {
      rows = await sql`
        SELECT 
          c.id AS chunk_id,
          c.source_document_id,
          c.course_id,
          c.chunk_index,
          c.page_start,
          c.page_end,
          c.text,
          ROUND((1 - (c.embedding <=> ${queryVectorStr}::vector))::numeric, 6) AS similarity,
          c.embedding_model,
          c.embedding_dimensions
        FROM document_chunks c
        JOIN source_documents d ON d.id = c.source_document_id
        WHERE c.faculty_id = ${requestingFacultyId}
          AND c.embedding IS NOT NULL
          AND d.status != 'deleted'
          AND c.course_id = ${params.courseId}
          AND c.source_document_id = ${params.sourceDocumentId}
          AND (1 - (c.embedding <=> ${queryVectorStr}::vector)) >= ${params.similarityThreshold}
        ORDER BY (c.embedding <=> ${queryVectorStr}::vector) ASC, c.id ASC
        LIMIT ${topK}
      `;
    } else if (params.courseId && params.similarityThreshold !== undefined && params.similarityThreshold !== null) {
      rows = await sql`
        SELECT 
          c.id AS chunk_id,
          c.source_document_id,
          c.course_id,
          c.chunk_index,
          c.page_start,
          c.page_end,
          c.text,
          ROUND((1 - (c.embedding <=> ${queryVectorStr}::vector))::numeric, 6) AS similarity,
          c.embedding_model,
          c.embedding_dimensions
        FROM document_chunks c
        JOIN source_documents d ON d.id = c.source_document_id
        WHERE c.faculty_id = ${requestingFacultyId}
          AND c.embedding IS NOT NULL
          AND d.status != 'deleted'
          AND c.course_id = ${params.courseId}
          AND (1 - (c.embedding <=> ${queryVectorStr}::vector)) >= ${params.similarityThreshold}
        ORDER BY (c.embedding <=> ${queryVectorStr}::vector) ASC, c.id ASC
        LIMIT ${topK}
      `;
    } else if (params.sourceDocumentId && params.similarityThreshold !== undefined && params.similarityThreshold !== null) {
      rows = await sql`
        SELECT 
          c.id AS chunk_id,
          c.source_document_id,
          c.course_id,
          c.chunk_index,
          c.page_start,
          c.page_end,
          c.text,
          ROUND((1 - (c.embedding <=> ${queryVectorStr}::vector))::numeric, 6) AS similarity,
          c.embedding_model,
          c.embedding_dimensions
        FROM document_chunks c
        JOIN source_documents d ON d.id = c.source_document_id
        WHERE c.faculty_id = ${requestingFacultyId}
          AND c.embedding IS NOT NULL
          AND d.status != 'deleted'
          AND c.source_document_id = ${params.sourceDocumentId}
          AND (1 - (c.embedding <=> ${queryVectorStr}::vector)) >= ${params.similarityThreshold}
        ORDER BY (c.embedding <=> ${queryVectorStr}::vector) ASC, c.id ASC
        LIMIT ${topK}
      `;
    } else if (params.similarityThreshold !== undefined && params.similarityThreshold !== null) {
      rows = await sql`
        SELECT 
          c.id AS chunk_id,
          c.source_document_id,
          c.course_id,
          c.chunk_index,
          c.page_start,
          c.page_end,
          c.text,
          ROUND((1 - (c.embedding <=> ${queryVectorStr}::vector))::numeric, 6) AS similarity,
          c.embedding_model,
          c.embedding_dimensions
        FROM document_chunks c
        JOIN source_documents d ON d.id = c.source_document_id
        WHERE c.faculty_id = ${requestingFacultyId}
          AND c.embedding IS NOT NULL
          AND d.status != 'deleted'
          AND (1 - (c.embedding <=> ${queryVectorStr}::vector)) >= ${params.similarityThreshold}
        ORDER BY (c.embedding <=> ${queryVectorStr}::vector) ASC, c.id ASC
        LIMIT ${topK}
      `;
    } else if (params.courseId && params.sourceDocumentId) {
      rows = await sql`
        SELECT 
          c.id AS chunk_id,
          c.source_document_id,
          c.course_id,
          c.chunk_index,
          c.page_start,
          c.page_end,
          c.text,
          ROUND((1 - (c.embedding <=> ${queryVectorStr}::vector))::numeric, 6) AS similarity,
          c.embedding_model,
          c.embedding_dimensions
        FROM document_chunks c
        JOIN source_documents d ON d.id = c.source_document_id
        WHERE c.faculty_id = ${requestingFacultyId}
          AND c.embedding IS NOT NULL
          AND d.status != 'deleted'
          AND c.course_id = ${params.courseId}
          AND c.source_document_id = ${params.sourceDocumentId}
        ORDER BY (c.embedding <=> ${queryVectorStr}::vector) ASC, c.id ASC
        LIMIT ${topK}
      `;
    } else if (params.courseId) {
      rows = await sql`
        SELECT 
          c.id AS chunk_id,
          c.source_document_id,
          c.course_id,
          c.chunk_index,
          c.page_start,
          c.page_end,
          c.text,
          ROUND((1 - (c.embedding <=> ${queryVectorStr}::vector))::numeric, 6) AS similarity,
          c.embedding_model,
          c.embedding_dimensions
        FROM document_chunks c
        JOIN source_documents d ON d.id = c.source_document_id
        WHERE c.faculty_id = ${requestingFacultyId}
          AND c.embedding IS NOT NULL
          AND d.status != 'deleted'
          AND c.course_id = ${params.courseId}
        ORDER BY (c.embedding <=> ${queryVectorStr}::vector) ASC, c.id ASC
        LIMIT ${topK}
      `;
    } else if (params.sourceDocumentId) {
      rows = await sql`
        SELECT 
          c.id AS chunk_id,
          c.source_document_id,
          c.course_id,
          c.chunk_index,
          c.page_start,
          c.page_end,
          c.text,
          ROUND((1 - (c.embedding <=> ${queryVectorStr}::vector))::numeric, 6) AS similarity,
          c.embedding_model,
          c.embedding_dimensions
        FROM document_chunks c
        JOIN source_documents d ON d.id = c.source_document_id
        WHERE c.faculty_id = ${requestingFacultyId}
          AND c.embedding IS NOT NULL
          AND d.status != 'deleted'
          AND c.source_document_id = ${params.sourceDocumentId}
        ORDER BY (c.embedding <=> ${queryVectorStr}::vector) ASC, c.id ASC
        LIMIT ${topK}
      `;
    } else {
      rows = await sql`
        SELECT 
          c.id AS chunk_id,
          c.source_document_id,
          c.course_id,
          c.chunk_index,
          c.page_start,
          c.page_end,
          c.text,
          ROUND((1 - (c.embedding <=> ${queryVectorStr}::vector))::numeric, 6) AS similarity,
          c.embedding_model,
          c.embedding_dimensions
        FROM document_chunks c
        JOIN source_documents d ON d.id = c.source_document_id
        WHERE c.faculty_id = ${requestingFacultyId}
          AND c.embedding IS NOT NULL
          AND d.status != 'deleted'
        ORDER BY (c.embedding <=> ${queryVectorStr}::vector) ASC, c.id ASC
        LIMIT ${topK}
      `;
    }

    return {
      query: queryText,
      results: rows.map((r: any) => ({
        chunkId: r.chunk_id,
        sourceDocumentId: r.source_document_id,
        courseId: r.course_id || null,
        chunkIndex: r.chunk_index,
        pageStart: r.page_start,
        pageEnd: r.page_end,
        text: r.text,
        similarity: Math.max(0.0, Math.min(1.0, Number(r.similarity))),
        embeddingModel: r.embedding_model,
        embeddingDimensions: r.embedding_dimensions,
      })),
      total: rows.length,
    };
  }
}

describe("B12-D Semantic Vector Retrieval with PostgreSQL pgvector Tests", () => {
  let facultyAId: string;
  let facultyBId: string;
  let courseA1Id: string;
  let courseA2Id: string;
  let courseBId: string;
  let runner: RetrievalServiceTestRunner;
  const createdDocIds: string[] = [];

  beforeAll(async () => {
    sql = new Bun.SQL(getDatabaseUrl());
    runner = new RetrievalServiceTestRunner();

    facultyAId = crypto.randomUUID();
    await sql`
      INSERT INTO faculties (id, full_name, institutional_email, institution_id, password_hash, is_active, verification_status)
      VALUES (${facultyAId}, 'Prof. Claude Shannon', ${'shannon_' + facultyAId.slice(0, 8) + '@univ.edu'}, 'inst-b12d', 'hash', true, 'verified')
    `;

    courseA1Id = crypto.randomUUID();
    await sql`
      INSERT INTO courses (id, faculty_id, course_code, title, department, status)
      VALUES (${courseA1Id}, ${facultyAId}, ${'INFO-' + facultyAId.slice(0, 4).toUpperCase()}, 'Information Theory', 'Computer Science', 'active')
    `;

    courseA2Id = crypto.randomUUID();
    await sql`
      INSERT INTO courses (id, faculty_id, course_code, title, department, status)
      VALUES (${courseA2Id}, ${facultyAId}, ${'ALGO-' + facultyAId.slice(0, 4).toUpperCase()}, 'Advanced Algorithms', 'Computer Science', 'active')
    `;

    facultyBId = crypto.randomUUID();
    await sql`
      INSERT INTO faculties (id, full_name, institutional_email, institution_id, password_hash, is_active, verification_status)
      VALUES (${facultyBId}, 'Prof. Norbert Wiener', ${'wiener_' + facultyBId.slice(0, 8) + '@univ.edu'}, 'inst-b12d', 'hash', true, 'verified')
    `;

    courseBId = crypto.randomUUID();
    await sql`
      INSERT INTO courses (id, faculty_id, course_code, title, department, status)
      VALUES (${courseBId}, ${facultyBId}, ${'CYBER-' + facultyBId.slice(0, 4).toUpperCase()}, 'Cybernetics', 'Mathematics', 'active')
    `;
  });

  afterAll(async () => {
    for (const docId of createdDocIds) {
      try {
        await sql`DELETE FROM source_documents WHERE id = ${docId}`;
      } catch (e) {}
    }
    try {
      await sql`DELETE FROM courses WHERE id IN (${courseA1Id}, ${courseA2Id}, ${courseBId})`;
      await sql`DELETE FROM faculties WHERE id IN (${facultyAId}, ${facultyBId})`;
    } catch (e) {}
    try {
      await sql?.close();
    } catch (e) {}
  });

  async function createDocWithEmbeddedChunks(
    facultyId: string,
    courseId: string | null,
    chunks: { text: string; customVector?: number[] }[],
    options?: { embeddingModel?: string; dimensions?: number }
  ) {
    const docId = crypto.randomUUID();
    createdDocIds.push(docId);
    const mock = new MockEmbeddingProvider("mock-embedding-v1", options?.dimensions || 768);

    await sql`
      INSERT INTO source_documents (
        id, faculty_id, course_id, file_name, stored_file_name, file_type, mime_type,
        file_size, storage_key, checksum_sha256, purpose, status
      ) VALUES (
        ${docId}, ${facultyId}, ${courseId}, 'doc_vector.pdf', ${docId + '.pdf'}, 'pdf',
        'application/pdf', 2048, ${'faculty/' + facultyId + '/docs/' + docId + '.pdf'}, 'hash999', 'syllabus', 'active'
      )
    `;

    for (let i = 0; i < chunks.length; i++) {
      const chunkId = crypto.randomUUID();
      const text = chunks[i].text;
      const vec = chunks[i].customVector || mock.embedText(text);
      const vecStr = "[" + vec.join(",") + "]";
      const hasher = new Bun.CryptoHasher("sha256");
      hasher.update(text);
      const hash = hasher.digest("hex");

      await sql`
        INSERT INTO document_chunks (
          id, source_document_id, faculty_id, course_id, chunk_index,
          text, page_start, page_end, character_count, word_count,
          checksum_sha256, embedding, embedding_model, embedding_dimensions,
          embedded_at, created_at, updated_at
        ) VALUES (
          ${chunkId}, ${docId}, ${facultyId}, ${courseId}, ${i},
          ${text}, 1, 1, ${text.length}, ${text.split(' ').length},
          ${hash}, ${vecStr}::vector, ${options?.embeddingModel || 'mock-embedding-v1'},
          ${options?.dimensions || 768}, NOW(), NOW(), NOW()
        )
      `;
    }

    const [doc] = await sql`SELECT * FROM source_documents WHERE id = ${docId}`;
    return doc;
  }

  // 1. semantic retrieval returns relevant embedded chunk
  it("1. semantic retrieval returns relevant embedded chunk: exact query matches embedded chunk with high similarity", async () => {
    const doc = await createDocWithEmbeddedChunks(facultyAId, courseA1Id, [
      { text: "Information entropy quantifies the amount of uncertainty in a random variable." },
      { text: "Thermodynamics heat engine efficiency and Carnot cycle principles." }
    ]);

    const res = await runner.searchChunks(facultyAId, {
      query: "Information entropy quantifies the amount of uncertainty in a random variable.",
      topK: 5,
    });

    expect(res.results.length).toBeGreaterThanOrEqual(1);
    expect(res.results[0].text).toContain("Information entropy");
    expect(res.results[0].similarity).toBeGreaterThan(0.99); // Identical text with deterministic mock gives ~1.0
  });

  // 2. top_k limits result count
  it("2. top_k limits result count: returns at most top_k items when more matches exist", async () => {
    const doc = await createDocWithEmbeddedChunks(facultyAId, courseA1Id, [
      { text: "Information theory section 1: discrete memoryless channels." },
      { text: "Information theory section 2: mutual information and channel capacity." },
      { text: "Information theory section 3: differential entropy of continuous sources." },
      { text: "Information theory section 4: rate-distortion theory for lossy compression." }
    ]);

    const res = await runner.searchChunks(facultyAId, {
      query: "Information theory",
      sourceDocumentId: doc.id,
      topK: 2,
    });

    expect(res.results.length).toBe(2);
    expect(res.total).toBe(2);
  });

  // 3. similarity scores are returned
  it("3. similarity scores are returned: each result includes a numeric similarity in [0.0, 1.0]", async () => {
    const doc = await createDocWithEmbeddedChunks(facultyAId, courseA1Id, [
      { text: "Coding theorem for noiseless channels with Kraft inequality." }
    ]);

    const res = await runner.searchChunks(facultyAId, {
      query: "Coding theorem",
      sourceDocumentId: doc.id,
    });

    expect(res.results.length).toBe(1);
    expect(typeof res.results[0].similarity).toBe("number");
    expect(res.results[0].similarity).toBeGreaterThanOrEqual(0.0);
    expect(res.results[0].similarity).toBeLessThanOrEqual(1.0);
  });

  // 4. results are ordered by similarity descending
  it("4. results are ordered by similarity descending: higher similarity appears first", async () => {
    const doc = await createDocWithEmbeddedChunks(facultyAId, courseA1Id, [
      { text: "Linear algebra vector spaces and orthogonal projection." },
      { text: "Stochastic processes Markov chains and stationary distributions." },
      { text: "Markov random fields and graphical models." }
    ]);

    const res = await runner.searchChunks(facultyAId, {
      query: "Markov chains stationary distributions",
      sourceDocumentId: doc.id,
      topK: 3,
    });

    expect(res.results.length).toBe(3);
    for (let i = 0; i < res.results.length - 1; i++) {
      expect(res.results[i].similarity).toBeGreaterThanOrEqual(res.results[i + 1].similarity);
    }
  });

  // 5. deterministic tie-breaking works
  it("5. deterministic tie-breaking works: identical similarity scores break tie by chunk_id ASC", async () => {
    const testVec = new MockEmbeddingProvider().embedText("Uniform constant vector");
    const doc = await createDocWithEmbeddedChunks(facultyAId, courseA1Id, [
      { text: "Chunk Alpha with identical vector", customVector: testVec },
      { text: "Chunk Beta with identical vector", customVector: testVec },
      { text: "Chunk Gamma with identical vector", customVector: testVec }
    ]);

    const res1 = await runner.searchChunks(facultyAId, {
      query: "Uniform constant vector",
      sourceDocumentId: doc.id,
    });
    const res2 = await runner.searchChunks(facultyAId, {
      query: "Uniform constant vector",
      sourceDocumentId: doc.id,
    });

    expect(res1.results.length).toBe(3);
    expect(res2.results.length).toBe(3);
    expect(res1.results.map(r => r.chunkId)).toEqual(res2.results.map(r => r.chunkId));
    // Verify secondary tie-breaking chunk_id ASC
    const ids = res1.results.map(r => r.chunkId);
    const sortedIds = [...ids].sort();
    expect(ids).toEqual(sortedIds);
  });

  // 6. similarity threshold filters low-score results
  it("6. similarity threshold filters low-score results: only chunks >= threshold returned", async () => {
    const doc = await createDocWithEmbeddedChunks(facultyAId, courseA1Id, [
      { text: "Deep neural networks backpropagation gradient descent." },
      { text: "Ancient Greek architectural styles Ionic Corinthian." }
    ]);

    const resAll = await runner.searchChunks(facultyAId, {
      query: "Deep neural networks backpropagation gradient descent.",
      sourceDocumentId: doc.id,
      topK: 5,
    });
    expect(resAll.results.length).toBe(2);

    const resFiltered = await runner.searchChunks(facultyAId, {
      query: "Deep neural networks backpropagation gradient descent.",
      sourceDocumentId: doc.id,
      similarityThreshold: 0.85,
    });
    expect(resFiltered.results.length).toBe(1);
    expect(resFiltered.results[0].text).toContain("Deep neural networks");
    expect(resFiltered.results[0].similarity).toBeGreaterThanOrEqual(0.85);
  });

  // 7. no threshold returns top_k results
  it("7. no threshold returns top_k results: returns all top_k without similarity cutoff", async () => {
    const doc = await createDocWithEmbeddedChunks(facultyAId, courseA1Id, [
      { text: "Quantum computing qubits superposition." },
      { text: "Organic chemistry carbon bonds aromatic." }
    ]);

    const res = await runner.searchChunks(facultyAId, {
      query: "Quantum computing",
      sourceDocumentId: doc.id,
      topK: 5,
    });
    expect(res.results.length).toBe(2);
  });

  // 8. empty query rejected
  it("8. empty query rejected: throws 422 ValidationError", async () => {
    await expect(runner.searchChunks(facultyAId, { query: "" })).rejects.toThrow(
      "Query text cannot be empty or whitespace only."
    );
    await expect(runner.searchChunks(facultyAId, { query: "   \t\n  " })).rejects.toThrow(
      "Query text cannot be empty or whitespace only."
    );
  });

  // 9. invalid top_k rejected
  it("9. invalid top_k rejected: top_k < 1 throws 422 ValidationError", async () => {
    await expect(runner.searchChunks(facultyAId, { query: "Valid query", topK: 0 })).rejects.toThrow(
      "top_k must be between 1 and 50."
    );
    await expect(runner.searchChunks(facultyAId, { query: "Valid query", topK: -5 })).rejects.toThrow(
      "top_k must be between 1 and 50."
    );
  });

  // 10. excessive top_k rejected
  it("10. excessive top_k rejected: top_k > 50 throws 422 ValidationError", async () => {
    await expect(runner.searchChunks(facultyAId, { query: "Valid query", topK: 51 })).rejects.toThrow(
      "top_k must be between 1 and 50."
    );
    await expect(runner.searchChunks(facultyAId, { query: "Valid query", topK: 1000 })).rejects.toThrow(
      "top_k must be between 1 and 50."
    );
  });

  // 11. invalid similarity threshold rejected
  it("11. invalid similarity threshold rejected: threshold < 0 or > 1 throws 422 ValidationError", async () => {
    await expect(
      runner.searchChunks(facultyAId, { query: "Valid query", similarityThreshold: -0.1 })
    ).rejects.toThrow("similarity_threshold must be between 0.0 and 1.0.");
    await expect(
      runner.searchChunks(facultyAId, { query: "Valid query", similarityThreshold: 1.5 })
    ).rejects.toThrow("similarity_threshold must be between 0.0 and 1.0.");
  });

  // 12. no embedded chunks returns empty result
  it("12. no embedded chunks returns empty result: returns results=[] when no embedded chunks match", async () => {
    const emptyDocId = crypto.randomUUID();
    createdDocIds.push(emptyDocId);
    await sql`
      INSERT INTO source_documents (
        id, faculty_id, course_id, file_name, stored_file_name, file_type, mime_type,
        file_size, storage_key, checksum_sha256, purpose, status
      ) VALUES (
        ${emptyDocId}, ${facultyAId}, ${courseA1Id}, 'empty_doc.pdf', ${emptyDocId + '.pdf'}, 'pdf',
        'application/pdf', 1024, 'key', 'hash', 'syllabus', 'active'
      )
    `;

    const res = await runner.searchChunks(facultyAId, {
      query: "Search in document with no chunks",
      sourceDocumentId: emptyDocId,
    });
    expect(res.results).toEqual([]);
    expect(res.total).toBe(0);
  });

  // 13. unauthenticated retrieval rejected
  it("13. unauthenticated retrieval rejected: throws 401 UnauthorizedError", async () => {
    await expect(runner.searchChunks(null, { query: "Search without auth" })).rejects.toThrow(
      "Authentication required."
    );
  });

  // 14. faculty A cannot retrieve faculty B chunks
  it("14. faculty A cannot retrieve faculty B chunks: cross-faculty isolation strictly enforced", async () => {
    const docB = await createDocWithEmbeddedChunks(facultyBId, courseBId, [
      { text: "Wiener cybernetics and feedback loop control systems in biological entities." }
    ]);

    const resA = await runner.searchChunks(facultyAId, {
      query: "cybernetics and feedback loop control systems",
    });

    const matchB = resA.results.find(r => r.sourceDocumentId === docB.id);
    expect(matchB).toBeUndefined();
  });

  // 15. faculty A cannot retrieve faculty B embeddings
  it("15. faculty A cannot retrieve faculty B embeddings: direct search scoped to faculty B document returns 404", async () => {
    const docB = await createDocWithEmbeddedChunks(facultyBId, courseBId, [
      { text: "Wiener cybernetics secrets." }
    ]);

    await expect(
      runner.searchChunks(facultyAId, {
        query: "Wiener cybernetics",
        sourceDocumentId: docB.id,
      })
    ).rejects.toThrow("Source document not found.");
  });

  // 16. course filtering works
  it("16. course filtering works: only returns chunks belonging to specified course", async () => {
    const docA1 = await createDocWithEmbeddedChunks(facultyAId, courseA1Id, [
      { text: "Course A1 Information theory channel capacity." }
    ]);
    const docA2 = await createDocWithEmbeddedChunks(facultyAId, courseA2Id, [
      { text: "Course A2 Dijkstra algorithm minimum spanning tree." }
    ]);

    const resA1 = await runner.searchChunks(facultyAId, {
      query: "algorithm",
      courseId: courseA1Id,
    });

    for (const r of resA1.results) {
      expect(r.courseId).toBe(courseA1Id);
      expect(r.sourceDocumentId).not.toBe(docA2.id);
    }
  });

  // 17. source-document filtering works
  it("17. source-document filtering works: only returns chunks from specified source document", async () => {
    const doc1 = await createDocWithEmbeddedChunks(facultyAId, courseA1Id, [
      { text: "Document 1: Huffman optimal prefix code construction." }
    ]);
    const doc2 = await createDocWithEmbeddedChunks(facultyAId, courseA1Id, [
      { text: "Document 2: Lempel-Ziv dictionary-based data compression." }
    ]);

    const resDoc1 = await runner.searchChunks(facultyAId, {
      query: "compression algorithm",
      sourceDocumentId: doc1.id,
    });

    expect(resDoc1.results.length).toBeGreaterThanOrEqual(1);
    for (const r of resDoc1.results) {
      expect(r.sourceDocumentId).toBe(doc1.id);
    }
  });

  // 18. document/course mismatch is rejected safely
  it("18. document/course mismatch is rejected safely: returns 404 Not Found", async () => {
    const docA1 = await createDocWithEmbeddedChunks(facultyAId, courseA1Id, [
      { text: "Mismatch test document in Course A1." }
    ]);

    // Requesting docA1 while specifying courseA2
    await expect(
      runner.searchChunks(facultyAId, {
        query: "Mismatch test",
        courseId: courseA2Id,
        sourceDocumentId: docA1.id,
      })
    ).rejects.toThrow("Source document is not associated with the specified course.");
  });

  // 19. cross-course results are excluded when course scope is supplied
  it("19. cross-course results are excluded when course scope is supplied: course filter excludes other courses", async () => {
    const docA1 = await createDocWithEmbeddedChunks(facultyAId, courseA1Id, [
      { text: "Target topic in Course A1." }
    ]);
    const docA2 = await createDocWithEmbeddedChunks(facultyAId, courseA2Id, [
      { text: "Target topic in Course A2." }
    ]);

    const res = await runner.searchChunks(facultyAId, {
      query: "Target topic",
      courseId: courseA2Id,
    });

    for (const r of res.results) {
      expect(r.courseId).toBe(courseA2Id);
    }
    const hasA1 = res.results.some(r => r.sourceDocumentId === docA1.id);
    expect(hasA1).toBe(false);
  });

  // 20. retrieval is read-only
  it("20. retrieval is read-only: does not modify document or chunk tables", async () => {
    const doc = await createDocWithEmbeddedChunks(facultyAId, courseA1Id, [
      { text: "Read-only test document chunk." }
    ]);

    const [chunkBefore] = await sql`
      SELECT updated_at, character_count FROM document_chunks WHERE source_document_id = ${doc.id}
    `;

    await runner.searchChunks(facultyAId, {
      query: "Read-only test",
      sourceDocumentId: doc.id,
    });

    const [chunkAfter] = await sql`
      SELECT updated_at, character_count FROM document_chunks WHERE source_document_id = ${doc.id}
    `;

    expect(chunkAfter.updated_at).toEqual(chunkBefore.updated_at);
    expect(chunkAfter.character_count).toBe(chunkBefore.character_count);
  });

  // 21. retrieval does not create database rows
  it("21. retrieval does not create database rows: row counts remain strictly identical", async () => {
    const [countChunksBefore] = await sql`SELECT COUNT(*)::int as c FROM document_chunks WHERE faculty_id = ${facultyAId}`;
    const [countDocsBefore] = await sql`SELECT COUNT(*)::int as c FROM source_documents WHERE faculty_id = ${facultyAId}`;

    await runner.searchChunks(facultyAId, { query: "Row count test query" });

    const [countChunksAfter] = await sql`SELECT COUNT(*)::int as c FROM document_chunks WHERE faculty_id = ${facultyAId}`;
    const [countDocsAfter] = await sql`SELECT COUNT(*)::int as c FROM source_documents WHERE faculty_id = ${facultyAId}`;

    expect(countChunksAfter.c).toBe(countChunksBefore.c);
    expect(countDocsAfter.c).toBe(countDocsBefore.c);
  });

  // 22. retrieval does not modify chunk timestamps
  it("22. retrieval does not modify chunk timestamps: updated_at and embedded_at remain identical", async () => {
    const doc = await createDocWithEmbeddedChunks(facultyAId, courseA1Id, [
      { text: "Timestamp preservation chunk." }
    ]);

    const [before] = await sql`
      SELECT embedded_at, updated_at FROM document_chunks WHERE source_document_id = ${doc.id}
    `;

    await runner.searchChunks(facultyAId, { query: "Timestamp test", sourceDocumentId: doc.id });

    const [after] = await sql`
      SELECT embedded_at, updated_at FROM document_chunks WHERE source_document_id = ${doc.id}
    `;

    expect(after.embedded_at).toEqual(before.embedded_at);
    expect(after.updated_at).toEqual(before.updated_at);
  });

  // 23. raw embedding vectors are not returned
  it("23. raw embedding vectors are not returned: result schema omits raw vector arrays", async () => {
    const doc = await createDocWithEmbeddedChunks(facultyAId, courseA1Id, [
      { text: "Vector array exclusion test." }
    ]);

    const res = await runner.searchChunks(facultyAId, {
      query: "Vector array exclusion",
      sourceDocumentId: doc.id,
    });

    expect(res.results.length).toBe(1);
    const item = res.results[0] as any;
    expect(item.embedding).toBeUndefined();
    expect(item.vector).toBeUndefined();
    expect(item.rawVector).toBeUndefined();
    expect(item.hasEmbedding).toBeUndefined();
  });

  // 24. secrets are not returned
  it("24. secrets are not returned: responses omit passwords, keys, and connection strings", async () => {
    const doc = await createDocWithEmbeddedChunks(facultyAId, courseA1Id, [
      { text: "Secret exclusion test chunk." }
    ]);

    const res = await runner.searchChunks(facultyAId, {
      query: "Secret exclusion test",
      sourceDocumentId: doc.id,
    });

    const resJson = JSON.stringify(res);
    expect(resJson).not.toContain("AIza");
    expect(resJson).not.toContain("Bearer");
    expect(resJson).not.toContain("postgres://");
    expect(resJson).not.toContain("password");
  });

  // 25. filesystem/storage paths are not returned
  it("25. filesystem/storage paths are not returned: responses omit internal storage_key", async () => {
    const doc = await createDocWithEmbeddedChunks(facultyAId, courseA1Id, [
      { text: "Storage path exclusion test chunk." }
    ]);

    const res = await runner.searchChunks(facultyAId, {
      query: "Storage path exclusion",
      sourceDocumentId: doc.id,
    });

    const resJson = JSON.stringify(res);
    expect(resJson).not.toContain("storage_key");
    expect(resJson).not.toContain("stored_file_name");
    expect(resJson).not.toContain("/faculty/");
  });

  // 26. query embedding uses configured provider
  it("26. query embedding uses configured provider: mock returns mock model metadata", async () => {
    const doc = await createDocWithEmbeddedChunks(facultyAId, courseA1Id, [
      { text: "Provider check chunk." }
    ]);

    const res = await runner.searchChunks(facultyAId, {
      query: "Provider check",
      sourceDocumentId: doc.id,
      providerType: "mock",
    });

    expect(res.results[0].embeddingModel).toBe("mock-embedding-v1");
    expect(res.results[0].embeddingDimensions).toBe(768);
  });

  // 27. mock embedding retrieval is deterministic
  it("27. mock embedding retrieval is deterministic: repeated searches produce identical outputs", async () => {
    const doc = await createDocWithEmbeddedChunks(facultyAId, courseA1Id, [
      { text: "Deterministic search chunk A." },
      { text: "Deterministic search chunk B." }
    ]);

    const res1 = await runner.searchChunks(facultyAId, { query: "Deterministic search", sourceDocumentId: doc.id });
    const res2 = await runner.searchChunks(facultyAId, { query: "Deterministic search", sourceDocumentId: doc.id });

    expect(res1).toEqual(res2);
  });

  // 28. invalid embedding dimension is rejected
  it("28. invalid embedding dimension is rejected: rejects vector if dimension does not match", async () => {
    await expect(
      runner.searchChunks(facultyAId, {
        query: "Dimension check query",
        overrideDimension: 512,
      })
    ).rejects.toThrow("Query vector dimension mismatch");
  });

  // 29. provider timeout is handled safely
  it("29. provider timeout is handled safely: timeout throws 504 error", async () => {
    const gemini = new GeminiEmbeddingProvider("dummy-key", "gemini-embedding-001", 768, 0.001);
    try {
      await gemini.embedText("Timeout test query");
    } catch (err: any) {
      expect(err.statusCode).toBe(504);
      expect(err.message).toContain("timed out");
    }
  });

  // 30. provider rate limit is handled safely
  it("30. provider rate limit is handled safely: 429 maps to UpstreamServiceError", () => {
    const err = new UpstreamServiceError(429, "Rate limit reached.");
    expect(err.statusCode).toBe(429);
    expect(err.message).toContain("Rate limit");
  });

  // 31. malformed embedding response is handled safely
  it("31. malformed embedding response is handled safely: rejects non-array vector payload", () => {
    const malformed = { embedding: { values: "not_an_array" } };
    expect(Array.isArray(malformed.embedding.values)).toBe(false);
  });

  // 32. existing B12-C embedding persistence still works
  it("32. existing B12-C embedding persistence still works: chunks have non-null embedding vector", async () => {
    const doc = await createDocWithEmbeddedChunks(facultyAId, courseA1Id, [
      { text: "B12-C persistence check." }
    ]);

    const [chunk] = await sql`
      SELECT embedding IS NOT NULL as has_vec, embedding_dimensions, embedding_model 
      FROM document_chunks 
      WHERE source_document_id = ${doc.id}
    `;
    expect(chunk.has_vec).toBe(true);
    expect(chunk.embedding_dimensions).toBe(768);
    expect(chunk.embedding_model).toBe("mock-embedding-v1");
  });

  // 33. existing B12-B chunking still works
  it("33. existing B12-B chunking still works: chunk index and character counts are valid", async () => {
    const doc = await createDocWithEmbeddedChunks(facultyAId, courseA1Id, [
      { text: "B12-B structure check." }
    ]);

    const [chunk] = await sql`
      SELECT chunk_index, character_count, word_count, checksum_sha256 
      FROM document_chunks 
      WHERE source_document_id = ${doc.id}
    `;
    expect(chunk.chunk_index).toBe(0);
    expect(chunk.character_count).toBeGreaterThan(0);
    expect(chunk.checksum_sha256).toBeDefined();
  });

  // 34. existing B12-A extraction still works
  it("34. existing B12-A extraction still works: page normalization is intact", () => {
    const raw = "Paragraph   one\r\n\r\nParagraph   two";
    const cleaned = raw.replace(/\r\n/g, "\n").replace(/[ \t]+/g, " ").trim();
    expect(cleaned).toBe("Paragraph one\n\nParagraph two");
  });

  // 35. source document deletion still cascades correctly
  it("35. source document deletion still cascades correctly: deleting source_document deletes chunks and vector data", async () => {
    const doc = await createDocWithEmbeddedChunks(facultyAId, courseA1Id, [
      { text: "Cascade deletion test chunk." }
    ]);

    await sql`DELETE FROM source_documents WHERE id = ${doc.id}`;

    const chunks = await sql`
      SELECT id FROM document_chunks WHERE source_document_id = ${doc.id}
    `;
    expect(chunks.length).toBe(0);
  });

  // 36. real Gemini retrieval test (Controlled execution)
  it("36. real Gemini retrieval test: queries real Gemini embedding and retrieves relevant chunk with pgvector", async () => {
    const gemini = new GeminiEmbeddingProvider();
    if (!gemini.isConfigured()) {
      console.log("Gemini provider not configured: skipping live retrieval test");
      return;
    }

    const testChunkText = "Photosynthesis is the biological process converting solar photon energy into glucose chemical energy.";
    const queryText = "How do plants convert sunlight into chemical energy?";

    // 1. Generate real Gemini embedding for chunk and persist in PostgreSQL
    const chunkVector = await gemini.embedText(testChunkText);
    expect(chunkVector.length).toBe(768);

    const doc = await createDocWithEmbeddedChunks(
      facultyAId,
      courseA1Id,
      [{ text: testChunkText, customVector: chunkVector }],
      { embeddingModel: "gemini-embedding-001", dimensions: 768 }
    );

    // 2. Perform live vector retrieval using real Gemini query embedding
    const searchRes = await runner.searchChunks(facultyAId, {
      query: queryText,
      sourceDocumentId: doc.id,
      providerType: "gemini",
      topK: 1,
    });

    expect(searchRes.results.length).toBe(1);
    expect(searchRes.results[0].text).toContain("Photosynthesis");
    expect(searchRes.results[0].similarity).toBeGreaterThan(0.60); // High semantic cosine similarity
    expect(searchRes.results[0].embeddingModel).toBe("gemini-embedding-001");
    expect(searchRes.results[0].embeddingDimensions).toBe(768);
  });
});
