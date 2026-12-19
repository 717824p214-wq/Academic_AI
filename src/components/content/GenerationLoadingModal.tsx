import React, { useEffect, useState } from 'react';
import { Sparkles, CheckCircle2, Loader2, BookOpen, Layers, Target } from 'lucide-react';

interface GenerationLoadingModalProps {
  isOpen: boolean;
  onComplete: () => void;
  topicName?: string;
  courseCode?: string;
}

const GENERATION_STEPS = [
  { label: 'Analyzing course context and syllabus...', icon: BookOpen },
  { label: 'Reviewing selected topic and mapped learning outcomes...', icon: Layers },
  { label: 'Applying targeted difficulty distribution...', icon: Target },
  { label: 'Aligning cognitive verbs to Bloom’s taxonomy...', icon: Sparkles },
  { label: 'Synthesizing pedagogical content & explanations...', icon: CheckCircle2 },
];

export const GenerationLoadingModal: React.FC<GenerationLoadingModalProps> = ({
  isOpen,
  onComplete,
  topicName,
  courseCode,
}) => {
  const [currentStep, setCurrentStep] = useState(0);

  useEffect(() => {
    if (!isOpen) {
      setCurrentStep(0);
      return;
    }

    const interval = setInterval(() => {
      setCurrentStep(prev => {
        if (prev < GENERATION_STEPS.length - 1) {
          return prev + 1;
        } else {
          clearInterval(interval);
          setTimeout(() => {
            onComplete();
          }, 350);
          return prev;
        }
      });
    }, 450);

    return () => clearInterval(interval);
  }, [isOpen, onComplete]);

  if (!isOpen) return null;

  const progressPercentage = Math.round(((currentStep + 1) / GENERATION_STEPS.length) * 100);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-neutral-950/70 backdrop-blur-xs animate-in fade-in duration-200"
      role="dialog"
      aria-modal="true"
      aria-label="Generating Academic Content"
    >
      <div className="w-full max-w-md bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded-2xl p-6 sm:p-7 shadow-2xl space-y-6">
        {/* Header Icon */}
        <div className="text-center space-y-3">
          <div className="relative w-14 h-14 rounded-2xl bg-indigo-50 dark:bg-indigo-950/70 text-indigo-600 dark:text-indigo-400 mx-auto flex items-center justify-center">
            <Sparkles className="w-7 h-7 animate-pulse" />
            <div className="absolute -top-1 -right-1 w-4 h-4 rounded-full bg-emerald-500 border-2 border-white dark:border-neutral-900" />
          </div>

          <div>
            <h3 className="text-base sm:text-lg font-bold text-neutral-900 dark:text-neutral-100">
              Generating Academic Content
            </h3>
            <p className="text-xs text-neutral-500 dark:text-neutral-400 mt-1">
              Synthesizing learning materials for{' '}
              <span className="font-semibold text-neutral-800 dark:text-neutral-200">
                {courseCode || 'Selected Course'}
              </span>
              {topicName ? ` · ${topicName}` : ''}
            </p>
          </div>
        </div>

        {/* Progress bar */}
        <div className="space-y-1.5">
          <div className="flex items-center justify-between text-xs font-mono text-neutral-500 dark:text-neutral-400">
            <span>Synthesis Progress</span>
            <span className="font-bold text-indigo-600 dark:text-indigo-400">{progressPercentage}%</span>
          </div>
          <div className="w-full h-2 bg-neutral-100 dark:bg-neutral-800 rounded-full overflow-hidden">
            <div
              className="h-full bg-indigo-600 transition-all duration-300 ease-out rounded-full"
              style={{ width: `${progressPercentage}%` }}
            />
          </div>
        </div>

        {/* Step list */}
        <div className="space-y-3 pt-1">
          {GENERATION_STEPS.map((step, idx) => {
            const isCompleted = idx < currentStep;
            const isCurrent = idx === currentStep;
            const isPending = idx > currentStep;

            return (
              <div
                key={step.label}
                className={`flex items-center gap-3 text-xs transition-colors ${
                  isCurrent
                    ? 'text-neutral-900 dark:text-neutral-100 font-semibold'
                    : isCompleted
                    ? 'text-neutral-500 dark:text-neutral-400'
                    : 'text-neutral-300 dark:text-neutral-600'
                }`}
              >
                <div className="shrink-0 w-5 h-5 flex items-center justify-center">
                  {isCompleted ? (
                    <CheckCircle2 className="w-4 h-4 text-emerald-500" />
                  ) : isCurrent ? (
                    <Loader2 className="w-4 h-4 text-indigo-600 animate-spin" />
                  ) : (
                    <div className="w-2 h-2 rounded-full bg-neutral-300 dark:bg-neutral-700" />
                  )}
                </div>
                <span className="truncate">{step.label}</span>
              </div>
            );
          })}
        </div>

        {/* Informative footer */}
        <div className="pt-2 border-t border-neutral-100 dark:border-neutral-800/80 text-center">
          <p className="text-[11px] text-neutral-400 dark:text-neutral-500">
            Rule-based academic synthesis with outcome and taxonomy alignment
          </p>
        </div>
      </div>
    </div>
  );
};
