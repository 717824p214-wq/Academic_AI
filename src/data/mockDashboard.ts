import { StatCardData } from '../types/common';

export const INITIAL_DASHBOARD_STATS: StatCardData[] = [
  {
    title: 'My Courses',
    value: 4,
    label: 'Active semester courses',
    change: '+1 from last term',
    trend: 'up',
    actionLabel: 'Manage Courses',
    actionHref: '/courses',
  },
  {
    title: 'Generated Content',
    value: 28,
    label: 'Question sets & reading notes',
    change: '+6 this month',
    trend: 'up',
    actionLabel: 'Open Library',
    actionHref: '/content',
  },
  {
    title: 'Assessments',
    value: 12,
    label: 'Formative & summative tests',
    change: '3 scheduled',
    trend: 'neutral',
    actionLabel: 'View Assessments',
    actionHref: '/content',
  },
  {
    title: 'Drafts in Progress',
    value: 5,
    label: 'Unfinished question banks',
    change: 'Last modified 2h ago',
    trend: 'neutral',
    actionLabel: 'Resume Drafts',
    actionHref: '/content',
  },
];

export interface ActivityItem {
  id: string;
  title: string;
  category: 'Security' | 'Course' | 'Content' | 'Assessment' | 'Profile';
  timestamp: string;
  description: string;
  statusBadge?: string;
  routeHref: string;
}

export const INITIAL_ACTIVITIES: ActivityItem[] = [
  {
    id: 'act-1',
    title: 'Faculty Profile Verified',
    category: 'Security',
    timestamp: '2 hours ago',
    description: 'Institutional verification granted via Demo Institute of Technology domain registry.',
    statusBadge: 'Verified',
    routeHref: '/profile',
  },
  {
    id: 'act-2',
    title: 'Academic Preferences Updated',
    category: 'Profile',
    timestamp: '1 day ago',
    description: 'Default Bloom taxonomy tag mapping enabled for medium-difficulty questions.',
    statusBadge: 'Settings',
    routeHref: '/settings',
  },
  {
    id: 'act-3',
    title: 'CS301 Data Structures Curriculum Seeded',
    category: 'Course',
    timestamp: '3 days ago',
    description: 'Unit outline: Binary Search Trees, Heaps, and Graph Traversal algorithms prepared.',
    statusBadge: 'Course Hub',
    routeHref: '/courses',
  },
  {
    id: 'act-4',
    title: 'Mid-Term Question Bank Drafted',
    category: 'Content',
    timestamp: '5 days ago',
    description: '40 Higher-Order Thinking MCQs aligned to Course Outcome CO2 and CO3.',
    statusBadge: 'Draft',
    routeHref: '/content',
  },
];
