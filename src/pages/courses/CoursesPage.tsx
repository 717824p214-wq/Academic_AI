import React, { useState, useMemo, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { useCourses } from '../../context/CourseContext';
import { useToast } from '../../context/ToastContext';
import { Course, CourseSortOption, CourseStatus } from '../../types/course';
import { Card } from '../../components/ui/Card';
import { Button } from '../../components/ui/Button';
import { Input } from '../../components/ui/Input';
import { Select } from '../../components/ui/Select';
import { ConfirmDialog } from '../../components/feedback/ConfirmDialog';
import { EmptyState } from '../../components/ui/EmptyState';
import { storage } from '../../utils/storage';
import { STORAGE_KEYS } from '../../utils/constants';
import { formatTimeAgo } from '../../utils/formatters';
import {
  BookOpen,
  Plus,
  Search,
  SlidersHorizontal,
  LayoutGrid,
  List,
  Layers,
  Clock,
  MoreVertical,
  Edit,
  Copy,
  Archive,
  RotateCcw,
  Trash2,
  ExternalLink,
  GraduationCap,
  Sparkles,
  ArrowRight,
  FilterX,
} from 'lucide-react';

export const CoursesPage: React.FC = () => {
  const navigate = useNavigate();
  const {
    courses,
    isLoading,
    error,
    refreshCourses,
    deleteCourse,
    duplicateCourse,
    archiveCourse,
    restoreCourse,
  } = useCourses();
  const { success, error: toastError } = useToast();

  // View mode preference (Grid / List)
  const [viewMode, setViewMode] = useState<'grid' | 'list'>(() => {
    return storage.get<'grid' | 'list'>(STORAGE_KEYS.COURSE_VIEW_PREF, 'grid');
  });

  // Filters & Search
  const [searchQuery, setSearchQuery] = useState('');
  const [departmentFilter, setDepartmentFilter] = useState('all');
  const [semesterFilter, setSemesterFilter] = useState('all');
  const [statusFilter, setStatusFilter] = useState<'all' | 'active' | 'archived'>('active');
  const [sortBy, setSortBy] = useState<CourseSortOption>('recently_updated');

  // Active action menu courseId
  const [activeMenuId, setActiveMenuId] = useState<string | null>(null);

  // Modals state
  const [courseToDelete, setCourseToDelete] = useState<Course | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);

  // Persist view mode
  const handleToggleViewMode = (mode: 'grid' | 'list') => {
    setViewMode(mode);
    storage.set(STORAGE_KEYS.COURSE_VIEW_PREF, mode);
  };

  // Close menus on outside click
  useEffect(() => {
    const handleGlobalClick = () => setActiveMenuId(null);
    window.addEventListener('click', handleGlobalClick);
    return () => window.removeEventListener('click', handleGlobalClick);
  }, []);

  // Department options from current courses
  const departmentOptions = useMemo(() => {
    const depts = Array.from(new Set(courses.map(c => c.department).filter(Boolean)));
    return [
      { value: 'all', label: 'All Departments' },
      ...depts.map(d => ({ value: d, label: d })),
    ];
  }, [courses]);

  // Semester options
  const semesterOptions = [
    { value: 'all', label: 'All Semesters' },
    ...Array.from({ length: 8 }, (_, i) => ({
      value: String(i + 1),
      label: `Semester ${i + 1}`,
    })),
  ];

  // Filtered & Sorted courses
  const filteredCourses = useMemo(() => {
    let result = [...courses];

    // Status filter
    if (statusFilter !== 'all') {
      result = result.filter(c => c.status === statusFilter);
    }

    // Department filter
    if (departmentFilter !== 'all') {
      result = result.filter(c => c.department === departmentFilter);
    }

    // Semester filter
    if (semesterFilter !== 'all') {
      result = result.filter(c => String(c.semester) === semesterFilter);
    }

    // Search query (code, title, department, program, units, topics)
    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase().trim();
      result = result.filter(c => {
        const inCode = c.courseCode.toLowerCase().includes(q);
        const inTitle = c.title.toLowerCase().includes(q);
        const inDept = c.department.toLowerCase().includes(q);
        const inProg = c.program?.toLowerCase().includes(q);
        const inUnit = c.units?.some(u => u.title.toLowerCase().includes(q));
        const inTopic = c.units?.some(u =>
          u.topics?.some(t => t.title.toLowerCase().includes(q))
        );
        return inCode || inTitle || inDept || inProg || inUnit || inTopic;
      });
    }

    // Sorting
    result.sort((a, b) => {
      switch (sortBy) {
        case 'name_asc':
          return a.title.localeCompare(b.title);
        case 'name_desc':
          return b.title.localeCompare(a.title);
        case 'code_asc':
          return a.courseCode.localeCompare(b.courseCode);
        case 'newest':
          return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
        case 'oldest':
          return new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime();
        case 'recently_updated':
        default:
          return new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime();
      }
    });

    return result;
  }, [courses, statusFilter, departmentFilter, semesterFilter, searchQuery, sortBy]);

  const handleClearFilters = () => {
    setSearchQuery('');
    setDepartmentFilter('all');
    setSemesterFilter('all');
    setStatusFilter('all');
    setSortBy('recently_updated');
  };

  const handleDuplicate = async (course: Course) => {
    try {
      const duplicated = await duplicateCourse(course.id);
      success(`Course "${duplicated.courseCode}" duplicated successfully.`, 'Course Cloned');
    } catch (err: any) {
      toastError(err.message || 'Failed to duplicate course.', 'Error');
    }
  };

  const handleToggleArchive = async (course: Course) => {
    try {
      if (course.status === 'active') {
        await archiveCourse(course.id);
        success(`Course "${course.courseCode}" moved to archive.`, 'Course Archived');
      } else {
        await restoreCourse(course.id);
        success(`Course "${course.courseCode}" restored to active curriculum.`, 'Course Restored');
      }
    } catch (err: any) {
      toastError(err.message || 'Failed to update course status.', 'Error');
    }
  };

  const handleConfirmDelete = async () => {
    if (!courseToDelete) return;
    setIsDeleting(true);
    try {
      await deleteCourse(courseToDelete.id);
      setCourseToDelete(null);
      success(`Course "${courseToDelete.courseCode}" deleted successfully.`, 'Course Deleted');
    } catch (err: any) {
      toastError(err.message || 'Failed to delete course.', 'Error');
    } finally {
      setIsDeleting(false);
    }
  };

  return (
    <div className="space-y-6 animate-in fade-in duration-200">
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 pb-2 border-b border-neutral-200/80 dark:border-neutral-800">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-neutral-900 dark:text-neutral-100">
            My Courses
          </h1>
          <p className="mt-1 text-xs sm:text-sm text-neutral-500 dark:text-neutral-400">
            Manage your courses, syllabus, outcomes and academic references.
          </p>
        </div>

        <div className="flex items-center gap-3 shrink-0">
          <Button
            variant="primary"
            size="md"
            onClick={() => navigate('/courses/new')}
            leftIcon={<Plus className="w-4 h-4" />}
          >
            Add Course
          </Button>
        </div>
      </div>

      {/* Search, Filter & View Controls Bar */}
      <Card padding="md" className="space-y-4">
        <div className="flex flex-col lg:flex-row items-stretch lg:items-center justify-between gap-3">
          {/* Search Box */}
          <div className="relative flex-1 min-w-[240px]">
            <Search className="w-4 h-4 text-neutral-400 dark:text-neutral-500 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onChange={e => setSearchQuery(e.target.value)}
              placeholder="Search by code, title, unit, topic, or department..."
              className="w-full pl-9 pr-4 py-2 text-xs sm:text-sm rounded-lg border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-900 text-neutral-900 dark:text-neutral-100 placeholder:text-neutral-400 focus:outline-none focus:ring-2 focus:ring-indigo-500"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-xs text-neutral-400 hover:text-neutral-600 dark:hover:text-neutral-200"
              >
                Clear
              </button>
            )}
          </div>

          {/* Quick Filter Selects */}
          <div className="flex flex-wrap items-center gap-2.5">
            <div className="w-36">
              <Select
                value={departmentFilter}
                onChange={e => setDepartmentFilter(e.target.value)}
                options={departmentOptions}
              />
            </div>

            <div className="w-32">
              <Select
                value={semesterFilter}
                onChange={e => setSemesterFilter(e.target.value)}
                options={semesterOptions}
              />
            </div>

            <div className="w-28">
              <Select
                value={statusFilter}
                onChange={e => setStatusFilter(e.target.value as any)}
                options={[
                  { value: 'all', label: 'All Status' },
                  { value: 'active', label: 'Active' },
                  { value: 'archived', label: 'Archived' },
                ]}
              />
            </div>

            <div className="w-36">
              <Select
                value={sortBy}
                onChange={e => setSortBy(e.target.value as CourseSortOption)}
                options={[
                  { value: 'recently_updated', label: 'Recently Updated' },
                  { value: 'name_asc', label: 'Name (A-Z)' },
                  { value: 'name_desc', label: 'Name (Z-A)' },
                  { value: 'code_asc', label: 'Course Code' },
                  { value: 'newest', label: 'Newest First' },
                  { value: 'oldest', label: 'Oldest First' },
                ]}
              />
            </div>

            {/* Grid / List View Toggle */}
            <div className="flex items-center p-0.5 rounded-lg border border-neutral-200 dark:border-neutral-700 bg-neutral-100 dark:bg-neutral-800">
              <button
                type="button"
                onClick={() => handleToggleViewMode('grid')}
                className={`p-1.5 rounded-md transition-colors ${
                  viewMode === 'grid'
                    ? 'bg-white dark:bg-neutral-900 text-indigo-600 dark:text-indigo-400 shadow-xs'
                    : 'text-neutral-500 hover:text-neutral-900 dark:hover:text-neutral-200'
                }`}
                title="Grid View"
                aria-label="Grid View"
              >
                <LayoutGrid className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => handleToggleViewMode('list')}
                className={`p-1.5 rounded-md transition-colors ${
                  viewMode === 'list'
                    ? 'bg-white dark:bg-neutral-900 text-indigo-600 dark:text-indigo-400 shadow-xs'
                    : 'text-neutral-500 hover:text-neutral-900 dark:hover:text-neutral-200'
                }`}
                title="List View"
                aria-label="List View"
              >
                <List className="w-4 h-4" />
              </button>
            </div>
          </div>
        </div>

        {/* Results Counter & Active Filter Reset */}
        <div className="flex items-center justify-between text-xs text-neutral-500 dark:text-neutral-400 pt-1">
          <div className="flex items-center gap-2">
            <span className="font-semibold text-neutral-900 dark:text-neutral-100 font-mono">
              {filteredCourses.length}
            </span>
            <span>{filteredCourses.length === 1 ? 'course' : 'courses'} found</span>
          </div>

          {(searchQuery || departmentFilter !== 'all' || semesterFilter !== 'all' || statusFilter !== 'active') && (
            <button
              type="button"
              onClick={handleClearFilters}
              className="text-indigo-600 dark:text-indigo-400 hover:underline flex items-center gap-1 font-medium"
            >
              <FilterX className="w-3.5 h-3.5" />
              <span>Reset Filters</span>
            </button>
          )}
        </div>
      </Card>

      {/* Loading State */}
      {isLoading && (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {[1, 2, 3].map(n => (
            <div
              key={n}
              className="animate-pulse bg-white dark:bg-neutral-900 rounded-xl p-6 border border-neutral-200 dark:border-neutral-800 space-y-4"
            >
              <div className="h-4 bg-neutral-200 dark:bg-neutral-800 rounded w-1/3" />
              <div className="h-6 bg-neutral-200 dark:bg-neutral-800 rounded w-3/4" />
              <div className="h-3 bg-neutral-200 dark:bg-neutral-800 rounded w-1/2" />
              <div className="h-10 bg-neutral-100 dark:bg-neutral-800 rounded mt-4" />
            </div>
          ))}
        </div>
      )}

      {/* Error State */}
      {!isLoading && error && (
        <Card padding="lg" className="text-center py-10">
          <p className="text-sm font-semibold text-red-600 dark:text-red-400 mb-2">
            Unable to load courses
          </p>
          <p className="text-xs text-neutral-500 dark:text-neutral-400 mb-4">{error}</p>
          <Button variant="outline" size="sm" onClick={() => refreshCourses()}>
            Try Again
          </Button>
        </Card>
      )}

      {/* Empty States */}
      {!isLoading && !error && courses.length === 0 && (
        <EmptyState
          icon={<BookOpen className="w-8 h-8 text-indigo-500" />}
          title="No courses yet."
          description="Create your first course to begin organizing your academic syllabus, course outcomes, and assessment questions."
          actionLabel="+ Add Course"
          onAction={() => navigate('/courses/new')}
        />
      )}

      {!isLoading && !error && courses.length > 0 && filteredCourses.length === 0 && (
        <EmptyState
          icon={<Search className="w-8 h-8 text-neutral-400" />}
          title="No matching courses found."
          description="No courses matched your current filter or search criteria. Try modifying your terms."
          actionLabel="Clear Filters"
          onAction={handleClearFilters}
        />
      )}

      {/* Render Courses (Grid or List View) */}
      {!isLoading && !error && filteredCourses.length > 0 && (
        <>
          {viewMode === 'grid' ? (
            /* Grid View */
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
              {filteredCourses.map(course => {
                const totalTopics = course.units
                  ? course.units.reduce((acc, u) => acc + (u.topics?.length || 0), 0)
                  : 0;

                return (
                  <div
                    key={course.id}
                    className={`
                      relative group bg-white dark:bg-neutral-900
                      border border-neutral-200 dark:border-neutral-800
                      hover:border-indigo-300 dark:hover:border-indigo-800
                      rounded-xl p-5 sm:p-6 transition-all shadow-xs flex flex-col justify-between
                      ${course.status === 'archived' ? 'opacity-75 bg-neutral-50/50 dark:bg-neutral-900/50' : ''}
                    `}
                  >
                    <div>
                      {/* Top Row: Course Code & Actions Menu */}
                      <div className="flex items-start justify-between gap-3 mb-2">
                        <div className="flex items-center gap-2">
                          <span className="font-mono text-xs font-bold px-2 py-0.5 rounded bg-indigo-50 text-indigo-700 dark:bg-indigo-950/80 dark:text-indigo-300 border border-indigo-200 dark:border-indigo-800">
                            {course.courseCode}
                          </span>
                          {course.status === 'archived' && (
                            <span className="text-[10px] font-semibold uppercase px-1.5 py-0.5 rounded bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300">
                              Archived
                            </span>
                          )}
                        </div>

                        {/* Actions Dropdown Button */}
                        <div
                          className="relative"
                          onClick={e => e.stopPropagation()}
                        >
                          <button
                            type="button"
                            onClick={() =>
                              setActiveMenuId(activeMenuId === course.id ? null : course.id)
                            }
                            aria-label={`Actions for ${course.courseCode}`}
                            className="p-1 rounded text-neutral-400 hover:text-neutral-700 dark:hover:text-neutral-200 hover:bg-neutral-100 dark:hover:bg-neutral-800 transition-colors"
                          >
                            <MoreVertical className="w-4 h-4" />
                          </button>

                          {activeMenuId === course.id && (
                            <div className="absolute right-0 mt-1 w-44 bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded-lg shadow-lg z-20 py-1 text-xs">
                              <button
                                type="button"
                                onClick={() => {
                                  setActiveMenuId(null);
                                  navigate(`/courses/${course.id}`);
                                }}
                                className="w-full text-left px-3 py-1.5 hover:bg-neutral-100 dark:hover:bg-neutral-800 flex items-center gap-2 text-neutral-700 dark:text-neutral-300"
                              >
                                <BookOpen className="w-3.5 h-3.5" />
                                <span>Open Course</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  setActiveMenuId(null);
                                  navigate(`/courses/${course.id}/edit`);
                                }}
                                className="w-full text-left px-3 py-1.5 hover:bg-neutral-100 dark:hover:bg-neutral-800 flex items-center gap-2 text-neutral-700 dark:text-neutral-300"
                              >
                                <Edit className="w-3.5 h-3.5" />
                                <span>Edit Course</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  setActiveMenuId(null);
                                  handleDuplicate(course);
                                }}
                                className="w-full text-left px-3 py-1.5 hover:bg-neutral-100 dark:hover:bg-neutral-800 flex items-center gap-2 text-neutral-700 dark:text-neutral-300"
                              >
                                <Copy className="w-3.5 h-3.5" />
                                <span>Duplicate Course</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  setActiveMenuId(null);
                                  handleToggleArchive(course);
                                }}
                                className="w-full text-left px-3 py-1.5 hover:bg-neutral-100 dark:hover:bg-neutral-800 flex items-center gap-2 text-neutral-700 dark:text-neutral-300"
                              >
                                {course.status === 'active' ? (
                                  <>
                                    <Archive className="w-3.5 h-3.5" />
                                    <span>Archive Course</span>
                                  </>
                                ) : (
                                  <>
                                    <RotateCcw className="w-3.5 h-3.5" />
                                    <span>Restore Course</span>
                                  </>
                                )}
                              </button>
                              <div className="my-1 border-t border-neutral-100 dark:border-neutral-800" />
                              <button
                                type="button"
                                onClick={() => {
                                  setActiveMenuId(null);
                                  setCourseToDelete(course);
                                }}
                                className="w-full text-left px-3 py-1.5 hover:bg-red-50 dark:hover:bg-red-950/40 flex items-center gap-2 text-red-600 dark:text-red-400"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                                <span>Delete Course</span>
                              </button>
                            </div>
                          )}
                        </div>
                      </div>

                      {/* Title & Department */}
                      <h3
                        onClick={() => navigate(`/courses/${course.id}`)}
                        className="text-base font-semibold text-neutral-900 dark:text-neutral-100 hover:text-indigo-600 dark:hover:text-indigo-400 cursor-pointer transition-colors leading-snug line-clamp-2"
                      >
                        {course.title}
                      </h3>

                      <p className="mt-1 text-xs text-neutral-500 dark:text-neutral-400 truncate">
                        {course.department}
                      </p>

                      {/* Course Attributes: Semester & Credits */}
                      <div className="mt-3 flex items-center gap-2 text-xs text-neutral-600 dark:text-neutral-400">
                        <span>Semester {course.semester || 'N/A'}</span>
                        <span aria-hidden="true">·</span>
                        <span>{course.credits || 0} Credits</span>
                        {course.academicYear && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span>{course.academicYear}</span>
                          </>
                        )}
                      </div>

                      {/* Syllabus & Content Metric chips */}
                      <div className="mt-4 pt-3 border-t border-neutral-100 dark:border-neutral-800/80 flex items-center justify-between text-xs text-neutral-500 dark:text-neutral-400 font-mono">
                        <span className="flex items-center gap-1">
                          <Layers className="w-3.5 h-3.5 text-neutral-400" />
                          <span>{course.units?.length || 0} Units</span>
                        </span>
                        <span>·</span>
                        <span>{totalTopics} Topics</span>
                        <span>·</span>
                        <span>{course.courseOutcomes?.length || 0} COs</span>
                      </div>
                    </div>

                    {/* Bottom Actions */}
                    <div className="mt-5 pt-3 border-t border-neutral-100 dark:border-neutral-800/80 flex items-center justify-between">
                      <span className="text-[11px] text-neutral-400 flex items-center gap-1">
                        <Clock className="w-3 h-3" />
                        <span>{formatTimeAgo(course.updatedAt)}</span>
                      </span>

                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => navigate(`/courses/${course.id}`)}
                        rightIcon={<ArrowRight className="w-3.5 h-3.5" />}
                        className="text-indigo-600 dark:text-indigo-400 font-semibold"
                      >
                        Open Hub
                      </Button>
                    </div>
                  </div>
                );
              })}
            </div>
          ) : (
            /* List View */
            <Card padding="none" className="overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-neutral-50 dark:bg-neutral-800/60 border-b border-neutral-200 dark:border-neutral-800 font-semibold text-neutral-600 dark:text-neutral-400">
                    <tr>
                      <th className="py-3 px-4">Code</th>
                      <th className="py-3 px-4">Course Title</th>
                      <th className="py-3 px-4">Department</th>
                      <th className="py-3 px-4">Semester</th>
                      <th className="py-3 px-4 text-center">Units</th>
                      <th className="py-3 px-4 text-center">Topics</th>
                      <th className="py-3 px-4">Status</th>
                      <th className="py-3 px-4">Updated</th>
                      <th className="py-3 px-4 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-neutral-100 dark:divide-neutral-800 text-neutral-700 dark:text-neutral-300">
                    {filteredCourses.map(course => {
                      const totalTopics = course.units
                        ? course.units.reduce((acc, u) => acc + (u.topics?.length || 0), 0)
                        : 0;

                      return (
                        <tr
                          key={course.id}
                          className="hover:bg-neutral-50/80 dark:hover:bg-neutral-800/40 transition-colors"
                        >
                          <td className="py-3 px-4 font-mono font-bold text-indigo-700 dark:text-indigo-400">
                            {course.courseCode}
                          </td>
                          <td className="py-3 px-4 font-medium text-neutral-900 dark:text-neutral-100 max-w-xs truncate">
                            <span
                              onClick={() => navigate(`/courses/${course.id}`)}
                              className="cursor-pointer hover:text-indigo-600 dark:hover:text-indigo-400 hover:underline"
                            >
                              {course.title}
                            </span>
                          </td>
                          <td className="py-3 px-4 text-neutral-500 dark:text-neutral-400">
                            {course.department}
                          </td>
                          <td className="py-3 px-4">
                            Sem {course.semester} ({course.credits}cr)
                          </td>
                          <td className="py-3 px-4 text-center font-mono font-medium">
                            {course.units?.length || 0}
                          </td>
                          <td className="py-3 px-4 text-center font-mono font-medium">
                            {totalTopics}
                          </td>
                          <td className="py-3 px-4">
                            <span
                              className={`text-[10px] font-semibold px-2 py-0.5 rounded-full ${
                                course.status === 'active'
                                  ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300'
                                  : 'bg-neutral-100 text-neutral-600 dark:bg-neutral-800 dark:text-neutral-400'
                              }`}
                            >
                              {course.status === 'active' ? 'Active' : 'Archived'}
                            </span>
                          </td>
                          <td className="py-3 px-4 text-neutral-400 text-[11px]">
                            {formatTimeAgo(course.updatedAt)}
                          </td>
                          <td className="py-3 px-4 text-right">
                            <div className="flex items-center justify-end gap-1.5">
                              <Button
                                variant="outline"
                                size="sm"
                                onClick={() => navigate(`/courses/${course.id}`)}
                              >
                                View
                              </Button>
                              <button
                                type="button"
                                onClick={() => navigate(`/courses/${course.id}/edit`)}
                                className="p-1.5 text-neutral-400 hover:text-neutral-700 dark:hover:text-neutral-200 rounded"
                                title="Edit"
                              >
                                <Edit className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => handleDuplicate(course)}
                                className="p-1.5 text-neutral-400 hover:text-indigo-600 dark:hover:text-indigo-400 rounded"
                                title="Duplicate"
                              >
                                <Copy className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => setCourseToDelete(course)}
                                className="p-1.5 text-neutral-400 hover:text-red-600 dark:hover:text-red-400 rounded"
                                title="Delete"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </Card>
          )}
        </>
      )}

      {/* Delete Course Confirmation Modal (Section 18) */}
      <ConfirmDialog
        isOpen={Boolean(courseToDelete)}
        onClose={() => setCourseToDelete(null)}
        onConfirm={handleConfirmDelete}
        title="Delete Course?"
        message="This will remove the course and its syllabus, units, topics, outcomes and references from this demo account."
        confirmLabel="Delete Course"
        cancelLabel="Cancel"
        variant="danger"
        isLoading={isDeleting}
      />
    </div>
  );
};
