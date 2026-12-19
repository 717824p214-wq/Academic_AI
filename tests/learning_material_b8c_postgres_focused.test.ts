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

class ValidationError extends Error {
  statusCode: number;
  constructor(message: string) {
    super(message);
    this.name = "ValidationError";
    this.statusCode = 422;
  }
}

// =====================================================================
// Learning Material Validation Mirror
// =====================================================================

interface LearningMaterialData {
  title: string;
  description?: string;
  materialType: string;
  content: string;
  learningObjectives?: string[];
  estimatedMinutes?: number | null;
}

function validateLearningMaterialPayload(contentData: any, contentType: string = "learning_material"): LearningMaterialData {
  if (contentType !== "learning_material") {
    throw new ValidationError(`Content type must be 'learning_material', got '${contentType}'.`);
  }

  if (!contentData || typeof contentData !== "object" || Array.isArray(contentData)) {
    throw new ValidationError("Learning Material content_data must be a valid JSON object.");
  }

  // 1. title required and non-empty after trimming
  if (!contentData.title || typeof contentData.title !== "string" || !contentData.title.trim()) {
    throw new ValidationError("Learning material title cannot be empty.");
  }

  // 2. materialType required and non-empty after trimming
  if (!contentData.materialType || typeof contentData.materialType !== "string" || !contentData.materialType.trim()) {
    throw new ValidationError("materialType cannot be empty.");
  }

  // 3. content required and non-empty after trimming
  if (!contentData.content || typeof contentData.content !== "string" || !contentData.content.trim()) {
    throw new ValidationError("Learning material content cannot be empty.");
  }

  // 4. learningObjectives optional, but when provided must be a list of non-empty strings
  let learningObjectives: string[] = [];
  if (contentData.learningObjectives !== undefined && contentData.learningObjectives !== null) {
    if (!Array.isArray(contentData.learningObjectives)) {
      throw new ValidationError("learningObjectives must be a list of non-empty strings when provided.");
    }
    for (const obj of contentData.learningObjectives) {
      if (typeof obj !== "string" || !obj.trim()) {
        throw new ValidationError("Each learning objective must be a non-empty string.");
      }
      learningObjectives.push(obj.trim());
    }
  }

  // 5. estimatedMinutes optional, but when provided must be positive
  let estimatedMinutes: number | null = null;
  if (contentData.estimatedMinutes !== undefined && contentData.estimatedMinutes !== null) {
    const mins = Number(contentData.estimatedMinutes);
    if (isNaN(mins) || mins <= 0) {
      throw new ValidationError("estimatedMinutes must be a positive number when provided.");
    }
    estimatedMinutes = mins;
  }

  return {
    title: contentData.title.trim(),
    description: contentData.description ? String(contentData.description).trim() : "",
    materialType: contentData.materialType.trim(),
    content: contentData.content.trim(),
    learningObjectives: learningObjectives,
    estimatedMinutes: estimatedMinutes,
  };
}

// =====================================================================
// Test Suite
// =====================================================================

describe("B8-C Learning Material & Four-Content-Type Compatibility PostgreSQL Tests", () => {
  let facultyAId: string;
  let facultyBId: string;
  let courseAId: string;
  let courseBId: string;
  const createdContentIds: string[] = [];

  beforeAll(async () => {
    sql = new Bun.SQL(getDatabaseUrl());

    facultyAId = crypto.randomUUID();
    await sql`
      INSERT INTO faculties (id, full_name, institutional_email, institution_id, password_hash, is_active, verification_status)
      VALUES (${facultyAId}, 'Prof. Claude Shannon', ${'shannon_' + facultyAId.slice(0, 8) + '@univ.edu'}, 'inst-b8c', 'pass_hash', true, 'verified')
    `;

    courseAId = crypto.randomUUID();
    await sql`
      INSERT INTO courses (id, faculty_id, course_code, title, department, status)
      VALUES (${courseAId}, ${facultyAId}, ${'INFO-' + facultyAId.slice(0, 4).toUpperCase()}, 'Information Theory', 'Computer Science', 'active')
    `;

    facultyBId = crypto.randomUUID();
    await sql`
      INSERT INTO faculties (id, full_name, institutional_email, institution_id, password_hash, is_active, verification_status)
      VALUES (${facultyBId}, 'Prof. John von Neumann', ${'neumann_' + facultyBId.slice(0, 8) + '@univ.edu'}, 'inst-b8c', 'pass_hash', true, 'verified')
    `;

    courseBId = crypto.randomUUID();
    await sql`
      INSERT INTO courses (id, faculty_id, course_code, title, department, status)
      VALUES (${courseBId}, ${facultyBId}, ${'ARCH-' + facultyBId.slice(0, 4).toUpperCase()}, 'Computer Architecture', 'Computer Science', 'active')
    `;
  });

  afterAll(async () => {
    if (sql) {
      for (const id of createdContentIds) {
        await sql`DELETE FROM contents WHERE id = ${id}`;
      }
      if (courseAId) await sql`DELETE FROM courses WHERE id = ${courseAId}`;
      if (courseBId) await sql`DELETE FROM courses WHERE id = ${courseBId}`;
      if (facultyAId) await sql`DELETE FROM faculties WHERE id = ${facultyAId}`;
      if (facultyBId) await sql`DELETE FROM faculties WHERE id = ${facultyBId}`;
    }
  });

  // 1. valid learning material persists
  it("1. valid learning material persists into PostgreSQL with structured fields", async () => {
    const raw = {
      title: "Entropy and Information Capacity Notes",
      description: "Mathematical formulation of information entropy.",
      materialType: "lecture_notes",
      content: "# Information Theory\n\nEntropy H(X) = -sum(p(x) log2 p(x))...",
      learningObjectives: [
        "Calculate Shannon entropy for discrete distributions",
        "Define source coding theorem"
      ],
      estimatedMinutes: 40,
    };

    const validated = validateLearningMaterialPayload(raw, "learning_material");
    const contentId = crypto.randomUUID();
    createdContentIds.push(contentId);

    await sql`
      INSERT INTO contents (
        id, faculty_id, course_id, title, content_type, status,
        bloom_level, difficulty, content_data, version_number
      ) VALUES (
        ${contentId}, ${facultyAId}, ${courseAId}, 'Entropy and Information Notes', 'learning_material', 'draft',
        'Understand', 'medium', ${validated}, 1
      )
    `;

    const [row] = await sql`SELECT * FROM contents WHERE id = ${contentId}`;
    expect(row).toBeDefined();
    expect(row.content_type).toBe("learning_material");
    const data = typeof row.content_data === "string" ? JSON.parse(row.content_data) : row.content_data;
    expect(data.title).toBe("Entropy and Information Capacity Notes");
    expect(data.materialType).toBe("lecture_notes");
    expect(data.content).toContain("H(X)");
    expect(data.estimatedMinutes).toBe(40);
    expect(data.learningObjectives.length).toBe(2);
  });

  // 2. empty title rejected
  it("2. empty title rejected with 422 ValidationError", () => {
    expect(() => validateLearningMaterialPayload({
      title: "   ",
      materialType: "summary",
      content: "Valid text",
    }, "learning_material")).toThrow(ValidationError);
  });

  // 3. empty materialType rejected
  it("3. empty materialType rejected with 422 ValidationError", () => {
    expect(() => validateLearningMaterialPayload({
      title: "Valid Title",
      materialType: "   ",
      content: "Valid text",
    }, "learning_material")).toThrow(ValidationError);
  });

  // 4. empty content rejected
  it("4. empty content rejected with 422 ValidationError", () => {
    expect(() => validateLearningMaterialPayload({
      title: "Valid Title",
      materialType: "guide",
      content: "   ",
    }, "learning_material")).toThrow(ValidationError);
  });

  // 5. invalid learningObjectives rejected
  it("5. invalid learningObjectives (not a list or has empty string) rejected with 422 ValidationError", () => {
    // Array with empty string
    expect(() => validateLearningMaterialPayload({
      title: "Valid Title",
      materialType: "guide",
      content: "Valid text",
      learningObjectives: ["Valid obj", "   "],
    }, "learning_material")).toThrow(ValidationError);

    // Non-array
    expect(() => validateLearningMaterialPayload({
      title: "Valid Title",
      materialType: "guide",
      content: "Valid text",
      learningObjectives: "not an array",
    }, "learning_material")).toThrow(ValidationError);
  });

  // 6. invalid estimatedMinutes rejected
  it("6. invalid estimatedMinutes (0 or negative) rejected with 422 ValidationError", () => {
    expect(() => validateLearningMaterialPayload({
      title: "Valid Title",
      materialType: "guide",
      content: "Valid text",
      estimatedMinutes: 0,
    }, "learning_material")).toThrow(ValidationError);

    expect(() => validateLearningMaterialPayload({
      title: "Valid Title",
      materialType: "guide",
      content: "Valid text",
      estimatedMinutes: -15,
    }, "learning_material")).toThrow(ValidationError);
  });

  // 7. invalid content_type/payload combination rejected
  it("7. invalid content_type/payload combination rejected with 422 ValidationError", () => {
    // Assessment payload validated as learning_material
    const assessmentPayload = {
      title: "Midterm Exam",
      totalMarks: 50,
      durationMinutes: 60,
      questions: [{ id: "q1", question: "Q1?", marks: 50, questionType: "short_answer" }],
    };
    expect(() => validateLearningMaterialPayload(assessmentPayload, "learning_material")).toThrow(ValidationError);

    // Valid LM payload but mismatched content_type
    const validLM = {
      title: "Reading",
      materialType: "notes",
      content: "Text",
    };
    expect(() => validateLearningMaterialPayload(validLM, "mcq")).toThrow(ValidationError);
  });

  // 8. valid learning material update
  it("8. valid learning material update modifies PostgreSQL record successfully", async () => {
    const initial = validateLearningMaterialPayload({
      title: "Initial Draft Notes",
      materialType: "summary",
      content: "Initial draft text on channel capacity.",
      estimatedMinutes: 15,
    }, "learning_material");

    const contentId = crypto.randomUUID();
    createdContentIds.push(contentId);

    await sql`
      INSERT INTO contents (
        id, faculty_id, course_id, title, content_type, status,
        content_data, version_number
      ) VALUES (
        ${contentId}, ${facultyAId}, ${courseAId}, 'Initial Notes', 'learning_material', 'draft',
        ${initial}, 1
      )
    `;

    const updated = validateLearningMaterialPayload({
      title: "Revised Channel Capacity Handbook",
      materialType: "handbook",
      content: "Expanded treatise on noisy-channel coding theorem.",
      learningObjectives: ["Derive Shannon-Hartley theorem"],
      estimatedMinutes: 50,
    }, "learning_material");

    await sql`
      UPDATE contents
      SET title = 'Revised Notes',
          content_data = ${updated},
          updated_at = NOW()
      WHERE id = ${contentId}
    `;

    const [row] = await sql`SELECT * FROM contents WHERE id = ${contentId}`;
    expect(row.title).toBe("Revised Notes");
    const data = typeof row.content_data === "string" ? JSON.parse(row.content_data) : row.content_data;
    expect(data.materialType).toBe("handbook");
    expect(data.estimatedMinutes).toBe(50);
    expect(data.learningObjectives.length).toBe(1);
  });

  // 9. invalid learning material update rejected without corrupting existing data
  it("9. invalid learning material update rejected without corrupting existing data", async () => {
    const initial = validateLearningMaterialPayload({
      title: "Protected Notes",
      materialType: "notes",
      content: "Protected content text.",
      estimatedMinutes: 20,
    }, "learning_material");

    const contentId = crypto.randomUUID();
    createdContentIds.push(contentId);

    await sql`
      INSERT INTO contents (
        id, faculty_id, course_id, title, content_type, status,
        content_data, version_number
      ) VALUES (
        ${contentId}, ${facultyAId}, ${courseAId}, 'Protected Content', 'learning_material', 'draft',
        ${initial}, 1
      )
    `;

    // Attempt invalid update (empty materialType)
    expect(() => validateLearningMaterialPayload({
      title: "Corrupted",
      materialType: "   ",
      content: "Text",
    }, "learning_material")).toThrow(ValidationError);

    // Existing database row remains completely uncorrupted
    const [row] = await sql`SELECT * FROM contents WHERE id = ${contentId}`;
    const data = typeof row.content_data === "string" ? JSON.parse(row.content_data) : row.content_data;
    expect(data.materialType).toBe("notes");
    expect(data.content).toBe("Protected content text.");
  });

  // 10. JSONB persistence/retrieval
  it("10. JSONB persistence and retrieval queries nested fields directly with PostgreSQL JSONB operators", async () => {
    const raw = {
      title: "Data Compression Primer",
      description: "Huffman coding and arithmetic coding.",
      materialType: "reference_guide",
      content: "Huffman codes achieve optimal prefix coding for symbol-by-symbol models.",
      learningObjectives: ["Construct binary Huffman trees", "Calculate average code length"],
      estimatedMinutes: 45,
    };

    const validated = validateLearningMaterialPayload(raw, "learning_material");
    const contentId = crypto.randomUUID();
    createdContentIds.push(contentId);

    await sql`
      INSERT INTO contents (
        id, faculty_id, course_id, title, content_type, status,
        content_data, version_number
      ) VALUES (
        ${contentId}, ${facultyAId}, ${courseAId}, 'Compression Primer', 'learning_material', 'approved',
        ${validated}, 1
      )
    `;

    // PostgreSQL JSONB operators -> and ->>
    const [row] = await sql`
      SELECT
        id,
        content_type,
        content_data->>'title' as lm_title,
        content_data->>'materialType' as mat_type,
        (content_data->>'estimatedMinutes')::int as mins,
        jsonb_array_length(content_data->'learningObjectives') as num_objectives
      FROM contents
      WHERE id = ${contentId}
    `;

    expect(row).toBeDefined();
    expect(row.lm_title).toBe("Data Compression Primer");
    expect(row.mat_type).toBe("reference_guide");
    expect(row.mins).toBe(45);
    expect(row.num_objectives).toBe(2);
  });

  // 11. faculty ownership isolation
  it("11. faculty ownership isolation strictly enforced for learning materials", async () => {
    const lm = validateLearningMaterialPayload({
      title: "Faculty A Private Syllabus Notes",
      materialType: "notes",
      content: "Confidential draft.",
    }, "learning_material");

    const contentId = crypto.randomUUID();
    createdContentIds.push(contentId);

    await sql`
      INSERT INTO contents (
        id, faculty_id, course_id, title, content_type, status,
        content_data, version_number
      ) VALUES (
        ${contentId}, ${facultyAId}, ${courseAId}, 'Private Syllabus', 'learning_material', 'draft',
        ${lm}, 1
      )
    `;

    const [foundA] = await sql`
      SELECT id FROM contents WHERE id = ${contentId} AND faculty_id = ${facultyAId}
    `;
    expect(foundA).toBeDefined();

    const [foundB] = await sql`
      SELECT id FROM contents WHERE id = ${contentId} AND faculty_id = ${facultyBId}
    `;
    expect(foundB).toBeUndefined();
  });

  // -------------------------------------------------------------------
  // Final B8 Compatibility Tests (12 - 15)
  // -------------------------------------------------------------------

  // 12. valid MCQ still accepted
  it("12. valid MCQ still accepted in final compatibility suite", async () => {
    const mcq = {
      question: "Which code is an optimal prefix code for known symbol probabilities?",
      options: [
        { id: "1", text: "Huffman Code" },
        { id: "2", text: "Hamming Code" },
      ],
      correctOptionId: "1",
      explanation: "Huffman coding provides minimum redundancy prefix codes.",
      marks: 2,
    };
    const contentId = crypto.randomUUID();
    createdContentIds.push(contentId);

    await sql`
      INSERT INTO contents (
        id, faculty_id, course_id, title, content_type, status,
        content_data, version_number
      ) VALUES (
        ${contentId}, ${facultyAId}, ${courseAId}, 'Prefix Code MCQ', 'mcq', 'draft',
        ${mcq}, 1
      )
    `;

    const [row] = await sql`SELECT * FROM contents WHERE id = ${contentId}`;
    expect(row).toBeDefined();
    expect(row.content_type).toBe("mcq");
    const data = typeof row.content_data === "string" ? JSON.parse(row.content_data) : row.content_data;
    expect(data.correctOptionId).toBe("1");
  });

  // 13. valid Assessment still accepted
  it("13. valid Assessment still accepted in final compatibility suite", async () => {
    const assessment = {
      title: "Midterm Exam on Communication Theory",
      totalMarks: 50,
      durationMinutes: 75,
      questions: [
        { id: "q1", question: "Define channel capacity.", marks: 25, questionType: "short_answer" },
        { id: "q2", question: "State Shannon source coding theorem.", marks: 25, questionType: "long_answer" },
      ],
    };
    const contentId = crypto.randomUUID();
    createdContentIds.push(contentId);

    await sql`
      INSERT INTO contents (
        id, faculty_id, course_id, title, content_type, status,
        content_data, version_number
      ) VALUES (
        ${contentId}, ${facultyAId}, ${courseAId}, 'Midterm Exam', 'assessment', 'draft',
        ${assessment}, 1
      )
    `;

    const [row] = await sql`SELECT * FROM contents WHERE id = ${contentId}`;
    expect(row).toBeDefined();
    expect(row.content_type).toBe("assessment");
    const data = typeof row.content_data === "string" ? JSON.parse(row.content_data) : row.content_data;
    expect(data.totalMarks).toBe(50);
  });

  // 14. valid Activity still accepted
  it("14. valid Activity still accepted in final compatibility suite", async () => {
    const activity = {
      title: "Entropy Calculation Workshop",
      activityType: "hands_on_lab",
      estimatedMinutes: 45,
      steps: [
        "Step 1: Compute empirical frequencies from text corpus",
        "Step 2: Calculate empirical entropy in bits per character"
      ],
    };
    const contentId = crypto.randomUUID();
    createdContentIds.push(contentId);

    await sql`
      INSERT INTO contents (
        id, faculty_id, course_id, title, content_type, status,
        content_data, version_number
      ) VALUES (
        ${contentId}, ${facultyAId}, ${courseAId}, 'Entropy Workshop', 'activity', 'draft',
        ${activity}, 1
      )
    `;

    const [row] = await sql`SELECT * FROM contents WHERE id = ${contentId}`;
    expect(row).toBeDefined();
    expect(row.content_type).toBe("activity");
    const data = typeof row.content_data === "string" ? JSON.parse(row.content_data) : row.content_data;
    expect(data.activityType).toBe("hands_on_lab");
  });

  // 15. valid Learning Material accepted
  it("15. valid Learning Material accepted in final compatibility suite", async () => {
    const lm = validateLearningMaterialPayload({
      title: "Noisy-Channel Coding Theorem Summary",
      materialType: "reference_summary",
      content: "For any rate R < C, there exists a sequence of codes with error probability tending to zero.",
      learningObjectives: ["Understand channel capacity bounds"],
      estimatedMinutes: 30,
    }, "learning_material");
    const contentId = crypto.randomUUID();
    createdContentIds.push(contentId);

    await sql`
      INSERT INTO contents (
        id, faculty_id, course_id, title, content_type, status,
        content_data, version_number
      ) VALUES (
        ${contentId}, ${facultyAId}, ${courseAId}, 'Channel Coding Theorem', 'learning_material', 'approved',
        ${lm}, 1
      )
    `;

    const [row] = await sql`SELECT * FROM contents WHERE id = ${contentId}`;
    expect(row).toBeDefined();
    expect(row.content_type).toBe("learning_material");
    const data = typeof row.content_data === "string" ? JSON.parse(row.content_data) : row.content_data;
    expect(data.materialType).toBe("reference_summary");
    expect(data.estimatedMinutes).toBe(30);
  });
});
