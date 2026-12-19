import {
  AuthSession,
  ChangePasswordPayload,
  LoginCredentials,
  PasswordResetPayload,
  SignupData,
  VerificationPayload,
} from '../types/auth';
import { Faculty } from '../types/faculty';
import { storage } from '../utils/storage';
import { STORAGE_KEYS } from '../utils/constants';
import { DEMO_CREDENTIALS, INITIAL_DEMO_FACULTY } from '../data/mockFaculty';
import { DEMO_VERIFICATION_CODE } from '../data/mockInstitutions';
import { isInstitutionalEmail } from '../utils/validation';

/**
 * Mock Authentication Service
 * Implements strict separation: returns typed responses and synchronizes with localStorage.
 * When a backend is connected, replace internal mock logic with apiClient calls.
 */
class AuthService {
  // Helper to simulate realistic network delay
  private delay(ms: number = 350): Promise<void> {
    return new Promise(resolve => setTimeout(resolve, ms));
  }

  // Get current active session
  getCurrentSession(): AuthSession | null {
    return storage.get<AuthSession | null>(STORAGE_KEYS.AUTH, null);
  }

  // Login method
  async login(credentials: LoginCredentials): Promise<AuthSession> {
    await this.delay(400);

    const email = credentials.institutionalEmail.trim().toLowerCase();
    const storedFaculty = storage.get<Faculty | null>(STORAGE_KEYS.FACULTY, null);

    // Check demo credentials or stored faculty
    const isDemoMatch =
      email === DEMO_CREDENTIALS.email.toLowerCase() &&
      credentials.password === DEMO_CREDENTIALS.password;

    const isStoredMatch =
      storedFaculty &&
      storedFaculty.institutionalEmail.toLowerCase() === email &&
      (credentials.password === 'Faculty@123' || credentials.password.length >= 8);

    if (!isDemoMatch && !isStoredMatch) {
      // If user typed the demo email with wrong password or another email without signing up
      if (email === DEMO_CREDENTIALS.email.toLowerCase()) {
        throw new Error('Invalid credentials. For demo, use password: Faculty@123');
      }
      throw new Error(
        'Account not found. Please verify your email or use the Demo Faculty Account (faculty@edugen.demo).'
      );
    }

    const facultyUser: Faculty = storedFaculty && storedFaculty.institutionalEmail.toLowerCase() === email
      ? storedFaculty
      : INITIAL_DEMO_FACULTY;

    // Generate mock bearer session token
    const session: AuthSession = {
      user: facultyUser,
      token: `mock_jwt_${Math.random().toString(36).substring(2)}_${Date.now()}`,
      expiresAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString(),
    };

    storage.set(STORAGE_KEYS.AUTH, session);
    storage.set(STORAGE_KEYS.FACULTY, facultyUser);

    return session;
  }

  // Signup method (creates pending faculty awaiting verification)
  async signup(data: SignupData): Promise<Faculty> {
    await this.delay(500);

    const emailCheck = isInstitutionalEmail(data.institutionalEmail);
    const newFaculty: Faculty = {
      id: `fac-${Date.now()}`,
      fullName: data.fullName.trim(),
      institutionalEmail: data.institutionalEmail.trim().toLowerCase(),
      contactEmail: data.contactEmail?.trim(),
      institutionId: data.institutionId || 'inst-1',
      institutionName: data.institutionName || 'Demo Institute of Technology',
      department: data.department.trim(),
      designation: data.designation.trim(),
      facultyId: data.facultyId.trim(),
      phone: data.phone?.trim(),
      verificationStatus: 'pending',
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };

    // Store in localStorage
    storage.set(STORAGE_KEYS.FACULTY, newFaculty);

    // Session is created in pending state so they can proceed directly to /verify
    const session: AuthSession = {
      user: newFaculty,
      token: `mock_pending_jwt_${Date.now()}`,
      expiresAt: new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString(),
    };
    storage.set(STORAGE_KEYS.AUTH, session);

    return newFaculty;
  }

  // Faculty verification
  async verifyFaculty(userId: string, payload: VerificationPayload): Promise<Faculty> {
    await this.delay(450);

    const currentFaculty = storage.get<Faculty>(STORAGE_KEYS.FACULTY, INITIAL_DEMO_FACULTY);

    let isSuccess = false;
    let reason = '';

    if (payload.method === 'code') {
      const code = payload.code?.trim().toUpperCase();
      if (code === DEMO_VERIFICATION_CODE) {
        isSuccess = true;
      } else {
        reason = `Invalid institution verification code. Please enter demo code "${DEMO_VERIFICATION_CODE}" to verify.`;
      }
    } else {
      // Email method
      const email = (payload.email || currentFaculty.institutionalEmail).trim();
      const check = isInstitutionalEmail(email);
      if (check.isInstitutional) {
        isSuccess = true;
      } else {
        reason = check.reason || 'Email domain could not be verified automatically.';
      }
    }

    if (!isSuccess) {
      throw new Error(reason);
    }

    const verifiedFaculty: Faculty = {
      ...currentFaculty,
      verificationStatus: 'verified',
      verifiedAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };

    storage.set(STORAGE_KEYS.FACULTY, verifiedFaculty);

    // Update active session
    const currentSession = this.getCurrentSession();
    if (currentSession) {
      currentSession.user = verifiedFaculty;
      storage.set(STORAGE_KEYS.AUTH, currentSession);
    }

    return verifiedFaculty;
  }

  // Password reset request simulation
  async requestPasswordReset(payload: PasswordResetPayload): Promise<{ success: boolean; message: string }> {
    await this.delay(400);
    const email = payload.email.trim();

    return {
      success: true,
      message: `Demo mode: Password reset instructions simulated for ${email}. (In production, an authenticated reset link would be sent to your inbox).`,
    };
  }

  // Change password simulation
  async changePassword(userId: string, payload: ChangePasswordPayload): Promise<{ success: boolean }> {
    await this.delay(400);

    if (payload.newPassword !== payload.confirmPassword) {
      throw new Error('New password and confirmation password do not match.');
    }

    if (payload.newPassword.length < 8) {
      throw new Error('New password must be at least 8 characters in length.');
    }

    // Password changed successfully in demo
    return { success: true };
  }

  // Logout method
  async logout(): Promise<void> {
    await this.delay(150);
    storage.remove(STORAGE_KEYS.AUTH);
  }
}

export const authService = new AuthService();
