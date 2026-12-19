import { ActivityItem, INITIAL_ACTIVITIES } from '../data/mockDashboard';
import { storage } from '../utils/storage';
import { STORAGE_KEYS } from '../utils/constants';

class ActivityService {
  getActivities(): ActivityItem[] {
    const list = storage.get<ActivityItem[] | null>(STORAGE_KEYS.ACTIVITIES, null);
    if (!list) {
      storage.set(STORAGE_KEYS.ACTIVITIES, INITIAL_ACTIVITIES);
      return INITIAL_ACTIVITIES;
    }
    return list;
  }

  logActivity(
    title: string,
    description: string,
    category: ActivityItem['category'],
    routeHref: string,
    statusBadge?: string
  ): void {
    const current = this.getActivities();
    const newActivity: ActivityItem = {
      id: `act_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`,
      title,
      description,
      category,
      timestamp: 'Just now',
      routeHref,
      statusBadge,
    };
    const updated = [newActivity, ...current].slice(0, 20); // keep recent 20
    storage.set(STORAGE_KEYS.ACTIVITIES, updated);
  }
}

export const activityService = new ActivityService();
