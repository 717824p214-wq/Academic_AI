export type NotificationType = 'info' | 'success' | 'warning';

export interface NotificationItem {
  id: string;
  title: string;
  message: string;
  type: NotificationType;
  read: boolean;
  createdAt: string;
  actionUrl?: string;
  actionLabel?: string;
}
