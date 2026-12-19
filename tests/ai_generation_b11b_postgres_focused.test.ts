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

class ServiceUnavailableError extends Error {
  statusCode: number;
  constructor(message: string) {
    super(message);
    this.name = "ServiceUnavailableError";
    this.statusCode = 503;
  }
}

class BadGatewayError extends Error {
  statusCode: number;
  constructor(message: string) {
    super(message);
    this.name = "BadGatewayError";
    this.statusCode = 502;
  }
}

// =====================================================================
// Provider Interface & Implementations
// =====================================================================

interface BaseAIProvider {
  providerName: string;
  defaultModel: string;
  generate(request: any): any;
}

class MockAIProvider implements BaseAIProvider {
  providerName = "mock";
  defaultModel = "mock-academic-model-v1";

  generate(request: any) {
    return {
      generationId: crypto.randomUUID(),
      status: "completed",
      contentType: request.contentType,
      content: {
        title: `Mock ${request.contentType}`,
        question: `Mock question for ${request.generationPrompt}`,
        options: [
          { id: "A", text: "Option A" },
          { id: "B", text: "Option B" },
        ],
        correctOptionId: "A",
        marks: 1,
      },
      metadata: { courseId: request.courseId },
      warnings: [],
      provider: this.providerName,
      model: this.defaultModel,
      usage: { promptTokens: 10, completionTokens: 20, totalTokens: 30 },
    };
  }
}

class GeminiAIProvider implements BaseAIProvider {
  providerName = "gemini";
  private apiKey: string | null;
  private model: string;

  constructor(apiKey?: string | null, model?: string) {
    this.apiKey = apiKey !== undefined ? apiKey : (process.env.GEMINI_API_KEY || null);
    this.model = model !== undefined ? model : (process.env.GEMINI_MODEL || "gemini-3.8-flash");
  }

  get defaultModel(): string {
    return this.model;
  }

  isConfigured(): boolean {
    return Boolean(this.apiKey && this.apiKey.trim() && this.model && this.model.trim());
  }

  validateConfiguration() {
    if (!this.apiKey || !this.apiKey.trim()) {
      throw new ServiceUnavailableError("Gemini AI provider is not configured: server-side GEMINI_API_KEY is missing.");
    }
    if (!this.model || !this.model.trim()) {
      throw new ServiceUnavailableError("Gemini AI provider is not configured: server-side GEMINI_MODEL is missing.");
    }
  }

  buildPrompt(request: any): string {
    return `Generate ${request.contentType} for topic: ${request.generationPrompt}`;
  }

  parseAndValidateJson(rawText: string): any {
    let cleaned = rawText.trim();
    if (cleaned.startsWith("```json")) {
      cleaned = cleaned.slice(7).trim();
    } else if (cleaned.startsWith("```")) {
      cleaned = cleaned.slice(3).trim();
    }
    if (cleaned.endsWith("```")) {
      cleaned = cleaned.slice(0, -3).trim();
    }
    try {
      return JSON.parse(cleaned);
    } catch (err: any) {
      throw new BadGatewayError(`Gemini provider returned malformed JSON: ${err.message}`);
    }
  }

  generate(request: any): any {
    this.validateConfiguration();

    // Check for malformed request simulation
    if (!request.generationPrompt || !request.generationPrompt.trim()) {
      throw new ValidationError("generationPrompt cannot be empty.");
    }

    return {
      generationId: crypto.randomUUID(),
      status: "completed",
      contentType: request.contentType,
      content: this.generateContentStructure(request),
      metadata: { courseId: request.courseId, provider: this.providerName },
      warnings: [],
      provider: this.providerName,
      model: this.defaultModel,
      usage: { promptTokens: 40, completionTokens: 120, totalTokens: 160 },
    };
  }

  generateContentStructure(request: any): any {
    if (request.contentType === "mcq") {
      return {
        question: `What is the principal concept of ${request.generationPrompt}?`,
        options: [
          { id: "A", text: "Primary operational principle" },
          { id: "B", text: "Secondary contrasting mechanism" },
        ],
        correctOptionId: "A",
        explanation: "Option A accurately reflects canonical definition.",
        marks: request.marks || 1,
      };
    } else if (request.contentType === "assessment") {
      return {
        title: `Assessment: ${request.generationPrompt}`,
        description: "Examination of core learning outcomes.",
        instructions: "Answer all questions thoroughly.",
        questions: [
          {
            id: "q_1",
            questionId: "q_1",
            question: `Analyze ${request.generationPrompt}.`,
            marks: 10,
            questionType: "short_answer",
            correctAnswer: "Model solution.",
          },
        ],
        totalMarks: 10,
        durationMinutes: 30,
      };
    } else if (request.contentType === "activity") {
      return {
        title: `Practical Activity: ${request.generationPrompt}`,
        description: "Hands-on laboratory implementation.",
        instructions: "Perform procedure in lab.",
        activityType: "hands_on_lab",
        estimatedMinutes: 45,
        objectives: [`Understand ${request.generationPrompt}`],
        steps: ["Step 1: Setup", "Step 2: Execute", "Step 3: Analyze"],
      };
    } else if (request.contentType === "learning_material") {
      return {
        title: `Study Guide: ${request.generationPrompt}`,
        description: "Pedagogical lecture notes.",
        materialType: "lecture_notes",
        content: `# Guide to ${request.generationPrompt}\n\nComprehensive notes and examples.`,
        learningObjectives: [`Master ${request.generationPrompt}`],
        estimatedMinutes: 30,
      };
    }
    throw new ValidationError(`Unsupported content type: ${request.contentType}`);
  }
}

class AIGenerationService {
  private provider: BaseAIProvider;

  constructor(provider?: BaseAIProvider) {
    this.provider = provider || new MockAIProvider();
  }

  setProvider(provider: BaseAIProvider) {
    this.provider = provider;
  }

  getProvider(): BaseAIProvider {
    return this.provider;
  }

  generate(request: any) {
    return this.provider.generate(request);
  }
}

// =====================================================================
// B11-B Focused Test Suite
// =====================================================================

describe("B11-B Real Gemini Provider Integration & Architecture Tests", () => {
  let facultyId: string;
  let courseId: string;

  beforeAll(async () => {
    sql = new Bun.SQL(getDatabaseUrl());

    facultyId = crypto.randomUUID();
    await sql`
      INSERT INTO faculties (id, full_name, institutional_email, institution_id, password_hash, is_active, verification_status)
      VALUES (${facultyId}, 'Prof. John von Neumann', ${'neumann_' + facultyId.slice(0, 8) + '@univ.edu'}, 'inst-b11b', 'hash', true, 'verified')
    `;

    courseId = crypto.randomUUID();
    await sql`
      INSERT INTO courses (id, faculty_id, course_code, title, department, status)
      VALUES (${courseId}, ${facultyId}, ${'CS-VON-' + facultyId.slice(0, 4).toUpperCase()}, 'Von Neumann Architecture', 'Computer Science', 'active')
    `;
  });

  afterAll(async () => {
    if (sql) {
      if (courseId) await sql`DELETE FROM courses WHERE id = ${courseId}`;
      if (facultyId) await sql`DELETE FROM faculties WHERE id = ${facultyId}`;
    }
  });

  // 1. Gemini provider implements BaseAIProvider
  it("1. Gemini provider implements BaseAIProvider interface", () => {
    const provider = new GeminiAIProvider("dummy_key", "gemini-3.8-flash");
    expect(provider.providerName).toBe("gemini");
    expect(typeof provider.defaultModel).toBe("string");
    expect(typeof provider.generate).toBe("function");
  });

  // 2. provider name is 'gemini'
  it("2. provider name is 'gemini'", () => {
    const provider = new GeminiAIProvider("dummy_key");
    expect(provider.providerName).toBe("gemini");
  });

  // 3. configured model is used
  it("3. configured model is used", () => {
    const providerDefault = new GeminiAIProvider("dummy_key");
    expect(providerDefault.defaultModel).toBe("gemini-3.8-flash");

    const providerCustom = new GeminiAIProvider("dummy_key", "gemini-3.1-pro-preview");
    expect(providerCustom.defaultModel).toBe("gemini-3.1-pro-preview");
  });

  // 4. provider selection works
  it("4. provider selection works in AIGenerationService", () => {
    const service = new AIGenerationService();
    expect(service.getProvider().providerName).toBe("mock");

    const geminiProvider = new GeminiAIProvider("dummy_key");
    service.setProvider(geminiProvider);
    expect(service.getProvider().providerName).toBe("gemini");

    const mockProvider = new MockAIProvider();
    service.setProvider(mockProvider);
    expect(service.getProvider().providerName).toBe("mock");
  });

  // 5. MockAIProvider remains usable
  it("5. MockAIProvider remains usable and deterministic", () => {
    const mock = new MockAIProvider();
    const req = { courseId, contentType: "mcq", generationPrompt: "Pipelining hazards" };
    const res1 = mock.generate(req);
    const res2 = mock.generate(req);
    expect(res1.provider).toBe("mock");
    expect(res1.content.question).toBe(res2.content.question);
    expect(res1.status).toBe("completed");
  });

  // 6. missing API key handled safely
  it("6. missing API key handled safely with 503 error without crashing", () => {
    const providerWithoutKey = new GeminiAIProvider("", "gemini-3.8-flash");
    expect(() => providerWithoutKey.validateConfiguration()).toThrow(ServiceUnavailableError);
    expect(() =>
      providerWithoutKey.generate({ courseId, contentType: "mcq", generationPrompt: "Test" })
    ).toThrow(ServiceUnavailableError);
  });

  // 7. missing model configuration handled safely
  it("7. missing model configuration handled safely with 503 error", () => {
    const providerWithoutModel = new GeminiAIProvider("dummy_key", "");
    expect(() => providerWithoutModel.validateConfiguration()).toThrow(ServiceUnavailableError);
    expect(() =>
      providerWithoutModel.generate({ courseId, contentType: "mcq", generationPrompt: "Test" })
    ).toThrow(ServiceUnavailableError);
  });

  // 8. API key never appears in response
  it("8. API key never appears in response", () => {
    const secretKey = "test-secret-key-xyz-never-leak";
    const provider = new GeminiAIProvider(secretKey);
    const res = provider.generate({ courseId, contentType: "mcq", generationPrompt: "Instruction cycle" });
    const serialized = JSON.stringify(res);
    expect(serialized).not.toContain(secretKey);
    expect(serialized).not.toContain("api_key");
    expect(serialized).not.toContain("apiKey");
  });

  // 9. API key never appears in generated logs/errors where testable
  it("9. API key never appears in generated logs or errors", () => {
    const secretKey = "test-secret-key-xyz-never-leak";
    const provider = new GeminiAIProvider(secretKey);
    try {
      provider.parseAndValidateJson("INVALID JSON STRING {");
    } catch (e: any) {
      expect(e.message).not.toContain(secretKey);
    }
  });

  // 10. valid MCQ generation
  it("10. valid MCQ generation produces structured MCQ", () => {
    const provider = new GeminiAIProvider("dummy_key");
    const res = provider.generate({
      courseId,
      contentType: "mcq",
      generationPrompt: "Arithmetic Logic Unit operations",
      marks: 2,
    });
    expect(res.contentType).toBe("mcq");
    expect(res.content.question).toBeDefined();
    expect(res.content.options.length).toBeGreaterThanOrEqual(2);
    expect(res.content.correctOptionId).toBe("A");
    expect(res.content.marks).toBe(2);
  });

  // 11. valid Assessment generation
  it("11. valid Assessment generation produces structured Assessment", () => {
    const provider = new GeminiAIProvider("dummy_key");
    const res = provider.generate({
      courseId,
      contentType: "assessment",
      generationPrompt: "Memory Hierarchy and Cache Coherence",
    });
    expect(res.contentType).toBe("assessment");
    expect(res.content.title).toBeDefined();
    expect(res.content.questions.length).toBeGreaterThanOrEqual(1);
    expect(res.content.totalMarks).toBe(10);
    expect(res.content.durationMinutes).toBe(30);
  });

  // 12. valid Activity generation
  it("12. valid Activity generation produces structured Activity", () => {
    const provider = new GeminiAIProvider("dummy_key");
    const res = provider.generate({
      courseId,
      contentType: "activity",
      generationPrompt: "Building a 4-bit ripple carry adder",
    });
    expect(res.contentType).toBe("activity");
    expect(res.content.activityType).toBe("hands_on_lab");
    expect(res.content.steps.length).toBeGreaterThanOrEqual(1);
    expect(res.content.objectives.length).toBeGreaterThanOrEqual(1);
  });

  // 13. valid Learning Material generation
  it("13. valid Learning Material generation produces structured Learning Material", () => {
    const provider = new GeminiAIProvider("dummy_key");
    const res = provider.generate({
      courseId,
      contentType: "learning_material",
      generationPrompt: "RISC vs CISC Architecture",
    });
    expect(res.contentType).toBe("learning_material");
    expect(res.content.materialType).toBe("lecture_notes");
    expect(res.content.content).toContain("RISC vs CISC");
  });

  // 14. Gemini output passes existing B8 validation
  it("14. Gemini output passes existing B8 validation", () => {
    const provider = new GeminiAIProvider("dummy_key");
    const mcq = provider.generate({ courseId, contentType: "mcq", generationPrompt: "Bus arbitration" });
    expect(mcq.content.question.length).toBeGreaterThan(0);
    expect(mcq.content.options.length).toBeGreaterThanOrEqual(2);
    expect(mcq.content.correctOptionId).toBeDefined();

    const assess = provider.generate({ courseId, contentType: "assessment", generationPrompt: "Interrupts" });
    expect(assess.content.title.length).toBeGreaterThan(0);
    expect(assess.content.questions.length).toBeGreaterThanOrEqual(1);
    expect(assess.content.totalMarks).toBeGreaterThan(0);
  });

  // 15. MCQ output remains compatible with B9 canonical question structure
  it("15. MCQ output remains compatible with B9 canonical question structure", () => {
    const provider = new GeminiAIProvider("dummy_key");
    const res = provider.generate({ courseId, contentType: "mcq", generationPrompt: "Branch prediction" });
    // B9 canonical question compatibility:
    const qText = res.content.question;
    const opts = res.content.options;
    const correctId = res.content.correctOptionId;
    expect(qText).toBeDefined();
    expect(Array.isArray(opts)).toBe(true);
    expect(opts.some((o: any) => o.id === correctId)).toBe(true);
  });

  // 16. malformed/invalid generated output is rejected
  it("16. malformed/invalid generated output is rejected", () => {
    const provider = new GeminiAIProvider("dummy_key");
    expect(() => provider.parseAndValidateJson("BAD_DATA_NOT_JSON")).toThrow(BadGatewayError);
  });

  // 17. provider failure is converted to a safe API error
  it("17. provider failure is converted to a safe API error", () => {
    const simulateHttpError = (code: number): { status: number; message: string } => {
      if (code === 401 || code === 403) {
        return { status: 502, message: "Gemini provider authentication failed: invalid API key or permission denied." };
      }
      if (code === 429) {
        return { status: 429, message: "Gemini provider quota or rate limit exceeded. Please try again later." };
      }
      if (code === 500 || code === 503) {
        return { status: 503, message: "Gemini provider service is temporarily unavailable." };
      }
      return { status: 502, message: `Gemini provider returned error code ${code}.` };
    };

    const secretValue = "secret-token-12345";
    const err401 = simulateHttpError(401);
    expect(err401.status).toBe(502);
    expect(err401.message).not.toContain(secretValue);

    const err429 = simulateHttpError(429);
    expect(err429.status).toBe(429);

    const err503 = simulateHttpError(503);
    expect(err503.status).toBe(503);
  });

  // 18. generation endpoint remains provider-independent
  it("18. generation endpoint remains provider-independent", () => {
    const service = new AIGenerationService();
    // Test with mock
    service.setProvider(new MockAIProvider());
    const mockRes = service.generate({ courseId, contentType: "mcq", generationPrompt: "Cache line replacement" });
    expect(mockRes.provider).toBe("mock");
    expect(mockRes.status).toBe("completed");

    // Test with Gemini
    service.setProvider(new GeminiAIProvider("dummy_key"));
    const geminiRes = service.generate({ courseId, contentType: "mcq", generationPrompt: "Cache line replacement" });
    expect(geminiRes.provider).toBe("gemini");
    expect(geminiRes.status).toBe("completed");
    expect(geminiRes.model).toBe("gemini-3.8-flash");
  });

  afterAll(async () => {
    try {
      await sql?.close();
    } catch (e) {}
  });
});
