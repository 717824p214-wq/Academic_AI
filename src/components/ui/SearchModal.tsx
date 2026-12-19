import React, { useState, useEffect, useMemo, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { Search, X, BookOpen, FileText, History, User, Settings, ArrowRight, CornerDownLeft } from 'lucide-react';
import { SearchResultItem } from '../../types/common';
import { useAuth } from '../../context/AuthContext';
import { useCourses } from '../../context/CourseContext';
import { useContent } from '../../context/ContentContext';

interface SearchModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export const SearchModal: React.FC<SearchModalProps> = ({ isOpen, onClose }) => {
  const [query, setQuery] = useState('');
  const navigate = useNavigate();
  const { user } = useAuth();
  const { courses } = useCourses();
  const { contents } = useContent();
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (isOpen) {
      setTimeout(() => {
        inputRef.current?.focus();
      }, 50);
    } else {
      setQuery('');
    }
  }, [isOpen]);

  // Master index of searchable items in EduGen
  const allSearchableItems: SearchResultItem[] = useMemo(() => {
    const items: SearchResultItem[] = [
      // Navigation & Settings
      {
        id: 'nav-dash',
        title: 'Faculty Dashboard',
        subtitle: 'Main overview of teaching metrics and quick actions',
        category: 'Navigation',
        href: '/dashboard',
      },
      {
        id: 'nav-courses',
        title: 'My Courses Workspace',
        subtitle: 'Curriculum catalog, syllabus editor, and course outcome map',
        category: 'Navigation',
        href: '/courses',
      },
      {
        id: 'nav-add-course',
        title: 'Add New Course',
        subtitle: 'Create a new course with syllabus and credit parameters',
        category: 'Navigation',
        href: '/courses/new',
      },
      {
        id: 'nav-prof',
        title: 'Faculty Profile',
        subtitle: 'View credentials, department, and accreditation info',
        category: 'Navigation',
        href: '/profile',
      },
      {
        id: 'nav-sett',
        title: 'System & Academic Settings',
        subtitle: 'Configure theme, notifications, and Bloom taxonomy defaults',
        category: 'Navigation',
        href: '/settings',
      },
      // Faculty item
      {
        id: 'fac-current',
        title: user?.fullName || 'Dr. Ananya Sharma',
        subtitle: `${user?.designation || 'Assistant Professor'} · ${user?.department || 'Computer Science & Engineering'}`,
        category: 'Faculty',
        href: '/profile',
        badge: user?.facultyId,
      },
      // Real Courses from CourseContext
      ...courses.map(c => ({
        id: c.id,
        title: `${c.courseCode}: ${c.title}`,
        subtitle: `${c.department} · Semester ${c.semester} · ${c.units.length} Units · ${c.courseOutcomes.length} COs`,
        category: 'Courses' as const,
        href: `/courses/${c.id}`,
        badge: c.courseCode,
      })),
      // Real Content from ContentContext (Module 3)
      ...contents.map(c => ({
        id: c.id,
        title: c.title,
        subtitle: `${c.courseCode} · ${c.contentType.toUpperCase()} · Status: ${c.status}`,
        category: 'Content' as const,
        href: `/content/${c.id}`,
        badge: c.contentType,
      })),
      // History (Module 4 preview entities)
      {
        id: 'hist-1',
        title: 'Exported CS301 Syllabus Blueprint to PDF',
        subtitle: 'Generated on March 18, 2026 for Academic Audit',
        category: 'History',
        href: '/history',
      },
      {
        id: 'hist-2',
        title: 'Verified Mid-Term Assessment Question Integrity',
        subtitle: 'Zero duplicate questions detected across 3 historical banks',
        category: 'History',
        href: '/history',
      },
    ];
    return items;
  }, [user, courses]);

  // Filtered results
  const filteredItems = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return allSearchableItems.slice(0, 6); // show recommended when empty
    return allSearchableItems.filter(
      item =>
        item.title.toLowerCase().includes(q) ||
        item.subtitle.toLowerCase().includes(q) ||
        item.category.toLowerCase().includes(q) ||
        item.badge?.toLowerCase().includes(q)
    );
  }, [query, allSearchableItems]);

  // Group by category
  const groupedResults = useMemo(() => {
    const groups: Record<string, SearchResultItem[]> = {};
    filteredItems.forEach(item => {
      if (!groups[item.category]) {
        groups[item.category] = [];
      }
      groups[item.category].push(item);
    });
    return groups;
  }, [filteredItems]);

  const handleSelect = (href: string) => {
    onClose();
    navigate(href);
  };

  const getCategoryIcon = (category: string) => {
    switch (category) {
      case 'Faculty':
        return <User className="w-3.5 h-3.5 text-indigo-500" />;
      case 'Courses':
        return <BookOpen className="w-3.5 h-3.5 text-blue-500" />;
      case 'Content':
        return <FileText className="w-3.5 h-3.5 text-emerald-500" />;
      case 'History':
        return <History className="w-3.5 h-3.5 text-amber-500" />;
      case 'Navigation':
      default:
        return <Settings className="w-3.5 h-3.5 text-neutral-400" />;
    }
  };

  if (!isOpen) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Global Search"
      className="fixed inset-0 z-50 flex items-start justify-center p-4 sm:p-6 sm:pt-20 overflow-y-auto"
    >
      {/* Backdrop */}
      <div
        className="fixed inset-0 bg-neutral-950/60 backdrop-blur-xs transition-opacity"
        onClick={onClose}
      />

      {/* Search Container */}
      <div className="relative w-full max-w-xl bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded-xl shadow-2xl overflow-hidden z-10 transition-all">
        {/* Search Input Box */}
        <div className="flex items-center px-4 py-3.5 border-b border-neutral-200 dark:border-neutral-800">
          <Search className="w-4 h-4 text-neutral-400 dark:text-neutral-500 shrink-0 mr-3" />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={e => setQuery(e.target.value)}
            placeholder="Search courses, question banks, faculty profile, settings..."
            className="w-full bg-transparent text-sm text-neutral-900 dark:text-neutral-100 placeholder:text-neutral-400 dark:placeholder:text-neutral-500 focus:outline-none"
            onKeyDown={e => {
              if (e.key === 'Escape') onClose();
              if (e.key === 'Enter' && filteredItems.length > 0) {
                handleSelect(filteredItems[0].href);
              }
            }}
          />
          {query ? (
            <button
              type="button"
              onClick={() => setQuery('')}
              className="text-neutral-400 hover:text-neutral-600 dark:hover:text-neutral-200 p-1 rounded"
              aria-label="Clear search input"
            >
              <X className="w-4 h-4" />
            </button>
          ) : (
            <kbd className="hidden sm:inline-flex items-center gap-0.5 px-1.5 py-0.5 text-[10px] font-medium text-neutral-400 bg-neutral-100 dark:bg-neutral-800 border border-neutral-200 dark:border-neutral-700 rounded">
              ESC
            </kbd>
          )}
        </div>

        {/* Results List */}
        <div className="max-h-[60vh] overflow-y-auto p-2">
          {filteredItems.length === 0 ? (
            <div className="py-12 text-center text-neutral-500 dark:text-neutral-400 text-xs">
              <Search className="w-6 h-6 mx-auto mb-2 text-neutral-300 dark:text-neutral-600" />
              <p className="font-medium text-neutral-700 dark:text-neutral-300">
                No matching items found.
              </p>
              <p className="mt-1 text-neutral-400">
                Try searching for &quot;CS301&quot;, &quot;MCQ&quot;, &quot;Profile&quot;, or &quot;Settings&quot;
              </p>
            </div>
          ) : (
            Object.entries(groupedResults).map(([category, items]) => (
              <div key={category} className="mb-3 last:mb-0">
                <div className="px-3 py-1.5 text-[11px] font-semibold text-neutral-400 dark:text-neutral-500 uppercase tracking-wider flex items-center gap-1.5">
                  {getCategoryIcon(category)}
                  <span>{category}</span>
                </div>
                <div className="space-y-0.5">
                  {items.map(item => (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => handleSelect(item.href)}
                      className="w-full text-left px-3 py-2 rounded-lg hover:bg-neutral-100 dark:hover:bg-neutral-800/80 transition-colors flex items-center justify-between group focus:bg-neutral-100 dark:focus:bg-neutral-800 focus:outline-none"
                    >
                      <div className="min-w-0 pr-3">
                        <div className="flex items-center gap-2">
                          <span className="text-sm font-medium text-neutral-900 dark:text-neutral-100 truncate">
                            {item.title}
                          </span>
                          {item.badge && (
                            <span className="text-[11px] font-mono text-neutral-500 dark:text-neutral-400">
                              [{item.badge}]
                            </span>
                          )}
                        </div>
                        <p className="text-xs text-neutral-500 dark:text-neutral-400 truncate mt-0.5">
                          {item.subtitle}
                        </p>
                      </div>
                      <ArrowRight className="w-4 h-4 text-neutral-300 dark:text-neutral-600 group-hover:text-indigo-600 dark:group-hover:text-indigo-400 transition-colors shrink-0" />
                    </button>
                  ))}
                </div>
              </div>
            ))
          )}
        </div>

        {/* Footer shortcuts */}
        <div className="px-4 py-2 bg-neutral-50 dark:bg-neutral-950 border-t border-neutral-200 dark:border-neutral-800 text-[11px] text-neutral-400 dark:text-neutral-500 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <span className="flex items-center gap-1">
              <kbd className="px-1 py-0.5 bg-white dark:bg-neutral-800 border border-neutral-200 dark:border-neutral-700 rounded text-[10px]">
                <CornerDownLeft className="w-2.5 h-2.5 inline" />
              </kbd>{' '}
              to select
            </span>
            <span className="flex items-center gap-1">
              <kbd className="px-1 py-0.5 bg-white dark:bg-neutral-800 border border-neutral-200 dark:border-neutral-700 rounded text-[10px]">
                ESC
              </kbd>{' '}
              to close
            </span>
          </div>
          <span>EduGen Quick Search</span>
        </div>
      </div>
    </div>
  );
};
