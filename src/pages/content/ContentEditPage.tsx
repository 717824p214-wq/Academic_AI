import React, { useState, useEffect } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { useContent } from '../../context/ContentContext';
import { useToast } from '../../context/ToastContext';
import { Card, CardHeader } from '../../components/ui/Card';
import { Button } from '../../components/ui/Button';
import { Input } from '../../components/ui/Input';
import { Select } from '../../components/ui/Select';
import { EmptyState } from '../../components/ui/EmptyState';
import {
  ContentStatus,
  GeneratedContent,
  MCQQuestion,
  AssessmentQuestion,
  MaterialSection,
} from '../../types/content';
import {
  Save,
  ArrowLeft,
  Trash2,
  Plus,
  HelpCircle,
  FileCheck2,
  Users2,
  BookMarked,
  CheckCircle2,
  KeyRound,
} from 'lucide-react';

export const ContentEditPage: React.FC = () => {
  const { contentId } = useParams<{ contentId: string }>();
  const navigate = useNavigate();
  const { getContentById, updateContent } = useContent();
  const { success, error: toastError } = useToast();

  const originalContent = getContentById(contentId || '');

  const [title, setTitle] = useState('');
  const [status, setStatus] = useState<ContentStatus>('draft');
  const [questions, setQuestions] = useState<MCQQuestion[]>([]);
  const [assessmentQuestions, setAssessmentQuestions] = useState<AssessmentQuestion[]>([]);
  const [sections, setSections] = useState<MaterialSection[]>([]);
  const [isSaving, setIsSaving] = useState(false);

  useEffect(() => {
    if (originalContent) {
      setTitle(originalContent.title);
      setStatus(originalContent.status);
      if (originalContent.content.questions) {
        setQuestions([...originalContent.content.questions]);
      }
      if (originalContent.content.assessmentQuestions) {
        setAssessmentQuestions([...originalContent.content.assessmentQuestions]);
      }
      if (originalContent.content.material?.sections) {
        setSections([...originalContent.content.material.sections]);
      }
    }
  }, [originalContent]);

  if (!originalContent) {
    return (
      <div className="py-12 max-w-lg mx-auto text-center">
        <EmptyState
          icon={<HelpCircle className="w-10 h-10 text-neutral-400" />}
          title="Content Not Found"
          description="The item you wish to edit does not exist or has been removed."
          actionLabel="Back to Content Library"
          onAction={() => navigate('/content')}
        />
      </div>
    );
  }

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;

    setIsSaving(true);
    try {
      const updatedPayload = { ...originalContent.content };

      if (originalContent.contentType === 'mcq') {
        updatedPayload.questions = questions;
      } else if (originalContent.contentType === 'assessment') {
        updatedPayload.assessmentQuestions = assessmentQuestions;
        if (updatedPayload.assessmentMeta) {
          updatedPayload.assessmentMeta.totalMarks = assessmentQuestions.reduce(
            (sum, q) => sum + (q.marks || 1),
            0
          );
        }
      } else if (originalContent.contentType === 'learning-material' && updatedPayload.material) {
        updatedPayload.material.sections = sections;
      }

      await updateContent(originalContent.id, {
        title: title.trim(),
        status,
        content: updatedPayload,
      });

      success('Content changes saved successfully.', 'Saved');
      navigate(`/content/${originalContent.id}`);
    } catch {
      // toast shown in context
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div className="max-w-4xl mx-auto space-y-6 animate-in fade-in duration-150">
      <div className="flex items-center justify-between">
        <button
          type="button"
          onClick={() => navigate(`/content/${originalContent.id}`)}
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-neutral-500 hover:text-neutral-900 dark:hover:text-neutral-100 transition-colors"
        >
          <ArrowLeft className="w-4 h-4" />
          Cancel & Return to Detail
        </button>

        <span className="text-xs px-2.5 py-0.5 rounded-full bg-indigo-50 dark:bg-indigo-950 text-indigo-700 dark:text-indigo-300 font-semibold border border-indigo-200 dark:border-indigo-800">
          Editing v{originalContent.version}
        </span>
      </div>

      <form onSubmit={handleSave} className="space-y-6">
        <Card padding="lg" className="space-y-5">
          <CardHeader
            title={`Edit ${originalContent.contentType.toUpperCase()} Document`}
            description={`Course: ${originalContent.courseCode} · ${originalContent.courseTitle}`}
          />

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="sm:col-span-2">
              <Input
                label="Content Title *"
                value={title}
                onChange={e => setTitle(e.target.value)}
                required
              />
            </div>

            <Select
              label="Lifecycle Status *"
              value={status}
              onChange={e => setStatus(e.target.value as ContentStatus)}
              options={[
                { value: 'draft', label: 'Draft' },
                { value: 'generated', label: 'Generated' },
                { value: 'approved', label: 'Approved & Finalized' },
              ]}
            />
          </div>
        </Card>

        {/* 1. MCQ QUESTIONS EDITOR */}
        {originalContent.contentType === 'mcq' && (
          <div className="space-y-4">
            <h3 className="text-sm font-bold text-neutral-900 dark:text-neutral-100">
              Multiple Choice Questions ({questions.length})
            </h3>

            {questions.map((q, idx) => (
              <Card key={q.id || idx} padding="md" className="space-y-3">
                <div className="flex items-center justify-between">
                  <span className="font-mono font-bold text-xs text-indigo-600">
                    Question #{idx + 1}
                  </span>
                  <button
                    type="button"
                    onClick={() => setQuestions(prev => prev.filter((_, i) => i !== idx))}
                    className="text-neutral-400 hover:text-red-600 text-xs flex items-center gap-1"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    Remove
                  </button>
                </div>

                <textarea
                  rows={2}
                  value={q.question}
                  onChange={e => {
                    const copy = [...questions];
                    copy[idx].question = e.target.value;
                    setQuestions(copy);
                  }}
                  className="w-full text-xs px-3 py-2 rounded-lg border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-900 text-neutral-900 dark:text-neutral-100"
                />

                <div className="space-y-2">
                  <label className="text-xs font-semibold text-neutral-700 dark:text-neutral-300 block">
                    Options & Correct Selection
                  </label>
                  {q.options.map((opt, oIdx) => (
                    <div key={oIdx} className="flex items-center gap-2">
                      <input
                        type="radio"
                        name={`correct_${q.id || idx}`}
                        checked={q.correctAnswer === oIdx}
                        onChange={() => {
                          const copy = [...questions];
                          copy[idx].correctAnswer = oIdx;
                          setQuestions(copy);
                        }}
                      />
                      <Input
                        value={opt}
                        onChange={e => {
                          const copy = [...questions];
                          copy[idx].options[oIdx] = e.target.value;
                          setQuestions(copy);
                        }}
                        className="flex-1"
                      />
                    </div>
                  ))}
                </div>

                <div>
                  <label className="text-xs font-semibold text-neutral-700 dark:text-neutral-300 block mb-1">
                    Explanation
                  </label>
                  <textarea
                    rows={2}
                    value={q.explanation}
                    onChange={e => {
                      const copy = [...questions];
                      copy[idx].explanation = e.target.value;
                      setQuestions(copy);
                    }}
                    className="w-full text-xs px-3 py-2 rounded-lg border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-900 text-neutral-900 dark:text-neutral-100"
                  />
                </div>
              </Card>
            ))}

            {/* Live Synchronized Answer Key Preview (Sections 3 & 5) */}
            <Card padding="md" className="space-y-3 bg-neutral-50/70 dark:bg-neutral-850/50 border border-neutral-200/80 dark:border-neutral-800">
              <div className="flex items-center justify-between pb-2 border-b border-neutral-200 dark:border-neutral-750">
                <div className="flex items-center gap-2">
                  <KeyRound className="w-4 h-4 text-emerald-600" />
                  <span className="text-xs font-bold uppercase tracking-wider text-neutral-800 dark:text-neutral-200">
                    Live Synchronized Answer Key
                  </span>
                </div>
                <span className="text-[10px] text-emerald-600 dark:text-emerald-400 font-semibold bg-emerald-50 dark:bg-emerald-950/60 px-2 py-0.5 rounded-full border border-emerald-200 dark:border-emerald-800">
                  Auto-Synchronized
                </span>
              </div>
              <div className="grid grid-cols-3 sm:grid-cols-6 md:grid-cols-8 gap-2">
                {questions.map((q, idx) => (
                  <div
                    key={idx}
                    className="p-2 rounded-lg border border-neutral-200 dark:border-neutral-700 bg-white dark:bg-neutral-900 flex items-center justify-between text-xs"
                  >
                    <span className="font-mono text-neutral-500">{idx + 1}.</span>
                    <span className="w-5 h-5 rounded-md bg-emerald-600 text-white font-mono font-bold flex items-center justify-center text-xs">
                      {['A', 'B', 'C', 'D', 'E'][q.correctAnswer] || '?'}
                    </span>
                  </div>
                ))}
              </div>
            </Card>
          </div>
        )}

        {/* 2. ASSESSMENT QUESTIONS EDITOR */}
        {originalContent.contentType === 'assessment' && (
          <div className="space-y-4">
            <h3 className="text-sm font-bold text-neutral-900 dark:text-neutral-100">
              Assessment Items ({assessmentQuestions.length})
            </h3>

            {assessmentQuestions.map((q, idx) => (
              <Card key={q.id || idx} padding="md" className="space-y-3">
                <div className="flex items-center justify-between">
                  <span className="font-mono font-bold text-xs text-emerald-600">
                    Question #{idx + 1} · {q.type.replace('_', ' ')}
                  </span>
                  <button
                    type="button"
                    onClick={() => setAssessmentQuestions(prev => prev.filter((_, i) => i !== idx))}
                    className="text-neutral-400 hover:text-red-600 text-xs flex items-center gap-1"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    Remove
                  </button>
                </div>

                <textarea
                  rows={2}
                  value={q.question}
                  onChange={e => {
                    const copy = [...assessmentQuestions];
                    copy[idx].question = e.target.value;
                    setAssessmentQuestions(copy);
                  }}
                  className="w-full text-xs px-3 py-2 rounded-lg border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-900 text-neutral-900 dark:text-neutral-100"
                />

                <div className="grid grid-cols-2 gap-3">
                  <Input
                    label="Marks"
                    type="number"
                    value={String(q.marks)}
                    onChange={e => {
                      const copy = [...assessmentQuestions];
                      copy[idx].marks = Number(e.target.value) || 1;
                      setAssessmentQuestions(copy);
                    }}
                  />
                  <Input
                    label="Rubric Guidance"
                    value={q.rubric || ''}
                    onChange={e => {
                      const copy = [...assessmentQuestions];
                      copy[idx].rubric = e.target.value;
                      setAssessmentQuestions(copy);
                    }}
                  />
                </div>
              </Card>
            ))}
          </div>
        )}

        {/* 3. MATERIAL SECTIONS EDITOR */}
        {originalContent.contentType === 'learning-material' && (
          <div className="space-y-4">
            <h3 className="text-sm font-bold text-neutral-900 dark:text-neutral-100">
              Module Sections ({sections.length})
            </h3>

            {sections.map((sec, idx) => (
              <Card key={sec.id || idx} padding="md" className="space-y-3">
                <Input
                  label="Section Title"
                  value={sec.title}
                  onChange={e => {
                    const copy = [...sections];
                    copy[idx].title = e.target.value;
                    setSections(copy);
                  }}
                />

                <textarea
                  rows={5}
                  value={sec.content}
                  onChange={e => {
                    const copy = [...sections];
                    copy[idx].content = e.target.value;
                    setSections(copy);
                  }}
                  className="w-full text-xs px-3 py-2 rounded-lg border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-900 text-neutral-900 dark:text-neutral-100 font-mono"
                />
              </Card>
            ))}
          </div>
        )}

        {/* Bottom Actions */}
        <div className="flex items-center justify-end gap-3 pt-4 border-t border-neutral-100 dark:border-neutral-800">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => navigate(`/content/${originalContent.id}`)}
          >
            Cancel
          </Button>
          <Button
            type="submit"
            variant="primary"
            size="md"
            isLoading={isSaving}
            leftIcon={<Save className="w-4 h-4" />}
          >
            Save All Changes
          </Button>
        </div>
      </form>
    </div>
  );
};
