import { MOCK_INSTITUTIONS } from '../data/mockInstitutions';

const PERSONAL_DOMAINS = [
  'gmail.com',
  'yahoo.com',
  'outlook.com',
  'hotmail.com',
  'icloud.com',
  'aol.com',
  'mail.com',
  'proton.me',
  'protonmail.com',
  'zoho.com',
];

export function validateEmail(email: string): boolean {
  if (!email) return false;
  const re = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
  return re.test(email.trim().toLowerCase());
}

export function isInstitutionalEmail(email: string): {
  isInstitutional: boolean;
  domain: string;
  matchedInstitutionName?: string;
  reason?: string;
} {
  if (!validateEmail(email)) {
    return { isInstitutional: false, domain: '', reason: 'Invalid email format' };
  }

  const parts = email.trim().toLowerCase().split('@');
  const domain = parts[1];

  if (PERSONAL_DOMAINS.includes(domain)) {
    return {
      isInstitutional: false,
      domain,
      reason: `Personal domain (${domain}) cannot be used for automatic institutional verification. Please use your official university or college email, or verify via Institution Code EDUGEN2026.`,
    };
  }

  // Check known mock institutions
  const matched = MOCK_INSTITUTIONS.find(inst =>
    inst.emailDomains.some(d => domain === d || domain.endsWith('.' + d))
  );

  if (matched) {
    return {
      isInstitutional: true,
      domain,
      matchedInstitutionName: matched.name,
    };
  }

  // Generic academic domain check
  const isAcademicTld =
    domain.endsWith('.edu') ||
    domain.endsWith('.ac.in') ||
    domain.endsWith('.edu.in') ||
    domain.endsWith('.ac.uk') ||
    domain.endsWith('.edu.au') ||
    domain.endsWith('.res.in') ||
    domain.includes('.univ.') ||
    domain.includes('.college.') ||
    domain.includes('edugen.demo');

  if (isAcademicTld) {
    return {
      isInstitutional: true,
      domain,
      matchedInstitutionName: 'Recognized Academic Domain (' + domain + ')',
    };
  }

  return {
    isInstitutional: false,
    domain,
    reason: `Domain (${domain}) was not recognized as an accredited academic institution. Use institutional verification code EDUGEN2026 or an institutional email address ending with .edu or .ac.in.`,
  };
}

export interface PasswordStrengthResult {
  score: number; // 0 to 4
  label: 'Weak' | 'Fair' | 'Good' | 'Strong';
  hasMinLength: boolean;
  hasUppercase: boolean;
  hasLowercase: boolean;
  hasNumber: boolean;
  hasSpecial: boolean;
  suggestions: string[];
}

export function evaluatePasswordStrength(password: string): PasswordStrengthResult {
  const hasMinLength = password.length >= 8;
  const hasUppercase = /[A-Z]/.test(password);
  const hasLowercase = /[a-z]/.test(password);
  const hasNumber = /[0-9]/.test(password);
  const hasSpecial = /[^A-Za-z0-9]/.test(password);

  let score = 0;
  const suggestions: string[] = [];

  if (hasMinLength) score++;
  else suggestions.push('At least 8 characters');

  if (hasUppercase) score++;
  else suggestions.push('At least one uppercase letter (A-Z)');

  if (hasLowercase) score++;
  else suggestions.push('At least one lowercase letter (a-z)');

  if (hasNumber) score++;
  else suggestions.push('At least one number (0-9)');

  if (hasSpecial) score++;
  else suggestions.push('At least one special symbol (@, #, $, etc.)');

  // Normalize score between 0 and 4
  const normalizedScore = Math.min(4, Math.max(0, score - 1));

  const labels: Record<number, 'Weak' | 'Fair' | 'Good' | 'Strong'> = {
    0: 'Weak',
    1: 'Weak',
    2: 'Fair',
    3: 'Good',
    4: 'Strong',
  };

  return {
    score: normalizedScore,
    label: labels[normalizedScore],
    hasMinLength,
    hasUppercase,
    hasLowercase,
    hasNumber,
    hasSpecial,
    suggestions,
  };
}
