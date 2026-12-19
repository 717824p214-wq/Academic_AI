import React, { useState, useEffect, useMemo } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { useCourses } from '../../context/CourseContext';
import { useContent } from '../../context/ContentContext';
import { useToast } from '../../context/ToastContext';
import {
  GenerationConfig,
  MCQQuestion,
  MCQConfig,
  DuplicateWarning,
} from '../../types/content';
import { contentGenerationService } from '../../services/contentGenerationService';
import { duplicateDetectionService } from '../../services/duplicateDetectionService';
import { Card, CardHeader } from '../../components/ui/Card';
import { Button } from '../../components/ui/Button';
import { Input } from '../../components/ui/Input';
import { Select } from '../../components/ui/Select';
import { Modal } from '../../components/ui/Modal';
import { ConfirmDialog } from '../../components/feedback/ConfirmDialog';
import { GenerationLoadingModal } from '../../components/content/GenerationLoadingModal';
import { DuplicateWarningBanner } from '../../components/content/DuplicateWarningBanner';
import { PdfSourceInput, AttachedPdfSource } from '../../components/ui/PdfSourceInput';
import { BloomTaxonomyLevel } from '../../types/course';
import {
  HelpCircle,
  Sparkles,
  ArrowLeft,
  ArrowRight,
  Plus,
  Edit2,
  RefreshCw,
  Copy,
  Trash2,
  MoveUp,
  MoveDown,
  CheckCircle2,
  Save,
  RotateCcw,
  Check,
  X,
  Sliders,
  AlertCircle,
  FileCheck,
  KeyRound,
  Eye,
  EyeOff,
  Download,
} from 'lucide-react';

// Option letters mapping supporting 3, 4, 5+ choices (Section 2 & 8)
export const optionLetters = ['A', 'B', 'C', 'D', 'E'];

export const getOptionLetter = (index: number): string => {
  if (index >= 0 && index < optionLetters.length) {
    return optionLetters[index];
  }
  return String.fromCharCode(65 + index);
};

export const getCorrectAnswerLetter = (correctAnswer: number | string | undefined): string => {
  if (typeof correctAnswer === 'number' && correctAnswer >= 0 && correctAnswer < optionLetters.length) {
    return optionLetters[correctAnswer];
  }
  if (typeof correctAnswer === 'string') {
    const trimmed = correctAnswer.trim().toUpperCase();
    if (optionLetters.includes(trimmed)) return trimmed;
    const parsed = parseInt(trimmed, 10);
    if (!isNaN(parsed) && parsed >= 0 && parsed < optionLetters.length) {
      return optionLetters[parsed];
    }
  }
  return 'A';
};

export const MCQGenerationPage: React.FC = () => {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const { courses } = useCourses();
  const { contents, createContent } = useContent();
  const { success, error: toastError, warning } = useToast();

  const queryCourseId = searchParams.get('courseId');

  // Hydrate initial academic context from sessionStorage if available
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
      bloomLevel: 'Understand',
      style: 'Conceptual',
      language: 'English',
    };
  });

  // MCQ Configuration State (Section 8)
  const [questionCount, setQuestionCount] = useState<number>(10);
  const [optionsCount, setOptionsCount] = useState<number>(4);
  const [questionType, setQuestionType] = useState<
    'Single Correct Answer' | 'Multiple Correct Answers' | 'Scenario Based' | 'Case Based'
  >('Single Correct Answer');
  const [diffDistribution, setDiffDistribution] = useState({
    easy: 30,
    medium: 50,
    hard: 20,
  });
  const [bloomDistribution, setBloomDistribution] = useState({
    Remember: 20,
    Understand: 40,
    Apply: 30,
    Analyze: 10,
    Evaluate: 0,
  });
  const [includeExplanation, setIncludeExplanation] = useState<boolean>(true);
  const [additionalInstructions, setAdditionalInstructions] = useState<string>('');
  const [sourcePdf, setSourcePdf] = useState<AttachedPdfSource | null>(null);
  const [isEditingAnswerKey, setIsEditingAnswerKey] = useState<boolean>(false);
  const [showAnswerExplanations, setShowAnswerExplanations] = useState<boolean>(false);

  // Workflow Stage: 'config' | 'generating' | 'review'
  const [stage, setStage] = useState<'config' | 'generating' | 'review'>('config');

  // Generated Questions Review State (Section 10)
  const [questions, setQuestions] = useState<MCQQuestion[]>([]);
  const [isRegeneratingSingle, setIsRegeneratingSingle] = useState<string | null>(null);

  // Duplicate Warnings (Sections 19, 20, 21)
  const [duplicateWarnings, setDuplicateWarnings] = useState<DuplicateWarning[]>([]);

  // Question Editor Modal (Section 11)
  const [editingQuestion, setEditingQuestion] = useState<{
    index: number;
    data: MCQQuestion;
  } | null>(null);

  // Question Delete Confirmation (Section 13)
  const [questionToDeleteIndex, setQuestionToDeleteIndex] = useState<number | null>(null);

  // Manual Question Addition Modal
  const [isAddQuestionOpen, setIsAddQuestionOpen] = useState(false);
  const [newQuestionForm, setNewQuestionForm] = useState<Omit<MCQQuestion, 'id'>>({
    question: '',
    options: ['', '', '', ''],
    correctAnswer: 0,
    explanation: '',
    difficulty: 'medium',
    bloomLevel: 'Understand',
    marks: 1,
  });

  // Validate difficulty distribution sums to 100%
  const totalDiffPercentage =
    diffDistribution.easy + diffDistribution.medium + diffDistribution.hard;
  const isDiffValid = totalDiffPercentage === 100;

  // Run duplicate check on questions set
  const runDuplicateCheck = (qList: MCQQuestion[]) => {
    const internal = duplicateDetectionService.findInternalDuplicates(qList);
    const historical = duplicateDetectionService.findHistoricalDuplicates(
      qList,
      contents,
      academicContext.courseId
    );
    setDuplicateWarnings([...internal, ...historical]);
  };

  // Launch initial generation
  const handleStartGeneration = () => {
    if (!isDiffValid) {
      warning('Difficulty distribution must sum exactly to 100%.', 'Distribution Error');
      return;
    }
    setStage('generating');
  };

  // Called when GenerationLoadingModal completes simulated steps
  const handleLoadingComplete = async () => {
    try {
      const config: GenerationConfig = {
        courseId: academicContext.courseId || '',
        courseCode: academicContext.courseCode || 'CS301',
        courseTitle: academicContext.courseTitle || 'Course Curriculum',
        unitId: academicContext.unitId,
        unitTitle: academicContext.unitTitle,
        topicId: academicContext.topicId,
        topicTitle: academicContext.topicTitle,
        difficulty: academicContext.difficulty || 'medium',
        bloomLevel: academicContext.bloomLevel || 'Understand',
        style: academicContext.style || 'Conceptual',
        language: academicContext.language || 'English',
        additionalInstructions,
        mcqConfig: {
          questionCount,
          optionsCount,
          questionType,
          difficultyDistribution: diffDistribution,
          bloomDistribution,
          includeExplanation,
          additionalInstructions,
        },
      };

      const generated = await contentGenerationService.generateMCQs(config);
      setQuestions(generated);
      runDuplicateCheck(generated);
      setStage('review');
      success(`Generated ${generated.length} high-quality MCQs.`, 'Generation Complete');
    } catch (err: any) {
      toastError(err.message || 'Failed to generate questions.', 'Generation Error');
      setStage('config');
    }
  };

  // Single Question Actions
  const handleMoveUp = (index: number) => {
    if (index === 0) return;
    setQuestions(prev => {
      const updated = [...prev];
      const temp = updated[index];
      updated[index] = updated[index - 1];
      updated[index - 1] = temp;
      return updated;
    });
  };

  const handleMoveDown = (index: number) => {
    if (index === questions.length - 1) return;
    setQuestions(prev => {
      const updated = [...prev];
      const temp = updated[index];
      updated[index] = updated[index + 1];
      updated[index + 1] = temp;
      return updated;
    });
  };

  const handleDuplicateQuestion = (index: number) => {
    const q = questions[index];
    const cloned: MCQQuestion = {
      ...q,
      id: `mcq_${Date.now()}_clone_${Math.random().toString(36).substring(2, 6)}`,
      question: `${q.question} (Variant)`,
    };
    setQuestions(prev => {
      const updated = [...prev];
      updated.splice(index + 1, 0, cloned);
      return updated;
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
        unitTitle: academicContext.unitTitle,
        topicTitle: academicContext.topicTitle,
        difficulty: target.difficulty,
        bloomLevel: target.bloomLevel,
        style: academicContext.style || 'Conceptual',
        language: academicContext.language || 'English',
      };

      const replacement = await contentGenerationService.regenerateMCQQuestion(target, config);
      setQuestions(prev => {
        const updated = [...prev];
        updated[index] = replacement;
        runDuplicateCheck(updated);
        return updated;
      });
      success(`Regenerated question #${index + 1}.`, 'Question Updated');
    } catch {
      toastError('Failed to regenerate question.', 'Error');
    } finally {
      setIsRegeneratingSingle(null);
    }
  };

  const handleConfirmDeleteQuestion = () => {
    if (questionToDeleteIndex === null) return;
    setQuestions(prev => {
      const updated = prev.filter((_, idx) => idx !== questionToDeleteIndex);
      runDuplicateCheck(updated);
      return updated;
    });
    setQuestionToDeleteIndex(null);
    success('Question removed.', 'Deleted');
  };

  // Editor Save
  const handleSaveEditedQuestion = () => {
    if (!editingQuestion) return;
    setQuestions(prev => {
      const updated = [...prev];
      updated[editingQuestion.index] = editingQuestion.data;
      runDuplicateCheck(updated);
      return updated;
    });
    setEditingQuestion(null);
    success('Question updated successfully.', 'Saved');
  };

  // Manual Question Addition Save
  const handleAddManualQuestion = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newQuestionForm.question.trim()) return;

    const added: MCQQuestion = {
      ...newQuestionForm,
      id: `mcq_manual_${Date.now()}`,
    };

    setQuestions(prev => {
      const updated = [...prev, added];
      runDuplicateCheck(updated);
      return updated;
    });

    setIsAddQuestionOpen(false);
    setNewQuestionForm({
      question: '',
      options: ['', '', '', ''],
      correctAnswer: 0,
      explanation: '',
      difficulty: 'medium',
      bloomLevel: 'Understand',
      marks: 1,
    });
    success('New question added to bank.', 'Question Added');
  };

  // Final Action Handlers (Save Draft, Approve, Discard)
  const handleSaveDraft = async () => {
    try {
      const title = `${academicContext.courseCode}: MCQ Question Bank on ${academicContext.topicTitle || academicContext.unitTitle || 'Curriculum'}`;
      await createContent({
        facultyId: '',
        courseId: academicContext.courseId || '',
        courseCode: academicContext.courseCode || 'CS301',
        courseTitle: academicContext.courseTitle || 'Curriculum Course',
        unitIds: academicContext.unitId ? [academicContext.unitId] : [],
        unitTitle: academicContext.unitTitle,
        topicIds: academicContext.topicId ? [academicContext.topicId] : [],
        topicTitle: academicContext.topicTitle,
        title,
        contentType: 'mcq',
        status: 'draft',
        generationConfig: {
          ...academicContext,
          mcqConfig: {
            questionCount: questions.length,
            optionsCount,
            questionType,
            difficultyDistribution: diffDistribution,
            bloomDistribution,
            includeExplanation,
          },
        } as any,
        content: {
          questions,
        },
      });
      navigate('/content');
    } catch {
      // toast shown in context
    }
  };

  const handleApproveAll = async () => {
    try {
      const title = `${academicContext.courseCode}: MCQ Question Bank on ${academicContext.topicTitle || academicContext.unitTitle || 'Curriculum'}`;
      await createContent({
        facultyId: '',
        courseId: academicContext.courseId || '',
        courseCode: academicContext.courseCode || 'CS301',
        courseTitle: academicContext.courseTitle || 'Curriculum Course',
        unitIds: academicContext.unitId ? [academicContext.unitId] : [],
        unitTitle: academicContext.unitTitle,
        topicIds: academicContext.topicId ? [academicContext.topicId] : [],
        topicTitle: academicContext.topicTitle,
        title,
        contentType: 'mcq',
        status: 'approved',
        generationConfig: {
          ...academicContext,
          mcqConfig: {
            questionCount: questions.length,
            optionsCount,
            questionType,
            difficultyDistribution: diffDistribution,
            bloomDistribution,
            includeExplanation,
          },
        } as any,
        content: {
          questions,
        },
      });
      navigate('/content');
    } catch {
      // toast shown in context
    }
  };

  const getBloomBadgeColor = (bloom: string) => {
    switch (bloom) {
      case 'Remember':
        return 'bg-blue-100 dark:bg-blue-950 text-blue-800 dark:text-blue-300';
      case 'Understand':
        return 'bg-teal-100 dark:bg-teal-950 text-teal-800 dark:text-teal-300';
      case 'Apply':
        return 'bg-emerald-100 dark:bg-emerald-950 text-emerald-800 dark:text-emerald-300';
      case 'Analyze':
        return 'bg-amber-100 dark:bg-amber-950 text-amber-800 dark:text-amber-300';
      case 'Evaluate':
        return 'bg-orange-100 dark:bg-orange-950 text-orange-800 dark:text-orange-300';
      case 'Create':
        return 'bg-purple-100 dark:bg-purple-950 text-purple-800 dark:text-purple-300';
      default:
        return 'bg-neutral-100 text-neutral-800';
    }
  };

  return (
    <div className="max-w-4xl mx-auto space-y-6 animate-in fade-in duration-150">
      {/* Top Bar Navigation */}
      <div className="flex items-center justify-between">
        <button
          type="button"
          onClick={() => (stage === 'review' ? setStage('config') : navigate('/content/create'))}
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-neutral-500 hover:text-neutral-900 dark:hover:text-neutral-100 transition-colors"
        >
          <ArrowLeft className="w-4 h-4" />
          {stage === 'review' ? 'Reconfigure Parameters' : 'Back to Content Wizard'}
        </button>

        <span className="text-xs px-2.5 py-0.5 rounded-full bg-indigo-50 dark:bg-indigo-950 text-indigo-700 dark:text-indigo-300 font-semibold border border-indigo-200 dark:border-indigo-800">
          MCQ Generator Workflow
        </span>
      </div>

      {/* ================= STAGE 1: CONFIGURATION (Section 8) ================= */}
      {stage === 'config' && (
        <Card padding="lg" className="space-y-6">
          <CardHeader
            title="Configure Multiple Choice Question (MCQ) Parameters"
            description={`Define question volume, answer options, difficulty split, and Bloom taxonomy targets for ${academicContext.courseCode || 'Curriculum Course'}.`}
          />

          {/* Context Banner */}
          <div className="p-3.5 rounded-xl bg-neutral-50 dark:bg-neutral-800/60 border border-neutral-200 dark:border-neutral-700 text-xs flex flex-wrap items-center gap-3">
            <span className="font-semibold text-neutral-900 dark:text-neutral-100">
              Course: {academicContext.courseCode} ({academicContext.courseTitle})
            </span>
            <span className="text-neutral-300 dark:text-neutral-600">·</span>
            <span className="text-neutral-600 dark:text-neutral-400">
              Unit: {academicContext.unitTitle || 'Core Curriculum'}
            </span>
            <span className="text-neutral-300 dark:text-neutral-600">·</span>
            <span className="text-neutral-600 dark:text-neutral-400">
              Topic: {academicContext.topicTitle || 'General Topic'}
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-2">
            {/* Number of Questions */}
            <Select
              label="Number of Questions *"
              value={String(questionCount)}
              onChange={e => setQuestionCount(Number(e.target.value))}
              options={[
                { value: '5', label: '5 Questions' },
                { value: '10', label: '10 Questions' },
                { value: '15', label: '15 Questions' },
                { value: '20', label: '20 Questions' },
                { value: '25', label: '25 Questions' },
                { value: '50', label: '50 Questions (Comprehensive Bank)' },
              ]}
            />

            {/* Options Count */}
            <Select
              label="Options per Question *"
              value={String(optionsCount)}
              onChange={e => setOptionsCount(Number(e.target.value))}
              options={[
                { value: '3', label: '3 Options (A, B, C)' },
                { value: '4', label: '4 Options (A, B, C, D - Standard)' },
                { value: '5', label: '5 Options (A, B, C, D, E)' },
              ]}
            />

            {/* Question Type */}
            <Select
              label="Question Style / Type *"
              value={questionType}
              onChange={e => setQuestionType(e.target.value as any)}
              options={[
                { value: 'Single Correct Answer', label: 'Single Correct Answer' },
                { value: 'Multiple Correct Answers', label: 'Multiple Correct Answers' },
                { value: 'Scenario Based', label: 'Scenario Based' },
                { value: 'Case Based', label: 'Case Based' },
              ]}
            />
          </div>

          {/* Difficulty Distribution (Section 8) */}
          <div className="pt-3 border-t border-neutral-100 dark:border-neutral-800 space-y-3">
            <div className="flex items-center justify-between">
              <label className="block text-xs font-bold uppercase tracking-wider text-neutral-700 dark:text-neutral-300">
                Difficulty Percentage Distribution (Total must equal 100%)
              </label>
              <span
                className={`text-xs font-mono font-bold ${
                  isDiffValid ? 'text-emerald-600 dark:text-emerald-400' : 'text-red-600 dark:text-red-400'
                }`}
              >
                Current Total: {totalDiffPercentage}% {isDiffValid ? '✓' : '(Must be 100%)'}
              </span>
            </div>

            <div className="grid grid-cols-3 gap-3">
              <Input
                label="Easy (%)"
                type="number"
                min="0"
                max="100"
                value={String(diffDistribution.easy)}
                onChange={e =>
                  setDiffDistribution(prev => ({ ...prev, easy: Number(e.target.value) || 0 }))
                }
              />
              <Input
                label="Medium (%)"
                type="number"
                min="0"
                max="100"
                value={String(diffDistribution.medium)}
                onChange={e =>
                  setDiffDistribution(prev => ({ ...prev, medium: Number(e.target.value) || 0 }))
                }
              />
              <Input
                label="Hard (%)"
                type="number"
                min="0"
                max="100"
                value={String(diffDistribution.hard)}
                onChange={e =>
                  setDiffDistribution(prev => ({ ...prev, hard: Number(e.target.value) || 0 }))
                }
              />
            </div>
          </div>

          {/* Bloom Distribution (Section 8) */}
          <div className="pt-3 border-t border-neutral-100 dark:border-neutral-800 space-y-3">
            <label className="block text-xs font-bold uppercase tracking-wider text-neutral-700 dark:text-neutral-300">
              Cognitive Bloom Level Distribution (%)
            </label>
            <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
              <Input
                label="Remember (%)"
                type="number"
                value={String(bloomDistribution.Remember)}
                onChange={e =>
                  setBloomDistribution(prev => ({ ...prev, Remember: Number(e.target.value) || 0 }))
                }
              />
              <Input
                label="Understand (%)"
                type="number"
                value={String(bloomDistribution.Understand)}
                onChange={e =>
                  setBloomDistribution(prev => ({ ...prev, Understand: Number(e.target.value) || 0 }))
                }
              />
              <Input
                label="Apply (%)"
                type="number"
                value={String(bloomDistribution.Apply)}
                onChange={e =>
                  setBloomDistribution(prev => ({ ...prev, Apply: Number(e.target.value) || 0 }))
                }
              />
              <Input
                label="Analyze (%)"
                type="number"
                value={String(bloomDistribution.Analyze)}
                onChange={e =>
                  setBloomDistribution(prev => ({ ...prev, Analyze: Number(e.target.value) || 0 }))
                }
              />
              <Input
                label="Evaluate (%)"
                type="number"
                value={String(bloomDistribution.Evaluate)}
                onChange={e =>
                  setBloomDistribution(prev => ({ ...prev, Evaluate: Number(e.target.value) || 0 }))
                }
              />
            </div>
          </div>

          {/* Include Explanation Toggle (Section 8) */}
          <div className="pt-3 border-t border-neutral-100 dark:border-neutral-800 flex items-center justify-between">
            <div>
              <span className="text-xs font-bold text-neutral-900 dark:text-neutral-100 block">
                Include Pedagogical Explanations & Rationale
              </span>
              <span className="text-[11px] text-neutral-500 dark:text-neutral-400">
                Generates detailed explanations for correct answers and rationale for distractors.
              </span>
            </div>

            <button
              type="button"
              onClick={() => setIncludeExplanation(prev => !prev)}
              className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-none focus:ring-2 focus:ring-indigo-600 focus:ring-offset-2 ${
                includeExplanation ? 'bg-indigo-600' : 'bg-neutral-300 dark:bg-neutral-700'
              }`}
            >
              <span
                className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow-sm ring-0 transition duration-200 ease-in-out ${
                  includeExplanation ? 'translate-x-5' : 'translate-x-0'
                }`}
              />
            </button>
          </div>

          {/* Additional Instructions & PDF Source (Section 18 & 19) */}
          <div className="pt-2">
            <PdfSourceInput
              label="Academic Source Material & Instructions"
              textValue={additionalInstructions}
              onTextChange={setAdditionalInstructions}
              pdfFile={sourcePdf}
              onPdfChange={setSourcePdf}
              placeholder="e.g. Include questions on relational calculus, or attach unit syllabus/lecture notes PDF..."
              helperText="Optional academic reference: provide text notes, upload a source PDF, or both."
            />
          </div>

          {/* Submit Action */}
          <div className="flex items-center justify-end gap-3 pt-4 border-t border-neutral-100 dark:border-neutral-800">
            <Button variant="outline" size="sm" onClick={() => navigate('/content')}>
              Cancel
            </Button>
            <Button
              variant="primary"
              size="md"
              onClick={handleStartGeneration}
              disabled={!isDiffValid}
              leftIcon={<Sparkles className="w-4 h-4" />}
            >
              Generate {questionCount} MCQs
            </Button>
          </div>
        </Card>
      )}

      {/* ================= SIMULATED LOADING MODAL (Section 18) ================= */}
      <GenerationLoadingModal
        isOpen={stage === 'generating'}
        onComplete={handleLoadingComplete}
        courseCode={academicContext.courseCode}
        topicName={academicContext.topicTitle || academicContext.unitTitle}
      />

      {/* ================= STAGE 2: REVIEW GENERATED MCQs (Section 10) ================= */}
      {stage === 'review' && (
        <div className="space-y-6">
          {/* Header Bar */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-lg font-bold text-neutral-900 dark:text-neutral-100">
                  Review Generated MCQs ({questions.length} Questions)
                </h2>
                <span className="text-xs px-2.5 py-0.5 rounded-full bg-emerald-100 dark:bg-emerald-950 text-emerald-800 dark:text-emerald-300 font-semibold">
                  Generation Ready
                </span>
              </div>
              <p className="text-xs text-neutral-500 dark:text-neutral-400 mt-1">
                Course: {academicContext.courseCode} · {academicContext.topicTitle || academicContext.unitTitle}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <Button
                variant="outline"
                size="sm"
                onClick={() => {
                  setNewQuestionForm({
                    question: '',
                    options: Array.from({ length: optionsCount }, () => ''),
                    correctAnswer: 0,
                    explanation: '',
                    difficulty: 'medium',
                    bloomLevel: 'Understand',
                    marks: 1,
                  });
                  setIsAddQuestionOpen(true);
                }}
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

          {/* Duplicate Warnings Banner (Sections 19, 20, 21) */}
          <DuplicateWarningBanner
            warnings={duplicateWarnings}
            onKeepBoth={idx => {
              setDuplicateWarnings(prev => prev.filter(w => w.questionIndex !== idx));
              success('Kept both question variants.', 'Notice');
            }}
            onEdit={idx => {
              setEditingQuestion({ index: idx, data: { ...questions[idx] } });
            }}
            onRegenerate={idx => handleRegenerateSingle(idx)}
            onDelete={idx => {
              setQuestionToDeleteIndex(idx);
            }}
          />

          {/* Question Cards List */}
          <div className="space-y-4">
            {questions.map((q, idx) => {
              const isSpinning = isRegeneratingSingle === q.id;

              return (
                <Card
                  key={q.id || idx}
                  padding="md"
                  className="space-y-4 hover:border-neutral-300 dark:hover:border-neutral-700 transition-colors"
                >
                  {/* Top line: Question number, badges & action buttons */}
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 pb-2 border-b border-neutral-100 dark:border-neutral-800">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="w-6 h-6 rounded-md bg-indigo-600 text-white font-mono text-xs font-bold flex items-center justify-center">
                        {idx + 1}
                      </span>
                      <span
                        className={`text-[10px] font-semibold px-2 py-0.5 rounded-full ${getBloomBadgeColor(
                          q.bloomLevel
                        )}`}
                      >
                        {q.bloomLevel}
                      </span>
                      <span className="text-[10px] font-mono px-2 py-0.5 rounded-full bg-neutral-100 dark:bg-neutral-800 text-neutral-600 dark:text-neutral-400 capitalize">
                        {q.difficulty}
                      </span>
                    </div>

                    {/* Per-Question Actions (Sections 10, 11, 12, 13) */}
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
                        className="p-1.5 rounded text-neutral-400 hover:text-indigo-600 dark:hover:text-indigo-400"
                        title="Edit Question"
                      >
                        <Edit2 className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleRegenerateSingle(idx)}
                        disabled={isSpinning}
                        className="p-1.5 rounded text-neutral-400 hover:text-indigo-600 dark:hover:text-indigo-400"
                        title="Regenerate only this question"
                      >
                        <RefreshCw className={`w-3.5 h-3.5 ${isSpinning ? 'animate-spin text-indigo-600' : ''}`} />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDuplicateQuestion(idx)}
                        className="p-1.5 rounded text-neutral-400 hover:text-neutral-700 dark:hover:text-neutral-200"
                        title="Duplicate Question"
                      >
                        <Copy className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setQuestionToDeleteIndex(idx)}
                        className="p-1.5 rounded text-neutral-400 hover:text-red-600 dark:hover:text-red-400"
                        title="Delete Question"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>

                  {/* Question Stem */}
                  <p className="text-xs sm:text-sm font-semibold text-neutral-900 dark:text-neutral-100 leading-relaxed">
                    {q.question}
                  </p>

                  {/* Options List: NEUTRAL DISPLAY ONLY (Sections 2 & 4) */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    {(q.options || []).map((opt, oIdx) => (
                      <div
                        key={oIdx}
                        className="p-2.5 rounded-lg border border-neutral-200 dark:border-neutral-800 bg-neutral-50/50 dark:bg-neutral-900/40 text-neutral-700 dark:text-neutral-300 text-xs flex items-start gap-2.5"
                      >
                        <span className="w-5 h-5 rounded-md font-bold font-mono text-xs flex items-center justify-center shrink-0 bg-neutral-200 dark:bg-neutral-700 text-neutral-700 dark:text-neutral-300">
                          {getOptionLetter(oIdx)}
                        </span>
                        <span className="leading-snug">{opt || ''}</span>
                      </div>
                    ))}
                  </div>
                </Card>
              );
            })}
          </div>

          {/* ================= SEPARATE ANSWER KEY (Sections 3, 5, 11) ================= */}
          <div className="pt-4 border-t-2 border-neutral-200 dark:border-neutral-800">
            <Card padding="lg" className="space-y-4 border-indigo-200/80 dark:border-indigo-900/60 bg-gradient-to-b from-white to-neutral-50/60 dark:from-neutral-900 dark:to-neutral-950">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-neutral-200 dark:border-neutral-800">
                <div className="space-y-0.5">
                  <div className="flex items-center gap-2">
                    <KeyRound className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                    <h2 className="text-sm font-bold uppercase tracking-wider text-neutral-900 dark:text-neutral-100">
                      Answer Key
                    </h2>
                    <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-emerald-100 dark:bg-emerald-950 text-emerald-800 dark:text-emerald-300">
                      Synchronized ({questions.length} Items)
                    </span>
                  </div>
                  <p className="text-[11px] text-neutral-500 dark:text-neutral-400">
                    Generated automatically from internal correct answer data.
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setShowAnswerExplanations(prev => !prev)}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded text-xs text-neutral-600 dark:text-neutral-400 hover:bg-neutral-100 dark:hover:bg-neutral-800 border border-neutral-200 dark:border-neutral-750 transition-colors"
                  >
                    {showAnswerExplanations ? (
                      <>
                        <EyeOff className="w-3.5 h-3.5" />
                        Hide Explanations
                      </>
                    ) : (
                      <>
                        <Eye className="w-3.5 h-3.5" />
                        Show Explanations
                      </>
                    )}
                  </button>

                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => setIsEditingAnswerKey(prev => !prev)}
                    leftIcon={<Edit2 className="w-3.5 h-3.5" />}
                  >
                    {isEditingAnswerKey ? 'Done Editing' : 'Edit Answer Key'}
                  </Button>
                </div>
              </div>

              {/* Answer Key Grid */}
              <div className="space-y-3">
                <div className="grid grid-cols-2 sm:grid-cols-5 md:grid-cols-6 gap-2">
                  {questions.map((q, idx) => {
                    const correctLetter = (typeof q.correctAnswer === 'number' && optionLetters[q.correctAnswer]) || getCorrectAnswerLetter(q.correctAnswer);
                    return (
                      <div
                        key={idx}
                        className="p-2.5 rounded-lg border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-900 flex items-center justify-between shadow-xs"
                      >
                        <span className="font-mono text-xs font-semibold text-neutral-500">
                          {idx + 1}.
                        </span>
                        {isEditingAnswerKey ? (
                          <select
                            value={q.correctAnswer}
                            onChange={e => {
                              const newAns = Number(e.target.value);
                              setQuestions(prev => {
                                const copy = [...prev];
                                copy[idx] = { ...copy[idx], correctAnswer: newAns };
                                return copy;
                              });
                            }}
                            className="font-mono font-bold text-xs bg-emerald-50 dark:bg-emerald-950 text-emerald-700 dark:text-emerald-300 border border-emerald-300 rounded px-1.5 py-0.5"
                          >
                            {(q.options || []).map((_, oIdx) => (
                              <option key={oIdx} value={oIdx}>
                                {getOptionLetter(oIdx)}
                              </option>
                            ))}
                          </select>
                        ) : (
                          <span className="w-6 h-6 rounded-md bg-emerald-600 text-white font-mono font-bold text-xs flex items-center justify-center">
                            {correctLetter}
                          </span>
                        )}
                      </div>
                    );
                  })}
                </div>

                {/* Explanations Breakdown if toggled */}
                {showAnswerExplanations && (
                  <div className="mt-4 pt-4 border-t border-neutral-100 dark:border-neutral-800 space-y-3">
                    <span className="text-xs font-bold uppercase tracking-wider text-neutral-700 dark:text-neutral-300 block">
                      Pedagogical Explanations & Rationale
                    </span>
                    {questions.map((q, idx) => {
                      const correctLetter = (typeof q.correctAnswer === 'number' && optionLetters[q.correctAnswer]) || getCorrectAnswerLetter(q.correctAnswer);
                      const correctOptText = (q.options && q.options[q.correctAnswer]) || '';
                      return (
                        <div
                          key={idx}
                          className="p-3 rounded-lg bg-neutral-50/70 dark:bg-neutral-850/50 border border-neutral-200/60 dark:border-neutral-800 text-xs space-y-1"
                        >
                          <div className="flex items-center gap-2">
                            <span className="font-bold text-neutral-900 dark:text-neutral-100">
                              Question {idx + 1}: Option {correctLetter}
                            </span>
                            {correctOptText && (
                              <span className="text-neutral-500">— {correctOptText}</span>
                            )}
                          </div>
                          {q.explanation && (
                            <p className="text-neutral-600 dark:text-neutral-400 pl-3 border-l-2 border-indigo-400">
                              {q.explanation}
                            </p>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </Card>
          </div>

          {/* Bottom Review Action Bar (Section 26) */}
          <div className="sticky bottom-4 p-4 rounded-2xl bg-white/95 dark:bg-neutral-900/95 backdrop-blur-md border border-neutral-200 dark:border-neutral-800 shadow-xl flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-center gap-2 text-xs text-neutral-500">
              <span>{questions.length} questions in current set</span>
              <span>·</span>
              <span className="text-emerald-600 font-semibold">Ready to commit</span>
            </div>

            <div className="flex items-center gap-2">
              <Button variant="ghost" size="sm" onClick={() => navigate('/content')}>
                Discard
              </Button>

              <Button
                variant="outline"
                size="sm"
                onClick={handleSaveDraft}
                leftIcon={<Save className="w-3.5 h-3.5" />}
              >
                Save Draft
              </Button>

              <Button
                variant="primary"
                size="sm"
                onClick={handleApproveAll}
                leftIcon={<CheckCircle2 className="w-3.5 h-3.5" />}
              >
                Approve & Finalize
              </Button>
            </div>
          </div>
        </div>
      )}

      {/* ================= EDIT QUESTION MODAL (Section 11) ================= */}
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
                      ? {
                          ...prev,
                          data: { ...prev.data, question: e.target.value },
                        }
                      : null
                  )
                }
                className="w-full text-xs px-3 py-2 rounded-lg border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-900 text-neutral-900 dark:text-neutral-100"
              />
            </div>

            <div className="space-y-2">
              <label className="block text-xs font-semibold text-neutral-700 dark:text-neutral-300">
                Options & Correct Answer Selection
              </label>
              {(editingQuestion.data.options || []).map((opt, oIdx) => (
                <div key={oIdx} className="flex items-center gap-2">
                  <input
                    type="radio"
                    name="correct_answer_edit"
                    checked={editingQuestion.data.correctAnswer === oIdx}
                    onChange={() =>
                      setEditingQuestion(prev =>
                        prev
                          ? {
                              ...prev,
                              data: { ...prev.data, correctAnswer: oIdx },
                            }
                          : null
                      )
                    }
                    className="text-indigo-600 focus:ring-indigo-500"
                  />
                  <Input
                    value={opt || ''}
                    onChange={e => {
                      const newOpts = [...editingQuestion.data.options];
                      newOpts[oIdx] = e.target.value;
                      setEditingQuestion(prev =>
                        prev
                          ? {
                              ...prev,
                              data: { ...prev.data, options: newOpts },
                            }
                          : null
                      );
                    }}
                    placeholder={`Option ${getOptionLetter(oIdx)}`}
                    className="flex-1"
                  />
                </div>
              ))}
            </div>

            <div className="grid grid-cols-2 gap-3">
              <Select
                label="Difficulty"
                value={editingQuestion.data.difficulty}
                onChange={e =>
                  setEditingQuestion(prev =>
                    prev
                      ? {
                          ...prev,
                          data: { ...prev.data, difficulty: e.target.value as any },
                        }
                      : null
                  )
                }
                options={[
                  { value: 'easy', label: 'Easy' },
                  { value: 'medium', label: 'Medium' },
                  { value: 'hard', label: 'Hard' },
                ]}
              />

              <Select
                label="Bloom’s Taxonomy"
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
                Pedagogical Explanation
              </label>
              <textarea
                rows={2}
                value={editingQuestion.data.explanation}
                onChange={e =>
                  setEditingQuestion(prev =>
                    prev
                      ? {
                          ...prev,
                          data: { ...prev.data, explanation: e.target.value },
                        }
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

      {/* ================= MANUAL ADD QUESTION MODAL (Section 10) ================= */}
      <Modal
        isOpen={isAddQuestionOpen}
        onClose={() => setIsAddQuestionOpen(false)}
        title="Add Custom Multiple Choice Question"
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
              placeholder="Enter technical question prompt..."
              className="w-full text-xs px-3 py-2 rounded-lg border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-900 text-neutral-900 dark:text-neutral-100"
              required
            />
          </div>

          <div className="space-y-2">
            <label className="block text-xs font-semibold text-neutral-700 dark:text-neutral-300">
              Options (Select Radio for Correct Choice)
            </label>
            {(newQuestionForm.options || []).map((opt, oIdx) => (
              <div key={oIdx} className="flex items-center gap-2">
                <input
                  type="radio"
                  name="manual_correct_opt"
                  checked={newQuestionForm.correctAnswer === oIdx}
                  onChange={() => setNewQuestionForm(prev => ({ ...prev, correctAnswer: oIdx }))}
                />
                <Input
                  value={opt || ''}
                  onChange={e => {
                    const updated = [...newQuestionForm.options];
                    updated[oIdx] = e.target.value;
                    setNewQuestionForm(prev => ({ ...prev, options: updated }));
                  }}
                  placeholder={`Option ${getOptionLetter(oIdx)}`}
                  className="flex-1"
                  required
                />
              </div>
            ))}
          </div>

          <div className="grid grid-cols-2 gap-3">
            <Select
              label="Difficulty"
              value={newQuestionForm.difficulty}
              onChange={e =>
                setNewQuestionForm(prev => ({ ...prev, difficulty: e.target.value as any }))
              }
              options={[
                { value: 'easy', label: 'Easy' },
                { value: 'medium', label: 'Medium' },
                { value: 'hard', label: 'Hard' },
              ]}
            />

            <Select
              label="Bloom’s Taxonomy"
              value={newQuestionForm.bloomLevel}
              onChange={e =>
                setNewQuestionForm(prev => ({ ...prev, bloomLevel: e.target.value as any }))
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
              Explanation & Rationale
            </label>
            <textarea
              rows={2}
              value={newQuestionForm.explanation}
              onChange={e => setNewQuestionForm(prev => ({ ...prev, explanation: e.target.value }))}
              placeholder="Why this answer is mathematically / technically valid..."
              className="w-full text-xs px-3 py-2 rounded-lg border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-900 text-neutral-900 dark:text-neutral-100"
            />
          </div>

          <div className="flex items-center justify-end gap-2 pt-3 border-t border-neutral-100 dark:border-neutral-800">
            <Button variant="outline" size="sm" onClick={() => setIsAddQuestionOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" variant="primary" size="sm">
              Add to Bank
            </Button>
          </div>
        </form>
      </Modal>

      {/* ================= DELETE CONFIRMATION DIALOG (Section 13) ================= */}
      <ConfirmDialog
        isOpen={questionToDeleteIndex !== null}
        onClose={() => setQuestionToDeleteIndex(null)}
        onConfirm={handleConfirmDeleteQuestion}
        title="Delete this question?"
        message={`Are you sure you want to remove Question #${
          questionToDeleteIndex !== null ? questionToDeleteIndex + 1 : ''
        } from the generated set?`}
        confirmLabel="Delete"
        cancelLabel="Cancel"
        variant="danger"
      />
    </div>
  );
};
