export type VerificationStatus = 'pending' | 'verified';

export interface Faculty {
  id: string;
  fullName: string;
  institutionalEmail: string;
  contactEmail?: string;
  institutionId: string;
  institutionName: string;
  department: string;
  designation: string;
  facultyId: string;
  phone?: string;
  avatar?: string;
  verificationStatus: VerificationStatus;
  verifiedAt?: string;
  createdAt: string;
  updatedAt: string;
}

export type FacultyDesignation =
  | 'Assistant Professor'
  | 'Associate Professor'
  | 'Professor'
  | 'Lecturer'
  | 'Head of Department'
  | 'Academic Coordinator'
  | 'Other';
