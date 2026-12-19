import React, { useState } from 'react';
import { Menu, Search, Bell, Sun, Moon, Laptop } from 'lucide-react';
import { Breadcrumbs } from '../ui/Breadcrumbs';
import { BreadcrumbItem } from '../../types/common';
import { useAuth } from '../../context/AuthContext';
import { useNotifications } from '../../context/NotificationContext';
import { useSettings } from '../../context/SettingsContext';
import { NotificationDropdown } from './NotificationDropdown';
import { ProfileDropdown } from './ProfileDropdown';
import { SearchModal } from '../ui/SearchModal';
import { getInitials } from '../../utils/formatters';

interface HeaderProps {
  title?: string;
  breadcrumbs?: BreadcrumbItem[];
  onToggleMobileSidebar: () => void;
  onOpenLogoutDialog: () => void;
}

export const Header: React.FC<HeaderProps> = ({
  title,
  breadcrumbs = [],
  onToggleMobileSidebar,
  onOpenLogoutDialog,
}) => {
  const { user } = useAuth();
  const { unreadCount } = useNotifications();
  const { settings, setTheme } = useSettings();

  const [isSearchOpen, setIsSearchOpen] = useState(false);
  const [isNotifOpen, setIsNotifOpen] = useState(false);
  const [isProfileOpen, setIsProfileOpen] = useState(false);

  // Global Ctrl+K / Cmd+K listener
  React.useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key === 'k') {
        e.preventDefault();
        setIsSearchOpen(prev => !prev);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, []);

  const cycleTheme = () => {
    if (settings.theme === 'light') setTheme('dark');
    else if (settings.theme === 'dark') setTheme('system');
    else setTheme('light');
  };

  const getThemeIcon = () => {
    if (settings.theme === 'dark') return <Moon className="w-4 h-4 text-indigo-400" />;
    if (settings.theme === 'light') return <Sun className="w-4 h-4 text-amber-500" />;
    return <Laptop className="w-4 h-4 text-neutral-400" />;
  };

  return (
    <header className="sticky top-0 z-30 h-16 bg-white/90 dark:bg-neutral-900/90 backdrop-blur-md border-b border-neutral-200 dark:border-neutral-800 px-4 sm:px-6 flex items-center justify-between transition-colors">
      {/* Left zone: Mobile toggle & Breadcrumbs/Title */}
      <div className="flex items-center gap-3 sm:gap-4 min-w-0">
        <button
          type="button"
          onClick={onToggleMobileSidebar}
          className="lg:hidden p-2 -ml-2 text-neutral-500 hover:text-neutral-800 dark:text-neutral-400 dark:hover:text-neutral-200 rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500"
          aria-label="Toggle navigation drawer"
        >
          <Menu className="w-5 h-5" />
        </button>

        <div className="min-w-0">
          {breadcrumbs.length > 0 ? (
            <Breadcrumbs items={breadcrumbs} className="hidden sm:flex mb-0.5" />
          ) : null}
          <h1 className="text-base sm:text-lg font-semibold text-neutral-900 dark:text-neutral-100 truncate tracking-tight">
            {title || 'EduGen Faculty'}
          </h1>
        </div>
      </div>

      {/* Right zone: Global Search, Quick Theme, Notifications, Profile */}
      <div className="flex items-center gap-1.5 sm:gap-2.5">
        {/* Quick Search Trigger */}
        <button
          type="button"
          onClick={() => setIsSearchOpen(true)}
          className="flex items-center gap-2 px-2.5 py-1.5 text-xs text-neutral-500 dark:text-neutral-400 bg-neutral-100 dark:bg-neutral-800 hover:bg-neutral-200/80 dark:hover:bg-neutral-700/80 border border-neutral-200/60 dark:border-neutral-700/60 rounded-lg transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500"
          title="Search anything (Ctrl+K)"
          aria-label="Open search interface"
        >
          <Search className="w-3.5 h-3.5 text-neutral-400" />
          <span className="hidden md:inline">Search...</span>
          <kbd className="hidden md:inline-flex items-center text-[10px] font-mono text-neutral-400 dark:text-neutral-500 px-1 py-0.2 bg-white dark:bg-neutral-900 border border-neutral-300 dark:border-neutral-700 rounded">
            ⌘K
          </kbd>
        </button>

        {/* Theme Toggle Button */}
        <button
          type="button"
          onClick={cycleTheme}
          aria-label={`Toggle theme (current: ${settings.theme})`}
          title={`Theme: ${settings.theme} (click to toggle)`}
          className="p-2 text-neutral-500 hover:text-neutral-800 dark:text-neutral-400 dark:hover:text-neutral-200 hover:bg-neutral-100 dark:hover:bg-neutral-800 rounded-lg transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500"
        >
          {getThemeIcon()}
        </button>

        {/* Notification Bell with Dropdown */}
        <div className="relative">
          <button
            type="button"
            onClick={() => {
              setIsNotifOpen(prev => !prev);
              setIsProfileOpen(false);
            }}
            aria-label={`Notifications: ${unreadCount} unread`}
            aria-expanded={isNotifOpen}
            className="p-2 text-neutral-500 hover:text-neutral-800 dark:text-neutral-400 dark:hover:text-neutral-200 hover:bg-neutral-100 dark:hover:bg-neutral-800 rounded-lg transition-colors relative focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500"
          >
            <Bell className="w-4 h-4" />
            {unreadCount > 0 && (
              <span className="absolute top-1.5 right-1.5 w-2 h-2 bg-indigo-600 dark:bg-indigo-400 rounded-full ring-2 ring-white dark:ring-neutral-900" />
            )}
          </button>

          <NotificationDropdown
            isOpen={isNotifOpen}
            onClose={() => setIsNotifOpen(false)}
          />
        </div>

        {/* Profile Avatar with Dropdown */}
        <div className="relative ml-1">
          <button
            type="button"
            onClick={() => {
              setIsProfileOpen(prev => !prev);
              setIsNotifOpen(false);
            }}
            aria-label="User account menu"
            aria-expanded={isProfileOpen}
            className="flex items-center gap-2 p-1 rounded-lg hover:bg-neutral-100 dark:hover:bg-neutral-800 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500"
          >
            {user?.avatar ? (
              <img
                src={user.avatar}
                alt={user.fullName}
                referrerPolicy="no-referrer"
                className="w-8 h-8 rounded-full object-cover border border-neutral-200 dark:border-neutral-700"
              />
            ) : (
              <div className="w-8 h-8 rounded-full bg-indigo-100 text-indigo-700 dark:bg-indigo-950 dark:text-indigo-300 font-semibold flex items-center justify-center text-xs border border-indigo-200 dark:border-indigo-800">
                {getInitials(user?.fullName || '')}
              </div>
            )}
            <span className="hidden xl:inline text-xs font-semibold text-neutral-800 dark:text-neutral-200 max-w-[120px] truncate text-left">
              {user?.fullName?.split(' ')[0] || 'Faculty'}
            </span>
          </button>

          <ProfileDropdown
            isOpen={isProfileOpen}
            onClose={() => setIsProfileOpen(false)}
            onOpenLogoutDialog={onOpenLogoutDialog}
          />
        </div>
      </div>

      {/* Global Search Dialog Modal */}
      <SearchModal
        isOpen={isSearchOpen}
        onClose={() => setIsSearchOpen(false)}
      />
    </header>
  );
};
