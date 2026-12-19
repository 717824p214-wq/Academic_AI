import React, { useState, useEffect, useMemo } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { useCourses } from '../../context/CourseContext';
import { useContent } from '../../context/ContentContext';
import { useToast } from '../../context/ToastContext';
import {
  Course,
  Unit,
  Topic,
  CourseOutcome,
  ReferenceResource,
  BloomTaxonomyLevel,
  ReferenceResourceType,
} from '../../types/course';
import { Card, CardHeader } from '../../components/ui/Card';
import { Button } from '../../components/ui/Button';
import { Input } from '../../components/ui/Input';
import { Select } from '../../components/ui/Select';
import { Modal } from '../../components/ui/Modal';
import { ConfirmDialog } from '../../components/feedback/ConfirmDialog';
import { EmptyState } from '../../components/ui/EmptyState';
import { formatTimeAgo } from '../../utils/formatters';
import {
  BookOpen,
  ArrowLeft,
  ArrowRight,
  Edit,
  Copy,
  Archive,
  RotateCcw,
  Trash2,
  Sparkles,
  Layers,
  FileText,
  ListTree,
  Target,
  Bookmark,
  Plus,
  ChevronDown,
  ChevronUp,
  Clock,
  ExternalLink,
  Save,
  X,
  CheckCircle2,
  GraduationCap,
  MoveUp,
  MoveDown,
  Link as LinkIcon,
  HelpCircle,
  FileCheck2,
  Users2,
  BookMarked,
  FileCode,
} from 'lucide-react';

export const CourseDetailPage: React.FC = () => {
  const { courseId } = useParams<{ courseId: string }>();
  const navigate = useNavigate();

  const {
    getCourseById,
    updateCourse,
    deleteCourse,
    duplicateCourse,
    archiveCourse,
    restoreCourse,
    updateSyllabus,
    addUnit,
    updateUnit,
    deleteUnit,
    reorderUnits,
    addTopic,
    updateTopic,
    deleteTopic,
    addOutcome,
    updateOutcome,
    deleteOutcome,
    addReference,
    updateReference,
    deleteReference,
  } = useCourses();

  const { success, error: toastError } = useToast();

  const course = getCourseById(courseId || '');
  const { getContentsByCourse } = useContent();

  const courseContents = useMemo(() => {
    return course ? getContentsByCourse(course.id) : [];
  }, [course, getContentsByCourse]);

  const contentCounts = useMemo(() => {
    return {
      mcq: courseContents.filter(c => c.contentType === 'mcq').length,
      assessment: courseContents.filter(c => c.contentType === 'assessment').length,
      activity: courseContents.filter(c => c.contentType === 'activity').length,
      material: courseContents.filter(c => c.contentType === 'learning-material').length,
    };
  }, [courseContents]);

  // Active Tab: 'overview' | 'syllabus' | 'units' | 'outcomes' | 'references' | 'content'
  const [activeTab, setActiveTab] = useState<
    'overview' | 'syllabus' | 'units' | 'outcomes' | 'references' | 'content'
  >('overview');

  // Expanded Units State (unit IDs)
  const [expandedUnitIds, setExpandedUnitIds] = useState<Record<string, boolean>>({});

  // Syllabus Editor State
  const [isEditingSyllabus, setIsEditingSyllabus] = useState(false);
  const [syllabusDraft, setSyllabusDraft] = useState('');
  const [isSavingSyllabus, setIsSavingSyllabus] = useState(false);

  // Course Actions Modals
  const [isDeleteDialogOpen, setIsDeleteDialogOpen] = useState(false);
  const [isDeletingCourse, setIsDeletingCourse] = useState(false);

  // Unit Modal State
  const [unitModalMode, setUnitModalMode] = useState<'add' | 'edit' | null>(null);
  const [editingUnitId, setEditingUnitId] = useState<string | null>(null);
  const [unitForm, setUnitForm] = useState({ unitNumber: 1, title: '', description: '' });
  const [unitToDelete, setUnitToDelete] = useState<Unit | null>(null);

  // Topic Modal State
  const [topicModalUnitId, setTopicModalUnitId] = useState<string | null>(null);
  const [editingTopicId, setEditingTopicId] = useState<string | null>(null);
  const [topicForm, setTopicForm] = useState({ title: '', description: '', estimatedHours: 3 });
  const [topicToDelete, setTopicToDelete] = useState<{ unitId: string; topic: Topic } | null>(null);

  // Outcome Modal State
  const [outcomeModalMode, setOutcomeModalMode] = useState<'add' | 'edit' | null>(null);
  const [editingOutcomeId, setEditingOutcomeId] = useState<string | null>(null);
  const [outcomeForm, setOutcomeForm] = useState<{
    code: string;
    description: string;
    bloomLevel: BloomTaxonomyLevel;
  }>({
    code: 'CO1',
    description: '',
    bloomLevel: 'Understand',
  });
  const [outcomeToDelete, setOutcomeToDelete] = useState<CourseOutcome | null>(null);

  // Reference Modal State
  const [refModalMode, setRefModalMode] = useState<'add' | 'edit' | null>(null);
  const [editingRefId, setEditingRefId] = useState<string | null>(null);
  const [isCustomResource, setIsCustomResource] = useState(false);
  const [refForm, setRefForm] = useState({
    title: '',
    author: '',
    type: 'book' as ReferenceResourceType,
    url: '',
    description: '',
    publisher: '',
    year: 2024,
    edition: '',
  });
  const [refToDelete, setRefToDelete] = useState<{ ref: ReferenceResource; isCustom: boolean } | null>(null);

  // Auto-expand all units initially
  useEffect(() => {
    if (course?.units) {
      const initialMap: Record<string, boolean> = {};
      course.units.forEach(u => {
        initialMap[u.id] = true;
      });
      setExpandedUnitIds(initialMap);
    }
  }, [course?.units?.length]);

  if (!course) {
    return (
      <div className="py-12 text-center max-w-lg mx-auto">
        <Card padding="lg">
          <HelpCircle className="w-10 h-10 text-neutral-400 mx-auto mb-3" />
          <h2 className="text-base font-bold text-neutral-900 dark:text-neutral-100">
            Course Not Found
          </h2>
          <p className="mt-1 text-xs text-neutral-500 dark:text-neutral-400 mb-5">
            The requested course could not be located in your academic curriculum.
          </p>
          <Button variant="primary" size="sm" onClick={() => navigate('/courses')}>
            Return to My Courses
          </Button>
        </Card>
      </div>
    );
  }

  // Calculated statistics
  const totalTopics = course.units.reduce((acc, u) => acc + (u.topics?.length || 0), 0);
  const totalHours = course.units.reduce(
    (acc, u) => acc + u.topics.reduce((tAcc, t) => tAcc + (t.estimatedHours || 0), 0),
    0
  );

  // --- Actions ---
  const handleDuplicate = async () => {
    try {
      const duplicated = await duplicateCourse(course.id);
      success(`Course duplicated as "${duplicated.courseCode}".`, 'Course Duplicated');
      navigate(`/courses/${duplicated.id}`);
    } catch (err: any) {
      toastError(err.message || 'Failed to duplicate course.', 'Error');
    }
  };

  const handleToggleArchive = async () => {
    try {
      if (course.status === 'active') {
        await archiveCourse(course.id);
        success(`Course "${course.courseCode}" archived.`, 'Course Archived');
      } else {
        await restoreCourse(course.id);
        success(`Course "${course.courseCode}" restored.`, 'Course Restored');
      }
    } catch (err: any) {
      toastError(err.message || 'Failed to change archive state.', 'Error');
    }
  };

  const handleConfirmDeleteCourse = async () => {
    setIsDeletingCourse(true);
    try {
      await deleteCourse(course.id);
      setIsDeleteDialogOpen(false);
      success(`Course "${course.courseCode}" deleted.`, 'Course Deleted');
      navigate('/courses');
    } catch (err: any) {
      toastError(err.message || 'Failed to delete course.', 'Error');
    } finally {
      setIsDeletingCourse(false);
    }
  };

  // Syllabus Save
  const handleSaveSyllabus = async () => {
    setIsSavingSyllabus(true);
    try {
      await updateSyllabus(course.id, syllabusDraft);
      setIsEditingSyllabus(false);
      success('Course syllabus updated successfully.', 'Syllabus Saved');
    } catch (err: any) {
      toastError(err.message || 'Failed to save syllabus.', 'Error');
    } finally {
      setIsSavingSyllabus(false);
    }
  };

  // --- UNIT HANDLERS ---
  const handleOpenAddUnit = () => {
    const nextNum = course.units.length > 0 ? Math.max(...course.units.map(u => u.unitNumber)) + 1 : 1;
    setUnitForm({ unitNumber: nextNum, title: '', description: '' });
    setEditingUnitId(null);
    setUnitModalMode('add');
  };

  const handleOpenEditUnit = (unit: Unit) => {
    setUnitForm({ unitNumber: unit.unitNumber, title: unit.title, description: unit.description || '' });
    setEditingUnitId(unit.id);
    setUnitModalMode('edit');
  };

  const handleSaveUnit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!unitForm.title.trim()) return;

    try {
      if (unitModalMode === 'edit' && editingUnitId) {
        await updateUnit(course.id, editingUnitId, {
          unitNumber: unitForm.unitNumber,
          title: unitForm.title.trim(),
          description: unitForm.description.trim(),
        });
        success('Unit updated successfully.', 'Unit Saved');
      } else {
        await addUnit(course.id, {
          unitNumber: unitForm.unitNumber,
          title: unitForm.title.trim(),
          description: unitForm.description.trim(),
        });
        success('New unit added to course.', 'Unit Created');
      }
      setUnitModalMode(null);
    } catch (err: any) {
      toastError(err.message || 'Failed to save unit.', 'Error');
    }
  };

  const handleConfirmDeleteUnit = async () => {
    if (!unitToDelete) return;
    try {
      await deleteUnit(course.id, unitToDelete.id);
      setUnitToDelete(null);
      success(`Unit ${unitToDelete.unitNumber} deleted.`, 'Unit Removed');
    } catch (err: any) {
      toastError(err.message || 'Failed to delete unit.', 'Error');
    }
  };

  // --- TOPIC HANDLERS ---
  const handleOpenAddTopic = (unitId: string) => {
    setTopicModalUnitId(unitId);
    setEditingTopicId(null);
    setTopicForm({ title: '', description: '', estimatedHours: 3 });
  };

  const handleOpenEditTopic = (unitId: string, topic: Topic) => {
    setTopicModalUnitId(unitId);
    setEditingTopicId(topic.id);
    setTopicForm({
      title: topic.title,
      description: topic.description || '',
      estimatedHours: topic.estimatedHours || 3,
    });
  };

  const handleSaveTopic = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!topicModalUnitId || !topicForm.title.trim()) return;

    try {
      if (editingTopicId) {
        await updateTopic(course.id, topicModalUnitId, editingTopicId, {
          title: topicForm.title.trim(),
          description: topicForm.description.trim(),
          estimatedHours: Number(topicForm.estimatedHours) || 0,
        });
        success('Topic updated.', 'Saved');
      } else {
        await addTopic(course.id, topicModalUnitId, {
          title: topicForm.title.trim(),
          description: topicForm.description.trim(),
          estimatedHours: Number(topicForm.estimatedHours) || 0,
        });
        success('New topic added to unit.', 'Topic Created');
      }
      setTopicModalUnitId(null);
    } catch (err: any) {
      toastError(err.message || 'Failed to save topic.', 'Error');
    }
  };

  const handleConfirmDeleteTopic = async () => {
    if (!topicToDelete) return;
    try {
      await deleteTopic(course.id, topicToDelete.unitId, topicToDelete.topic.id);
      setTopicToDelete(null);
      success('Topic deleted.', 'Topic Removed');
    } catch (err: any) {
      toastError(err.message || 'Failed to delete topic.', 'Error');
    }
  };

  // --- OUTCOME HANDLERS ---
  const handleOpenAddOutcome = () => {
    const nextCode = `CO${course.courseOutcomes.length + 1}`;
    setOutcomeForm({ code: nextCode, description: '', bloomLevel: 'Understand' });
    setEditingOutcomeId(null);
    setOutcomeModalMode('add');
  };

  const handleOpenEditOutcome = (outcome: CourseOutcome) => {
    setOutcomeForm({
      code: outcome.code,
      description: outcome.description,
      bloomLevel: (outcome.bloomLevel as BloomTaxonomyLevel) || 'Understand',
    });
    setEditingOutcomeId(outcome.id);
    setOutcomeModalMode('edit');
  };

  const handleSaveOutcome = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!outcomeForm.description.trim()) return;

    try {
      if (outcomeModalMode === 'edit' && editingOutcomeId) {
        await updateOutcome(course.id, editingOutcomeId, {
          code: outcomeForm.code.trim(),
          description: outcomeForm.description.trim(),
          bloomLevel: outcomeForm.bloomLevel,
        });
        success('Course outcome updated.', 'Outcome Saved');
      } else {
        await addOutcome(course.id, {
          code: outcomeForm.code.trim(),
          description: outcomeForm.description.trim(),
          bloomLevel: outcomeForm.bloomLevel,
        });
        success('Course outcome added.', 'Outcome Created');
      }
      setOutcomeModalMode(null);
    } catch (err: any) {
      toastError(err.message || 'Failed to save outcome.', 'Error');
    }
  };

  const handleConfirmDeleteOutcome = async () => {
    if (!outcomeToDelete) return;
    try {
      await deleteOutcome(course.id, outcomeToDelete.id);
      setOutcomeToDelete(null);
      success(`Course outcome "${outcomeToDelete.code}" deleted.`, 'Outcome Removed');
    } catch (err: any) {
      toastError(err.message || 'Failed to delete outcome.', 'Error');
    }
  };

  // --- REFERENCE HANDLERS ---
  const handleOpenAddReference = (isCustom: boolean = false) => {
    setIsCustomResource(isCustom);
    setEditingRefId(null);
    setRefForm({
      title: '',
      author: '',
      type: isCustom ? 'notes' : 'book',
      url: '',
      description: '',
      publisher: '',
      year: 2024,
      edition: '',
    });
    setRefModalMode('add');
  };

  const handleOpenEditReference = (resource: ReferenceResource, isCustom: boolean) => {
    setIsCustomResource(isCustom);
    setEditingRefId(resource.id);
    setRefForm({
      title: resource.title,
      author: resource.author || '',
      type: resource.type,
      url: resource.url || '',
      description: resource.description || '',
      publisher: resource.publisher || '',
      year: resource.year || 2024,
      edition: resource.edition || '',
    });
    setRefModalMode('edit');
  };

  const handleSaveReference = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!refForm.title.trim()) return;

    try {
      if (refModalMode === 'edit' && editingRefId) {
        await updateReference(
          course.id,
          editingRefId,
          {
            title: refForm.title.trim(),
            author: refForm.author.trim(),
            type: refForm.type,
            url: refForm.url.trim(),
            description: refForm.description.trim(),
            publisher: refForm.publisher.trim(),
            year: Number(refForm.year) || undefined,
            edition: refForm.edition.trim(),
            isCustom: isCustomResource,
          },
          isCustomResource
        );
        success('Resource updated.', 'Saved');
      } else {
        await addReference(course.id, {
          title: refForm.title.trim(),
          author: refForm.author.trim(),
          type: refForm.type,
          url: refForm.url.trim(),
          description: refForm.description.trim(),
          publisher: refForm.publisher.trim(),
          year: Number(refForm.year) || undefined,
          edition: refForm.edition.trim(),
          isCustom: isCustomResource,
        });
        success('New resource added.', 'Resource Created');
      }
      setRefModalMode(null);
    } catch (err: any) {
      toastError(err.message || 'Failed to save resource.', 'Error');
    }
  };

  const handleConfirmDeleteReference = async () => {
    if (!refToDelete) return;
    try {
      await deleteReference(course.id, refToDelete.ref.id, refToDelete.isCustom);
      setRefToDelete(null);
      success('Resource removed.', 'Resource Deleted');
    } catch (err: any) {
      toastError(err.message || 'Failed to delete resource.', 'Error');
    }
  };

  const bloomOptions: { value: BloomTaxonomyLevel; label: string }[] = [
    { value: 'Remember', label: 'Level 1: Remember (Recall facts)' },
    { value: 'Understand', label: 'Level 2: Understand (Explain ideas)' },
    { value: 'Apply', label: 'Level 3: Apply (Use information in new situations)' },
    { value: 'Analyze', label: 'Level 4: Analyze (Draw connections among ideas)' },
    { value: 'Evaluate', label: 'Level 5: Evaluate (Justify a stand or decision)' },
    { value: 'Create', label: 'Level 6: Create (Produce new or original work)' },
  ];

  return (
    <div className="space-y-6 animate-in fade-in duration-200">
      {/* Top Header Card */}
      <Card padding="lg" className="border-neutral-200 dark:border-neutral-800">
        <div className="flex flex-col lg:flex-row items-start lg:items-center justify-between gap-5">
          <div className="space-y-2">
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => navigate('/courses')}
                className="inline-flex items-center gap-1 text-xs text-neutral-500 hover:text-neutral-900 dark:hover:text-neutral-200 transition-colors mr-1"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                <span>My Courses</span>
              </button>
              <span className="font-mono text-xs font-bold px-2 py-0.5 rounded bg-indigo-50 text-indigo-700 dark:bg-indigo-950/80 dark:text-indigo-300 border border-indigo-200 dark:border-indigo-800">
                {course.courseCode}
              </span>
              <span
                className={`text-[10px] font-semibold px-2 py-0.5 rounded-full ${
                  course.status === 'active'
                    ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300'
                    : 'bg-amber-50 text-amber-700 dark:bg-amber-950 dark:text-amber-300'
                }`}
              >
                {course.status === 'active' ? 'Active Course' : 'Archived'}
              </span>
            </div>

            <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-neutral-900 dark:text-neutral-100">
              {course.title}
            </h1>

            <div className="flex flex-wrap items-center gap-2 text-xs text-neutral-500 dark:text-neutral-400">
              <span>{course.department}</span>
              {course.program && (
                <>
                  <span aria-hidden="true">·</span>
                  <span>{course.program}</span>
                </>
              )}
              <span aria-hidden="true">·</span>
              <span>Semester {course.semester}</span>
              <span aria-hidden="true">·</span>
              <span>{course.credits} Credits</span>
              {course.academicYear && (
                <>
                  <span aria-hidden="true">·</span>
                  <span>{course.academicYear}</span>
                </>
              )}
            </div>
          </div>

          {/* Action Buttons Bar */}
          <div className="flex flex-wrap items-center gap-2.5">
            <Button
              variant="outline"
              size="sm"
              onClick={() => navigate(`/courses/${course.id}/edit`)}
              leftIcon={<Edit className="w-3.5 h-3.5" />}
            >
              Edit Course
            </Button>

            <Button
              variant="outline"
              size="sm"
              onClick={handleDuplicate}
              leftIcon={<Copy className="w-3.5 h-3.5" />}
            >
              Duplicate
            </Button>

            <Button
              variant="outline"
              size="sm"
              onClick={handleToggleArchive}
              leftIcon={course.status === 'active' ? <Archive className="w-3.5 h-3.5" /> : <RotateCcw className="w-3.5 h-3.5" />}
            >
              {course.status === 'active' ? 'Archive' : 'Restore'}
            </Button>

            <Button
              variant="ghost"
              size="sm"
              onClick={() => setIsDeleteDialogOpen(true)}
              className="text-red-600 hover:text-red-700 hover:bg-red-50 dark:hover:bg-red-950/40"
              leftIcon={<Trash2 className="w-3.5 h-3.5" />}
            >
              Delete
            </Button>

            {/* Section 32: Create Content for this Course */}
            <Button
              variant="primary"
              size="sm"
              onClick={() => navigate(`/content/create?courseId=${course.id}`)}
              leftIcon={<Sparkles className="w-3.5 h-3.5" />}
            >
              Create Content
            </Button>
          </div>
        </div>

        {/* Tab Navigation (Section 26 & 32) */}
        <div className="flex items-center gap-1 border-t border-neutral-200 dark:border-neutral-800 mt-6 pt-2 overflow-x-auto">
          {[
            { id: 'overview', label: 'Overview', icon: BookOpen },
            { id: 'syllabus', label: 'Syllabus', icon: FileText },
            { id: 'units', label: `Units & Topics (${course.units.length})`, icon: Layers },
            { id: 'outcomes', label: `Outcomes (${course.courseOutcomes.length})`, icon: Target },
            { id: 'references', label: `References (${(course.references.length || 0) + (course.customResources?.length || 0)})`, icon: Bookmark },
            { id: 'content', label: `Generated Content (${courseContents.length})`, icon: Sparkles },
          ].map(tab => {
            const Icon = tab.icon;
            const isActive = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id as any)}
                className={`
                  flex items-center gap-2 px-3.5 py-2 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap
                  ${
                    isActive
                      ? 'bg-neutral-100 dark:bg-neutral-800 text-indigo-600 dark:text-indigo-400'
                      : 'text-neutral-500 hover:text-neutral-900 dark:text-neutral-400 dark:hover:text-neutral-200'
                  }
                `}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>
      </Card>

      {/* --- TAB 1: OVERVIEW --- */}
      {activeTab === 'overview' && (
        <div className="space-y-6">
          {/* Dynamic Statistics Cards */}
          <div className="grid grid-cols-2 sm:grid-cols-5 gap-3.5">
            <div className="bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded-xl p-4">
              <span className="text-xs text-neutral-500 dark:text-neutral-400 block mb-1">Total Units</span>
              <span className="text-2xl font-bold text-neutral-900 dark:text-neutral-100 font-mono">
                {course.units.length}
              </span>
            </div>

            <div className="bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded-xl p-4">
              <span className="text-xs text-neutral-500 dark:text-neutral-400 block mb-1">Total Topics</span>
              <span className="text-2xl font-bold text-neutral-900 dark:text-neutral-100 font-mono">
                {totalTopics}
              </span>
            </div>

            <div className="bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded-xl p-4">
              <span className="text-xs text-neutral-500 dark:text-neutral-400 block mb-1">Course Outcomes</span>
              <span className="text-2xl font-bold text-neutral-900 dark:text-neutral-100 font-mono">
                {course.courseOutcomes.length}
              </span>
            </div>

            <div className="bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded-xl p-4">
              <span className="text-xs text-neutral-500 dark:text-neutral-400 block mb-1">References</span>
              <span className="text-2xl font-bold text-neutral-900 dark:text-neutral-100 font-mono">
                {course.references.length}
              </span>
            </div>

            <div className="bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded-xl p-4 col-span-2 sm:col-span-1">
              <span className="text-xs text-neutral-500 dark:text-neutral-400 block mb-1">Custom Notes</span>
              <span className="text-2xl font-bold text-neutral-900 dark:text-neutral-100 font-mono">
                {course.customResources?.length || 0}
              </span>
            </div>
          </div>

          {/* Description & Metadata Card */}
          <Card padding="lg" className="space-y-4">
            <CardHeader
              title="Course Description & Scope"
              action={
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => navigate(`/courses/${course.id}/edit`)}
                >
                  Edit Information
                </Button>
              }
            />
            <p className="text-xs sm:text-sm text-neutral-700 dark:text-neutral-300 leading-relaxed whitespace-pre-line">
              {course.description || 'No description provided for this course yet.'}
            </p>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-4 border-t border-neutral-100 dark:border-neutral-800 text-xs">
              <div>
                <span className="text-neutral-400 block mb-0.5">Estimated Contact Hours</span>
                <span className="font-semibold text-neutral-900 dark:text-neutral-100 font-mono">
                  {totalHours > 0 ? `${totalHours} Lecture Hours` : `${(course.credits || 0) * 15} Hours (Calculated)`}
                </span>
              </div>
              <div>
                <span className="text-neutral-400 block mb-0.5">Accreditation Mapping</span>
                <span className="font-semibold text-emerald-600 dark:text-emerald-400">
                  Bloom&apos;s Taxonomy Outcome-Based
                </span>
              </div>
              <div>
                <span className="text-neutral-400 block mb-0.5">Last Curriculum Update</span>
                <span className="font-mono text-neutral-700 dark:text-neutral-300">
                  {formatTimeAgo(course.updatedAt)}
                </span>
              </div>
            </div>
          </Card>
        </div>
      )}

      {/* --- TAB 2: SYLLABUS MANAGEMENT (Section 28) --- */}
      {activeTab === 'syllabus' && (
        <Card padding="lg" className="space-y-4">
          <CardHeader
            title="Curriculum Syllabus"
            description="The comprehensive syllabus documentation outlines modules, learning goals, and examination scope."
            action={
              !isEditingSyllabus && (
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => {
                    setSyllabusDraft(course.syllabus || '');
                    setIsEditingSyllabus(true);
                  }}
                  leftIcon={<Edit className="w-3.5 h-3.5" />}
                >
                  Edit Syllabus
                </Button>
              )
            }
          />

          {isEditingSyllabus ? (
            <div className="space-y-4">
              <textarea
                rows={12}
                value={syllabusDraft}
                onChange={e => setSyllabusDraft(e.target.value)}
                placeholder="Enter or paste course syllabus text..."
                className="w-full font-mono text-xs px-3 py-2.5 rounded-lg border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-900 text-neutral-900 dark:text-neutral-100 focus:outline-none focus:ring-2 focus:ring-indigo-500 leading-relaxed"
              />

              <div className="flex items-center justify-end gap-2.5">
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => setIsEditingSyllabus(false)}
                  disabled={isSavingSyllabus}
                >
                  Cancel
                </Button>
                <Button
                  variant="primary"
                  size="sm"
                  onClick={handleSaveSyllabus}
                  isLoading={isSavingSyllabus}
                  leftIcon={<Save className="w-3.5 h-3.5" />}
                >
                  Save Syllabus
                </Button>
              </div>
            </div>
          ) : (
            <div className="p-4 rounded-xl bg-neutral-50 dark:bg-neutral-800/40 border border-neutral-200/80 dark:border-neutral-800">
              {course.syllabus ? (
                <pre className="font-sans text-xs sm:text-sm text-neutral-800 dark:text-neutral-200 whitespace-pre-wrap leading-relaxed">
                  {course.syllabus}
                </pre>
              ) : (
                <div className="py-8 text-center text-xs text-neutral-500 dark:text-neutral-400">
                  <FileText className="w-8 h-8 text-neutral-300 dark:text-neutral-600 mx-auto mb-2" />
                  <p>No syllabus text recorded yet.</p>
                  <Button
                    variant="outline"
                    size="sm"
                    className="mt-3"
                    onClick={() => {
                      setSyllabusDraft('');
                      setIsEditingSyllabus(true);
                    }}
                  >
                    Add Syllabus Content
                  </Button>
                </div>
              )}
            </div>
          )}
        </Card>
      )}

      {/* --- TAB 3: UNITS & TOPICS MANAGEMENT (Sections 29 - 35) --- */}
      {activeTab === 'units' && (
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-sm font-bold text-neutral-900 dark:text-neutral-100">
                Course Units & Topics Breakdown
              </h2>
              <p className="text-xs text-neutral-500 dark:text-neutral-400">
                Organize module units and discrete lecture topics used for question mapping.
              </p>
            </div>
            <Button
              variant="primary"
              size="sm"
              onClick={handleOpenAddUnit}
              leftIcon={<Plus className="w-4 h-4" />}
            >
              Add Unit
            </Button>
          </div>

          {course.units.length === 0 ? (
            <EmptyState
              icon={<Layers className="w-8 h-8 text-neutral-400" />}
              title="No units created yet"
              description="Break your curriculum into logical units and lecture topics."
              actionLabel="+ Add First Unit"
              onAction={handleOpenAddUnit}
            />
          ) : (
            <div className="space-y-4">
              {course.units.map((unit, index) => {
                const isExpanded = expandedUnitIds[unit.id] ?? true;

                return (
                  <Card key={unit.id} padding="none" className="overflow-hidden">
                    {/* Unit Accordion Header */}
                    <div className="p-4 sm:p-5 flex items-start sm:items-center justify-between gap-3 bg-neutral-50/70 dark:bg-neutral-800/40 border-b border-neutral-200/80 dark:border-neutral-800">
                      <div
                        className="flex items-center gap-3 cursor-pointer flex-1 min-w-0"
                        onClick={() =>
                          setExpandedUnitIds(prev => ({ ...prev, [unit.id]: !isExpanded }))
                        }
                      >
                        <button
                          type="button"
                          className="p-1 rounded text-neutral-400 hover:text-neutral-600 dark:hover:text-neutral-200"
                        >
                          {isExpanded ? (
                            <ChevronUp className="w-4 h-4" />
                          ) : (
                            <ChevronDown className="w-4 h-4" />
                          )}
                        </button>

                        <div className="min-w-0">
                          <div className="flex items-center gap-2">
                            <span className="font-mono text-xs font-bold text-indigo-600 dark:text-indigo-400">
                              Unit {unit.unitNumber}
                            </span>
                            <span aria-hidden="true" className="text-neutral-300">·</span>
                            <span className="text-xs text-neutral-500 font-mono">
                              {unit.topics.length} {unit.topics.length === 1 ? 'topic' : 'topics'}
                            </span>
                          </div>
                          <h3 className="text-sm sm:text-base font-semibold text-neutral-900 dark:text-neutral-100 truncate mt-0.5">
                            {unit.title}
                          </h3>
                        </div>
                      </div>

                      {/* Unit Reorder & Action Controls */}
                      <div className="flex items-center gap-1 shrink-0">
                        {/* Up / Down Reorder (Section 33) */}
                        <button
                          type="button"
                          disabled={index === 0}
                          onClick={() => reorderUnits(course.id, unit.id, 'up')}
                          className="p-1 rounded text-neutral-400 hover:text-neutral-700 disabled:opacity-30 disabled:cursor-not-allowed"
                          title="Move Unit Up"
                        >
                          <MoveUp className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          disabled={index === course.units.length - 1}
                          onClick={() => reorderUnits(course.id, unit.id, 'down')}
                          className="p-1 rounded text-neutral-400 hover:text-neutral-700 disabled:opacity-30 disabled:cursor-not-allowed"
                          title="Move Unit Down"
                        >
                          <MoveDown className="w-3.5 h-3.5" />
                        </button>

                        <div className="w-px h-4 bg-neutral-300 dark:bg-neutral-700 mx-1" />

                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => handleOpenAddTopic(unit.id)}
                          leftIcon={<Plus className="w-3.5 h-3.5" />}
                        >
                          Add Topic
                        </Button>

                        <button
                          type="button"
                          onClick={() => handleOpenEditUnit(unit)}
                          className="p-1.5 rounded text-neutral-400 hover:text-neutral-700 dark:hover:text-neutral-200"
                          title="Edit Unit"
                        >
                          <Edit className="w-3.5 h-3.5" />
                        </button>

                        <button
                          type="button"
                          onClick={() => setUnitToDelete(unit)}
                          className="p-1.5 rounded text-neutral-400 hover:text-red-600 dark:hover:text-red-400"
                          title="Delete Unit"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>

                    {/* Unit Description & Topic List */}
                    {isExpanded && (
                      <div className="p-4 sm:p-5 space-y-4">
                        {unit.description && (
                          <p className="text-xs text-neutral-600 dark:text-neutral-400 italic">
                            {unit.description}
                          </p>
                        )}

                        {unit.topics.length === 0 ? (
                          <div className="p-4 text-center rounded-lg border border-dashed border-neutral-200 dark:border-neutral-800 text-xs text-neutral-400">
                            No topics defined in this unit yet.{' '}
                            <button
                              type="button"
                              onClick={() => handleOpenAddTopic(unit.id)}
                              className="text-indigo-600 dark:text-indigo-400 font-semibold hover:underline ml-1"
                            >
                              + Add first topic
                            </button>
                          </div>
                        ) : (
                          <div className="divide-y divide-neutral-100 dark:divide-neutral-800/80 border border-neutral-200/80 dark:border-neutral-800 rounded-lg overflow-hidden">
                            {unit.topics.map((topic, tIdx) => (
                              <div
                                key={topic.id}
                                className="p-3 sm:px-4 flex items-start justify-between gap-3 hover:bg-neutral-50/50 dark:hover:bg-neutral-800/30 transition-colors"
                              >
                                <div className="space-y-0.5 min-w-0">
                                  <div className="flex items-center gap-2">
                                    <span className="font-mono text-[11px] font-semibold text-neutral-400">
                                      {unit.unitNumber}.{tIdx + 1}
                                    </span>
                                    <h4 className="text-xs font-semibold text-neutral-900 dark:text-neutral-100">
                                      {topic.title}
                                    </h4>
                                    {topic.estimatedHours && (
                                      <span className="text-[10px] font-mono text-neutral-400 flex items-center gap-0.5">
                                        <Clock className="w-2.5 h-2.5" />
                                        <span>{topic.estimatedHours}h</span>
                                      </span>
                                    )}
                                  </div>
                                  {topic.description && (
                                    <p className="text-xs text-neutral-500 dark:text-neutral-400 leading-snug">
                                      {topic.description}
                                    </p>
                                  )}
                                </div>

                                <div className="flex items-center gap-1 shrink-0">
                                  <button
                                    type="button"
                                    onClick={() => handleOpenEditTopic(unit.id, topic)}
                                    className="p-1 rounded text-neutral-400 hover:text-neutral-700 dark:hover:text-neutral-200"
                                    title="Edit Topic"
                                  >
                                    <Edit className="w-3 h-3" />
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => setTopicToDelete({ unitId: unit.id, topic })}
                                    className="p-1 rounded text-neutral-400 hover:text-red-600 dark:hover:text-red-400"
                                    title="Delete Topic"
                                  >
                                    <Trash2 className="w-3 h-3" />
                                  </button>
                                </div>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    )}
                  </Card>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* --- TAB 4: COURSE OUTCOMES (Sections 36 - 38) --- */}
      {activeTab === 'outcomes' && (
        <Card padding="lg" className="space-y-4">
          <CardHeader
            title="Course Learning Outcomes (COs)"
            description="Outcome-Based Education (OBE) course outcomes mapped to revised Bloom's Taxonomy cognitive levels."
            action={
              <Button
                variant="primary"
                size="sm"
                onClick={handleOpenAddOutcome}
                leftIcon={<Plus className="w-4 h-4" />}
              >
                Add Outcome
              </Button>
            }
          />

          {course.courseOutcomes.length === 0 ? (
            <EmptyState
              icon={<Target className="w-8 h-8 text-neutral-400" />}
              title="No course outcomes defined"
              description="Define measurable outcomes (e.g. CO1, CO2) to enable Bloom-aligned question bank generation in Module 3."
              actionLabel="+ Add First Outcome"
              onAction={handleOpenAddOutcome}
            />
          ) : (
            <div className="space-y-3">
              {course.courseOutcomes.map(outcome => (
                <div
                  key={outcome.id}
                  className="p-4 rounded-xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-900 flex items-start justify-between gap-4 hover:border-neutral-300 dark:hover:border-neutral-700 transition-colors"
                >
                  <div className="space-y-1.5 min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="font-mono text-xs font-bold px-2 py-0.5 rounded bg-indigo-50 text-indigo-700 dark:bg-indigo-950/80 dark:text-indigo-300 border border-indigo-200 dark:border-indigo-800">
                        {outcome.code}
                      </span>
                      {outcome.bloomLevel && (
                        <span className="text-[11px] font-semibold text-neutral-600 dark:text-neutral-400 bg-neutral-100 dark:bg-neutral-800 px-2 py-0.5 rounded">
                          Bloom: {outcome.bloomLevel}
                        </span>
                      )}
                    </div>
                    <p className="text-xs sm:text-sm text-neutral-800 dark:text-neutral-200 leading-relaxed">
                      {outcome.description}
                    </p>
                  </div>

                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={() => handleOpenEditOutcome(outcome)}
                      className="p-1.5 rounded text-neutral-400 hover:text-neutral-700 dark:hover:text-neutral-200"
                      title="Edit Outcome"
                    >
                      <Edit className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setOutcomeToDelete(outcome)}
                      className="p-1.5 rounded text-neutral-400 hover:text-red-600 dark:hover:text-red-400"
                      title="Delete Outcome"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </Card>
      )}

      {/* --- TAB 5: REFERENCES & CUSTOM RESOURCES (Sections 39 - 41) --- */}
      {activeTab === 'references' && (
        <div className="space-y-6">
          {/* Section A: Standard Reference Books & Literature */}
          <Card padding="lg" className="space-y-4">
            <CardHeader
              title="Prescribed Textbooks & Reference Literature"
              description="Standard reference textbooks and cataloged bibliography recommended for the syllabus."
              action={
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => handleOpenAddReference(false)}
                  leftIcon={<Plus className="w-4 h-4" />}
                >
                  Add Reference Book
                </Button>
              }
            />

            {course.references.length === 0 ? (
              <p className="text-xs text-neutral-400 py-3 italic">
                No textbook references cataloged yet.
              </p>
            ) : (
              <div className="space-y-3">
                {course.references.map(ref => (
                  <div
                    key={ref.id}
                    className="p-3.5 rounded-lg border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-900 flex items-start justify-between gap-4"
                  >
                    <div className="space-y-1 min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="text-xs font-bold text-neutral-900 dark:text-neutral-100">
                          {ref.title}
                        </span>
                        <span className="text-[10px] uppercase font-mono text-neutral-400 bg-neutral-100 dark:bg-neutral-800 px-1.5 py-0.5 rounded">
                          {ref.type}
                        </span>
                      </div>
                      <p className="text-xs text-neutral-600 dark:text-neutral-400">
                        {ref.author}
                        {ref.publisher && ` · ${ref.publisher}`}
                        {ref.year && ` (${ref.year})`}
                        {ref.edition && ` · ${ref.edition} Edition`}
                      </p>
                      {ref.url && (
                        <a
                          href={ref.url}
                          target="_blank"
                          rel="noreferrer"
                          className="text-xs text-indigo-600 dark:text-indigo-400 hover:underline inline-flex items-center gap-1 mt-1"
                        >
                          <span>{ref.url}</span>
                          <ExternalLink className="w-3 h-3" />
                        </a>
                      )}
                    </div>

                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => handleOpenEditReference(ref, false)}
                        className="p-1 rounded text-neutral-400 hover:text-neutral-700"
                        title="Edit Reference"
                      >
                        <Edit className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setRefToDelete({ ref, isCustom: false })}
                        className="p-1 rounded text-neutral-400 hover:text-red-600"
                        title="Delete Reference"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </Card>

          {/* Section B: Custom Faculty Notes & Web Links (Section 41) */}
          <Card padding="lg" className="space-y-4">
            <CardHeader
              title="Faculty Notes & Custom Teaching Resources"
              description="Personal teaching notes, Google Drive lecture slide decks, lab assignment links, and supplementary references."
              action={
                <Button
                  variant="primary"
                  size="sm"
                  onClick={() => handleOpenAddReference(true)}
                  leftIcon={<Plus className="w-4 h-4" />}
                >
                  Add Faculty Resource
                </Button>
              }
            />

            {(course.customResources || []).length === 0 ? (
              <p className="text-xs text-neutral-400 py-3 italic">
                No custom faculty notes or links linked yet.
              </p>
            ) : (
              <div className="space-y-3">
                {course.customResources.map(ref => (
                  <div
                    key={ref.id}
                    className="p-3.5 rounded-lg border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-900 flex items-start justify-between gap-4"
                  >
                    <div className="space-y-1 min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="text-xs font-bold text-neutral-900 dark:text-neutral-100">
                          {ref.title}
                        </span>
                        <span className="text-[10px] uppercase font-mono text-indigo-600 dark:text-indigo-400 bg-indigo-50 dark:bg-indigo-950 px-1.5 py-0.5 rounded">
                          {ref.type}
                        </span>
                      </div>
                      {ref.description && (
                        <p className="text-xs text-neutral-600 dark:text-neutral-400">
                          {ref.description}
                        </p>
                      )}
                      {ref.url && (
                        <a
                          href={ref.url}
                          target="_blank"
                          rel="noreferrer"
                          className="text-xs text-indigo-600 dark:text-indigo-400 hover:underline inline-flex items-center gap-1 mt-1 font-mono"
                        >
                          <LinkIcon className="w-3 h-3" />
                          <span>{ref.url}</span>
                          <ExternalLink className="w-3 h-3" />
                        </a>
                      )}
                    </div>

                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => handleOpenEditReference(ref, true)}
                        className="p-1 rounded text-neutral-400 hover:text-neutral-700"
                        title="Edit Resource"
                      >
                        <Edit className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setRefToDelete({ ref, isCustom: true })}
                        className="p-1 rounded text-neutral-400 hover:text-red-600"
                        title="Delete Resource"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </Card>
        </div>
      )}

      {/* --- TAB 6: GENERATED CONTENT (Section 32) --- */}
      {activeTab === 'content' && (
        <div className="space-y-6">
          {/* Top counts: MCQs, Assessments, Activities, Learning Materials */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
            <div className="p-4 rounded-xl bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800">
              <div className="flex items-center gap-2 text-indigo-600 dark:text-indigo-400">
                <HelpCircle className="w-4 h-4" />
                <span className="text-xs font-semibold">MCQs</span>
              </div>
              <div className="text-2xl font-bold font-mono text-neutral-900 dark:text-neutral-100 mt-1">
                {contentCounts.mcq}
              </div>
              <span className="text-[11px] text-neutral-400">Question sets</span>
            </div>

            <div className="p-4 rounded-xl bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800">
              <div className="flex items-center gap-2 text-emerald-600 dark:text-emerald-400">
                <FileCheck2 className="w-4 h-4" />
                <span className="text-xs font-semibold">Assessments</span>
              </div>
              <div className="text-2xl font-bold font-mono text-neutral-900 dark:text-neutral-100 mt-1">
                {contentCounts.assessment}
              </div>
              <span className="text-[11px] text-neutral-400">Exams & test papers</span>
            </div>

            <div className="p-4 rounded-xl bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800">
              <div className="flex items-center gap-2 text-amber-600 dark:text-amber-400">
                <Users2 className="w-4 h-4" />
                <span className="text-xs font-semibold">Activities</span>
              </div>
              <div className="text-2xl font-bold font-mono text-neutral-900 dark:text-neutral-100 mt-1">
                {contentCounts.activity}
              </div>
              <span className="text-[11px] text-neutral-400">Active class tasks</span>
            </div>

            <div className="p-4 rounded-xl bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800">
              <div className="flex items-center gap-2 text-purple-600 dark:text-purple-400">
                <BookMarked className="w-4 h-4" />
                <span className="text-xs font-semibold">Learning Materials</span>
              </div>
              <div className="text-2xl font-bold font-mono text-neutral-900 dark:text-neutral-100 mt-1">
                {contentCounts.material}
              </div>
              <span className="text-[11px] text-neutral-400">Lecture notes & guides</span>
            </div>
          </div>

          <Card padding="md" className="space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h3 className="text-sm font-bold text-neutral-900 dark:text-neutral-100">
                  Curriculum Generated Content Items ({courseContents.length})
                </h3>
                <p className="text-xs text-neutral-500 dark:text-neutral-400">
                  Pedagogical materials mapped directly to {course.courseCode} outcomes.
                </p>
              </div>

              <Button
                variant="primary"
                size="sm"
                onClick={() => navigate(`/content/create?courseId=${course.id}`)}
                leftIcon={<Sparkles className="w-3.5 h-3.5" />}
              >
                Create Content for this Course
              </Button>
            </div>

            {courseContents.length === 0 ? (
              <div className="py-8 text-center space-y-3 border-t border-neutral-100 dark:border-neutral-800">
                <Sparkles className="w-8 h-8 text-neutral-400 mx-auto" />
                <p className="text-xs text-neutral-500">
                  No generated content items for this course yet.
                </p>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => navigate(`/content/create?courseId=${course.id}`)}
                >
                  Generate First Question Set
                </Button>
              </div>
            ) : (
              <div className="divide-y divide-neutral-100 dark:divide-neutral-800 border-t border-neutral-100 dark:border-neutral-800">
                {courseContents.map(item => (
                  <div
                    key={item.id}
                    onClick={() => navigate(`/content/${item.id}`)}
                    className="py-3.5 flex items-center justify-between gap-4 cursor-pointer hover:bg-neutral-50 dark:hover:bg-neutral-800/40 p-2 rounded-lg transition-colors group"
                  >
                    <div className="min-w-0 space-y-1">
                      <div className="flex items-center gap-2">
                        <span className="text-xs font-semibold text-neutral-900 dark:text-neutral-100 group-hover:text-indigo-600 dark:group-hover:text-indigo-400 transition-colors">
                          {item.title}
                        </span>
                        <span className={`text-[10px] uppercase font-bold px-2 py-0.5 rounded-full ${
                          item.status === 'approved' ? 'bg-emerald-100 dark:bg-emerald-950 text-emerald-800 dark:text-emerald-300' : 'bg-amber-100 dark:bg-amber-950 text-amber-800 dark:text-amber-300'
                        }`}>
                          {item.status}
                        </span>
                      </div>
                      <div className="flex items-center gap-2 text-[11px] text-neutral-500 dark:text-neutral-400">
                        <span className="uppercase font-mono font-semibold">{item.contentType}</span>
                        {item.unitTitle && <span>· {item.unitTitle}</span>}
                        <span>· Updated {formatTimeAgo(item.updatedAt)}</span>
                      </div>
                    </div>

                    <ArrowRight className="w-4 h-4 text-neutral-400 group-hover:text-indigo-600 group-hover:translate-x-0.5 transition-all shrink-0" />
                  </div>
                ))}
              </div>
            )}
          </Card>
        </div>
      )}

      {/* ================= MODALS & CONFIRM DIALOGS ================= */}

      {/* Delete Course Confirmation Dialog */}
      <ConfirmDialog
        isOpen={isDeleteDialogOpen}
        onClose={() => setIsDeleteDialogOpen(false)}
        onConfirm={handleConfirmDeleteCourse}
        title="Delete Course?"
        message="This will remove the course and its syllabus, units, topics, outcomes and references from this demo account."
        confirmLabel="Delete Course"
        cancelLabel="Cancel"
        variant="danger"
        isLoading={isDeletingCourse}
      />

      {/* Unit Modal (Add / Edit) */}
      <Modal
        isOpen={Boolean(unitModalMode)}
        onClose={() => setUnitModalMode(null)}
        title={unitModalMode === 'edit' ? 'Edit Course Unit' : 'Add New Unit'}
      >
        <form onSubmit={handleSaveUnit} className="space-y-4">
          <div className="grid grid-cols-4 gap-3">
            <div className="col-span-1">
              <Input
                label="Unit #"
                type="number"
                min="1"
                value={String(unitForm.unitNumber)}
                onChange={e =>
                  setUnitForm(prev => ({ ...prev, unitNumber: Number(e.target.value) || 1 }))
                }
                required
              />
            </div>
            <div className="col-span-3">
              <Input
                label="Unit Title"
                value={unitForm.title}
                onChange={e => setUnitForm(prev => ({ ...prev, title: e.target.value }))}
                placeholder="e.g. Relational Data Model"
                required
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-neutral-700 dark:text-neutral-300 mb-1.5">
              Unit Description (Optional)
            </label>
            <textarea
              rows={2}
              value={unitForm.description}
              onChange={e => setUnitForm(prev => ({ ...prev, description: e.target.value }))}
              placeholder="Brief summary of unit scope..."
              className="w-full text-xs px-3 py-2 rounded-lg border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-900 text-neutral-900 dark:text-neutral-100 focus:outline-none focus:ring-2 focus:ring-indigo-500"
            />
          </div>

          <div className="flex items-center justify-end gap-2 pt-2">
            <Button variant="outline" size="sm" onClick={() => setUnitModalMode(null)}>
              Cancel
            </Button>
            <Button type="submit" variant="primary" size="sm">
              Save Unit
            </Button>
          </div>
        </form>
      </Modal>

      {/* Delete Unit Confirmation (Section 32) */}
      <ConfirmDialog
        isOpen={Boolean(unitToDelete)}
        onClose={() => setUnitToDelete(null)}
        onConfirm={handleConfirmDeleteUnit}
        title="Delete Unit?"
        message="Deleting this unit will also remove its topics."
        confirmLabel="Delete Unit"
        cancelLabel="Cancel"
        variant="danger"
      />

      {/* Topic Modal (Add / Edit) */}
      <Modal
        isOpen={Boolean(topicModalUnitId)}
        onClose={() => setTopicModalUnitId(null)}
        title={editingTopicId ? 'Edit Topic' : 'Add Topic to Unit'}
      >
        <form onSubmit={handleSaveTopic} className="space-y-4">
          <Input
            label="Topic Title"
            value={topicForm.title}
            onChange={e => setTopicForm(prev => ({ ...prev, title: e.target.value }))}
            placeholder="e.g. Relational Integrity Constraints"
            required
          />

          <Input
            label="Estimated Contact Hours"
            type="number"
            min="1"
            value={String(topicForm.estimatedHours)}
            onChange={e =>
              setTopicForm(prev => ({ ...prev, estimatedHours: Number(e.target.value) || 0 }))
            }
          />

          <div>
            <label className="block text-xs font-semibold text-neutral-700 dark:text-neutral-300 mb-1.5">
              Topic Description / Key Concepts (Optional)
            </label>
            <textarea
              rows={2}
              value={topicForm.description}
              onChange={e => setTopicForm(prev => ({ ...prev, description: e.target.value }))}
              placeholder="Outline specific formulas, theorems, or skills covered..."
              className="w-full text-xs px-3 py-2 rounded-lg border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-900 text-neutral-900 dark:text-neutral-100 focus:outline-none focus:ring-2 focus:ring-indigo-500"
            />
          </div>

          <div className="flex items-center justify-end gap-2 pt-2">
            <Button variant="outline" size="sm" onClick={() => setTopicModalUnitId(null)}>
              Cancel
            </Button>
            <Button type="submit" variant="primary" size="sm">
              Save Topic
            </Button>
          </div>
        </form>
      </Modal>

      {/* Delete Topic Confirmation */}
      <ConfirmDialog
        isOpen={Boolean(topicToDelete)}
        onClose={() => setTopicToDelete(null)}
        onConfirm={handleConfirmDeleteTopic}
        title="Delete Topic?"
        message={`Are you sure you want to remove "${topicToDelete?.topic.title}" from this unit?`}
        confirmLabel="Delete Topic"
        cancelLabel="Cancel"
        variant="danger"
      />

      {/* Outcome Modal (Add / Edit) */}
      <Modal
        isOpen={Boolean(outcomeModalMode)}
        onClose={() => setOutcomeModalMode(null)}
        title={outcomeModalMode === 'edit' ? 'Edit Course Outcome' : 'Add Course Outcome'}
      >
        <form onSubmit={handleSaveOutcome} className="space-y-4">
          <div className="grid grid-cols-3 gap-3">
            <Input
              label="Outcome Code"
              value={outcomeForm.code}
              onChange={e => setOutcomeForm(prev => ({ ...prev, code: e.target.value }))}
              placeholder="CO1"
              required
            />

            <div className="col-span-2">
              <Select
                label="Bloom Cognitive Level"
                value={outcomeForm.bloomLevel}
                onChange={e =>
                  setOutcomeForm(prev => ({
                    ...prev,
                    bloomLevel: e.target.value as BloomTaxonomyLevel,
                  }))
                }
                options={bloomOptions}
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-neutral-700 dark:text-neutral-300 mb-1.5">
              Outcome Statement / Objective
            </label>
            <textarea
              rows={3}
              value={outcomeForm.description}
              onChange={e => setOutcomeForm(prev => ({ ...prev, description: e.target.value }))}
              placeholder="e.g. Understand relational database design and formulate complex queries..."
              className="w-full text-xs px-3 py-2 rounded-lg border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-900 text-neutral-900 dark:text-neutral-100 focus:outline-none focus:ring-2 focus:ring-indigo-500"
              required
            />
          </div>

          <div className="flex items-center justify-end gap-2 pt-2">
            <Button variant="outline" size="sm" onClick={() => setOutcomeModalMode(null)}>
              Cancel
            </Button>
            <Button type="submit" variant="primary" size="sm">
              Save Outcome
            </Button>
          </div>
        </form>
      </Modal>

      {/* Delete Outcome Confirmation */}
      <ConfirmDialog
        isOpen={Boolean(outcomeToDelete)}
        onClose={() => setOutcomeToDelete(null)}
        onConfirm={handleConfirmDeleteOutcome}
        title="Delete Course Outcome?"
        message={`Are you sure you want to remove outcome ${outcomeToDelete?.code}? Question generation models will no longer map questions to this outcome.`}
        confirmLabel="Delete Outcome"
        cancelLabel="Cancel"
        variant="danger"
      />

      {/* Reference / Resource Modal (Add / Edit) */}
      <Modal
        isOpen={Boolean(refModalMode)}
        onClose={() => setRefModalMode(null)}
        title={
          refModalMode === 'edit'
            ? isCustomResource
              ? 'Edit Faculty Resource'
              : 'Edit Textbook Reference'
            : isCustomResource
            ? 'Add Custom Faculty Resource'
            : 'Add Textbook Reference'
        }
      >
        <form onSubmit={handleSaveReference} className="space-y-4">
          <Input
            label="Resource Title"
            value={refForm.title}
            onChange={e => setRefForm(prev => ({ ...prev, title: e.target.value }))}
            placeholder={
              isCustomResource
                ? 'e.g. Week 4 Lab Assignment Notebook'
                : 'e.g. Database System Concepts'
            }
            required
          />

          <div className="grid grid-cols-2 gap-3">
            <Input
              label={isCustomResource ? 'Author / Creator' : 'Author(s)'}
              value={refForm.author}
              onChange={e => setRefForm(prev => ({ ...prev, author: e.target.value }))}
              placeholder="e.g. Silberschatz, Korth"
            />

            <Select
              label="Resource Type"
              value={refForm.type}
              onChange={e =>
                setRefForm(prev => ({ ...prev, type: e.target.value as ReferenceResourceType }))
              }
              options={[
                { value: 'book', label: 'Book / Textbook' },
                { value: 'article', label: 'Journal / Research Article' },
                { value: 'website', label: 'Website / Documentation' },
                { value: 'document', label: 'PDF Document / Manual' },
                { value: 'notes', label: 'Faculty Lecture Notes' },
                { value: 'link', label: 'External Web Link' },
                { value: 'other', label: 'Other' },
              ]}
            />
          </div>

          <Input
            label="External URL / Drive Link (Optional)"
            type="url"
            value={refForm.url}
            onChange={e => setRefForm(prev => ({ ...prev, url: e.target.value }))}
            placeholder="https://..."
          />

          {!isCustomResource && (
            <div className="grid grid-cols-3 gap-3">
              <Input
                label="Publisher"
                value={refForm.publisher}
                onChange={e => setRefForm(prev => ({ ...prev, publisher: e.target.value }))}
                placeholder="McGraw-Hill"
              />
              <Input
                label="Year"
                type="number"
                value={String(refForm.year)}
                onChange={e => setRefForm(prev => ({ ...prev, year: Number(e.target.value) || 2024 }))}
              />
              <Input
                label="Edition"
                value={refForm.edition}
                onChange={e => setRefForm(prev => ({ ...prev, edition: e.target.value }))}
                placeholder="7th"
              />
            </div>
          )}

          <div>
            <label className="block text-xs font-semibold text-neutral-700 dark:text-neutral-300 mb-1.5">
              Description / Notes
            </label>
            <textarea
              rows={2}
              value={refForm.description}
              onChange={e => setRefForm(prev => ({ ...prev, description: e.target.value }))}
              placeholder="Notes on chapters covered or lab instructions..."
              className="w-full text-xs px-3 py-2 rounded-lg border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-900 text-neutral-900 dark:text-neutral-100 focus:outline-none focus:ring-2 focus:ring-indigo-500"
            />
          </div>

          <div className="flex items-center justify-end gap-2 pt-2">
            <Button variant="outline" size="sm" onClick={() => setRefModalMode(null)}>
              Cancel
            </Button>
            <Button type="submit" variant="primary" size="sm">
              Save Resource
            </Button>
          </div>
        </form>
      </Modal>

      {/* Delete Reference Confirmation */}
      <ConfirmDialog
        isOpen={Boolean(refToDelete)}
        onClose={() => setRefToDelete(null)}
        onConfirm={handleConfirmDeleteReference}
        title="Remove Resource?"
        message={`Are you sure you want to delete "${refToDelete?.ref.title}" from this course?`}
        confirmLabel="Remove"
        cancelLabel="Cancel"
        variant="danger"
      />
    </div>
  );
};
