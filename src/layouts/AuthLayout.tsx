import React from 'react';
import { Outlet, Link } from 'react-router-dom';
import { GraduationCap, ShieldCheck } from 'lucide-react';
import { ToastContainer } from '../components/ui/Toast';
import { APP_CONFIG } from '../utils/constants';

export const AuthLayout: React.FC = () => {
  return (
    <div className="min-h-screen flex flex-col justify-between bg-neutral-50 dark:bg-neutral-950 text-neutral-900 dark:text-neutral-100 transition-colors selection:bg-indigo-100 selection:text-indigo-900">
      {/* Top Bar */}
      <header className="w-full px-6 py-4 flex items-center justify-between border-b border-neutral-200/80 dark:border-neutral-800 bg-white/70 dark:bg-neutral-900/70 backdrop-blur-xs">
        <Link
          to="/login"
          className="flex items-center gap-2.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 rounded-lg p-1"
        >
          <div className="w-8 h-8 rounded-lg bg-indigo-600 text-white flex items-center justify-center shadow-sm">
            <GraduationCap className="w-5 h-5" />
          </div>
          <div>
            <span className="text-sm font-bold tracking-tight text-neutral-900 dark:text-neutral-100 block leading-tight">
              {APP_CONFIG.NAME}
            </span>
            <span className="text-[10px] text-neutral-500 dark:text-neutral-400 font-medium">
              Academic Portal
            </span>
          </div>
        </Link>

        <div className="flex items-center gap-2 text-xs text-neutral-500 dark:text-neutral-400">
          <ShieldCheck className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
          <span className="hidden sm:inline">Faculty Authentication Required</span>
        </div>
      </header>

      {/* Center Auth Card Viewport */}
      <main className="flex-1 flex items-center justify-center p-4 sm:p-6 lg:p-8">
        <div className="w-full max-w-md">
          <Outlet />
        </div>
      </main>

      {/* Footer */}
      <footer className="w-full py-4 px-6 border-t border-neutral-200/80 dark:border-neutral-800 text-center text-xs text-neutral-400 dark:text-neutral-500">
        <p>
          &copy; {APP_CONFIG.COPYRIGHT_YEAR} {APP_CONFIG.NAME} · Faculty Academic Operations & Curriculum Standards
        </p>
      </footer>

      {/* Toast notifications */}
      <ToastContainer />
    </div>
  );
};
