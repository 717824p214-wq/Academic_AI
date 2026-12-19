import { ContentType, GeneratedContent } from '../types/content';
import { storage } from '../utils/storage';
import { STORAGE_KEYS } from '../utils/constants';
import { INITIAL_MOCK_CONTENT } from '../data/mockContent';
import { INITIAL_DEMO_FACULTY } from '../data/mockFaculty';
import { activityService } from './activityService';
import { contentVersionService } from './contentVersionService';

class ContentService {
  private delay(ms: number = 100): Promise<void> {
    return new Promise(resolve => setTimeout(resolve, ms));
  }

  private getAllContentsFromStorage(): GeneratedContent[] {
    const data = storage.get<GeneratedContent[] | null>(STORAGE_KEYS.CONTENT, null);
    if (!data || data.length === 0) {
      storage.set(STORAGE_KEYS.CONTENT, INITIAL_MOCK_CONTENT);
      return INITIAL_MOCK_CONTENT;
    }
    return data;
  }

  private saveContentsToStorage(items: GeneratedContent[]): void {
    storage.set(STORAGE_KEYS.CONTENT, items);
  }

  /**
   * Retrieves all content items for a given faculty member (defaults to demo faculty).
   */
  async getContents(facultyId?: string): Promise<GeneratedContent[]> {
    await this.delay(60);
    const targetFacultyId = facultyId || INITIAL_DEMO_FACULTY.id;
    const all = this.getAllContentsFromStorage();
    return all.filter(c => !facultyId || c.facultyId === targetFacultyId);
  }

  /**
   * Retrieves a single content item by its ID.
   */
  async getContent(contentId: string, facultyId?: string): Promise<GeneratedContent> {
    await this.delay(50);
    const all = this.getAllContentsFromStorage();
    const found = all.find(c => c.id === contentId && (!facultyId || c.facultyId === facultyId));

    if (!found) {
      throw new Error(`Content item with ID "${contentId}" was not found.`);
    }

    return found;
  }

  /**
   * Creates a new generated content item and creates initial Version 1 snapshot.
   */
  async createContent(
    data: Omit<GeneratedContent, 'id' | 'createdAt' | 'updatedAt' | 'version'>
  ): Promise<GeneratedContent> {
    await this.delay(120);
    const all = this.getAllContentsFromStorage();
    const now = new Date().toISOString();

    const newContent: GeneratedContent = {
      ...data,
      id: `content_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`,
      createdAt: now,
      updatedAt: now,
      version: 1,
    };

    const updated = [newContent, ...all];
    this.saveContentsToStorage(updated);

    // Record initial Version 1 snapshot
    try {
      await contentVersionService.createVersion(
        newContent.id,
        newContent,
        newContent.status === 'draft' ? 'draft_saved' : 'generated',
        `Version 1: Initial creation of ${newContent.title}`
      );
    } catch (e) {
      console.warn('Could not record initial version snapshot:', e);
    }

    activityService.logActivity(
      `Generated ${newContent.contentType.toUpperCase()}: ${newContent.title}`,
      `New academic content created for ${newContent.courseCode} (${newContent.courseTitle}).`,
      'Content',
      `/content/${newContent.id}`,
      newContent.status
    );

    return newContent;
  }

  /**
   * Updates an existing content item and records a new version snapshot.
   */
  async updateContent(
    contentId: string,
    data: Partial<GeneratedContent>,
    changeSummary?: string
  ): Promise<GeneratedContent> {
    await this.delay(100);
    const all = this.getAllContentsFromStorage();
    const index = all.findIndex(c => c.id === contentId);

    if (index === -1) {
      throw new Error(`Content item with ID "${contentId}" does not exist.`);
    }

    const existing = all[index];
    const now = new Date().toISOString();

    const updatedItem: GeneratedContent = {
      ...existing,
      ...data,
      id: existing.id,
      updatedAt: now,
      version: (existing.version || 1) + 1,
    };

    all[index] = updatedItem;
    this.saveContentsToStorage(all);

    // Snapshot version update in version history
    try {
      await contentVersionService.createVersion(
        contentId,
        updatedItem,
        updatedItem.status === 'approved' && existing.status !== 'approved'
          ? 'approved'
          : updatedItem.status === 'draft' && existing.status !== 'draft'
          ? 'draft_saved'
          : 'edited',
        changeSummary || `Version ${updatedItem.version}: Content updated by faculty.`
      );
    } catch (e) {
      console.warn('Could not record updated version snapshot:', e);
    }

    activityService.logActivity(
      `Updated Content: ${updatedItem.title}`,
      `Modified ${updatedItem.contentType} revision v${updatedItem.version}.`,
      'Content',
      `/content/${updatedItem.id}`,
      updatedItem.status
    );

    return updatedItem;
  }

  /**
   * Deletes a content item by ID.
   */
  async deleteContent(contentId: string): Promise<void> {
    await this.delay(80);
    const all = this.getAllContentsFromStorage();
    const target = all.find(c => c.id === contentId);
    const filtered = all.filter(c => c.id !== contentId);

    this.saveContentsToStorage(filtered);

    if (target) {
      activityService.logActivity(
        `Deleted Content: ${target.title}`,
        `Removed ${target.contentType} for ${target.courseCode}.`,
        'Content',
        '/content'
      );
    }
  }

  /**
   * Duplicates an existing content record:
   * Creates a new ID, copies content and configuration, sets status to 'draft', updates timestamps.
   */
  async duplicateContent(contentId: string): Promise<GeneratedContent> {
    await this.delay(100);
    const original = await this.getContent(contentId);
    const now = new Date().toISOString();

    const duplicated: GeneratedContent = {
      ...original,
      id: `content_${Date.now()}_copy_${Math.random().toString(36).substring(2, 6)}`,
      title: `${original.title} — Copy`,
      status: 'draft',
      createdAt: now,
      updatedAt: now,
      version: 1,
    };

    const all = this.getAllContentsFromStorage();
    const updated = [duplicated, ...all];
    this.saveContentsToStorage(updated);

    // Record initial Version 1 snapshot for the duplicate
    try {
      await contentVersionService.createVersion(
        duplicated.id,
        duplicated,
        'duplicated',
        `Version 1: Cloned from ${original.title}`
      );
    } catch (e) {
      console.warn('Could not record duplicate version snapshot:', e);
    }

    activityService.logActivity(
      `Duplicated Content: ${duplicated.title}`,
      `Created draft clone of ${original.title}.`,
      'Content',
      `/content/${duplicated.id}`,
      'draft'
    );

    return duplicated;
  }

  /**
   * Approves a content item, setting status = 'approved'.
   */
  async approveContent(contentId: string): Promise<GeneratedContent> {
    await this.delay(80);
    return this.updateContent(contentId, { status: 'approved' }, 'Content approved and finalized for academic term.');
  }

  /**
   * Saves content as a draft (status = 'draft').
   */
  async saveDraft(
    contentId: string | null,
    data: Partial<GeneratedContent>
  ): Promise<GeneratedContent> {
    await this.delay(90);
    if (contentId) {
      return this.updateContent(contentId, { ...data, status: 'draft' }, 'Saved as editable draft.');
    } else {
      return this.createContent({
        facultyId: data.facultyId || INITIAL_DEMO_FACULTY.id,
        courseId: data.courseId || '',
        courseCode: data.courseCode || '',
        courseTitle: data.courseTitle || '',
        unitIds: data.unitIds,
        unitTitle: data.unitTitle,
        topicIds: data.topicIds,
        topicTitle: data.topicTitle,
        title: data.title || 'Untitled Academic Draft',
        contentType: data.contentType || 'mcq',
        status: 'draft',
        generationConfig: data.generationConfig || ({} as any),
        content: data.content || {},
      });
    }
  }

  /**
   * Restores a historical version of content.
   */
  async restoreVersion(contentId: string, versionId: string): Promise<GeneratedContent> {
    await this.delay(100);
    const current = await this.getContent(contentId);
    const { restoredContent } = await contentVersionService.restoreVersion(
      contentId,
      versionId,
      current
    );

    const all = this.getAllContentsFromStorage();
    const index = all.findIndex(c => c.id === contentId);
    if (index !== -1) {
      all[index] = restoredContent;
      this.saveContentsToStorage(all);
    }

    return restoredContent;
  }

  /**
   * Bulk deletion of multiple content items.
   */
  async bulkDelete(contentIds: string[]): Promise<void> {
    await this.delay(120);
    const idSet = new Set(contentIds);
    const all = this.getAllContentsFromStorage();
    const filtered = all.filter(c => !idSet.has(c.id));
    this.saveContentsToStorage(filtered);

    activityService.logActivity(
      `Bulk Deleted ${contentIds.length} Content Items`,
      `Removed selected items from content library.`,
      'Content',
      '/content'
    );
  }

  /**
   * Bulk approval of multiple content items.
   */
  async bulkApprove(contentIds: string[]): Promise<void> {
    await this.delay(120);
    const idSet = new Set(contentIds);
    const all = this.getAllContentsFromStorage();
    const now = new Date().toISOString();

    const updated = all.map(c => {
      if (idSet.has(c.id)) {
        return {
          ...c,
          status: 'approved' as const,
          updatedAt: now,
          version: (c.version || 1) + 1,
        };
      }
      return c;
    });

    this.saveContentsToStorage(updated);

    activityService.logActivity(
      `Bulk Approved ${contentIds.length} Content Items`,
      `Marked selected content items as approved.`,
      'Content',
      '/content',
      'approved'
    );
  }

  /**
   * Bulk status change to draft.
   */
  async bulkSaveDraft(contentIds: string[]): Promise<void> {
    await this.delay(120);
    const idSet = new Set(contentIds);
    const all = this.getAllContentsFromStorage();
    const now = new Date().toISOString();

    const updated = all.map(c => {
      if (idSet.has(c.id)) {
        return {
          ...c,
          status: 'draft' as const,
          updatedAt: now,
        };
      }
      return c;
    });

    this.saveContentsToStorage(updated);
  }

  /**
   * Gets contents filtered by course ID.
   */
  async getContentsByCourse(courseId: string): Promise<GeneratedContent[]> {
    await this.delay(50);
    const all = this.getAllContentsFromStorage();
    return all.filter(c => c.courseId === courseId);
  }

  /**
   * Gets contents filtered by content type.
   */
  async getContentsByType(type: ContentType): Promise<GeneratedContent[]> {
    await this.delay(50);
    const all = this.getAllContentsFromStorage();
    return all.filter(c => c.contentType === type);
  }

  /**
   * Synchronous helper for statistics calculation.
   */
  getStats(facultyId?: string) {
    const targetFacultyId = facultyId || INITIAL_DEMO_FACULTY.id;
    const all = this.getAllContentsFromStorage().filter(
      c => !facultyId || c.facultyId === targetFacultyId
    );

    return {
      total: all.length,
      approved: all.filter(c => c.status === 'approved').length,
      drafts: all.filter(c => c.status === 'draft').length,
      generated: all.filter(c => c.status === 'generated').length,
      mcqs: all.filter(c => c.contentType === 'mcq').length,
      assessments: all.filter(c => c.contentType === 'assessment').length,
      activities: all.filter(c => c.contentType === 'activity').length,
      materials: all.filter(c => c.contentType === 'learning-material').length,
    };
  }
}

export const contentService = new ContentService();
