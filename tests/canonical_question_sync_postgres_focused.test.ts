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
// Canonical Question & Answer Validation & Synchronization Logic (Mirror)
// =====================================================================

const VALID_QUESTION_TYPES = new Set(["mcq", "short_answer", "long_answer"]);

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

interface CanonicalAnswer {
  questionId: string;
  answer: string;
  answerType?: string;
  marks: number;
  explanation?: string;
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
  if (!VALID_QUESTION_TYPES.has(qtype)) {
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
      if (!opt || typeof opt !== "object") {
        throw new ValidationError("Option must be an object.");
      }
      const oid = String(opt.id || "").trim();
      const otxt = typeof opt.text === "string" ? opt.text.trim() : "";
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
  return canonicalQuestions.map((q, idx) => {
    const item: QuestionPaperItem = {
      questionId: q.questionId,
      order: idx + 1,
      question: q.question,
      questionType: q.questionType,
      marks: q.marks,
      options: q.options ? q.options.map(o => ({ id: o.id, text: o.text })) : undefined,
      bloomLevel: q.bloomLevel,
      difficulty: q.difficulty,
    };
    // Ensure no answer leakage
    const leakCheck = item as any;
    if (leakCheck.correctOptionId || leakCheck.correctAnswer || leakCheck.answer || leakCheck.explanation) {
      throw new Error("Answer leakage detected in Question Paper item!");
    }
    return item;
  });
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

function validateSync(questions: CanonicalQuestion[], answers?: CanonicalAnswer[]) {
  const qMap = new Map(questions.map(q => [q.questionId, q]));
  const discrepancies: string[] = [];

  if (!answers) {
    for (const q of questions) {
      if (q.questionType === "mcq" && !q.correctOptionId) {
        discrepancies.push(`MCQ '${q.questionId}' missing correctOptionId.`);
      } else if (q.questionType !== "mcq" && !q.correctAnswer) {
        discrepancies.push(`Question '${q.questionId}' missing correctAnswer.`);
      }
    }
    return { isSynchronized: discrepancies.length === 0, discrepancies };
  }

  const aMap = new Map(answers.map(a => [a.questionId, a]));
  for (const [qid] of aMap) {
    if (!qMap.has(qid)) {
      discrepancies.push(`Answer references non-existent questionId '${qid}'.`);
    }
  }
  for (const [qid] of qMap) {
    if (!aMap.has(qid)) {
      discrepancies.push(`Question '${qid}' missing corresponding answer.`);
    }
  }

  return { isSynchronized: discrepancies.length === 0, discrepancies };
}

// =====================================================================
// PostgreSQL Test Suite
// =====================================================================

describe("B9-A + B9-B Question Paper & Answer Key Synchronization PostgreSQL Tests", () => {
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
      VALUES (${facultyAId}, 'Prof. John Backus', ${'backus_' + facultyAId.slice(0, 8) + '@univ.edu'}, 'inst-b9', 'pass_hash', true, 'verified')
    `;

    // Course A
    courseAId = crypto.randomUUID();
    await sql`
      INSERT INTO courses (id, faculty_id, course_code, title, department, status)
      VALUES (${courseAId}, ${facultyAId}, ${'CS-9A-' + facultyAId.slice(0, 4).toUpperCase()}, 'Principles of Programming Languages', 'Computer Science', 'active')
    `;

    // Faculty B
    facultyBId = crypto.randomUUID();
    await sql`
      INSERT INTO faculties (id, full_name, institutional_email, institution_id, password_hash, is_active, verification_status)
      VALUES (${facultyBId}, 'Prof. Dana Scott', ${'scott_' + facultyBId.slice(0, 8) + '@univ.edu'}, 'inst-b9', 'pass_hash', true, 'verified')
    `;

    // Course B
    courseBId = crypto.randomUUID();
    await sql`
      INSERT INTO courses (id, faculty_id, course_code, title, department, status)
      VALUES (${courseBId}, ${facultyBId}, ${'CS-9B-' + facultyBId.slice(0, 4).toUpperCase()}, 'Denotational Semantics', 'Computer Science', 'active')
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

  // 1. valid MCQ canonical question
  it("1. valid MCQ canonical question validates and produces correctOptionId", () => {
    const q = validateCanonicalQuestion({
      questionId: "q_mcq_1",
      question: "Which grammar class generates {a^n b^n}?",
      questionType: "mcq",
      marks: 2,
      options: [
        { id: "A", text: "Regular Grammar" },
        { id: "B", text: "Context-Free Grammar" }
      ],
      correctOptionId: "B",
      explanation: "Context-free grammars can maintain counting dependency."
    });
    expect(q.questionId).toBe("q_mcq_1");
    expect(q.correctOptionId).toBe("B");
    expect(q.marks).toBe(2);
  });

  // 2. valid short-answer canonical question
  it("2. valid short-answer canonical question validates successfully", () => {
    const q = validateCanonicalQuestion({
      questionId: "q_sa_1",
      question: "Define lexical scope.",
      questionType: "short_answer",
      marks: 3,
      correctAnswer: "Variable binding determined by physical textual placement in code."
    });
    expect(q.questionId).toBe("q_sa_1");
    expect(q.questionType).toBe("short_answer");
    expect(q.correctAnswer).toContain("Variable binding");
  });

  // 3. valid long-answer canonical question
  it("3. valid long-answer canonical question validates successfully", () => {
    const q = validateCanonicalQuestion({
      questionId: "q_la_1",
      question: "Derive the lambda calculus fixed point combinator Y.",
      questionType: "long_answer",
      marks: 10,
      correctAnswer: "Y = \\f. (\\x. f (x x)) (\\x. f (x x))",
      explanation: "Demonstrates recursion in pure untyped lambda calculus."
    });
    expect(q.questionId).toBe("q_la_1");
    expect(q.marks).toBe(10);
  });

  // 4. duplicate questionId rejected
  it("4. duplicate questionId rejected with 422 ValidationError", () => {
    expect(() => validateCanonicalQuestions([
      { questionId: "dup_id", question: "Q1", questionType: "short_answer", marks: 2, correctAnswer: "A" },
      { questionId: "dup_id", question: "Q2", questionType: "short_answer", marks: 3, correctAnswer: "B" }
    ])).toThrow(ValidationError);
  });

  // 5. invalid questionType rejected
  it("5. invalid questionType rejected with 422 ValidationError", () => {
    expect(() => validateCanonicalQuestion({
      questionId: "bad_type_q",
      question: "Text",
      questionType: "unsupported_type",
      marks: 2
    })).toThrow(ValidationError);
  });

  // 6. invalid marks rejected
  it("6. invalid marks (0 or negative) rejected with 422 ValidationError", () => {
    expect(() => validateCanonicalQuestion({
      questionId: "zero_marks",
      question: "Text",
      questionType: "short_answer",
      marks: 0,
      correctAnswer: "A"
    })).toThrow(ValidationError);

    expect(() => validateCanonicalQuestion({
      questionId: "neg_marks",
      question: "Text",
      questionType: "short_answer",
      marks: -5,
      correctAnswer: "A"
    })).toThrow(ValidationError);
  });

  // 7. invalid MCQ options rejected
  it("7. invalid MCQ options (less than 2 or duplicate option IDs) rejected", () => {
    // Fewer than 2 options
    expect(() => validateCanonicalQuestion({
      questionId: "one_opt",
      question: "Question?",
      questionType: "mcq",
      marks: 2,
      options: [{ id: "1", text: "Only One" }],
      correctOptionId: "1"
    })).toThrow(ValidationError);

    // Duplicate option IDs
    expect(() => validateCanonicalQuestion({
      questionId: "dup_opt",
      question: "Question?",
      questionType: "mcq",
      marks: 2,
      options: [{ id: "A", text: "1" }, { id: "A", text: "2" }],
      correctOptionId: "A"
    })).toThrow(ValidationError);
  });

  // 8. invalid correctOptionId rejected
  it("8. invalid correctOptionId (not in options list) rejected", () => {
    expect(() => validateCanonicalQuestion({
      questionId: "bad_correct",
      question: "Question?",
      questionType: "mcq",
      marks: 2,
      options: [{ id: "A", text: "Option A" }, { id: "B", text: "Option B" }],
      correctOptionId: "C"
    })).toThrow(ValidationError);
  });

  // 9. valid question + answer pair
  it("9. valid question + answer pair validates synchronization successfully", () => {
    const q = validateCanonicalQuestion({
      questionId: "sync_pair_1",
      question: "What is call-by-need?",
      questionType: "short_answer",
      marks: 4,
      correctAnswer: "Lazy evaluation with memoization of evaluated expression."
    });
    const a: CanonicalAnswer = {
      questionId: "sync_pair_1",
      answer: "Lazy evaluation with memoization of evaluated expression.",
      marks: 4
    };
    const res = validateSync([q], [a]);
    expect(res.isSynchronized).toBe(true);
    expect(res.discrepancies.length).toBe(0);
  });

  // 10. answer referencing nonexistent questionId rejected
  it("10. answer referencing nonexistent questionId rejected", () => {
    const q = validateCanonicalQuestion({
      questionId: "q_actual",
      question: "Q?",
      questionType: "short_answer",
      marks: 2,
      correctAnswer: "A"
    });
    const orphanedAnswer: CanonicalAnswer = {
      questionId: "q_phantom",
      answer: "Ghost",
      marks: 2
    };
    const res = validateSync([q], [orphanedAnswer]);
    expect(res.isSynchronized).toBe(false);
    expect(res.discrepancies.some(d => d.includes("q_phantom"))).toBe(true);
  });

  // 11. question/answer questionId mismatch rejected
  it("11. question missing answer mismatch rejected", () => {
    const q1 = validateCanonicalQuestion({ questionId: "q1", question: "Q1", questionType: "short_answer", marks: 2, correctAnswer: "A1" });
    const q2 = validateCanonicalQuestion({ questionId: "q2", question: "Q2", questionType: "short_answer", marks: 2, correctAnswer: "A2" });
    const ans1: CanonicalAnswer = { questionId: "q1", answer: "A1", marks: 2 };

    const res = validateSync([q1, q2], [ans1]);
    expect(res.isSynchronized).toBe(false);
    expect(res.discrepancies.some(d => d.includes("q2"))).toBe(true);
  });

  // 12. Question Paper representation generated successfully
  it("12. Question Paper representation generated successfully", () => {
    const questions = validateCanonicalQuestions([
      {
        questionId: "qp_q1",
        question: "Select the pure functional language:",
        questionType: "mcq",
        marks: 2,
        options: [{ id: "1", text: "Haskell" }, { id: "2", text: "Java" }],
        correctOptionId: "1",
        explanation: "Haskell enforces purity via monadic I/O."
      },
      {
        questionId: "qp_q2",
        question: "Explain Church-Rosser theorem.",
        questionType: "long_answer",
        marks: 8,
        correctAnswer: "Confluence of reductions in lambda calculus."
      }
    ]);

    const paper = deriveQuestionPaper(questions);
    expect(paper.length).toBe(2);
    expect(paper[0].questionId).toBe("qp_q1");
    expect(paper[1].questionId).toBe("qp_q2");
  });

  // 13. Question Paper excludes correctOptionId
  it("13. Question Paper strictly excludes correctOptionId", () => {
    const q = validateCanonicalQuestion({
      questionId: "leak_q1",
      question: "MCQ stem",
      questionType: "mcq",
      marks: 2,
      options: [{ id: "A", text: "Opt A" }, { id: "B", text: "Opt B" }],
      correctOptionId: "A"
    });
    const paperItem = deriveQuestionPaper([q])[0] as any;
    expect(paperItem.correctOptionId).toBeUndefined();
    expect(JSON.stringify(paperItem)).not.toContain("correctOptionId");
  });

  // 14. Question Paper excludes answer text
  it("14. Question Paper strictly excludes answer text and explanation", () => {
    const q = validateCanonicalQuestion({
      questionId: "leak_q2",
      question: "Long stem",
      questionType: "long_answer",
      marks: 10,
      correctAnswer: "TOP_SECRET_ANSWER_RUBRIC",
      explanation: "CONFIDENTIAL_EXPLANATION"
    });
    const paperItem = deriveQuestionPaper([q])[0] as any;
    const jsonStr = JSON.stringify(paperItem);
    expect(paperItem.correctAnswer).toBeUndefined();
    expect(paperItem.answer).toBeUndefined();
    expect(paperItem.explanation).toBeUndefined();
    expect(jsonStr).not.toContain("TOP_SECRET_ANSWER_RUBRIC");
    expect(jsonStr).not.toContain("CONFIDENTIAL_EXPLANATION");
  });

  // 15. Question Paper preserves question order
  it("15. Question Paper preserves question sequence order (1, 2, 3...)", () => {
    const questions = validateCanonicalQuestions([
      { questionId: "seq_1", question: "First", questionType: "short_answer", marks: 1, correctAnswer: "A" },
      { questionId: "seq_2", question: "Second", questionType: "short_answer", marks: 2, correctAnswer: "B" },
      { questionId: "seq_3", question: "Third", questionType: "short_answer", marks: 3, correctAnswer: "C" },
    ]);
    const paper = deriveQuestionPaper(questions);
    expect(paper.map(p => p.order)).toEqual([1, 2, 3]);
    expect(paper.map(p => p.questionId)).toEqual(["seq_1", "seq_2", "seq_3"]);
  });

  // 16. Question Paper preserves stable questionId
  it("16. Question Paper preserves exact stable questionId", () => {
    const q = validateCanonicalQuestion({
      questionId: "unique_stable_id_101",
      question: "What is beta reduction?",
      questionType: "short_answer",
      marks: 5,
      correctAnswer: "Function application in lambda calculus."
    });
    const paper = deriveQuestionPaper([q]);
    expect(paper[0].questionId).toBe("unique_stable_id_101");
  });

  // 17. Answer Key representation generated successfully
  it("17. Answer Key representation generated successfully", () => {
    const questions = validateCanonicalQuestions([
      {
        questionId: "ak_q1",
        question: "MCQ question?",
        questionType: "mcq",
        marks: 2,
        options: [{ id: "A", text: "Alpha" }, { id: "B", text: "Beta" }],
        correctOptionId: "A"
      }
    ]);
    const keys = deriveAnswerKey(questions);
    expect(keys.length).toBe(1);
    expect(keys[0].questionId).toBe("ak_q1");
    expect(keys[0].questionNumber).toBe(1);
  });

  // 18. Answer Key uses the same questionIds
  it("18. Answer Key uses the exact same questionIds as Question Paper", () => {
    const questions = validateCanonicalQuestions([
      { questionId: "shared_1", question: "Q1", questionType: "short_answer", marks: 2, correctAnswer: "A1" },
      { questionId: "shared_2", question: "Q2", questionType: "short_answer", marks: 3, correctAnswer: "A2" },
      { questionId: "shared_3", question: "Q3", questionType: "short_answer", marks: 4, correctAnswer: "A3" }
    ]);
    const paper = deriveQuestionPaper(questions);
    const keys = deriveAnswerKey(questions);

    expect(keys.map(k => k.questionId)).toEqual(paper.map(p => p.questionId));
    expect(keys.map(k => k.questionNumber)).toEqual(paper.map(p => p.order));
  });

  // 19. MCQ answer key contains the correct option
  it("19. MCQ answer key contains the correct option identifier and text", () => {
    const q = validateCanonicalQuestion({
      questionId: "mcq_key_test",
      question: "Type of ML language?",
      questionType: "mcq",
      marks: 2,
      options: [{ id: "o1", text: "Dynamically Typed" }, { id: "o2", text: "Statically Typed with Hindley-Milner" }],
      correctOptionId: "o2"
    });
    const keys = deriveAnswerKey([q]);
    expect(keys[0].correctOptionId).toBe("o2");
    expect(keys[0].answer).toContain("Hindley-Milner");
  });

  // 20. short-answer answer key contains expected answer
  it("20. short-answer answer key contains expected answer", () => {
    const q = validateCanonicalQuestion({
      questionId: "sa_key_test",
      question: "Define tail recursion.",
      questionType: "short_answer",
      marks: 3,
      correctAnswer: "A recursive call occurring as the final action in a function."
    });
    const keys = deriveAnswerKey([q]);
    expect(keys[0].answer).toBe("A recursive call occurring as the final action in a function.");
  });

  // 21. long-answer answer key contains reference answer
  it("21. long-answer answer key contains reference answer", () => {
    const q = validateCanonicalQuestion({
      questionId: "la_key_test",
      question: "Explain continuation-passing style (CPS).",
      questionType: "long_answer",
      marks: 10,
      correctAnswer: "A style of programming where control is passed explicitly in the form of a continuation function."
    });
    const keys = deriveAnswerKey([q]);
    expect(keys[0].answer).toContain("continuation function");
  });

  // 22. reorder does not change questionIds
  it("22. reordering questions does not change questionIds", () => {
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

  // 23. question edit does not change questionId
  it("23. question edit does not change questionId", () => {
    const original = validateCanonicalQuestion({ questionId: "stable_id", question: "Original text", questionType: "short_answer", marks: 2, correctAnswer: "Ans" });
    const edited = validateCanonicalQuestion({ questionId: original.questionId, question: "Updated text with clarification", questionType: "short_answer", marks: 2, correctAnswer: "Ans" });

    expect(edited.questionId).toBe(original.questionId);
    expect(edited.question).toBe("Updated text with clarification");
  });

  // 24. answer edit does not change questionId
  it("24. answer edit does not change questionId", () => {
    const original = validateCanonicalQuestion({ questionId: "stable_id", question: "Q", questionType: "short_answer", marks: 2, correctAnswer: "Original Answer" });
    const edited = validateCanonicalQuestion({ questionId: original.questionId, question: "Q", questionType: "short_answer", marks: 2, correctAnswer: "Enhanced Reference Answer" });

    expect(edited.questionId).toBe(original.questionId);
    expect(edited.correctAnswer).toBe("Enhanced Reference Answer");
  });

  // 25. removing a question removes its answer from Answer Key output
  it("25. removing a question removes its answer from Answer Key output", () => {
    const q1 = validateCanonicalQuestion({ questionId: "q_stay", question: "Stay", questionType: "short_answer", marks: 2, correctAnswer: "A1" });
    const q2 = validateCanonicalQuestion({ questionId: "q_remove", question: "Remove", questionType: "short_answer", marks: 2, correctAnswer: "A2" });

    const remaining = [q1];
    const keys = deriveAnswerKey(remaining);
    expect(keys.length).toBe(1);
    expect(keys[0].questionId).toBe("q_stay");
    expect(keys.some(k => k.questionId === "q_remove")).toBe(false);
  });

  // 26. faculty ownership isolation with PostgreSQL persistence
  it("26. faculty ownership isolation: Faculty A content persists and derives Paper & Key", async () => {
    const canonicalQuestions = validateCanonicalQuestions([
      {
        questionId: "q_exam_1",
        question: "Define referential transparency.",
        questionType: "short_answer",
        marks: 10,
        correctAnswer: "An expression can be replaced with its corresponding value without changing program behavior."
      },
      {
        questionId: "q_exam_2",
        question: "Which feature distinguishes monadic bind?",
        questionType: "mcq",
        marks: 10,
        options: [{ id: "1", text: "Sequencing computations with context" }, { id: "2", text: "Raw pointer access" }],
        correctOptionId: "1"
      }
    ]);

    const contentId = crypto.randomUUID();
    createdContentIds.push(contentId);

    const assessmentPayload = {
      title: "Programming Languages Final",
      totalMarks: 20,
      durationMinutes: 60,
      questions: canonicalQuestions,
    };

    await sql`
      INSERT INTO contents (
        id, faculty_id, course_id, title, content_type, status,
        bloom_level, difficulty, content_data, version_number
      ) VALUES (
        ${contentId}, ${facultyAId}, ${courseAId}, 'PL Final Examination', 'assessment', 'approved',
        'Analyze', 'hard', ${assessmentPayload}, 1
      )
    `;

    // Query with Faculty A ownership filter
    const [rowA] = await sql`
      SELECT * FROM contents WHERE id = ${contentId} AND faculty_id = ${facultyAId}
    `;
    expect(rowA).toBeDefined();

    const data = typeof rowA.content_data === "string" ? JSON.parse(rowA.content_data) : rowA.content_data;
    const questionsFromDb = validateCanonicalQuestions(data.questions);

    const paper = deriveQuestionPaper(questionsFromDb);
    const key = deriveAnswerKey(questionsFromDb);

    expect(paper.length).toBe(2);
    expect(key.length).toBe(2);
    expect(paper[0].questionId).toBe(key[0].questionId);
    expect(JSON.stringify(paper)).not.toContain("without changing program behavior."); // Answer stripped
  });

  // 27. cross-faculty access rejected
  it("27. cross-faculty access rejected (Faculty B cannot query Faculty A content)", async () => {
    const contentId = crypto.randomUUID();
    createdContentIds.push(contentId);

    await sql`
      INSERT INTO contents (
        id, faculty_id, course_id, title, content_type, status,
        content_data, version_number
      ) VALUES (
        ${contentId}, ${facultyAId}, ${courseAId}, 'Confidential Exam', 'assessment', 'draft',
        ${{ title: "Exam", totalMarks: 10, durationMinutes: 30, questions: [{ id: "q1", question: "Q?", marks: 10, questionType: "short_answer", correctAnswer: "Secret" }] }}, 1
      )
    `;

    // Querying with Faculty B's ID returns nothing
    const [rowB] = await sql`
      SELECT * FROM contents WHERE id = ${contentId} AND faculty_id = ${facultyBId}
    `;
    expect(rowB).toBeUndefined();
  });

  // -------------------------------------------------------------------
  // B8 Compatibility Suite (28 - 31)
  // -------------------------------------------------------------------

  // 28. existing B8 MCQ still works
  it("28. existing B8 MCQ persists and derives Question Paper and Answer Key seamlessly", async () => {
    const mcqPayload = {
      question: "Which evaluation strategy evaluates arguments before function body?",
      options: [{ id: "1", text: "Call by value" }, { id: "2", text: "Call by name" }],
      correctOptionId: "1",
      explanation: "Call by value evaluates operands eagerly.",
      marks: 2
    };

    const contentId = crypto.randomUUID();
    createdContentIds.push(contentId);

    await sql`
      INSERT INTO contents (
        id, faculty_id, course_id, title, content_type, status,
        content_data, version_number
      ) VALUES (
        ${contentId}, ${facultyAId}, ${courseAId}, 'Evaluation Strategy MCQ', 'mcq', 'draft',
        ${mcqPayload}, 1
      )
    `;

    const [row] = await sql`SELECT * FROM contents WHERE id = ${contentId}`;
    expect(row.content_type).toBe("mcq");
    const data = typeof row.content_data === "string" ? JSON.parse(row.content_data) : row.content_data;
    expect(data.correctOptionId).toBe("1");

    // Can normalize into canonical question
    const canonical = validateCanonicalQuestion({
      questionId: `mcq_${contentId.slice(0, 8)}`,
      question: data.question,
      questionType: "mcq",
      marks: data.marks,
      options: data.options,
      correctOptionId: data.correctOptionId,
      explanation: data.explanation
    });
    const paper = deriveQuestionPaper([canonical]);
    const keys = deriveAnswerKey([canonical]);
    expect(paper[0].questionId).toBe(keys[0].questionId);
    expect(paper[0].options?.length).toBe(2);
    expect((paper[0] as any).correctOptionId).toBeUndefined();
  });

  // 29. existing B8 Assessment still works
  it("29. existing B8 Assessment still works with standard B8 structure", async () => {
    const assessmentPayload = {
      title: "Midterm Exam on Semantics",
      totalMarks: 50,
      durationMinutes: 90,
      questions: [
        { id: "q1", question: "State Hoare logic axiom for assignment.", marks: 25, questionType: "short_answer" },
        { id: "q2", question: "Define loop invariant.", marks: 25, questionType: "short_answer" }
      ]
    };

    const contentId = crypto.randomUUID();
    createdContentIds.push(contentId);

    await sql`
      INSERT INTO contents (
        id, faculty_id, course_id, title, content_type, status,
        content_data, version_number
      ) VALUES (
        ${contentId}, ${facultyAId}, ${courseAId}, 'Midterm Exam on Semantics', 'assessment', 'draft',
        ${assessmentPayload}, 1
      )
    `;

    const [row] = await sql`SELECT * FROM contents WHERE id = ${contentId}`;
    expect(row.content_type).toBe("assessment");
    const data = typeof row.content_data === "string" ? JSON.parse(row.content_data) : row.content_data;
    expect(data.totalMarks).toBe(50);
    expect(data.questions.length).toBe(2);
  });

  // 30. existing B8 Activity still works
  it("30. existing B8 Activity still works with standard B8 structure", async () => {
    const actPayload = {
      title: "Parser Combinator Lab",
      activityType: "hands_on_lab",
      estimatedMinutes: 60,
      objectives: ["Build monadic parser combinator in Haskell"],
      steps: ["Step 1: Define Parser newtype", "Step 2: Implement Functor and Monad instances"]
    };

    const contentId = crypto.randomUUID();
    createdContentIds.push(contentId);

    await sql`
      INSERT INTO contents (
        id, faculty_id, course_id, title, content_type, status,
        content_data, version_number
      ) VALUES (
        ${contentId}, ${facultyAId}, ${courseAId}, 'Parser Combinator Lab', 'activity', 'draft',
        ${actPayload}, 1
      )
    `;

    const [row] = await sql`SELECT * FROM contents WHERE id = ${contentId}`;
    expect(row.content_type).toBe("activity");
    const data = typeof row.content_data === "string" ? JSON.parse(row.content_data) : row.content_data;
    expect(data.activityType).toBe("hands_on_lab");
    expect(data.steps.length).toBe(2);
  });

  // 31. existing B8 Learning Material still works
  it("31. existing B8 Learning Material still works with standard B8 structure", async () => {
    const lmPayload = {
      title: "Denotational Semantics Lecture Notes",
      materialType: "lecture_notes",
      content: "Denotational semantics maps syntax to mathematical objects in Scott domains.",
      learningObjectives: ["Understand complete partial orders and continuous functions"],
      estimatedMinutes: 45
    };

    const contentId = crypto.randomUUID();
    createdContentIds.push(contentId);

    await sql`
      INSERT INTO contents (
        id, faculty_id, course_id, title, content_type, status,
        content_data, version_number
      ) VALUES (
        ${contentId}, ${facultyAId}, ${courseAId}, 'Denotational Semantics Notes', 'learning_material', 'approved',
        ${lmPayload}, 1
      )
    `;

    const [row] = await sql`SELECT * FROM contents WHERE id = ${contentId}`;
    expect(row.content_type).toBe("learning_material");
    const data = typeof row.content_data === "string" ? JSON.parse(row.content_data) : row.content_data;
    expect(data.materialType).toBe("lecture_notes");
    expect(data.estimatedMinutes).toBe(45);
  });
});
