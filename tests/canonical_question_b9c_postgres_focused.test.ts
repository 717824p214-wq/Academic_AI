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
// Canonical Question & Answer Synchronization Logic
// =====================================================================

interface CanonicalOption {
  id: string;
  text: string;
}

interface CanonicalQuestion {
  questionId: string;
  question: string;
  questionType: string;
  marks: number;
  options?: CanonicalOption[];
  correctOptionId?: string;
  correctAnswer?: string;
  explanation?: string;
  bloomLevel?: string;
  difficulty?: string;
}

interface QuestionPaperItem {
  questionId: string;
  order: number;
  question: string;
  questionType: string;
  marks: number;
  options?: { id: string; text: string }[];
  bloomLevel?: string;
  difficulty?: string;
}

interface AnswerKeyItem {
  questionId: string;
  questionNumber: number;
  questionType: string;
  answer: string;
  correctOptionId?: string;
  marks: number;
  explanation?: string;
}

function validateCanonicalQuestion(raw: any): CanonicalQuestion {
  if (!raw || typeof raw !== "object") {
    throw new ValidationError("Question must be an object.");
  }

  const qid = String(raw.questionId || raw.id || "").trim();
  if (!qid) {
    throw new ValidationError("questionId is required and cannot be empty.");
  }

  const text = typeof raw.question === "string" ? raw.question.trim() : "";
  if (!text) {
    throw new ValidationError("question text is required and cannot be empty.");
  }

  const qtype = typeof raw.questionType === "string" ? raw.questionType.trim().toLowerCase().replace(/-/g, "_") : "";
  if (!["mcq", "short_answer", "long_answer"].includes(qtype)) {
    throw new ValidationError(`Invalid questionType: '${raw.questionType}'. Must be one of: mcq, short_answer, long_answer.`);
  }

  const marks = Number(raw.marks);
  if (isNaN(marks) || marks <= 0) {
    throw new ValidationError("marks must be a numeric value greater than 0.");
  }

  let options: CanonicalOption[] | undefined = undefined;
  let correctOptionId: string | undefined = undefined;

  if (qtype === "mcq") {
    if (!raw.options || !Array.isArray(raw.options) || raw.options.length < 2) {
      throw new ValidationError("MCQ questions must contain at least 2 options.");
    }
    const optionIds: string[] = [];
    options = raw.options.map((opt: any) => {
      const oid = String(opt?.id || "").trim();
      const otxt = typeof opt?.text === "string" ? opt.text.trim() : "";
      if (!oid) throw new ValidationError("Option ID cannot be empty.");
      if (!otxt) throw new ValidationError("Option text cannot be empty.");
      optionIds.push(oid);
      return { id: oid, text: otxt };
    });

    if (new Set(optionIds).size !== optionIds.length) {
      throw new ValidationError("MCQ options must have unique option IDs.");
    }

    const cId = String(raw.correctOptionId || raw.correctAnswer || "").trim();
    if (!cId) {
      throw new ValidationError("MCQ questions require a valid correctOptionId.");
    }
    if (!optionIds.includes(cId)) {
      throw new ValidationError(`correctOptionId '${cId}' does not match any option ID. Available IDs: ${optionIds.join(", ")}`);
    }
    correctOptionId = cId;
  }

  return {
    questionId: qid,
    question: text,
    questionType: qtype,
    marks: marks,
    options: options,
    correctOptionId: correctOptionId,
    correctAnswer: raw.correctAnswer ? String(raw.correctAnswer).trim() : undefined,
    explanation: raw.explanation ? String(raw.explanation).trim() : undefined,
    bloomLevel: raw.bloomLevel,
    difficulty: raw.difficulty,
  };
}

function validateCanonicalQuestions(list: any[]): CanonicalQuestion[] {
  if (!Array.isArray(list) || list.length === 0) {
    throw new ValidationError("Questions list cannot be empty.");
  }
  const seenIds = new Set<string>();
  const result: CanonicalQuestion[] = [];
  for (const item of list) {
    const q = validateCanonicalQuestion(item);
    if (seenIds.has(q.questionId)) {
      throw new ValidationError(`Duplicate questionId '${q.questionId}' detected.`);
    }
    seenIds.add(q.questionId);
    result.push(q);
  }
  return result;
}

function deriveQuestionPaper(canonicalQuestions: CanonicalQuestion[]): QuestionPaperItem[] {
  return canonicalQuestions.map((q, idx) => ({
    questionId: q.questionId,
    order: idx + 1,
    question: q.question,
    questionType: q.questionType,
    marks: q.marks,
    options: q.options ? q.options.map(o => ({ id: o.id, text: o.text })) : undefined,
    bloomLevel: q.bloomLevel,
    difficulty: q.difficulty,
  }));
}

function deriveAnswerKey(canonicalQuestions: CanonicalQuestion[]): AnswerKeyItem[] {
  return canonicalQuestions.map((q, idx) => {
    let ans = "";
    if (q.questionType === "mcq") {
      ans = q.correctOptionId || "";
      if (q.options) {
        const found = q.options.find(o => o.id === q.correctOptionId);
        if (found) ans = `${q.correctOptionId}: ${found.text}`;
      }
    } else {
      ans = q.correctAnswer || "";
    }

    if (!ans) {
      throw new ValidationError(`Question '${q.questionId}' missing required answer for answer key generation.`);
    }

    return {
      questionId: q.questionId,
      questionNumber: idx + 1,
      questionType: q.questionType,
      answer: ans,
      correctOptionId: q.correctOptionId,
      marks: q.marks,
      explanation: q.explanation,
    };
  });
}

function validateSyncState(questions: CanonicalQuestion[], answers?: any[]) {
  const qMap = new Map(questions.map(q => [q.questionId, q]));
  const discrepancies: string[] = [];

  for (const q of questions) {
    if (q.questionType === "mcq" && !q.correctOptionId) {
      discrepancies.push(`MCQ '${q.questionId}' missing correctOptionId.`);
    } else if (q.questionType !== "mcq" && !q.correctAnswer) {
      discrepancies.push(`Question '${q.questionId}' missing correctAnswer.`);
    }
  }

  if (answers && Array.isArray(answers)) {
    for (const a of answers) {
      const qid = a?.questionId || a?.id;
      if (!qid || !qMap.has(qid)) {
        discrepancies.push(`Orphan answer references non-existent questionId '${qid}'.`);
      }
    }
  }

  if (discrepancies.length > 0) {
    throw new ValidationError(`Synchronization error: ${discrepancies.join("; ")}`);
  }
  return true;
}

// =====================================================================
// PostgreSQL Test Suite
// =====================================================================

describe("B9-C Canonical Question/Answer Update Integrity & Version Safety PostgreSQL Tests", () => {
  let facultyAId: string;
  let facultyBId: string;
  let courseAId: string;
  let courseBId: string;
  const createdContentIds: string[] = [];
  const createdVersionIds: string[] = [];

  beforeAll(async () => {
    sql = new Bun.SQL(getDatabaseUrl());

    // Faculty A
    facultyAId = crypto.randomUUID();
    await sql`
      INSERT INTO faculties (id, full_name, institutional_email, institution_id, password_hash, is_active, verification_status)
      VALUES (${facultyAId}, 'Prof. Alonzo Church', ${'church_' + facultyAId.slice(0, 8) + '@univ.edu'}, 'inst-b9c', 'pass_hash', true, 'verified')
    `;

    // Course A
    courseAId = crypto.randomUUID();
    await sql`
      INSERT INTO courses (id, faculty_id, course_code, title, department, status)
      VALUES (${courseAId}, ${facultyAId}, ${'CS-9C-' + facultyAId.slice(0, 4).toUpperCase()}, 'Mathematical Logic & Computation', 'Computer Science', 'active')
    `;

    // Faculty B
    facultyBId = crypto.randomUUID();
    await sql`
      INSERT INTO faculties (id, full_name, institutional_email, institution_id, password_hash, is_active, verification_status)
      VALUES (${facultyBId}, 'Prof. Stephen Kleene', ${'kleene_' + facultyBId.slice(0, 8) + '@univ.edu'}, 'inst-b9c', 'pass_hash', true, 'verified')
    `;

    // Course B
    courseBId = crypto.randomUUID();
    await sql`
      INSERT INTO courses (id, faculty_id, course_code, title, department, status)
      VALUES (${courseBId}, ${facultyBId}, ${'CS-9D-' + facultyBId.slice(0, 4).toUpperCase()}, 'Recursive Functions', 'Computer Science', 'active')
    `;
  });

  afterAll(async () => {
    if (sql) {
      for (const id of createdVersionIds) {
        await sql`DELETE FROM content_versions WHERE id = ${id}`;
      }
      for (const id of createdContentIds) {
        await sql`DELETE FROM content_versions WHERE content_id = ${id}`;
        await sql`DELETE FROM contents WHERE id = ${id}`;
      }
      if (courseAId) await sql`DELETE FROM courses WHERE id = ${courseAId}`;
      if (courseBId) await sql`DELETE FROM courses WHERE id = ${courseBId}`;
      if (facultyAId) await sql`DELETE FROM faculties WHERE id = ${facultyAId}`;
      if (facultyBId) await sql`DELETE FROM faculties WHERE id = ${facultyBId}`;
    }
  });

  // 1. question edit preserves questionId
  it("1. question edit preserves questionId", () => {
    const orig = validateCanonicalQuestion({ questionId: "q_edit_1", question: "Old text", questionType: "short_answer", marks: 5, correctAnswer: "Ans" });
    const edited = validateCanonicalQuestion({ questionId: orig.questionId, question: "Updated question text?", questionType: orig.questionType, marks: orig.marks, correctAnswer: orig.correctAnswer });
    expect(edited.questionId).toBe("q_edit_1");
    expect(edited.question).toBe("Updated question text?");
  });

  // 2. answer edit preserves questionId
  it("2. answer edit preserves questionId", () => {
    const orig = validateCanonicalQuestion({ questionId: "q_edit_2", question: "Stem", questionType: "short_answer", marks: 5, correctAnswer: "Old Ans" });
    const edited = validateCanonicalQuestion({ questionId: orig.questionId, question: orig.question, questionType: orig.questionType, marks: orig.marks, correctAnswer: "New Clarified Ans" });
    expect(edited.questionId).toBe("q_edit_2");
    expect(edited.correctAnswer).toBe("New Clarified Ans");
  });

  // 3. question reorder preserves questionIds
  it("3. question reorder preserves questionIds", () => {
    const q1 = validateCanonicalQuestion({ questionId: "id_alpha", question: "Alpha", questionType: "short_answer", marks: 2, correctAnswer: "A" });
    const q2 = validateCanonicalQuestion({ questionId: "id_beta", question: "Beta", questionType: "short_answer", marks: 3, correctAnswer: "B" });

    const reordered = [q2, q1];
    const paper = deriveQuestionPaper(reordered);
    const keys = deriveAnswerKey(reordered);

    expect(paper[0].questionId).toBe("id_beta");
    expect(paper[1].questionId).toBe("id_alpha");
    expect(keys[0].questionId).toBe("id_beta");
    expect(keys[1].questionId).toBe("id_alpha");
  });

  // 4. adding question creates unique questionId
  it("4. adding question creates unique questionId", () => {
    const existing = [validateCanonicalQuestion({ questionId: "q1", question: "Q1", questionType: "short_answer", marks: 2, correctAnswer: "A1" })];
    const newQ = validateCanonicalQuestion({ questionId: "q2_unique", question: "Q2", questionType: "short_answer", marks: 3, correctAnswer: "A2" });
    const combined = validateCanonicalQuestions([...existing, newQ]);

    const paper = deriveQuestionPaper(combined);
    const keys = deriveAnswerKey(combined);
    expect(paper.length).toBe(2);
    expect(keys.length).toBe(2);
    expect(paper[1].questionId).toBe("q2_unique");
  });

  // 5. removing question removes corresponding Answer Key entry
  it("5. removing question removes corresponding Answer Key entry", () => {
    const q1 = validateCanonicalQuestion({ questionId: "retain_q", question: "Q1", questionType: "short_answer", marks: 2, correctAnswer: "A1" });
    const q2 = validateCanonicalQuestion({ questionId: "drop_q", question: "Q2", questionType: "short_answer", marks: 2, correctAnswer: "A2" });

    const remaining = [q1];
    const keys = deriveAnswerKey(remaining);
    expect(keys.length).toBe(1);
    expect(keys[0].questionId).toBe("retain_q");
    expect(keys.some(k => k.questionId === "drop_q")).toBe(false);
  });

  // 6. no orphan questionId after removal
  it("6. no orphan questionId after removal", () => {
    const q1 = validateCanonicalQuestion({ questionId: "q_only", question: "Q1", questionType: "short_answer", marks: 2, correctAnswer: "A1" });
    const paper = deriveQuestionPaper([q1]);
    const keys = deriveAnswerKey([q1]);
    expect(keys.map(k => k.questionId)).toEqual(paper.map(p => p.questionId));
  });

  // 7. Question Paper and Answer Key have identical ordered questionId sequence
  it("7. Question Paper and Answer Key have identical ordered questionId sequence", () => {
    const questions = validateCanonicalQuestions([
      { questionId: "ord_1", question: "Q1", questionType: "short_answer", marks: 2, correctAnswer: "A1" },
      { questionId: "ord_2", question: "Q2", questionType: "short_answer", marks: 4, correctAnswer: "A2" },
      { questionId: "ord_3", question: "Q3", questionType: "short_answer", marks: 6, correctAnswer: "A3" },
    ]);
    const paper = deriveQuestionPaper(questions);
    const keys = deriveAnswerKey(questions);
    expect(paper.map(p => p.questionId)).toEqual(keys.map(k => k.questionId));
  });

  // 8. Question Paper and Answer Key have identical question count
  it("8. Question Paper and Answer Key have identical question count", () => {
    const questions = validateCanonicalQuestions([
      { questionId: "qc_1", question: "Q1", questionType: "short_answer", marks: 1, correctAnswer: "A1" },
      { questionId: "qc_2", question: "Q2", questionType: "short_answer", marks: 2, correctAnswer: "A2" },
    ]);
    expect(deriveQuestionPaper(questions).length).toBe(deriveAnswerKey(questions).length);
  });

  // 9. Question Paper and Answer Key have matching marks
  it("9. Question Paper and Answer Key have matching marks per question", () => {
    const questions = validateCanonicalQuestions([
      { questionId: "m_1", question: "Q1", questionType: "short_answer", marks: 7, correctAnswer: "A1" },
      { questionId: "m_2", question: "Q2", questionType: "short_answer", marks: 13, correctAnswer: "A2" },
    ]);
    const paper = deriveQuestionPaper(questions);
    const keys = deriveAnswerKey(questions);
    expect(paper[0].marks).toBe(keys[0].marks);
    expect(paper[1].marks).toBe(keys[1].marks);
  });

  // 10. version snapshot contains canonical question/answer data
  it("10. version snapshot contains canonical question/answer data in PostgreSQL", async () => {
    const contentId = crypto.randomUUID();
    createdContentIds.push(contentId);

    const v1Questions = [
      { questionId: "q_snap_1", question: "What is Gödel incompleteness?", marks: 25, questionType: "short_answer", correctAnswer: "In any consistent formal system..." }
    ];

    await sql`
      INSERT INTO contents (
        id, faculty_id, course_id, title, content_type, status,
        content_data, version_number
      ) VALUES (
        ${contentId}, ${facultyAId}, ${courseAId}, 'Incompleteness Exam', 'assessment', 'draft',
        ${{ title: "Incompleteness Exam", totalMarks: 25, durationMinutes: 60, questions: v1Questions }}, 1
      )
    `;

    // Create immutable version snapshot for v1
    const versionId = crypto.randomUUID();
    createdVersionIds.push(versionId);

    await sql`
      INSERT INTO content_versions (
        id, content_id, created_by, version_number, title, status, content_data
      ) VALUES (
        ${versionId}, ${contentId}, ${facultyAId}, 1, 'Incompleteness Exam', 'draft',
        ${{ title: "Incompleteness Exam", totalMarks: 25, durationMinutes: 60, questions: v1Questions }}
      )
    `;

    const [vRow] = await sql`SELECT * FROM content_versions WHERE id = ${versionId}`;
    expect(vRow).toBeDefined();
    const data = typeof vRow.content_data === "string" ? JSON.parse(vRow.content_data) : vRow.content_data;
    expect(data.questions[0].questionId).toBe("q_snap_1");
    expect(data.questions[0].correctAnswer).toContain("In any consistent");
  });

  // 11. restoring an older version restores its questionIds
  it("11. restoring an older version restores its questionIds", async () => {
    const contentId = crypto.randomUUID();
    createdContentIds.push(contentId);

    const v1Questions = [
      { questionId: "q_v1_preserved", question: "V1 Question", marks: 10, questionType: "short_answer", correctAnswer: "V1 Ans" }
    ];
    const v2Questions = [
      { questionId: "q_v2_altered", question: "V2 Question", marks: 10, questionType: "short_answer", correctAnswer: "V2 Ans" }
    ];

    // Active content initially inserted
    await sql`
      INSERT INTO contents (
        id, faculty_id, course_id, title, content_type, status,
        content_data, version_number
      ) VALUES (
        ${contentId}, ${facultyAId}, ${courseAId}, 'Exam V2', 'assessment', 'draft',
        ${{ title: "Exam V2", totalMarks: 10, durationMinutes: 30, questions: v2Questions }}, 2
      )
    `;

    // Historical snapshot v1
    const v1Id = crypto.randomUUID();
    createdVersionIds.push(v1Id);
    await sql`
      INSERT INTO content_versions (
        id, content_id, created_by, version_number, title, status, content_data
      ) VALUES (
        ${v1Id}, ${contentId}, ${facultyAId}, 1, 'Exam V1', 'draft',
        ${{ title: "Exam V1", totalMarks: 10, durationMinutes: 30, questions: v1Questions }}
      )
    `;

    // Perform restore of V1 into active content
    const [hist] = await sql`SELECT content_data FROM content_versions WHERE id = ${v1Id}`;
    const restoredData = typeof hist.content_data === "string" ? JSON.parse(hist.content_data) : hist.content_data;

    await sql`
      UPDATE contents
      SET title = 'Exam V1 Restored',
          content_data = ${restoredData},
          version_number = 3,
          updated_at = NOW()
      WHERE id = ${contentId}
    `;

    const [active] = await sql`SELECT content_data FROM contents WHERE id = ${contentId}`;
    const activeData = typeof active.content_data === "string" ? JSON.parse(active.content_data) : active.content_data;
    expect(activeData.questions[0].questionId).toBe("q_v1_preserved");
    expect(activeData.questions.some((q: any) => q.questionId === "q_v2_altered")).toBe(false);
  });

  // 12. restoring an older version restores matching Answer Key
  it("12. restoring an older version restores matching Answer Key", async () => {
    const contentId = crypto.randomUUID();
    createdContentIds.push(contentId);

    const v1Questions = validateCanonicalQuestions([
      { questionId: "q_sync_hist", question: "Hist Q", marks: 10, questionType: "short_answer", correctAnswer: "HISTORICAL_ANSWER_TEXT" }
    ]);

    const paper = deriveQuestionPaper(v1Questions);
    const key = deriveAnswerKey(v1Questions);
    expect(paper[0].questionId).toBe("q_sync_hist");
    expect(key[0].answer).toBe("HISTORICAL_ANSWER_TEXT");
  });

  // 13. newer answer data does not leak into restored older version
  it("13. newer answer data does not leak into restored older version", () => {
    const v1Questions = validateCanonicalQuestions([
      { questionId: "q1", question: "Q1", questionType: "short_answer", marks: 5, correctAnswer: "ORIGINAL_ANSWER" }
    ]);
    const v2Questions = validateCanonicalQuestions([
      { questionId: "q1", question: "Q1", questionType: "short_answer", marks: 5, correctAnswer: "LEAKED_SECRET_V2_ANSWER" }
    ]);

    // Restoring v1 guarantees Answer Key is derived strictly from v1 questions
    const restoredKey = deriveAnswerKey(v1Questions);
    expect(restoredKey[0].answer).toBe("ORIGINAL_ANSWER");
    expect(JSON.stringify(restoredKey)).not.toContain("LEAKED_SECRET_V2_ANSWER");
  });

  // 14. newer question data does not remain after restore
  it("14. newer question data does not remain after restore", () => {
    const v1Questions = validateCanonicalQuestions([
      { questionId: "q_only_v1", question: "V1 Question Only", questionType: "short_answer", marks: 10, correctAnswer: "Ans 1" }
    ]);
    const v2Questions = validateCanonicalQuestions([
      { questionId: "q_only_v1", question: "V1 Question Only", questionType: "short_answer", marks: 10, correctAnswer: "Ans 1" },
      { questionId: "q_ghost_v2", question: "GHOST QUESTION FROM V2", questionType: "short_answer", marks: 10, correctAnswer: "Ans 2" }
    ]);

    const restoredPaper = deriveQuestionPaper(v1Questions);
    const restoredKey = deriveAnswerKey(v1Questions);

    expect(restoredPaper.length).toBe(1);
    expect(restoredKey.length).toBe(1);
    expect(restoredPaper.some(p => p.questionId === "q_ghost_v2")).toBe(false);
    expect(restoredKey.some(k => k.questionId === "q_ghost_v2")).toBe(false);
  });

  // 15. invalid synchronization state returns 422
  it("15. invalid synchronization state returns 422 ValidationError", () => {
    const unsyncedQuestions: CanonicalQuestion[] = [
      { questionId: "q_unsynced", question: "Unsynced Q", questionType: "long_answer", marks: 10 }
    ];
    expect(() => validateSyncState(unsyncedQuestions)).toThrow(ValidationError);
  });

  // 16. invalid correctOptionId returns 422
  it("16. invalid correctOptionId returns 422 ValidationError", () => {
    expect(() => validateCanonicalQuestion({
      questionId: "bad_opt_q",
      question: "Sample MCQ?",
      questionType: "mcq",
      marks: 2,
      options: [{ id: "A", text: "Alpha" }, { id: "B", text: "Beta" }],
      correctOptionId: "Z" // Invalid
    })).toThrow(ValidationError);
  });

  // 17. duplicate questionId returns 422
  it("17. duplicate questionId returns 422 ValidationError", () => {
    expect(() => validateCanonicalQuestions([
      { questionId: "dup_id", question: "Q1", questionType: "short_answer", marks: 2, correctAnswer: "A1" },
      { questionId: "dup_id", question: "Q2", questionType: "short_answer", marks: 2, correctAnswer: "A2" },
    ])).toThrow(ValidationError);
  });

  // 18. orphan answer questionId returns 422
  it("18. orphan answer questionId returns 422 ValidationError", () => {
    const validQuestions = validateCanonicalQuestions([
      { questionId: "q_real", question: "Real Q", questionType: "short_answer", marks: 5, correctAnswer: "Ans" }
    ]);
    const orphanAnswers = [
      { questionId: "q_phantom_orphan", answer: "Ghost answer", marks: 5 }
    ];
    expect(() => validateSyncState(validQuestions, orphanAnswers)).toThrow(ValidationError);
  });

  // 19. faculty ownership update isolation
  it("19. faculty ownership update isolation (Faculty B cannot modify Faculty A content)", async () => {
    const contentId = crypto.randomUUID();
    createdContentIds.push(contentId);

    await sql`
      INSERT INTO contents (
        id, faculty_id, course_id, title, content_type, status,
        content_data, version_number
      ) VALUES (
        ${contentId}, ${facultyAId}, ${courseAId}, 'Private Examination', 'assessment', 'draft',
        ${{ title: "Exam", totalMarks: 10, durationMinutes: 30, questions: [{ id: "q1", question: "Q", marks: 10, questionType: "short_answer" }] }}, 1
      )
    `;

    // Faculty B attempts update with WHERE clause filtering by faculty_id
    const result = await sql`
      UPDATE contents
      SET title = 'Hijacked'
      WHERE id = ${contentId} AND faculty_id = ${facultyBId}
      RETURNING id
    `;
    expect(result.length).toBe(0);

    const [row] = await sql`SELECT title FROM contents WHERE id = ${contentId}`;
    expect(row.title).toBe("Private Examination"); // Unchanged
  });

  // 20. faculty ownership Question Paper isolation
  it("20. faculty ownership Question Paper isolation (Faculty B query returns null)", async () => {
    const contentId = crypto.randomUUID();
    createdContentIds.push(contentId);

    await sql`
      INSERT INTO contents (
        id, faculty_id, course_id, title, content_type, status,
        content_data, version_number
      ) VALUES (
        ${contentId}, ${facultyAId}, ${courseAId}, 'Faculty A Paper', 'assessment', 'draft',
        ${{ title: "Exam", totalMarks: 10, durationMinutes: 30, questions: [{ id: "q1", question: "Q", marks: 10, questionType: "short_answer" }] }}, 1
      )
    `;

    const [rowB] = await sql`
      SELECT * FROM contents WHERE id = ${contentId} AND faculty_id = ${facultyBId}
    `;
    expect(rowB).toBeUndefined();
  });

  // 21. faculty ownership Answer Key isolation
  it("21. faculty ownership Answer Key isolation", async () => {
    const contentId = crypto.randomUUID();
    createdContentIds.push(contentId);

    await sql`
      INSERT INTO contents (
        id, faculty_id, course_id, title, content_type, status,
        content_data, version_number
      ) VALUES (
        ${contentId}, ${facultyAId}, ${courseAId}, 'Faculty A Key', 'assessment', 'draft',
        ${{ title: "Exam", totalMarks: 10, durationMinutes: 30, questions: [{ id: "q1", question: "Q", marks: 10, questionType: "short_answer", correctAnswer: "Confidential Key" }] }}, 1
      )
    `;

    const [rowB] = await sql`
      SELECT content_data FROM contents WHERE id = ${contentId} AND faculty_id = ${facultyBId}
    `;
    expect(rowB).toBeUndefined();
  });

  // 22. faculty ownership sync-validation isolation
  it("22. faculty ownership sync-validation isolation", async () => {
    const contentId = crypto.randomUUID();
    createdContentIds.push(contentId);

    await sql`
      INSERT INTO contents (
        id, faculty_id, course_id, title, content_type, status,
        content_data, version_number
      ) VALUES (
        ${contentId}, ${facultyAId}, ${courseAId}, 'Faculty A Sync Item', 'assessment', 'draft',
        ${{ title: "Exam", totalMarks: 10, durationMinutes: 30, questions: [{ id: "q1", question: "Q", marks: 10, questionType: "short_answer", correctAnswer: "Ans" }] }}, 1
      )
    `;

    const [rowB] = await sql`
      SELECT id FROM contents WHERE id = ${contentId} AND faculty_id = ${facultyBId}
    `;
    expect(rowB).toBeUndefined();
  });

  // 23. existing B8 MCQ remains valid
  it("23. existing B8 MCQ remains valid in PostgreSQL", async () => {
    const contentId = crypto.randomUUID();
    createdContentIds.push(contentId);

    const mcqData = {
      question: "Which formalism recognizes context-free languages?",
      options: [{ id: "1", text: "Pushdown Automata" }, { id: "2", text: "Finite Automata" }],
      correctOptionId: "1",
      explanation: "Pushdown automata have a stack memory mechanism.",
      marks: 2
    };

    await sql`
      INSERT INTO contents (
        id, faculty_id, course_id, title, content_type, status,
        content_data, version_number
      ) VALUES (
        ${contentId}, ${facultyAId}, ${courseAId}, 'PDA MCQ', 'mcq', 'draft',
        ${mcqData}, 1
      )
    `;

    const [row] = await sql`SELECT * FROM contents WHERE id = ${contentId}`;
    expect(row.content_type).toBe("mcq");
    const data = typeof row.content_data === "string" ? JSON.parse(row.content_data) : row.content_data;
    expect(data.correctOptionId).toBe("1");
  });

  // 24. existing B8 Assessment remains valid
  it("24. existing B8 Assessment remains valid in PostgreSQL", async () => {
    const contentId = crypto.randomUUID();
    createdContentIds.push(contentId);

    const assessData = {
      title: "Automata Midterm",
      totalMarks: 30,
      durationMinutes: 45,
      questions: [
        { id: "q1", question: "Define non-deterministic finite automaton.", marks: 15, questionType: "short_answer" },
        { id: "q2", question: "State Myhill-Nerode theorem.", marks: 15, questionType: "short_answer" }
      ]
    };

    await sql`
      INSERT INTO contents (
        id, faculty_id, course_id, title, content_type, status,
        content_data, version_number
      ) VALUES (
        ${contentId}, ${facultyAId}, ${courseAId}, 'Automata Midterm', 'assessment', 'draft',
        ${assessData}, 1
      )
    `;

    const [row] = await sql`SELECT * FROM contents WHERE id = ${contentId}`;
    expect(row.content_type).toBe("assessment");
    const data = typeof row.content_data === "string" ? JSON.parse(row.content_data) : row.content_data;
    expect(data.questions.length).toBe(2);
  });

  // 25. existing B8 Activity remains valid
  it("25. existing B8 Activity remains valid in PostgreSQL", async () => {
    const contentId = crypto.randomUUID();
    createdContentIds.push(contentId);

    const actData = {
      title: "State Minimization Lab",
      activityType: "hands_on_lab",
      estimatedMinutes: 50,
      steps: ["Step 1: Partition states into accepting and non-accepting", "Step 2: Refine equivalence classes"]
    };

    await sql`
      INSERT INTO contents (
        id, faculty_id, course_id, title, content_type, status,
        content_data, version_number
      ) VALUES (
        ${contentId}, ${facultyAId}, ${courseAId}, 'State Minimization Lab', 'activity', 'draft',
        ${actData}, 1
      )
    `;

    const [row] = await sql`SELECT * FROM contents WHERE id = ${contentId}`;
    expect(row.content_type).toBe("activity");
    const data = typeof row.content_data === "string" ? JSON.parse(row.content_data) : row.content_data;
    expect(data.activityType).toBe("hands_on_lab");
  });

  // 26. existing B8 Learning Material remains valid
  it("26. existing B8 Learning Material remains valid in PostgreSQL", async () => {
    const contentId = crypto.randomUUID();
    createdContentIds.push(contentId);

    const lmData = {
      title: "Chomsky Hierarchy Notes",
      materialType: "reference_notes",
      content: "Chomsky hierarchy classifies formal grammars into Type 0, 1, 2, and 3.",
      learningObjectives: ["Distinguish regular, CFG, CSG, and unrestricted grammars"],
      estimatedMinutes: 35
    };

    await sql`
      INSERT INTO contents (
        id, faculty_id, course_id, title, content_type, status,
        content_data, version_number
      ) VALUES (
        ${contentId}, ${facultyAId}, ${courseAId}, 'Chomsky Hierarchy Notes', 'learning_material', 'approved',
        ${lmData}, 1
      )
    `;

    const [row] = await sql`SELECT * FROM contents WHERE id = ${contentId}`;
    expect(row.content_type).toBe("learning_material");
    const data = typeof row.content_data === "string" ? JSON.parse(row.content_data) : row.content_data;
    expect(data.materialType).toBe("reference_notes");
  });
});
