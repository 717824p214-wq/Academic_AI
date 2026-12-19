import React, { useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { useCourses } from '../../context/CourseContext';
import { useContent } from '../../context/ContentContext';
import { Card, CardHeader } from '../../components/ui/Card';
import { Button } from '../../components/ui/Button';
import { activityService } from '../../services/activityService';
import { formatTimeAgo } from '../../utils/formatters';
import {
  BookOpen,
  Sparkles,
  FileText,
  Clock,
  Plus,
  ArrowRight,
  ShieldCheck,
  FolderKanban,
  CheckCircle2,
  TrendingUp,
  Activity,
  Layers,
  History,
  GraduationCap,
  HelpCircle,
  FileCheck2,
  Users2,
  BookMarked,
  FileCheck,
} from 'lucide-react';

export const DashboardPage: React.FC = () => {
  const { user } = useAuth();
  const { courses, totalCoursesCount, totalUnitsCount } = useCourses();
  const { contents, stats } = useContent();
  const navigate = useNavigate();

  const facultyDisplayName = user?.fullName || 'Dr. Ananya Sharma';

  // Live activities from activity service
  const recentActivities = useMemo(() => {
    return activityService.getActivities().slice(0, 4);
  }, [courses, contents]);

  // Real recent courses (latest 3 active)
  const recentCourses = useMemo(() => {
    return [...courses]
      .sort((a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime())
      .slice(0, 3);
  }, [courses]);

  // Real recent generated content (latest 4 items) (Section 31)
  const recentContents = useMemo(() => {
    return [...contents]
      .sort((a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime())
      .slice(0, 4);
  }, [contents]);

  // Dynamic Statistics (Sections 3 & 31: Generated Content, Assessments, Drafts)
  const dashboardStats = [
    {
      title: 'My Courses',
      value: totalCoursesCount,
      label: 'Active curriculum courses',
      change: `${courses.length} total registered`,
      trend: 'up' as const,
      actionLabel: 'Manage Courses',
      actionHref: '/courses',
    },
    {
      title: 'Generated Content',
      value: stats.total,
      label: 'Questions, notes & activities',
      change: `${stats.approved} approved`,
      trend: 'up' as const,
      actionLabel: 'Open Content Library',
      actionHref: '/content',
    },
    {
      title: 'Assessments',
      value: stats.assessments,
      label: 'Structured exam papers & quizzes',
      change: 'Outcome mapped',
      trend: 'up' as const,
      actionLabel: 'Create Assessment',
      actionHref: '/content/create/assessment',
    },
    {
      title: 'Drafts in Progress',
      value: stats.drafts,
      label: 'Pending review & final approval',
      change: `${stats.drafts} in workspace`,
      trend: 'neutral' as const,
      actionLabel: 'Resume Drafts',
      actionHref: '/content',
    },
  ];

  // Working Quick Actions (Section 3 & 5)
  const quickActions = [
    {
      label: 'Add Course',
      desc: 'Define units, syllabus, and course outcomes',
      icon: Plus,
      action: () => navigate('/courses/new'),
    },
    {
      label: 'My Courses',
      desc: 'Browse and manage all registered courses',
      icon: BookOpen,
      action: () => navigate('/courses'),
    },
    {
      label: 'Create Content',
      desc: 'Generate MCQs, questions & lesson notes',
      icon: Sparkles,
      action: () => navigate('/content'),
    },
    {
      label: 'View History',
      desc: 'Inspect generation logs and duplicate checks',
      icon: History,
      action: () => navigate('/history'),
    },
  ];

  const getStatIcon = (title: string) => {
    switch (title) {
      case 'My Courses':
        return <BookOpen className="w-5 h-5 text-indigo-600 dark:text-indigo-400" />;
      case 'Generated Content':
        return <Sparkles className="w-5 h-5 text-emerald-600 dark:text-emerald-400" />;
      case 'Assessments':
        return <FileCheck2 className="w-5 h-5 text-blue-600 dark:text-blue-400" />;
      case 'Drafts in Progress':
        return <Clock className="w-5 h-5 text-amber-600 dark:text-amber-400" />;
      default:
        return <Activity className="w-5 h-5 text-neutral-600" />;
    }
  };

  const getContentTypeIcon = (type: string) => {
    switch (type) {
      case 'mcq':
        return <HelpCircle className="w-4 h-4 text-indigo-600" />;
      case 'assessment':
        return <FileCheck2 className="w-4 h-4 text-emerald-600" />;
      case 'activity':
        return <Users2 className="w-4 h-4 text-amber-600" />;
      case 'learning-material':
        return <BookMarked className="w-4 h-4 text-purple-600" />;
      default:
        return <FileText className="w-4 h-4 text-neutral-500" />;
    }
  };

  return (
    <div className="space-y-8 animate-in fade-in duration-150">
      {/* Welcome Banner */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-2 border-b border-neutral-200 dark:border-neutral-800">
        <div className="space-y-1">
          <div className="flex items-center gap-2 text-xs font-semibold text-indigo-600 dark:text-indigo-400 uppercase tracking-wider">
            <ShieldCheck className="w-4 h-4 text-emerald-500 inline" />
            <span>Institutional Workspace Verified</span>
          </div>
          <h2 className="text-xl sm:text-2xl font-bold tracking-tight text-neutral-900 dark:text-neutral-100">
            Welcome back, {facultyDisplayName}
          </h2>
          <p className="text-xs sm:text-sm text-neutral-500 dark:text-neutral-400 leading-relaxed">
            Manage your courses, academic content, assessments and teaching resources from one centralized workspace.
          </p>
        </div>

        <div className="flex items-center gap-3 shrink-0">
          <Button
            variant="outline"
            size="sm"
            onClick={() => navigate('/courses')}
            leftIcon={<BookOpen className="w-3.5 h-3.5" />}
          >
            My Courses
          </Button>
          <Button
            variant="primary"
            size="sm"
            onClick={() => navigate('/content')}
            leftIcon={<Sparkles className="w-3.5 h-3.5" />}
          >
            Create Content
          </Button>
        </div>
      </div>

      {/* Dynamic Statistics Cards Grid (Sections 3 & 31) */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 sm:gap-5">
        {dashboardStats.map(stat => (
          <div
            key={stat.title}
            onClick={() => stat.actionHref && navigate(stat.actionHref)}
            className="group cursor-pointer bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded-xl p-5 hover:border-indigo-300 dark:hover:border-indigo-800 transition-all flex flex-col justify-between"
          >
            <div>
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-neutral-500 dark:text-neutral-400">
                  {stat.title}
                </span>
                <div className="p-2 rounded-lg bg-neutral-100 dark:bg-neutral-800 group-hover:scale-105 transition-transform">
                  {getStatIcon(stat.title)}
                </div>
              </div>
              <div className="mt-3 flex items-baseline gap-2">
                <span className="text-2xl sm:text-3xl font-bold tracking-tight text-neutral-900 dark:text-neutral-100 font-mono tabular-nums">
                  {stat.value}
                </span>
                {stat.change && (
                  <span className="text-[11px] font-medium text-emerald-600 dark:text-emerald-400 flex items-center gap-0.5">
                    <TrendingUp className="w-3 h-3 inline" />
                    {stat.change}
                  </span>
                )}
              </div>
              <p className="mt-1 text-xs text-neutral-500 dark:text-neutral-400">
                {stat.label}
              </p>
            </div>

            <div className="mt-4 pt-3 border-t border-neutral-100 dark:border-neutral-800/80 flex items-center justify-between text-xs font-medium text-indigo-600 dark:text-indigo-400 group-hover:text-indigo-700 dark:group-hover:text-indigo-300">
              <span>{stat.actionLabel}</span>
              <ArrowRight className="w-3.5 h-3.5 group-hover:translate-x-0.5 transition-transform" />
            </div>
          </div>
        ))}
      </div>

      {/* Quick Actions Grid */}
      <div>
        <div className="flex items-center justify-between mb-3.5">
          <h3 className="text-sm font-bold uppercase tracking-wider text-neutral-500 dark:text-neutral-400">
            Quick Faculty Actions
          </h3>
          <span className="text-xs text-neutral-400">Modules 1, 2 & 3 Active</span>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {quickActions.map(action => {
            const Icon = action.icon;
            return (
              <div
                key={action.label}
                onClick={action.action}
                className="group cursor-pointer bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded-xl p-4 hover:border-indigo-400 dark:hover:border-indigo-600 hover:shadow-xs transition-all flex items-start gap-3.5"
              >
                <div className="w-10 h-10 rounded-lg bg-indigo-50 dark:bg-indigo-950/60 text-indigo-600 dark:text-indigo-400 flex items-center justify-center shrink-0 group-hover:scale-105 transition-transform">
                  <Icon className="w-5 h-5" />
                </div>
                <div className="min-w-0">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-neutral-900 dark:text-neutral-100 group-hover:text-indigo-600 dark:group-hover:text-indigo-400 transition-colors">
                      {action.label}
                    </span>
                    <ArrowRight className="w-3 h-3 text-neutral-400 opacity-0 group-hover:opacity-100 transition-opacity" />
                  </div>
                  <p className="text-[11px] text-neutral-500 dark:text-neutral-400 leading-snug mt-0.5">
                    {action.desc}
                  </p>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* SECTION 31: Recent Academic Content (Clickable Links to /content/:contentId) */}
      <div>
        <div className="flex items-center justify-between mb-3.5">
          <div>
            <h3 className="text-sm font-bold uppercase tracking-wider text-neutral-500 dark:text-neutral-400">
              Recent Generated Content & Test Banks
            </h3>
            <p className="text-xs text-neutral-400">Click any item to inspect, edit or export</p>
          </div>
          <Button
            variant="ghost"
            size="sm"
            onClick={() => navigate('/content')}
            rightIcon={<ArrowRight className="w-3.5 h-3.5" />}
          >
            View All Content
          </Button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {recentContents.map(item => {
            const qCount =
              item.content.questions?.length ||
              item.content.assessmentQuestions?.length ||
              item.content.material?.sections?.length ||
              (item.content.activity ? 1 : 0);

            return (
              <div
                key={item.id}
                onClick={() => navigate(`/content/${item.id}`)}
                className="group cursor-pointer bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded-xl p-4 hover:border-indigo-400 dark:hover:border-indigo-600 hover:shadow-xs transition-all flex flex-col justify-between"
              >
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-1.5">
                      <div className="p-1 rounded bg-neutral-100 dark:bg-neutral-800">
                        {getContentTypeIcon(item.contentType)}
                      </div>
                      <span className="text-[11px] font-mono font-bold text-indigo-600 dark:text-indigo-400">
                        {item.courseCode}
                      </span>
                    </div>

                    <span
                      className={`text-[10px] font-semibold px-2 py-0.5 rounded-full capitalize ${
                        item.status === 'approved'
                          ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300'
                          : item.status === 'draft'
                          ? 'bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300'
                          : 'bg-indigo-100 text-indigo-800 dark:bg-indigo-950 dark:text-indigo-300'
                      }`}
                    >
                      {item.status}
                    </span>
                  </div>

                  <h4 className="text-xs font-bold text-neutral-900 dark:text-neutral-100 group-hover:text-indigo-600 dark:group-hover:text-indigo-400 transition-colors line-clamp-2 leading-snug">
                    {item.title}
                  </h4>

                  <p className="text-[11px] text-neutral-500 dark:text-neutral-400 line-clamp-1">
                    {item.unitTitle || item.courseTitle}
                  </p>
                </div>

                <div className="mt-4 pt-3 border-t border-neutral-100 dark:border-neutral-800/80 flex items-center justify-between text-[11px] text-neutral-400">
                  <span>{qCount} {item.contentType === 'mcq' ? 'Questions' : item.contentType === 'assessment' ? 'Items' : item.contentType === 'activity' ? 'Activity' : 'Sections'}</span>
                  <span className="text-indigo-600 dark:text-indigo-400 font-semibold group-hover:translate-x-0.5 transition-transform flex items-center gap-0.5">
                    Inspect
                    <ArrowRight className="w-3 h-3" />
                  </span>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Courses Hub Section */}
      <div>
        <div className="flex items-center justify-between mb-3.5">
          <div>
            <h3 className="text-sm font-bold uppercase tracking-wider text-neutral-500 dark:text-neutral-400">
              Active Courses Under Instruction
            </h3>
            <p className="text-xs text-neutral-400">Access curriculum syllabi, units, and learning outcomes</p>
          </div>
          <Button
            variant="ghost"
            size="sm"
            onClick={() => navigate('/courses')}
            rightIcon={<ArrowRight className="w-3.5 h-3.5" />}
          >
            View All Courses
          </Button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {recentCourses.map(course => {
            const totalTopics = course.units.reduce(
              (acc, u) => acc + (u.topics?.length || 0),
              0
            );

            return (
              <div
                key={course.id}
                onClick={() => navigate(`/courses/${course.id}`)}
                className="group cursor-pointer bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded-xl p-5 hover:border-indigo-400 dark:hover:border-indigo-700 transition-all flex flex-col justify-between"
              >
                <div>
                  <div className="flex items-center justify-between mb-2">
                    <span className="px-2.5 py-0.5 rounded-full text-xs font-mono font-bold bg-indigo-50 dark:bg-indigo-950/80 text-indigo-700 dark:text-indigo-300">
                      {course.courseCode}
                    </span>
                    <span className="text-[11px] font-semibold text-neutral-500">
                      Sem {course.semester} · {course.credits} Credits
                    </span>
                  </div>

                  <h4 className="text-sm font-semibold text-neutral-900 dark:text-neutral-100 group-hover:text-indigo-600 dark:group-hover:text-indigo-400 transition-colors line-clamp-1">
                    {course.title}
                  </h4>

                  <p className="text-xs text-neutral-500 dark:text-neutral-400 mt-1 truncate">
                    {course.department}
                  </p>

                  <div className="mt-4 pt-3 border-t border-neutral-100 dark:border-neutral-800/80 flex items-center justify-between text-xs text-neutral-500 dark:text-neutral-400 font-mono">
                    <span>{course.units?.length || 0} Units</span>
                    <span>·</span>
                    <span>{totalTopics} Topics</span>
                    <span>·</span>
                    <span>{course.courseOutcomes?.length || 0} Outcomes</span>
                  </div>
                </div>

                <div className="mt-4 pt-3 border-t border-neutral-100 dark:border-neutral-800/80 flex items-center justify-between text-[11px]">
                  <span className="text-neutral-400 flex items-center gap-1">
                    <Clock className="w-3 h-3" />
                    <span>Updated {formatTimeAgo(course.updatedAt)}</span>
                  </span>
                  <span className="text-indigo-600 dark:text-indigo-400 font-semibold group-hover:translate-x-0.5 transition-transform flex items-center gap-1">
                    <span>Open Hub</span>
                    <ArrowRight className="w-3 h-3" />
                  </span>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Activity and Accreditation Dual Column */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Recent Activity List (2 cols) */}
        <div className="lg:col-span-2">
          <Card padding="md">
            <CardHeader
              title="Recent Academic Activity"
              description="System log of course updates, units, verifications, and draft banks."
              action={
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => navigate('/history')}
                >
                  View Full Audit Log
                </Button>
              }
            />

            <div className="divide-y divide-neutral-100 dark:divide-neutral-800/80">
              {recentActivities.map(activity => (
                <div
                  key={activity.id}
                  onClick={() => navigate(activity.routeHref)}
                  className="py-3.5 first:pt-0 last:pb-0 flex items-start justify-between gap-4 cursor-pointer hover:bg-neutral-50/60 dark:hover:bg-neutral-800/40 p-2 rounded-lg transition-colors group"
                >
                  <div className="space-y-1 min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="text-xs font-semibold text-neutral-900 dark:text-neutral-100 group-hover:text-indigo-600 dark:group-hover:text-indigo-400 transition-colors">
                        {activity.title}
                      </span>
                      {activity.statusBadge && (
                        <span className="text-[10px] font-medium text-neutral-500 dark:text-neutral-400">
                          · {activity.statusBadge}
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-neutral-500 dark:text-neutral-400 leading-relaxed">
                      {activity.description}
                    </p>
                  </div>
                  <div className="text-right shrink-0">
                    <span className="text-[11px] text-neutral-400 dark:text-neutral-500 font-mono">
                      {activity.timestamp}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          </Card>
        </div>

        {/* Academic Accreditation Framework Card (1 col) */}
        <div className="space-y-4">
          <Card padding="md">
            <div className="flex items-center gap-2 text-indigo-600 dark:text-indigo-400 mb-3">
              <Layers className="w-5 h-5" />
              <h4 className="text-xs font-bold uppercase tracking-wider">
                Accreditation Standards
              </h4>
            </div>
            <h3 className="text-sm font-bold text-neutral-900 dark:text-neutral-100">
              Outcome-Based Education
            </h3>
            <p className="mt-1.5 text-xs text-neutral-500 dark:text-neutral-400 leading-relaxed">
              EduGen formats question sets strictly aligned with revised Bloom&apos;s Taxonomy (Remember, Understand, Apply, Analyze, Evaluate, Create).
            </p>

            <div className="mt-4 pt-3 border-t border-neutral-100 dark:border-neutral-800 space-y-2 text-xs">
              <div className="flex items-center justify-between text-neutral-600 dark:text-neutral-400">
                <span>Active Framework</span>
                <span className="font-semibold text-neutral-900 dark:text-neutral-100">NBA / ABET 2026</span>
              </div>
              <div className="flex items-center justify-between text-neutral-600 dark:text-neutral-400">
                <span>Bloom Mapping</span>
                <span className="text-emerald-600 dark:text-emerald-400 font-medium">Enabled</span>
              </div>
              <div className="flex items-center justify-between text-neutral-600 dark:text-neutral-400">
                <span>Active Courses</span>
                <span className="font-mono">{totalCoursesCount} in schedule</span>
              </div>
              <div className="flex items-center justify-between text-neutral-600 dark:text-neutral-400">
                <span>Content Items</span>
                <span className="font-mono text-indigo-600 font-semibold">{stats.total} total</span>
              </div>
            </div>

            <div className="mt-5">
              <Button
                variant="outline"
                size="sm"
                fullWidth
                onClick={() => navigate('/settings')}
              >
                Configure Academic Preferences
              </Button>
            </div>
          </Card>
        </div>
      </div>
    </div>
  );
};
