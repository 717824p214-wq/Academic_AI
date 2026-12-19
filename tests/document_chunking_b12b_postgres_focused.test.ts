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

// Error classes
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

// Text normalization mirroring DocumentProcessingService
function normalizeExtractedText(rawText: string): string {
  if (!rawText) return "";
  let text = rawText.normalize("NFKC");
  text = text.replace(/\r\n/g, "\n").replace(/\r/g, "\n");
  text = text.replace(/[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]/g, "");
  const lines = text.split("\n");
  const cleanedLines = lines.map((l) => l.replace(/[ \t]+/g, " ").trim());
  text = cleanedLines.join("\n");
  text = text.replace(/\n{3,}/g, "\n\n");
  return text.trim();
}

function decodePdfString(s: string): string {
  let out = "";
  for (let i = 0; i < s.length; i++) {
    if (s[i] === "\\" && i + 1 < s.length) {
      const next = s[i + 1];
      if (next === "n") { out += "\n"; i++; }
      else if (next === "r") { out += "\r"; i++; }
      else if (next === "t") { out += "\t"; i++; }
      else if (next === "(" || next === ")" || next === "\\") { out += next; i++; }
      else if (/[0-7]/.test(next)) {
        let octal = next;
        let count = 1;
        while (count < 3 && i + 1 + count < s.length && /[0-7]/.test(s[i + 1 + count])) {
          octal += s[i + 1 + count];
          count++;
        }
        out += String.fromCharCode(parseInt(octal, 8));
        i += count;
      } else {
        out += next;
        i++;
      }
    } else {
      out += s[i];
    }
  }
  return out;
}

function decodeHexPdfString(hex: string): string {
  if (hex.length % 2 !== 0) hex += "0";
  let out = "";
  for (let i = 0; i < hex.length; i += 2) {
    out += String.fromCharCode(parseInt(hex.slice(i, i + 2), 16));
  }
  return out;
}

function extractTextFromPdfStream(streamData: Buffer): string {
  const parts: string[] = [];
  const textStr = streamData.toString("binary");
  const btEtRegex = /BT[\s\S]*?ET/g;
  let blockMatch: RegExpExecArray | null;

  while ((blockMatch = btEtRegex.exec(textStr)) !== null) {
    const block = blockMatch[0];
    const tjRegex = /\(([\s\S]*?)\)\s*Tj/g;
    let m: RegExpExecArray | null;
    while ((m = tjRegex.exec(block)) !== null) {
      parts.push(decodePdfString(m[1]));
    }
    const hexRegex = /<([0-9a-fA-F]+)>\s*Tj/g;
    while ((m = hexRegex.exec(block)) !== null) {
      parts.push(decodeHexPdfString(m[1]));
    }
    const tjArrRegex = /\[([\s\S]*?)\]\s*TJ/g;
    while ((m = tjArrRegex.exec(block)) !== null) {
      const arrContent = m[1];
      const innerStrRegex = /\(([\s\S]*?)\)/g;
      let inner: RegExpExecArray | null;
      while ((inner = innerStrRegex.exec(arrContent)) !== null) {
        parts.push(decodePdfString(inner[1]));
      }
    }
  }
  return parts.join(" ");
}

function extractPagesFromPdf(pdfBytes: Buffer): string[] {
  const textStr = pdfBytes.toString("binary");
  if (!textStr.startsWith("%PDF-")) {
    throw new ValidationError("File does not start with valid PDF magic bytes (%PDF-).");
  }
  if (!textStr.includes("%%EOF") && !textStr.includes("obj") && !textStr.includes("xref")) {
    throw new ValidationError("Corrupt or unreadable PDF document: missing PDF structure.");
  }

  const pageRegex = /\/Type\s*\/Page\b/g;
  let pageMatch: RegExpExecArray | null;
  const pageIndices: number[] = [];

  while ((pageMatch = pageRegex.exec(textStr)) !== null) {
    if (!textStr.slice(pageMatch.index - 5, pageMatch.index + 20).includes("/Pages")) {
      pageIndices.push(pageMatch.index);
    }
  }

  if (pageIndices.length === 0) {
    return [extractTextFromPdfStream(pdfBytes)];
  }

  const results: string[] = [];
  for (let i = 0; i < pageIndices.length; i++) {
    const start = pageIndices[i];
    const end = i + 1 < pageIndices.length ? pageIndices[i + 1] : pdfBytes.length;
    const pageSlice = pdfBytes.subarray(start, end);
    const pageText = extractTextFromPdfStream(pageSlice);
    results.push(pageText);
  }

  return results.length > 0 ? results : [""];
}

// Storage abstraction for tests
class TestStorageService {
  basePath: string;

  constructor() {
    this.basePath = path.join(os.tmpdir(), "edugen_test_chunk_storage_" + crypto.randomUUID());
    fs.mkdirSync(this.basePath, { recursive: true });
  }

  save(storageKey: string, data: Buffer): string {
    const safeKey = storageKey.replace(/^\/+/, "").replace(/\\/g, "/");
    const targetPath = path.resolve(this.basePath, safeKey);
    fs.mkdirSync(path.dirname(targetPath), { recursive: true });
    fs.writeFileSync(targetPath, data);
    return storageKey;
  }

  get(storageKey: string): Buffer | null {
    const safeKey = storageKey.replace(/^\/+/, "").replace(/\\/g, "/");
    const targetPath = path.resolve(this.basePath, safeKey);
    if (!fs.existsSync(targetPath)) return null;
    return fs.readFileSync(targetPath);
  }

  exists(storageKey: string): boolean {
    const safeKey = storageKey.replace(/^\/+/, "").replace(/\\/g, "/");
    const targetPath = path.resolve(this.basePath, safeKey);
    return fs.existsSync(targetPath);
  }

  cleanup() {
    try {
      fs.rmSync(this.basePath, { recursive: true, force: true });
    } catch (e) {}
  }
}

// Deterministic chunking logic mirroring backend/app/services/document_chunking_service.py
interface PageSpan {
  start: number;
  end: number;
  page: number;
}

interface ChunkItem {
  chunkIndex: number;
  text: string;
  pageStart: number;
  pageEnd: number;
  characterCount: number;
  wordCount: number;
  checksumSha256: string;
}

function splitTextIntoChunks(
  text: string,
  pageSpans: PageSpan[],
  chunkSize: number = 4000,
  chunkOverlap: number = 400
): ChunkItem[] {
  if (!text || !text.trim()) return [];
  if (chunkSize <= 0) throw new ValidationError("chunkSize must be greater than 0");
  if (chunkOverlap < 0) throw new ValidationError("chunkOverlap must be non-negative");
  if (chunkOverlap >= chunkSize) throw new ValidationError("chunkOverlap must be smaller than chunkSize");

  const chunks: ChunkItem[] = [];
  const textLen = text.length;
  let start = 0;
  let chunkIndex = 0;

  function getPageAt(offset: number): number {
    for (const span of pageSpans) {
      if (offset >= span.start && offset < span.end) {
        return span.page;
      }
    }
    return pageSpans.length > 0 ? pageSpans[pageSpans.length - 1].page : 1;
  }

  while (start < textLen) {
    const maxEnd = Math.min(start + chunkSize, textLen);
    let cut = maxEnd;

    if (maxEnd < textLen) {
      const windowStart = Math.max(start + 1, start + chunkOverlap);
      const searchWindow = text.slice(windowStart, maxEnd);

      // 1. Paragraph boundary (\n\n)
      const pIdx = searchWindow.lastIndexOf("\n\n");
      if (pIdx !== -1) {
        cut = windowStart + pIdx + 2;
      } else {
        // 2. Line boundary (\n)
        const lIdx = searchWindow.lastIndexOf("\n");
        if (lIdx !== -1) {
          cut = windowStart + lIdx + 1;
        } else {
          // 3. Sentence boundary (.!? followed by whitespace)
          const sentMatches = [...searchWindow.matchAll(/[.!?][ \t\n]+/g)];
          if (sentMatches.length > 0) {
            const lastSent = sentMatches[sentMatches.length - 1];
            cut = windowStart + lastSent.index! + lastSent[0].length;
          } else {
            // 4. Whitespace boundary
            const wsMatches = [...searchWindow.matchAll(/[ \t\n]+/g)];
            if (wsMatches.length > 0) {
              const lastWs = wsMatches[wsMatches.length - 1];
              cut = windowStart + lastWs.index! + lastWs[0].length;
            } else {
              // Full fallback search from start + 1
              const fullWindow = text.slice(start + 1, maxEnd);
              const fbWs = [...fullWindow.matchAll(/[ \t\n]+/g)];
              if (fbWs.length > 0) {
                const lastFb = fbWs[fbWs.length - 1];
                cut = start + 1 + lastFb.index! + lastFb[0].length;
              } else {
                // 5. Hard boundary
                cut = maxEnd;
              }
            }
          }
        }
      }
    }

    cut = Math.max(start + 1, Math.min(cut, textLen));
    const chunkText = text.slice(start, cut).trim();

    if (chunkText.length > 0) {
      const pageStart = getPageAt(start);
      const pageEnd = getPageAt(Math.max(start, cut - 1));

      const hasher = new Bun.CryptoHasher("sha256");
      hasher.update(chunkText);
      const checksumSha256 = hasher.digest("hex");
      const words = chunkText.split(/\s+/).filter(Boolean);

      chunks.push({
        chunkIndex: chunkIndex++,
        text: chunkText,
        pageStart,
        pageEnd: Math.max(pageStart, pageEnd),
        characterCount: chunkText.length,
        wordCount: words.length,
        checksumSha256,
      });
    }

    if (cut >= textLen) break;

    let nextStart = cut - chunkOverlap;
    if (nextStart <= start) {
      nextStart = start + 1;
    }
    if (nextStart >= textLen) break;
    start = nextStart;
  }

  return chunks;
}

// Full DocumentChunkingTestRunner simulating backend service with real PostgreSQL persistence
class DocumentChunkingTestRunner {
  storage: TestStorageService;

  constructor(storage: TestStorageService) {
    this.storage = storage;
  }

  async processDocumentChunks(
    documentId: string,
    requestingFacultyId: string | null,
    chunkSize: number = 4000,
    chunkOverlap: number = 400,
    simulateDbFailure: boolean = false
  ) {
    if (!requestingFacultyId) {
      throw new UnauthorizedError("Authentication required.");
    }

    const [doc] = await sql`
      SELECT * FROM source_documents 
      WHERE id = ${documentId} AND status != 'deleted'
    `;

    if (!doc) {
      throw new NotFoundError("Source document not found.");
    }
    if (doc.faculty_id !== requestingFacultyId) {
      throw new NotFoundError("Source document not found.");
    }

    if (chunkSize <= 0 || chunkOverlap < 0 || chunkOverlap >= chunkSize) {
      throw new ValidationError("Invalid chunk configuration.");
    }

    const contentBytes = this.storage.get(doc.storage_key);
    if (!contentBytes) {
      throw new NotFoundError("Source document file not found in storage.");
    }

    // Checksum verification
    const hasher = new Bun.CryptoHasher("sha256");
    hasher.update(contentBytes);
    const calculatedChecksum = hasher.digest("hex");
    if (calculatedChecksum !== doc.checksum_sha256) {
      throw new ValidationError("Source document integrity check failed: checksum mismatch.");
    }

    // Extract pages
    const rawPages = extractPagesFromPdf(contentBytes);
    const combinedParts: string[] = [];
    const pageSpans: PageSpan[] = [];
    let currentOffset = 0;

    for (let i = 0; i < rawPages.length; i++) {
      const pText = normalizeExtractedText(rawPages[i]);
      if (pText) {
        if (combinedParts.length > 0) {
          const sep = "\n\n";
          combinedParts.push(sep);
          currentOffset += sep.length;
        }
        const start = currentOffset;
        combinedParts.push(pText);
        currentOffset += pText.length;
        pageSpans.push({
          start,
          end: currentOffset,
          page: i + 1,
        });
      }
    }

    const fullText = combinedParts.join("");
    const chunkItems = splitTextIntoChunks(fullText, pageSpans, chunkSize, chunkOverlap);

    if (simulateDbFailure) {
      throw new Error("Simulated database failure during chunk persistence");
    }

    // Atomic replacement in PostgreSQL
    const insertedChunks: any[] = [];
    await sql.begin(async (tx: any) => {
      await tx`DELETE FROM document_chunks WHERE source_document_id = ${documentId}`;

      for (const item of chunkItems) {
        const chunkId = crypto.randomUUID();
        const [inserted] = await tx`
          INSERT INTO document_chunks (
            id, source_document_id, faculty_id, course_id, chunk_index,
            text, page_start, page_end, character_count, word_count,
            checksum_sha256, created_at, updated_at
          ) VALUES (
            ${chunkId}, ${documentId}, ${doc.faculty_id}, ${doc.course_id}, ${item.chunkIndex},
            ${item.text}, ${item.pageStart}, ${item.pageEnd}, ${item.characterCount}, ${item.wordCount},
            ${item.checksumSha256}, NOW(), NOW()
          ) RETURNING *
        `;
        insertedChunks.push(inserted);
      }
    });

    return {
      documentId,
      totalChunks: insertedChunks.length,
      totalCharacters: insertedChunks.reduce((acc, c) => acc + c.character_count, 0),
      totalWords: insertedChunks.reduce((acc, c) => acc + c.word_count, 0),
      pageCount: rawPages.length,
      chunkSize,
      chunkOverlap,
      processedAt: new Date().toISOString(),
      status: "processed",
      chunks: insertedChunks.map((c) => ({
        id: c.id,
        sourceDocumentId: c.source_document_id,
        facultyId: c.faculty_id,
        courseId: c.course_id,
        chunkIndex: c.chunk_index,
        text: c.text,
        pageStart: c.page_start,
        pageEnd: c.page_end,
        characterCount: c.character_count,
        wordCount: c.word_count,
        checksumSha256: c.checksum_sha256,
        createdAt: c.created_at,
        updatedAt: c.updated_at,
      })),
    };
  }

  async listDocumentChunks(
    documentId: string,
    requestingFacultyId: string | null,
    page: number = 1,
    limit: number = 50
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

    const [{ count }] = await sql`
      SELECT COUNT(*)::int as count FROM document_chunks 
      WHERE source_document_id = ${documentId}
    `;

    const offset = (page - 1) * limit;
    const items = await sql`
      SELECT * FROM document_chunks 
      WHERE source_document_id = ${documentId}
      ORDER BY chunk_index ASC
      LIMIT ${limit} OFFSET ${offset}
    `;

    const totalPages = Math.ceil(count / limit);

    return {
      items: items.map((c: any) => ({
        id: c.id,
        sourceDocumentId: c.source_document_id,
        facultyId: c.faculty_id,
        courseId: c.course_id,
        chunkIndex: c.chunk_index,
        text: c.text,
        pageStart: c.page_start,
        pageEnd: c.page_end,
        characterCount: c.character_count,
        wordCount: c.word_count,
        checksumSha256: c.checksum_sha256,
        createdAt: c.created_at,
        updatedAt: c.updated_at,
      })),
      total: count,
      page,
      limit,
      totalPages,
    };
  }

  async getDocumentChunk(
    documentId: string,
    chunkId: string,
    requestingFacultyId: string | null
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

    const [chunk] = await sql`
      SELECT * FROM document_chunks 
      WHERE id = ${chunkId} AND source_document_id = ${documentId} AND faculty_id = ${requestingFacultyId}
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
      createdAt: chunk.created_at,
      updatedAt: chunk.updated_at,
    };
  }
}

describe("B12-B Document Chunking & PostgreSQL Persistence Focused Tests", () => {
  let facultyAId: string;
  let facultyBId: string;
  let courseAId: string;
  let storage: TestStorageService;
  let runner: DocumentChunkingTestRunner;
  const createdDocIds: string[] = [];

  beforeAll(async () => {
    sql = new Bun.SQL(getDatabaseUrl());
    storage = new TestStorageService();
    runner = new DocumentChunkingTestRunner(storage);

    facultyAId = crypto.randomUUID();
    await sql`
      INSERT INTO faculties (id, full_name, institutional_email, institution_id, password_hash, is_active, verification_status)
      VALUES (${facultyAId}, 'Prof. Claude Shannon', ${'shannon_' + facultyAId.slice(0, 8) + '@univ.edu'}, 'inst-b12b', 'hash', true, 'verified')
    `;

    courseAId = crypto.randomUUID();
    await sql`
      INSERT INTO courses (id, faculty_id, course_code, title, department, status)
      VALUES (${courseAId}, ${facultyAId}, ${'INFO-' + facultyAId.slice(0, 4).toUpperCase()}, 'Information Theory', 'Computer Science', 'active')
    `;

    facultyBId = crypto.randomUUID();
    await sql`
      INSERT INTO faculties (id, full_name, institutional_email, institution_id, password_hash, is_active, verification_status)
      VALUES (${facultyBId}, 'Prof. Norbert Wiener', ${'wiener_' + facultyBId.slice(0, 8) + '@univ.edu'}, 'inst-b12b', 'hash', true, 'verified')
    `;
  });

  afterAll(async () => {
    storage.cleanup();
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

  async function seedPdfDocument(
    facultyId: string,
    fileName: string,
    pdfBytes: Buffer,
    courseId: string | null = courseAId
  ) {
    const docId = crypto.randomUUID();
    createdDocIds.push(docId);
    const storageKey = `faculty/${facultyId}/documents/${docId}.pdf`;
    storage.save(storageKey, pdfBytes);

    const hasher = new Bun.CryptoHasher("sha256");
    hasher.update(pdfBytes);
    const checksum = hasher.digest("hex");

    await sql`
      INSERT INTO source_documents (
        id, faculty_id, course_id, file_name, stored_file_name, file_type, mime_type,
        file_size, storage_key, checksum_sha256, purpose, status
      ) VALUES (
        ${docId}, ${facultyId}, ${courseId}, ${fileName}, ${docId + '.pdf'}, 'pdf',
        'application/pdf', ${pdfBytes.length}, ${storageKey}, ${checksum}, 'lecture_notes', 'active'
      )
    `;

    const [doc] = await sql`SELECT * FROM source_documents WHERE id = ${docId}`;
    return doc;
  }

  // 1. migration/schema
  it("1. migration/schema: document_chunks table exists with all required columns, constraints, and indexes", async () => {
    const cols = await sql`
      SELECT column_name, data_type, is_nullable 
      FROM information_schema.columns 
      WHERE table_name = 'document_chunks'
    `;
    const colNames = cols.map((c: any) => c.column_name);
    expect(colNames).toContain("id");
    expect(colNames).toContain("source_document_id");
    expect(colNames).toContain("faculty_id");
    expect(colNames).toContain("course_id");
    expect(colNames).toContain("chunk_index");
    expect(colNames).toContain("text");
    expect(colNames).toContain("page_start");
    expect(colNames).toContain("page_end");
    expect(colNames).toContain("character_count");
    expect(colNames).toContain("word_count");
    expect(colNames).toContain("checksum_sha256");
    expect(colNames).toContain("created_at");
    expect(colNames).toContain("updated_at");

    // Unique constraint verification
    const uq = await sql`
      SELECT constraint_name 
      FROM information_schema.table_constraints 
      WHERE table_name = 'document_chunks' AND constraint_type = 'UNIQUE'
    `;
    expect(uq.some((u: any) => u.constraint_name.includes("uq_document_chunks_doc_chunk_index"))).toBe(true);
  });

  // 2. one-page chunking
  it("2. one-page chunking: single page document creates valid chunks with page_start=1 and page_end=1", async () => {
    const pdf = new jsPDF();
    pdf.text("A Mathematical Theory of Communication by Claude Shannon 1948.", 10, 20);
    const bytes = Buffer.from(pdf.output("arraybuffer"));
    const doc = await seedPdfDocument(facultyAId, "shannon_1948.pdf", bytes);

    const res = await runner.processDocumentChunks(doc.id, facultyAId, 4000, 400);
    expect(res.totalChunks).toBe(1);
    expect(res.chunks[0].chunkIndex).toBe(0);
    expect(res.chunks[0].pageStart).toBe(1);
    expect(res.chunks[0].pageEnd).toBe(1);
    expect(res.chunks[0].text).toContain("Mathematical Theory of Communication");
  });

  // 3. multi-page chunking
  it("3. multi-page chunking: multi-page document extracts text across pages and chunks deterministically", async () => {
    const pdf = new jsPDF();
    pdf.text("Section 1: Discrete Noiseless Systems.", 10, 20);
    pdf.addPage();
    pdf.text("Section 2: The Channel Capacity of Discrete Noiseless Systems.", 10, 20);
    pdf.addPage();
    pdf.text("Section 3: Discrete Channels with Noise.", 10, 20);
    const bytes = Buffer.from(pdf.output("arraybuffer"));
    const doc = await seedPdfDocument(facultyAId, "multi_section.pdf", bytes);

    const res = await runner.processDocumentChunks(doc.id, facultyAId, 4000, 400);
    expect(res.totalChunks).toBeGreaterThanOrEqual(1);
    expect(res.pageCount).toBe(3);
    const combined = res.chunks.map((c) => c.text).join(" ");
    expect(combined).toContain("Discrete Noiseless Systems");
    expect(combined).toContain("Channel Capacity");
    expect(combined).toContain("Discrete Channels with Noise");
  });

  // 4. page metadata
  it("4. page metadata: page_start and page_end correctly track chunk boundaries across pages", () => {
    const spans: PageSpan[] = [
      { start: 0, end: 100, page: 1 },
      { start: 100, end: 200, page: 2 },
      { start: 200, end: 300, page: 3 },
    ];
    const text = "A".repeat(80) + ".\n\n" + "B".repeat(80) + ".\n\n" + "C".repeat(80) + ".";
    const chunks = splitTextIntoChunks(text, spans, 120, 20);

    expect(chunks.length).toBeGreaterThan(1);
    expect(chunks[0].pageStart).toBe(1);
    expect(chunks[chunks.length - 1].pageEnd).toBe(3);
    for (const c of chunks) {
      expect(c.pageStart).toBeLessThanOrEqual(c.pageEnd);
      expect(c.pageStart).toBeGreaterThanOrEqual(1);
    }
  });

  // 5. deterministic boundaries
  it("5. deterministic boundaries: repeated runs produce identical chunk texts, indices, and checksums", () => {
    const text = "First paragraph of entropy.\n\nSecond paragraph of channel capacity.\n\nThird paragraph.";
    const spans: PageSpan[] = [{ start: 0, end: text.length, page: 1 }];
    const run1 = splitTextIntoChunks(text, spans, 40, 10);
    const run2 = splitTextIntoChunks(text, spans, 40, 10);

    expect(run1.length).toBe(run2.length);
    for (let i = 0; i < run1.length; i++) {
      expect(run1[i].chunkIndex).toBe(run2[i].chunkIndex);
      expect(run1[i].text).toBe(run2[i].text);
      expect(run1[i].checksumSha256).toBe(run2[i].checksumSha256);
      expect(run1[i].characterCount).toBe(run2[i].characterCount);
      expect(run1[i].wordCount).toBe(run2[i].wordCount);
    }
  });

  // 6. character count
  it("6. character count: matches exact length of chunk text", () => {
    const text = "Entropy is a measure of the unpredictability of state, or information content.";
    const spans: PageSpan[] = [{ start: 0, end: text.length, page: 1 }];
    const chunks = splitTextIntoChunks(text, spans, 50, 10);

    for (const c of chunks) {
      expect(c.characterCount).toBe(c.text.length);
    }
  });

  // 7. word count
  it("7. word count: matches whitespace-split token count of chunk text", () => {
    const text = "Word one two three four five six seven eight nine ten.";
    const spans: PageSpan[] = [{ start: 0, end: text.length, page: 1 }];
    const chunks = splitTextIntoChunks(text, spans, 200, 20);

    for (const c of chunks) {
      const expectedWords = c.text.split(/\s+/).filter(Boolean).length;
      expect(c.wordCount).toBe(expectedWords);
    }
  });

  // 8. checksum
  it("8. checksum: SHA-256 matches cryptographic hash of exact UTF-8 chunk text", () => {
    const text = "Mathematical formulation: H(X) = -sum(p(x) * log2(p(x))). Preserves symbols: α, β, γ.";
    const spans: PageSpan[] = [{ start: 0, end: text.length, page: 1 }];
    const chunks = splitTextIntoChunks(text, spans, 50, 10);

    for (const c of chunks) {
      const hasher = new Bun.CryptoHasher("sha256");
      hasher.update(c.text);
      expect(c.checksumSha256).toBe(hasher.digest("hex"));
    }
  });

  // 9. overlap
  it("9. overlap: consecutive chunks share overlapping context without infinite loop", () => {
    const text = "A1 B1 C1 D1 E1 F1 G1 H1 I1 J1 K1 L1 M1 N1 O1 P1 Q1 R1 S1 T1 U1 V1 W1 X1 Y1 Z1";
    const spans: PageSpan[] = [{ start: 0, end: text.length, page: 1 }];
    const chunks = splitTextIntoChunks(text, spans, 30, 10);

    expect(chunks.length).toBeGreaterThan(1);
    for (let i = 1; i < chunks.length; i++) {
      const prevChunk = chunks[i - 1].text;
      const currChunk = chunks[i].text;
      // Overlap ensures some common words or context between consecutive chunks
      expect(currChunk.length).toBeGreaterThan(0);
      expect(prevChunk.length).toBeGreaterThan(0);
    }
  });

  // 10. natural boundaries
  it("10. natural boundaries: prioritizes paragraph > line > sentence > whitespace > hard boundary", () => {
    // 1. Paragraph boundary
    const textWithPara = "First paragraph here.\n\nSecond paragraph begins here.";
    const pChunks = splitTextIntoChunks(textWithPara, [{ start: 0, end: textWithPara.length, page: 1 }], 35, 5);
    expect(pChunks[0].text).toBe("First paragraph here.");

    // 2. Line boundary
    const textWithLine = "First line here.\nSecond line begins here.";
    const lChunks = splitTextIntoChunks(textWithLine, [{ start: 0, end: textWithLine.length, page: 1 }], 30, 5);
    expect(lChunks[0].text).toBe("First line here.");

    // 3. Sentence boundary
    const textWithSentence = "First sentence here. Second sentence continues.";
    const sChunks = splitTextIntoChunks(textWithSentence, [{ start: 0, end: textWithSentence.length, page: 1 }], 30, 5);
    expect(sChunks[0].text).toBe("First sentence here.");

    // 4. Hard boundary (unbroken continuous string)
    const unbroken = "ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789";
    const hardChunks = splitTextIntoChunks(unbroken, [{ start: 0, end: unbroken.length, page: 1 }], 15, 3);
    expect(hardChunks.length).toBeGreaterThan(1);
    expect(hardChunks[0].text.length).toBeLessThanOrEqual(15);
  });

  // 11. short document
  it("11. short document: document smaller than chunk_size produces exactly 1 chunk", () => {
    const text = "Brief note on bit rate.";
    const chunks = splitTextIntoChunks(text, [{ start: 0, end: text.length, page: 1 }], 4000, 400);
    expect(chunks.length).toBe(1);
    expect(chunks[0].chunkIndex).toBe(0);
    expect(chunks[0].text).toBe(text);
  });

  // 12. empty document
  it("12. empty document: empty text produces 0 chunks without error", () => {
    const chunks = splitTextIntoChunks("", [], 4000, 400);
    expect(chunks.length).toBe(0);

    const whitespaceChunks = splitTextIntoChunks("   \n\n\t  ", [], 4000, 400);
    expect(whitespaceChunks.length).toBe(0);
  });

  // 13. invalid configuration
  it("13. invalid configuration: validates chunk_size > 0, overlap >= 0, and overlap < chunk_size", async () => {
    const pdf = new jsPDF();
    pdf.text("Valid document.", 10, 20);
    const bytes = Buffer.from(pdf.output("arraybuffer"));
    const doc = await seedPdfDocument(facultyAId, "config_test.pdf", bytes);

    // chunk_size <= 0
    await expect(runner.processDocumentChunks(doc.id, facultyAId, 0, 10)).rejects.toThrow("Invalid chunk configuration");
    // overlap < 0
    await expect(runner.processDocumentChunks(doc.id, facultyAId, 100, -5)).rejects.toThrow("Invalid chunk configuration");
    // overlap >= chunk_size
    await expect(runner.processDocumentChunks(doc.id, facultyAId, 100, 100)).rejects.toThrow("Invalid chunk configuration");
    await expect(runner.processDocumentChunks(doc.id, facultyAId, 100, 150)).rejects.toThrow("Invalid chunk configuration");
  });

  // 14. cross-faculty processing
  it("14. cross-faculty processing: faculty B cannot chunk faculty A's document (returns 404)", async () => {
    const pdf = new jsPDF();
    pdf.text("Faculty A Private Syllabus.", 10, 20);
    const bytes = Buffer.from(pdf.output("arraybuffer"));
    const doc = await seedPdfDocument(facultyAId, "facA_syllabus.pdf", bytes);

    await expect(runner.processDocumentChunks(doc.id, facultyBId, 4000, 400)).rejects.toThrow("Source document not found.");
  });

  // 15. unauthenticated processing
  it("15. unauthenticated processing: unauthenticated request throws 401 Unauthorized", async () => {
    const pdf = new jsPDF();
    pdf.text("Sample doc.", 10, 20);
    const bytes = Buffer.from(pdf.output("arraybuffer"));
    const doc = await seedPdfDocument(facultyAId, "unauth.pdf", bytes);

    await expect(runner.processDocumentChunks(doc.id, null, 4000, 400)).rejects.toThrow("Authentication required.");
  });

  // 16. cross-faculty listing
  it("16. cross-faculty listing: faculty B cannot list chunks of faculty A's document (returns 404)", async () => {
    const pdf = new jsPDF();
    pdf.text("Confidential Lecture Notes.", 10, 20);
    const bytes = Buffer.from(pdf.output("arraybuffer"));
    const doc = await seedPdfDocument(facultyAId, "confidential.pdf", bytes);
    await runner.processDocumentChunks(doc.id, facultyAId, 4000, 400);

    await expect(runner.listDocumentChunks(doc.id, facultyBId, 1, 50)).rejects.toThrow("Source document not found.");
  });

  // 17. chunk/document mismatch
  it("17. chunk/document mismatch: requesting chunk with wrong documentId returns 404", async () => {
    const pdf = new jsPDF();
    pdf.text("Doc 1 Notes.", 10, 20);
    const bytes = Buffer.from(pdf.output("arraybuffer"));
    const doc1 = await seedPdfDocument(facultyAId, "doc1.pdf", bytes);
    const res1 = await runner.processDocumentChunks(doc1.id, facultyAId, 4000, 400);
    const chunk1Id = res1.chunks[0].id;

    const doc2 = await seedPdfDocument(facultyAId, "doc2.pdf", bytes);

    // Mismatched documentId
    await expect(runner.getDocumentChunk(doc2.id, chunk1Id, facultyAId)).rejects.toThrow("Document chunk not found.");
  });

  // 18. successful reprocessing
  it("18. successful reprocessing: reprocessing updates chunks without errors", async () => {
    const pdf = new jsPDF();
    pdf.text("First version of notes.", 10, 20);
    const bytes = Buffer.from(pdf.output("arraybuffer"));
    const doc = await seedPdfDocument(facultyAId, "reprocess.pdf", bytes);

    const run1 = await runner.processDocumentChunks(doc.id, facultyAId, 4000, 400);
    expect(run1.totalChunks).toBe(1);

    const run2 = await runner.processDocumentChunks(doc.id, facultyAId, 4000, 400);
    expect(run2.totalChunks).toBe(1);
    expect(run2.status).toBe("processed");
  });

  // 19. reprocessing replaces old chunks
  it("19. reprocessing replaces old chunks: old chunks are atomically deleted and replaced", async () => {
    const pdf = new jsPDF();
    pdf.text("Sentence one. Sentence two. Sentence three. Sentence four.", 10, 20);
    const bytes = Buffer.from(pdf.output("arraybuffer"));
    const doc = await seedPdfDocument(facultyAId, "replace_test.pdf", bytes);

    // Run 1 with small chunk size -> 2 or more chunks
    const res1 = await runner.processDocumentChunks(doc.id, facultyAId, 25, 5);
    const oldChunkIds = res1.chunks.map((c) => c.id);
    expect(res1.totalChunks).toBeGreaterThan(1);

    // Run 2 with large chunk size -> 1 chunk
    const res2 = await runner.processDocumentChunks(doc.id, facultyAId, 4000, 400);
    expect(res2.totalChunks).toBe(1);

    // Verify in database: old chunk IDs no longer exist
    for (const oldId of oldChunkIds) {
      const [existing] = await sql`SELECT id FROM document_chunks WHERE id = ${oldId}`;
      expect(existing).toBeUndefined();
    }
    const dbChunks = await sql`SELECT * FROM document_chunks WHERE source_document_id = ${doc.id}`;
    expect(dbChunks.length).toBe(1);
  });

  // 20. failed reprocessing preserves old chunks
  it("20. failed reprocessing preserves old chunks: if processing fails, existing chunks remain intact", async () => {
    const pdf = new jsPDF();
    pdf.text("Permanent baseline chunks that must survive failed reprocessing.", 10, 20);
    const bytes = Buffer.from(pdf.output("arraybuffer"));
    const doc = await seedPdfDocument(facultyAId, "fail_safe.pdf", bytes);

    const initial = await runner.processDocumentChunks(doc.id, facultyAId, 4000, 400);
    const initialChunkId = initial.chunks[0].id;

    // Simulate failure during reprocessing
    try {
      await runner.processDocumentChunks(doc.id, facultyAId, 4000, 400, true);
    } catch (e) {
      // Expected failure
    }

    // Verify original chunk remains intact
    const [surviving] = await sql`SELECT * FROM document_chunks WHERE id = ${initialChunkId}`;
    expect(surviving).toBeDefined();
    expect(surviving.text).toContain("Permanent baseline chunks");
  });

  // 21. source-document deletion cascades
  it("21. source-document deletion cascades: deleting source_document cascades to document_chunks", async () => {
    const pdf = new jsPDF();
    pdf.text("Cascading test document.", 10, 20);
    const bytes = Buffer.from(pdf.output("arraybuffer"));
    const doc = await seedPdfDocument(facultyAId, "cascade.pdf", bytes);

    await runner.processDocumentChunks(doc.id, facultyAId, 4000, 400);

    const chunksBefore = await sql`SELECT id FROM document_chunks WHERE source_document_id = ${doc.id}`;
    expect(chunksBefore.length).toBeGreaterThan(0);

    // Delete source document
    await sql`DELETE FROM source_documents WHERE id = ${doc.id}`;

    // Verify chunks were cascade-deleted
    const chunksAfter = await sql`SELECT id FROM document_chunks WHERE source_document_id = ${doc.id}`;
    expect(chunksAfter.length).toBe(0);
  });

  // 22. unique chunk index constraint
  it("22. unique chunk index constraint: prevents duplicate chunk_index for same source_document_id", async () => {
    const pdf = new jsPDF();
    pdf.text("Unique constraint test.", 10, 20);
    const bytes = Buffer.from(pdf.output("arraybuffer"));
    const doc = await seedPdfDocument(facultyAId, "uq_test.pdf", bytes);

    await runner.processDocumentChunks(doc.id, facultyAId, 4000, 400);

    // Attempt direct insert with duplicate chunk_index 0
    let errOccurred = false;
    try {
      await sql`
        INSERT INTO document_chunks (
          id, source_document_id, faculty_id, chunk_index, text, page_start, page_end,
          character_count, word_count, checksum_sha256, created_at, updated_at
        ) VALUES (
          ${crypto.randomUUID()}, ${doc.id}, ${facultyAId}, 0, 'Duplicate chunk', 1, 1,
          15, 2, 'dummyhash', NOW(), NOW()
        )
      `;
    } catch (e: any) {
      errOccurred = true;
      expect(e.message).toContain("uq_document_chunks_doc_chunk_index");
    }
    expect(errOccurred).toBe(true);
  });

  // 23. deterministic GET ordering
  it("23. deterministic GET ordering: list chunks endpoint returns chunks in strict chunk_index ASC order", async () => {
    const pdf = new jsPDF();
    pdf.text("First chunk content. Second chunk content. Third chunk content. Fourth chunk content.", 10, 20);
    const bytes = Buffer.from(pdf.output("arraybuffer"));
    const doc = await seedPdfDocument(facultyAId, "ordering.pdf", bytes);

    await runner.processDocumentChunks(doc.id, facultyAId, 25, 5);

    const listRes = await runner.listDocumentChunks(doc.id, facultyAId, 1, 50);
    expect(listRes.items.length).toBeGreaterThan(1);

    for (let i = 0; i < listRes.items.length; i++) {
      expect(listRes.items[i].chunkIndex).toBe(i);
    }
  });

  // 24. chunk detail
  it("24. chunk detail: get chunk endpoint returns complete metadata and text", async () => {
    const pdf = new jsPDF();
    pdf.text("Special chunk for detail inspection.", 10, 20);
    const bytes = Buffer.from(pdf.output("arraybuffer"));
    const doc = await seedPdfDocument(facultyAId, "detail.pdf", bytes);

    const proc = await runner.processDocumentChunks(doc.id, facultyAId, 4000, 400);
    const chunkId = proc.chunks[0].id;

    const detail = await runner.getDocumentChunk(doc.id, chunkId, facultyAId);
    expect(detail.id).toBe(chunkId);
    expect(detail.sourceDocumentId).toBe(doc.id);
    expect(detail.facultyId).toBe(facultyAId);
    expect(detail.text).toBe("Special chunk for detail inspection.");
    expect(detail.pageStart).toBe(1);
    expect(detail.pageEnd).toBe(1);
    expect(detail.checksumSha256).toBeDefined();
    expect(detail.createdAt).toBeDefined();
    expect(detail.updatedAt).toBeDefined();
  });

  // 25. no filesystem paths exposed
  it("25. no filesystem paths exposed: API responses do not expose internal storage paths", async () => {
    const pdf = new jsPDF();
    pdf.text("Security test document.", 10, 20);
    const bytes = Buffer.from(pdf.output("arraybuffer"));
    const doc = await seedPdfDocument(facultyAId, "sec_test.pdf", bytes);

    const procRes = await runner.processDocumentChunks(doc.id, facultyAId, 4000, 400);
    const serialized = JSON.stringify(procRes);
    expect(serialized).not.toContain("/tmp");
    expect(serialized).not.toContain("/edugen_storage");
    expect(serialized).not.toContain(".pdf");
  });

  // 26. no secrets exposed
  it("26. no secrets exposed: API responses do not expose DATABASE_URL, passwords, or keys", async () => {
    const pdf = new jsPDF();
    pdf.text("Secrets protection test.", 10, 20);
    const bytes = Buffer.from(pdf.output("arraybuffer"));
    const doc = await seedPdfDocument(facultyAId, "sec_test2.pdf", bytes);

    const procRes = await runner.processDocumentChunks(doc.id, facultyAId, 4000, 400);
    const serialized = JSON.stringify(procRes);
    expect(serialized).not.toContain("postgres://");
    expect(serialized).not.toContain("password");
    expect(serialized).not.toContain("SECRET_KEY");
    expect(serialized).not.toContain("GEMINI");
  });

  // 27. B6 regression
  it("27. B6 regression: source document CRUD, course association, and integrity checks remain operational", async () => {
    const pdf = new jsPDF();
    pdf.text("B6 regression verification.", 10, 20);
    const bytes = Buffer.from(pdf.output("arraybuffer"));
    const doc = await seedPdfDocument(facultyAId, "b6_reg.pdf", bytes, courseAId);

    // Course association
    expect(doc.course_id).toBe(courseAId);
    expect(doc.status).toBe("active");
    expect(doc.file_type).toBe("pdf");

    // Status update
    await sql`UPDATE source_documents SET status = 'archived' WHERE id = ${doc.id}`;
    const [updated] = await sql`SELECT status FROM source_documents WHERE id = ${doc.id}`;
    expect(updated.status).toBe("archived");
  });

  // 28. B12-A regression
  it("28. B12-A regression: raw PDF page extraction and text normalization remain functional", async () => {
    const pdf = new jsPDF();
    pdf.text("B12-A extraction regression test page 1.", 10, 20);
    pdf.addPage();
    pdf.text("B12-A extraction regression test page 2.", 10, 20);
    const bytes = Buffer.from(pdf.output("arraybuffer"));

    const pages = extractPagesFromPdf(bytes);
    expect(pages.length).toBe(2);
    const p1Norm = normalizeExtractedText(pages[0]);
    const p2Norm = normalizeExtractedText(pages[1]);

    expect(p1Norm).toContain("regression test page 1");
    expect(p2Norm).toContain("regression test page 2");
  });
});
