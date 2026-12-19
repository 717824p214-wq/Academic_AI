/**
 * Central API Endpoint Definitions
 * Ready for future backend connectivity in Modules 2-4.
 */

export const API_ENDPOINTS = {
  // Authentication & Verification
  AUTH_LOGIN: '/auth/login',
  AUTH_SIGNUP: '/auth/signup',
  AUTH_VERIFY: '/auth/verify',
  AUTH_LOGOUT: '/auth/logout',
  AUTH_REFRESH: '/auth/refresh',
  AUTH_FORGOT_PASSWORD: '/auth/forgot-password',
  AUTH_RESET_PASSWORD: '/auth/reset-password',

  // Faculty Profile
  FACULTY_PROFILE: '/faculty/me',
  FACULTY_UPDATE_PROFILE: '/faculty/me',
  FACULTY_CHANGE_PASSWORD: '/faculty/change-password',
  FACULTY_AVATAR: '/faculty/me/avatar',

  // Settings
  FACULTY_SETTINGS: '/faculty/settings',
  FACULTY_SETTINGS_RESET: '/faculty/settings/reset',

  // Notifications
  NOTIFICATIONS: '/notifications',
  NOTIFICATIONS_MARK_READ: (id: string) => `/notifications/${id}/read`,
  NOTIFICATIONS_MARK_ALL_READ: '/notifications/mark-all-read',
  NOTIFICATIONS_DELETE: (id: string) => `/notifications/${id}`,

  // Future Module 2-4 Endpoints (Established Architecture)
  COURSES: '/courses',
  COURSE_DETAIL: (id: string) => `/courses/${id}`,
  COURSE_UNITS: (courseId: string) => `/courses/${courseId}/units`,
  COURSE_OUTCOMES: (courseId: string) => `/courses/${courseId}/outcomes`,

  // Module 3 Content Generation & Management Endpoints (Architecture)
  CONTENT_GENERATE_MCQ: '/content/generate/mcq',
  CONTENT_GENERATE_ASSESSMENT: '/content/generate/assessment',
  CONTENT_GENERATE_ACTIVITY: '/content/generate/activity',
  CONTENT_GENERATE_MATERIAL: '/content/generate/material',
  CONTENT_LIST: '/content',
  CONTENT_CREATE: '/content',
  CONTENT_DETAIL: (id: string) => `/content/${id}`,
  CONTENT_UPDATE: (id: string) => `/content/${id}`,
  CONTENT_DELETE: (id: string) => `/content/${id}`,
  CONTENT_APPROVE: (id: string) => `/content/${id}/approve`,
  CONTENT_DUPLICATE: (id: string) => `/content/${id}/duplicate`,
  CONTENT_REGENERATE: (id: string) => `/content/${id}/regenerate`,
  CONTENT_CHECK_DUPLICATES: '/content/check-duplicates',
  CONTENT_VERIFY: (id: string) => `/content/${id}/verify`,

  HISTORY: '/history',
  SEARCH: '/search',
} as const;
