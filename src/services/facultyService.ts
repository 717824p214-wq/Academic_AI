import { Faculty } from '../types/faculty';
import { storage } from '../utils/storage';
import { STORAGE_KEYS } from '../utils/constants';
import { INITIAL_DEMO_FACULTY } from '../data/mockFaculty';
import { AuthSession } from '../types/auth';

class FacultyService {
  private delay(ms: number = 250): Promise<void> {
    return new Promise(resolve => setTimeout(resolve, ms));
  }

  async getProfile(): Promise<Faculty> {
    await this.delay(100);
    const faculty = storage.get<Faculty | null>(STORAGE_KEYS.FACULTY, null);
    if (!faculty) {
      storage.set(STORAGE_KEYS.FACULTY, INITIAL_DEMO_FACULTY);
      return INITIAL_DEMO_FACULTY;
    }
    return faculty;
  }

  async updateProfile(updates: Partial<Faculty>): Promise<Faculty> {
    await this.delay(350);
    const current = await this.getProfile();

    const updated: Faculty = {
      ...current,
      ...updates,
      updatedAt: new Date().toISOString(),
    };

    storage.set(STORAGE_KEYS.FACULTY, updated);

    // Keep auth session user in sync
    const session = storage.get<AuthSession | null>(STORAGE_KEYS.AUTH, null);
    if (session) {
      session.user = updated;
      storage.set(STORAGE_KEYS.AUTH, session);
    }

    return updated;
  }

  async uploadAvatar(file: File): Promise<string> {
    await this.delay(400);

    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => {
        const base64Url = reader.result as string;
        resolve(base64Url);
      };
      reader.onerror = () => reject(new Error('Failed to read image file'));
      reader.readAsDataURL(file);
    });
  }

  async removeAvatar(): Promise<Faculty> {
    await this.delay(200);
    const current = await this.getProfile();
    const updated: Faculty = {
      ...current,
      avatar: undefined,
      updatedAt: new Date().toISOString(),
    };

    storage.set(STORAGE_KEYS.FACULTY, updated);

    const session = storage.get<AuthSession | null>(STORAGE_KEYS.AUTH, null);
    if (session) {
      session.user = updated;
      storage.set(STORAGE_KEYS.AUTH, session);
    }

    return updated;
  }
}

export const facultyService = new FacultyService();
