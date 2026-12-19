import React, { useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { useCourses } from '../../context/CourseContext';
import { useContent } from '../../context/ContentContext';
import { useToast } from '../../context/ToastContext';
import { ActivityItem, ActivityType, GenerationConfig } from '../../types/content';
import { contentGenerationService } from '../../services/contentGenerationService';
import { Card, CardHeader } from '../../components/ui/Card';
import { Button } from '../../components/ui/Button';
import { Input } from '../../components/ui/Input';
import { Select } from '../../components/ui/Select';
import { Modal } from '../../components/ui/Modal';
import { GenerationLoadingModal } from '../../components/content/GenerationLoadingModal';
import { PdfSourceInput, AttachedPdfSource } from '../../components/ui/PdfSourceInput';
import {
  Users2,
  Sparkles,
  ArrowLeft,
  Clock,
  BookOpen,
  Edit2,
  RefreshCw,
  Copy,
  Trash2,
  Save,
  CheckCircle2,
  RotateCcw,
  Check,
  CheckSquare,
  Award,
} from 'lucide-react';

export const ActivityGenerationPage: React.FC = () => {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const { courses } = useCourses();
  const { createContent } = useContent();
  const { success, error: toastError } = useToast();

  const queryCourseId = searchParams.get('courseId');

  // Hydrate academic context
  const [academicContext, setAcademicContext] = useState<Partial<GenerationConfig>>(() => {
    try {
      const stored = sessionStorage.getItem('edugen_academic_context');
      if (stored) return JSON.parse(stored);
    } catch {
      // ignore
    }
    const defaultCourse = courses.find(c => c.id === queryCourseId) || courses[0];
    return {
      courseId: defaultCourse?.id || '',
      courseCode: defaultCourse?.courseCode || 'CS301',
      courseTitle: defaultCourse?.title || 'Database Management Systems',
      difficulty: 'medium',
      bloomLevel: 'Apply',
      style: 'Problem Solving',
      language: 'English',
    };
  });

  const [stage, setStage] = useState<'config' | 'generating' | 'review'>('config');

  // Activity Configuration Fields (Section 16)
  const [title, setTitle] = useState(
    `Collaborative Lab Investigation: Hands-on Problem Solving in ${academicContext.topicTitle || academicContext.unitTitle || 'Curriculum'}`
  );
  const [activityType, setActivityType] = useState<ActivityType>('Problem Solving');
  const [learningObjective, setLearningObjective] = useState(
    `Enable students to diagnose real-world architectural trade-offs, compute mathematical invariants, and defend design decisions collaboratively.`
  );
  const [duration, setDuration] = useState('45 Minutes');
  const [participation, setParticipation] = useState<
    'Individual' | 'Pairs' | 'Small Groups (3-4)' | 'Large Teams' | 'Whole Class'
  >('Small Groups (3-4)');
  const [resources, setResources] = useState(
    'Interactive SQL terminal / compiler, shared collaborative whiteboard, and starter problem specifications.'
  );
  const [sourcePdf, setSourcePdf] = useState<AttachedPdfSource | null>(null);
  const [facultyInstructions, setFacultyInstructions] = useState(
    'Divide students into balanced teams. Circulate to check initial derivations before code execution. Moderate 10-min class debrief.'
  );
  const [studentInstructions, setStudentInstructions] = useState(
    'Step 1: Inspect initial dataset. Step 2: Compute closures and decompose schema. Step 3: Run verification tests. Step 4: Submit one-page synthesis.'
  );

  // Generated Activity Object
  const [activity, setActivity] = useState<ActivityItem | null>(null);
  const [isEditing, setIsEditing] = useState(false);
  const [editForm, setEditForm] = useState<ActivityItem | null>(null);

  const handleStartGeneration = () => {
    setStage('generating');
  };

  const handleLoadingComplete = async () => {
    try {
      const config: GenerationConfig = {
        courseId: academicContext.courseId || '',
        courseCode: academicContext.courseCode || 'CS301',
        courseTitle: academicContext.courseTitle || 'Curriculum Course',
        unitTitle: academicContext.unitTitle,
        topicTitle: academicContext.topicTitle,
        difficulty: academicContext.difficulty || 'medium',
        bloomLevel: academicContext.bloomLevel || 'Apply',
        style: academicContext.style || 'Problem Solving',
        language: academicContext.language || 'English',
        activityConfig: {
          title,
          activityType,
          learningObjective,
          duration,
          participation,
          difficulty: (academicContext.difficulty === 'mixed' ? 'medium' : academicContext.difficulty) || 'medium',
          resources,
          facultyInstructions,
          studentInstructions,
        },
      };

      const result = await contentGenerationService.generateActivity(config);
      setActivity(result);
      setStage('review');
      success('Classroom activity plan generated.', 'Success');
    } catch (err: any) {
      toastError(err.message || 'Failed to generate activity.', 'Error');
      setStage('config');
    }
  };

  const handleRegenerate = async () => {
    if (!activity) return;
    setStage('generating');
  };

  const handleDuplicate = () => {
    if (!activity) return;
    setActivity({
      ...activity,
      id: `act_${Date.now()}_copy`,
      title: `${activity.title} (Cohort B Variant)`,
    });
    success('Activity duplicated as cohort variant.', 'Copied');
  };

  const handleSaveDraft = async () => {
    if (!activity) return;
    try {
      await createContent({
        facultyId: '',
        courseId: academicContext.courseId || '',
        courseCode: academicContext.courseCode || 'CS301',
        courseTitle: academicContext.courseTitle || 'Curriculum Course',
        unitIds: academicContext.unitId ? [academicContext.unitId] : [],
        unitTitle: academicContext.unitTitle,
        title: activity.title,
        contentType: 'activity',
        status: 'draft',
        generationConfig: academicContext as any,
        content: {
          activity,
        },
      });
      navigate('/content');
    } catch {
      // handled
    }
  };

  const handleApprove = async () => {
    if (!activity) return;
    try {
      await createContent({
        facultyId: '',
        courseId: academicContext.courseId || '',
        courseCode: academicContext.courseCode || 'CS301',
        courseTitle: academicContext.courseTitle || 'Curriculum Course',
        unitIds: academicContext.unitId ? [academicContext.unitId] : [],
        unitTitle: academicContext.unitTitle,
        title: activity.title,
        contentType: 'activity',
        status: 'approved',
        generationConfig: academicContext as any,
        content: {
          activity,
        },
      });
      navigate('/content');
    } catch {
      // handled
    }
  };

  return (
    <div className="max-w-4xl mx-auto space-y-6 animate-in fade-in duration-150">
      {/* Top Bar */}
      <div className="flex items-center justify-between">
        <button
          type="button"
          onClick={() => (stage === 'review' ? setStage('config') : navigate('/content/create'))}
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-neutral-500 hover:text-neutral-900 dark:hover:text-neutral-100 transition-colors"
        >
          <ArrowLeft className="w-4 h-4" />
          {stage === 'review' ? 'Reconfigure Activity' : 'Back to Content Wizard'}
        </button>

        <span className="text-xs px-2.5 py-0.5 rounded-full bg-amber-50 dark:bg-amber-950 text-amber-700 dark:text-amber-300 font-semibold border border-amber-200 dark:border-amber-800">
          Activity Generator Workflow
        </span>
      </div>

      {/* ================= CONFIGURATION STAGE (Section 16) ================= */}
      {stage === 'config' && (
        <Card padding="lg" className="space-y-6">
          <CardHeader
            title="Configure Classroom Learning Activity"
            description={`Formulate active pedagogical tasks, team formats, and instruction guides for ${academicContext.courseCode}.`}
          />

          <div className="space-y-4">
            <Input
              label="Activity Title *"
              value={title}
              onChange={e => setTitle(e.target.value)}
              placeholder="e.g. Collaborative Schema Refinement & SQL Lab"
              required
            />

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <Select
                label="Activity Type *"
                value={activityType}
                onChange={e => setActivityType(e.target.value as ActivityType)}
                options={[
                  { value: 'Individual Exercise', label: 'Individual Exercise' },
                  { value: 'Group Discussion', label: 'Group Discussion' },
                  { value: 'Case Study', label: 'Case Study' },
                  { value: 'Problem Solving', label: 'Problem Solving' },
                  { value: 'Think-Pair-Share', label: 'Think-Pair-Share' },
                  { value: 'Debate', label: 'Academic Debate' },
                  { value: 'Quiz Activity', label: 'Interactive Quiz' },
                  { value: 'Project Task', label: 'Project Task' },
                  { value: 'Presentation', label: 'Presentation' },
                  { value: 'Role Play', label: 'Role Play' },
                ]}
              />

              <Input
                label="Allocated Duration *"
                value={duration}
                onChange={e => setDuration(e.target.value)}
                placeholder="e.g. 45 Minutes"
                required
              />

              <Select
                label="Student Participation Format *"
                value={participation}
                onChange={e => setParticipation(e.target.value as any)}
                options={[
                  { value: 'Individual', label: 'Individual Student' },
                  { value: 'Pairs', label: 'Pairs (2 Students)' },
                  { value: 'Small Groups (3-4)', label: 'Small Groups (3-4)' },
                  { value: 'Large Teams', label: 'Large Teams (5-6)' },
                  { value: 'Whole Class', label: 'Whole Class Workshop' },
                ]}
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-neutral-700 dark:text-neutral-300 mb-1">
                Target Learning Objective *
              </label>
              <textarea
                rows={2}
                value={learningObjective}
                onChange={e => setLearningObjective(e.target.value)}
                className="w-full text-xs px-3.5 py-2 rounded-lg border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-900 text-neutral-900 dark:text-neutral-100 focus:outline-none focus:ring-2 focus:ring-amber-500"
                required
              />
            </div>

            <div>
              <PdfSourceInput
                label="Laboratory Resources & Source Materials"
                textValue={resources}
                onTextChange={setResources}
                pdfFile={sourcePdf}
                onPdfChange={setSourcePdf}
                rows={2}
                placeholder="Software, datasets, worksheets, or attach activity brief / lab protocol PDF..."
                helperText="Optional academic reference: provide text details, upload source PDF, or both."
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold text-neutral-700 dark:text-neutral-300 mb-1">
                  Faculty Facilitator Instructions
                </label>
                <textarea
                  rows={3}
                  value={facultyInstructions}
                  onChange={e => setFacultyInstructions(e.target.value)}
                  className="w-full text-xs px-3.5 py-2 rounded-lg border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-900 text-neutral-900 dark:text-neutral-100 focus:outline-none focus:ring-2 focus:ring-amber-500"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-neutral-700 dark:text-neutral-300 mb-1">
                  Student Step-by-Step Instructions
                </label>
                <textarea
                  rows={3}
                  value={studentInstructions}
                  onChange={e => setStudentInstructions(e.target.value)}
                  className="w-full text-xs px-3.5 py-2 rounded-lg border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-900 text-neutral-900 dark:text-neutral-100 focus:outline-none focus:ring-2 focus:ring-amber-500"
                />
              </div>
            </div>
          </div>

          <div className="flex items-center justify-end gap-3 pt-4 border-t border-neutral-100 dark:border-neutral-800">
            <Button variant="outline" size="sm" onClick={() => navigate('/content')}>
              Cancel
            </Button>
            <Button
              variant="primary"
              size="md"
              onClick={handleStartGeneration}
              leftIcon={<Sparkles className="w-4 h-4" />}
            >
              Generate Activity Plan
            </Button>
          </div>
        </Card>
      )}

      {/* Loading Modal */}
      <GenerationLoadingModal
        isOpen={stage === 'generating'}
        onComplete={handleLoadingComplete}
        courseCode={academicContext.courseCode}
        topicName={title}
      />

      {/* ================= REVIEW STAGE (Section 16) ================= */}
      {stage === 'review' && activity && (
        <div className="space-y-6">
          <Card padding="lg" className="space-y-6">
            {/* Header info */}
            <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4 pb-4 border-b border-neutral-100 dark:border-neutral-800">
              <div className="space-y-1">
                <div className="flex items-center gap-2">
                  <span className="text-[10px] uppercase font-bold px-2 py-0.5 rounded-full bg-amber-100 dark:bg-amber-950 text-amber-800 dark:text-amber-300">
                    {activity.activityType}
                  </span>
                  <span className="text-xs text-neutral-400">·</span>
                  <span className="text-xs font-semibold text-neutral-600 dark:text-neutral-400">
                    {activity.duration} · {activity.participation}
                  </span>
                </div>
                <h2 className="text-lg sm:text-xl font-bold text-neutral-900 dark:text-neutral-100">
                  {activity.title}
                </h2>
                <p className="text-xs text-neutral-500 dark:text-neutral-400">
                  Course: {academicContext.courseCode} ({academicContext.courseTitle})
                </p>
              </div>

              {/* Action buttons (Section 16: Edit, Regenerate, Duplicate, Delete) */}
              <div className="flex items-center gap-2 shrink-0">
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => {
                    setEditForm({ ...activity });
                    setIsEditing(true);
                  }}
                  leftIcon={<Edit2 className="w-3.5 h-3.5" />}
                >
                  Edit
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={handleRegenerate}
                  leftIcon={<RefreshCw className="w-3.5 h-3.5" />}
                >
                  Regenerate
                </Button>
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={handleDuplicate}
                  title="Duplicate Activity"
                >
                  <Copy className="w-3.5 h-3.5 text-neutral-500" />
                </Button>
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => {
                    setActivity(null);
                    setStage('config');
                  }}
                  className="text-neutral-400 hover:text-red-600"
                  title="Delete Activity"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </Button>
              </div>
            </div>

            {/* Objective & Resources */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="p-4 rounded-xl bg-neutral-50 dark:bg-neutral-800/40 border border-neutral-200/70 dark:border-neutral-750 space-y-1">
                <span className="text-xs font-bold text-neutral-800 dark:text-neutral-200 uppercase tracking-wider block">
                  Learning Objective
                </span>
                <p className="text-xs text-neutral-600 dark:text-neutral-400 leading-relaxed">
                  {activity.learningObjective}
                </p>
              </div>

              <div className="p-4 rounded-xl bg-neutral-50 dark:bg-neutral-800/40 border border-neutral-200/70 dark:border-neutral-750 space-y-1">
                <span className="text-xs font-bold text-neutral-800 dark:text-neutral-200 uppercase tracking-wider block">
                  Required Resources
                </span>
                <p className="text-xs text-neutral-600 dark:text-neutral-400 leading-relaxed">
                  {activity.resources}
                </p>
              </div>
            </div>

            {/* Faculty & Student Instructions */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
              <div className="space-y-3">
                <h3 className="text-xs font-bold uppercase tracking-wider text-neutral-700 dark:text-neutral-300 flex items-center gap-1.5">
                  <CheckSquare className="w-4 h-4 text-amber-600" />
                  Faculty Facilitator Instructions
                </h3>
                <div className="space-y-2">
                  {activity.facultyInstructions.map((inst, i) => (
                    <div key={i} className="p-3 rounded-lg border border-neutral-200 dark:border-neutral-800 text-xs text-neutral-700 dark:text-neutral-300 bg-white dark:bg-neutral-900">
                      <span className="font-bold text-amber-600 dark:text-amber-400 mr-2">#{i + 1}</span>
                      {inst}
                    </div>
                  ))}
                </div>
              </div>

              <div className="space-y-3">
                <h3 className="text-xs font-bold uppercase tracking-wider text-neutral-700 dark:text-neutral-300 flex items-center gap-1.5">
                  <BookOpen className="w-4 h-4 text-indigo-600" />
                  Student Step-by-Step Task Workflow
                </h3>
                <div className="space-y-2">
                  {activity.studentInstructions.map((inst, i) => (
                    <div key={i} className="p-3 rounded-lg border border-neutral-200 dark:border-neutral-800 text-xs text-neutral-700 dark:text-neutral-300 bg-white dark:bg-neutral-900">
                      {inst}
                    </div>
                  ))}
                </div>
              </div>
            </div>

            {/* Deliverables & Rubric */}
            <div className="space-y-3 pt-3 border-t border-neutral-100 dark:border-neutral-800">
              <h3 className="text-xs font-bold uppercase tracking-wider text-neutral-700 dark:text-neutral-300 flex items-center gap-1.5">
                <Award className="w-4 h-4 text-emerald-600" />
                Assessment Rubric & Student Deliverables
              </h3>

              <div className="overflow-x-auto">
                <table className="w-full text-xs text-left">
                  <thead>
                    <tr className="border-b border-neutral-200 dark:border-neutral-800 text-neutral-500 font-semibold">
                      <th className="pb-2">Criterion</th>
                      <th className="pb-2 w-24">Weight</th>
                      <th className="pb-2">Evaluation Expectations</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-neutral-100 dark:divide-neutral-800">
                    {activity.evaluationRubric.map((r, i) => (
                      <tr key={i} className="text-neutral-700 dark:text-neutral-300">
                        <td className="py-2.5 font-semibold text-neutral-900 dark:text-neutral-100">{r.criterion}</td>
                        <td className="py-2.5 font-mono text-emerald-600 font-bold">{r.weight}</td>
                        <td className="py-2.5 text-neutral-600 dark:text-neutral-400">{r.description}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            {/* Sticky Actions */}
            <div className="flex items-center justify-between pt-4 border-t border-neutral-100 dark:border-neutral-800">
              <Button variant="ghost" size="sm" onClick={() => navigate('/content')}>
                Discard
              </Button>
              <div className="flex items-center gap-2">
                <Button variant="outline" size="sm" onClick={handleSaveDraft} leftIcon={<Save className="w-3.5 h-3.5" />}>
                  Save Draft
                </Button>
                <Button variant="primary" size="sm" onClick={handleApprove} leftIcon={<CheckCircle2 className="w-3.5 h-3.5" />}>
                  Approve Activity
                </Button>
              </div>
            </div>
          </Card>
        </div>
      )}

      {/* Edit Activity Modal */}
      <Modal
        isOpen={isEditing && Boolean(editForm)}
        onClose={() => setIsEditing(false)}
        title="Edit Activity Plan"
      >
        {editForm && (
          <div className="space-y-4">
            <Input
              label="Activity Title"
              value={editForm.title}
              onChange={e => setEditForm(prev => prev ? { ...prev, title: e.target.value } : null)}
            />
            <div className="grid grid-cols-2 gap-3">
              <Input
                label="Duration"
                value={editForm.duration}
                onChange={e => setEditForm(prev => prev ? { ...prev, duration: e.target.value } : null)}
              />
              <Input
                label="Participation Format"
                value={editForm.participation}
                onChange={e => setEditForm(prev => prev ? { ...prev, participation: e.target.value as any } : null)}
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-neutral-700 dark:text-neutral-300 mb-1">
                Learning Objective
              </label>
              <textarea
                rows={2}
                value={editForm.learningObjective}
                onChange={e => setEditForm(prev => prev ? { ...prev, learningObjective: e.target.value } : null)}
                className="w-full text-xs px-3 py-2 rounded-lg border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-900 text-neutral-900 dark:text-neutral-100"
              />
            </div>
            <div className="flex items-center justify-end gap-2 pt-3 border-t border-neutral-100 dark:border-neutral-800">
              <Button variant="outline" size="sm" onClick={() => setIsEditing(false)}>
                Cancel
              </Button>
              <Button
                variant="primary"
                size="sm"
                onClick={() => {
                  setActivity(editForm);
                  setIsEditing(false);
                  success('Activity updated.', 'Saved');
                }}
              >
                Save Changes
              </Button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
};
