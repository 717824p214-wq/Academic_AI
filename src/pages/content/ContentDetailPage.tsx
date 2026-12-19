import React, { useState } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { useContent } from '../../context/ContentContext';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { Card, CardHeader } from '../../components/ui/Card';
import { Button } from '../../components/ui/Button';
import { Input } from '../../components/ui/Input';
import { ConfirmDialog } from '../../components/feedback/ConfirmDialog';
import { EmptyState } from '../../components/ui/EmptyState';
import { ExportModal } from '../../components/content/ExportModal';
import { pdfGeneratorService } from '../../services/pdfGeneratorService';
import { contentGenerationService } from '../../services/contentGenerationService';
import { formatDate, formatTimeAgo } from '../../utils/formatters';
import { MCQQuestion, AssessmentQuestion } from '../../types/content';
import {
  Sparkles,
  HelpCircle,
  FileCheck2,
  Users2,
  BookMarked,
  ArrowLeft,
  Edit,
  Edit2,
  Copy,
  Trash2,
  CheckCircle2,
  RotateCcw,
  Clock,
  Layers,
  BookOpen,
  Calendar,
  Check,
  Award,
  Download,
  FileDown,
  KeyRound,
  FileText,
  Save,
  X,
  Eye,
  EyeOff,
  ChevronDown,
  ChevronUp,
} from 'lucide-react';

export const ContentDetailPage: React.FC = () => {
  const { contentId } = useParams<{ contentId: string }>();
  const navigate = useNavigate();
  const { user } = useAuth();
  const {
    getContentById,
    updateContent,
    deleteContent,
    duplicateContent,
    approveContent,
  } = useContent();
  const { success, error: toastError, info } = useToast();

  const content = getContentById(contentId || '');

  // Delete modal state
  const [isDeleteDialogOpen, setIsDeleteDialogOpen] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);

  // Export modal state (for JSON, CSV, TXT)
  const [isExportModalOpen, setIsExportModalOpen] = useState(false);

  // Separate Answer Key edit state
  const [isEditingAnswerKey, setIsEditingAnswerKey] = useState(false);
  const [editedAnswerKeys, setEditedAnswerKeys] = useState<{ [qIndex: number]: number }>({});
  const [showAnswerExplanations, setShowAnswerExplanations] = useState(false);

  // Single Question Edit Modal State
  const [editingQuestionModal, setEditingQuestionModal] = useState<{
    index: number;
    question: MCQQuestion;
  } | null>(null);

  // Delete single question confirmation
  const [questionToDeleteIndex, setQuestionToDeleteIndex] = useState<number | null>(null);

  if (!content) {
    return (
      <div className="py-12 max-w-lg mx-auto text-center">
        <EmptyState
          icon={<HelpCircle className="w-10 h-10 text-neutral-400" />}
          title="Content Not Found"
          description="The requested academic content item does not exist or may have been deleted."
          actionLabel="Back to Content Library"
          onAction={() => navigate('/content')}
        />
      </div>
    );
  }

  const institutionName = user?.institutionName || 'Department of Academic Studies';

  // Duplicate Content (Section 9)
  const handleDuplicate = async () => {
    try {
      const duplicated = await duplicateContent(content.id);
      success('Content duplicated with questions and synchronized answer key.', 'Duplicated');
      navigate(`/content/${duplicated.id}`);
    } catch {
      // toast shown in context
    }
  };

  // Approve Content
  const handleApprove = async () => {
    try {
      await approveContent(content.id);
      success('Content marked as Approved & Finalized.', 'Approved');
    } catch {
      // toast shown in context
    }
  };

  // Delete Content Item
  const handleDelete = async () => {
    setIsDeleting(true);
    try {
      await deleteContent(content.id);
      navigate('/content');
    } finally {
      setIsDeleting(false);
      setIsDeleteDialogOpen(false);
    }
  };

  // Regenerate Content Entirely
  const handleRegenerate = () => {
    const routeMap = {
      mcq: `/content/create/mcq?courseId=${content.courseId}`,
      assessment: `/content/create/assessment?courseId=${content.courseId}`,
      activity: `/content/create/activity?courseId=${content.courseId}`,
      'learning-material': `/content/create/material?courseId=${content.courseId}`,
    };
    navigate(routeMap[content.contentType]);
  };

  // ===================== PDF EXPORT HANDLERS (Sections 12, 13, 14, 15, 16, 17) =====================

  const handleDownloadQuestionsPDF = () => {
    try {
      if (content.contentType === 'mcq') {
        pdfGeneratorService.downloadMCQQuestionsPDF(content, institutionName);
      } else if (content.contentType === 'assessment') {
        pdfGeneratorService.downloadAssessmentQuestionsPDF(content, institutionName);
      }
      success('Downloaded Questions PDF (Questions only, no answers).', 'PDF Ready');
    } catch (err) {
      toastError('Failed to generate Questions PDF.', 'Export Error');
    }
  };

  const handleDownloadAnswerKeyPDF = () => {
    try {
      if (content.contentType === 'mcq') {
        pdfGeneratorService.downloadMCQAnswerKeyPDF(content, institutionName);
      } else if (content.contentType === 'assessment') {
        pdfGeneratorService.downloadAssessmentAnswerKeyPDF(content, institutionName);
      }
      success('Downloaded Answer Key PDF (Official answer key only).', 'PDF Ready');
    } catch (err) {
      toastError('Failed to generate Answer Key PDF.', 'Export Error');
    }
  };

  const handleDownloadActivityPDF = () => {
    try {
      pdfGeneratorService.downloadActivityPDF(content, institutionName);
      success('Downloaded Activity Plan PDF.', 'PDF Ready');
    } catch {
      toastError('Failed to generate Activity PDF.', 'Export Error');
    }
  };

  const handleDownloadLearningMaterialPDF = () => {
    try {
      pdfGeneratorService.downloadLearningMaterialPDF(content, institutionName);
      success('Downloaded Learning Material PDF.', 'PDF Ready');
    } catch {
      toastError('Failed to generate Learning Material PDF.', 'Export Error');
    }
  };

  // ===================== ANSWER KEY ACTIONS (Section 11) =====================

  const handleStartEditAnswerKey = () => {
    const currentMap: { [qIndex: number]: number } = {};
    content.content.questions?.forEach((q, idx) => {
      currentMap[idx] = q.correctAnswer;
    });
    setEditedAnswerKeys(currentMap);
    setIsEditingAnswerKey(true);
  };

  const handleCancelEditAnswerKey = () => {
    setIsEditingAnswerKey(false);
    setEditedAnswerKeys({});
  };

  const handleSaveAnswerKey = async () => {
    if (!content.content.questions) return;

    try {
      const updatedQuestions = content.content.questions.map((q, idx) => ({
        ...q,
        correctAnswer: editedAnswerKeys[idx] !== undefined ? editedAnswerKeys[idx] : q.correctAnswer,
      }));

      await updateContent(content.id, {
        content: {
          ...content.content,
          questions: updatedQuestions,
        },
      });

      setIsEditingAnswerKey(false);
      success('Answer Key updated and synchronized successfully.', 'Answer Key Saved');
    } catch {
      toastError('Failed to save updated Answer Key.', 'Save Error');
    }
  };

  // ===================== PER-QUESTION EDIT & DELETE (Sections 6, 7, 8) =====================

  const handleDeleteSingleQuestion = async (idxToDelete: number) => {
    if (!content.content.questions) return;

    try {
      // Delete question, renumber remaining questions, sync answer key
      const updatedQuestions = content.content.questions
        .filter((_, i) => i !== idxToDelete)
        .map((q, newIdx) => ({
          ...q,
          order: newIdx + 1,
        }));

      await updateContent(content.id, {
        content: {
          ...content.content,
          questions: updatedQuestions,
        },
      });

      setQuestionToDeleteIndex(null);
      success(`Question #${idxToDelete + 1} deleted. Remaining questions renumbered.`, 'Synchronized');
    } catch {
      toastError('Failed to delete question.', 'Error');
    }
  };

  const handleSaveEditedQuestion = async () => {
    if (!editingQuestionModal || !content.content.questions) return;

    const { index, question } = editingQuestionModal;
    try {
      const updatedQuestions = [...content.content.questions];
      updatedQuestions[index] = {
        ...question,
        question: question.question.trim(),
      };

      await updateContent(content.id, {
        content: {
          ...content.content,
          questions: updatedQuestions,
        },
      });

      setEditingQuestionModal(null);
      success(`Question #${index + 1} updated. Answer Key remains synchronized.`, 'Saved');
    } catch {
      toastError('Failed to update question.', 'Error');
    }
  };

  const handleRegenerateSingleQuestion = async (index: number) => {
    if (!content.content.questions) return;
    const currentQ = content.content.questions[index];

    try {
      // Generate replacement question internally
      const newItems = contentGenerationService.generateMCQQuestions(content.generationConfig, 1);
      if (newItems.length > 0) {
        const replacement = {
          ...newItems[0],
          id: currentQ.id, // keep identifier
          order: index + 1,
        };

        const updatedQuestions = [...content.content.questions];
        updatedQuestions[index] = replacement;

        await updateContent(content.id, {
          content: {
            ...content.content,
            questions: updatedQuestions,
          },
        });

        success(`Question #${index + 1} regenerated. Answer Key updated automatically.`, 'Regenerated');
      }
    } catch {
      toastError('Failed to regenerate question.', 'Error');
    }
  };

  const getStatusBadge = () => {
    switch (content.status) {
      case 'approved':
        return (
          <span className="inline-flex items-center gap-1 px-3 py-1 rounded-full text-xs font-semibold bg-emerald-100 dark:bg-emerald-950 text-emerald-800 dark:text-emerald-300">
            <CheckCircle2 className="w-3.5 h-3.5" />
            Approved
          </span>
        );
      case 'generated':
        return (
          <span className="inline-flex items-center gap-1 px-3 py-1 rounded-full text-xs font-semibold bg-indigo-100 dark:bg-indigo-950 text-indigo-800 dark:text-indigo-300">
            <Sparkles className="w-3.5 h-3.5" />
            Generated
          </span>
        );
      case 'draft':
        return (
          <span className="inline-flex items-center gap-1 px-3 py-1 rounded-full text-xs font-semibold bg-amber-100 dark:bg-amber-950 text-amber-800 dark:text-amber-300">
            <Clock className="w-3.5 h-3.5" />
            Draft
          </span>
        );
    }
  };

  const optionLetters = ['A', 'B', 'C', 'D', 'E', 'F'];

  return (
    <div className="max-w-4xl mx-auto space-y-6 animate-in fade-in duration-150">
      {/* Top Bar Navigation */}
      <div className="flex items-center justify-between">
        <button
          type="button"
          onClick={() => navigate('/content')}
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-neutral-500 hover:text-neutral-900 dark:hover:text-neutral-100 transition-colors"
        >
          <ArrowLeft className="w-4 h-4" />
          Back to Content Workspace
        </button>

        <div className="flex items-center gap-2">
          {getStatusBadge()}
          <span className="text-xs font-mono uppercase px-2 py-0.5 rounded-full bg-neutral-100 dark:bg-neutral-800 text-neutral-600 dark:text-neutral-400">
            {content.contentType}
          </span>
        </div>
      </div>

      {/* Main Header Card with Actions (Section 10, 14, 27) */}
      <Card padding="lg" className="space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
          <div className="space-y-1.5">
            <span className="text-xs font-mono font-bold text-indigo-600 dark:text-indigo-400 uppercase tracking-wider">
              {content.courseCode} · {content.courseTitle}
            </span>
            <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-neutral-900 dark:text-neutral-100">
              {content.title}
            </h1>
            <div className="flex flex-wrap items-center gap-2.5 text-xs text-neutral-500 dark:text-neutral-400 pt-1">
              {content.unitTitle && (
                <>
                  <span className="flex items-center gap-1">
                    <Layers className="w-3.5 h-3.5" />
                    {content.unitTitle}
                  </span>
                  <span aria-hidden="true">·</span>
                </>
              )}
              {content.topicTitle && (
                <>
                  <span className="flex items-center gap-1">
                    <BookOpen className="w-3.5 h-3.5" />
                    {content.topicTitle}
                  </span>
                  <span aria-hidden="true">·</span>
                </>
              )}
              <span className="flex items-center gap-1">
                <Calendar className="w-3.5 h-3.5" />
                Created {formatDate(content.createdAt)}
              </span>
              <span aria-hidden="true">·</span>
              <span>Updated {formatTimeAgo(content.updatedAt)}</span>
            </div>
          </div>

          {/* Action Buttons: Edit, Duplicate, Delete, Approve, Regenerate (Section 10) */}
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {content.status !== 'approved' && (
              <Button
                variant="primary"
                size="sm"
                onClick={handleApprove}
                leftIcon={<CheckCircle2 className="w-3.5 h-3.5" />}
              >
                Approve
              </Button>
            )}

            <Button
              variant="outline"
              size="sm"
              onClick={() => navigate(`/content/${content.id}/edit`)}
              leftIcon={<Edit className="w-3.5 h-3.5" />}
            >
              Edit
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
              onClick={handleRegenerate}
              leftIcon={<RotateCcw className="w-3.5 h-3.5" />}
              title="Regenerate with fresh parameters"
            >
              Regenerate
            </Button>

            <Button
              variant="ghost"
              size="sm"
              onClick={() => setIsDeleteDialogOpen(true)}
              className="text-neutral-400 hover:text-red-600 dark:hover:text-red-400"
              title="Delete Content"
            >
              <Trash2 className="w-3.5 h-3.5" />
            </Button>
          </div>
        </div>

        {/* Dedicated PDF Export Strip (Sections 12, 13, 14) */}
        <div className="pt-3 border-t border-neutral-100 dark:border-neutral-800 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <span className="text-xs font-semibold text-neutral-500 dark:text-neutral-400">
              Export Academic Documents:
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* MCQ Separate PDFs */}
            {content.contentType === 'mcq' && (
              <>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={handleDownloadQuestionsPDF}
                  leftIcon={<Download className="w-3.5 h-3.5 text-indigo-600" />}
                  className="border-indigo-200 dark:border-indigo-800 hover:bg-indigo-50 dark:hover:bg-indigo-950/50"
                >
                  Download Questions PDF
                </Button>

                <Button
                  variant="outline"
                  size="sm"
                  onClick={handleDownloadAnswerKeyPDF}
                  leftIcon={<KeyRound className="w-3.5 h-3.5 text-emerald-600" />}
                  className="border-emerald-200 dark:border-emerald-800 hover:bg-emerald-50 dark:hover:bg-emerald-950/50"
                >
                  Download Answer Key PDF
                </Button>
              </>
            )}

            {/* Assessment Separate PDFs */}
            {content.contentType === 'assessment' && (
              <>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={handleDownloadQuestionsPDF}
                  leftIcon={<Download className="w-3.5 h-3.5 text-indigo-600" />}
                >
                  Download Questions PDF
                </Button>

                <Button
                  variant="outline"
                  size="sm"
                  onClick={handleDownloadAnswerKeyPDF}
                  leftIcon={<KeyRound className="w-3.5 h-3.5 text-emerald-600" />}
                >
                  Download Answer Key PDF
                </Button>
              </>
            )}

            {/* Activity PDF */}
            {content.contentType === 'activity' && (
              <Button
                variant="outline"
                size="sm"
                onClick={handleDownloadActivityPDF}
                leftIcon={<FileDown className="w-3.5 h-3.5 text-amber-600" />}
              >
                Download Activity PDF
              </Button>
            )}

            {/* Learning Material PDF */}
            {content.contentType === 'learning-material' && (
              <Button
                variant="outline"
                size="sm"
                onClick={handleDownloadLearningMaterialPDF}
                leftIcon={<FileDown className="w-3.5 h-3.5 text-blue-600" />}
              >
                Download Learning Material PDF
              </Button>
            )}

            <Button
              variant="ghost"
              size="sm"
              onClick={() => setIsExportModalOpen(true)}
              className="text-neutral-500 hover:text-neutral-800 dark:hover:text-neutral-200"
            >
              More Formats...
            </Button>
          </div>
        </div>
      </Card>

      {/* ================= CONTENT DISPLAY BODY (Section 2, 3, 15, 16, 17) ================= */}

      {/* 1. MCQ RENDER: STRICTLY SEPARATED QUESTIONS & ANSWER KEY (Sections 2 & 3) */}
      {content.contentType === 'mcq' && content.content.questions && (
        <div className="space-y-6">
          {/* Question Section Header */}
          <div className="flex items-center justify-between pb-1 border-b border-neutral-200 dark:border-neutral-800 text-xs font-semibold text-neutral-600 dark:text-neutral-400">
            <span className="uppercase tracking-wider font-bold">
              Question Paper ({content.content.questions.length} Questions)
            </span>
            <span className="text-[11px] text-neutral-400">
              Objective Multiple Choice Format · Options A - D
            </span>
          </div>

          {/* QUESTIONS LIST: NO ANSWERS, NO GREEN COLOR, NO BADGES */}
          <div className="space-y-4">
            {content.content.questions.map((q, idx) => (
              <Card key={q.id || idx} padding="md" className="space-y-3">
                {/* Question Header: Number, Metadata & Per-Question Actions */}
                <div className="flex items-center justify-between pb-2 border-b border-neutral-100 dark:border-neutral-800 text-xs">
                  <div className="flex items-center gap-2">
                    <span className="w-6 h-6 rounded-md bg-indigo-600 text-white font-mono font-bold flex items-center justify-center text-xs">
                      {idx + 1}
                    </span>
                    <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300 border border-indigo-200 dark:border-indigo-800">
                      Bloom: {q.bloomLevel}
                    </span>
                    <span className="text-[10px] capitalize px-2 py-0.5 rounded-full bg-neutral-100 dark:bg-neutral-800 text-neutral-600 dark:text-neutral-400">
                      {q.difficulty}
                    </span>
                    <span className="text-[10px] font-mono px-2 py-0.5 rounded-full bg-neutral-100 dark:bg-neutral-800 text-neutral-600 dark:text-neutral-400">
                      [{q.marks || 1} Mark]
                    </span>
                  </div>

                  {/* Per-Question Actions: Edit, Regenerate, Delete */}
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => setEditingQuestionModal({ index: idx, question: { ...q } })}
                      className="p-1.5 rounded text-neutral-400 hover:text-indigo-600 dark:hover:text-indigo-400 transition-colors"
                      title="Edit Question"
                    >
                      <Edit2 className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleRegenerateSingleQuestion(idx)}
                      className="p-1.5 rounded text-neutral-400 hover:text-indigo-600 dark:hover:text-indigo-400 transition-colors"
                      title="Regenerate this question"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setQuestionToDeleteIndex(idx)}
                      className="p-1.5 rounded text-neutral-400 hover:text-red-600 dark:hover:text-red-400 transition-colors"
                      title="Delete Question"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>

                {/* Question Stem */}
                <p className="text-sm font-semibold text-neutral-900 dark:text-neutral-100 leading-relaxed">
                  {q.question}
                </p>

                {/* Options: Clean, neutral display ONLY. NEVER shows correct answer indicator! */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {q.options.map((opt, oIdx) => (
                    <div
                      key={oIdx}
                      className="p-2.5 rounded-lg border border-neutral-200 dark:border-neutral-800 bg-neutral-50/50 dark:bg-neutral-900/40 text-neutral-700 dark:text-neutral-300 text-xs flex items-start gap-2.5"
                    >
                      <span className="w-5 h-5 rounded-md font-bold font-mono text-xs flex items-center justify-center shrink-0 bg-neutral-200 dark:bg-neutral-700 text-neutral-700 dark:text-neutral-300">
                        {optionLetters[oIdx] || String(oIdx + 1)}
                      </span>
                      <span className="leading-snug">{opt}</span>
                    </div>
                  ))}
                </div>
              </Card>
            ))}
          </div>

          {/* ================= SEPARATE ANSWER KEY (Section 3, 5, 11) ================= */}
          <div className="pt-4 border-t-2 border-neutral-200 dark:border-neutral-800">
            <Card padding="lg" className="space-y-5 border-indigo-200/80 dark:border-indigo-900/60 bg-gradient-to-b from-white to-neutral-50/60 dark:from-neutral-900 dark:to-neutral-950">
              {/* Answer Key Header & Actions */}
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-neutral-200 dark:border-neutral-800">
                <div className="space-y-0.5">
                  <div className="flex items-center gap-2">
                    <KeyRound className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                    <h2 className="text-sm font-bold uppercase tracking-wider text-neutral-900 dark:text-neutral-100">
                      Answer Key
                    </h2>
                    <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-emerald-100 dark:bg-emerald-950 text-emerald-800 dark:text-emerald-300">
                      Synchronized
                    </span>
                  </div>
                  <p className="text-[11px] text-neutral-500 dark:text-neutral-400">
                    Generated automatically from internally stored correct-answer data.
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

                  {!isEditingAnswerKey ? (
                    <>
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={handleStartEditAnswerKey}
                        leftIcon={<Edit2 className="w-3.5 h-3.5" />}
                      >
                        Edit Answer Key
                      </Button>

                      <Button
                        variant="primary"
                        size="sm"
                        onClick={handleDownloadAnswerKeyPDF}
                        leftIcon={<Download className="w-3.5 h-3.5" />}
                      >
                        Download Answer Key PDF
                      </Button>
                    </>
                  ) : (
                    <>
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={handleCancelEditAnswerKey}
                        leftIcon={<X className="w-3.5 h-3.5" />}
                      >
                        Cancel
                      </Button>

                      <Button
                        variant="primary"
                        size="sm"
                        onClick={handleSaveAnswerKey}
                        leftIcon={<Save className="w-3.5 h-3.5" />}
                      >
                        Save Answer Key
                      </Button>
                    </>
                  )}
                </div>
              </div>

              {/* Answer Key Grid (Normal View) */}
              {!isEditingAnswerKey ? (
                <div className="space-y-3">
                  <div className="grid grid-cols-2 sm:grid-cols-5 md:grid-cols-6 gap-2">
                    {content.content.questions.map((q, idx) => {
                      const correctLetter = optionLetters[q.correctAnswer] || '?';
                      return (
                        <div
                          key={idx}
                          className="p-2.5 rounded-lg border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-900 flex items-center justify-between shadow-xs"
                        >
                          <span className="font-mono text-xs font-semibold text-neutral-500">
                            {idx + 1}.
                          </span>
                          <span className="w-6 h-6 rounded-md bg-emerald-600 text-white font-mono font-bold text-xs flex items-center justify-center">
                            {correctLetter}
                          </span>
                        </div>
                      );
                    })}
                  </div>

                  {/* Optional Explanations Breakdown in Answer Key (Section 4) */}
                  {showAnswerExplanations && (
                    <div className="mt-4 pt-4 border-t border-neutral-100 dark:border-neutral-800 space-y-3">
                      <span className="text-xs font-bold uppercase tracking-wider text-neutral-700 dark:text-neutral-300 block">
                        Pedagogical Rationale & Explanations
                      </span>
                      {content.content.questions.map((q, idx) => {
                        const correctLetter = optionLetters[q.correctAnswer] || '?';
                        const optionText = q.options[q.correctAnswer] || '';
                        return (
                          <div
                            key={idx}
                            className="p-3 rounded-lg bg-neutral-50/70 dark:bg-neutral-850/50 border border-neutral-200/60 dark:border-neutral-800 text-xs space-y-1"
                          >
                            <div className="flex items-center gap-2">
                              <span className="font-bold text-neutral-900 dark:text-neutral-100">
                                Question {idx + 1}: Option {correctLetter}
                              </span>
                              <span className="text-neutral-500">— {optionText}</span>
                            </div>
                            {q.explanation && (
                              <p className="text-neutral-600 dark:text-neutral-400 pl-4 border-l-2 border-indigo-400">
                                {q.explanation}
                              </p>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              ) : (
                /* Answer Key In-Place Editor (Section 11) */
                <div className="space-y-4">
                  <div className="p-3 rounded-lg bg-indigo-50 dark:bg-indigo-950/40 border border-indigo-200 dark:border-indigo-800 text-xs text-indigo-900 dark:text-indigo-200">
                    <span className="font-bold">Edit Mode: </span>
                    Select the designated correct answer letter for each question. Click Save when finished.
                  </div>

                  <div className="space-y-3">
                    {content.content.questions.map((q, idx) => {
                      const selectedVal =
                        editedAnswerKeys[idx] !== undefined ? editedAnswerKeys[idx] : q.correctAnswer;

                      return (
                        <div
                          key={idx}
                          className="p-3 rounded-lg border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-900 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs"
                        >
                          <div className="space-y-1 min-w-0">
                            <span className="font-bold text-neutral-900 dark:text-neutral-100 block">
                              Question #{idx + 1}: {q.question.substring(0, 80)}...
                            </span>
                            <span className="text-[11px] text-neutral-500 truncate block">
                              Current Option: {optionLetters[selectedVal]} (
                              {q.options[selectedVal] || ''})
                            </span>
                          </div>

                          <div className="flex items-center gap-1.5 shrink-0">
                            {q.options.map((_, oIdx) => {
                              const letter = optionLetters[oIdx];
                              const isSelected = selectedVal === oIdx;

                              return (
                                <button
                                  key={oIdx}
                                  type="button"
                                  onClick={() =>
                                    setEditedAnswerKeys(prev => ({ ...prev, [idx]: oIdx }))
                                  }
                                  className={`
                                    w-8 h-8 rounded-lg font-mono font-bold text-xs flex items-center justify-center transition-all
                                    ${
                                      isSelected
                                        ? 'bg-emerald-600 text-white shadow-xs scale-105'
                                        : 'bg-neutral-100 dark:bg-neutral-800 text-neutral-700 dark:text-neutral-300 hover:bg-neutral-200 dark:hover:bg-neutral-700'
                                    }
                                  `}
                                >
                                  {letter}
                                </button>
                              );
                            })}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}
            </Card>
          </div>
        </div>
      )}

      {/* 2. ASSESSMENT RENDER: QUESTIONS FOLLOWED BY SEPARATE ANSWER KEY (Section 15) */}
      {content.contentType === 'assessment' && (
        <div className="space-y-6">
          {content.content.assessmentMeta && (
            <Card padding="md" className="space-y-2 bg-neutral-50/50 dark:bg-neutral-800/30">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                <span className="font-semibold text-neutral-700 dark:text-neutral-300">
                  Duration: {content.content.assessmentMeta.duration}
                </span>
                <span className="font-bold font-mono text-emerald-600 dark:text-emerald-400">
                  Total Allocation: {content.content.assessmentMeta.totalMarks} Marks
                </span>
              </div>
              <p className="text-xs text-neutral-600 dark:text-neutral-400 whitespace-pre-line border-t border-neutral-200/60 dark:border-neutral-700 pt-2">
                <span className="font-semibold text-neutral-800 dark:text-neutral-200">Instructions: </span>
                {content.content.assessmentMeta.instructions}
              </p>
            </Card>
          )}

          {/* QUESTIONS LIST (Clean question paper view) */}
          <div className="space-y-4">
            <div className="flex items-center justify-between pb-1 border-b border-neutral-200 dark:border-neutral-800 text-xs font-semibold text-neutral-600 dark:text-neutral-400">
              <span className="uppercase tracking-wider font-bold">
                Assessment Questions ({content.content.assessmentQuestions?.length || 0} Items)
              </span>
            </div>

            {content.content.assessmentQuestions?.map((q, idx) => (
              <Card key={q.id || idx} padding="md" className="space-y-3">
                <div className="flex items-center justify-between pb-2 border-b border-neutral-100 dark:border-neutral-800 text-xs">
                  <div className="flex items-center gap-2">
                    <span className="w-6 h-6 rounded-md bg-emerald-600 text-white font-mono font-bold flex items-center justify-center">
                      Q{idx + 1}
                    </span>
                    <span className="uppercase text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-100 dark:bg-emerald-950 text-emerald-800 dark:text-emerald-300">
                      {q.type.replace('_', ' ')}
                    </span>
                    <span className="text-[10px] font-mono font-bold px-2 py-0.5 rounded-full bg-neutral-100 dark:bg-neutral-800 text-neutral-800 dark:text-neutral-200">
                      [{q.marks} Marks]
                    </span>
                  </div>
                  <span className="text-[10px] text-neutral-500">Bloom: {q.bloomLevel}</span>
                </div>

                <p className="text-sm font-semibold text-neutral-900 dark:text-neutral-100 leading-relaxed">
                  {q.question}
                </p>

                {/* If objective options exist, show neutral options */}
                {q.options && q.options.length > 0 && (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-1">
                    {q.options.map((opt, oIdx) => (
                      <div
                        key={oIdx}
                        className="p-2 rounded-lg border border-neutral-200 dark:border-neutral-800 text-xs text-neutral-700 dark:text-neutral-300 flex items-center gap-2 bg-neutral-50/50 dark:bg-neutral-900/40"
                      >
                        <span className="w-5 h-5 rounded-md font-mono font-bold text-xs flex items-center justify-center bg-neutral-200 dark:bg-neutral-700 text-neutral-700 dark:text-neutral-300">
                          {optionLetters[oIdx]}
                        </span>
                        <span>{opt}</span>
                      </div>
                    ))}
                  </div>
                )}
              </Card>
            ))}
          </div>

          {/* SEPARATE ANSWER KEY & EVALUATION RUBRICS (Section 15) */}
          <div className="pt-4 border-t-2 border-neutral-200 dark:border-neutral-800">
            <Card padding="lg" className="space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-neutral-200 dark:border-neutral-800">
                <div className="space-y-0.5">
                  <div className="flex items-center gap-2">
                    <KeyRound className="w-4 h-4 text-emerald-600" />
                    <h2 className="text-sm font-bold uppercase tracking-wider text-neutral-900 dark:text-neutral-100">
                      Answer Key & Evaluation Rubrics
                    </h2>
                  </div>
                  <p className="text-[11px] text-neutral-500">
                    Official grading criteria and model solutions for evaluators.
                  </p>
                </div>

                <Button
                  variant="primary"
                  size="sm"
                  onClick={handleDownloadAnswerKeyPDF}
                  leftIcon={<Download className="w-3.5 h-3.5" />}
                >
                  Download Answer Key PDF
                </Button>
              </div>

              <div className="space-y-3">
                {content.content.assessmentQuestions?.map((q, idx) => (
                  <div
                    key={idx}
                    className="p-3.5 rounded-lg border border-neutral-200 dark:border-neutral-800 bg-neutral-50/50 dark:bg-neutral-900/40 space-y-1.5 text-xs"
                  >
                    <div className="flex items-center justify-between">
                      <span className="font-bold text-neutral-900 dark:text-neutral-100">
                        Q{idx + 1}. [{q.marks} Marks] {q.type.replace('_', ' ').toUpperCase()}
                      </span>
                    </div>

                    {q.rubric && (
                      <div className="text-neutral-600 dark:text-neutral-400 pl-3 border-l-2 border-emerald-500">
                        <span className="font-semibold text-neutral-800 dark:text-neutral-200 block mb-0.5">
                          Marking Scheme / Expected Solution:
                        </span>
                        {q.rubric}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </Card>
          </div>
        </div>
      )}

      {/* 3. ACTIVITY RENDER (Section 16) */}
      {content.contentType === 'activity' && content.content.activity && (
        <Card padding="lg" className="space-y-6">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="p-4 rounded-xl bg-neutral-50 dark:bg-neutral-800/40 border border-neutral-200/70 dark:border-neutral-750 space-y-1">
              <span className="text-xs font-bold text-neutral-800 dark:text-neutral-200 uppercase tracking-wider block">
                Learning Objective
              </span>
              <p className="text-xs text-neutral-600 dark:text-neutral-400 leading-relaxed">
                {content.content.activity.learningObjective}
              </p>
            </div>

            <div className="p-4 rounded-xl bg-neutral-50 dark:bg-neutral-800/40 border border-neutral-200/70 dark:border-neutral-750 space-y-1">
              <span className="text-xs font-bold text-neutral-800 dark:text-neutral-200 uppercase tracking-wider block">
                Required Resources
              </span>
              <p className="text-xs text-neutral-600 dark:text-neutral-400 leading-relaxed">
                {content.content.activity.resources}
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
            <div className="space-y-3">
              <h3 className="text-xs font-bold uppercase tracking-wider text-neutral-700 dark:text-neutral-300">
                Student Instructions & Tasks
              </h3>
              <div className="space-y-2">
                {content.content.activity.studentInstructions.map((inst, i) => (
                  <div key={i} className="p-3 rounded-lg border border-neutral-200 dark:border-neutral-800 text-xs text-neutral-700 dark:text-neutral-300">
                    <span className="font-bold text-indigo-600 mr-2">Step {i + 1}:</span>
                    {inst}
                  </div>
                ))}
              </div>
            </div>

            <div className="space-y-3">
              <h3 className="text-xs font-bold uppercase tracking-wider text-neutral-700 dark:text-neutral-300">
                Faculty Facilitation Guide
              </h3>
              <div className="space-y-2">
                {content.content.activity.facultyInstructions.map((inst, i) => (
                  <div key={i} className="p-3 rounded-lg border border-neutral-200 dark:border-neutral-800 text-xs text-neutral-700 dark:text-neutral-300 bg-neutral-50/50 dark:bg-neutral-900/40">
                    <span className="font-bold text-amber-600 mr-2">#{i + 1}</span>
                    {inst}
                  </div>
                ))}
              </div>
            </div>
          </div>

          {content.content.activity.evaluationRubric && (
            <div className="space-y-3 pt-3 border-t border-neutral-100 dark:border-neutral-800">
              <h3 className="text-xs font-bold uppercase tracking-wider text-neutral-700 dark:text-neutral-300">
                Evaluation Rubric
              </h3>
              <div className="overflow-x-auto">
                <table className="w-full text-xs text-left">
                  <thead>
                    <tr className="border-b border-neutral-200 dark:border-neutral-800 text-neutral-500 font-semibold">
                      <th className="pb-2">Criterion</th>
                      <th className="pb-2 w-24">Weight</th>
                      <th className="pb-2">Description</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-neutral-100 dark:divide-neutral-800">
                    {content.content.activity.evaluationRubric.map((r, i) => (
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
          )}
        </Card>
      )}

      {/* 4. LEARNING MATERIAL RENDER (Section 17) */}
      {content.contentType === 'learning-material' && content.content.material && (
        <div className="space-y-5">
          {content.content.material.sections.map((sec, idx) => (
            <Card key={sec.id || idx} padding="lg" className="space-y-3">
              <h3 className="text-sm font-bold text-neutral-900 dark:text-neutral-100 pb-2 border-b border-neutral-100 dark:border-neutral-800">
                {sec.title}
              </h3>
              <div className="text-xs text-neutral-700 dark:text-neutral-300 leading-relaxed whitespace-pre-line">
                {sec.content}
              </div>
            </Card>
          ))}
        </div>
      )}

      {/* ================= MODALS ================= */}

      {/* Single Question Editor Modal (Section 7) */}
      {editingQuestionModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-xs">
          <div className="bg-white dark:bg-neutral-900 rounded-2xl max-w-lg w-full p-6 shadow-2xl border border-neutral-200 dark:border-neutral-800 space-y-4 animate-in zoom-in-95 duration-150">
            <div className="flex items-center justify-between pb-3 border-b border-neutral-100 dark:border-neutral-800">
              <h3 className="text-sm font-bold text-neutral-900 dark:text-neutral-100">
                Edit Question #{editingQuestionModal.index + 1}
              </h3>
              <button
                type="button"
                onClick={() => setEditingQuestionModal(null)}
                className="text-neutral-400 hover:text-neutral-600"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-3">
              <div>
                <label className="text-xs font-semibold text-neutral-700 dark:text-neutral-300 block mb-1">
                  Question Text
                </label>
                <textarea
                  rows={3}
                  value={editingQuestionModal.question.question}
                  onChange={e =>
                    setEditingQuestionModal(prev =>
                      prev
                        ? {
                            ...prev,
                            question: { ...prev.question, question: e.target.value },
                          }
                        : null
                    )
                  }
                  className="w-full text-xs px-3 py-2 rounded-lg border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-800 text-neutral-900 dark:text-neutral-100"
                />
              </div>

              <div className="space-y-2">
                <label className="text-xs font-semibold text-neutral-700 dark:text-neutral-300 block">
                  Options & Correct Answer Selection
                </label>
                {editingQuestionModal.question.options.map((opt, oIdx) => (
                  <div key={oIdx} className="flex items-center gap-2">
                    <input
                      type="radio"
                      name="correct_modal_opt"
                      checked={editingQuestionModal.question.correctAnswer === oIdx}
                      onChange={() =>
                        setEditingQuestionModal(prev =>
                          prev
                            ? {
                                ...prev,
                                question: { ...prev.question, correctAnswer: oIdx },
                              }
                            : null
                        )
                      }
                    />
                    <span className="font-mono text-xs font-bold text-neutral-500 w-4">
                      {optionLetters[oIdx]}.
                    </span>
                    <Input
                      value={opt}
                      onChange={e => {
                        const newOpts = [...editingQuestionModal.question.options];
                        newOpts[oIdx] = e.target.value;
                        setEditingQuestionModal(prev =>
                          prev
                            ? {
                                ...prev,
                                question: { ...prev.question, options: newOpts },
                              }
                            : null
                        );
                      }}
                      className="flex-1"
                    />
                  </div>
                ))}
              </div>

              <div>
                <label className="text-xs font-semibold text-neutral-700 dark:text-neutral-300 block mb-1">
                  Explanation / Rationale (Internal)
                </label>
                <textarea
                  rows={2}
                  value={editingQuestionModal.question.explanation}
                  onChange={e =>
                    setEditingQuestionModal(prev =>
                      prev
                        ? {
                            ...prev,
                            question: { ...prev.question, explanation: e.target.value },
                          }
                        : null
                    )
                  }
                  className="w-full text-xs px-3 py-2 rounded-lg border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-800 text-neutral-900 dark:text-neutral-100"
                />
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 pt-3 border-t border-neutral-100 dark:border-neutral-800">
              <Button
                variant="outline"
                size="sm"
                onClick={() => setEditingQuestionModal(null)}
              >
                Cancel
              </Button>
              <Button
                variant="primary"
                size="sm"
                onClick={handleSaveEditedQuestion}
              >
                Save Changes
              </Button>
            </div>
          </div>
        </div>
      )}

      {/* Delete Question Confirmation Dialog (Section 6) */}
      <ConfirmDialog
        isOpen={questionToDeleteIndex !== null}
        onClose={() => setQuestionToDeleteIndex(null)}
        onConfirm={() => {
          if (questionToDeleteIndex !== null) {
            handleDeleteSingleQuestion(questionToDeleteIndex);
          }
        }}
        title="Delete Question?"
        message={`Are you sure you want to remove Question #${
          (questionToDeleteIndex ?? 0) + 1
        }? Remaining questions will be automatically renumbered and the Answer Key synchronized.`}
        confirmLabel="Delete & Renumber"
        cancelLabel="Cancel"
        variant="danger"
      />

      {/* Delete Content Item Dialog */}
      <ConfirmDialog
        isOpen={isDeleteDialogOpen}
        onClose={() => setIsDeleteDialogOpen(false)}
        onConfirm={handleDelete}
        title="Delete Content Item?"
        message={`Are you sure you want to permanently delete "${content.title}"?`}
        confirmLabel="Delete"
        cancelLabel="Cancel"
        variant="danger"
        isLoading={isDeleting}
      />

      {/* Multi-Format Export Modal */}
      <ExportModal
        isOpen={isExportModalOpen}
        onClose={() => setIsExportModalOpen(false)}
        content={content}
      />
    </div>
  );
};
