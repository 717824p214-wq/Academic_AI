import { DuplicateWarning, GeneratedContent } from '../types/content';

export class DuplicateDetectionService {
  /**
   * Normalizes text by removing non-alphanumeric characters, extra whitespace, and lowercasing.
   */
  normalizeText(text: string): string {
    if (!text) return '';
    return text
      .toLowerCase()
      .replace(/[^\w\s]/gi, ' ')
      .replace(/\s+/g, ' ')
      .trim();
  }

  /**
   * Calculates similarity between two text strings using Jaccard word n-gram & token overlap.
   * Returns a score between 0.0 (completely distinct) and 1.0 (identical).
   */
  calculateSimilarity(textA: string, textB: string): number {
    const normA = this.normalizeText(textA);
    const normB = this.normalizeText(textB);

    if (!normA || !normB) return 0;
    if (normA === normB) return 1.0;

    const tokensA = new Set(normA.split(' ').filter(t => t.length > 2));
    const tokensB = new Set(normB.split(' ').filter(t => t.length > 2));

    if (tokensA.size === 0 || tokensB.size === 0) return 0;

    let intersectionCount = 0;
    tokensA.forEach(token => {
      if (tokensB.has(token)) {
        intersectionCount++;
      }
    });

    const unionCount = new Set([...tokensA, ...tokensB]).size;
    const tokenSimilarity = intersectionCount / unionCount;

    // Also check bigram overlap for structural phrasing similarity
    const getBigrams = (str: string) => {
      const words = str.split(' ');
      const bigrams = new Set<string>();
      for (let i = 0; i < words.length - 1; i++) {
        bigrams.add(`${words[i]}_${words[i + 1]}`);
      }
      return bigrams;
    };

    const bigramsA = getBigrams(normA);
    const bigramsB = getBigrams(normB);

    let bigramOverlap = 0;
    if (bigramsA.size > 0 && bigramsB.size > 0) {
      bigramsA.forEach(bg => {
        if (bigramsB.has(bg)) bigramOverlap++;
      });
      const bigramUnion = new Set([...bigramsA, ...bigramsB]).size;
      const bigramSim = bigramOverlap / bigramUnion;
      // Weighted combination
      return Number((tokenSimilarity * 0.5 + bigramSim * 0.5).toFixed(2));
    }

    return Number(tokenSimilarity.toFixed(2));
  }

  /**
   * Finds duplicate/similar questions within the currently generated question set.
   */
  findInternalDuplicates(
    questions: Array<{ id?: string; question: string }>,
    threshold = 0.65
  ): DuplicateWarning[] {
    const warnings: DuplicateWarning[] = [];

    for (let i = 0; i < questions.length; i++) {
      for (let j = i + 1; j < questions.length; j++) {
        const qA = questions[i].question;
        const qB = questions[j].question;
        const score = this.calculateSimilarity(qA, qB);

        if (score >= threshold) {
          warnings.push({
            type: 'internal',
            questionIndex: j,
            questionText: qB,
            similarToText: qA,
            similarityScore: Math.round(score * 100),
            details: `Question ${j + 1} appears ${Math.round(score * 100)}% similar to Question ${i + 1} in this set.`,
          });
        }
      }
    }

    return warnings;
  }

  /**
   * Compares new questions against previously saved content in the faculty/course repository.
   */
  findHistoricalDuplicates(
    newQuestions: Array<{ id?: string; question: string }>,
    historicalContent: GeneratedContent[],
    courseId?: string,
    threshold = 0.65
  ): DuplicateWarning[] {
    const warnings: DuplicateWarning[] = [];
    const relevantHistory = courseId
      ? historicalContent.filter(c => c.courseId === courseId)
      : historicalContent;

    newQuestions.forEach((curr, currIdx) => {
      for (const historyItem of relevantHistory) {
        const historyQuestions: Array<{ question: string }> = [
          ...(historyItem.content.questions || []),
          ...(historyItem.content.assessmentQuestions || []),
        ];

        for (const prev of historyQuestions) {
          const score = this.calculateSimilarity(curr.question, prev.question);
          if (score >= threshold) {
            warnings.push({
              type: 'historical',
              questionIndex: currIdx,
              questionText: curr.question,
              similarToText: prev.question,
              similarityScore: Math.round(score * 100),
              details: `Matches previously generated question in "${historyItem.title}" (${historyItem.courseCode}).`,
              historicalRecordId: historyItem.id,
              historicalCourseCode: historyItem.courseCode,
              historicalDate: historyItem.createdAt,
            });
            break; // Record one top historical match per question
          }
        }
      }
    });

    return warnings;
  }
}

export const duplicateDetectionService = new DuplicateDetectionService();
