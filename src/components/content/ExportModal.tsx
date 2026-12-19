import React, { useState } from 'react';
import { Modal } from '../ui/Modal';
import { Button } from '../ui/Button';
import { exportService } from '../../services/exportService';
import { useToast } from '../../context/ToastContext';
import { useNotifications } from '../../context/NotificationContext';
import { ExportFormat, GeneratedContent } from '../../types/content';
import { FileJson, FileSpreadsheet, FileText, Download, Check } from 'lucide-react';

interface ExportModalProps {
  isOpen: boolean;
  onClose: () => void;
  content: GeneratedContent | GeneratedContent[] | null;
}

export const ExportModal: React.FC<ExportModalProps> = ({
  isOpen,
  onClose,
  content,
}) => {
  const { success } = useToast();
  const { addNotification } = useNotifications();
  const [format, setFormat] = useState<ExportFormat>('text');
  const [isExporting, setIsExporting] = useState(false);

  if (!content) return null;

  const isBulk = Array.isArray(content);
  const itemCount = isBulk ? content.length : 1;
  const singleItem = !isBulk ? content : content[0];

  const exportOptions = [
    {
      id: 'text' as ExportFormat,
      label: 'Formatted Text (.txt)',
      icon: FileText,
      description:
        'Standard formatted academic syllabus and question sheets ready for direct copying or printing.',
      recommended: true,
    },
    {
      id: 'csv' as ExportFormat,
      label: 'Tabular Spreadsheet (.csv)',
      icon: FileSpreadsheet,
      description:
        'Structured spreadsheet rows containing questions, options A-D, answers, rubrics, and taxonomy tags for LMS import.',
      recommended: false,
    },
    {
      id: 'json' as ExportFormat,
      label: 'Structured Data (.json)',
      icon: FileJson,
      description:
        'Full JSON object payload with generation configs and question metadata for technical archival or API backup.',
      recommended: false,
    },
  ];

  const handleExport = () => {
    setIsExporting(true);
    try {
      if (format === 'json') {
        exportService.exportContentAsJSON(content);
      } else if (format === 'csv') {
        exportService.exportContentAsCSV(content);
      } else {
        exportService.exportContentAsText(content);
      }

      success(
        `Successfully exported ${itemCount} ${itemCount === 1 ? 'item' : 'items'} as ${format.toUpperCase()}.`,
        'Content Exported'
      );

      addNotification(
        'Content Exported',
        `Exported ${isBulk ? `${itemCount} content items` : singleItem.title} as ${format.toUpperCase()}.`,
        'info',
        isBulk ? '/content' : `/content/${singleItem.id}`
      );

      onClose();
    } finally {
      setIsExporting(false);
    }
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={isBulk ? `Export ${itemCount} Selected Content Items` : `Export "${singleItem.title}"`}
      description="Choose an export format to download this academic material to your device."
    >
      <div className="space-y-4">
        {/* Format Selector Cards */}
        <div className="space-y-2.5">
          {exportOptions.map(opt => {
            const Icon = opt.icon;
            const isSelected = format === opt.id;

            return (
              <div
                key={opt.id}
                onClick={() => setFormat(opt.id)}
                className={`
                  p-3.5 rounded-xl border-2 cursor-pointer transition-all flex items-start gap-3.5
                  ${
                    isSelected
                      ? 'border-indigo-600 bg-indigo-50/60 dark:bg-indigo-950/40'
                      : 'border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-900 hover:border-neutral-300 dark:hover:border-neutral-700'
                  }
                `}
              >
                <div
                  className={`p-2 rounded-lg shrink-0 ${
                    isSelected
                      ? 'bg-indigo-600 text-white'
                      : 'bg-neutral-100 dark:bg-neutral-800 text-neutral-600 dark:text-neutral-300'
                  }`}
                >
                  <Icon className="w-5 h-5" />
                </div>

                <div className="space-y-0.5 min-w-0 flex-1">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-neutral-900 dark:text-neutral-100 flex items-center gap-2">
                      {opt.label}
                      {opt.recommended && (
                        <span className="text-[10px] font-semibold text-emerald-600 dark:text-emerald-400 bg-emerald-50 dark:bg-emerald-950/60 px-2 py-0.5 rounded-full border border-emerald-200 dark:border-emerald-800">
                          Recommended
                        </span>
                      )}
                    </span>
                    {isSelected && (
                      <span className="w-4 h-4 rounded-full bg-indigo-600 text-white flex items-center justify-center text-[10px] shrink-0">
                        <Check className="w-2.5 h-2.5" />
                      </span>
                    )}
                  </div>
                  <p className="text-[11px] text-neutral-500 dark:text-neutral-400 leading-relaxed">
                    {opt.description}
                  </p>
                </div>
              </div>
            );
          })}
        </div>

        {/* Modal Footer */}
        <div className="flex items-center justify-end gap-2.5 pt-3 border-t border-neutral-100 dark:border-neutral-800">
          <Button variant="outline" size="sm" onClick={onClose}>
            Cancel
          </Button>
          <Button
            variant="primary"
            size="sm"
            onClick={handleExport}
            isLoading={isExporting}
            leftIcon={<Download className="w-3.5 h-3.5" />}
          >
            Export & Download
          </Button>
        </div>
      </div>
    </Modal>
  );
};
