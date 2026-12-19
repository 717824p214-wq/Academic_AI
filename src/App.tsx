import React from 'react';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { ToastProvider } from './context/ToastContext';
import { AuthProvider } from './context/AuthContext';
import { SettingsProvider } from './context/SettingsContext';
import { NotificationProvider } from './context/NotificationContext';
import { CourseProvider } from './context/CourseContext';
import { ContentProvider } from './context/ContentContext';
import { ErrorBoundary } from './components/feedback/ErrorBoundary';
import { ProtectedRoute } from './routes/ProtectedRoute';

// Layouts
import { AuthLayout } from './layouts/AuthLayout';
import { FacultyLayout } from './layouts/FacultyLayout';

// Auth Pages (Module 1)
import { LoginPage } from './pages/auth/LoginPage';
import { SignupPage } from './pages/auth/SignupPage';
import { VerificationPage } from './pages/auth/VerificationPage';
import { ForgotPasswordPage } from './pages/auth/ForgotPasswordPage';

// Faculty Pages (Module 1 & 2)
import { DashboardPage } from './pages/dashboard/DashboardPage';
import { ProfilePage } from './pages/profile/ProfilePage';
import { SettingsPage } from './pages/settings/SettingsPage';

// Course Management Pages (Module 2)
import { CoursesPage } from './pages/courses/CoursesPage';
import { CourseDetailPage } from './pages/courses/CourseDetailPage';
import { CourseFormPage } from './pages/courses/CourseFormPage';

// Academic Content Generation Pages (Module 3)
import { ContentPage } from './pages/content/ContentPage';
import { ContentCreatePage } from './pages/content/ContentCreatePage';
import { MCQGenerationPage } from './pages/content/MCQGenerationPage';
import { AssessmentGenerationPage } from './pages/content/AssessmentGenerationPage';
import { ActivityGenerationPage } from './pages/content/ActivityGenerationPage';
import { LearningMaterialGenerationPage } from './pages/content/LearningMaterialGenerationPage';
import { ContentDetailPage } from './pages/content/ContentDetailPage';
import { ContentEditPage } from './pages/content/ContentEditPage';

// System & Future Module Pages
import { ComingSoonPage } from './pages/system/ComingSoonPage';
import { NotFoundPage } from './pages/system/NotFoundPage';
import { UnauthorizedPage } from './pages/system/UnauthorizedPage';

export default function App() {
  return (
    <ErrorBoundary>
      <BrowserRouter>
        <ToastProvider>
          <AuthProvider>
            <SettingsProvider>
              <NotificationProvider>
                <CourseProvider>
                  <ContentProvider>
                    <Routes>
                      {/* Root redirect */}
                      <Route path="/" element={<Navigate to="/dashboard" replace />} />

                      {/* Public Authentication Routes */}
                      <Route element={<AuthLayout />}>
                        <Route path="/login" element={<LoginPage />} />
                        <Route path="/signup" element={<SignupPage />} />
                        <Route path="/forgot-password" element={<ForgotPasswordPage />} />
                        <Route path="/verify" element={<VerificationPage />} />
                      </Route>

                      {/* Protected Faculty Workspace Routes */}
                      <Route
                        element={
                          <ProtectedRoute requireVerification={true}>
                            <FacultyLayout />
                          </ProtectedRoute>
                        }
                      >
                        {/* Dashboard, Profile, Settings (Module 1) */}
                        <Route path="/dashboard" element={<DashboardPage />} />
                        <Route path="/profile" element={<ProfilePage />} />
                        <Route path="/settings" element={<SettingsPage />} />

                        {/* Course Management Routes (Module 2) */}
                        <Route path="/courses" element={<CoursesPage />} />
                        <Route path="/courses/new" element={<CourseFormPage />} />
                        <Route path="/courses/:courseId" element={<CourseDetailPage />} />
                        <Route path="/courses/:courseId/edit" element={<CourseFormPage />} />

                        {/* Academic Content Generation Routes (Module 3) */}
                        <Route path="/content" element={<ContentPage />} />
                        <Route path="/content/create" element={<ContentCreatePage />} />
                        <Route path="/content/create/mcq" element={<MCQGenerationPage />} />
                        <Route path="/content/create/assessment" element={<AssessmentGenerationPage />} />
                        <Route path="/content/create/activity" element={<ActivityGenerationPage />} />
                        <Route path="/content/create/material" element={<LearningMaterialGenerationPage />} />
                        <Route path="/content/:contentId" element={<ContentDetailPage />} />
                        <Route path="/content/:contentId/edit" element={<ContentEditPage />} />

                        {/* Future Feature Routes (Module 4) */}
                        <Route path="/history" element={<ComingSoonPage />} />
                      </Route>

                      {/* System & Fallback Routes */}
                      <Route path="/unauthorized" element={<UnauthorizedPage />} />
                      <Route path="/404" element={<NotFoundPage />} />
                      <Route path="*" element={<Navigate to="/404" replace />} />
                    </Routes>
                  </ContentProvider>
                </CourseProvider>
              </NotificationProvider>
            </SettingsProvider>
          </AuthProvider>
        </ToastProvider>
      </BrowserRouter>
    </ErrorBoundary>
  );
}
