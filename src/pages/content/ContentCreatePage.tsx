import React, { useState, useEffect, useMemo } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { useCourses } from '../../context/CourseContext';
import { Card, CardHeader } from '../../components/ui/Card';
import { Button } from '../../components/ui/Button';
import { Select } from '../../components/ui/Select';
import { Input } from '../../components/ui/Input';
import {
  ContentType,
  DifficultyLevel,
  BloomTaxonomyLevel,
  QuestionStyle,
  AcademicLanguage,
} from '../../types/content';
import {
  Sparkles,
  HelpCircle,
  FileCheck2,
  Users2,
  BookMarked,
  ArrowRight,
  ArrowLeft,
  BookOpen,
  Layers,
  ListTree,
  Target,
  Globe,
  Sliders,
  Check,
} from 'lucide-react';

export const ContentCreatePage: React.FC = () => {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const { courses, activeCourses } = useCourses();

  // Preselected Course query
  const queryCourseId = searchParams.get('courseId');
  const queryType = searchParams.get('type') as ContentType | null;

  // Step 1: Academic Context
  const [selectedCourseId, setSelectedCourseId] = useState<string>(
    queryCourseId || (courses.length > 0 ? courses[0].id : '')
  );
  const [selectedUnitId, setSelectedUnitId] = useState<string>('');
  const [selectedTopicId, setSelectedTopicId] = useState<string>('');
  const [selectedOutcomeIds, setSelectedOutcomeIds] = useState<string[]>([]);
  const [difficulty, setDifficulty] = useState<DifficultyLevel>('medium');
  const [bloomLevel, setBloomLevel] = useState<BloomTaxonomyLevel>('Understand');
  const [style, setStyle] = useState<QuestionStyle>('Conceptual');
  const [language, setLanguage] = useState<AcademicLanguage>('English');
  const [instructions, setInstructions] = useState('');

  // Step 2: Content Type Selection
  const [selectedContentType, setSelectedContentType] = useState<ContentType>(
    queryType || 'mcq'
  );

  // Active Wizard Step: 1 | 2
  const [step, setStep] = useState<1 | 2>(1);

  // Active course object
  const currentCourse = useMemo(() => {
    return courses.find(c => c.id === selectedCourseId);
  }, [courses, selectedCourseId]);

  // Update units when course changes
  useEffect(() => {
    if (currentCourse?.units && currentCourse.units.length > 0) {
      setSelectedUnitId(currentCourse.units[0].id);
    } else {
      setSelectedUnitId('');
    }
  }, [currentCourse]);

  // Active unit object
  const currentUnit = useMemo(() => {
    return currentCourse?.units.find(u => u.id === selectedUnitId);
  }, [currentCourse, selectedUnitId]);

  // Update topics when unit changes
  useEffect(() => {
    if (currentUnit?.topics && currentUnit.topics.length > 0) {
      setSelectedTopicId(currentUnit.topics[0].id);
    } else {
      setSelectedTopicId('');
    }
  }, [currentUnit]);

  const currentTopic = useMemo(() => {
    return currentUnit?.topics.find(t => t.id === selectedTopicId);
  }, [currentUnit, selectedTopicId]);

  // Toggle outcome selection
  const handleToggleOutcome = (outcomeId: string) => {
    setSelectedOutcomeIds(prev =>
      prev.includes(outcomeId) ? prev.filter(id => id !== outcomeId) : [...prev, outcomeId]
    );
  };

  const handleContinueToStep2 = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedCourseId) return;
    setStep(2);
  };

  const handleLaunchGeneration = () => {
    // Save academic context to session so target workflow page can auto-hydrate
    const contextData = {
      courseId: currentCourse?.id,
      courseCode: currentCourse?.courseCode,
      courseTitle: currentCourse?.title,
      unitId: currentUnit?.id,
      unitTitle: currentUnit ? `Unit ${currentUnit.unitNumber}: ${currentUnit.title}` : undefined,
      topicId: currentTopic?.id,
      topicTitle: currentTopic?.title,
      outcomeIds: selectedOutcomeIds,
      difficulty,
      bloomLevel,
      style,
      language,
      additionalInstructions: instructions,
    };

    try {
      sessionStorage.setItem('edugen_academic_context', JSON.stringify(contextData));
    } catch {
      // fallback
    }

    const routeMap: Record<ContentType, string> = {
      mcq: '/content/create/mcq',
      assessment: '/content/create/assessment',
      activity: '/content/create/activity',
      'learning-material': '/content/create/material',
    };

    navigate(`${routeMap[selectedContentType]}?courseId=${selectedCourseId}`);
  };

  return (
    <div className="max-w-4xl mx-auto space-y-8 animate-in fade-in duration-150">
      {/* Breadcrumb / Top Bar */}
      <div className="flex items-center justify-between">
        <button
          type="button"
          onClick={() => (step === 2 ? setStep(1) : navigate('/content'))}
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-neutral-500 hover:text-neutral-900 dark:hover:text-neutral-100 transition-colors"
        >
          <ArrowLeft className="w-4 h-4" />
          {step === 2 ? 'Back to Academic Context' : 'Back to Content Workspace'}
        </button>

        <div className="flex items-center gap-2 text-xs font-mono text-neutral-400">
          <span className={`px-2 py-0.5 rounded-full ${step === 1 ? 'bg-indigo-600 text-white font-bold' : 'bg-neutral-100 dark:bg-neutral-800'}`}>
            Step 1: Academic Context
          </span>
          <span>→</span>
          <span className={`px-2 py-0.5 rounded-full ${step === 2 ? 'bg-indigo-600 text-white font-bold' : 'bg-neutral-100 dark:bg-neutral-800'}`}>
            Step 2: Content Type
          </span>
        </div>
      </div>

      {/* Main Form Step 1: Academic Context */}
      {step === 1 && (
        <form onSubmit={handleContinueToStep2} className="space-y-6">
          <Card padding="lg" className="space-y-6">
            <CardHeader
              title="Step 1: Define Academic Context & Pedagogical Parameters"
              description="Select the curriculum course, module unit, topic, cognitive Bloom's level, and question style for content generation."
            />

            {/* Course, Unit, Topic Hierarchy */}
            <div className="space-y-4 pt-2 border-t border-neutral-100 dark:border-neutral-800">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                {/* Course Dropdown */}
                <Select
                  label="Target Course *"
                  value={selectedCourseId}
                  onChange={e => setSelectedCourseId(e.target.value)}
                  options={courses.map(c => ({
                    value: c.id,
                    label: `${c.courseCode}: ${c.title}`,
                  }))}
                  required
                />

                {/* Unit Dropdown */}
                <Select
                  label="Curriculum Unit *"
                  value={selectedUnitId}
                  onChange={e => setSelectedUnitId(e.target.value)}
                  options={
                    currentCourse?.units && currentCourse.units.length > 0
                      ? currentCourse.units.map(u => ({
                          value: u.id,
                          label: `Unit ${u.unitNumber}: ${u.title}`,
                        }))
                      : [{ value: '', label: 'No units defined for this course' }]
                  }
                  disabled={!currentCourse?.units?.length}
                  required
                />

                {/* Topic Dropdown */}
                <Select
                  label="Specific Topic *"
                  value={selectedTopicId}
                  onChange={e => setSelectedTopicId(e.target.value)}
                  options={
                    currentUnit?.topics && currentUnit.topics.length > 0
                      ? currentUnit.topics.map(t => ({
                          value: t.id,
                          label: t.title,
                        }))
                      : [{ value: '', label: 'General Unit Scope' }]
                  }
                  disabled={!currentUnit?.topics?.length}
                />
              </div>

              {/* Course Outcomes Mapping (Optional Multi-Select) */}
              {currentCourse?.courseOutcomes && currentCourse.courseOutcomes.length > 0 && (
                <div>
                  <label className="block text-xs font-semibold text-neutral-700 dark:text-neutral-300 mb-2">
                    Mapped Course Outcomes (CO) - Optional
                  </label>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    {currentCourse.courseOutcomes.map(co => {
                      const isSelected = selectedOutcomeIds.includes(co.id);
                      return (
                        <div
                          key={co.id}
                          onClick={() => handleToggleOutcome(co.id)}
                          className={`
                            cursor-pointer p-2.5 rounded-lg border text-xs transition-colors flex items-start gap-2.5
                            ${
                              isSelected
                                ? 'bg-indigo-50/80 dark:bg-indigo-950/40 border-indigo-300 dark:border-indigo-800 text-indigo-950 dark:text-indigo-200'
                                : 'bg-neutral-50/50 dark:bg-neutral-800/40 border-neutral-200 dark:border-neutral-700 text-neutral-700 dark:text-neutral-300 hover:bg-neutral-100 dark:hover:bg-neutral-800'
                            }
                          `}
                        >
                          <div className={`w-4 h-4 rounded mt-0.5 shrink-0 flex items-center justify-center border ${isSelected ? 'bg-indigo-600 border-indigo-600 text-white' : 'border-neutral-400 bg-white dark:bg-neutral-900'}`}>
                            {isSelected && <Check className="w-3 h-3" />}
                          </div>
                          <div className="min-w-0">
                            <span className="font-bold text-neutral-900 dark:text-neutral-100">{co.code}: </span>
                            <span className="truncate">{co.description}</span>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>

            {/* Pedagogical Parameters Grid */}
            <div className="pt-4 border-t border-neutral-100 dark:border-neutral-800 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              <Select
                label="Difficulty Level *"
                value={difficulty}
                onChange={e => setDifficulty(e.target.value as DifficultyLevel)}
                options={[
                  { value: 'easy', label: 'Easy (Foundational)' },
                  { value: 'medium', label: 'Medium (Standard)' },
                  { value: 'hard', label: 'Hard (Rigorous)' },
                  { value: 'mixed', label: 'Mixed Distribution' },
                ]}
              />

              <Select
                label="Bloom’s Taxonomy Level *"
                value={bloomLevel}
                onChange={e => setBloomLevel(e.target.value as BloomTaxonomyLevel)}
                options={[
                  { value: 'Remember', label: 'L1: Remember' },
                  { value: 'Understand', label: 'L2: Understand' },
                  { value: 'Apply', label: 'L3: Apply' },
                  { value: 'Analyze', label: 'L4: Analyze' },
                  { value: 'Evaluate', label: 'L5: Evaluate' },
                  { value: 'Create', label: 'L6: Create' },
                ]}
              />

              <Select
                label="Question / Learning Style *"
                value={style}
                onChange={e => setStyle(e.target.value as QuestionStyle)}
                options={[
                  { value: 'Recall', label: 'Recall' },
                  { value: 'Conceptual', label: 'Conceptual' },
                  { value: 'Application', label: 'Application' },
                  { value: 'Problem Solving', label: 'Problem Solving' },
                  { value: 'Analytical', label: 'Analytical' },
                  { value: 'Case Based', label: 'Case Based' },
                  { value: 'Scenario Based', label: 'Scenario Based' },
                ]}
              />

              <Select
                label="Academic Language *"
                value={language}
                onChange={e => setLanguage(e.target.value as AcademicLanguage)}
                options={[
                  { value: 'English', label: 'English' },
                  { value: 'Tamil', label: 'Tamil' },
                ]}
              />
            </div>

            {/* Additional Instructions */}
            <div className="pt-2">
              <label className="block text-xs font-semibold text-neutral-700 dark:text-neutral-300 mb-1.5">
                Additional Instructions or Specific Prompts (Optional)
              </label>
              <textarea
                rows={3}
                value={instructions}
                onChange={e => setInstructions(e.target.value)}
                placeholder="e.g. Emphasize multi-valued dependencies in Normalization; formulate scenario with banking transaction ledger..."
                className="w-full text-xs px-3.5 py-2.5 rounded-lg border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-900 text-neutral-900 dark:text-neutral-100 focus:outline-none focus:ring-2 focus:ring-indigo-500 placeholder-neutral-400"
              />
            </div>

            <div className="flex items-center justify-end gap-3 pt-4 border-t border-neutral-100 dark:border-neutral-800">
              <Button variant="outline" size="sm" onClick={() => navigate('/content')}>
                Cancel
              </Button>
              <Button type="submit" variant="primary" size="md" rightIcon={<ArrowRight className="w-4 h-4" />}>
                Proceed to Content Type
              </Button>
            </div>
          </Card>
        </form>
      )}

      {/* Main Form Step 2: Content Type Selection */}
      {step === 2 && (
        <div className="space-y-6">
          <Card padding="lg" className="space-y-6">
            <CardHeader
              title="Step 2: Select Content Type"
              description={`Configure and generate content for ${currentCourse?.courseCode || 'Selected Course'} · ${currentUnit?.title || 'Course Module'}.`}
            />

            {/* Context Summary Bar */}
            <div className="p-3.5 rounded-xl bg-neutral-50 dark:bg-neutral-800/60 border border-neutral-200 dark:border-neutral-700 text-xs flex flex-wrap items-center gap-3">
              <span className="font-semibold text-neutral-900 dark:text-neutral-100">
                Course: {currentCourse?.courseCode} ({currentCourse?.title})
              </span>
              <span className="text-neutral-300 dark:text-neutral-600">·</span>
              <span className="text-neutral-600 dark:text-neutral-400">
                Unit: {currentUnit?.title || 'All'}
              </span>
              <span className="text-neutral-300 dark:text-neutral-600">·</span>
              <span className="text-neutral-600 dark:text-neutral-400">
                Bloom Level: {bloomLevel}
              </span>
              <span className="text-neutral-300 dark:text-neutral-600">·</span>
              <span className="text-neutral-600 dark:text-neutral-400">
                Difficulty: {difficulty}
              </span>
            </div>

            {/* Four Clickable Cards */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {[
                {
                  id: 'mcq' as ContentType,
                  title: 'MCQ (Multiple Choice Questions)',
                  desc: 'Generate single or multiple correct choice questions with options, distractors, Bloom distribution, and full explanations.',
                  icon: HelpCircle,
                  color: 'indigo',
                },
                {
                  id: 'assessment' as ContentType,
                  title: 'Comprehensive Assessment',
                  desc: 'Create structured test papers combining MCQs, short answers, problem solving, and case studies with mark allocation.',
                  icon: FileCheck2,
                  color: 'emerald',
                },
                {
                  id: 'activity' as ContentType,
                  title: 'Active Classroom Activity',
                  desc: 'Design collaborative exercises, think-pair-share tasks, lab investigations, or debates with faculty and student instructions.',
                  icon: Users2,
                  color: 'amber',
                },
                {
                  id: 'learning-material' as ContentType,
                  title: 'Structured Learning Material',
                  desc: 'Synthesize lecture notes, revision summaries, topic tutorials, worked examples, and review questions.',
                  icon: BookMarked,
                  color: 'purple',
                },
              ].map(card => {
                const Icon = card.icon;
                const isSelected = selectedContentType === card.id;

                return (
                  <div
                    key={card.id}
                    onClick={() => setSelectedContentType(card.id)}
                    className={`
                      cursor-pointer rounded-2xl p-5 border-2 transition-all flex items-start gap-4
                      ${
                        isSelected
                          ? 'border-indigo-600 bg-indigo-50/60 dark:bg-indigo-950/40 shadow-sm'
                          : 'border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-900 hover:border-neutral-300 dark:hover:border-neutral-700'
                      }
                    `}
                  >
                    <div
                      className={`
                        w-11 h-11 rounded-xl flex items-center justify-center shrink-0 mt-0.5
                        ${
                          isSelected
                            ? 'bg-indigo-600 text-white'
                            : 'bg-neutral-100 dark:bg-neutral-800 text-neutral-600 dark:text-neutral-300'
                        }
                      `}
                    >
                      <Icon className="w-5 h-5" />
                    </div>

                    <div className="space-y-1 min-w-0">
                      <div className="flex items-center justify-between">
                        <h4 className="text-sm font-bold text-neutral-900 dark:text-neutral-100">
                          {card.title}
                        </h4>
                        {isSelected && (
                          <span className="w-5 h-5 rounded-full bg-indigo-600 text-white flex items-center justify-center text-xs">
                            ✓
                          </span>
                        )}
                      </div>
                      <p className="text-xs text-neutral-500 dark:text-neutral-400 leading-relaxed">
                        {card.desc}
                      </p>
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Buttons */}
            <div className="flex items-center justify-between pt-4 border-t border-neutral-100 dark:border-neutral-800">
              <Button variant="outline" size="sm" onClick={() => setStep(1)} leftIcon={<ArrowLeft className="w-4 h-4" />}>
                Back to Context
              </Button>

              <Button
                variant="primary"
                size="md"
                onClick={handleLaunchGeneration}
                rightIcon={<ArrowRight className="w-4 h-4" />}
              >
                Continue to Configuration & Generation
              </Button>
            </div>
          </Card>
        </div>
      )}
    </div>
  );
};
