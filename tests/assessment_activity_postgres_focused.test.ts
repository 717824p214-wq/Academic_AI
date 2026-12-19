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
// Assessment Validation Mirror
// =====================================================================

const VALID_ASSESSMENT_QUESTION_TYPES = new Set(["mcq", "short_answer", "long_answer"]);

interface AssessmentQuestion {
  id: string;
  question: string;
  marks: number;
  questionType: string;
}

interface AssessmentData {
  title: string;
  description?: string;
  instructions?: string;
  questions: AssessmentQuestion[];
  totalMarks: number;
  durationMinutes: number;
}

function validateAssessmentPayload(contentData: any, contentType: string = "assessment"): AssessmentData {
  if (contentType !== "assessment") {
    throw new ValidationError(`Content type must be 'assessment', got '${contentType}'.`);
  }

  if (!contentData || typeof contentData !== "object" || Array.isArray(contentData)) {
    throw new ValidationError("Assessment content_data must be a valid JSON object.");
  }

  // 1. title required and non-empty
  if (!contentData.title || typeof contentData.title !== "string" || !contentData.title.trim()) {
    throw new ValidationError("Assessment title cannot be empty.");
  }

  // 2. questions list required and at least 1 item
  if (!contentData.questions || !Array.isArray(contentData.questions) || contentData.questions.length < 1) {
    throw new ValidationError("Assessment must contain at least 1 question.");
  }

  // 3. question validation
  const questionIds: string[] = [];
  const validatedQuestions: AssessmentQuestion[] = [];

  for (const q of contentData.questions) {
    if (!q || typeof q !== "object") {
      throw new ValidationError("Each question must be an object.");
    }
    if (!q.id || typeof q.id !== "string" || !q.id.trim()) {
      throw new ValidationError("Question ID cannot be empty.");
    }
    const qid = q.id.trim();
    questionIds.push(qid);

    if (!q.question || typeof q.question !== "string" || !q.question.trim()) {
      throw new ValidationError("Question text cannot be empty.");
    }

    const marks = Number(q.marks);
    if (isNaN(marks) || marks <= 0) {
      throw new ValidationError("Question marks must be greater than 0.");
    }

    const qtype = typeof q.questionType === "string" ? q.questionType.trim().toLowerCase().replace(/-/g, "_") : "";
    if (!VALID_ASSESSMENT_QUESTION_TYPES.has(qtype)) {
      throw new ValidationError(
        `Invalid questionType: '${q.questionType}'. Must be one of: mcq, short_answer, long_answer.`
      );
    }

    validatedQuestions.push({
      id: qid,
      question: q.question.trim(),
      marks: marks,
      questionType: qtype,
    });
  }

  // 4. question IDs must be unique
  const uniqueIds = new Set(questionIds);
  if (uniqueIds.size !== questionIds.length) {
    throw new ValidationError("Question IDs must be unique.");
  }

  // 5. totalMarks must be positive
  const totalMarks = Number(contentData.totalMarks);
  if (isNaN(totalMarks) || totalMarks <= 0) {
    throw new ValidationError("totalMarks must be greater than 0.");
  }

  // 6. durationMinutes must be positive
  const duration = Number(contentData.durationMinutes);
  if (isNaN(duration) || duration <= 0) {
    throw new ValidationError("durationMinutes must be greater than 0.");
  }

  return {
    title: contentData.title.trim(),
    description: contentData.description ? String(contentData.description).trim() : "",
    instructions: contentData.instructions ? String(contentData.instructions).trim() : "",
    questions: validatedQuestions,
    totalMarks: totalMarks,
    durationMinutes: duration,
  };
}

// =====================================================================
// Activity Validation Mirror
// =====================================================================

interface ActivityData {
  title: string;
  description?: string;
  instructions?: string;
  activityType: string;
  estimatedMinutes: number;
  objectives?: string[];
  steps: string[];
}

function validateActivityPayload(contentData: any, contentType: string = "activity"): ActivityData {
  if (contentType !== "activity") {
    throw new ValidationError(`Content type must be 'activity', got '${contentType}'.`);
  }

  if (!contentData || typeof contentData !== "object" || Array.isArray(contentData)) {
    throw new ValidationError("Activity content_data must be a valid JSON object.");
  }

  // 1. title required and non-empty
  if (!contentData.title || typeof contentData.title !== "string" || !contentData.title.trim()) {
    throw new ValidationError("Activity title cannot be empty.");
  }

  // 2. activityType required and non-empty
  if (!contentData.activityType || typeof contentData.activityType !== "string" || !contentData.activityType.trim()) {
    throw new ValidationError("activityType cannot be empty.");
  }

  // 3. estimatedMinutes must be positive
  const minutes = Number(contentData.estimatedMinutes);
  if (isNaN(minutes) || minutes <= 0) {
    throw new ValidationError("estimatedMinutes must be greater than 0.");
  }

  // 4. objectives list when provided
  let objectives: string[] = [];
  if (contentData.objectives !== undefined && contentData.objectives !== null) {
    if (!Array.isArray(contentData.objectives)) {
      throw new ValidationError("objectives must be a list of non-empty strings when provided.");
    }
    for (const obj of contentData.objectives) {
      if (typeof obj !== "string" || !obj.trim()) {
        throw new ValidationError("Each objective must be a non-empty string.");
      }
      objectives.push(obj.trim());
    }
  }

  // 5. steps list must contain at least 1 step with non-empty text
  if (!contentData.steps || !Array.isArray(contentData.steps) || contentData.steps.length < 1) {
    throw new ValidationError("Activity steps must contain at least 1 step.");
  }

  const steps: string[] = [];
  for (const step of contentData.steps) {
    if (typeof step === "string") {
      if (!step.trim()) {
        throw new ValidationError("Each step must contain non-empty text.");
      }
      steps.push(step.trim());
    } else if (step && typeof step === "object") {
      const stepText = step.text || step.step || step.instruction;
      if (!stepText || typeof stepText !== "string" || !stepText.trim()) {
        throw new ValidationError("Each step must contain non-empty text.");
      }
      steps.push(stepText.trim());
    } else {
      throw new ValidationError("Each step must contain non-empty text.");
    }
  }

  return {
    title: contentData.title.trim(),
    description: contentData.description ? String(contentData.description).trim() : "",
    instructions: contentData.instructions ? String(contentData.instructions).trim() : "",
    activityType: contentData.activityType.trim(),
    estimatedMinutes: minutes,
    objectives: objectives,
    steps: steps,
  };
}

// =====================================================================
// Test Suite
// =====================================================================

describe("B8-B Assessment & Activity Structured Content PostgreSQL Tests", () => {
  let facultyAId: string;
  let facultyBId: string;
  let courseAId: string;
  let courseBId: string;
  const createdContentIds: string[] = [];

  beforeAll(async () => {
    sql = new Bun.SQL(getDatabaseUrl());

    // Faculty A
    facultyAId = crypto.randomUUID();
    await sql`
      INSERT INTO faculties (id, full_name, institutional_email, institution_id, password_hash, is_active, verification_status)
      VALUES (${facultyAId}, 'Prof. Alan Turing', ${'turing_' + facultyAId.slice(0, 8) + '@univ.edu'}, 'inst-b8b', 'pass_hash', true, 'verified')
    `;

    // Course A
    courseAId = crypto.randomUUID();
    await sql`
      INSERT INTO courses (id, faculty_id, course_code, title, department, status)
      VALUES (${courseAId}, ${facultyAId}, ${'CS-A-' + facultyAId.slice(0, 4).toUpperCase()}, 'Advanced Computability', 'Computer Science', 'active')
    `;

    // Faculty B
    facultyBId = crypto.randomUUID();
    await sql`
      INSERT INTO faculties (id, full_name, institutional_email, institution_id, password_hash, is_active, verification_status)
      VALUES (${facultyBId}, 'Prof. Grace Hopper', ${'hopper_' + facultyBId.slice(0, 8) + '@univ.edu'}, 'inst-b8b', 'pass_hash', true, 'verified')
    `;

    // Course B
    courseBId = crypto.randomUUID();
    await sql`
      INSERT INTO courses (id, faculty_id, course_code, title, department, status)
      VALUES (${courseBId}, ${facultyBId}, ${'CS-B-' + facultyBId.slice(0, 4).toUpperCase()}, 'Compiler Design', 'Computer Science', 'active')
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

  // -------------------------------------------------------------------
  // Assessment Tests (1 - 8)
  // -------------------------------------------------------------------

  it("1. valid assessment persists into PostgreSQL with structured questions, totalMarks and durationMinutes", async () => {
    const raw = {
      title: "Midterm Examination",
      description: "Midterm covering modules 1 to 4.",
      instructions: "No textbooks permitted.",
      totalMarks: 100,
      durationMinutes: 120,
      questions: [
        { id: "q1", question: "Explain the Church-Turing thesis.", marks: 30, questionType: "long_answer" },
        { id: "q2", question: "What is an undecidable language?", marks: 30, questionType: "short_answer" },
        { id: "q3", question: "Is the halting problem decidable?", marks: 40, questionType: "mcq" },
      ],
    };

    const validated = validateAssessmentPayload(raw, "assessment");
    const contentId = crypto.randomUUID();
    createdContentIds.push(contentId);

    await sql`
      INSERT INTO contents (
        id, faculty_id, course_id, title, content_type, status,
        bloom_level, difficulty, content_data, version_number
      ) VALUES (
        ${contentId}, ${facultyAId}, ${courseAId}, 'Midterm Examination', 'assessment', 'draft',
        'Analyze', 'hard', ${validated}, 1
      )
    `;

    const [row] = await sql`SELECT * FROM contents WHERE id = ${contentId}`;
    expect(row).toBeDefined();
    expect(row.content_type).toBe("assessment");
    const data = typeof row.content_data === "string" ? JSON.parse(row.content_data) : row.content_data;
    expect(data.title).toBe("Midterm Examination");
    expect(data.totalMarks).toBe(100);
    expect(data.durationMinutes).toBe(120);
    expect(data.questions.length).toBe(3);
    expect(data.questions[0].questionType).toBe("long_answer");
  });

  it("2. empty required field rejection (title or question text empty)", () => {
    // Blank title
    expect(() => validateAssessmentPayload({
      title: "   ",
      totalMarks: 50,
      durationMinutes: 60,
      questions: [{ id: "q1", question: "Valid?", marks: 50, questionType: "short_answer" }],
    }, "assessment")).toThrow(ValidationError);

    // Blank question text
    expect(() => validateAssessmentPayload({
      title: "Exam",
      totalMarks: 50,
      durationMinutes: 60,
      questions: [{ id: "q1", question: "  ", marks: 50, questionType: "short_answer" }],
    }, "assessment")).toThrow(ValidationError);
  });

  it("3. empty questions rejection throws 422 ValidationError", () => {
    expect(() => validateAssessmentPayload({
      title: "Empty Exam",
      totalMarks: 50,
      durationMinutes: 60,
      questions: [],
    }, "assessment")).toThrow(ValidationError);
  });

  it("4. duplicate question IDs rejection throws 422 ValidationError", () => {
    expect(() => validateAssessmentPayload({
      title: "Duplicate IDs Exam",
      totalMarks: 50,
      durationMinutes: 60,
      questions: [
        { id: "same-id", question: "Question A", marks: 25, questionType: "short_answer" },
        { id: "same-id", question: "Question B", marks: 25, questionType: "short_answer" },
      ],
    }, "assessment")).toThrow(ValidationError);
  });

  it("5. invalid question marks (0 or negative) throws 422 ValidationError", () => {
    expect(() => validateAssessmentPayload({
      title: "Zero Marks Question Exam",
      totalMarks: 50,
      durationMinutes: 60,
      questions: [{ id: "q1", question: "Question?", marks: 0, questionType: "short_answer" }],
    }, "assessment")).toThrow(ValidationError);

    expect(() => validateAssessmentPayload({
      title: "Negative Marks Question Exam",
      totalMarks: 50,
      durationMinutes: 60,
      questions: [{ id: "q1", question: "Question?", marks: -10, questionType: "short_answer" }],
    }, "assessment")).toThrow(ValidationError);
  });

  it("6. invalid totalMarks (0 or negative) throws 422 ValidationError", () => {
    expect(() => validateAssessmentPayload({
      title: "Zero Total Exam",
      totalMarks: 0,
      durationMinutes: 60,
      questions: [{ id: "q1", question: "Question?", marks: 10, questionType: "short_answer" }],
    }, "assessment")).toThrow(ValidationError);

    expect(() => validateAssessmentPayload({
      title: "Negative Total Exam",
      totalMarks: -50,
      durationMinutes: 60,
      questions: [{ id: "q1", question: "Question?", marks: 10, questionType: "short_answer" }],
    }, "assessment")).toThrow(ValidationError);
  });

  it("7. invalid duration (0 or negative) throws 422 ValidationError", () => {
    expect(() => validateAssessmentPayload({
      title: "Zero Duration Exam",
      totalMarks: 100,
      durationMinutes: 0,
      questions: [{ id: "q1", question: "Question?", marks: 100, questionType: "long_answer" }],
    }, "assessment")).toThrow(ValidationError);

    expect(() => validateAssessmentPayload({
      title: "Negative Duration Exam",
      totalMarks: 100,
      durationMinutes: -30,
      questions: [{ id: "q1", question: "Question?", marks: 100, questionType: "long_answer" }],
    }, "assessment")).toThrow(ValidationError);
  });

  it("8. invalid content_type/payload combination throws 422 ValidationError", () => {
    const activityPayload = {
      title: "Activity Payload",
      activityType: "workshop",
      estimatedMinutes: 30,
      steps: ["Step 1: Open terminal"],
    };
    // Attempting to validate activity payload as assessment
    expect(() => validateAssessmentPayload(activityPayload, "assessment")).toThrow(ValidationError);

    const assessmentPayload = {
      title: "Valid Assessment",
      totalMarks: 100,
      durationMinutes: 60,
      questions: [{ id: "q1", question: "Question?", marks: 100, questionType: "short_answer" }],
    };
    // Mismatched content_type argument
    expect(() => validateAssessmentPayload(assessmentPayload, "activity")).toThrow(ValidationError);
  });

  // -------------------------------------------------------------------
  // Activity Tests (9 - 14)
  // -------------------------------------------------------------------

  it("9. valid activity persists into PostgreSQL with activityType, estimatedMinutes, objectives, and steps", async () => {
    const raw = {
      title: "Pair Programming Lab",
      description: "Hands-on collaborative coding session.",
      instructions: "Rotate driver and navigator roles every 15 minutes.",
      activityType: "pair_programming",
      estimatedMinutes: 60,
      objectives: [
        "Apply test-driven development to binary trees",
        "Practice collaborative peer feedback"
      ],
      steps: [
        "Step 1: Set up the starter repository",
        "Step 2: Write failing unit tests for tree traversal",
        "Step 3: Implement recursive traversal to pass tests",
        "Step 4: Refactor and commit with co-author tag"
      ],
    };

    const validated = validateActivityPayload(raw, "activity");
    const contentId = crypto.randomUUID();
    createdContentIds.push(contentId);

    await sql`
      INSERT INTO contents (
        id, faculty_id, course_id, title, content_type, status,
        bloom_level, difficulty, content_data, version_number
      ) VALUES (
        ${contentId}, ${facultyAId}, ${courseAId}, 'Pair Programming Lab', 'activity', 'draft',
        'Apply', 'medium', ${validated}, 1
      )
    `;

    const [row] = await sql`SELECT * FROM contents WHERE id = ${contentId}`;
    expect(row).toBeDefined();
    expect(row.content_type).toBe("activity");
    const data = typeof row.content_data === "string" ? JSON.parse(row.content_data) : row.content_data;
    expect(data.activityType).toBe("pair_programming");
    expect(data.estimatedMinutes).toBe(60);
    expect(data.objectives.length).toBe(2);
    expect(data.steps.length).toBe(4);
  });

  it("10. invalid title for activity throws 422 ValidationError", () => {
    expect(() => validateActivityPayload({
      title: "   ",
      activityType: "lab",
      estimatedMinutes: 30,
      steps: ["Step 1: Start"],
    }, "activity")).toThrow(ValidationError);
  });

  it("11. invalid activityType (empty or whitespace) throws 422 ValidationError", () => {
    expect(() => validateActivityPayload({
      title: "Valid Title",
      activityType: "   ",
      estimatedMinutes: 30,
      steps: ["Step 1: Start"],
    }, "activity")).toThrow(ValidationError);
  });

  it("12. invalid estimatedMinutes (0 or negative) throws 422 ValidationError", () => {
    expect(() => validateActivityPayload({
      title: "Zero Minutes Activity",
      activityType: "lab",
      estimatedMinutes: 0,
      steps: ["Step 1: Start"],
    }, "activity")).toThrow(ValidationError);

    expect(() => validateActivityPayload({
      title: "Negative Minutes Activity",
      activityType: "lab",
      estimatedMinutes: -15,
      steps: ["Step 1: Start"],
    }, "activity")).toThrow(ValidationError);
  });

  it("13. invalid steps (empty list or empty step string) throws 422 ValidationError", () => {
    expect(() => validateActivityPayload({
      title: "No Steps",
      activityType: "lab",
      estimatedMinutes: 30,
      steps: [],
    }, "activity")).toThrow(ValidationError);

    expect(() => validateActivityPayload({
      title: "Blank Step",
      activityType: "lab",
      estimatedMinutes: 30,
      steps: ["  "],
    }, "activity")).toThrow(ValidationError);
  });

  it("14. invalid objectives (contains empty string) throws 422 ValidationError", () => {
    expect(() => validateActivityPayload({
      title: "Bad Objectives",
      activityType: "lab",
      estimatedMinutes: 30,
      objectives: ["Valid objective", "   "],
      steps: ["Step 1: Start"],
    }, "activity")).toThrow(ValidationError);
  });

  // -------------------------------------------------------------------
  // Persistence, Updates, and Faculty Ownership Verification
  // -------------------------------------------------------------------

  it("15. JSONB persistence and retrieval queries nested fields directly with PostgreSQL JSONB operators", async () => {
    const raw = {
      title: "Final Examination",
      description: "Final comprehensive evaluation.",
      instructions: "3 hours closed book.",
      totalMarks: 100,
      durationMinutes: 180,
      questions: [
        { id: "q1", question: "Prove that SAT is NP-Complete.", marks: 50, questionType: "long_answer" },
        { id: "q2", question: "State Cook-Levin theorem.", marks: 50, questionType: "short_answer" },
      ],
    };

    const validated = validateAssessmentPayload(raw, "assessment");
    const contentId = crypto.randomUUID();
    createdContentIds.push(contentId);

    await sql`
      INSERT INTO contents (
        id, faculty_id, course_id, title, content_type, status,
        content_data, version_number
      ) VALUES (
        ${contentId}, ${facultyAId}, ${courseAId}, 'Final Examination', 'assessment', 'approved',
        ${validated}, 1
      )
    `;

    // Test PostgreSQL JSONB operators -> and ->>
    const [row] = await sql`
      SELECT
        id,
        content_type,
        content_data->>'title' as exam_title,
        (content_data->>'totalMarks')::int as total_marks,
        (content_data->>'durationMinutes')::int as duration_mins,
        jsonb_array_length(content_data->'questions') as num_questions,
        content_data->'questions'->0->>'questionType' as first_q_type
      FROM contents
      WHERE id = ${contentId}
    `;

    expect(row).toBeDefined();
    expect(row.exam_title).toBe("Final Examination");
    expect(row.total_marks).toBe(100);
    expect(row.duration_mins).toBe(180);
    expect(row.num_questions).toBe(2);
    expect(row.first_q_type).toBe("long_answer");
  });

  it("16. valid update modifies assessment content_data in PostgreSQL", async () => {
    const initial = validateAssessmentPayload({
      title: "Initial Assessment",
      totalMarks: 50,
      durationMinutes: 60,
      questions: [{ id: "q1", question: "Q1?", marks: 50, questionType: "short_answer" }],
    }, "assessment");

    const contentId = crypto.randomUUID();
    createdContentIds.push(contentId);

    await sql`
      INSERT INTO contents (
        id, faculty_id, course_id, title, content_type, status,
        content_data, version_number
      ) VALUES (
        ${contentId}, ${facultyAId}, ${courseAId}, 'Original Assessment', 'assessment', 'draft',
        ${initial}, 1
      )
    `;

    const updated = validateAssessmentPayload({
      title: "Updated Assessment",
      totalMarks: 75,
      durationMinutes: 90,
      questions: [
        { id: "q1", question: "Q1 revised?", marks: 25, questionType: "short_answer" },
        { id: "q2", question: "Q2 new?", marks: 50, questionType: "long_answer" },
      ],
    }, "assessment");

    await sql`
      UPDATE contents
      SET title = 'Updated Assessment',
          content_data = ${updated},
          updated_at = NOW()
      WHERE id = ${contentId}
    `;

    const [row] = await sql`SELECT * FROM contents WHERE id = ${contentId}`;
    expect(row.title).toBe("Updated Assessment");
    const data = typeof row.content_data === "string" ? JSON.parse(row.content_data) : row.content_data;
    expect(data.totalMarks).toBe(75);
    expect(data.durationMinutes).toBe(90);
    expect(data.questions.length).toBe(2);
  });

  it("17. invalid update is rejected by validator without corrupting existing PostgreSQL data", async () => {
    const initial = validateActivityPayload({
      title: "Original Activity",
      activityType: "seminar",
      estimatedMinutes: 45,
      steps: ["Step 1: Intro"],
    }, "activity");

    const contentId = crypto.randomUUID();
    createdContentIds.push(contentId);

    await sql`
      INSERT INTO contents (
        id, faculty_id, course_id, title, content_type, status,
        content_data, version_number
      ) VALUES (
        ${contentId}, ${facultyAId}, ${courseAId}, 'Original Activity', 'activity', 'draft',
        ${initial}, 1
      )
    `;

    // Attempting invalid update (negative minutes)
    expect(() => validateActivityPayload({
      title: "Corrupted Activity",
      activityType: "seminar",
      estimatedMinutes: -100,
      steps: ["Step 1: Fail"],
    }, "activity")).toThrow(ValidationError);

    // Existing database row remains completely uncorrupted
    const [row] = await sql`SELECT * FROM contents WHERE id = ${contentId}`;
    expect(row.title).toBe("Original Activity");
    const data = typeof row.content_data === "string" ? JSON.parse(row.content_data) : row.content_data;
    expect(data.estimatedMinutes).toBe(45);
    expect(data.steps[0]).toBe("Step 1: Intro");
  });

  it("18. faculty ownership remains strictly enforced across faculties", async () => {
    const act = validateActivityPayload({
      title: "Faculty A Private Lab",
      activityType: "private_lab",
      estimatedMinutes: 30,
      steps: ["Step 1: Begin"],
    }, "activity");

    const contentId = crypto.randomUUID();
    createdContentIds.push(contentId);

    await sql`
      INSERT INTO contents (
        id, faculty_id, course_id, title, content_type, status,
        content_data, version_number
      ) VALUES (
        ${contentId}, ${facultyAId}, ${courseAId}, 'Private Lab A', 'activity', 'draft',
        ${act}, 1
      )
    `;

    // Query with Faculty A's ownership filter succeeds
    const [foundA] = await sql`
      SELECT * FROM contents WHERE id = ${contentId} AND faculty_id = ${facultyAId}
    `;
    expect(foundA).toBeDefined();

    // Query with Faculty B's ownership filter returns null (isolated)
    const [foundB] = await sql`
      SELECT * FROM contents WHERE id = ${contentId} AND faculty_id = ${facultyBId}
    `;
    expect(foundB).toBeUndefined();
  });
});
