import React, {
  createContext,
  useContext,
  useState,
  useEffect,
  useCallback,
  useMemo,
} from 'react';
import { ContentType, GeneratedContent } from '../types/content';
import { contentService } from '../services/contentService';
import { useAuth } from './AuthContext';
import { useNotifications } from './NotificationContext';
import { useToast } from './ToastContext';

interface ContentStats {
  total: number;
  approved: number;
  drafts: number;
  generated: number;
  mcqs: number;
  assessments: number;
  activities: number;
  materials: number;
}

interface ContentContextValue {
  contents: GeneratedContent[];
  isLoading: boolean;
  error: string | null;
  stats: ContentStats;
  refreshContents: () => Promise<void>;
  getContentById: (id: string) => GeneratedContent | undefined;
  createContent: (
    data: Omit<GeneratedContent, 'id' | 'createdAt' | 'updatedAt' | 'version'>
  ) => Promise<GeneratedContent>;
  updateContent: (
    contentId: string,
    data: Partial<GeneratedContent>
  ) => Promise<GeneratedContent>;
  deleteContent: (contentId: string) => Promise<void>;
  duplicateContent: (contentId: string) => Promise<GeneratedContent>;
  approveContent: (contentId: string) => Promise<GeneratedContent>;
  saveDraft: (
    contentId: string | null,
    data: Partial<GeneratedContent>
  ) => Promise<GeneratedContent>;
  getContentsByCourse: (courseId: string) => GeneratedContent[];
  getContentsByType: (type: ContentType) => GeneratedContent[];
}

const ContentContext = createContext<ContentContextValue | undefined>(undefined);

export const ContentProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { user } = useAuth();
  const { addNotification } = useNotifications();
  const { success, error: toastError } = useToast();

  const [contents, setContents] = useState<GeneratedContent[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadContents = useCallback(async () => {
    setIsLoading(true);
    setError(null);
    try {
      const data = await contentService.getContents(user?.id);
      setContents(data);
    } catch (err: any) {
      setError(err.message || 'Failed to load content library.');
    } finally {
      setIsLoading(false);
    }
  }, [user?.id]);

  useEffect(() => {
    loadContents();
  }, [loadContents]);

  const getContentById = useCallback(
    (id: string): GeneratedContent | undefined => {
      return contents.find(c => c.id === id);
    },
    [contents]
  );

  const stats = useMemo<ContentStats>(() => {
    return {
      total: contents.length,
      approved: contents.filter(c => c.status === 'approved').length,
      drafts: contents.filter(c => c.status === 'draft').length,
      generated: contents.filter(c => c.status === 'generated').length,
      mcqs: contents.filter(c => c.contentType === 'mcq').length,
      assessments: contents.filter(c => c.contentType === 'assessment').length,
      activities: contents.filter(c => c.contentType === 'activity').length,
      materials: contents.filter(c => c.contentType === 'learning-material').length,
    };
  }, [contents]);

  const createContent = useCallback(
    async (
      data: Omit<GeneratedContent, 'id' | 'createdAt' | 'updatedAt' | 'version'>
    ): Promise<GeneratedContent> => {
      try {
        const created = await contentService.createContent(data);
        setContents(prev => [created, ...prev]);

        addNotification(
          'Content Generated',
          `Successfully generated ${created.contentType.toUpperCase()} for ${created.courseCode}.`,
          'success',
          `/content/${created.id}`
        );

        return created;
      } catch (err: any) {
        toastError(err.message || 'Failed to create content.', 'Generation Error');
        throw err;
      }
    },
    [addNotification, toastError]
  );

  const updateContent = useCallback(
    async (
      contentId: string,
      data: Partial<GeneratedContent>
    ): Promise<GeneratedContent> => {
      try {
        const updated = await contentService.updateContent(contentId, data);
        setContents(prev => prev.map(c => (c.id === contentId ? updated : c)));
        return updated;
      } catch (err: any) {
        toastError(err.message || 'Failed to update content.', 'Update Error');
        throw err;
      }
    },
    [toastError]
  );

  const deleteContent = useCallback(
    async (contentId: string): Promise<void> => {
      try {
        await contentService.deleteContent(contentId);
        setContents(prev => prev.filter(c => c.id !== contentId));
        success('Content item removed from library.', 'Content Deleted');
      } catch (err: any) {
        toastError(err.message || 'Failed to delete content.', 'Delete Error');
        throw err;
      }
    },
    [success, toastError]
  );

  const duplicateContent = useCallback(
    async (contentId: string): Promise<GeneratedContent> => {
      try {
        const cloned = await contentService.duplicateContent(contentId);
        setContents(prev => [cloned, ...prev]);
        success(`Created duplicate draft "${cloned.title}".`, 'Duplicated');
        return cloned;
      } catch (err: any) {
        toastError(err.message || 'Failed to duplicate content.', 'Duplication Error');
        throw err;
      }
    },
    [success, toastError]
  );

  const approveContent = useCallback(
    async (contentId: string): Promise<GeneratedContent> => {
      try {
        const approved = await contentService.approveContent(contentId);
        setContents(prev => prev.map(c => (c.id === contentId ? approved : c)));

        addNotification(
          'Content Approved',
          `Content item "${approved.title}" was marked as approved.`,
          'success',
          `/content/${approved.id}`
        );

        success('Content has been approved and finalized.', 'Approved');
        return approved;
      } catch (err: any) {
        toastError(err.message || 'Failed to approve content.', 'Approval Error');
        throw err;
      }
    },
    [addNotification, success, toastError]
  );

  const saveDraft = useCallback(
    async (
      contentId: string | null,
      data: Partial<GeneratedContent>
    ): Promise<GeneratedContent> => {
      try {
        const draft = await contentService.saveDraft(contentId, data);
        setContents(prev => {
          if (contentId && prev.some(c => c.id === contentId)) {
            return prev.map(c => (c.id === contentId ? draft : c));
          }
          return [draft, ...prev];
        });

        addNotification(
          'Draft Saved',
          `Draft "${draft.title}" saved to your workspace.`,
          'info',
          `/content/${draft.id}`
        );

        success('Draft saved successfully.', 'Draft Saved');
        return draft;
      } catch (err: any) {
        toastError(err.message || 'Failed to save draft.', 'Error');
        throw err;
      }
    },
    [addNotification, success, toastError]
  );

  const getContentsByCourse = useCallback(
    (courseId: string) => {
      return contents.filter(c => c.courseId === courseId);
    },
    [contents]
  );

  const getContentsByType = useCallback(
    (type: ContentType) => {
      return contents.filter(c => c.contentType === type);
    },
    [contents]
  );

  const value = useMemo(
    () => ({
      contents,
      isLoading,
      error,
      stats,
      refreshContents: loadContents,
      getContentById,
      createContent,
      updateContent,
      deleteContent,
      duplicateContent,
      approveContent,
      saveDraft,
      getContentsByCourse,
      getContentsByType,
    }),
    [
      contents,
      isLoading,
      error,
      stats,
      loadContents,
      getContentById,
      createContent,
      updateContent,
      deleteContent,
      duplicateContent,
      approveContent,
      saveDraft,
      getContentsByCourse,
      getContentsByType,
    ]
  );

  return <ContentContext.Provider value={value}>{children}</ContentContext.Provider>;
};

export const useContent = (): ContentContextValue => {
  const context = useContext(ContentContext);
  if (!context) {
    throw new Error('useContent must be used within a ContentProvider');
  }
  return context;
};
