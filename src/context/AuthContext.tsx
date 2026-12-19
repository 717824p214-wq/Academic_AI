import React, { createContext, useContext, useState, useEffect, useCallback, useMemo } from 'react';
import { Faculty } from '../types/faculty';
import { LoginCredentials, SignupData, VerificationPayload } from '../types/auth';
import { authService } from '../services/authService';
import { facultyService } from '../services/facultyService';
import { INITIAL_DEMO_FACULTY } from '../data/mockFaculty';

interface AuthContextValue {
  user: Faculty | null;
  isAuthenticated: boolean;
  isVerified: boolean;
  isLoading: boolean;
  login: (credentials: LoginCredentials) => Promise<void>;
  signup: (data: SignupData) => Promise<Faculty>;
  verifyFaculty: (payload: VerificationPayload) => Promise<Faculty>;
  logout: () => Promise<void>;
  updateProfile: (updates: Partial<Faculty>) => Promise<Faculty>;
  uploadAvatar: (file: File) => Promise<string>;
  removeAvatar: () => Promise<Faculty>;
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<Faculty | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(true);

  // Initialize session on mount
  useEffect(() => {
    try {
      const session = authService.getCurrentSession();
      if (session && session.user) {
        setUser(session.user);
      } else {
        setUser(null);
      }
    } catch (e) {
      console.error('Failed to restore auth session:', e);
      setUser(null);
    } finally {
      setIsLoading(false);
    }
  }, []);

  const login = useCallback(async (credentials: LoginCredentials) => {
    setIsLoading(true);
    try {
      const session = await authService.login(credentials);
      setUser(session.user);
    } finally {
      setIsLoading(false);
    }
  }, []);

  const signup = useCallback(async (data: SignupData): Promise<Faculty> => {
    setIsLoading(true);
    try {
      const newFaculty = await authService.signup(data);
      setUser(newFaculty);
      return newFaculty;
    } finally {
      setIsLoading(false);
    }
  }, []);

  const verifyFaculty = useCallback(
    async (payload: VerificationPayload): Promise<Faculty> => {
      setIsLoading(true);
      try {
        const userId = user?.id || INITIAL_DEMO_FACULTY.id;
        const verified = await authService.verifyFaculty(userId, payload);
        setUser(verified);
        return verified;
      } finally {
        setIsLoading(false);
      }
    },
    [user]
  );

  const logout = useCallback(async () => {
    setIsLoading(true);
    try {
      await authService.logout();
      setUser(null);
    } finally {
      setIsLoading(false);
    }
  }, []);

  const updateProfile = useCallback(async (updates: Partial<Faculty>): Promise<Faculty> => {
    const updated = await facultyService.updateProfile(updates);
    setUser(updated);
    return updated;
  }, []);

  const uploadAvatar = useCallback(
    async (file: File): Promise<string> => {
      const base64 = await facultyService.uploadAvatar(file);
      await updateProfile({ avatar: base64 });
      return base64;
    },
    [updateProfile]
  );

  const removeAvatar = useCallback(async (): Promise<Faculty> => {
    const updated = await facultyService.removeAvatar();
    setUser(updated);
    return updated;
  }, []);

  const isAuthenticated = Boolean(user);
  const isVerified = Boolean(user && user.verificationStatus === 'verified');

  const value = useMemo(
    () => ({
      user,
      isAuthenticated,
      isVerified,
      isLoading,
      login,
      signup,
      verifyFaculty,
      logout,
      updateProfile,
      uploadAvatar,
      removeAvatar,
    }),
    [
      user,
      isAuthenticated,
      isVerified,
      isLoading,
      login,
      signup,
      verifyFaculty,
      logout,
      updateProfile,
      uploadAvatar,
      removeAvatar,
    ]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
};

export function useAuth(): AuthContextValue {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
}
