import React, { useRef, useState } from 'react';
import { FileText, UploadCloud, X, CheckCircle2, AlertCircle, FileCheck } from 'lucide-react';

export interface AttachedPdfSource {
  name: string;
  size: string;
  extractedSummary?: string;
  dataUrl?: string;
}

interface PdfSourceInputProps {
  label: string;
  textValue: string;
  onTextChange: (value: string) => void;
  pdfFile: AttachedPdfSource | null;
  onPdfChange: (file: AttachedPdfSource | null) => void;
  placeholder?: string;
  rows?: number;
  helperText?: string;
  error?: string;
  required?: boolean; // If required, either text OR pdf satisfies validation
  className?: string;
}

export const PdfSourceInput: React.FC<PdfSourceInputProps> = ({
  label,
  textValue,
  onTextChange,
  pdfFile,
  onPdfChange,
  placeholder = 'Enter reference syllabus, academic notes, or topics here...',
  rows = 3,
  helperText,
  error,
  required = false,
  className = '',
}) => {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [readError, setReadError] = useState<string | null>(null);

  const formatFileSize = (bytes: number): string => {
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
    return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  };

  const processFile = (file: File) => {
    setReadError(null);
    if (!file.name.toLowerCase().endsWith('.pdf') && file.type !== 'application/pdf') {
      setReadError('Only PDF files (.pdf) are accepted as academic source documents.');
      return;
    }

    if (file.size > 20 * 1024 * 1024) {
      setReadError('PDF file size exceeds 20MB limit.');
      return;
    }

    const reader = new FileReader();
    reader.onload = e => {
      const result = e.target?.result as string;
      onPdfChange({
        name: file.name,
        size: formatFileSize(file.size),
        extractedSummary: `Attached academic reference: ${file.name} (${formatFileSize(file.size)})`,
        dataUrl: result,
      });
    };
    reader.onerror = () => {
      setReadError('Failed to read the PDF file. Please try again.');
    };
    reader.readAsDataURL(file);
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      processFile(file);
    }
    // reset input so same file can be re-selected if removed
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(true);
  };

  const handleDragLeave = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(false);
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(false);
    const file = e.dataTransfer.files?.[0];
    if (file) {
      processFile(file);
    }
  };

  const handleRemove = (e: React.MouseEvent) => {
    e.stopPropagation();
    onPdfChange(null);
    setReadError(null);
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const hasValue = Boolean(textValue.trim() || pdfFile);
  const showError = error || (required && !hasValue ? 'Please provide source text or attach a PDF.' : null);

  return (
    <div className={`space-y-2 ${className}`}>
      {/* Label & Requirement indicator */}
      <div className="flex items-center justify-between">
        <label className="block text-xs font-semibold text-neutral-700 dark:text-neutral-300">
          {label} {required && <span className="text-red-500">*</span>}
        </label>
        <span className="text-[11px] font-mono text-neutral-400 dark:text-neutral-500">
          Text OR PDF accepted
        </span>
      </div>

      {/* Main Textarea */}
      <textarea
        rows={rows}
        value={textValue}
        onChange={e => onTextChange(e.target.value)}
        placeholder={placeholder}
        className={`w-full text-xs px-3.5 py-2.5 rounded-lg border transition-colors ${
          showError
            ? 'border-red-400 dark:border-red-600 focus:ring-red-400'
            : 'border-neutral-300 dark:border-neutral-700 focus:border-indigo-500'
        } bg-white dark:bg-neutral-900 text-neutral-900 dark:text-neutral-100 placeholder:text-neutral-400 focus:outline-none focus:ring-2 focus:ring-indigo-500/20`}
      />

      {/* Hidden File Input */}
      <input
        ref={fileInputRef}
        type="file"
        accept="application/pdf,.pdf"
        onChange={handleFileChange}
        className="hidden"
      />

      {/* PDF Attachment Area */}
      {!pdfFile ? (
        <div
          onDragOver={handleDragOver}
          onDragLeave={handleDragLeave}
          onDrop={handleDrop}
          onClick={() => fileInputRef.current?.click()}
          className={`
            border-2 border-dashed rounded-lg p-3 transition-colors cursor-pointer flex items-center justify-between gap-3 text-xs
            ${
              isDragging
                ? 'border-indigo-500 bg-indigo-50/50 dark:bg-indigo-950/30'
                : 'border-neutral-200 dark:border-neutral-800 hover:border-neutral-300 dark:hover:border-neutral-700 bg-neutral-50/50 dark:bg-neutral-900/40'
            }
          `}
        >
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="p-1.5 rounded-md bg-indigo-50 dark:bg-indigo-950 text-indigo-600 dark:text-indigo-400 shrink-0">
              <UploadCloud className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <span className="font-semibold text-neutral-700 dark:text-neutral-300 block truncate">
                Attach Optional Source PDF
              </span>
              <span className="text-[11px] text-neutral-400 dark:text-neutral-500 block truncate">
                Click or drag & drop syllabus, curriculum notes, or textbook extracts (up to 20MB)
              </span>
            </div>
          </div>

          <button
            type="button"
            className="px-2.5 py-1 rounded text-[11px] font-semibold bg-white dark:bg-neutral-800 border border-neutral-200 dark:border-neutral-700 text-neutral-700 dark:text-neutral-300 shadow-sm shrink-0"
          >
            Browse PDF
          </button>
        </div>
      ) : (
        <div className="flex items-center justify-between p-2.5 rounded-lg border border-indigo-200 dark:border-indigo-900/60 bg-indigo-50/40 dark:bg-indigo-950/20 text-xs">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="p-1.5 rounded-md bg-red-100 dark:bg-red-950/60 text-red-600 dark:text-red-400 shrink-0 font-bold text-[10px]">
              PDF
            </div>
            <div className="min-w-0">
              <span className="font-semibold text-neutral-900 dark:text-neutral-100 block truncate">
                {pdfFile.name}
              </span>
              <span className="text-[11px] text-neutral-500 dark:text-neutral-400 flex items-center gap-1.5">
                <span>{pdfFile.size}</span>
                <span>·</span>
                <span className="text-emerald-600 dark:text-emerald-400 font-medium inline-flex items-center gap-0.5">
                  <CheckCircle2 className="w-3 h-3" /> Attached Source
                </span>
              </span>
            </div>
          </div>

          <div className="flex items-center gap-1 shrink-0">
            <button
              type="button"
              onClick={handleRemove}
              className="p-1.5 rounded-md text-neutral-400 hover:text-red-600 dark:hover:text-red-400 transition-colors"
              title="Remove PDF"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}

      {/* Error / Validation Message */}
      {(readError || error) && (
        <div className="flex items-center gap-1.5 text-xs text-red-600 dark:text-red-400">
          <AlertCircle className="w-3.5 h-3.5 shrink-0" />
          <span>{readError || error}</span>
        </div>
      )}

      {/* Helper text */}
      {helperText && !readError && !error && (
        <p className="text-[11px] text-neutral-500 dark:text-neutral-400">{helperText}</p>
      )}
    </div>
  );
};
