import React from 'react';
import { AlertTriangle, Clock, RefreshCw, Trash2, Edit2, Check, ShieldAlert } from 'lucide-react';
import { DuplicateWarning } from '../../types/content';
import { Button } from '../ui/Button';

interface DuplicateWarningBannerProps {
  warnings: DuplicateWarning[];
  onKeepBoth: (index: number) => void;
  onEdit: (index: number) => void;
  onRegenerate: (index: number) => void;
  onDelete: (index: number) => void;
}

export const DuplicateWarningBanner: React.FC<DuplicateWarningBannerProps> = ({
  warnings,
  onKeepBoth,
  onEdit,
  onRegenerate,
  onDelete,
}) => {
  if (!warnings || warnings.length === 0) return null;

  return (
    <div className="space-y-3 my-4">
      {warnings.map((warn, i) => {
        const isHistorical = warn.type === 'historical';

        return (
          <div
            key={`${warn.type}_${warn.questionIndex}_${i}`}
            className="p-4 rounded-xl border border-amber-300 dark:border-amber-900/60 bg-amber-50/80 dark:bg-amber-950/30 text-amber-950 dark:text-amber-100 transition-all shadow-xs"
          >
            <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
              <div className="flex items-start gap-3">
                <div className="p-2 rounded-lg bg-amber-100 dark:bg-amber-900/50 text-amber-700 dark:text-amber-300 shrink-0">
                  {isHistorical ? <Clock className="w-4 h-4" /> : <ShieldAlert className="w-4 h-4" />}
                </div>

                <div className="space-y-1">
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-bold uppercase tracking-wider text-amber-800 dark:text-amber-300">
                      {isHistorical ? 'Potential Historical Duplicate' : 'Potential Internal Duplicate Detected'}
                    </span>
                    <span className="text-[10px] font-mono px-2 py-0.5 rounded-full bg-amber-200/80 dark:bg-amber-900/70 text-amber-900 dark:text-amber-200 font-semibold">
                      {warn.similarityScore}% Similarity
                    </span>
                  </div>

                  <p className="text-xs text-amber-900 dark:text-amber-200 leading-relaxed font-medium">
                    {warn.details}
                  </p>

                  <div className="mt-2 text-xs space-y-1 bg-white/60 dark:bg-neutral-900/60 p-2.5 rounded-lg border border-amber-200/60 dark:border-amber-900/40">
                    <div>
                      <span className="font-semibold text-neutral-700 dark:text-neutral-300">Current Question: </span>
                      <span className="text-neutral-900 dark:text-neutral-100 italic">"{warn.questionText}"</span>
                    </div>
                    <div>
                      <span className="font-semibold text-neutral-700 dark:text-neutral-300">
                        {isHistorical ? 'Previous Archive Question: ' : 'Similar To: '}
                      </span>
                      <span className="text-neutral-700 dark:text-neutral-300 italic">"{warn.similarToText}"</span>
                    </div>
                  </div>
                </div>
              </div>

              {/* Action buttons */}
              <div className="flex flex-wrap items-center gap-1.5 shrink-0 self-end sm:self-start">
                <Button
                  variant="subtle"
                  size="sm"
                  onClick={() => onKeepBoth(warn.questionIndex)}
                  leftIcon={<Check className="w-3.5 h-3.5 text-emerald-600" />}
                >
                  {isHistorical ? 'Keep' : 'Keep Both'}
                </Button>

                <Button
                  variant="subtle"
                  size="sm"
                  onClick={() => onEdit(warn.questionIndex)}
                  leftIcon={<Edit2 className="w-3.5 h-3.5" />}
                >
                  Edit
                </Button>

                <Button
                  variant="subtle"
                  size="sm"
                  onClick={() => onRegenerate(warn.questionIndex)}
                  leftIcon={<RefreshCw className="w-3.5 h-3.5 text-indigo-600" />}
                >
                  Regenerate
                </Button>

                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => onDelete(warn.questionIndex)}
                  className="text-red-600 hover:text-red-700 hover:bg-red-100/50 dark:hover:bg-red-950/40"
                  leftIcon={<Trash2 className="w-3.5 h-3.5" />}
                >
                  {isHistorical ? 'Remove' : 'Delete'}
                </Button>
              </div>
            </div>
          </div>
        );
      })}
    </div>
  );
};
