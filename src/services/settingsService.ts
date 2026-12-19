import { FacultySettings, ThemeMode } from '../types/settings';
import { storage } from '../utils/storage';
import { DEFAULT_SETTINGS, STORAGE_KEYS } from '../utils/constants';

class SettingsService {
  private delay(ms: number = 150): Promise<void> {
    return new Promise(resolve => setTimeout(resolve, ms));
  }

  async getSettings(): Promise<FacultySettings> {
    await this.delay(50);
    return storage.get<FacultySettings>(STORAGE_KEYS.SETTINGS, DEFAULT_SETTINGS);
  }

  async updateSettings(updates: Partial<FacultySettings>): Promise<FacultySettings> {
    await this.delay(200);
    const current = await this.getSettings();
    const updated: FacultySettings = {
      ...current,
      ...updates,
      notifications: {
        ...current.notifications,
        ...(updates.notifications || {}),
      },
      academic: {
        ...current.academic,
        ...(updates.academic || {}),
      },
    };

    storage.set(STORAGE_KEYS.SETTINGS, updated);
    if (updates.theme) {
      this.applyTheme(updates.theme);
    }
    return updated;
  }

  async resetSettings(): Promise<FacultySettings> {
    await this.delay(200);
    storage.set(STORAGE_KEYS.SETTINGS, DEFAULT_SETTINGS);
    this.applyTheme(DEFAULT_SETTINGS.theme);
    return DEFAULT_SETTINGS;
  }

  applyTheme(theme: ThemeMode): void {
    const root = document.documentElement;
    if (theme === 'dark') {
      root.classList.add('dark');
    } else if (theme === 'light') {
      root.classList.remove('dark');
    } else {
      // System
      const systemDark = window.matchMedia('(prefers-color-scheme: dark)').matches;
      if (systemDark) {
        root.classList.add('dark');
      } else {
        root.classList.remove('dark');
      }
    }
  }
}

export const settingsService = new SettingsService();
