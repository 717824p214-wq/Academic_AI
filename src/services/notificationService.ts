import { NotificationItem } from '../types/notification';
import { storage } from '../utils/storage';
import { STORAGE_KEYS } from '../utils/constants';
import { INITIAL_NOTIFICATIONS } from '../data/mockNotifications';

class NotificationService {
  private delay(ms: number = 100): Promise<void> {
    return new Promise(resolve => setTimeout(resolve, ms));
  }

  async getNotifications(): Promise<NotificationItem[]> {
    await this.delay(50);
    const notifs = storage.get<NotificationItem[] | null>(STORAGE_KEYS.NOTIFICATIONS, null);
    if (!notifs) {
      storage.set(STORAGE_KEYS.NOTIFICATIONS, INITIAL_NOTIFICATIONS);
      return INITIAL_NOTIFICATIONS;
    }
    return notifs;
  }

  async markAsRead(id: string): Promise<NotificationItem[]> {
    await this.delay(100);
    const list = await this.getNotifications();
    const updated = list.map(item => (item.id === id ? { ...item, read: true } : item));
    storage.set(STORAGE_KEYS.NOTIFICATIONS, updated);
    return updated;
  }

  async markAllAsRead(): Promise<NotificationItem[]> {
    await this.delay(150);
    const list = await this.getNotifications();
    const updated = list.map(item => ({ ...item, read: true }));
    storage.set(STORAGE_KEYS.NOTIFICATIONS, updated);
    return updated;
  }

  async deleteNotification(id: string): Promise<NotificationItem[]> {
    await this.delay(100);
    const list = await this.getNotifications();
    const updated = list.filter(item => item.id !== id);
    storage.set(STORAGE_KEYS.NOTIFICATIONS, updated);
    return updated;
  }

  async addNotification(
    title: string,
    message: string,
    type: 'info' | 'success' | 'warning' = 'info',
    actionUrl?: string
  ): Promise<NotificationItem[]> {
    const list = await this.getNotifications();
    const newItem: NotificationItem = {
      id: `notif_${Date.now()}`,
      title,
      message,
      type,
      read: false,
      createdAt: 'Just now',
      actionUrl,
      actionLabel: actionUrl ? 'View' : undefined,
    };
    const updated = [newItem, ...list];
    storage.set(STORAGE_KEYS.NOTIFICATIONS, updated);
    return updated;
  }
}

export const notificationService = new NotificationService();
