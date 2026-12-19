import { ContentDifficulty } from './settings';
export type { BloomTaxonomyLevel } from './course';
import { BloomTaxonomyLevel } from './course';

export type ContentType =
  | 'mcq'
  | 'assessment'
  | 'activity'
  | 'learning-material';

export type ContentStatus =
  | 'draft'
  | 'generated'
  | 'approved';

export type DifficultyLevel = 'easy' | 'medium' | 'hard' | 'mixed';

export type QuestionStyle =
  | 'Recall'
  | 'Conceptual'
  | 'Application'
  | 'Problem Solving'
  | 'Analytical'
  | 'Case Based'
  | 'Scenario Based';

export type AcademicLanguage = 'English' | 'Tamil';

export type AssessmentQuestionType =
  | 'mcq'
  | 'short_answer'
  | 'long_answer'
  | 'problem_solving'
  | 'case_study'
  | 'true_false'
  | 'fill_in_the_blank';

export type ActivityType =
  | 'Individual Exercise'
  | 'Group Discussion'
  | 'Case Study'
  | 'Problem Solving'
  | 'Think-Pair-Share'
  | 'Debate'
  | 'Quiz Activity'
  | 'Project Task'
  | 'Presentation'
  | 'Role Play';

export type LearningMaterialType =
  | 'Lecture Notes'
  | 'Study Notes'
  | 'Topic Explanation'
  | 'Revision Notes'
  | 'Concept Summary'
  | 'Tutorial'
  | 'Practical Guide'
  | 'Case Study Material';

export interface MCQQuestion {
  id: string;
  question: string;
  options: string[];
  correctAnswer: number; // 0-based index
  explanation: string;
  difficulty: 'easy' | 'medium' | 'hard';
  bloomLevel: BloomTaxonomyLevel;
  marks?: number;
}

export interface AssessmentQuestion {
  id: string;
  question: string;
  type: AssessmentQuestionType;
  options?: string[];
  correctAnswer?: string | number;
  rubric?: string;
  marks: number;
  difficulty: 'easy' | 'medium' | 'hard';
  bloomLevel: BloomTaxonomyLevel;
  unitCoverage?: string;
}

export interface ActivityItem {
  id: string;
  title: string;
  activityType: ActivityType;
  learningObjective: string;
  duration: string;
  participation: 'Individual' | 'Pairs' | 'Small Groups (3-4)' | 'Large Teams' | 'Whole Class';
  difficulty: 'easy' | 'medium' | 'hard';
  resources: string;
  facultyInstructions: string[];
  studentInstructions: string[];
  deliverables: string[];
  evaluationRubric: { criterion: string; weight: string; description: string }[];
}

export interface MaterialSection {
  id: string;
  sectionName: string;
  title: string;
  content: string;
}

export interface LearningMaterialItem {
  id: string;
  title: string;
  materialType: LearningMaterialType;
  depth: 'Foundational' | 'Standard Academic' | 'Advanced / Rigorous';
  targetLevel: 'Undergraduate (Year 1-2)' | 'Undergraduate (Year 3-4)' | 'Postgraduate' | 'Honors';
  teachingStyle: 'Interactive & Socratic' | 'Concise Bulleted' | 'Deep Exposition' | 'Example-Driven';
  sections: MaterialSection[];
}

export interface MCQConfig {
  questionCount: number;
  optionsCount: number;
  questionType: 'Single Correct Answer' | 'Multiple Correct Answers' | 'Scenario Based' | 'Case Based';
  difficultyDistribution: {
    easy: number;
    medium: number;
    hard: number;
  };
  bloomDistribution: {
    Remember: number;
    Understand: number;
    Apply: number;
    Analyze: number;
    Evaluate: number;
  };
  includeExplanation: boolean;
  additionalInstructions?: string;
}

export interface AssessmentConfig {
  title: string;
  questionCount: number;
  durationMinutes: number;
  totalMarks: number;
  questionTypes: AssessmentQuestionType[];
  difficulty: DifficultyLevel;
  bloomLevels: BloomTaxonomyLevel[];
  unitCoverage?: string;
  instructions: string;
}

export interface ActivityConfig {
  title: string;
  activityType: ActivityType;
  learningObjective: string;
  duration: string;
  participation: 'Individual' | 'Pairs' | 'Small Groups (3-4)' | 'Large Teams' | 'Whole Class';
  difficulty: 'easy' | 'medium' | 'hard';
  resources: string;
  facultyInstructions: string;
  studentInstructions: string;
}

export interface LearningMaterialConfig {
  title: string;
  materialType: LearningMaterialType;
  depth: 'Foundational' | 'Standard Academic' | 'Advanced / Rigorous';
  targetLevel: 'Undergraduate (Year 1-2)' | 'Undergraduate (Year 3-4)' | 'Postgraduate' | 'Honors';
  teachingStyle: 'Interactive & Socratic' | 'Concise Bulleted' | 'Deep Exposition' | 'Example-Driven';
  selectedSections: string[];
  additionalInstructions: string;
}

export interface GenerationConfig {
  courseId: string;
  courseCode: string;
  courseTitle: string;
  unitId?: string;
  unitTitle?: string;
  topicId?: string;
  topicTitle?: string;
  outcomeIds?: string[];
  outcomeCodes?: string[];
  difficulty: DifficultyLevel;
  bloomLevel: BloomTaxonomyLevel;
  style: QuestionStyle;
  language: AcademicLanguage;
  additionalInstructions?: string;
  mcqConfig?: MCQConfig;
  assessmentConfig?: AssessmentConfig;
  activityConfig?: ActivityConfig;
  materialConfig?: LearningMaterialConfig;
}

export interface DuplicateWarning {
  type: 'internal' | 'historical';
  questionIndex: number;
  questionText: string;
  similarToText: string;
  similarityScore: number;
  details: string;
  historicalRecordId?: string;
  historicalCourseCode?: string;
  historicalDate?: string;
}

export interface ContentPayload {
  questions?: MCQQuestion[];
  assessmentQuestions?: AssessmentQuestion[];
  assessmentMeta?: {
    title: string;
    duration: string;
    totalMarks: number;
    instructions: string;
  };
  activity?: ActivityItem;
  material?: LearningMaterialItem;
}

export interface GeneratedContent {
  id: string;
  facultyId: string;
  courseId: string;
  courseCode: string;
  courseTitle: string;
  unitIds?: string[];
  unitTitle?: string;
  topicIds?: string[];
  topicTitle?: string;
  title: string;
  contentType: ContentType;
  status: ContentStatus;
  createdAt: string;
  updatedAt: string;
  generationConfig: GenerationConfig;
  version: number;
  content: ContentPayload;
  duplicateWarnings?: DuplicateWarning[];
}

export interface HistoryRecord {
  id: string;
  facultyId: string;
  action: 'generated' | 'exported' | 'edited' | 'verified' | 'archived';
  entityType: 'course' | 'content' | 'profile' | 'assessment';
  entityId: string;
  entityTitle: string;
  timestamp: string;
  details?: string;
}

export type ContentHistoryAction =
  | 'generated'
  | 'edited'
  | 'regenerated'
  | 'restored'
  | 'approved'
  | 'draft_saved'
  | 'duplicated';

export interface ContentVersion {
  id: string;
  contentId: string;
  versionNumber: number;
  facultyId: string;
  createdAt: string;
  action: ContentHistoryAction;
  status: ContentStatus;
  changeSummary: string;
  contentSnapshot: ContentPayload;
  generationConfigSnapshot?: GenerationConfig;
  authorName?: string;
}

export type ContentSortOption =
  | 'newest'
  | 'oldest'
  | 'recently_updated'
  | 'title_asc'
  | 'title_desc'
  | 'course'
  | 'status'
  | 'type';

export type ExportFormat = 'json' | 'csv' | 'text';

export interface ContentFilterState {
  courseId: string;
  contentType: string;
  status: string;
  difficulty: string;
  bloomLevel: string;
  dateRange: 'all' | 'today' | 'last_7_days' | 'last_30_days' | 'custom';
  customStartDate?: string;
  customEndDate?: string;
  unitId: string;
  searchQuery: string;
}

