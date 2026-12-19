import React from 'react';
import { useNavigate, useLocation, useSearchParams } from 'react-router-dom';
import { useCourses } from '../../context/CourseContext';
import { Card } from '../../components/ui/Card';
import { Button } from '../../components/ui/Button';
import {
  BookOpen,
  Sparkles,
  History,
  ArrowLeft,
  User,
  Layers,
  CheckCircle2,
  Construction,
  FolderOpen,
} from 'lucide-react';

interface ModuleRoadmap {
  title: string;
  badge: string;
  description: string;
  icon: React.ElementType;
  keyFeatures: string[];
}

export const ComingSoonPage: React.FC = () => {
  const navigate = useNavigate();
  const location = useLocation();
  const [searchParams] = useSearchParams();
  const { getCourseById } = useCourses();

  const courseId = searchParams.get('courseId');
  const targetCourse = courseId ? getCourseById(courseId) : undefined;

  const getModuleInfo = (): ModuleRoadmap => {
    const path = location.pathname;

    if (path.startsWith('/content')) {
      return {
        title: targetCourse
          ? `Content & Assessment Engine for ${targetCourse.courseCode}`
          : 'Academic Content & Assessment Generation',
        badge: 'Module 3 · Next Milestone',
        description: targetCourse
          ? `Module 3 will directly ingest ${targetCourse.courseCode} (${targetCourse.title}) units, topics, and course outcomes to synthesize Bloom-aligned questions, assessments, and learning summaries.`
          : 'Automated AI generation of Bloom-aligned Multiple Choice Questions (MCQs), higher-order thinking assessments, tutorial problem sets, and student reading handouts.',
        icon: Sparkles,
        keyFeatures: [
          'Bloom’s Taxonomy level selection (Remember to Create)',
          'Algorithmic MCQ bank generation with distractors and rationale',
          'Summative & formative exam paper generation',
          'Export to PDF, DOCX, and institutional LMS formats',
        ],
      };
    }

    if (path.startsWith('/history')) {
      return {
        title: 'Audit Log, Duplicate Detection & History',
        badge: 'Module 4 · Upcoming Milestone',
        description:
          'Audit trail of all generated question banks, semantic similarity duplicate detection, revision history, and compliance certification for academic audits.',
        icon: History,
        keyFeatures: [
          'Semantic vector duplicate question detection',
          'Historical versioning of exam papers and question sets',
          'Faculty accreditation audit export',
          'Cross-semester syllabus outcome drift metrics',
        ],
      };
    }

    return {
      title: 'Upcoming Academic Feature',
      badge: 'Future Module',
      description: 'This feature will be released in an upcoming milestone of the EduGen platform.',
      icon: Construction,
      keyFeatures: ['Feature architecture established', 'Domain types ready for integration'],
    };
  };

  const info = getModuleInfo();
  const Icon = info.icon;

  return (
    <div className="max-w-3xl mx-auto py-4 sm:py-8 space-y-6 animate-in fade-in duration-200">
      {targetCourse && (
        <div className="p-3.5 rounded-xl bg-indigo-50/70 dark:bg-indigo-950/40 border border-indigo-200/80 dark:border-indigo-800 flex items-center justify-between text-xs">
          <div className="flex items-center gap-2">
            <span className="font-mono font-bold text-indigo-700 dark:text-indigo-300">
              [{targetCourse.courseCode}]
            </span>
            <span className="font-semibold text-neutral-900 dark:text-neutral-100">
              {targetCourse.title}
            </span>
            <span className="text-neutral-400">
              · {targetCourse.units.length} Units · {targetCourse.courseOutcomes.length} COs
            </span>
          </div>

          <Button
            variant="outline"
            size="sm"
            onClick={() => navigate(`/courses/${targetCourse.id}`)}
            leftIcon={<FolderOpen className="w-3.5 h-3.5" />}
          >
            Course Hub
          </Button>
        </div>
      )}

      <Card padding="lg" className="text-center sm:text-left">
        <div className="flex flex-col sm:flex-row items-center sm:items-start gap-5">
          <div className="p-3.5 rounded-xl bg-indigo-50 dark:bg-indigo-950/60 text-indigo-600 dark:text-indigo-400 shrink-0">
            <Icon className="w-8 h-8" />
          </div>

          <div className="space-y-2 flex-1">
            <div className="flex flex-wrap items-center justify-center sm:justify-start gap-2">
              <span className="text-xs font-semibold px-2 py-0.5 rounded-full bg-indigo-100 text-indigo-700 dark:bg-indigo-950 dark:text-indigo-300 font-mono">
                {info.badge}
              </span>
            </div>

            <h2 className="text-xl sm:text-2xl font-bold tracking-tight text-neutral-900 dark:text-neutral-100">
              {info.title}
            </h2>

            <p className="text-xs sm:text-sm text-neutral-500 dark:text-neutral-400 leading-relaxed max-w-xl">
              {info.description}
            </p>
          </div>
        </div>

        {/* Key Features Preview List */}
        <div className="mt-8 pt-6 border-t border-neutral-100 dark:border-neutral-800">
          <h4 className="text-xs font-bold uppercase tracking-wider text-neutral-400 dark:text-neutral-500 mb-3">
            Module Architecture & Upcoming Capabilities
          </h4>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            {info.keyFeatures.map((feat, idx) => (
              <div
                key={idx}
                className="flex items-center gap-2 p-2.5 rounded-lg bg-neutral-50 dark:bg-neutral-800/40 border border-neutral-200/60 dark:border-neutral-800 text-xs text-neutral-700 dark:text-neutral-300"
              >
                <CheckCircle2 className="w-4 h-4 text-indigo-600 dark:text-indigo-400 shrink-0" />
                <span className="truncate">{feat}</span>
              </div>
            ))}
          </div>
        </div>

        {/* Working Action Buttons */}
        <div className="mt-8 pt-6 border-t border-neutral-100 dark:border-neutral-800 flex flex-wrap items-center justify-center sm:justify-start gap-3">
          <Button
            variant="primary"
            size="sm"
            onClick={() => (targetCourse ? navigate(`/courses/${targetCourse.id}`) : navigate('/courses'))}
            leftIcon={<BookOpen className="w-4 h-4" />}
          >
            {targetCourse ? `Back to ${targetCourse.courseCode}` : 'View My Courses'}
          </Button>

          <Button
            variant="outline"
            size="sm"
            onClick={() => navigate('/dashboard')}
            leftIcon={<ArrowLeft className="w-4 h-4" />}
          >
            Dashboard
          </Button>

          <Button
            variant="ghost"
            size="sm"
            onClick={() => navigate('/profile')}
            leftIcon={<User className="w-4 h-4" />}
          >
            Profile
          </Button>
        </div>
      </Card>
    </div>
  );
};
