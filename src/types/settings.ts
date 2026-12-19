export type ThemeMode = 'light' | 'dark' | 'system';

export interface NotificationPreferences {
  emailNotifications: boolean;
  contentGenerationNotifications: boolean;
  assessmentNotifications: boolean;
  systemNotifications: boolean;
}

export type ContentDifficulty = 'easy' | 'medium' | 'hard';
export type QuestionStyle = 'bloom-aligned' | 'conceptual' | 'application-oriented' | 'analytical';
export type ContentLanguage = 'English' | 'Spanish' | 'French' | 'German' | 'Hindi';

export interface AcademicPreferences {
  defaultDifficulty: ContentDifficulty;
  defaultContentLanguage: ContentLanguage;
  defaultQuestionStyle: QuestionStyle;
  enableBloomTaxonomyTags: boolean;
  autoSaveDrafts: boolean;
}

export interface FacultySettings {
  theme: ThemeMode;
  notifications: NotificationPreferences;
  academic: AcademicPreferences;
}
