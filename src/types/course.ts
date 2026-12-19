export type BloomTaxonomyLevel =
  | 'Remember'
  | 'Understand'
  | 'Apply'
  | 'Analyze'
  | 'Evaluate'
  | 'Create';

export type ReferenceResourceType =
  | 'book'
  | 'article'
  | 'website'
  | 'document'
  | 'link'
  | 'notes'
  | 'other';

export interface ReferenceResource {
  id: string;
  title: string;
  author?: string;
  type: ReferenceResourceType;
  url?: string;
  description?: string;
  publisher?: string;
  year?: number;
  edition?: string;
  isCustom?: boolean; // True for custom faculty notes & resources
}

export interface Topic {
  id: string;
  unitId?: string;
  title: string;
  description?: string;
  estimatedHours?: number;
  learningObjectives?: string[];
}

export interface Unit {
  id: string;
  courseId?: string;
  unitNumber: number;
  title: string;
  description?: string;
  topics: Topic[];
}

export interface CourseOutcome {
  id: string;
  courseId?: string;
  code: string; // e.g. CO1, CO2
  description: string;
  bloomLevel?: BloomTaxonomyLevel | string;
}

export type CourseStatus = 'active' | 'archived';

export interface Course {
  id: string;
  facultyId: string;
  courseCode: string;
  title: string;
  department: string;
  program?: string;
  semester?: number | string;
  academicYear?: string;
  credits?: number;
  description?: string;
  syllabus?: string;
  units: Unit[];
  courseOutcomes: CourseOutcome[];
  references: ReferenceResource[];
  customResources: ReferenceResource[];
  status: CourseStatus;
  createdAt: string;
  updatedAt: string;
}

export type CourseSortOption =
  | 'recently_updated'
  | 'name_asc'
  | 'name_desc'
  | 'code_asc'
  | 'newest'
  | 'oldest';

export interface CourseFilters {
  searchQuery: string;
  department: string;
  semester: string;
  status: 'all' | 'active' | 'archived';
  sortBy: CourseSortOption;
}
