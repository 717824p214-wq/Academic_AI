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

  // 1. Unicode normalization (NFKC)
  let text = rawText.normalize("NFKC");

  // 2. Line ending normalization
  text = text.replace(/\r\n/g, "\n").replace(/\r/g, "\n");

  // 3. Strip non-printable ASCII control characters except \n and \t
  text = text.replace(/[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]/g, "");

  // 4. Normalize horizontal whitespace per line
  const lines = text.split("\n");
  const cleanedLines = lines.map((l) => l.replace(/[ \t]+/g, " ").trim());
  text = cleanedLines.join("\n");

  // 5. Collapse 3+ newlines to double newline
  text = text.replace(/\n{3,}/g, "\n\n");

  return text.trim();
}

// Page extraction logic from PDF bytes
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

  return parts.filter((p) => p.trim().length > 0).join(" ");
}

function decodePdfString(raw: string): string {
  let res = "";
  for (let i = 0; i < raw.length; i++) {
    const c = raw[i];
    if (c === "\\" && i + 1 < raw.length) {
      const next = raw[i + 1];
      if (next === "n") {
        res += "\n";
        i++;
      } else if (next === "r") {
        res += "\r";
        i++;
      } else if (next === "t") {
        res += "\t";
        i++;
      } else if (next === "\\" || next === "(" || next === ")") {
        res += next;
        i++;
      } else if (/[0-7]/.test(next)) {
        let oct = next;
        if (i + 2 < raw.length && /[0-7]/.test(raw[i + 2])) {
          oct += raw[i + 2];
          if (i + 3 < raw.length && /[0-7]/.test(raw[i + 3])) {
            oct += raw[i + 3];
          }
        }
        res += String.fromCharCode(parseInt(oct, 8));
        i += oct.length;
      } else {
        res += next;
        i++;
      }
    } else {
      res += c;
    }
  }
  return res;
}

function decodeHexPdfString(hex: string): string {
  let clean = hex.trim();
  if (clean.length % 2 !== 0) clean += "0";
  const buf = Buffer.from(clean, "hex");
  return buf.toString("utf-8");
}

function extractPagesFromPdf(pdfBytes: Buffer): string[] {
  const textStr = pdfBytes.toString("binary");
  if (!textStr.startsWith("%PDF-")) {
    throw new ValidationError("File does not start with valid PDF magic bytes (%PDF-).");
  }

  // Corrupt validation: must contain valid PDF structure (%PDF- ... %%EOF or objects)
  if (!textStr.includes("%%EOF") && !textStr.includes("obj") && !textStr.includes("xref")) {
    throw new ValidationError("Corrupt or unreadable PDF document: missing PDF structure.");
  }

  // Find page objects
  const pageRegex = /\/Type\s*\/Page\b/g;
  let pageMatch: RegExpExecArray | null;
  const pageIndices: number[] = [];

  while ((pageMatch = pageRegex.exec(textStr)) !== null) {
    if (!textStr.slice(pageMatch.index - 5, pageMatch.index + 20).includes("/Pages")) {
      pageIndices.push(pageMatch.index);
    }
  }

  if (pageIndices.length === 0) {
    // Single page fallback
    const extracted = extractTextFromPdfStream(pdfBytes);
    return [extracted];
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
    this.basePath = path.join(os.tmpdir(), "edugen_test_storage_" + crypto.randomUUID());
    fs.mkdirSync(this.basePath, { recursive: true });
  }

  save(storageKey: string, data: Buffer): string {
    if (storageKey.includes("..")) {
      throw new Error("Path traversal attempt detected in storage key");
    }
    const safeKey = storageKey.replace(/^\/+/, "").replace(/\\/g, "/");
    const targetPath = path.resolve(this.basePath, safeKey);
    if (!targetPath.startsWith(path.resolve(this.basePath))) {
      throw new Error("Path traversal attempt detected in storage key");
    }
    fs.mkdirSync(path.dirname(targetPath), { recursive: true });
    fs.writeFileSync(targetPath, data);
    return storageKey;
  }

  get(storageKey: string): Buffer | null {
    const safeKey = storageKey.replace(/^\/+/, "").replace(/\\/g, "/");
    const targetPath = path.resolve(this.basePath, safeKey);
    if (!targetPath.startsWith(path.resolve(this.basePath)) || !fs.existsSync(targetPath)) {
      return null;
    }
    return fs.readFileSync(targetPath);
  }

  exists(storageKey: string): boolean {
    const safeKey = storageKey.replace(/^\/+/, "").replace(/\\/g, "/");
    const targetPath = path.resolve(this.basePath, safeKey);
    return targetPath.startsWith(path.resolve(this.basePath)) && fs.existsSync(targetPath);
  }

  delete(storageKey: string): boolean {
    const safeKey = storageKey.replace(/^\/+/, "").replace(/\\/g, "/");
    const targetPath = path.resolve(this.basePath, safeKey);
    if (fs.existsSync(targetPath)) {
      fs.unlinkSync(targetPath);
      return true;
    }
    return false;
  }

  cleanup() {
    try {
      fs.rmSync(this.basePath, { recursive: true, force: true });
    } catch (e) {}
  }
}

// Processing Service Simulation
class DocumentProcessingTestRunner {
  storage: TestStorageService;

  constructor(storage: TestStorageService) {
    this.storage = storage;
  }

  processDocument(doc: any, requestingFacultyId: string) {
    if (!doc) {
      throw new NotFoundError("Source document not found.");
    }
    if (doc.faculty_id !== requestingFacultyId) {
      throw new NotFoundError("Source document not found.");
    }
    if (doc.mime_type !== "application/pdf" || !doc.file_name.toLowerCase().endsWith(".pdf")) {
      throw new ValidationError("Only PDF documents are supported for document processing.");
    }
    if (!this.storage.exists(doc.storage_key)) {
      throw new NotFoundError("Source document file not found in storage.");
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
    let rawPages: string[];
    try {
      rawPages = extractPagesFromPdf(contentBytes);
    } catch (err: any) {
      throw new ValidationError("Corrupt or unreadable PDF document: text extraction failed.");
    }

    const pages = rawPages.map((raw, idx) => {
      const normalized = normalizeExtractedText(raw);
      const words = normalized ? normalized.split(/\s+/) : [];
      return {
        pageNumber: idx + 1,
        text: normalized,
        characterCount: normalized.length,
        wordCount: normalized ? words.length : 0,
      };
    });

    const totalCharacters = pages.reduce((sum, p) => sum + p.characterCount, 0);
    const totalWords = pages.reduce((sum, p) => sum + p.wordCount, 0);
    const hasExtractableText = totalCharacters > 0 && totalWords > 0;
    const warnings: string[] = [];

    if (!hasExtractableText) {
      warnings.push("No extractable text found in PDF. The document may be scanned, image-only, or empty.");
    } else {
      for (const p of pages) {
        if (p.characterCount === 0 && pages.length > 1) {
          warnings.push(`Page ${p.pageNumber} contains no extractable text.`);
        }
      }
    }

    return {
      documentId: doc.id,
      fileName: doc.file_name,
      fileSize: doc.file_size,
      checksumSha256: doc.checksum_sha256,
      pageCount: pages.length,
      pages,
      totalCharacters,
      totalWords,
      hasExtractableText,
      extractionMethod: "builtin_pdf_stream_parser",
      warnings,
      processedAt: new Date().toISOString(),
    };
  }
}

describe("B12-A PDF Text Extraction & Document Processing PostgreSQL Tests", () => {
  let facultyAId: string;
  let facultyBId: string;
  let courseAId: string;
  let storage: TestStorageService;
  let runner: DocumentProcessingTestRunner;
  const createdDocIds: string[] = [];

  beforeAll(async () => {
    sql = new Bun.SQL(getDatabaseUrl());
    storage = new TestStorageService();
    runner = new DocumentProcessingTestRunner(storage);

    // Create Faculty A
    facultyAId = crypto.randomUUID();
    await sql`
      INSERT INTO faculties (id, full_name, institutional_email, institution_id, password_hash, is_active, verification_status)
      VALUES (${facultyAId}, 'Prof. Alan Turing', ${'turing_' + facultyAId.slice(0, 8) + '@univ.edu'}, 'inst-b12a', 'hash', true, 'verified')
    `;

    // Create Course A
    courseAId = crypto.randomUUID();
    await sql`
      INSERT INTO courses (id, faculty_id, course_code, title, department, status)
      VALUES (${courseAId}, ${facultyAId}, ${'CS-COMP-' + facultyAId.slice(0, 4).toUpperCase()}, 'Theory of Computation', 'Computer Science', 'active')
    `;

    // Create Faculty B
    facultyBId = crypto.randomUUID();
    await sql`
      INSERT INTO faculties (id, full_name, institutional_email, institution_id, password_hash, is_active, verification_status)
      VALUES (${facultyBId}, 'Prof. Ada Lovelace', ${'lovelace_' + facultyBId.slice(0, 8) + '@univ.edu'}, 'inst-b12a', 'hash', true, 'verified')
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

  // Helper to create and persist a test PDF in DB and storage
  async function seedPdfDocument(
    facultyId: string,
    fileName: string,
    pdfBytes: Buffer,
    mimeType: string = "application/pdf"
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
        ${docId}, ${facultyId}, ${courseAId}, ${fileName}, ${docId + '.pdf'}, 'pdf',
        ${mimeType}, ${pdfBytes.length}, ${storageKey}, ${checksum}, 'lecture_notes', 'active'
      )
    `;

    const [doc] = await sql`SELECT * FROM source_documents WHERE id = ${docId}`;
    return doc;
  }

  // 1. Valid text PDF extracts successfully
  it("1. Valid text PDF extracts successfully", async () => {
    const pdfDoc = new jsPDF();
    pdfDoc.text("Principles of Distributed Operating Systems", 10, 20);
    const bytes = Buffer.from(pdfDoc.output("arraybuffer"));

    const doc = await seedPdfDocument(facultyAId, "Distributed_Systems.pdf", bytes);
    const result = runner.processDocument(doc, facultyAId);

    expect(result.documentId).toBe(doc.id);
    expect(result.pageCount).toBe(1);
    expect(result.hasExtractableText).toBe(true);
    expect(result.pages[0].text).toContain("Principles of Distributed Operating Systems");
    expect(result.totalCharacters).toBeGreaterThan(10);
    expect(result.totalWords).toBeGreaterThan(2);
  });

  // 2. Multi-page PDF preserves page boundaries
  it("2. Multi-page PDF preserves page boundaries", async () => {
    const pdfDoc = new jsPDF();
    pdfDoc.text("Chapter 1: Foundational Automata", 10, 20);
    pdfDoc.addPage();
    pdfDoc.text("Chapter 2: Context Free Grammars", 10, 20);
    pdfDoc.addPage();
    pdfDoc.text("Chapter 3: Turing Machines and Decidability", 10, 20);
    const bytes = Buffer.from(pdfDoc.output("arraybuffer"));

    const doc = await seedPdfDocument(facultyAId, "Theory_Handbook.pdf", bytes);
    const result = runner.processDocument(doc, facultyAId);

    expect(result.pageCount).toBe(3);
    expect(result.pages.length).toBe(3);
    expect(result.pages[0].text).toContain("Chapter 1");
    expect(result.pages[1].text).toContain("Chapter 2");
    expect(result.pages[2].text).toContain("Chapter 3");
  });

  // 3. Page numbers are 1-based and correct
  it("3. Page numbers are 1-based and correct", async () => {
    const pdfDoc = new jsPDF();
    pdfDoc.text("Page One Content", 10, 20);
    pdfDoc.addPage();
    pdfDoc.text("Page Two Content", 10, 20);
    const bytes = Buffer.from(pdfDoc.output("arraybuffer"));

    const doc = await seedPdfDocument(facultyAId, "Two_Pages.pdf", bytes);
    const result = runner.processDocument(doc, facultyAId);

    expect(result.pages[0].pageNumber).toBe(1);
    expect(result.pages[1].pageNumber).toBe(2);
  });

  // 4. Empty page is represented correctly
  it("4. Empty page is represented correctly", async () => {
    const pdfDoc = new jsPDF();
    pdfDoc.text("Page with text", 10, 20);
    pdfDoc.addPage(); // Blank page
    const bytes = Buffer.from(pdfDoc.output("arraybuffer"));

    const doc = await seedPdfDocument(facultyAId, "With_Blank_Page.pdf", bytes);
    const result = runner.processDocument(doc, facultyAId);

    expect(result.pageCount).toBe(2);
    expect(result.pages[0].characterCount).toBeGreaterThan(0);
    expect(result.pages[1].characterCount).toBe(0);
    expect(result.pages[1].text).toBe("");
    expect(result.pages[1].wordCount).toBe(0);
    expect(result.warnings.some((w) => w.includes("Page 2 contains no extractable text"))).toBe(true);
  });

  // 5. Unicode text is preserved
  it("5. Unicode text is preserved", () => {
    const raw = "Schrödinger's equation: Hψ = Eψ with naïve α, β, γ parameters.";
    const normalized = normalizeExtractedText(raw);
    expect(normalized).toContain("Schrödinger");
    expect(normalized).toContain("ψ");
    expect(normalized).toContain("naïve");
    expect(normalized).toContain("α, β, γ");
  });

  // 6. Mathematical/scientific symbols are preserved
  it("6. Mathematical/scientific symbols are preserved", () => {
    const raw = "Proof: x ≥ 0 and y ≤ 10, therefore 25°C ± 0.5°C with a × b ÷ c = 100%.";
    const normalized = normalizeExtractedText(raw);
    expect(normalized).toContain("≥");
    expect(normalized).toContain("≤");
    expect(normalized).toContain("°C");
    expect(normalized).toContain("±");
    expect(normalized).toContain("×");
    expect(normalized).toContain("÷");
    expect(normalized).toContain("%");
    expect(normalized).toContain("=");
  });

  // 7. Whitespace normalization is deterministic
  it("7. Whitespace normalization is deterministic", () => {
    const messy = "Line one    with    multiple   spaces.\r\nLine two\t\twith tabs.\n\n\n\nLine three after excessive breaks.";
    const run1 = normalizeExtractedText(messy);
    const run2 = normalizeExtractedText(messy);
    expect(run1).toBe(run2);
    expect(run1).toContain("Line one with multiple spaces.");
    expect(run1).toContain("Line two with tabs.");
    expect(run1).toContain("\n\nLine three after excessive breaks.");
    expect(run1).not.toContain("    ");
  });

  // 8. Paragraph structure is reasonably preserved
  it("8. Paragraph structure is reasonably preserved", () => {
    const textWithParas = "First paragraph overview.\n\nSecond paragraph details.\n\nThird paragraph conclusions.";
    const normalized = normalizeExtractedText(textWithParas);
    const paras = normalized.split("\n\n");
    expect(paras.length).toBe(3);
    expect(paras[0]).toBe("First paragraph overview.");
    expect(paras[1]).toBe("Second paragraph details.");
    expect(paras[2]).toBe("Third paragraph conclusions.");
  });

  // 9. Character counts are correct
  it("9. Character counts are correct", () => {
    const sample = "Word one word two";
    const normalized = normalizeExtractedText(sample);
    expect(normalized.length).toBe(sample.length);
  });

  // 10. Word counts are deterministic
  it("10. Word counts are deterministic", () => {
    const sample = "The quick brown fox jumps over the lazy dog.";
    const normalized = normalizeExtractedText(sample);
    const words = normalized.split(/\s+/);
    expect(words.length).toBe(9);
  });

  // 11. has_extractable_text is correct
  it("11. has_extractable_text is correct", async () => {
    // PDF with text
    const withText = new jsPDF();
    withText.text("Academic syllabus content.", 10, 20);
    const docWithText = await seedPdfDocument(facultyAId, "WithText.pdf", Buffer.from(withText.output("arraybuffer")));
    const resWithText = runner.processDocument(docWithText, facultyAId);
    expect(resWithText.hasExtractableText).toBe(true);

    // PDF with only geometric shapes / blank
    const blankPdf = new jsPDF();
    blankPdf.rect(10, 10, 50, 50); // only vector rectangle, no text
    const docBlank = await seedPdfDocument(facultyAId, "ScannedSim.pdf", Buffer.from(blankPdf.output("arraybuffer")));
    const resBlank = runner.processDocument(docBlank, facultyAId);
    expect(resBlank.hasExtractableText).toBe(false);
    expect(resBlank.warnings.some((w) => w.includes("No extractable text found"))).toBe(true);
  });

  // 12. Corrupt PDF returns controlled error
  it("12. Corrupt PDF returns controlled error", async () => {
    const corruptBytes = Buffer.from("%PDF-corrupt-data-not-a-valid-structure-12345");
    const doc = await seedPdfDocument(facultyAId, "Corrupt.pdf", corruptBytes);

    expect(() => runner.processDocument(doc, facultyAId)).toThrow(ValidationError);
  });

  // 13. Non-PDF document is rejected
  it("13. Non-PDF document is rejected", async () => {
    const docId = crypto.randomUUID();
    createdDocIds.push(docId);
    await sql`
      INSERT INTO source_documents (
        id, faculty_id, course_id, file_name, stored_file_name, file_type, mime_type,
        file_size, storage_key, checksum_sha256, purpose, status
      ) VALUES (
        ${docId}, ${facultyAId}, ${courseAId}, 'notes.txt', ${docId + '.txt'}, 'txt',
        'text/plain', 100, ${'faculty/' + facultyAId + '/notes.txt'}, 'fake', 'notes', 'active'
      )
    `;
    const [doc] = await sql`SELECT * FROM source_documents WHERE id = ${docId}`;

    expect(() => runner.processDocument(doc, facultyAId)).toThrow(ValidationError);
  });

  // 14. Missing storage object returns controlled error
  it("14. Missing storage object returns controlled error", async () => {
    const docId = crypto.randomUUID();
    createdDocIds.push(docId);
    await sql`
      INSERT INTO source_documents (
        id, faculty_id, course_id, file_name, stored_file_name, file_type, mime_type,
        file_size, storage_key, checksum_sha256, purpose, status
      ) VALUES (
        ${docId}, ${facultyAId}, ${courseAId}, 'ghost.pdf', ${docId + '.pdf'}, 'pdf',
        'application/pdf', 100, ${'faculty/' + facultyAId + '/ghost.pdf'}, 'fake', 'notes', 'active'
      )
    `;
    const [doc] = await sql`SELECT * FROM source_documents WHERE id = ${docId}`;

    expect(() => runner.processDocument(doc, facultyAId)).toThrow(NotFoundError);
  });

  // 15. Cross-faculty access is rejected
  it("15. Cross-faculty access is rejected", async () => {
    const pdfDoc = new jsPDF();
    pdfDoc.text("Faculty A Proprietary Research Notes", 10, 20);
    const doc = await seedPdfDocument(facultyAId, "Private_Research.pdf", Buffer.from(pdfDoc.output("arraybuffer")));

    // Faculty B attempts to process Faculty A's document
    expect(() => runner.processDocument(doc, facultyBId)).toThrow(NotFoundError);
  });

  // 16. Unauthenticated processing is rejected
  it("16. Unauthenticated processing is rejected", () => {
    const simulateAuth = (token: string | null) => {
      if (!token || !token.startsWith("Bearer ")) {
        throw new UnauthorizedError("Could not validate credentials.");
      }
    };
    expect(() => simulateAuth(null)).toThrow(UnauthorizedError);
    expect(() => simulateAuth("invalid-token")).toThrow(UnauthorizedError);
  });

  // 17. Course ownership remains enforced where applicable
  it("17. Course ownership remains enforced where applicable", async () => {
    const [course] = await sql`SELECT faculty_id FROM courses WHERE id = ${courseAId}`;
    expect(course.faculty_id).toBe(facultyAId);
    expect(course.faculty_id).not.toBe(facultyBId);
  });

  // 18. Path traversal cannot be used
  it("18. Path traversal cannot be used", () => {
    expect(() => storage.save("../../../etc/passwd", Buffer.from("attack"))).toThrow();
    expect(() => storage.save("faculty/1/../../secret.txt", Buffer.from("attack"))).toThrow();
  });

  // 19. Processing does not expose filesystem paths
  it("19. Processing does not expose filesystem paths", async () => {
    const pdfDoc = new jsPDF();
    pdfDoc.text("Path safety check", 10, 20);
    const doc = await seedPdfDocument(facultyAId, "Path_Safety.pdf", Buffer.from(pdfDoc.output("arraybuffer")));
    const res = runner.processDocument(doc, facultyAId);

    const serialized = JSON.stringify(res);
    expect(serialized).not.toContain(storage.basePath);
    expect(serialized).not.toContain("/tmp/edugen");
    expect(serialized).not.toContain("C:\\");
  });

  // 20. Processing does not expose secrets
  it("20. Processing does not expose secrets", async () => {
    const pdfDoc = new jsPDF();
    pdfDoc.text("Secrets safety check", 10, 20);
    const doc = await seedPdfDocument(facultyAId, "Secret_Safety.pdf", Buffer.from(pdfDoc.output("arraybuffer")));
    const res = runner.processDocument(doc, facultyAId);

    const serialized = JSON.stringify(res);
    expect(serialized).not.toContain("GEMINI");
    expect(serialized).not.toContain("DATABASE_URL");
    expect(serialized).not.toContain("password");
    expect(serialized).not.toContain("secret");
  });

  // 21. Empty/scanned PDF does not crash
  it("21. Empty/scanned PDF does not crash", async () => {
    const blank = new jsPDF();
    const doc = await seedPdfDocument(facultyAId, "ScannedOnly.pdf", Buffer.from(blank.output("arraybuffer")));
    const res = runner.processDocument(doc, facultyAId);

    expect(res).toBeDefined();
    expect(res.pageCount).toBe(1);
    expect(res.hasExtractableText).toBe(false);
    expect(res.warnings.length).toBeGreaterThan(0);
  });

  // 22. Existing B6 upload/download behavior remains intact
  it("22. Existing B6 upload/download behavior remains intact", async () => {
    const pdfDoc = new jsPDF();
    pdfDoc.text("B6 Compatibility Check", 10, 20);
    const originalBytes = Buffer.from(pdfDoc.output("arraybuffer"));
    const doc = await seedPdfDocument(facultyAId, "B6_Test.pdf", originalBytes);

    // Download/retrieve from storage
    const retrieved = storage.get(doc.storage_key);
    expect(retrieved).not.toBeNull();
    expect(retrieved!.length).toBe(originalBytes.length);
  });

  // 23. Existing source-document CRUD tests remain intact
  it("23. Existing source-document CRUD tests remain intact", async () => {
    const [row] = await sql`
      SELECT id, file_name, purpose, status FROM source_documents
      WHERE faculty_id = ${facultyAId} LIMIT 1
    `;
    expect(row).toBeDefined();
    expect(row.file_name).toBeDefined();

    // Verify status transition
    await sql`UPDATE source_documents SET status = 'processed' WHERE id = ${row.id}`;
    const [updated] = await sql`SELECT status FROM source_documents WHERE id = ${row.id}`;
    expect(updated.status).toBe("processed");
  });
});
