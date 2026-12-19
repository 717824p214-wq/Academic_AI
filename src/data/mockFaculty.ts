import { Faculty } from '../types/faculty';
import ananyaAvatar from '../assets/images/faculty_ananya_avatar_1790312707060.jpg';

export const INITIAL_DEMO_FACULTY: Faculty = {
  id: 'fac-ananya-01',
  fullName: 'Dr. Ananya Sharma',
  institutionalEmail: 'faculty@edugen.demo',
  contactEmail: 'ananya.sharma.academic@gmail.com',
  institutionId: 'inst-1',
  institutionName: 'Demo Institute of Technology (DIT)',
  department: 'Computer Science & Engineering',
  designation: 'Assistant Professor',
  facultyId: 'DIT-CSE-2022-48',
  phone: '+91 98450 12345',
  avatar: ananyaAvatar,
  verificationStatus: 'verified',
  verifiedAt: '2026-01-15T09:30:00.000Z',
  createdAt: '2026-01-10T08:00:00.000Z',
  updatedAt: '2026-03-20T14:15:00.000Z',
};

export const DEMO_CREDENTIALS = {
  email: 'faculty@edugen.demo',
  password: 'Faculty@123',
};
