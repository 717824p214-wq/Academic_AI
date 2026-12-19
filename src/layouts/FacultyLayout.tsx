import React, { useState } from 'react';
import { Outlet, useLocation, useNavigate } from 'react-router-dom';
import { Sidebar } from '../components/layout/Sidebar';
import { Header } from '../components/layout/Header';
import { ToastContainer } from '../components/ui/Toast';
import { ConfirmDialog } from '../components/feedback/ConfirmDialog';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { useCourses } from '../context/CourseContext';
import { BreadcrumbItem } from '../types/common';

export const FacultyLayout: React.FC = () => {
  const [isMobileSidebarOpen, setIsMobileSidebarOpen] = useState(false);
  const [isLogoutDialogOpen, setIsLogoutDialogOpen] = useState(false);
  const [isLoggingOut, setIsLoggingOut] = useState(false);

  const { logout } = useAuth();
  const { getCourseById } = useCourses();
  const { success } = useToast();
  const location = useLocation();
  const navigate = useNavigate();

  const handleConfirmLogout = async () => {
    setIsLoggingOut(true);
    try {
      await logout();
      setIsLogoutDialogOpen(false);
      success('Logged out successfully.', 'Session Closed');
      navigate('/login', { replace: true });
    } finally {
      setIsLoggingOut(false);
    }
  };

  // Derive breadcrumbs dynamically from current pathname
  const getBreadcrumbs = (): { title: string; crumbs: BreadcrumbItem[] } => {
    const path = location.pathname;
    if (path.startsWith('/profile')) {
      return {
        title: 'Faculty Profile',
        crumbs: [{ label: 'Dashboard', href: '/dashboard' }, { label: 'Faculty Profile', current: true }],
      };
    }
    if (path.startsWith('/settings')) {
      return {
        title: 'Settings & Preferences',
        crumbs: [{ label: 'Dashboard', href: '/dashboard' }, { label: 'Settings', current: true }],
      };
    }
    if (path === '/courses/new') {
      return {
        title: 'Add New Course',
        crumbs: [
          { label: 'Dashboard', href: '/dashboard' },
          { label: 'My Courses', href: '/courses' },
          { label: 'Add Course', current: true },
        ],
      };
    }
    if (path.startsWith('/courses/')) {
      const parts = path.split('/');
      const cId = parts[2];
      const isEdit = parts[3] === 'edit';
      const c = getCourseById(cId);
      const courseName = c ? `${c.courseCode} - ${c.title}` : 'Course Workspace';
      if (isEdit) {
        return {
          title: `Edit ${c?.courseCode || 'Course'}`,
          crumbs: [
            { label: 'Dashboard', href: '/dashboard' },
            { label: 'My Courses', href: '/courses' },
            { label: c?.title || c?.courseCode || 'Course', href: `/courses/${cId}` },
            { label: 'Edit', current: true },
          ],
        };
      }
      return {
        title: courseName,
        crumbs: [
          { label: 'Dashboard', href: '/dashboard' },
          { label: 'My Courses', href: '/courses' },
          { label: c?.title || c?.courseCode || 'Course', current: true },
        ],
      };
    }
    if (path === '/courses') {
      return {
        title: 'My Courses',
        crumbs: [{ label: 'Dashboard', href: '/dashboard' }, { label: 'My Courses', current: true }],
      };
    }
    if (path.startsWith('/content')) {
      return {
        title: 'Academic Content',
        crumbs: [{ label: 'Dashboard', href: '/dashboard' }, { label: 'Content Library', current: true }],
      };
    }
    if (path.startsWith('/history')) {
      return {
        title: 'Audit & History',
        crumbs: [{ label: 'Dashboard', href: '/dashboard' }, { label: 'Generation History', current: true }],
      };
    }
    return {
      title: 'Faculty Overview',
      crumbs: [{ label: 'Dashboard', current: true }],
    };
  };

  const { title, crumbs } = getBreadcrumbs();

  return (
    <div className="min-h-screen flex bg-neutral-50 dark:bg-neutral-950 text-neutral-900 dark:text-neutral-100 transition-colors">
      {/* Sidebar (Desktop and Mobile) */}
      <Sidebar
        isMobileOpen={isMobileSidebarOpen}
        onCloseMobile={() => setIsMobileSidebarOpen(false)}
        onOpenLogoutDialog={() => setIsLogoutDialogOpen(true)}
      />

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col min-w-0 min-h-screen">
        <Header
          title={title}
          breadcrumbs={crumbs}
          onToggleMobileSidebar={() => setIsMobileSidebarOpen(prev => !prev)}
          onOpenLogoutDialog={() => setIsLogoutDialogOpen(true)}
        />

        <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-7xl w-full mx-auto">
          <Outlet />
        </main>
      </div>

      {/* Global Toast Container */}
      <ToastContainer />

      {/* Global Logout Confirmation Modal */}
      <ConfirmDialog
        isOpen={isLogoutDialogOpen}
        onClose={() => setIsLogoutDialogOpen(false)}
        onConfirm={handleConfirmLogout}
        title="Sign Out of Faculty Workspace?"
        message="Are you sure you want to log out? Any unsaved course syllabus edits or pending generation drafts will remain cached locally."
        confirmLabel="Sign Out"
        cancelLabel="Stay Logged In"
        variant="logout"
        isLoading={isLoggingOut}
      />
    </div>
  );
};
