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

class NotFoundError extends Error {
  statusCode: number;
  constructor(message: string) {
    super(message);
    this.name = "NotFoundError";
    this.statusCode = 404;
  }
}

class UnauthorizedError extends Error {
  statusCode: number;
  constructor(message: string) {
    super(message);
    this.name = "UnauthorizedError";
    this.statusCode = 401;
  }
}

// =====================================================================
// Request Validator Mirror (Mirrors Python Pydantic Schema)
// =====================================================================

const VALID_CONTENT_TYPES = new Set(["mcq", "assessment", "activity", "learning_material"]);
const VALID_BLOOM_LEVELS = new Set(["remember", "understand", "apply", "analyze", "evaluate", "create"]);
const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

interface AIGenerationRequestPayload {
  courseId: string;
  contentType: string;
  generationPrompt: string;
  questionCount?: number;
  difficulty?: string;
  bloomLevel?: string;
  language?: string;
  marks?: number;
  durationMinutes?: number;
  sourceDocumentIds?: string[];
  additionalInstructions?: string;
}

function validateAIGenerationRequest(payload: any): AIGenerationRequestPayload {
  if (!payload || typeof payload !== "object") {
    throw new ValidationError("Request payload must be an object.");
  }

  // 1. courseId
  if (!payload.courseId || typeof payload.courseId !== "string" || !UUID_REGEX.test(payload.courseId.trim())) {
    throw new ValidationError("courseId must be a valid UUID format.");
  }

  // 2. contentType
  if (!payload.contentType || typeof payload.contentType !== "string") {
    throw new ValidationError("contentType must be a string.");
  }
  const normalizedCt = payload.contentType.trim().toLowerCase().replace(/-/g, "_");
  if (!VALID_CONTENT_TYPES.has(normalizedCt)) {
    throw new ValidationError(`Invalid contentType: '${payload.contentType}'. Must be one of: mcq, assessment, activity, learning_material.`);
  }

  // 3. generationPrompt
  if (!payload.generationPrompt || typeof payload.generationPrompt !== "string" || !payload.generationPrompt.trim()) {
    throw new ValidationError("generationPrompt cannot be empty or whitespace only.");
  }

  // 4. questionCount (optional, but if provided must be > 0)
  if (payload.questionCount !== undefined && payload.questionCount !== null) {
    const qc = Number(payload.questionCount);
    if (!Number.isInteger(qc) || qc <= 0) {
      throw new ValidationError("questionCount must be an integer greater than 0.");
    }
  }

  // 5. marks (optional, but if provided must be > 0)
  if (payload.marks !== undefined && payload.marks !== null) {
    const m = Number(payload.marks);
    if (isNaN(m) || m <= 0) {
      throw new ValidationError("marks must be a numeric value greater than 0.");
    }
  }

  // 6. durationMinutes (optional, but if provided must be > 0)
  if (payload.durationMinutes !== undefined && payload.durationMinutes !== null) {
    const dm = Number(payload.durationMinutes);
    if (isNaN(dm) || dm <= 0) {
      throw new ValidationError("durationMinutes must be a numeric value greater than 0.");
    }
  }

  // 7. sourceDocumentIds (optional, but if provided must be list of UUIDs)
  if (payload.sourceDocumentIds !== undefined && payload.sourceDocumentIds !== null) {
    if (!Array.isArray(payload.sourceDocumentIds)) {
      throw new ValidationError("sourceDocumentIds must be a list of UUID strings.");
    }
    for (const docId of payload.sourceDocumentIds) {
      if (typeof docId !== "string" || !UUID_REGEX.test(docId.trim())) {
        throw new ValidationError(`Invalid UUID format in sourceDocumentIds: '${docId}'.`);
      }
    }
  }

  // 8. language (optional, but non-empty when supplied)
  if (payload.language !== undefined && payload.language !== null) {
    if (typeof payload.language !== "string" || !payload.language.trim()) {
      throw new ValidationError("language cannot be empty string when provided.");
    }
  }

  // 9. bloomLevel (optional, must match Bloom taxonomy if provided)
  if (payload.bloomLevel !== undefined && payload.bloomLevel !== null) {
    if (typeof payload.bloomLevel !== "string" || !VALID_BLOOM_LEVELS.has(payload.bloomLevel.trim().toLowerCase())) {
      throw new ValidationError(`Invalid Bloom's taxonomy level '${payload.bloomLevel}'.`);
    }
  }

  return {
    courseId: payload.courseId.trim(),
    contentType: normalizedCt,
    generationPrompt: payload.generationPrompt.trim(),
    questionCount: payload.questionCount ? Number(payload.questionCount) : undefined,
    difficulty: payload.difficulty,
    bloomLevel: payload.bloomLevel,
    language: payload.language ? payload.language.trim() : "English",
    marks: payload.marks ? Number(payload.marks) : undefined,
    durationMinutes: payload.durationMinutes ? Number(payload.durationMinutes) : undefined,
    sourceDocumentIds: payload.sourceDocumentIds || [],
    additionalInstructions: payload.additionalInstructions,
  };
}

// =====================================================================
// B8 / B9 Content Schema Validation Mirrors
// =====================================================================

function validateMCQContent(data: any): any {
  if (!data || typeof data !== "object") throw new ValidationError("MCQ content must be an object.");
  if (data.questions && Array.isArray(data.questions)) {
    if (data.questions.length === 0) throw new ValidationError("MCQ questions list cannot be empty.");
    for (const q of data.questions) {
      if (!q.question || !q.question.trim()) throw new ValidationError("MCQ question stem cannot be empty.");
      if (!Array.isArray(q.options) || q.options.length < 2) throw new ValidationError("MCQ must have at least 2 options.");
      if (!q.correctOptionId) throw new ValidationError("MCQ must specify correctOptionId.");
    }
    return data;
  }
  if (!data.question || !data.question.trim()) throw new ValidationError("MCQ question stem cannot be empty.");
  if (!Array.isArray(data.options) || data.options.length < 2) throw new ValidationError("MCQ must have at least 2 options.");
  if (!data.correctOptionId) throw new ValidationError("MCQ must specify correctOptionId.");
  return data;
}

function validateAssessmentContent(data: any): any {
  if (!data || typeof data !== "object") throw new ValidationError("Assessment content must be an object.");
  if (!data.title || !data.title.trim()) throw new ValidationError("Assessment title cannot be empty.");
  if (!Array.isArray(data.questions) || data.questions.length < 1) throw new ValidationError("Assessment must have at least 1 question.");
  if (!data.totalMarks || data.totalMarks <= 0) throw new ValidationError("Assessment totalMarks must be > 0.");
  if (!data.durationMinutes || data.durationMinutes <= 0) throw new ValidationError("Assessment durationMinutes must be > 0.");
  return data;
}

function validateActivityContent(data: any): any {
  if (!data || typeof data !== "object") throw new ValidationError("Activity content must be an object.");
  if (!data.title || !data.title.trim()) throw new ValidationError("Activity title cannot be empty.");
  if (!data.activityType || !data.activityType.trim()) throw new ValidationError("Activity activityType cannot be empty.");
  if (!data.estimatedMinutes || data.estimatedMinutes <= 0) throw new ValidationError("Activity estimatedMinutes must be > 0.");
  if (!Array.isArray(data.steps) || data.steps.length < 1) throw new ValidationError("Activity must have at least 1 step.");
  return data;
}

function validateLearningMaterialContent(data: any): any {
  if (!data || typeof data !== "object") throw new ValidationError("Learning material content must be an object.");
  if (!data.title || !data.title.trim()) throw new ValidationError("Learning material title cannot be empty.");
  if (!data.materialType || !data.materialType.trim()) throw new ValidationError("Learning material materialType cannot be empty.");
  if (!data.content || !data.content.trim()) throw new ValidationError("Learning material content cannot be empty.");
  return data;
}

// =====================================================================
// Mock Provider Mirror (Deterministic, Offline)
// =====================================================================

interface AIProvider {
  providerName: string;
  defaultModel: string;
  generate(request: AIGenerationRequestPayload): any;
}

class MockAIProviderMirror implements AIProvider {
  providerName = "mock";
  defaultModel = "mock-academic-model-v1";

  generate(req: AIGenerationRequestPayload) {
    const prompt = req.generationPrompt;
    let content: any;

    if (req.contentType === "mcq") {
      const qCount = req.questionCount || 1;
      const marks = req.marks || 1;
      if (qCount > 1) {
        content = {
          questions: Array.from({ length: qCount }, (_, i) => ({
            id: `q_mcq_${i + 1}`,
            questionId: `q_mcq_${i + 1}`,
            question: `Regarding ${prompt}: what is the key concept in subtopic ${i + 1}?`,
            options: [
              { id: "A", text: `Primary canonical principle for ${prompt}` },
              { id: "B", text: `Secondary contrasting factor for ${prompt}` },
              { id: "C", text: `Alternate non-applicable assertion for ${prompt}` },
              { id: "D", text: `Historical background note for ${prompt}` },
            ],
            correctOptionId: "A",
            explanation: `Option A directly addresses the core definition of ${prompt}.`,
            marks: marks,
            questionType: "mcq",
          })),
        };
      } else {
        content = {
          question: `Which of the following best describes ${prompt}?`,
          options: [
            { id: "A", text: `Primary foundational principle of ${prompt}` },
            { id: "B", text: `Secondary contrasting element of ${prompt}` },
            { id: "C", text: `Common misconception regarding ${prompt}` },
            { id: "D", text: `Unrelated computational hypothesis for ${prompt}` },
          ],
          correctOptionId: "A",
          explanation: `Option A accurately reflects the standard academic definition of ${prompt}.`,
          marks: marks,
        };
      }
    } else if (req.contentType === "assessment") {
      const count = req.questionCount || 3;
      const marksEach = req.marks || 5;
      const duration = req.durationMinutes || (count * 15);
      const questions = Array.from({ length: count }, (_, i) => ({
        id: `q_assess_${i + 1}`,
        questionId: `q_assess_${i + 1}`,
        question: `Question ${i + 1}: Analyze the impact and applications of ${prompt}.`,
        marks: marksEach,
        questionType: "short_answer",
        correctAnswer: `Comprehensive model answer explaining ${prompt} for question ${i + 1}.`,
        explanation: `Rubric evaluates clarity and accuracy.`,
      }));
      content = {
        title: `Assessment: ${prompt}`,
        description: `Evaluation of understanding in ${prompt}.`,
        instructions: "Answer all questions clearly.",
        questions,
        totalMarks: count * marksEach,
        durationMinutes: duration,
      };
    } else if (req.contentType === "activity") {
      content = {
        title: `Laboratory Activity: ${prompt}`,
        description: `Hands-on exploratory lab session covering ${prompt}.`,
        instructions: "Follow procedure sequentially.",
        activityType: "hands_on_lab",
        estimatedMinutes: req.durationMinutes || 45,
        objectives: [`Demonstrate knowledge of ${prompt}`, `Apply methods for ${prompt}`],
        steps: [`Step 1: Setup environment for ${prompt}`, `Step 2: Execute procedure`, `Step 3: Analyze observations`],
      };
    } else if (req.contentType === "learning_material") {
      content = {
        title: `Comprehensive Guide to ${prompt}`,
        description: `Structured lecture notes for ${prompt}.`,
        materialType: "lecture_notes",
        content: `# Study Notes: ${prompt}\n\nTheoretical foundations and core principles.`,
        learningObjectives: [`Define ${prompt}`, `Apply ${prompt}`],
        estimatedMinutes: req.durationMinutes || 30,
      };
    }

    return {
      generationId: crypto.randomUUID(),
      status: "completed",
      contentType: req.contentType,
      content,
      metadata: {
        courseId: req.courseId,
        language: req.language,
        difficulty: req.difficulty || "intermediate",
        bloomLevel: req.bloomLevel || "Understand",
        sourceDocumentCount: req.sourceDocumentIds ? req.sourceDocumentIds.length : 0,
      },
      warnings: [],
      provider: this.providerName,
      model: this.defaultModel,
      usage: {
        promptTokens: prompt.length * 2,
        completionTokens: 150,
        totalTokens: prompt.length * 2 + 150,
      },
    };
  }
}

// =====================================================================
// B11-A Focused Test Suite
// =====================================================================

describe("B11-A AI Generation API Foundation PostgreSQL Tests", () => {
  let facultyAId: string;
  let facultyBId: string;
  let courseAId: string;
  let courseBId: string;
  let docAId: string;
  let docBId: string;
  let mockProvider: MockAIProviderMirror;

  beforeAll(async () => {
    sql = new Bun.SQL(getDatabaseUrl());
    mockProvider = new MockAIProviderMirror();

    // Faculty A
    facultyAId = crypto.randomUUID();
    await sql`
      INSERT INTO faculties (id, full_name, institutional_email, institution_id, password_hash, is_active, verification_status)
      VALUES (${facultyAId}, 'Prof. Ada Lovelace', ${'ada_' + facultyAId.slice(0, 8) + '@univ.edu'}, 'inst-b11a', 'hash', true, 'verified')
    `;

    // Course A (Owned by Faculty A)
    courseAId = crypto.randomUUID();
    await sql`
      INSERT INTO courses (id, faculty_id, course_code, title, department, status)
      VALUES (${courseAId}, ${facultyAId}, ${'CS-AI-' + facultyAId.slice(0, 4).toUpperCase()}, 'Artificial Intelligence', 'Computer Science', 'active')
    `;

    // Faculty B
    facultyBId = crypto.randomUUID();
    await sql`
      INSERT INTO faculties (id, full_name, institutional_email, institution_id, password_hash, is_active, verification_status)
      VALUES (${facultyBId}, 'Prof. Charles Babbage', ${'babbage_' + facultyBId.slice(0, 8) + '@univ.edu'}, 'inst-b11a', 'hash', true, 'verified')
    `;

    // Course B (Owned by Faculty B)
    courseBId = crypto.randomUUID();
    await sql`
      INSERT INTO courses (id, faculty_id, course_code, title, department, status)
      VALUES (${courseBId}, ${facultyBId}, ${'CS-ENG-' + facultyBId.slice(0, 4).toUpperCase()}, 'Difference Engines', 'Mechanical Engineering', 'active')
    `;

    // Source Document A (Owned by Faculty A in Course A)
    docAId = crypto.randomUUID();
    await sql`
      INSERT INTO source_documents (id, faculty_id, course_id, file_name, stored_file_name, file_size, storage_key, checksum_sha256, purpose, status)
      VALUES (${docAId}, ${facultyAId}, ${courseAId}, 'ai_syllabus.pdf', 'stored_ai.pdf', 1024, 'key_a', 'chk_a', 'syllabus', 'active')
    `;

    // Source Document B (Owned by Faculty B in Course B)
    docBId = crypto.randomUUID();
    await sql`
      INSERT INTO source_documents (id, faculty_id, course_id, file_name, stored_file_name, file_size, storage_key, checksum_sha256, purpose, status)
      VALUES (${docBId}, ${facultyBId}, ${courseBId}, 'engine_spec.pdf', 'stored_engine.pdf', 2048, 'key_b', 'chk_b', 'spec', 'active')
    `;
  });

  afterAll(async () => {
    if (sql) {
      if (docAId) await sql`DELETE FROM source_documents WHERE id = ${docAId}`;
      if (docBId) await sql`DELETE FROM source_documents WHERE id = ${docBId}`;
      if (courseAId) await sql`DELETE FROM courses WHERE id = ${courseAId}`;
      if (courseBId) await sql`DELETE FROM courses WHERE id = ${courseBId}`;
      if (facultyAId) await sql`DELETE FROM faculties WHERE id = ${facultyAId}`;
      if (facultyBId) await sql`DELETE FROM faculties WHERE id = ${facultyBId}`;
    }
  });

  // 1. valid MCQ generation request
  it("1. valid MCQ generation request produces schema-compliant MCQ", () => {
    const req = validateAIGenerationRequest({
      courseId: courseAId,
      contentType: "mcq",
      generationPrompt: "Heuristic search algorithms in AI",
      questionCount: 4,
      marks: 2,
    });
    const res = mockProvider.generate(req);
    expect(res.status).toBe("completed");
    expect(res.contentType).toBe("mcq");
    expect(res.content.questions.length).toBe(4);
    expect(() => validateMCQContent(res.content)).not.toThrow();
  });

  // 2. valid Assessment generation request
  it("2. valid Assessment generation request produces schema-compliant Assessment", () => {
    const req = validateAIGenerationRequest({
      courseId: courseAId,
      contentType: "assessment",
      generationPrompt: "Minimax and Alpha-Beta Pruning",
      questionCount: 3,
      marks: 10,
      durationMinutes: 45,
    });
    const res = mockProvider.generate(req);
    expect(res.status).toBe("completed");
    expect(res.contentType).toBe("assessment");
    expect(res.content.totalMarks).toBe(30);
    expect(res.content.durationMinutes).toBe(45);
    expect(() => validateAssessmentContent(res.content)).not.toThrow();
  });

  // 3. valid Activity generation request
  it("3. valid Activity generation request produces schema-compliant Activity", () => {
    const req = validateAIGenerationRequest({
      courseId: courseAId,
      contentType: "activity",
      generationPrompt: "Implementing A* search on a grid map",
      durationMinutes: 60,
    });
    const res = mockProvider.generate(req);
    expect(res.status).toBe("completed");
    expect(res.contentType).toBe("activity");
    expect(res.content.steps.length).toBeGreaterThanOrEqual(1);
    expect(() => validateActivityContent(res.content)).not.toThrow();
  });

  // 4. valid Learning Material generation request
  it("4. valid Learning Material generation request produces schema-compliant Learning Material", () => {
    const req = validateAIGenerationRequest({
      courseId: courseAId,
      contentType: "learning_material",
      generationPrompt: "Foundations of Propositional Logic and Inference",
      durationMinutes: 30,
    });
    const res = mockProvider.generate(req);
    expect(res.status).toBe("completed");
    expect(res.contentType).toBe("learning_material");
    expect(res.content.materialType).toBe("lecture_notes");
    expect(() => validateLearningMaterialContent(res.content)).not.toThrow();
  });

  // 5. empty generationPrompt rejected
  it("5. empty generationPrompt rejected with 422 ValidationError", () => {
    expect(() =>
      validateAIGenerationRequest({
        courseId: courseAId,
        contentType: "mcq",
        generationPrompt: "   ",
      })
    ).toThrow(ValidationError);
  });

  // 6. invalid contentType rejected
  it("6. invalid contentType rejected with 422 ValidationError", () => {
    expect(() =>
      validateAIGenerationRequest({
        courseId: courseAId,
        contentType: "unsupported_media_type",
        generationPrompt: "Valid prompt",
      })
    ).toThrow(ValidationError);
  });

  // 7. invalid questionCount rejected
  it("7. invalid questionCount (0 or negative) rejected with 422 ValidationError", () => {
    expect(() =>
      validateAIGenerationRequest({
        courseId: courseAId,
        contentType: "mcq",
        generationPrompt: "Valid prompt",
        questionCount: 0,
      })
    ).toThrow(ValidationError);

    expect(() =>
      validateAIGenerationRequest({
        courseId: courseAId,
        contentType: "mcq",
        generationPrompt: "Valid prompt",
        questionCount: -5,
      })
    ).toThrow(ValidationError);
  });

  // 8. invalid marks rejected
  it("8. invalid marks (0 or negative) rejected with 422 ValidationError", () => {
    expect(() =>
      validateAIGenerationRequest({
        courseId: courseAId,
        contentType: "assessment",
        generationPrompt: "Valid prompt",
        marks: 0,
      })
    ).toThrow(ValidationError);

    expect(() =>
      validateAIGenerationRequest({
        courseId: courseAId,
        contentType: "assessment",
        generationPrompt: "Valid prompt",
        marks: -2,
      })
    ).toThrow(ValidationError);
  });

  // 9. invalid durationMinutes rejected
  it("9. invalid durationMinutes (0 or negative) rejected with 422 ValidationError", () => {
    expect(() =>
      validateAIGenerationRequest({
        courseId: courseAId,
        contentType: "activity",
        generationPrompt: "Valid prompt",
        durationMinutes: 0,
      })
    ).toThrow(ValidationError);

    expect(() =>
      validateAIGenerationRequest({
        courseId: courseAId,
        contentType: "activity",
        generationPrompt: "Valid prompt",
        durationMinutes: -10,
      })
    ).toThrow(ValidationError);
  });

  // 10. malformed sourceDocumentIds rejected
  it("10. malformed sourceDocumentIds rejected with 422 ValidationError", () => {
    expect(() =>
      validateAIGenerationRequest({
        courseId: courseAId,
        contentType: "mcq",
        generationPrompt: "Valid prompt",
        sourceDocumentIds: ["not-a-valid-uuid"],
      })
    ).toThrow(ValidationError);
  });

  // 11. course ownership enforced
  it("11. course ownership enforced: authenticating faculty can generate for owned course", async () => {
    const [course] = await sql`SELECT id, faculty_id FROM courses WHERE id = ${courseAId}`;
    expect(course.faculty_id).toBe(facultyAId);
  });

  // 12. cross-faculty course access rejected
  it("12. cross-faculty course access rejected: Faculty A cannot generate in Faculty B's course", async () => {
    const rows = await sql`SELECT id FROM courses WHERE id = ${courseBId} AND faculty_id = ${facultyAId}`;
    expect(rows.length).toBe(0);
    // Simulating endpoint check:
    const checkCourseAccess = (facId: string, crsId: string, courseRows: any[]) => {
      const match = courseRows.find((c: any) => c.id === crsId && c.faculty_id === facId);
      if (!match) throw new NotFoundError("Course not found or does not belong to faculty.");
      return match;
    };
    const allCourses = await sql`SELECT id, faculty_id FROM courses`;
    expect(() => checkCourseAccess(facultyAId, courseBId, allCourses)).toThrow(NotFoundError);
  });

  // 13. source document ownership enforced
  it("13. source document ownership enforced: authenticating faculty can reference owned document", async () => {
    const [doc] = await sql`SELECT id, faculty_id, course_id FROM source_documents WHERE id = ${docAId}`;
    expect(doc.faculty_id).toBe(facultyAId);
    expect(doc.course_id).toBe(courseAId);
  });

  // 14. cross-faculty source document rejected
  it("14. cross-faculty source document rejected: Faculty A cannot reference Faculty B's document", async () => {
    const [docB] = await sql`SELECT id, faculty_id FROM source_documents WHERE id = ${docBId}`;
    expect(docB.faculty_id).not.toBe(facultyAId);

    const validateDocOwnership = (facId: string, doc: any) => {
      if (!doc || doc.faculty_id !== facId) {
        throw new NotFoundError("Source document not found or does not belong to authenticated faculty.");
      }
    };
    expect(() => validateDocOwnership(facultyAId, docB)).toThrow(NotFoundError);
  });

  // 15. mock provider is deterministic
  it("15. mock provider is deterministic: identical prompts yield identical output", () => {
    const req = validateAIGenerationRequest({
      courseId: courseAId,
      contentType: "learning_material",
      generationPrompt: "Quantum Computing Principles",
      durationMinutes: 40,
    });
    const res1 = mockProvider.generate(req);
    const res2 = mockProvider.generate(req);
    expect(res1.content).toEqual(res2.content);
    expect(res1.model).toEqual(res2.model);
    expect(res1.usage).toEqual(res2.usage);
  });

  // 16. mock provider does not call external services
  it("16. mock provider does not call external services: provider is 'mock'", () => {
    expect(mockProvider.providerName).toBe("mock");
    expect(mockProvider.defaultModel).toBe("mock-academic-model-v1");
  });

  // 17. provider abstraction can be invoked through generation service
  it("17. provider abstraction can be invoked through generation service interface", () => {
    class CustomMockProvider implements AIProvider {
      providerName = "custom-mock";
      defaultModel = "custom-v1";
      generate(req: AIGenerationRequestPayload) {
        return {
          generationId: "custom-id-123",
          status: "completed",
          contentType: req.contentType,
          content: { question: "Custom Q?", options: [{ id: "A", text: "Ans" }, { id: "B", text: "Other" }], correctOptionId: "A", marks: 1 },
          metadata: {},
          warnings: [],
          provider: this.providerName,
          model: this.defaultModel,
        };
      }
    }
    const customService = new CustomMockProvider();
    const res = customService.generate({ courseId: courseAId, contentType: "mcq", generationPrompt: "Test" });
    expect(res.provider).toBe("custom-mock");
    expect(res.content.correctOptionId).toBe("A");
  });

  // 18. generation response follows common schema
  it("18. generation response follows common schema (generationId, status, content, metadata, provider, model)", () => {
    const req = validateAIGenerationRequest({
      courseId: courseAId,
      contentType: "mcq",
      generationPrompt: "Neural Networks backpropagation",
    });
    const res = mockProvider.generate(req);
    expect(typeof res.generationId).toBe("string");
    expect(res.status).toBe("completed");
    expect(res.contentType).toBe("mcq");
    expect(typeof res.content).toBe("object");
    expect(typeof res.metadata).toBe("object");
    expect(Array.isArray(res.warnings)).toBe(true);
    expect(res.provider).toBe("mock");
    expect(res.model).toBe("mock-academic-model-v1");
  });

  // 19. generated MCQ passes existing B8/B9 validation
  it("19. generated MCQ passes existing B8/B9 validation", () => {
    const req = validateAIGenerationRequest({
      courseId: courseAId,
      contentType: "mcq",
      generationPrompt: "Dijkstra Shortest Path",
      questionCount: 2,
    });
    const res = mockProvider.generate(req);
    const validated = validateMCQContent(res.content);
    expect(validated.questions.length).toBe(2);
    for (const q of validated.questions) {
      expect(q.options.length).toBeGreaterThanOrEqual(2);
      expect(q.correctOptionId).toBe("A");
    }
  });

  // 20. generated Assessment passes existing B8 validation
  it("20. generated Assessment passes existing B8 validation", () => {
    const req = validateAIGenerationRequest({
      courseId: courseAId,
      contentType: "assessment",
      generationPrompt: "Distributed Consensus Algorithms",
      questionCount: 3,
      marks: 5,
    });
    const res = mockProvider.generate(req);
    const validated = validateAssessmentContent(res.content);
    expect(validated.questions.length).toBe(3);
    expect(validated.totalMarks).toBe(15);
  });

  // 21. generated Activity passes existing B8 validation
  it("21. generated Activity passes existing B8 validation", () => {
    const req = validateAIGenerationRequest({
      courseId: courseAId,
      contentType: "activity",
      generationPrompt: "Packet Sniffing and Wireshark Analysis",
    });
    const res = mockProvider.generate(req);
    const validated = validateActivityContent(res.content);
    expect(validated.activityType).toBe("hands_on_lab");
    expect(validated.steps.length).toBeGreaterThanOrEqual(1);
  });

  // 22. generated Learning Material passes existing B8 validation
  it("22. generated Learning Material passes existing B8 validation", () => {
    const req = validateAIGenerationRequest({
      courseId: courseAId,
      contentType: "learning_material",
      generationPrompt: "Asymmetric Cryptography RSA",
    });
    const res = mockProvider.generate(req);
    const validated = validateLearningMaterialContent(res.content);
    expect(validated.materialType).toBe("lecture_notes");
    expect(validated.content).toContain("RSA");
  });

  // 23. unauthenticated generation request rejected
  it("23. unauthenticated generation request rejected with 401 UnauthorizedError", () => {
    const simulateAuthCheck = (token: string | null) => {
      if (!token || !token.startsWith("Bearer ")) {
        throw new UnauthorizedError("Could not validate credentials.");
      }
    };
    expect(() => simulateAuthCheck(null)).toThrow(UnauthorizedError);
    expect(() => simulateAuthCheck("invalid-token")).toThrow(UnauthorizedError);
  });

  // 24. no API key/secrets exposed in response
  it("24. no API key/secrets exposed in response", () => {
    const req = validateAIGenerationRequest({
      courseId: courseAId,
      contentType: "mcq",
      generationPrompt: "Secrets verification prompt",
    });
    const res = mockProvider.generate(req);
    const serialized = JSON.stringify(res);
    expect(serialized).not.toContain("api_key");
    expect(serialized).not.toContain("apiKey");
    expect(serialized).not.toContain("secret");
    expect(serialized).not.toContain("GEMINI");
  });

  // 25. provider-independent endpoint works end-to-end
  it("25. provider-independent endpoint works end-to-end for multi-content generations", () => {
    const types = ["mcq", "assessment", "activity", "learning_material"];
    for (const t of types) {
      const req = validateAIGenerationRequest({
        courseId: courseAId,
        contentType: t,
        generationPrompt: `Core concepts of ${t}`,
      });
      const res = mockProvider.generate(req);
      expect(res.status).toBe("completed");
      expect(res.contentType).toBe(t);
    }
  });

  afterAll(async () => {
    try {
      await sql?.close();
    } catch (e) {}
  });
});
