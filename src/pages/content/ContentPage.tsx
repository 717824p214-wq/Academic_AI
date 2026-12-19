import React, { useState, useMemo } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { useContent } from '../../context/ContentContext';
import { useCourses } from '../../context/CourseContext';
import { ContentType, ContentStatus, GeneratedContent } from '../../types/content';
import { Card, CardHeader } from '../../components/ui/Card';
import { Button } from '../../components/ui/Button';
import { Input } from '../../components/ui/Input';
import { Select } from '../../components/ui/Select';
import { ConfirmDialog } from '../../components/feedback/ConfirmDialog';
import { EmptyState } from '../../components/ui/EmptyState';
import { formatTimeAgo } from '../../utils/formatters';
import {
  Sparkles,
  HelpCircle,
  FileCheck2,
  Users2,
  BookMarked,
  Search,
  FilterX,
  Plus,
  ArrowRight,
  ExternalLink,
  Edit,
  Copy,
  Trash2,
  CheckCircle,
  Clock,
  Layers,
  BookOpen,
  CheckCircle2,
  FileText,
} from 'lucide-react';

export const ContentPage: React.FC = () => {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const preselectedCourseId = searchParams.get('courseId');

  const {
    contents,
    isLoading,
    stats,
    deleteContent,
    duplicateContent,
    approveContent,
  } = useContent();

  const { courses } = useCourses();

  // Search & Filter state
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedType, setSelectedType] = useState<string>('all');
  const [selectedStatus, setSelectedStatus] = useState<string>('all');
  const [selectedCourse, setSelectedCourse] = useState<string>(preselectedCourseId || 'all');

  // Deletion modal state
  const [contentToDelete, setContentToDelete] = useState<GeneratedContent | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);

  // Four Content Type Navigation Cards
  const contentTypeCards = [
    {
      type: 'mcq' as ContentType,
      title: 'MCQ',
      subtitle: 'Create multiple-choice questions.',
      description: 'Single/multiple correct answer banks, distractors, Bloom distribution, and full pedagogical explanations.',
      icon: HelpCircle,
      route: '/content/create/mcq',
      gradient: 'from-blue-500/10 via-indigo-500/5 to-transparent',
      accentColor: 'text-indigo-600 dark:text-indigo-400',
      badge: 'Assessment Ready',
    },
    {
      type: 'assessment' as ContentType,
      title: 'Assessment',
      subtitle: 'Create structured assessments.',
      description: 'Summative & formative exams with customizable mark rubrics, duration, and question type mixtures.',
      icon: FileCheck2,
      route: '/content/create/assessment',
      gradient: 'from-emerald-500/10 via-teal-500/5 to-transparent',
      accentColor: 'text-emerald-600 dark:text-emerald-400',
      badge: 'Evaluation Rubrics',
    },
    {
      type: 'activity' as ContentType,
      title: 'Activity',
      subtitle: 'Create classroom learning activities.',
      description: 'Interactive group tasks, problem-solving clinics, debates, and peer review lab exercises.',
      icon: Users2,
      route: '/content/create/activity',
      gradient: 'from-amber-500/10 via-orange-500/5 to-transparent',
      accentColor: 'text-amber-600 dark:text-amber-400',
      badge: 'Active Learning',
    },
    {
      type: 'learning-material' as ContentType,
      title: 'Learning Material',
      subtitle: 'Create structured teaching/learning material.',
      description: 'Structured lecture modules, study notes, topic expositions, worked examples, and review questions.',
      icon: BookMarked,
      route: '/content/create/material',
      gradient: 'from-purple-500/10 via-pink-500/5 to-transparent',
      accentColor: 'text-purple-600 dark:text-purple-400',
      badge: 'Curriculum Aligned',
    },
  ];

  // Filtered Content
  const filteredContents = useMemo(() => {
    return contents.filter(item => {
      // Type match
      if (selectedType !== 'all' && item.contentType !== selectedType) return false;
      // Status match
      if (selectedStatus !== 'all' && item.status !== selectedStatus) return false;
      // Course match
      if (selectedCourse !== 'all' && item.courseId !== selectedCourse) return false;

      // Query match
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        const titleMatch = item.title.toLowerCase().includes(q);
        const codeMatch = item.courseCode.toLowerCase().includes(q);
        const unitMatch = (item.unitTitle || '').toLowerCase().includes(q);
        return titleMatch || codeMatch || unitMatch;
      }

      return true;
    });
  }, [contents, selectedType, selectedStatus, selectedCourse, searchQuery]);

  const handleConfirmDelete = async () => {
    if (!contentToDelete) return;
    setIsDeleting(true);
    try {
      await deleteContent(contentToDelete.id);
      setContentToDelete(null);
    } finally {
      setIsDeleting(false);
    }
  };

  const handleDuplicate = async (contentId: string, e: React.MouseEvent) => {
    e.stopPropagation();
    await duplicateContent(contentId);
  };

  const handleApprove = async (contentId: string, e: React.MouseEvent) => {
    e.stopPropagation();
    await approveContent(contentId);
  };

  const getTypeIcon = (type: ContentType) => {
    switch (type) {
      case 'mcq':
        return <HelpCircle className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />;
      case 'assessment':
        return <FileCheck2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />;
      case 'activity':
        return <Users2 className="w-4 h-4 text-amber-600 dark:text-amber-400" />;
      case 'learning-material':
        return <BookMarked className="w-4 h-4 text-purple-600 dark:text-purple-400" />;
    }
  };

  const getStatusBadge = (status: ContentStatus) => {
    switch (status) {
      case 'approved':
        return (
          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-emerald-100 dark:bg-emerald-950 text-emerald-800 dark:text-emerald-300">
            <CheckCircle className="w-3 h-3" />
            Approved
          </span>
        );
      case 'generated':
        return (
          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-indigo-100 dark:bg-indigo-950 text-indigo-800 dark:text-indigo-300">
            <Sparkles className="w-3 h-3" />
            Generated
          </span>
        );
      case 'draft':
        return (
          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-amber-100 dark:bg-amber-950 text-amber-800 dark:text-amber-300">
            <Clock className="w-3 h-3" />
            Draft
          </span>
        );
    }
  };

  return (
    <div className="space-y-8 animate-in fade-in duration-150">
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-indigo-600 dark:text-indigo-400 mb-1">
            <Sparkles className="w-4 h-4" />
            Academic Content Engine · Module 3
          </div>
          <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-neutral-900 dark:text-neutral-100">
            Academic Content & Assessment Workspace
          </h1>
          <p className="text-xs sm:text-sm text-neutral-500 dark:text-neutral-400 mt-1">
            Generate Bloom-aligned MCQs, comprehensive assessments, classroom activities, and structured teaching materials.
          </p>
        </div>

        <div className="flex items-center gap-2.5 shrink-0">
          <Button
            variant="primary"
            size="sm"
            onClick={() => navigate(selectedCourse !== 'all' ? `/content/create?courseId=${selectedCourse}` : '/content/create')}
            leftIcon={<Plus className="w-3.5 h-3.5" />}
          >
            Create Content Wizard
          </Button>
        </div>
      </div>

      {/* SECTION 1: CREATE ACADEMIC CONTENT (Four Large Clickable Cards) */}
      <div>
        <div className="flex items-center justify-between mb-4">
          <div>
            <h2 className="text-base sm:text-lg font-bold text-neutral-900 dark:text-neutral-100">
              Create Academic Content
            </h2>
            <p className="text-xs text-neutral-500 dark:text-neutral-400">
              Select a content modality to configure pedagogical parameters and launch generator.
            </p>
          </div>
          {preselectedCourseId && (
            <span className="text-xs px-2.5 py-1 rounded-full bg-indigo-50 dark:bg-indigo-950 text-indigo-700 dark:text-indigo-300 font-semibold border border-indigo-200 dark:border-indigo-800">
              Course Context: {courses.find(c => c.id === preselectedCourseId)?.courseCode || preselectedCourseId}
            </span>
          )}
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4 sm:gap-5">
          {contentTypeCards.map(card => {
            const Icon = card.icon;
            const targetRoute = preselectedCourseId
              ? `${card.route}?courseId=${preselectedCourseId}`
              : card.route;

            return (
              <div
                key={card.type}
                onClick={() => navigate(targetRoute)}
                className={`
                  group relative cursor-pointer rounded-2xl p-5 border border-neutral-200 dark:border-neutral-800
                  bg-white dark:bg-neutral-900 hover:border-indigo-400 dark:hover:border-indigo-700
                  hover:shadow-lg transition-all duration-200 flex flex-col justify-between overflow-hidden
                `}
              >
                {/* Subtle top background gradient */}
                <div
                  className={`absolute inset-0 bg-gradient-to-b ${card.gradient} pointer-events-none opacity-50 group-hover:opacity-100 transition-opacity`}
                />

                <div className="relative space-y-3">
                  <div className="flex items-center justify-between">
                    <div className="w-11 h-11 rounded-xl bg-neutral-100 dark:bg-neutral-800 flex items-center justify-center group-hover:scale-105 transition-transform shadow-xs">
                      <Icon className={`w-5 h-5 ${card.accentColor}`} />
                    </div>
                    <span className="text-[10px] font-semibold uppercase tracking-wider text-neutral-400 dark:text-neutral-500 px-2 py-0.5 rounded-full bg-neutral-100 dark:bg-neutral-800">
                      {card.badge}
                    </span>
                  </div>

                  <div>
                    <h3 className="text-base font-bold text-neutral-900 dark:text-neutral-100 group-hover:text-indigo-600 dark:group-hover:text-indigo-400 transition-colors">
                      {card.title}
                    </h3>
                    <p className="text-xs font-semibold text-neutral-700 dark:text-neutral-300 mt-0.5">
                      {card.subtitle}
                    </p>
                    <p className="text-xs text-neutral-500 dark:text-neutral-400 mt-2 leading-relaxed line-clamp-2">
                      {card.description}
                    </p>
                  </div>
                </div>

                <div className="relative mt-5 pt-3 border-t border-neutral-100 dark:border-neutral-800/80 flex items-center justify-between text-xs font-semibold text-indigo-600 dark:text-indigo-400 group-hover:text-indigo-700 dark:group-hover:text-indigo-300">
                  <span>Configure & Generate</span>
                  <ArrowRight className="w-3.5 h-3.5 group-hover:translate-x-1 transition-transform" />
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* METRICS STRIP */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 sm:gap-4">
        <div className="p-4 rounded-xl bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800">
          <span className="text-xs font-medium text-neutral-500 dark:text-neutral-400">Total Generated</span>
          <div className="text-2xl font-bold font-mono text-neutral-900 dark:text-neutral-100 mt-1">
            {stats.total}
          </div>
          <span className="text-[11px] text-neutral-400">In institutional repository</span>
        </div>

        <div className="p-4 rounded-xl bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800">
          <span className="text-xs font-medium text-neutral-500 dark:text-neutral-400">Approved Content</span>
          <div className="text-2xl font-bold font-mono text-emerald-600 dark:text-emerald-400 mt-1">
            {stats.approved}
          </div>
          <span className="text-[11px] text-emerald-600 dark:text-emerald-400">Finalized for semester</span>
        </div>

        <div className="p-4 rounded-xl bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800">
          <span className="text-xs font-medium text-neutral-500 dark:text-neutral-400">Drafts in Progress</span>
          <div className="text-2xl font-bold font-mono text-amber-600 dark:text-amber-400 mt-1">
            {stats.drafts}
          </div>
          <span className="text-[11px] text-amber-600 dark:text-amber-400">Editable review banks</span>
        </div>

        <div className="p-4 rounded-xl bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800">
          <span className="text-xs font-medium text-neutral-500 dark:text-neutral-400">Assessments</span>
          <div className="text-2xl font-bold font-mono text-indigo-600 dark:text-indigo-400 mt-1">
            {stats.assessments}
          </div>
          <span className="text-[11px] text-indigo-600 dark:text-indigo-400">Exam & quiz papers</span>
        </div>
      </div>

      {/* SECTION 2: CONTENT REPOSITORY & LIBRARY */}
      <Card padding="md" className="space-y-5">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <h3 className="text-base font-bold text-neutral-900 dark:text-neutral-100">
              Content Library & Repositories
            </h3>
            <p className="text-xs text-neutral-500 dark:text-neutral-400">
              Browse, filter, edit, and approve all generated academic items for your curriculum courses.
            </p>
          </div>

          {/* Quick type filter tabs */}
          <div className="flex flex-wrap items-center gap-1 bg-neutral-100 dark:bg-neutral-800 p-1 rounded-xl">
            {[
              { id: 'all', label: 'All Items' },
              { id: 'mcq', label: 'MCQs' },
              { id: 'assessment', label: 'Assessments' },
              { id: 'activity', label: 'Activities' },
              { id: 'learning-material', label: 'Materials' },
            ].map(tab => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setSelectedType(tab.id)}
                className={`
                  px-3 py-1.5 text-xs font-semibold rounded-lg transition-colors
                  ${
                    selectedType === tab.id
                      ? 'bg-white dark:bg-neutral-900 text-indigo-600 dark:text-indigo-400 shadow-xs'
                      : 'text-neutral-600 dark:text-neutral-400 hover:text-neutral-900 dark:hover:text-neutral-100'
                  }
                `}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        {/* Filter controls bar */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-2">
          <Input
            placeholder="Search by topic, keyword, or course..."
            value={searchQuery}
            onChange={e => setSearchQuery(e.target.value)}
            leftIcon={<Search className="w-4 h-4 text-neutral-400" />}
          />

          <Select
            value={selectedStatus}
            onChange={e => setSelectedStatus(e.target.value)}
            options={[
              { value: 'all', label: 'All Lifecycle Statuses' },
              { value: 'approved', label: 'Approved Only' },
              { value: 'generated', label: 'Generated Only' },
              { value: 'draft', label: 'Drafts Only' },
            ]}
          />

          <Select
            value={selectedCourse}
            onChange={e => setSelectedCourse(e.target.value)}
            options={[
              { value: 'all', label: 'All Curriculum Courses' },
              ...courses.map(c => ({
                value: c.id,
                label: `${c.courseCode}: ${c.title}`,
              })),
            ]}
          />
        </div>

        {/* Contents Table / List */}
        {filteredContents.length === 0 ? (
          <EmptyState
            icon={<Sparkles className="w-10 h-10 text-neutral-400" />}
            title="No academic content found"
            description={
              searchQuery || selectedType !== 'all' || selectedStatus !== 'all' || selectedCourse !== 'all'
                ? 'Try adjusting your search criteria or clear active filters.'
                : 'No content generated yet. Launch one of the cards above to generate questions or lecture notes.'
            }
            actionLabel="Reset Filters"
            onAction={() => {
              setSearchQuery('');
              setSelectedType('all');
              setSelectedStatus('all');
              setSelectedCourse('all');
            }}
          />
        ) : (
          <div className="divide-y divide-neutral-100 dark:divide-neutral-800 border-t border-neutral-100 dark:border-neutral-800">
            {filteredContents.map(item => {
              const qCount =
                item.content.questions?.length ||
                item.content.assessmentQuestions?.length ||
                item.content.material?.sections?.length ||
                (item.content.activity ? 1 : 0);

              return (
                <div
                  key={item.id}
                  onClick={() => navigate(`/content/${item.id}`)}
                  className="py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4 cursor-pointer hover:bg-neutral-50/70 dark:hover:bg-neutral-800/40 p-3 rounded-xl transition-colors group"
                >
                  <div className="flex items-start gap-3.5 min-w-0">
                    <div className="w-9 h-9 rounded-lg bg-neutral-100 dark:bg-neutral-800 flex items-center justify-center shrink-0 mt-0.5">
                      {getTypeIcon(item.contentType)}
                    </div>

                    <div className="min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-xs font-mono font-bold text-indigo-600 dark:text-indigo-400">
                          {item.courseCode}
                        </span>
                        <span className="text-neutral-300 dark:text-neutral-700">·</span>
                        <span className="text-xs font-semibold text-neutral-900 dark:text-neutral-100 group-hover:text-indigo-600 dark:group-hover:text-indigo-400 transition-colors truncate">
                          {item.title}
                        </span>
                        {getStatusBadge(item.status)}
                      </div>

                      <div className="flex flex-wrap items-center gap-2 text-[11px] text-neutral-500 dark:text-neutral-400">
                        <span>{item.courseTitle}</span>
                        {item.unitTitle && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="truncate max-w-[200px]">{item.unitTitle}</span>
                          </>
                        )}
                        <span aria-hidden="true">·</span>
                        <span className="font-mono">{qCount} {item.contentType === 'mcq' ? 'Questions' : item.contentType === 'assessment' ? 'Items' : item.contentType === 'activity' ? 'Activity' : 'Sections'}</span>
                        <span aria-hidden="true">·</span>
                        <span>Updated {formatTimeAgo(item.updatedAt)}</span>
                      </div>
                    </div>
                  </div>

                  {/* Actions bar */}
                  <div className="flex items-center gap-1.5 shrink-0 self-end sm:self-center">
                    {item.status !== 'approved' && (
                      <Button
                        variant="subtle"
                        size="sm"
                        onClick={e => handleApprove(item.id, e)}
                        leftIcon={<CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />}
                        title="Approve this content"
                      >
                        Approve
                      </Button>
                    )}

                    <Button
                      variant="outline"
                      size="sm"
                      onClick={e => {
                        e.stopPropagation();
                        navigate(`/content/${item.id}/edit`);
                      }}
                      leftIcon={<Edit className="w-3.5 h-3.5" />}
                    >
                      Edit
                    </Button>

                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={e => handleDuplicate(item.id, e)}
                      title="Duplicate as draft"
                    >
                      <Copy className="w-3.5 h-3.5 text-neutral-500" />
                    </Button>

                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={e => {
                        e.stopPropagation();
                        setContentToDelete(item);
                      }}
                      className="text-neutral-400 hover:text-red-600 dark:hover:text-red-400"
                      title="Delete item"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </Button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </Card>

      {/* Delete Confirmation Modal */}
      <ConfirmDialog
        isOpen={Boolean(contentToDelete)}
        onClose={() => setContentToDelete(null)}
        onConfirm={handleConfirmDelete}
        title="Delete Academic Content?"
        message={`Are you sure you want to remove "${contentToDelete?.title}" from your repository? This action cannot be undone.`}
        confirmLabel="Delete Content"
        cancelLabel="Cancel"
        variant="danger"
        isLoading={isDeleting}
      />
    </div>
  );
};
