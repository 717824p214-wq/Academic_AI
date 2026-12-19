import React, { useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { useCourses } from '../../context/CourseContext';
import { useContent } from '../../context/ContentContext';
import { useToast } from '../../context/ToastContext';
import {
  GenerationConfig,
  LearningMaterialItem,
  LearningMaterialType,
  MaterialSection,
} from '../../types/content';
import { contentGenerationService } from '../../services/contentGenerationService';
import { Card, CardHeader } from '../../components/ui/Card';
import { Button } from '../../components/ui/Button';
import { Input } from '../../components/ui/Input';
import { Select } from '../../components/ui/Select';
import { Modal } from '../../components/ui/Modal';
import { GenerationLoadingModal } from '../../components/content/GenerationLoadingModal';
import { PdfSourceInput, AttachedPdfSource } from '../../components/ui/PdfSourceInput';
import {
  BookMarked,
  Sparkles,
  ArrowLeft,
  Edit2,
  RefreshCw,
  Copy,
  Trash2,
  Save,
  CheckCircle2,
  BookOpen,
  Check,
  FileText,
  Layers,
} from 'lucide-react';

const AVAILABLE_SECTIONS = [
  'Introduction',
  'Learning Objectives',
  'Key Concepts',
  'Detailed Explanation',
  'Examples',
  'Applications',
  'Common Mistakes',
  'Summary',
  'Review Questions',
];

export const LearningMaterialGenerationPage: React.FC = () => {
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
      difficulty: 'hard',
      bloomLevel: 'Analyze',
      style: 'Conceptual',
      language: 'English',
    };
  });

  const [stage, setStage] = useState<'config' | 'generating' | 'review'>('config');

  // Configuration Fields (Section 17)
  const [title, setTitle] = useState(
    `Comprehensive Academic Notes: Foundations of ${academicContext.topicTitle || academicContext.unitTitle || 'Curriculum Topics'}`
  );
  const [materialType, setMaterialType] = useState<LearningMaterialType>('Lecture Notes');
  const [depth, setDepth] = useState<'Foundational' | 'Standard Academic' | 'Advanced / Rigorous'>(
    'Standard Academic'
  );
  const [targetLevel, setTargetLevel] = useState<
    'Undergraduate (Year 1-2)' | 'Undergraduate (Year 3-4)' | 'Postgraduate' | 'Honors'
  >('Undergraduate (Year 3-4)');
  const [teachingStyle, setTeachingStyle] = useState<
    'Interactive & Socratic' | 'Concise Bulleted' | 'Deep Exposition' | 'Example-Driven'
  >('Deep Exposition');
  const [selectedSections, setSelectedSections] = useState<string[]>([
    'Introduction',
    'Learning Objectives',
    'Key Concepts',
    'Detailed Explanation',
    'Examples',
    'Common Mistakes',
    'Summary',
    'Review Questions',
  ]);
  const [additionalInstructions, setAdditionalInstructions] = useState('');
  const [sourcePdf, setSourcePdf] = useState<AttachedPdfSource | null>(null);

  // Generated Material
  const [material, setMaterial] = useState<LearningMaterialItem | null>(null);

  // Edit Section Modal
  const [editingSection, setEditingSection] = useState<{
    index: number;
    data: MaterialSection;
  } | null>(null);

  const handleToggleSection = (sec: string) => {
    setSelectedSections(prev =>
      prev.includes(sec)
        ? prev.length > 1
          ? prev.filter(s => s !== sec)
          : prev
        : [...prev, sec]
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
        unitTitle: academicContext.unitTitle,
        topicTitle: academicContext.topicTitle,
        difficulty: academicContext.difficulty || 'hard',
        bloomLevel: academicContext.bloomLevel || 'Analyze',
        style: academicContext.style || 'Conceptual',
        language: academicContext.language || 'English',
        materialConfig: {
          title,
          materialType,
          depth,
          targetLevel,
          teachingStyle,
          selectedSections,
          additionalInstructions,
        },
      };

      const result = await contentGenerationService.generateLearningMaterial(config);
      setMaterial(result);
      setStage('review');
      success(`Generated ${result.sections.length} syllabus sections.`, 'Material Ready');
    } catch (err: any) {
      toastError(err.message || 'Failed to generate learning material.', 'Error');
      setStage('config');
    }
  };

  const handleDuplicate = () => {
    if (!material) return;
    setMaterial({
      ...material,
      id: `mat_${Date.now()}_copy`,
      title: `${material.title} (Revision Edition)`,
    });
    success('Material duplicated.', 'Copied');
  };

  const handleSaveDraft = async () => {
    if (!material) return;
    try {
      await createContent({
        facultyId: '',
        courseId: academicContext.courseId || '',
        courseCode: academicContext.courseCode || 'CS301',
        courseTitle: academicContext.courseTitle || 'Curriculum Course',
        unitIds: academicContext.unitId ? [academicContext.unitId] : [],
        unitTitle: academicContext.unitTitle,
        title: material.title,
        contentType: 'learning-material',
        status: 'draft',
        generationConfig: academicContext as any,
        content: {
          material,
        },
      });
      navigate('/content');
    } catch {
      // handled
    }
  };

  const handleApprove = async () => {
    if (!material) return;
    try {
      await createContent({
        facultyId: '',
        courseId: academicContext.courseId || '',
        courseCode: academicContext.courseCode || 'CS301',
        courseTitle: academicContext.courseTitle || 'Curriculum Course',
        unitIds: academicContext.unitId ? [academicContext.unitId] : [],
        unitTitle: academicContext.unitTitle,
        title: material.title,
        contentType: 'learning-material',
        status: 'approved',
        generationConfig: academicContext as any,
        content: {
          material,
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
          {stage === 'review' ? 'Reconfigure Material' : 'Back to Content Wizard'}
        </button>

        <span className="text-xs px-2.5 py-0.5 rounded-full bg-purple-50 dark:bg-purple-950 text-purple-700 dark:text-purple-300 font-semibold border border-purple-200 dark:border-purple-800">
          Learning Material Workflow
        </span>
      </div>

      {/* ================= CONFIGURATION STAGE (Section 17) ================= */}
      {stage === 'config' && (
        <Card padding="lg" className="space-y-6">
          <CardHeader
            title="Configure Academic Learning & Teaching Material"
            description={`Generate structured lecture notes, topic explanations, tutorials, and summaries for ${academicContext.courseCode}.`}
          />

          <div className="space-y-4">
            <Input
              label="Material Document Title *"
              value={title}
              onChange={e => setTitle(e.target.value)}
              placeholder="e.g. Comprehensive Lecture Notes on Schema Normalization"
              required
            />

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              <Select
                label="Material Format *"
                value={materialType}
                onChange={e => setMaterialType(e.target.value as LearningMaterialType)}
                options={[
                  { value: 'Lecture Notes', label: 'Lecture Notes' },
                  { value: 'Study Notes', label: 'Student Study Guide' },
                  { value: 'Topic Explanation', label: 'Topic Deep Dive' },
                  { value: 'Revision Notes', label: 'Quick Revision Notes' },
                  { value: 'Concept Summary', label: 'Executive Concept Summary' },
                  { value: 'Tutorial', label: 'Hands-on Tutorial' },
                  { value: 'Practical Guide', label: 'Laboratory Practical Guide' },
                  { value: 'Case Study Material', label: 'Case Study Handout' },
                ]}
              />

              <Select
                label="Academic Rigor / Depth *"
                value={depth}
                onChange={e => setDepth(e.target.value as any)}
                options={[
                  { value: 'Foundational', label: 'Foundational' },
                  { value: 'Standard Academic', label: 'Standard Academic' },
                  { value: 'Advanced / Rigorous', label: 'Advanced / Mathematical' },
                ]}
              />

              <Select
                label="Target Learner Level *"
                value={targetLevel}
                onChange={e => setTargetLevel(e.target.value as any)}
                options={[
                  { value: 'Undergraduate (Year 1-2)', label: 'Undergraduate (Year 1-2)' },
                  { value: 'Undergraduate (Year 3-4)', label: 'Undergraduate (Year 3-4)' },
                  { value: 'Postgraduate', label: 'Postgraduate (Masters)' },
                  { value: 'Honors', label: 'Honors / Research' },
                ]}
              />

              <Select
                label="Pedagogical Exposition Style *"
                value={teachingStyle}
                onChange={e => setTeachingStyle(e.target.value as any)}
                options={[
                  { value: 'Deep Exposition', label: 'Deep Exposition' },
                  { value: 'Interactive & Socratic', label: 'Interactive & Socratic' },
                  { value: 'Concise Bulleted', label: 'Concise Bulleted' },
                  { value: 'Example-Driven', label: 'Example-Driven' },
                ]}
              />
            </div>

            {/* Sections Multi-Select (Section 17) */}
            <div className="pt-2">
              <label className="block text-xs font-semibold text-neutral-700 dark:text-neutral-300 mb-2">
                Included Module Sections (Multi-Select) *
              </label>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                {AVAILABLE_SECTIONS.map(sec => {
                  const isChecked = selectedSections.includes(sec);
                  return (
                    <button
                      key={sec}
                      type="button"
                      onClick={() => handleToggleSection(sec)}
                      className={`
                        p-2.5 rounded-lg border text-xs font-semibold text-left transition-colors flex items-center justify-between
                        ${
                          isChecked
                            ? 'bg-purple-50 dark:bg-purple-950/40 border-purple-400 dark:border-purple-800 text-purple-950 dark:text-purple-100'
                            : 'bg-neutral-50/50 dark:bg-neutral-800/40 border-neutral-200 dark:border-neutral-700 text-neutral-600 dark:text-neutral-400'
                        }
                      `}
                    >
                      <span>{sec}</span>
                      {isChecked && <span className="text-purple-600 dark:text-purple-400 font-bold">✓</span>}
                    </button>
                  );
                })}
              </div>
            </div>

            <div>
              <PdfSourceInput
                label="Curriculum Directives & Source Material"
                textValue={additionalInstructions}
                onTextChange={setAdditionalInstructions}
                pdfFile={sourcePdf}
                onPdfChange={setSourcePdf}
                rows={2}
                placeholder="e.g. Include ASCII diagrams for ANSI/SPARC 3-tier architecture, or attach lecture notes PDF..."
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
              Generate Learning Notes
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

      {/* ================= REVIEW STAGE (Section 17) ================= */}
      {stage === 'review' && material && (
        <div className="space-y-6">
          <Card padding="lg" className="space-y-6">
            {/* Header info */}
            <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4 pb-4 border-b border-neutral-100 dark:border-neutral-800">
              <div className="space-y-1">
                <div className="flex items-center gap-2">
                  <span className="text-[10px] uppercase font-bold px-2 py-0.5 rounded-full bg-purple-100 dark:bg-purple-950 text-purple-800 dark:text-purple-300">
                    {material.materialType}
                  </span>
                  <span className="text-xs text-neutral-400">·</span>
                  <span className="text-xs font-semibold text-neutral-600 dark:text-neutral-400">
                    {material.depth} · {material.teachingStyle}
                  </span>
                </div>
                <h2 className="text-lg sm:text-xl font-bold text-neutral-900 dark:text-neutral-100">
                  {material.title}
                </h2>
                <p className="text-xs text-neutral-500 dark:text-neutral-400">
                  Course: {academicContext.courseCode} ({academicContext.courseTitle})
                </p>
              </div>

              {/* Action buttons (Section 17: Edit, Regenerate, Duplicate, Delete) */}
              <div className="flex items-center gap-2 shrink-0">
                <Button
                  variant="outline"
                  size="sm"
                  onClick={handleStartGeneration}
                  leftIcon={<RefreshCw className="w-3.5 h-3.5" />}
                >
                  Regenerate
                </Button>
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={handleDuplicate}
                  title="Duplicate Material"
                >
                  <Copy className="w-3.5 h-3.5 text-neutral-500" />
                </Button>
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => {
                    setMaterial(null);
                    setStage('config');
                  }}
                  className="text-neutral-400 hover:text-red-600"
                  title="Discard Material"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </Button>
              </div>
            </div>

            {/* Rendered Sections List */}
            <div className="space-y-6">
              {material.sections.map((sec, idx) => (
                <div
                  key={sec.id || idx}
                  className="p-5 rounded-xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-900 space-y-3 shadow-xs hover:border-neutral-300 dark:hover:border-neutral-700 transition-colors"
                >
                  <div className="flex items-center justify-between pb-2 border-b border-neutral-100 dark:border-neutral-800">
                    <h3 className="text-sm font-bold text-neutral-900 dark:text-neutral-100">
                      {sec.title}
                    </h3>
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => setEditingSection({ index: idx, data: { ...sec } })}
                      leftIcon={<Edit2 className="w-3.5 h-3.5" />}
                    >
                      Edit Section
                    </Button>
                  </div>

                  <div className="text-xs text-neutral-700 dark:text-neutral-300 leading-relaxed whitespace-pre-line font-sans">
                    {sec.content}
                  </div>
                </div>
              ))}
            </div>

            {/* Bottom Actions */}
            <div className="flex items-center justify-between pt-4 border-t border-neutral-100 dark:border-neutral-800">
              <Button variant="ghost" size="sm" onClick={() => navigate('/content')}>
                Discard
              </Button>
              <div className="flex items-center gap-2">
                <Button variant="outline" size="sm" onClick={handleSaveDraft} leftIcon={<Save className="w-3.5 h-3.5" />}>
                  Save Draft
                </Button>
                <Button variant="primary" size="sm" onClick={handleApprove} leftIcon={<CheckCircle2 className="w-3.5 h-3.5" />}>
                  Approve Notes
                </Button>
              </div>
            </div>
          </Card>
        </div>
      )}

      {/* Edit Section Modal */}
      <Modal
        isOpen={Boolean(editingSection)}
        onClose={() => setEditingSection(null)}
        title={`Edit Section: ${editingSection?.data.sectionName}`}
      >
        {editingSection && (
          <div className="space-y-4">
            <Input
              label="Section Heading"
              value={editingSection.data.title}
              onChange={e =>
                setEditingSection(prev =>
                  prev ? { ...prev, data: { ...prev.data, title: e.target.value } } : null
                )
              }
            />

            <div>
              <label className="block text-xs font-semibold text-neutral-700 dark:text-neutral-300 mb-1">
                Content Text (Markdown / Bullet formatting supported)
              </label>
              <textarea
                rows={8}
                value={editingSection.data.content}
                onChange={e =>
                  setEditingSection(prev =>
                    prev ? { ...prev, data: { ...prev.data, content: e.target.value } } : null
                  )
                }
                className="w-full text-xs px-3 py-2 rounded-lg border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-900 text-neutral-900 dark:text-neutral-100 font-mono"
              />
            </div>

            <div className="flex items-center justify-end gap-2 pt-3 border-t border-neutral-100 dark:border-neutral-800">
              <Button variant="outline" size="sm" onClick={() => setEditingSection(null)}>
                Cancel
              </Button>
              <Button
                variant="primary"
                size="sm"
                onClick={() => {
                  if (material && editingSection) {
                    const copy = [...material.sections];
                    copy[editingSection.index] = editingSection.data;
                    setMaterial({ ...material, sections: copy });
                    setEditingSection(null);
                    success('Section text updated.', 'Saved');
                  }
                }}
              >
                Save Section
              </Button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
};
