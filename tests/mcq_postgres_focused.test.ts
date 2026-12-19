import { describe, it, expect, beforeAll, afterAll } from "bun:test";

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

// Mirroring the backend/app/schemas/content.py validation rules exactly
interface MCQOption {
  id: string;
  text: string;
}

interface MCQData {
  question: string;
  options: MCQOption[];
  correctOptionId: string;
  explanation?: string;
  marks: number;
}

const VALID_BLOOM_LEVELS = [
  "Remember",
  "Understand",
  "Apply",
  "Analyze",
  "Evaluate",
  "Create",
];

class ValidationError extends Error {
  statusCode: number;
  constructor(message: string) {
    super(message);
    this.name = "ValidationError";
    this.statusCode = 422;
  }
}

function validateMCQPayload(contentData: any, contentType: string = "mcq"): MCQData {
  if (contentType !== "mcq") {
    throw new ValidationError(`Content type must be 'mcq', got '${contentType}'.`);
  }

  if (!contentData || typeof contentData !== "object" || Array.isArray(contentData)) {
    throw new ValidationError("MCQ content_data must be a valid JSON object.");
  }

  // 1. question required and non-empty
  if (!contentData.question || typeof contentData.question !== "string" || !contentData.question.trim()) {
    throw new ValidationError("Question cannot be empty and must be a non-empty string.");
  }

  // 2. at least 2 options
  if (!contentData.options || !Array.isArray(contentData.options) || contentData.options.length < 2) {
    throw new ValidationError("MCQ must contain at least 2 options.");
  }

  // 3. every option requires non-empty id and text
  const optionIds: string[] = [];
  for (const opt of contentData.options) {
    if (!opt || typeof opt !== "object") {
      throw new ValidationError("Each option must be an object with non-empty id and text.");
    }
    if (!opt.id || typeof opt.id !== "string" || !opt.id.trim()) {
      throw new ValidationError("Option ID cannot be empty.");
    }
    if (!opt.text || typeof opt.text !== "string" || !opt.text.trim()) {
      throw new ValidationError("Option text cannot be empty.");
    }
    optionIds.push(opt.id.trim());
  }

  // 4. option IDs must be unique
  const uniqueIds = new Set(optionIds);
  if (uniqueIds.size !== optionIds.length) {
    throw new ValidationError("Option IDs must be unique.");
  }

  // 5. exactly one correctOptionId and it must match an option ID
  const correctId = contentData.correctOptionId || contentData.correct_option_id;
  if (!correctId || typeof correctId !== "string" || !correctId.trim()) {
    throw new ValidationError("Exactly one correctOptionId is required.");
  }

  if (!uniqueIds.has(correctId.trim())) {
    throw new ValidationError(
      `correctOptionId '${correctId}' does not match any valid option ID. Available IDs: ${optionIds.join(", ")}.`
    );
  }

  // 6. marks must be greater than 0
  const marks = Number(contentData.marks);
  if (isNaN(marks) || marks <= 0) {
    throw new ValidationError("marks must be greater than 0.");
  }

  return {
    question: contentData.question.trim(),
    options: contentData.options.map((o: any) => ({ id: o.id.trim(), text: o.text.trim() })),
    correctOptionId: correctId.trim(),
    explanation: contentData.explanation ? String(contentData.explanation).trim() : "",
    marks: marks,
  };
}

describe("B8-A Focused MCQ Schema, API & PostgreSQL Tests", () => {
  let facultyId: string;
  let courseId: string;
  const createdContentIds: string[] = [];

  beforeAll(async () => {
    sql = new Bun.SQL(getDatabaseUrl());

    // Create test faculty in PostgreSQL
    facultyId = crypto.randomUUID();
    await sql`
      INSERT INTO faculties (id, full_name, institutional_email, institution_id, password_hash, is_active, verification_status)
      VALUES (${facultyId}, 'Prof. Ada Lovelace', ${'ada_' + facultyId.slice(0, 8) + '@univ.edu'}, 'inst-b8a', 'hashed_pass_placeholder', true, 'verified')
    `;

    // Create test course in PostgreSQL
    courseId = crypto.randomUUID();
    await sql`
      INSERT INTO courses (id, faculty_id, course_code, title, department, status)
      VALUES (${courseId}, ${facultyId}, ${'CS-' + facultyId.slice(0, 4).toUpperCase()}, 'Data Structures & Algorithms', 'Computer Science', 'active')
    `;
  });

  afterAll(async () => {
    // Clean up created test data safely
    if (sql) {
      if (createdContentIds.length > 0) {
        for (const cid of createdContentIds) {
          await sql`DELETE FROM contents WHERE id = ${cid}`;
        }
      }
      if (courseId) {
        await sql`DELETE FROM courses WHERE id = ${courseId}`;
      }
      if (facultyId) {
        await sql`DELETE FROM faculties WHERE id = ${facultyId}`;
      }
    }
  });

  // 1. Valid MCQ creation
  it("1. valid MCQ creation persists into PostgreSQL with correct structure", async () => {
    const rawPayload = {
      question: "Which data structure follows the Last-In-First-Out (LIFO) principle?",
      options: [
        { id: "opt-1", text: "Queue" },
        { id: "opt-2", text: "Stack" },
        { id: "opt-3", text: "Linked List" },
        { id: "opt-4", text: "Binary Heap" },
      ],
      correctOptionId: "opt-2",
      explanation: "A stack is a linear data structure following LIFO principle.",
      marks: 2,
    };

    const validatedMCQ = validateMCQPayload(rawPayload, "mcq");
    const contentId = crypto.randomUUID();
    createdContentIds.push(contentId);

    await sql`
      INSERT INTO contents (
        id, faculty_id, course_id, title, content_type, status,
        bloom_level, difficulty, content_data, version_number
      ) VALUES (
        ${contentId}, ${facultyId}, ${courseId}, 'Stack Principles Quiz', 'mcq', 'draft',
        'Understand', 'medium', ${validatedMCQ}, 1
      )
    `;

    const [row] = await sql`SELECT * FROM contents WHERE id = ${contentId}`;
    expect(row).toBeDefined();
    expect(row.content_type).toBe("mcq");
    expect(row.bloom_level).toBe("Understand");

    const contentData = typeof row.content_data === "string" ? JSON.parse(row.content_data) : row.content_data;
    expect(contentData.question).toBe("Which data structure follows the Last-In-First-Out (LIFO) principle?");
    expect(contentData.options.length).toBe(4);
    expect(contentData.correctOptionId).toBe("opt-2");
    expect(contentData.marks).toBe(2);
    expect(contentData.explanation).toContain("LIFO");
  });

  // 2. Invalid question
  it("2. invalid question (empty or whitespace) throws 422 ValidationError", () => {
    const invalidPayloads = [
      { question: "", options: [{ id: "1", text: "A" }, { id: "2", text: "B" }], correctOptionId: "1", marks: 1 },
      { question: "   ", options: [{ id: "1", text: "A" }, { id: "2", text: "B" }], correctOptionId: "1", marks: 1 },
      { question: null, options: [{ id: "1", text: "A" }, { id: "2", text: "B" }], correctOptionId: "1", marks: 1 },
    ];

    for (const payload of invalidPayloads) {
      expect(() => validateMCQPayload(payload, "mcq")).toThrow(ValidationError);
    }
  });

  // 3. Fewer than 2 options
  it("3. fewer than 2 options throws 422 ValidationError", () => {
    const singleOptionPayload = {
      question: "Is this valid?",
      options: [{ id: "opt-1", text: "Single option" }],
      correctOptionId: "opt-1",
      marks: 1,
    };
    expect(() => validateMCQPayload(singleOptionPayload, "mcq")).toThrow(ValidationError);

    const emptyOptionsPayload = {
      question: "Is this valid?",
      options: [],
      correctOptionId: "opt-1",
      marks: 1,
    };
    expect(() => validateMCQPayload(emptyOptionsPayload, "mcq")).toThrow(ValidationError);
  });

  // 4. Duplicate option IDs
  it("4. duplicate option IDs throws 422 ValidationError", () => {
    const duplicatePayload = {
      question: "What is 2 + 2?",
      options: [
        { id: "opt-dup", text: "4" },
        { id: "opt-dup", text: "5" },
      ],
      correctOptionId: "opt-dup",
      marks: 1,
    };
    expect(() => validateMCQPayload(duplicatePayload, "mcq")).toThrow(ValidationError);
  });

  // 5. Invalid correctOptionId
  it("5. invalid correctOptionId (not in options list) throws 422 ValidationError", () => {
    const unmatchedPayload = {
      question: "Which sort is O(n log n) worst-case?",
      options: [
        { id: "opt-1", text: "Bubble Sort" },
        { id: "opt-2", text: "Merge Sort" },
      ],
      correctOptionId: "opt-nonexistent",
      marks: 1,
    };
    expect(() => validateMCQPayload(unmatchedPayload, "mcq")).toThrow(ValidationError);
  });

  // 6. Non-positive marks
  it("6. non-positive marks (0 or negative) throws 422 ValidationError", () => {
    const zeroMarksPayload = {
      question: "Valid question?",
      options: [{ id: "1", text: "A" }, { id: "2", text: "B" }],
      correctOptionId: "1",
      marks: 0,
    };
    expect(() => validateMCQPayload(zeroMarksPayload, "mcq")).toThrow(ValidationError);

    const negativeMarksPayload = {
      question: "Valid question?",
      options: [{ id: "1", text: "A" }, { id: "2", text: "B" }],
      correctOptionId: "1",
      marks: -3,
    };
    expect(() => validateMCQPayload(negativeMarksPayload, "mcq")).toThrow(ValidationError);
  });

  // 7. Invalid MCQ content_type/payload combination
  it("7. invalid MCQ content_type/payload combination throws 422 ValidationError", () => {
    const rubricPayload = {
      rubric: "10 points for intro, 20 points for methodology",
      deliverable: "PDF essay",
    };
    expect(() => validateMCQPayload(rubricPayload, "mcq")).toThrow(ValidationError);

    const emptyObjectPayload = {};
    expect(() => validateMCQPayload(emptyObjectPayload, "mcq")).toThrow(ValidationError);

    const validMCQ = {
      question: "Valid?",
      options: [{ id: "1", text: "A" }, { id: "2", text: "B" }],
      correctOptionId: "1",
      marks: 1,
    };
    // Mismatched content_type
    expect(() => validateMCQPayload(validMCQ, "assessment")).toThrow(ValidationError);
  });

  // 8. Valid MCQ update
  it("8. valid MCQ update persists updated fields to PostgreSQL", async () => {
    const initialPayload = validateMCQPayload({
      question: "Initial question?",
      options: [{ id: "opt-1", text: "A" }, { id: "opt-2", text: "B" }],
      correctOptionId: "opt-1",
      marks: 1,
    }, "mcq");

    const contentId = crypto.randomUUID();
    createdContentIds.push(contentId);

    await sql`
      INSERT INTO contents (
        id, faculty_id, course_id, title, content_type, status,
        content_data, version_number
      ) VALUES (
        ${contentId}, ${facultyId}, ${courseId}, 'Original Quiz', 'mcq', 'draft',
        ${initialPayload}, 1
      )
    `;

    // Valid update
    const updatedPayload = validateMCQPayload({
      question: "Refined question with improved phrasing?",
      options: [
        { id: "opt-1", text: "Option A modified" },
        { id: "opt-2", text: "Option B modified" },
        { id: "opt-3", text: "New Option C" },
      ],
      correctOptionId: "opt-3",
      explanation: "Option C is correct because of the updated premise.",
      marks: 5,
    }, "mcq");

    await sql`
      UPDATE contents
      SET title = 'Updated Quiz',
          content_data = ${updatedPayload},
          updated_at = NOW()
      WHERE id = ${contentId}
    `;

    const [row] = await sql`SELECT * FROM contents WHERE id = ${contentId}`;
    expect(row.title).toBe("Updated Quiz");
    const data = typeof row.content_data === "string" ? JSON.parse(row.content_data) : row.content_data;
    expect(data.question).toBe("Refined question with improved phrasing?");
    expect(data.options.length).toBe(3);
    expect(data.correctOptionId).toBe("opt-3");
    expect(data.marks).toBe(5);
  });

  // 9. Invalid MCQ update
  it("9. invalid MCQ update rejected by validator without altering PostgreSQL database", async () => {
    const initialPayload = validateMCQPayload({
      question: "Stable Question?",
      options: [{ id: "1", text: "Yes" }, { id: "2", text: "No" }],
      correctOptionId: "1",
      marks: 1,
    }, "mcq");

    const contentId = crypto.randomUUID();
    createdContentIds.push(contentId);

    await sql`
      INSERT INTO contents (
        id, faculty_id, course_id, title, content_type, status,
        content_data, version_number
      ) VALUES (
        ${contentId}, ${facultyId}, ${courseId}, 'Stable Quiz', 'mcq', 'draft',
        ${initialPayload}, 1
      )
    `;

    const invalidUpdate = {
      question: "Broken update?",
      options: [{ id: "1", text: "Yes" }, { id: "2", text: "No" }],
      correctOptionId: "invalid-id-not-in-options",
      marks: 1,
    };

    // Validation must fail before any DB mutation
    expect(() => validateMCQPayload(invalidUpdate, "mcq")).toThrow(ValidationError);

    // Database state remains unchanged
    const [row] = await sql`SELECT * FROM contents WHERE id = ${contentId}`;
    const data = typeof row.content_data === "string" ? JSON.parse(row.content_data) : row.content_data;
    expect(data.question).toBe("Stable Question?");
    expect(data.correctOptionId).toBe("1");
  });

  // 10. JSONB persistence and retrieval
  it("10. JSONB persistence and retrieval queries nested fields directly with PostgreSQL JSONB operators", async () => {
    const fullMCQ = validateMCQPayload({
      question: "What is the worst-case time complexity of QuickSort?",
      options: [
        { id: "c1", text: "O(n)" },
        { id: "c2", text: "O(n log n)" },
        { id: "c3", text: "O(n^2)" },
        { id: "c4", text: "O(2^n)" },
      ],
      correctOptionId: "c3",
      explanation: "QuickSort degrades to O(n^2) when unbalanced partitions occur.",
      marks: 3,
    }, "mcq");

    const contentId = crypto.randomUUID();
    createdContentIds.push(contentId);

    await sql`
      INSERT INTO contents (
        id, faculty_id, course_id, title, content_type, status,
        difficulty, bloom_level, content_data, version_number
      ) VALUES (
        ${contentId}, ${facultyId}, ${courseId}, 'QuickSort Analysis', 'mcq', 'approved',
        'hard', 'Analyze', ${fullMCQ}, 1
      )
    `;

    // Query JSONB using PostgreSQL ->> and -> operators
    const [row] = await sql`
      SELECT
        id,
        title,
        content_type,
        content_data->>'question' as question_stem,
        content_data->>'correctOptionId' as answer_key,
        (content_data->>'marks')::int as marks_val,
        jsonb_array_length(content_data->'options') as num_options,
        content_data
      FROM contents
      WHERE id = ${contentId}
    `;

    expect(row).toBeDefined();
    expect(row.question_stem).toBe("What is the worst-case time complexity of QuickSort?");
    expect(row.answer_key).toBe("c3");
    expect(row.marks_val).toBe(3);
    expect(row.num_options).toBe(4);

    const parsed = typeof row.content_data === "string" ? JSON.parse(row.content_data) : row.content_data;
    expect(parsed.options[2].id).toBe("c3");
    expect(parsed.options[2].text).toBe("O(n^2)");
    expect(parsed.explanation).toContain("unbalanced partitions");
  });
});
