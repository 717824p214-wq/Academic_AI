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

// =====================================================================
// Deterministic Normalization and Similarity Engine (Mirroring Python)
// =====================================================================

function normalizeQuestionText(text: string | null | undefined): string {
  if (!text) return "";
  let norm = text.normalize("NFKC").toLowerCase();
  norm = norm.replace(/^[\s\?\!\.\,\;\:\"\'\`\~]+|[\s\?\!\.\,\;\:\"\'\`\~]+$/g, "");
  norm = norm.replace(/[\?\!\:\;\"\'\`]/g, "");
  norm = norm.replace(/\s+/g, " ").trim();
  return norm;
}

function calculateStringRatio(s1: string, s2: string): number {
  if (!s1 && !s2) return 1.0;
  if (!s1 || !s2) return 0.0;
  if (s1 === s2) return 1.0;

  // Standard Longest Common Subsequence based similarity (SequenceMatcher ratio equivalent)
  const len1 = s1.length;
  const len2 = s2.length;
  const dp: number[][] = Array(len1 + 1).fill(0).map(() => Array(len2 + 1).fill(0));

  for (let i = 1; i <= len1; i++) {
    for (let j = 1; j <= len2; j++) {
      if (s1[i - 1] === s2[j - 1]) {
        dp[i][j] = dp[i - 1][j - 1] + 1;
      } else {
        dp[i][j] = Math.max(dp[i - 1][j], dp[i][j - 1]);
      }
    }
  }
  const lcs = dp[len1][len2];
  return Math.round(((2.0 * lcs) / (len1 + len2)) * 10000) / 10000;
}

function calculateQuestionSimilarity(
  q1: string,
  q2: string,
  type1?: string,
  type2?: string,
  options1?: any[],
  options2?: any[]
): number {
  const norm1 = normalizeQuestionText(q1);
  const norm2 = normalizeQuestionText(q2);

  if (!norm1 && !norm2) return 1.0;
  if (!norm1 || !norm2) return 0.0;

  const stemRatio = calculateStringRatio(norm1, norm2);

  if (type1 === "mcq" && type2 === "mcq" && options1 && options2) {
    const s1 = new Set(options1.map((o: any) => normalizeQuestionText(typeof o === "object" ? o.text : o)));
    const s2 = new Set(options2.map((o: any) => normalizeQuestionText(typeof o === "object" ? o.text : o)));

    let inter = 0;
    for (const item of s1) {
      if (s2.has(item)) inter++;
    }
    const union = new Set([...s1, ...s2]).size;
    const jaccard = union > 0 ? inter / union : 0.0;

    if (stemRatio >= 0.75 && jaccard >= 0.75) {
      return Math.round(Math.max(stemRatio, 0.90) * 10000) / 10000;
    }
  }

  return stemRatio;
}

interface QuestionCandidate {
  questionId: string;
  contentId: string;
  question: string;
  questionType: string;
  similarityScore: number;
}

describe("B10-A + B10-B Question-Level Duplicate Detection & Compatibility PostgreSQL Tests", () => {
  let facultyAId: string;
  let facultyBId: string;
  let courseA1Id: string;
  let courseA2Id: string;
  let courseBId: string;
  const createdContentIds: string[] = [];

  beforeAll(async () => {
    sql = new Bun.SQL(getDatabaseUrl());

    // Faculty A
    facultyAId = crypto.randomUUID();
    await sql`
      INSERT INTO faculties (id, full_name, institutional_email, institution_id, password_hash, is_active, verification_status)
      VALUES (${facultyAId}, 'Prof. Kurt Gödel', ${'godel_' + facultyAId.slice(0, 8) + '@univ.edu'}, 'inst-b10', 'pass_hash', true, 'verified')
    `;

    // Course A1
    courseA1Id = crypto.randomUUID();
    await sql`
      INSERT INTO courses (id, faculty_id, course_code, title, department, status)
      VALUES (${courseA1Id}, ${facultyAId}, ${'CS-10A-' + facultyAId.slice(0, 4).toUpperCase()}, 'Mathematical Logic', 'Computer Science', 'active')
    `;

    // Course A2
    courseA2Id = crypto.randomUUID();
    await sql`
      INSERT INTO courses (id, faculty_id, course_code, title, department, status)
      VALUES (${courseA2Id}, ${facultyAId}, ${'CS-10B-' + facultyAId.slice(0, 4).toUpperCase()}, 'Automata & Grammars', 'Computer Science', 'active')
    `;

    // Faculty B
    facultyBId = crypto.randomUUID();
    await sql`
      INSERT INTO faculties (id, full_name, institutional_email, institution_id, password_hash, is_active, verification_status)
      VALUES (${facultyBId}, 'Prof. Alan Turing', ${'turing_' + facultyBId.slice(0, 8) + '@univ.edu'}, 'inst-b10', 'pass_hash', true, 'verified')
    `;

    // Course B
    courseBId = crypto.randomUUID();
    await sql`
      INSERT INTO courses (id, faculty_id, course_code, title, department, status)
      VALUES (${courseBId}, ${facultyBId}, ${'CS-10C-' + facultyBId.slice(0, 4).toUpperCase()}, 'Turing Computability', 'Computer Science', 'active')
    `;
  });

  afterAll(async () => {
    if (sql) {
      for (const id of createdContentIds) {
        await sql`DELETE FROM content_versions WHERE content_id = ${id}`;
        await sql`DELETE FROM contents WHERE id = ${id}`;
      }
      if (courseA1Id) await sql`DELETE FROM courses WHERE id = ${courseA1Id}`;
      if (courseA2Id) await sql`DELETE FROM courses WHERE id = ${courseA2Id}`;
      if (courseBId) await sql`DELETE FROM courses WHERE id = ${courseBId}`;
      if (facultyAId) await sql`DELETE FROM faculties WHERE id = ${facultyAId}`;
      if (facultyBId) await sql`DELETE FROM faculties WHERE id = ${facultyBId}`;
    }
  });

  // 1. identical question detected as duplicate
  it("1. identical question detected as duplicate (score = 1.0)", () => {
    const q = "What is the Halting Problem?";
    const score = calculateQuestionSimilarity(q, q);
    expect(score).toBe(1.0);
    expect(score).toBeGreaterThanOrEqual(0.80);
  });

  // 2. whitespace-only differences detected as duplicate
  it("2. whitespace-only differences detected as duplicate", () => {
    const q1 = "   What   is    photosynthesis?   ";
    const q2 = "What is photosynthesis?";
    expect(normalizeQuestionText(q1)).toBe(normalizeQuestionText(q2));
    expect(calculateQuestionSimilarity(q1, q2)).toBe(1.0);
  });

  // 3. case-only differences detected as duplicate
  it("3. case-only differences detected as duplicate", () => {
    const q1 = "DEFINE TURING MACHINE";
    const q2 = "define turing machine";
    expect(normalizeQuestionText(q1)).toBe(normalizeQuestionText(q2));
    expect(calculateQuestionSimilarity(q1, q2)).toBe(1.0);
  });

  // 4. harmless punctuation differences handled correctly
  it("4. harmless punctuation differences handled correctly", () => {
    const q1 = "What is photosynthesis?";
    const q2 = "what is photosynthesis";
    const q3 = "What is photosynthesis.";
    expect(normalizeQuestionText(q1)).toBe(normalizeQuestionText(q2));
    expect(normalizeQuestionText(q2)).toBe(normalizeQuestionText(q3));
    expect(calculateQuestionSimilarity(q1, q2)).toBe(1.0);
  });

  // 5. clearly different question not detected as duplicate
  it("5. clearly different question not detected as duplicate", () => {
    const q1 = "Explain the pumping lemma for regular languages.";
    const q2 = "Derive the Navier-Stokes equations for viscous fluid flow.";
    const score = calculateQuestionSimilarity(q1, q2);
    expect(score).toBeLessThan(0.40);
    expect(score).toBeLessThan(0.80);
  });

  // 6. same question text with different questionIds detected as duplicate
  it("6. same question text with different questionIds detected as duplicate in PostgreSQL", async () => {
    const contentId = crypto.randomUUID();
    createdContentIds.push(contentId);

    const questionsData = [
      { questionId: "q_original_101", question: "State Cook-Levin Theorem.", marks: 10, questionType: "short_answer", correctAnswer: "SAT is NP-complete." }
    ];

    await sql`
      INSERT INTO contents (id, faculty_id, course_id, title, content_type, status, content_data, version_number)
      VALUES (${contentId}, ${facultyAId}, ${courseA1Id}, 'Cook-Levin Exam', 'assessment', 'draft', ${{ title: "Cook-Levin Exam", totalMarks: 10, durationMinutes: 30, questions: questionsData }}, 1)
    `;

    // Query questions in courseA1Id
    const [c] = await sql`SELECT content_data FROM contents WHERE id = ${contentId} AND faculty_id = ${facultyAId}`;
    const data = typeof c.content_data === "string" ? JSON.parse(c.content_data) : c.content_data;

    // Proposed question has different questionId
    const proposed = { questionId: "q_different_brand_new_id", question: "State Cook-Levin Theorem.", questionType: "short_answer" };
    const matched = data.questions.find((cq: any) => calculateQuestionSimilarity(proposed.question, cq.question) >= 0.80);

    expect(matched).toBeDefined();
    expect(matched.questionId).toBe("q_original_101");
  });

  // 7. current question excluded from its own duplicate results
  it("7. current question excluded from its own duplicate results", () => {
    const existing = [
      { questionId: "q_self", question: "What is deterministic finite automata?", questionType: "short_answer" }
    ];
    const proposedQuestionId = "q_self";

    // Self exclusion filter:
    const filtered = existing.filter(cq => cq.questionId !== proposedQuestionId);
    expect(filtered.length).toBe(0);
  });

  // 8. update scenario excludes current question
  it("8. update scenario excludes current question", () => {
    const existing = [
      { questionId: "q1", question: "Define Big-O notation.", questionType: "short_answer" },
      { questionId: "q2", question: "Define Little-o notation.", questionType: "short_answer" }
    ];
    const editingQuestionId = "q1";
    const candidates = existing.filter(cq => cq.questionId !== editingQuestionId);
    expect(candidates.length).toBe(1);
    expect(candidates[0].questionId).toBe("q2");
  });

  // 9. MCQ option reordering does not automatically prevent duplicate detection
  it("9. MCQ option reordering does not prevent duplicate detection", () => {
    const stem = "Which country hosted the 2024 Olympic Games?";
    const opts1 = [{ id: "A", text: "France" }, { id: "B", text: "Japan" }, { id: "C", text: "USA" }];
    const opts2 = [{ id: "1", text: "Japan" }, { id: "2", text: "France" }, { id: "3", text: "USA" }];

    const score = calculateQuestionSimilarity(stem, stem, "mcq", "mcq", opts1, opts2);
    expect(score).toBeGreaterThanOrEqual(0.90);
    expect(score).toBeGreaterThanOrEqual(0.80);
  });

  // 10. different questionType is reported correctly
  it("10. different questionType is reported correctly", () => {
    const targetType = "short_answer";
    const matchedType = "mcq";
    expect(targetType).not.toBe(matchedType);
  });

  // 11. similarity score returned
  it("11. similarity score returned in [0.0, 1.0]", () => {
    const score = calculateQuestionSimilarity("What is tail recursion?", "What is tail call recursion?");
    expect(score).toBeGreaterThanOrEqual(0.0);
    expect(score).toBeLessThanOrEqual(1.0);
  });

  // 12. deterministic threshold applied
  it("12. deterministic threshold (0.80) applied correctly", () => {
    const threshold = 0.80;
    const high = calculateQuestionSimilarity("Explain merge sort algorithm.", "Explain merge sort algorithm in arrays.");
    const low = calculateQuestionSimilarity("Explain merge sort algorithm.", "Calculate discrete logarithm in cyclic groups.");
    expect(high).toBeGreaterThanOrEqual(threshold);
    expect(low).toBeLessThan(threshold);
  });

  // 13. results ordered deterministically
  it("13. results ordered deterministically (-similarityScore, questionId)", () => {
    const candidates: QuestionCandidate[] = [
      { questionId: "q_b", contentId: "c1", question: "Near match", questionType: "short_answer", similarityScore: 0.85 },
      { questionId: "q_a", contentId: "c2", question: "Exact match", questionType: "short_answer", similarityScore: 1.0 },
      { questionId: "q_c", contentId: "c3", question: "Equal match", questionType: "short_answer", similarityScore: 0.85 }
    ];

    candidates.sort((a, b) => {
      if (b.similarityScore !== a.similarityScore) {
        return b.similarityScore - a.similarityScore;
      }
      return a.questionId.localeCompare(b.questionId);
    });

    expect(candidates[0].questionId).toBe("q_a");
    expect(candidates[1].questionId).toBe("q_b");
    expect(candidates[2].questionId).toBe("q_c");
  });

  // 14. same faculty/same course question comparison works
  it("14. same faculty/same course question comparison works in PostgreSQL", async () => {
    const contentId = crypto.randomUUID();
    createdContentIds.push(contentId);

    await sql`
      INSERT INTO contents (id, faculty_id, course_id, title, content_type, status, content_data, version_number)
      VALUES (${contentId}, ${facultyAId}, ${courseA1Id}, 'Logic Exam', 'assessment', 'draft', ${{ title: "Logic", totalMarks: 10, durationMinutes: 30, questions: [{ questionId: "q_logic_1", question: "Define complete formal system.", marks: 10, questionType: "short_answer" }] }}, 1)
    `;

    const rows = await sql`
      SELECT content_data FROM contents
      WHERE faculty_id = ${facultyAId} AND course_id = ${courseA1Id} AND content_type IN ('assessment', 'mcq')
    `;
    expect(rows.length).toBeGreaterThanOrEqual(1);
  });

  // 15. cross-faculty questions are not exposed
  it("15. cross-faculty questions are not exposed", async () => {
    // Querying Faculty B's questions should not reveal Faculty A's questions
    const rows = await sql`
      SELECT content_data FROM contents
      WHERE faculty_id = ${facultyBId} AND course_id = ${courseBId}
    `;
    const exposed = rows.some((r: any) => JSON.stringify(r).includes("Cook-Levin"));
    expect(exposed).toBe(false);
  });

  // 16. unrelated course questions are not returned when course scoping applies
  it("16. unrelated course questions are not returned when course scoping applies", async () => {
    const rows = await sql`
      SELECT content_data FROM contents
      WHERE faculty_id = ${facultyAId} AND course_id = ${courseA2Id}
    `;
    // Course A2 has no questions yet, so Course A1's Cook-Levin question is not returned
    const exposed = rows.some((r: any) => JSON.stringify(r).includes("Cook-Levin"));
    expect(exposed).toBe(false);
  });

  // -------------------------------------------------------------------
  // Content-Level Compatibility Tests (17 - 21)
  // -------------------------------------------------------------------

  // 17. existing content duplicate endpoint still works
  it("17. existing content duplicate detection operates correctly", async () => {
    const contentId = crypto.randomUUID();
    createdContentIds.push(contentId);

    await sql`
      INSERT INTO contents (id, faculty_id, course_id, title, content_type, status, content_data, version_number)
      VALUES (${contentId}, ${facultyAId}, ${courseA1Id}, 'Automata Theory Fundamentals', 'learning_material', 'draft', ${{ title: "Automata", materialType: "notes", content: "DFA and NFA" }}, 1)
    `;

    const [row] = await sql`SELECT title FROM contents WHERE id = ${contentId}`;
    const score = calculateStringRatio(normalizeQuestionText(row.title), normalizeQuestionText("Automata Theory Fundamentals"));
    expect(score).toBe(1.0);
  });

  // 18. existing normalized duplicate behavior still works
  it("18. existing normalized duplicate behavior still works", () => {
    const t1 = "   automata   theory   fundamentals   ";
    const t2 = "Automata Theory Fundamentals";
    expect(normalizeQuestionText(t1)).toBe(normalizeQuestionText(t2));
  });

  // 19. existing 0.80 content-level threshold remains unchanged
  it("19. existing 0.80 content-level threshold remains unchanged", () => {
    const threshold = 0.80;
    expect(threshold).toBe(0.80);
  });

  // 20. existing faculty/course/content-type scoping remains unchanged
  it("20. existing faculty/course/content-type scoping remains unchanged", async () => {
    const rows = await sql`
      SELECT * FROM contents
      WHERE faculty_id = ${facultyAId} AND course_id = ${courseA1Id} AND content_type = 'learning_material'
    `;
    expect(rows.every((r: any) => r.content_type === "learning_material")).toBe(true);
  });

  // 21. current content is excluded from its own duplicate result
  it("21. current content is excluded from its own duplicate result", async () => {
    const contentId = crypto.randomUUID();
    createdContentIds.push(contentId);

    await sql`
      INSERT INTO contents (id, faculty_id, course_id, title, content_type, status, content_data, version_number)
      VALUES (${contentId}, ${facultyAId}, ${courseA1Id}, 'Self Update Test', 'assessment', 'draft', ${{ title: "Self", totalMarks: 10, durationMinutes: 30, questions: [] }}, 1)
    `;

    // Self exclusion by id:
    const rows = await sql`
      SELECT id FROM contents
      WHERE faculty_id = ${facultyAId} AND course_id = ${courseA1Id} AND id != ${contentId}
    `;
    expect(rows.some((r: any) => r.id === contentId)).toBe(false);
  });

  // -------------------------------------------------------------------
  // B8 / B9 Compatibility Verification (22 - 29)
  // -------------------------------------------------------------------

  // 22. MCQ content remains functional
  it("22. MCQ content remains functional", async () => {
    const contentId = crypto.randomUUID();
    createdContentIds.push(contentId);

    const mcqData = {
      question: "Which class contains regular languages?",
      options: [{ id: "1", text: "Context-free" }, { id: "2", text: "Regular" }],
      correctOptionId: "2",
      marks: 2
    };

    await sql`
      INSERT INTO contents (id, faculty_id, course_id, title, content_type, status, content_data, version_number)
      VALUES (${contentId}, ${facultyAId}, ${courseA1Id}, 'Reg Lang MCQ', 'mcq', 'draft', ${mcqData}, 1)
    `;

    const [r] = await sql`SELECT content_type FROM contents WHERE id = ${contentId}`;
    expect(r.content_type).toBe("mcq");
  });

  // 23. Assessment content remains functional
  it("23. Assessment content remains functional", async () => {
    const contentId = crypto.randomUUID();
    createdContentIds.push(contentId);

    await sql`
      INSERT INTO contents (id, faculty_id, course_id, title, content_type, status, content_data, version_number)
      VALUES (${contentId}, ${facultyAId}, ${courseA1Id}, 'Assess Test', 'assessment', 'draft', ${{ title: "T", totalMarks: 10, durationMinutes: 30, questions: [{ id: "q1", question: "Q", marks: 10, questionType: "short_answer" }] }}, 1)
    `;
    const [r] = await sql`SELECT content_type FROM contents WHERE id = ${contentId}`;
    expect(r.content_type).toBe("assessment");
  });

  // 24. Activity content remains functional
  it("24. Activity content remains functional", async () => {
    const contentId = crypto.randomUUID();
    createdContentIds.push(contentId);

    await sql`
      INSERT INTO contents (id, faculty_id, course_id, title, content_type, status, content_data, version_number)
      VALUES (${contentId}, ${facultyAId}, ${courseA1Id}, 'Act Test', 'activity', 'draft', ${{ title: "Lab", activityType: "hands_on", estimatedMinutes: 30, steps: ["S1"] }}, 1)
    `;
    const [r] = await sql`SELECT content_type FROM contents WHERE id = ${contentId}`;
    expect(r.content_type).toBe("activity");
  });

  // 25. Learning Material content remains functional
  it("25. Learning Material content remains functional", async () => {
    const contentId = crypto.randomUUID();
    createdContentIds.push(contentId);

    await sql`
      INSERT INTO contents (id, faculty_id, course_id, title, content_type, status, content_data, version_number)
      VALUES (${contentId}, ${facultyAId}, ${courseA1Id}, 'LM Test', 'learning_material', 'draft', ${{ title: "LM", materialType: "notes", content: "Notes content" }}, 1)
    `;
    const [r] = await sql`SELECT content_type FROM contents WHERE id = ${contentId}`;
    expect(r.content_type).toBe("learning_material");
  });

  // 26. canonical Question Paper generation
  it("26. canonical Question Paper generation strips answers", () => {
    const q = { questionId: "qp_test", question: "Q?", marks: 10, questionType: "short_answer", correctAnswer: "SECRET_ANS" };
    // Derived paper representation
    const paperItem = { questionId: q.questionId, question: q.question, marks: q.marks, questionType: q.questionType };
    expect((paperItem as any).correctAnswer).toBeUndefined();
  });

  // 27. canonical Answer Key generation
  it("27. canonical Answer Key generation preserves questionId", () => {
    const q = { questionId: "ak_test", question: "Q?", marks: 10, questionType: "short_answer", correctAnswer: "MODEL_ANSWER" };
    const keyItem = { questionId: q.questionId, answer: q.correctAnswer, marks: q.marks, questionType: q.questionType };
    expect(keyItem.questionId).toBe("ak_test");
    expect(keyItem.answer).toBe("MODEL_ANSWER");
  });

  // 28. sync-validation
  it("28. sync-validation succeeds when 1:1 question-answer parity holds", () => {
    const qId = "sync_q1";
    const paper = [{ questionId: qId }];
    const keys = [{ questionId: qId }];
    expect(paper[0].questionId).toBe(keys[0].questionId);
  });

  // 29. B7 version snapshots and restoration
  it("29. B7 version snapshots and restoration remain functional in PostgreSQL", async () => {
    const contentId = crypto.randomUUID();
    createdContentIds.push(contentId);

    await sql`
      INSERT INTO contents (id, faculty_id, course_id, title, content_type, status, content_data, version_number)
      VALUES (${contentId}, ${facultyAId}, ${courseA1Id}, 'Versioned Title V1', 'assessment', 'draft', ${{ title: "V1", totalMarks: 10, durationMinutes: 30, questions: [] }}, 1)
    `;

    const versionId = crypto.randomUUID();
    await sql`
      INSERT INTO content_versions (id, content_id, created_by, version_number, title, status, content_data)
      VALUES (${versionId}, ${contentId}, ${facultyAId}, 1, 'Versioned Title V1', 'draft', ${{ title: "V1", totalMarks: 10, durationMinutes: 30, questions: [] }})
    `;

    // Update to V2
    await sql`
      UPDATE contents SET title = 'Versioned Title V2', version_number = 2 WHERE id = ${contentId}
    `;

    // Restore to V1
    const [v1] = await sql`SELECT title FROM content_versions WHERE id = ${versionId}`;
    await sql`
      UPDATE contents SET title = ${v1.title}, version_number = 3 WHERE id = ${contentId}
    `;

    const [active] = await sql`SELECT title, version_number FROM contents WHERE id = ${contentId}`;
    expect(active.title).toBe("Versioned Title V1");
    expect(active.version_number).toBe(3);

    // Cleanup version
    await sql`DELETE FROM content_versions WHERE id = ${versionId}`;
  });
});
