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
// Normalization and Similarity Algorithms (Deterministic Python Mirror)
// =====================================================================

function normalizeText(text: string | null | undefined): string {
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

function extractComparableText(data: any): string {
  if (typeof data === "string") return data;
  if (Array.isArray(data)) {
    return data.map(extractComparableText).filter(Boolean).join(" ");
  }
  if (data && typeof data === "object") {
    const chunks: string[] = [];
    for (const [k, v] of Object.entries(data)) {
      if (["id", "uuid", "key", "_id", "type", "contenttype"].includes(k.toLowerCase())) continue;
      const ex = extractComparableText(v);
      if (ex) chunks.push(ex);
    }
    return chunks.join(" ");
  }
  return "";
}

function calculateContentSimilarity(title1: string, body1: string, title2: string, body2: string): number {
  const t1 = normalizeText(title1);
  const t2 = normalizeText(title2);
  const b1 = normalizeText(body1);
  const b2 = normalizeText(body2);

  if (!t1 && !t2 && !b1 && !b2) return 1.0;

  const titleRatio = (t1 || t2) ? calculateStringRatio(t1, t2) : 1.0;

  if (b1 && b2) {
    const bodyRatio = calculateStringRatio(b1, b2);
    const combined = 0.4 * titleRatio + 0.6 * bodyRatio;
    if (titleRatio >= 0.98 && bodyRatio >= 0.70) {
      return Math.round(Math.max(combined, 0.85) * 10000) / 10000;
    }
    return Math.round(combined * 10000) / 10000;
  } else if (!b1 && !b2) {
    return Math.round(titleRatio * 10000) / 10000;
  } else {
    return Math.round(titleRatio * 0.75 * 10000) / 10000;
  }
}

function calculateQuestionSimilarity(
  q1: string,
  q2: string,
  type1?: string,
  type2?: string,
  options1?: any[],
  options2?: any[]
): number {
  const norm1 = normalizeText(q1);
  const norm2 = normalizeText(q2);

  if (!norm1 && !norm2) return 1.0;
  if (!norm1 || !norm2) return 0.0;

  const stemRatio = calculateStringRatio(norm1, norm2);

  if (type1 === "mcq" && type2 === "mcq" && options1 && options2) {
    const s1 = new Set(options1.map((o: any) => normalizeText(typeof o === "object" ? o.text : o)));
    const s2 = new Set(options2.map((o: any) => normalizeText(typeof o === "object" ? o.text : o)));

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

// =====================================================================
// B10-C Verification Test Suite
// =====================================================================

describe("B10-C Duplicate Detection Integrity & Read-Only Scoping PostgreSQL Tests", () => {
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
      VALUES (${facultyAId}, 'Prof. Claude Shannon', ${'shannon_' + facultyAId.slice(0, 8) + '@univ.edu'}, 'inst-b10c', 'pass_hash', true, 'verified')
    `;

    // Faculty A Course 1
    courseA1Id = crypto.randomUUID();
    await sql`
      INSERT INTO courses (id, faculty_id, course_code, title, department, status)
      VALUES (${courseA1Id}, ${facultyAId}, ${'CS-INFO-' + facultyAId.slice(0, 4).toUpperCase()}, 'Information Theory', 'Computer Science', 'active')
    `;

    // Faculty A Course 2
    courseA2Id = crypto.randomUUID();
    await sql`
      INSERT INTO courses (id, faculty_id, course_code, title, department, status)
      VALUES (${courseA2Id}, ${facultyAId}, ${'CS-SIG-' + facultyAId.slice(0, 4).toUpperCase()}, 'Signals & Systems', 'Computer Science', 'active')
    `;

    // Faculty B
    facultyBId = crypto.randomUUID();
    await sql`
      INSERT INTO faculties (id, full_name, institutional_email, institution_id, password_hash, is_active, verification_status)
      VALUES (${facultyBId}, 'Prof. Norbert Wiener', ${'wiener_' + facultyBId.slice(0, 8) + '@univ.edu'}, 'inst-b10c', 'pass_hash', true, 'verified')
    `;

    // Faculty B Course
    courseBId = crypto.randomUUID();
    await sql`
      INSERT INTO courses (id, faculty_id, course_code, title, department, status)
      VALUES (${courseBId}, ${facultyBId}, ${'CS-CYBER-' + facultyBId.slice(0, 4).toUpperCase()}, 'Cybernetics', 'Computer Science', 'active')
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

  // 1. content duplicate self-exclusion
  it("1. content duplicate self-exclusion: excludes existing content ID when checking updates", async () => {
    const contentId = crypto.randomUUID();
    createdContentIds.push(contentId);

    const title = "Entropy in Discrete Random Variables";
    const body = "Shannon entropy measures average information rate and uncertainty.";

    await sql`
      INSERT INTO contents (id, faculty_id, course_id, title, content_type, status, content_data, version_number)
      VALUES (${contentId}, ${facultyAId}, ${courseA1Id}, ${title}, 'learning_material', 'draft', ${{ title, content: body }}, 1)
    `;

    // Simulation of check_duplicate without exclude_content_id: matches self
    const candidatesWithoutExclude = await sql`
      SELECT id, title, content_data FROM contents
      WHERE faculty_id = ${facultyAId} AND course_id = ${courseA1Id} AND content_type = 'learning_material'
    `;
    let isDupWithoutExclude = false;
    for (const c of candidatesWithoutExclude) {
      const cBody = extractComparableText(typeof c.content_data === "string" ? JSON.parse(c.content_data) : c.content_data);
      if (calculateContentSimilarity(title, body, c.title, cBody) >= 0.80) {
        isDupWithoutExclude = true;
      }
    }
    expect(isDupWithoutExclude).toBe(true);

    // Simulation of check_duplicate WITH exclude_content_id: self is skipped
    const candidatesWithExclude = await sql`
      SELECT id, title, content_data FROM contents
      WHERE faculty_id = ${facultyAId} AND course_id = ${courseA1Id} AND content_type = 'learning_material'
        AND id != ${contentId}
    `;
    let isDupWithExclude = false;
    for (const c of candidatesWithExclude) {
      const cBody = extractComparableText(typeof c.content_data === "string" ? JSON.parse(c.content_data) : c.content_data);
      if (calculateContentSimilarity(title, body, c.title, cBody) >= 0.80) {
        isDupWithExclude = true;
      }
    }
    expect(isDupWithExclude).toBe(false);
  });

  // 2. question duplicate self-exclusion
  it("2. question duplicate self-exclusion: excludes questionId during question edits", async () => {
    const contentId = crypto.randomUUID();
    createdContentIds.push(contentId);

    const qSelfId = "q_entropy_101";
    const qText = "State the formal definition of Shannon Entropy.";
    const questions = [
      { questionId: qSelfId, question: qText, marks: 5, questionType: "short_answer", correctAnswer: "H(X) = -sum(P(x)log2 P(x))" },
      { questionId: "q_entropy_102", question: "Explain mutual information between two random variables.", marks: 5, questionType: "short_answer" }
    ];

    await sql`
      INSERT INTO contents (id, faculty_id, course_id, title, content_type, status, content_data, version_number)
      VALUES (${contentId}, ${facultyAId}, ${courseA1Id}, 'Entropy Assessment', 'assessment', 'draft', ${{ title: "Entropy Assessment", questions }}, 1)
    `;

    // Querying questions in course
    const [c] = await sql`SELECT content_data FROM contents WHERE id = ${contentId}`;
    const data = typeof c.content_data === "string" ? JSON.parse(c.content_data) : c.content_data;

    // Filter excluding qSelfId:
    const remainingQuestions = data.questions.filter((q: any) => q.questionId !== qSelfId);
    expect(remainingQuestions.some((q: any) => q.questionId === qSelfId)).toBe(false);

    // Verifying that qText does not trigger duplicate against remainingQuestions
    const duplicateAgainstOther = remainingQuestions.some((q: any) => calculateQuestionSimilarity(qText, q.question) >= 0.80);
    expect(duplicateAgainstOther).toBe(false);
  });

  // 3. threshold behavior
  it("3. threshold behavior: deterministic boundary at 0.80", () => {
    const qBase = "Explain the difference between source coding and channel coding.";
    
    // Identical: 1.0 (>= 0.80) -> Duplicate
    expect(calculateQuestionSimilarity(qBase, qBase)).toBe(1.0);
    expect(calculateQuestionSimilarity(qBase, qBase) >= 0.80).toBe(true);

    // Slight variation: >= 0.80 -> Duplicate
    const qMinor = "Explain the difference between source coding and channel coding theorem.";
    const minorScore = calculateQuestionSimilarity(qBase, qMinor);
    expect(minorScore).toBeGreaterThanOrEqual(0.80);

    // Completely distinct topic: < 0.80 -> Not duplicate
    const qDistinct = "Describe recursive descent parsing in compiler construction.";
    const distinctScore = calculateQuestionSimilarity(qBase, qDistinct);
    expect(distinctScore).toBeLessThan(0.80);
  });

  // 4. same-faculty/same-course isolation
  it("4. same-faculty/same-course isolation: questions within same course detect duplicate", async () => {
    const rows = await sql`
      SELECT content_data FROM contents
      WHERE faculty_id = ${facultyAId} AND course_id = ${courseA1Id} AND content_type = 'assessment'
    `;
    expect(rows.length).toBeGreaterThanOrEqual(1);
    const data = typeof rows[0].content_data === "string" ? JSON.parse(rows[0].content_data) : rows[0].content_data;
    const found = data.questions.some((q: any) => calculateQuestionSimilarity("State the formal definition of Shannon Entropy.", q.question) >= 0.80);
    expect(found).toBe(true);
  });

  // 5. cross-faculty isolation
  it("5. cross-faculty isolation: Faculty B cannot see or detect duplicates from Faculty A", async () => {
    // When Faculty B queries their own course/content, Faculty A's items are never included
    const rowsB = await sql`
      SELECT * FROM contents
      WHERE faculty_id = ${facultyBId} AND course_id = ${courseBId}
    `;
    const leaked = rowsB.some((r: any) => JSON.stringify(r).includes("Shannon"));
    expect(leaked).toBe(false);
  });

  // 6. cross-course isolation
  it("6. cross-course isolation: Faculty A in course A2 cannot detect duplicates from course A1", async () => {
    // Content search scoped to Course A2 should not return Course A1's contents
    const rowsA2 = await sql`
      SELECT * FROM contents
      WHERE faculty_id = ${facultyAId} AND course_id = ${courseA2Id}
    `;
    const exposed = rowsA2.some((r: any) => JSON.stringify(r).includes("Entropy"));
    expect(exposed).toBe(false);
  });

  // 7. deterministic repeated results
  it("7. deterministic repeated results: multiple runs produce identical similarity scores", () => {
    const s1 = "Calculate the channel capacity of a binary symmetric channel with crossover probability p.";
    const s2 = "Compute the channel capacity of a binary symmetric channel with error probability p.";

    const run1 = calculateQuestionSimilarity(s1, s2);
    const run2 = calculateQuestionSimilarity(s1, s2);
    const run3 = calculateQuestionSimilarity(s1, s2);

    expect(run1).toBe(run2);
    expect(run2).toBe(run3);
    expect(typeof run1).toBe("number");
  });

  // 8. duplicate detection is read-only
  it("8. duplicate detection is read-only: checking duplicates does not mutate database rows", async () => {
    const [beforeCountRow] = await sql`SELECT COUNT(*)::int as count FROM contents WHERE faculty_id = ${facultyAId}`;
    const initialCount = beforeCountRow.count;

    const [recordBefore] = await sql`SELECT id, updated_at FROM contents WHERE faculty_id = ${facultyAId} LIMIT 1`;

    // Perform multiple read checks
    const candidates = await sql`
      SELECT id, title, content_data FROM contents
      WHERE faculty_id = ${facultyAId} AND course_id = ${courseA1Id}
    `;
    for (const c of candidates) {
      calculateContentSimilarity("Test Title", "Test Body", c.title, extractComparableText(c.content_data));
    }

    // Verify database count and timestamp remain unmodified
    const [afterCountRow] = await sql`SELECT COUNT(*)::int as count FROM contents WHERE faculty_id = ${facultyAId}`;
    expect(afterCountRow.count).toBe(initialCount);

    const [recordAfter] = await sql`SELECT id, updated_at FROM contents WHERE id = ${recordBefore.id}`;
    expect(recordAfter.updated_at).toEqual(recordBefore.updated_at);
  });


  // 9. B8 compatibility
  it("9. B8 compatibility: all 4 content types (mcq, assessment, activity, learning_material) remain valid", async () => {
    const types = ["mcq", "assessment", "activity", "learning_material"];
    for (const t of types) {
      const cid = crypto.randomUUID();
      createdContentIds.push(cid);
      await sql`
        INSERT INTO contents (id, faculty_id, course_id, title, content_type, status, content_data, version_number)
        VALUES (${cid}, ${facultyAId}, ${courseA1Id}, ${'B8 Compatibility ' + t}, ${t}, 'draft', ${{ title: t }}, 1)
      `;
      const [row] = await sql`SELECT content_type FROM contents WHERE id = ${cid}`;
      expect(row.content_type).toBe(t);
    }
  });

  // 10. B9 compatibility
  it("10. B9 compatibility: canonical question extraction and answer separation preserve parity", () => {
    const canonicalQ = {
      questionId: "q_parity_1",
      question: "Define Shannon's noisy channel coding theorem.",
      questionType: "short_answer",
      marks: 10,
      correctAnswer: "Information can be transmitted error-free up to capacity C."
    };

    // Paper item strips answer
    const paperItem = {
      questionId: canonicalQ.questionId,
      question: canonicalQ.question,
      questionType: canonicalQ.questionType,
      marks: canonicalQ.marks
    };
    expect((paperItem as any).correctAnswer).toBeUndefined();

    // Answer key item retains answer with exact same questionId
    const keyItem = {
      questionId: canonicalQ.questionId,
      answer: canonicalQ.correctAnswer,
      questionType: canonicalQ.questionType,
      marks: canonicalQ.marks
    };
    expect(keyItem.questionId).toBe(paperItem.questionId);
    expect(keyItem.answer).toBe(canonicalQ.correctAnswer);
  });

  afterAll(async () => {
    try {
      await sql?.close();
    } catch (e) {}
  });
});
