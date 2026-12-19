import { NotificationItem } from '../types/notification';

export const INITIAL_NOTIFICATIONS: NotificationItem[] = [
  {
    id: 'notif-1',
    title: 'Account Verified Successfully',
    message: 'Your institutional credentials at Demo Institute of Technology have been authenticated.',
    type: 'success',
    read: false,
    createdAt: '2026-03-22T10:14:00.000Z',
    actionUrl: '/profile',
    actionLabel: 'View Profile',
  },
  {
    id: 'notif-2',
    title: 'Welcome to EduGen Faculty Platform',
    message: 'Set up your teaching profile and review your academic preferences in settings to personalize upcoming question generation.',
    type: 'info',
    read: false,
    createdAt: '2026-03-20T08:30:00.000Z',
    actionUrl: '/settings',
    actionLabel: 'Review Settings',
  },
  {
    id: 'notif-3',
    title: 'Accreditation Framework Update',
    message: 'Bloom’s Taxonomy outcome alignment engine is ready for Fall 2026 semester planning.',
    type: 'info',
    read: true,
    createdAt: '2026-03-18T16:45:00.000Z',
    actionUrl: '/dashboard',
    actionLabel: 'Check Dashboard',
  },
  {
    id: 'notif-4',
    title: 'Profile Completion Notice',
    message: 'Contact email and secondary academic phone verification are recommended for multi-factor security.',
    type: 'warning',
    read: true,
    createdAt: '2026-03-15T11:20:00.000Z',
    actionUrl: '/profile',
    actionLabel: 'Update Profile',
  },
];
