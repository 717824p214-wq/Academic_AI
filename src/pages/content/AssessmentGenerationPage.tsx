import React, { useState, useMemo } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { useCourses } from '../../context/CourseContext';
import { useContent } from '../../context/ContentContext';
import { useToast } from '../../context/ToastContext';
import {
  AssessmentQuestion,
  AssessmentQuestionType,
  GenerationConfig,
} from '../../types/content';
import { contentGenerationService } from '../../services/contentGenerationService';
import { Card, CardHeader } from '../../components/ui/Card';
import { Button } from '../../components/ui/Button';
import { Input } from '../../components/ui/Input';
import { Select } from '../../components/ui/Select';
import { Modal } from '../../components/ui/Modal';
import { ConfirmDialog } from '../../components/feedback/ConfirmDialog';
import { GenerationLoadingModal } from '../../components/content/GenerationLoadingModal';
import { PdfSourceInput, AttachedPdfSource } from '../../components/ui/PdfSourceInput';
import { BloomTaxonomyLevel } from '../../types/course';
import {
  FileCheck2,
  Sparkles,
  ArrowLeft,
  Plus,
  Edit2,
  RefreshCw,
  Copy,
  Trash2,
  MoveUp,
  MoveDown,
  Save,
  CheckCircle2,
  RotateCcw,
  Clock,
  Award,
  Layers,
  KeyRound,
} from 'lucide-react';

export const AssessmentGenerationPage: React.FC = () => {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const { courses } = useCourses();
  const { createContent } = useContent();
  const { success, error: toastError } = useToast();

  const queryCourseId = searchParams.get('courseId');

  // Hydrate academic context from session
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
      difficulty: 'hard',
      bloomLevel: 'Analyze',
      style: 'Problem Solving',
      language: 'English',
    };
  });

  // Stage: 'config' | 'generating' | 'review'
  const [stage, setStage] = useState<'config' | 'generating' | 'review'>('config');

  // Assessment Configuration Fields (Section 14)
  const [title, setTitle] = useState(
    `${academicContext.courseCode}: Comprehensive Assessment on ${academicContext.topicTitle || academicContext.unitTitle || 'Curriculum Topics'}`
  );
  const [questionCount, setQuestionCount] = useState<number>(6);
  const [durationMinutes, setDurationMinutes] = useState<number>(90);
  const [selectedTypes, setSelectedTypes] = useState<AssessmentQuestionType[]>([
    'short_answer',
    'problem_solving',
    'long_answer',
    'case_study',
  ]);
  const [unitCoverage, setUnitCoverage] = useState(academicContext.unitTitle || 'Units 1-4');
  const [instructions, setInstructions] = useState(
    '1. Answer all questions according to the designated marks.\n2. State any technical assumptions explicitly.\n3. Show complete relational algebra expressions or mathematical working steps.'
  );
  const [sourcePdf, setSourcePdf] = useState<AttachedPdfSource | null>(null);

  // Generated Questions Review State (Section 15)
  const [questions, setQuestions] = useState<AssessmentQuestion[]>([]);
  const [isRegeneratingSingle, setIsRegeneratingSingle] = useState<string | null>(null);

  // Question Edit Modal State
  const [editingQuestion, setEditingQuestion] = useState<{
    index: number;
    data: AssessmentQuestion;
  } | null>(null);

  // Question Delete Confirmation State
  const [questionToDeleteIndex, setQuestionToDeleteIndex] = useState<number | null>(null);

  // Manual Question Addition Modal State
  const [isAddQuestionOpen, setIsAddQuestionOpen] = useState(false);
  const [newQuestionForm, setNewQuestionForm] = useState<Omit<AssessmentQuestion, 'id'>>({
    question: '',
    type: 'short_answer',
    rubric: '',
    marks: 4,
    difficulty: 'medium',
    bloomLevel: 'Apply',
    unitCoverage: unitCoverage,
  });

  // Auto-calculated total marks (Section 15)
  const totalCalculatedMarks = useMemo(() => {
    return questions.reduce((sum, q) => sum + (q.marks || 1), 0);
  }, [questions]);

  // Toggle question type multi-select
  const handleToggleType = (type: AssessmentQuestionType) => {
    setSelectedTypes(prev =>
      prev.includes(type)
        ? prev.length > 1
          ? prev.filter(t => t !== type)
          : prev
        : [...prev, type]
    );
  };

  const handleStartGeneration = () => {
    setStage('generating');
  };

  const handleLoadingComplete = async () => {
    try {
      const config: GenerationConfig = {
        courseId: academicContext.courseId || '',
        courseCode: academicContext.courseCode || 'CS301',
        courseTitle: academicContext.courseTitle || 'Curriculum Course',
        unitTitle: unitCoverage,
        topicTitle: academicContext.topicTitle,
        difficulty: academicContext.difficulty || 'hard',
        bloomLevel: academicContext.bloomLevel || 'Analyze',
        style: academicContext.style || 'Problem Solving',
        language: academicContext.language || 'English',
        assessmentConfig: {
          title,
          questionCount,
          durationMinutes,
          totalMarks: 50,
          questionTypes: selectedTypes,
          difficulty: academicContext.difficulty || 'hard',
          bloomLevels: ['Understand', 'Apply', 'Analyze', 'Evaluate'],
          instructions,
        },
      };

      const result = await contentGenerationService.generateAssessment(config);
      setQuestions(result.questions);
      setStage('review');
      success(`Synthesized assessment with ${result.questions.length} questions.`, 'Assessment Ready');
    } catch (err: any) {
      toastError(err.message || 'Failed to synthesize assessment.', 'Error');
      setStage('config');
    }
  };

  // Move & Reorder
  const handleMoveUp = (index: number) => {
    if (index === 0) return;
    setQuestions(prev => {
      const copy = [...prev];
      const temp = copy[index];
      copy[index] = copy[index - 1];
      copy[index - 1] = temp;
      return copy;
    });
  };

  const handleMoveDown = (index: number) => {
    if (index === questions.length - 1) return;
    setQuestions(prev => {
      const copy = [...prev];
      const temp = copy[index];
      copy[index] = copy[index + 1];
      copy[index + 1] = temp;
      return copy;
    });
  };

  const handleDuplicateQuestion = (index: number) => {
    const q = questions[index];
    const cloned: AssessmentQuestion = {
      ...q,
      id: `asmt_q_${Date.now()}_clone`,
      question: `${q.question} (Alternate Set)`,
    };
    setQuestions(prev => {
      const copy = [...prev];
      copy.splice(index + 1, 0, cloned);
      return copy;
    });
    success('Question duplicated.', 'Copied');
  };

  const handleRegenerateSingle = async (index: number) => {
    const target = questions[index];
    setIsRegeneratingSingle(target.id);
    try {
      const config: GenerationConfig = {
        courseId: academicContext.courseId || '',
        courseCode: academicContext.courseCode || 'CS301',
        courseTitle: academicContext.courseTitle || 'Course Curriculum',
        unitTitle: unitCoverage,
        topicTitle: academicContext.topicTitle,
        difficulty: target.difficulty,
        bloomLevel: target.bloomLevel,
        style: academicContext.style || 'Problem Solving',
        language: academicContext.language || 'English',
      };

      const replacement = await contentGenerationService.regenerateAssessmentQuestion(target, config);
      setQuestions(prev => {
        const copy = [...prev];
        copy[index] = replacement;
        return copy;
      });
      success(`Regenerated question #${index + 1}.`, 'Question Updated');
    } catch {
      toastError('Failed to regenerate assessment question.', 'Error');
    } finally {
      setIsRegeneratingSingle(null);
    }
  };

  const handleConfirmDeleteQuestion = () => {
    if (questionToDeleteIndex === null) return;
    setQuestions(prev => prev.filter((_, idx) => idx !== questionToDeleteIndex));
    setQuestionToDeleteIndex(null);
    success('Question removed from paper.', 'Deleted');
  };

  const handleSaveEditedQuestion = () => {
    if (!editingQuestion) return;
    setQuestions(prev => {
      const copy = [...prev];
      copy[editingQuestion.index] = editingQuestion.data;
      return copy;
    });
    setEditingQuestion(null);
    success('Question updated.', 'Saved');
  };

  const handleAddManualQuestion = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newQuestionForm.question.trim()) return;

    const added: AssessmentQuestion = {
      ...newQuestionForm,
      id: `asmt_manual_${Date.now()}`,
    };

    setQuestions(prev => [...prev, added]);
    setIsAddQuestionOpen(false);
    setNewQuestionForm({
      question: '',
      type: 'short_answer',
      rubric: '',
      marks: 4,
      difficulty: 'medium',
      bloomLevel: 'Apply',
      unitCoverage: unitCoverage,
    });
    success('Question appended to assessment paper.', 'Question Added');
  };

  const handleSaveDraft = async () => {
    try {
      await createContent({
        facultyId: '',
        courseId: academicContext.courseId || '',
        courseCode: academicContext.courseCode || 'CS301',
        courseTitle: academicContext.courseTitle || 'Curriculum Course',
        unitIds: academicContext.unitId ? [academicContext.unitId] : [],
        unitTitle: unitCoverage,
        title,
        contentType: 'assessment',
        status: 'draft',
        generationConfig: {
          ...academicContext,
          assessmentConfig: {
            title,
            questionCount: questions.length,
            durationMinutes,
            totalMarks: totalCalculatedMarks,
            questionTypes: selectedTypes,
            difficulty: academicContext.difficulty || 'hard',
            bloomLevels: ['Understand', 'Apply', 'Analyze', 'Evaluate'],
            instructions,
          },
        } as any,
        content: {
          assessmentMeta: {
            title,
            duration: `${durationMinutes} Minutes`,
            totalMarks: totalCalculatedMarks,
            instructions,
          },
          assessmentQuestions: questions,
        },
      });
      navigate('/content');
    } catch {
      // handled
    }
  };

  const handleApprove = async () => {
    try {
      await createContent({
        facultyId: '',
        courseId: academicContext.courseId || '',
        courseCode: academicContext.courseCode || 'CS301',
        courseTitle: academicContext.courseTitle || 'Curriculum Course',
        unitIds: academicContext.unitId ? [academicContext.unitId] : [],
        unitTitle: unitCoverage,
        title,
        contentType: 'assessment',
        status: 'approved',
        generationConfig: {
          ...academicContext,
          assessmentConfig: {
            title,
            questionCount: questions.length,
            durationMinutes,
            totalMarks: totalCalculatedMarks,
            questionTypes: selectedTypes,
            difficulty: academicContext.difficulty || 'hard',
            bloomLevels: ['Understand', 'Apply', 'Analyze', 'Evaluate'],
            instructions,
          },
        } as any,
        content: {
          assessmentMeta: {
            title,
            duration: `${durationMinutes} Minutes`,
            totalMarks: totalCalculatedMarks,
            instructions,
          },
          assessmentQuestions: questions,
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
          {stage === 'review' ? 'Reconfigure Parameters' : 'Back to Content Wizard'}
        </button>

        <span className="text-xs px-2.5 py-0.5 rounded-full bg-emerald-50 dark:bg-emerald-950 text-emerald-700 dark:text-emerald-300 font-semibold border border-emerald-200 dark:border-emerald-800">
          Assessment Generator Workflow
        </span>
      </div>

      {/* ================= CONFIGURATION STAGE (Section 14) ================= */}
      {stage === 'config' && (
        <Card padding="lg" className="space-y-6">
          <CardHeader
            title="Configure Structured Examination / Assessment Paper"
            description={`Generate test papers with mixed question types, marking schemes, and evaluation rubrics for ${academicContext.courseCode}.`}
          />

          <div className="space-y-4">
            <Input
              label="Assessment Title *"
              value={title}
              onChange={e => setTitle(e.target.value)}
              placeholder="e.g. CS301: Mid-Semester Database Systems Examination"
              required
            />

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <Select
                label="Number of Questions *"
                value={String(questionCount)}
                onChange={e => setQuestionCount(Number(e.target.value))}
                options={[
                  { value: '4', label: '4 Questions' },
                  { value: '6', label: '6 Questions (Standard)' },
                  { value: '8', label: '8 Questions' },
                  { value: '10', label: '10 Questions' },
                  { value: '12', label: '12 Questions' },
                ]}
              />

              <Input
                label="Duration (Minutes) *"
                type="number"
                min="15"
                max="240"
                value={String(durationMinutes)}
                onChange={e => setDurationMinutes(Number(e.target.value) || 60)}
                required
              />

              <Input
                label="Curriculum Unit Coverage"
                value={unitCoverage}
                onChange={e => setUnitCoverage(e.target.value)}
                placeholder="e.g. Units 1, 2 & 3"
              />
            </div>

            {/* Question Types Multi-Select (Section 14) */}
            <div className="pt-2">
              <label className="block text-xs font-semibold text-neutral-700 dark:text-neutral-300 mb-2">
                Included Question Formats & Types (Multi-Select) *
              </label>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                {[
                  { id: 'mcq' as AssessmentQuestionType, label: 'MCQ' },
                  { id: 'short_answer' as AssessmentQuestionType, label: 'Short Answer' },
                  { id: 'long_answer' as AssessmentQuestionType, label: 'Long Answer' },
                  { id: 'problem_solving' as AssessmentQuestionType, label: 'Problem Solving' },
                  { id: 'case_study' as AssessmentQuestionType, label: 'Case Study' },
                  { id: 'true_false' as AssessmentQuestionType, label: 'True / False' },
                  { id: 'fill_in_the_blank' as AssessmentQuestionType, label: 'Fill in the Blank' },
                ].map(item => {
                  const isChecked = selectedTypes.includes(item.id);
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => handleToggleType(item.id)}
                      className={`
                        p-2.5 rounded-lg border text-xs font-semibold text-left transition-colors flex items-center justify-between
                        ${
                          isChecked
                            ? 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-400 dark:border-emerald-800 text-emerald-950 dark:text-emerald-100'
                            : 'bg-neutral-50/50 dark:bg-neutral-800/40 border-neutral-200 dark:border-neutral-700 text-neutral-600 dark:text-neutral-400'
                        }
                      `}
                    >
                      <span>{item.label}</span>
                      {isChecked && <span className="text-emerald-600 dark:text-emerald-400 font-bold">✓</span>}
                    </button>
                  );
                })}
              </div>
            </div>

            <div>
              <PdfSourceInput
                label="Examination General Instructions & Curriculum Context"
                textValue={instructions}
                onTextChange={setInstructions}
                pdfFile={sourcePdf}
                onPdfChange={setSourcePdf}
                rows={3}
                placeholder="Enter instructions, syllabus topics, or attach a curriculum PDF..."
                helperText="Optional academic reference: provide text notes, upload a source PDF, or both."
              />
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
              Generate Assessment Paper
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

      {/* ================= REVIEW STAGE (Section 15) ================= */}
      {stage === 'review' && (
        <div className="space-y-6">
          {/* Assessment Header Info Card (Section 15) */}
          <Card padding="md" className="space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
              <div className="space-y-1">
                <span className="text-[11px] font-mono font-bold text-emerald-600 dark:text-emerald-400 uppercase tracking-wider">
                  Academic Assessment Specification
                </span>
                <h2 className="text-lg font-bold text-neutral-900 dark:text-neutral-100">
                  {title}
                </h2>
                <div className="flex flex-wrap items-center gap-2 text-xs text-neutral-500 dark:text-neutral-400">
                  <span>Course: {academicContext.courseCode}</span>
                  <span aria-hidden="true">·</span>
                  <span>Coverage: {unitCoverage}</span>
                  <span aria-hidden="true">·</span>
                  <span className="flex items-center gap-1 font-semibold text-neutral-700 dark:text-neutral-300">
                    <Clock className="w-3.5 h-3.5" />
                    {durationMinutes} Mins
                  </span>
                  <span aria-hidden="true">·</span>
                  <span className="flex items-center gap-1 font-bold text-emerald-600 dark:text-emerald-400 font-mono">
                    <Award className="w-3.5 h-3.5" />
                    Total Marks: {totalCalculatedMarks}
                  </span>
                </div>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => setIsAddQuestionOpen(true)}
                  leftIcon={<Plus className="w-3.5 h-3.5" />}
                >
                  Add Question
                </Button>

                <Button
                  variant="outline"
                  size="sm"
                  onClick={handleStartGeneration}
                  leftIcon={<RotateCcw className="w-3.5 h-3.5" />}
                >
                  Regenerate All
                </Button>
              </div>
            </div>

            <div className="p-3 rounded-lg bg-neutral-50 dark:bg-neutral-800/50 text-xs text-neutral-600 dark:text-neutral-400 whitespace-pre-line border border-neutral-200/60 dark:border-neutral-750">
              <span className="font-semibold text-neutral-800 dark:text-neutral-200">Instructions: </span>
              {instructions}
            </div>
          </Card>

          {/* Questions List */}
          <div className="space-y-4">
            {questions.map((q, idx) => {
              const isSpinning = isRegeneratingSingle === q.id;

              return (
                <Card key={q.id || idx} padding="md" className="space-y-3">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 pb-2 border-b border-neutral-100 dark:border-neutral-800">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="w-6 h-6 rounded-md bg-emerald-600 text-white font-mono text-xs font-bold flex items-center justify-center">
                        Q{idx + 1}
                      </span>
                      <span className="text-[10px] uppercase font-bold px-2 py-0.5 rounded-full bg-emerald-100 dark:bg-emerald-950 text-emerald-800 dark:text-emerald-300">
                        {q.type.replace('_', ' ')}
                      </span>
                      <span className="text-[10px] font-mono font-bold px-2 py-0.5 rounded-full bg-neutral-100 dark:bg-neutral-800 text-neutral-800 dark:text-neutral-200">
                        [{q.marks} Marks]
                      </span>
                      <span className="text-[10px] px-2 py-0.5 rounded-full bg-neutral-100 dark:bg-neutral-800 text-neutral-500">
                        Bloom: {q.bloomLevel}
                      </span>
                    </div>

                    {/* Question Actions */}
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => handleMoveUp(idx)}
                        disabled={idx === 0}
                        className="p-1.5 rounded text-neutral-400 hover:text-neutral-700 dark:hover:text-neutral-200 disabled:opacity-30"
                        title="Move Up"
                      >
                        <MoveUp className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleMoveDown(idx)}
                        disabled={idx === questions.length - 1}
                        className="p-1.5 rounded text-neutral-400 hover:text-neutral-700 dark:hover:text-neutral-200 disabled:opacity-30"
                        title="Move Down"
                      >
                        <MoveDown className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setEditingQuestion({ index: idx, data: { ...q } })}
                        className="p-1.5 rounded text-neutral-400 hover:text-emerald-600"
                        title="Edit Question"
                      >
                        <Edit2 className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleRegenerateSingle(idx)}
                        disabled={isSpinning}
                        className="p-1.5 rounded text-neutral-400 hover:text-emerald-600"
                        title="Regenerate this question"
                      >
                        <RefreshCw className={`w-3.5 h-3.5 ${isSpinning ? 'animate-spin text-emerald-600' : ''}`} />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDuplicateQuestion(idx)}
                        className="p-1.5 rounded text-neutral-400 hover:text-neutral-700"
                        title="Duplicate Question"
                      >
                        <Copy className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setQuestionToDeleteIndex(idx)}
                        className="p-1.5 rounded text-neutral-400 hover:text-red-600"
                        title="Delete Question"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>

                  <p className="text-xs sm:text-sm font-semibold text-neutral-900 dark:text-neutral-100 leading-relaxed">
                    {q.question}
                  </p>
                </Card>
              );
            })}
          </div>

          {/* ================= SEPARATE ANSWER KEY & EVALUATION RUBRICS (Section 15) ================= */}
          <div className="pt-4 border-t-2 border-neutral-200 dark:border-neutral-800">
            <Card padding="lg" className="space-y-4">
              <div className="flex items-center gap-2 pb-2 border-b border-neutral-200 dark:border-neutral-800">
                <KeyRound className="w-4 h-4 text-emerald-600" />
                <h3 className="text-sm font-bold uppercase tracking-wider text-neutral-900 dark:text-neutral-100">
                  Answer Key & Evaluation Rubrics
                </h3>
                <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-emerald-100 dark:bg-emerald-950 text-emerald-800 dark:text-emerald-300">
                  Separated from Question Paper
                </span>
              </div>

              <div className="space-y-3">
                {questions.map((q, idx) => (
                  <div
                    key={idx}
                    className="p-3.5 rounded-lg border border-neutral-200 dark:border-neutral-800 bg-neutral-50/50 dark:bg-neutral-900/40 space-y-1.5 text-xs"
                  >
                    <span className="font-bold text-neutral-900 dark:text-neutral-100 block">
                      Q{idx + 1}. [{q.marks} Marks] {q.type.replace('_', ' ').toUpperCase()}
                    </span>
                    {q.rubric && (
                      <div className="text-neutral-600 dark:text-neutral-400 pl-3 border-l-2 border-emerald-500">
                        <span className="font-semibold text-neutral-800 dark:text-neutral-200 block mb-0.5">
                          Marking Scheme / Model Solution:
                        </span>
                        {q.rubric}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </Card>
          </div>

          {/* Sticky Bottom Actions */}
          <div className="sticky bottom-4 p-4 rounded-2xl bg-white/95 dark:bg-neutral-900/95 backdrop-blur-md border border-neutral-200 dark:border-neutral-800 shadow-xl flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="text-xs text-neutral-500">
              <span className="font-semibold text-neutral-900 dark:text-neutral-100">
                {questions.length} Questions
              </span>{' '}
              · Total: <span className="font-bold text-emerald-600">{totalCalculatedMarks} Marks</span>
            </div>

            <div className="flex items-center gap-2">
              <Button variant="ghost" size="sm" onClick={() => navigate('/content')}>
                Discard
              </Button>
              <Button variant="outline" size="sm" onClick={handleSaveDraft} leftIcon={<Save className="w-3.5 h-3.5" />}>
                Save Draft
              </Button>
              <Button variant="primary" size="sm" onClick={handleApprove} leftIcon={<CheckCircle2 className="w-3.5 h-3.5" />}>
                Approve & Finalize Paper
              </Button>
            </div>
          </div>
        </div>
      )}

      {/* Edit Question Modal */}
      <Modal
        isOpen={Boolean(editingQuestion)}
        onClose={() => setEditingQuestion(null)}
        title={`Edit Question #${editingQuestion ? editingQuestion.index + 1 : ''}`}
      >
        {editingQuestion && (
          <div className="space-y-4">
            <div>
              <label className="block text-xs font-semibold text-neutral-700 dark:text-neutral-300 mb-1">
                Question Statement
              </label>
              <textarea
                rows={3}
                value={editingQuestion.data.question}
                onChange={e =>
                  setEditingQuestion(prev =>
                    prev
                      ? { ...prev, data: { ...prev.data, question: e.target.value } }
                      : null
                  )
                }
                className="w-full text-xs px-3 py-2 rounded-lg border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-900 text-neutral-900 dark:text-neutral-100"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <Input
                label="Allocated Marks"
                type="number"
                min="1"
                value={String(editingQuestion.data.marks)}
                onChange={e =>
                  setEditingQuestion(prev =>
                    prev
                      ? {
                          ...prev,
                          data: { ...prev.data, marks: Number(e.target.value) || 1 },
                        }
                      : null
                  )
                }
              />

              <Select
                label="Cognitive Bloom Level"
                value={editingQuestion.data.bloomLevel}
                onChange={e =>
                  setEditingQuestion(prev =>
                    prev
                      ? {
                          ...prev,
                          data: { ...prev.data, bloomLevel: e.target.value as any },
                        }
                      : null
                  )
                }
                options={[
                  { value: 'Remember', label: 'Remember' },
                  { value: 'Understand', label: 'Understand' },
                  { value: 'Apply', label: 'Apply' },
                  { value: 'Analyze', label: 'Analyze' },
                  { value: 'Evaluate', label: 'Evaluate' },
                  { value: 'Create', label: 'Create' },
                ]}
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-neutral-700 dark:text-neutral-300 mb-1">
                Evaluation Rubric
              </label>
              <textarea
                rows={2}
                value={editingQuestion.data.rubric || ''}
                onChange={e =>
                  setEditingQuestion(prev =>
                    prev
                      ? { ...prev, data: { ...prev.data, rubric: e.target.value } }
                      : null
                  )
                }
                className="w-full text-xs px-3 py-2 rounded-lg border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-900 text-neutral-900 dark:text-neutral-100"
              />
            </div>

            <div className="flex items-center justify-end gap-2 pt-3 border-t border-neutral-100 dark:border-neutral-800">
              <Button variant="outline" size="sm" onClick={() => setEditingQuestion(null)}>
                Cancel
              </Button>
              <Button variant="primary" size="sm" onClick={handleSaveEditedQuestion}>
                Save Changes
              </Button>
            </div>
          </div>
        )}
      </Modal>

      {/* Manual Add Question Modal */}
      <Modal
        isOpen={isAddQuestionOpen}
        onClose={() => setIsAddQuestionOpen(false)}
        title="Add Manual Assessment Question"
      >
        <form onSubmit={handleAddManualQuestion} className="space-y-4">
          <div>
            <label className="block text-xs font-semibold text-neutral-700 dark:text-neutral-300 mb-1">
              Question Statement *
            </label>
            <textarea
              rows={3}
              value={newQuestionForm.question}
              onChange={e => setNewQuestionForm(prev => ({ ...prev, question: e.target.value }))}
              placeholder="Formulate assessment problem..."
              className="w-full text-xs px-3 py-2 rounded-lg border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-900 text-neutral-900 dark:text-neutral-100"
              required
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <Select
              label="Question Format"
              value={newQuestionForm.type}
              onChange={e =>
                setNewQuestionForm(prev => ({
                  ...prev,
                  type: e.target.value as AssessmentQuestionType,
                }))
              }
              options={[
                { value: 'short_answer', label: 'Short Answer' },
                { value: 'problem_solving', label: 'Problem Solving' },
                { value: 'long_answer', label: 'Long Answer' },
                { value: 'case_study', label: 'Case Study' },
                { value: 'true_false', label: 'True / False' },
                { value: 'fill_in_the_blank', label: 'Fill in the Blank' },
              ]}
            />

            <Input
              label="Marks Allocated *"
              type="number"
              min="1"
              value={String(newQuestionForm.marks)}
              onChange={e =>
                setNewQuestionForm(prev => ({ ...prev, marks: Number(e.target.value) || 1 }))
              }
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-neutral-700 dark:text-neutral-300 mb-1">
              Grading Criteria & Rubric
            </label>
            <textarea
              rows={2}
              value={newQuestionForm.rubric || ''}
              onChange={e => setNewQuestionForm(prev => ({ ...prev, rubric: e.target.value }))}
              placeholder="e.g. 2 marks for derivation, 2 marks for final numeric answer..."
              className="w-full text-xs px-3 py-2 rounded-lg border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-900 text-neutral-900 dark:text-neutral-100"
            />
          </div>

          <div className="flex items-center justify-end gap-2 pt-3 border-t border-neutral-100 dark:border-neutral-800">
            <Button variant="outline" size="sm" onClick={() => setIsAddQuestionOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" variant="primary" size="sm">
              Append Question
            </Button>
          </div>
        </form>
      </Modal>

      {/* Delete Question Confirmation */}
      <ConfirmDialog
        isOpen={questionToDeleteIndex !== null}
        onClose={() => setQuestionToDeleteIndex(null)}
        onConfirm={handleConfirmDeleteQuestion}
        title="Delete Question?"
        message={`Are you sure you want to remove Question #${
          questionToDeleteIndex !== null ? questionToDeleteIndex + 1 : ''
        } from this assessment paper?`}
        confirmLabel="Delete"
        cancelLabel="Cancel"
        variant="danger"
      />
    </div>
  );
};
