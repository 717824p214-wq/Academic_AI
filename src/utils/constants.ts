export const APP_CONFIG = {
  NAME: 'EduGen Faculty',
  SUBTITLE: 'AI-Powered Academic Content & Assessment Platform',
  TAGLINE: 'Enterprise academic workspace for faculty members, course coordinators, and department heads.',
  VERSION: '1.0.0-module1',
  COPYRIGHT_YEAR: '2026',
};

export const STORAGE_KEYS = {
  AUTH: 'edugen_auth',
  FACULTY: 'edugen_faculty',
  SETTINGS: 'edugen_settings',
  NOTIFICATIONS: 'edugen_notifications',
  THEME: 'edugen_theme',
  COURSES: 'edugen_courses',
  COURSE_VIEW_PREF: 'edugen_course_view_pref',
  ACTIVITIES: 'edugen_activities',
  CONTENT: 'edugen_content',
  CONTENT_VERSIONS: 'edugen_content_versions',
} as const;

export const DEFAULT_SETTINGS = {
  theme: 'light' as const,
  notifications: {
    emailNotifications: true,
    contentGenerationNotifications: true,
    assessmentNotifications: true,
    systemNotifications: true,
  },
  academic: {
    defaultDifficulty: 'medium' as const,
    defaultContentLanguage: 'English' as const,
    defaultQuestionStyle: 'bloom-aligned' as const,
    enableBloomTaxonomyTags: true,
    autoSaveDrafts: true,
  },
};
