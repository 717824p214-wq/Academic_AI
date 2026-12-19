import { Faculty } from './faculty';

export interface LoginCredentials {
  institutionalEmail: string;
  password: string;
  rememberMe?: boolean;
}

export interface SignupData {
  fullName: string;
  institutionalEmail: string;
  contactEmail?: string;
  institutionId: string;
  institutionName: string;
  department: string;
  designation: string;
  facultyId: string;
  phone?: string;
  password: string;
  confirmPassword: string;
}

export type VerificationType = 'email' | 'code';

export interface VerificationPayload {
  method: VerificationType;
  email?: string;
  code?: string;
}

export interface AuthSession {
  user: Faculty;
  token: string;
  expiresAt: string;
}

export interface PasswordResetPayload {
  email: string;
}

export interface ChangePasswordPayload {
  currentPassword: string;
  newPassword: string;
  confirmPassword: string;
}
