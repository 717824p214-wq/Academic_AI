import {
  ContentHistoryAction,
  ContentVersion,
  GeneratedContent,
} from '../types/content';
import { storage } from '../utils/storage';
import { STORAGE_KEYS } from '../utils/constants';
import { INITIAL_DEMO_FACULTY } from '../data/mockFaculty';
import { INITIAL_MOCK_CONTENT } from '../data/mockContent';
import { activityService } from './activityService';

// Initial seed versions for the default mock contents
const INITIAL_MOCK_VERSIONS: ContentVersion[] = [
  // CS301 MCQ Bank versions
  {
    id: 'ver_cs301_mcq_v1',
    contentId: 'cnt_cs301_mcq_bank',
    versionNumber: 1,
    facultyId: INITIAL_DEMO_FACULTY.id,
    createdAt: '2026-09-20T10:30:00Z',
    action: 'generated',
    status: 'generated',
    changeSummary: 'Initial automated generation of 5 MCQs on Three-Schema Architecture & ACID Properties.',
    authorName: INITIAL_DEMO_FACULTY.fullName,
    contentSnapshot: INITIAL_MOCK_CONTENT[0].content,
    generationConfigSnapshot: INITIAL_MOCK_CONTENT[0].generationConfig,
  },
  {
    id: 'ver_cs301_mcq_v2',
    contentId: 'cnt_cs301_mcq_bank',
    versionNumber: 2,
    facultyId: INITIAL_DEMO_FACULTY.id,
    createdAt: '2026-09-22T14:15:00Z',
    action: 'approved',
    status: 'approved',
    changeSummary: 'Reviewed distractors, verified B+ Tree range scan explanation, and approved for mid-term quiz.',
    authorName: INITIAL_DEMO_FACULTY.fullName,
    contentSnapshot: INITIAL_MOCK_CONTENT[0].content,
    generationConfigSnapshot: INITIAL_MOCK_CONTENT[0].generationConfig,
  },
  // CS301 Midterm Assessment versions
  {
    id: 'ver_cs301_asmt_v1',
    contentId: 'cnt_cs301_midterm_asmt',
    versionNumber: 1,
    facultyId: INITIAL_DEMO_FACULTY.id,
    createdAt: '2026-09-18T09:00:00Z',
    action: 'generated',
    status: 'generated',
    changeSummary: 'Synthesized 4 assessment questions (Short, Problem, Long, Case) with 25 total marks.',
    authorName: INITIAL_DEMO_FACULTY.fullName,
    contentSnapshot: INITIAL_MOCK_CONTENT[1].content,
    generationConfigSnapshot: INITIAL_MOCK_CONTENT[1].generationConfig,
  },
  // CS301 Lab Activity versions
  {
    id: 'ver_cs301_act_v1',
    contentId: 'cnt_cs301_lab_act',
    versionNumber: 1,
    facultyId: INITIAL_DEMO_FACULTY.id,
    createdAt: '2026-09-23T15:40:00Z',
    action: 'generated',
    status: 'generated',
    changeSummary: 'Generated collaborative SQL lab plan with 4-phase student workflow and rubric.',
    authorName: INITIAL_DEMO_FACULTY.fullName,
    contentSnapshot: INITIAL_MOCK_CONTENT[2].content,
    generationConfigSnapshot: INITIAL_MOCK_CONTENT[2].generationConfig,
  },
  // CS301 Notes Draft versions
  {
    id: 'ver_cs301_notes_v1',
    contentId: 'cnt_cs301_notes_draft',
    versionNumber: 1,
    facultyId: INITIAL_DEMO_FACULTY.id,
    createdAt: '2026-09-24T08:15:00Z',
    action: 'draft_saved',
    status: 'draft',
    changeSummary: 'Initial outline draft covering 4 core sections on Schema Refinement and BCNF.',
    authorName: INITIAL_DEMO_FACULTY.fullName,
    contentSnapshot: INITIAL_MOCK_CONTENT[3].content,
    generationConfigSnapshot: INITIAL_MOCK_CONTENT[3].generationConfig,
  },
];

class ContentVersionService {
  private delay(ms: number = 80): Promise<void> {
    return new Promise(resolve => setTimeout(resolve, ms));
  }

  private getAllVersionsFromStorage(): ContentVersion[] {
    const list = storage.get<ContentVersion[] | null>(STORAGE_KEYS.CONTENT_VERSIONS, null);
    if (!list || list.length === 0) {
      storage.set(STORAGE_KEYS.CONTENT_VERSIONS, INITIAL_MOCK_VERSIONS);
      return INITIAL_MOCK_VERSIONS;
    }
    return list;
  }

  private saveVersionsToStorage(versions: ContentVersion[]): void {
    storage.set(STORAGE_KEYS.CONTENT_VERSIONS, versions);
  }

  /**
   * Retrieves all saved version history records for a specific content item.
   * Sorted descending by version number (latest first).
   */
  async getVersions(contentId: string): Promise<ContentVersion[]> {
    await this.delay(60);
    const all = this.getAllVersionsFromStorage();
    return all
      .filter(v => v.contentId === contentId)
      .sort((a, b) => b.versionNumber - a.versionNumber);
  }

  /**
   * Retrieves a single version by contentId and versionId.
   */
  async getVersion(contentId: string, versionId: string): Promise<ContentVersion | undefined> {
    await this.delay(50);
    const all = this.getAllVersionsFromStorage();
    return all.find(v => v.contentId === contentId && (v.id === versionId || String(v.versionNumber) === versionId));
  }

  /**
   * Creates a new version snapshot for a content item.
   */
  async createVersion(
    contentId: string,
    contentData: GeneratedContent,
    action: ContentHistoryAction,
    changeSummary?: string
  ): Promise<ContentVersion> {
    await this.delay(80);
    const all = this.getAllVersionsFromStorage();
    const existingForContent = all.filter(v => v.contentId === contentId);
    const nextNumber =
      existingForContent.length > 0
        ? Math.max(...existingForContent.map(v => v.versionNumber)) + 1
        : contentData.version || 1;

    const summaryText =
      changeSummary ||
      (action === 'approved'
        ? `Version ${nextNumber}: Content finalized and approved.`
        : action === 'restored'
        ? `Version ${nextNumber}: Restored from a historical snapshot.`
        : action === 'edited'
        ? `Version ${nextNumber}: Content modified by faculty.`
        : action === 'regenerated'
        ? `Version ${nextNumber}: Regenerated questions with updated parameters.`
        : action === 'draft_saved'
        ? `Version ${nextNumber}: Saved as draft in workspace.`
        : `Version ${nextNumber}: Generated initial content.`);

    const newVersion: ContentVersion = {
      id: `ver_${contentId}_v${nextNumber}_${Date.now()}`,
      contentId,
      versionNumber: nextNumber,
      facultyId: contentData.facultyId || INITIAL_DEMO_FACULTY.id,
      createdAt: new Date().toISOString(),
      action,
      status: contentData.status,
      changeSummary: summaryText,
      authorName: INITIAL_DEMO_FACULTY.fullName,
      contentSnapshot: JSON.parse(JSON.stringify(contentData.content)),
      generationConfigSnapshot: contentData.generationConfig
        ? JSON.parse(JSON.stringify(contentData.generationConfig))
        : undefined,
    };

    const updated = [newVersion, ...all];
    this.saveVersionsToStorage(updated);

    activityService.logActivity(
      `Content Version ${nextNumber} Recorded`,
      `${contentData.title} (${action})`,
      'Content',
      `/content/${contentId}/history`,
      contentData.status
    );

    return newVersion;
  }

  /**
   * Restores a historical version by creating a brand new version snapshot
   * whose content mirrors the target historical version.
   */
  async restoreVersion(
    contentId: string,
    versionId: string,
    currentContent: GeneratedContent
  ): Promise<{ restoredContent: GeneratedContent; newVersion: ContentVersion }> {
    await this.delay(100);
    const targetVersion = await this.getVersion(contentId, versionId);
    if (!targetVersion) {
      throw new Error(`Version "${versionId}" does not exist for content "${contentId}".`);
    }

    const now = new Date().toISOString();
    const restoredContent: GeneratedContent = {
      ...currentContent,
      content: JSON.parse(JSON.stringify(targetVersion.contentSnapshot)),
      generationConfig: targetVersion.generationConfigSnapshot
        ? JSON.parse(JSON.stringify(targetVersion.generationConfigSnapshot))
        : currentContent.generationConfig,
      updatedAt: now,
      version: (currentContent.version || 1) + 1,
    };

    const newVersion = await this.createVersion(
      contentId,
      restoredContent,
      'restored',
      `Restored state from historical Version ${targetVersion.versionNumber} (created on ${new Date(
        targetVersion.createdAt
      ).toLocaleDateString()}).`
    );

    return { restoredContent, newVersion };
  }

  /**
   * Compares two versions and computes field-level differences.
   */
  async compareVersions(
    contentId: string,
    versionAId: string,
    versionBId: string
  ): Promise<{
    versionA: ContentVersion;
    versionB: ContentVersion;
    differences: Array<{
      field: string;
      label: string;
      valueA: string | number | undefined;
      valueB: string | number | undefined;
      isDifferent: boolean;
    }>;
    itemComparisons: Array<{
      identifier: string;
      title: string;
      detailsA: string;
      detailsB: string;
      hasChanged: boolean;
    }>;
  }> {
    await this.delay(80);
    const verA = await this.getVersion(contentId, versionAId);
    const verB = await this.getVersion(contentId, versionBId);

    if (!verA || !verB) {
      throw new Error('One or both versions could not be found for comparison.');
    }

    const differences: Array<{
      field: string;
      label: string;
      valueA: string | number | undefined;
      valueB: string | number | undefined;
      isDifferent: boolean;
    }> = [
      {
        field: 'status',
        label: 'Lifecycle Status',
        valueA: verA.status,
        valueB: verB.status,
        isDifferent: verA.status !== verB.status,
      },
      {
        field: 'action',
        label: 'Trigger Action',
        valueA: verA.action,
        valueB: verB.action,
        isDifferent: verA.action !== verB.action,
      },
    ];

    const itemComparisons: Array<{
      identifier: string;
      title: string;
      detailsA: string;
      detailsB: string;
      hasChanged: boolean;
    }> = [];

    // MCQ comparisons
    if (verA.contentSnapshot.questions || verB.contentSnapshot.questions) {
      const qA = verA.contentSnapshot.questions || [];
      const qB = verB.contentSnapshot.questions || [];
      const maxLen = Math.max(qA.length, qB.length);

      differences.push({
        field: 'questionCount',
        label: 'Total Questions',
        valueA: qA.length,
        valueB: qB.length,
        isDifferent: qA.length !== qB.length,
      });

      for (let i = 0; i < maxLen; i++) {
        const itemA = qA[i];
        const itemB = qB[i];

        const textA = itemA ? `${itemA.question} [Ans: Option ${String.fromCharCode(65 + itemA.correctAnswer)}] (${itemA.difficulty}, ${itemA.bloomLevel})` : '(Not present in this version)';
        const textB = itemB ? `${itemB.question} [Ans: Option ${String.fromCharCode(65 + itemB.correctAnswer)}] (${itemB.difficulty}, ${itemB.bloomLevel})` : '(Not present in this version)';

        const hasChanged = !itemA || !itemB || itemA.question !== itemB.question || itemA.correctAnswer !== itemB.correctAnswer;

        itemComparisons.push({
          identifier: `Q${i + 1}`,
          title: `Question #${i + 1}`,
          detailsA: textA,
          detailsB: textB,
          hasChanged,
        });
      }
    }

    // Assessment comparisons
    if (verA.contentSnapshot.assessmentQuestions || verB.contentSnapshot.assessmentQuestions) {
      const qA = verA.contentSnapshot.assessmentQuestions || [];
      const qB = verB.contentSnapshot.assessmentQuestions || [];
      const maxLen = Math.max(qA.length, qB.length);

      const marksA = qA.reduce((s, q) => s + (q.marks || 1), 0);
      const marksB = qB.reduce((s, q) => s + (q.marks || 1), 0);

      differences.push({
        field: 'totalMarks',
        label: 'Total Marks',
        valueA: marksA,
        valueB: marksB,
        isDifferent: marksA !== marksB,
      });

      for (let i = 0; i < maxLen; i++) {
        const itemA = qA[i];
        const itemB = qB[i];

        const textA = itemA ? `${itemA.question} [${itemA.marks} Marks, ${itemA.type}]` : '(Not present)';
        const textB = itemB ? `${itemB.question} [${itemB.marks} Marks, ${itemB.type}]` : '(Not present)';

        itemComparisons.push({
          identifier: `Item ${i + 1}`,
          title: `Assessment Item #${i + 1}`,
          detailsA: textA,
          detailsB: textB,
          hasChanged: !itemA || !itemB || itemA.question !== itemB.question || itemA.marks !== itemB.marks,
        });
      }
    }

    // Activity comparisons
    if (verA.contentSnapshot.activity || verB.contentSnapshot.activity) {
      const actA = verA.contentSnapshot.activity;
      const actB = verB.contentSnapshot.activity;

      differences.push({
        field: 'duration',
        label: 'Allocated Duration',
        valueA: actA?.duration,
        valueB: actB?.duration,
        isDifferent: actA?.duration !== actB?.duration,
      });

      itemComparisons.push({
        identifier: 'Objective',
        title: 'Learning Objective',
        detailsA: actA?.learningObjective || '',
        detailsB: actB?.learningObjective || '',
        hasChanged: actA?.learningObjective !== actB?.learningObjective,
      });

      itemComparisons.push({
        identifier: 'Instructions',
        title: 'Faculty Instructions',
        detailsA: actA?.facultyInstructions?.join('\n') || '',
        detailsB: actB?.facultyInstructions?.join('\n') || '',
        hasChanged: JSON.stringify(actA?.facultyInstructions) !== JSON.stringify(actB?.facultyInstructions),
      });
    }

    // Learning Material comparisons
    if (verA.contentSnapshot.material || verB.contentSnapshot.material) {
      const matA = verA.contentSnapshot.material;
      const matB = verB.contentSnapshot.material;

      const secA = matA?.sections || [];
      const secB = matB?.sections || [];
      const maxSec = Math.max(secA.length, secB.length);

      differences.push({
        field: 'sectionCount',
        label: 'Section Count',
        valueA: secA.length,
        valueB: secB.length,
        isDifferent: secA.length !== secB.length,
      });

      for (let i = 0; i < maxSec; i++) {
        const sA = secA[i];
        const sB = secB[i];

        itemComparisons.push({
          identifier: `Sec ${i + 1}`,
          title: sB?.title || sA?.title || `Section ${i + 1}`,
          detailsA: sA ? sA.content : '(Section absent in version)',
          detailsB: sB ? sB.content : '(Section absent in version)',
          hasChanged: !sA || !sB || sA.content !== sB.content,
        });
      }
    }

    return {
      versionA: verA,
      versionB: verB,
      differences,
      itemComparisons,
    };
  }
}

export const contentVersionService = new ContentVersionService();
