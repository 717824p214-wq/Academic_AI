import React, { createContext, useContext, useState, useEffect, useCallback, useMemo } from 'react';
import { FacultySettings, ThemeMode } from '../types/settings';
import { settingsService } from '../services/settingsService';
import { DEFAULT_SETTINGS } from '../utils/constants';

interface SettingsContextValue {
  settings: FacultySettings;
  isLoading: boolean;
  updateSettings: (updates: Partial<FacultySettings>) => Promise<void>;
  resetSettings: () => Promise<void>;
  setTheme: (theme: ThemeMode) => Promise<void>;
}

const SettingsContext = createContext<SettingsContextValue | undefined>(undefined);

export const SettingsProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [settings, setSettings] = useState<FacultySettings>(DEFAULT_SETTINGS);
  const [isLoading, setIsLoading] = useState<boolean>(true);

  useEffect(() => {
    settingsService
      .getSettings()
      .then(loaded => {
        setSettings(loaded);
        settingsService.applyTheme(loaded.theme);
      })
      .catch(err => {
        console.error('Failed to load settings:', err);
      })
      .finally(() => {
        setIsLoading(false);
      });
  }, []);

  const updateSettings = useCallback(async (updates: Partial<FacultySettings>) => {
    const updated = await settingsService.updateSettings(updates);
    setSettings(updated);
  }, []);

  const resetSettings = useCallback(async () => {
    const reset = await settingsService.resetSettings();
    setSettings(reset);
  }, []);

  const setTheme = useCallback(
    async (theme: ThemeMode) => {
      await updateSettings({ theme });
    },
    [updateSettings]
  );

  const value = useMemo(
    () => ({
      settings,
      isLoading,
      updateSettings,
      resetSettings,
      setTheme,
    }),
    [settings, isLoading, updateSettings, resetSettings, setTheme]
  );

  return <SettingsContext.Provider value={value}>{children}</SettingsContext.Provider>;
};

export function useSettings(): SettingsContextValue {
  const context = useContext(SettingsContext);
  if (!context) {
    throw new Error('useSettings must be used within a SettingsProvider');
  }
  return context;
}
