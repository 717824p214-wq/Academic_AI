import React, { useRef, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { User, Settings, LogOut, ShieldCheck, ChevronRight } from 'lucide-react';
import { getInitials } from '../../utils/formatters';

interface ProfileDropdownProps {
  isOpen: boolean;
  onClose: () => void;
  onOpenLogoutDialog: () => void;
}

export const ProfileDropdown: React.FC<ProfileDropdownProps> = ({
  isOpen,
  onClose,
  onOpenLogoutDialog,
}) => {
  const { user } = useAuth();
  const navigate = useNavigate();
  const dropdownRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handleOutsideClick = (e: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target as Node)) {
        onClose();
      }
    };

    if (isOpen) {
      document.addEventListener('mousedown', handleOutsideClick);
    }
    return () => {
      document.removeEventListener('mousedown', handleOutsideClick);
    };
  }, [isOpen, onClose]);

  if (!isOpen || !user) return null;

  const handleNavigate = (path: string) => {
    onClose();
    navigate(path);
  };

  return (
    <div
      ref={dropdownRef}
      className="absolute right-0 mt-2 w-72 bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded-xl shadow-xl z-50 overflow-hidden animate-in fade-in slide-in-from-top-2 duration-150"
      role="menu"
      aria-label="User Profile Menu"
    >
      {/* Account Info Header */}
      <div className="p-4 border-b border-neutral-200 dark:border-neutral-800 bg-neutral-50/50 dark:bg-neutral-900/50">
        <div className="flex items-center gap-3">
          {user.avatar ? (
            <img
              src={user.avatar}
              alt={user.fullName}
              referrerPolicy="no-referrer"
              className="w-10 h-10 rounded-full object-cover border border-neutral-200 dark:border-neutral-700"
            />
          ) : (
            <div className="w-10 h-10 rounded-full bg-indigo-100 text-indigo-700 dark:bg-indigo-950 dark:text-indigo-300 font-semibold flex items-center justify-center text-sm border border-indigo-200 dark:border-indigo-800">
              {getInitials(user.fullName)}
            </div>
          )}
          <div className="min-w-0 flex-1">
            <h4 className="text-sm font-semibold text-neutral-900 dark:text-neutral-100 truncate">
              {user.fullName}
            </h4>
            <p className="text-xs text-neutral-500 dark:text-neutral-400 truncate">
              {user.designation}
            </p>
            <div className="mt-1 flex items-center gap-1 text-[11px] text-emerald-600 dark:text-emerald-400 font-medium">
              <ShieldCheck className="w-3 h-3" />
              <span>Verified Faculty</span>
            </div>
          </div>
        </div>
      </div>

      {/* Menu Options */}
      <div className="p-1.5 space-y-0.5">
        <button
          type="button"
          role="menuitem"
          onClick={() => handleNavigate('/profile')}
          className="w-full flex items-center justify-between px-3 py-2 text-xs font-medium text-neutral-700 dark:text-neutral-300 hover:text-neutral-900 dark:hover:text-white hover:bg-neutral-100 dark:hover:bg-neutral-800 rounded-lg transition-colors text-left"
        >
          <div className="flex items-center gap-2.5">
            <User className="w-4 h-4 text-neutral-400" />
            <span>Faculty Profile</span>
          </div>
          <ChevronRight className="w-3.5 h-3.5 text-neutral-400" />
        </button>

        <button
          type="button"
          role="menuitem"
          onClick={() => handleNavigate('/settings')}
          className="w-full flex items-center justify-between px-3 py-2 text-xs font-medium text-neutral-700 dark:text-neutral-300 hover:text-neutral-900 dark:hover:text-white hover:bg-neutral-100 dark:hover:bg-neutral-800 rounded-lg transition-colors text-left"
        >
          <div className="flex items-center gap-2.5">
            <Settings className="w-4 h-4 text-neutral-400" />
            <span>Account & Preferences</span>
          </div>
          <ChevronRight className="w-3.5 h-3.5 text-neutral-400" />
        </button>
      </div>

      {/* Logout option */}
      <div className="p-1.5 border-t border-neutral-200 dark:border-neutral-800">
        <button
          type="button"
          role="menuitem"
          onClick={() => {
            onClose();
            onOpenLogoutDialog();
          }}
          className="w-full flex items-center gap-2.5 px-3 py-2 text-xs font-medium text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40 rounded-lg transition-colors text-left"
        >
          <LogOut className="w-4 h-4 text-red-500" />
          <span>Sign Out</span>
        </button>
      </div>
    </div>
  );
};
