import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { Input } from '../../components/ui/Input';
import { Select } from '../../components/ui/Select';
import { Button } from '../../components/ui/Button';
import { Card } from '../../components/ui/Card';
import { MOCK_INSTITUTIONS } from '../../data/mockInstitutions';
import { evaluatePasswordStrength, validateEmail } from '../../utils/validation';
import {
  User,
  Mail,
  Building,
  GraduationCap,
  Briefcase,
  IdCard,
  Phone,
  Lock,
  ArrowRight,
  CheckCircle2,
  AlertCircle,
} from 'lucide-react';

export const SignupPage: React.FC = () => {
  const [formData, setFormData] = useState({
    fullName: '',
    institutionalEmail: '',
    contactEmail: '',
    institutionId: MOCK_INSTITUTIONS[0].id,
    department: 'Computer Science & Engineering',
    designation: 'Assistant Professor',
    facultyId: '',
    phone: '',
    password: '',
    confirmPassword: '',
  });

  const [errors, setErrors] = useState<Record<string, string>>({});
  const [isLoading, setIsLoading] = useState(false);

  const { signup } = useAuth();
  const { success, error: toastError } = useToast();
  const navigate = useNavigate();

  const passwordStrength = evaluatePasswordStrength(formData.password);

  const handleChange = (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => {
    const { name, value } = e.target;
    setFormData(prev => ({ ...prev, [name]: value }));

    // Clear field-specific error as user types
    if (errors[name]) {
      setErrors(prev => {
        const next = { ...prev };
        delete next[name];
        return next;
      });
    }
  };

  const validate = (): boolean => {
    const newErrors: Record<string, string> = {};

    if (!formData.fullName.trim()) {
      newErrors.fullName = 'Full legal faculty name is required.';
    }

    if (!formData.institutionalEmail.trim()) {
      newErrors.institutionalEmail = 'Institutional email is required.';
    } else if (!validateEmail(formData.institutionalEmail)) {
      newErrors.institutionalEmail = 'Please provide a valid institutional email.';
    }

    if (formData.contactEmail && !validateEmail(formData.contactEmail)) {
      newErrors.contactEmail = 'Please provide a valid alternate contact email.';
    }

    if (!formData.department.trim()) {
      newErrors.department = 'Academic department is required.';
    }

    if (!formData.designation.trim()) {
      newErrors.designation = 'Academic designation is required.';
    }

    if (!formData.facultyId.trim()) {
      newErrors.facultyId = 'Faculty employee / institutional ID is required.';
    }

    if (!formData.password) {
      newErrors.password = 'Password is required.';
    } else if (formData.password.length < 8) {
      newErrors.password = 'Password must be at least 8 characters.';
    }

    if (!formData.confirmPassword) {
      newErrors.confirmPassword = 'Confirmation password is required.';
    } else if (formData.password !== formData.confirmPassword) {
      newErrors.confirmPassword = 'Passwords do not match.';
    }

    setErrors(newErrors);
    return Object.keys(newErrors).length === 0;
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!validate()) return;

    setIsLoading(true);
    try {
      const selectedInst = MOCK_INSTITUTIONS.find(i => i.id === formData.institutionId);
      await signup({
        ...formData,
        institutionName: selectedInst?.name || 'Demo Institute of Technology',
      });
      success('Faculty account created. Please proceed to institutional verification.', 'Registration Received');
      navigate('/verify');
    } catch (err: any) {
      toastError(err.message || 'Signup failed', 'Error');
    } finally {
      setIsLoading(false);
    }
  };

  const institutionOptions = MOCK_INSTITUTIONS.map(inst => ({
    value: inst.id,
    label: inst.name,
  }));

  const designationOptions = [
    { value: 'Assistant Professor', label: 'Assistant Professor' },
    { value: 'Associate Professor', label: 'Associate Professor' },
    { value: 'Professor', label: 'Professor' },
    { value: 'Lecturer', label: 'Lecturer' },
    { value: 'Head of Department', label: 'Head of Department' },
    { value: 'Academic Coordinator', label: 'Academic Coordinator' },
    { value: 'Other', label: 'Other Faculty Designation' },
  ];

  return (
    <Card className="w-full max-w-2xl mx-auto shadow-lg border-neutral-200/90 dark:border-neutral-800" padding="lg">
      <div className="mb-6">
        <h2 className="text-xl font-bold tracking-tight text-neutral-900 dark:text-neutral-100">
          Faculty Account Registration
        </h2>
        <p className="mt-1 text-xs text-neutral-500 dark:text-neutral-400">
          EduGen is exclusively restricted to accredited university faculty, professors, and teaching staff.
        </p>
      </div>

      <form onSubmit={handleSubmit} className="space-y-4">
        {/* Personal Details */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <Input
            label="Full Name"
            name="fullName"
            value={formData.fullName}
            onChange={handleChange}
            placeholder="e.g. Dr. Rajesh Kumar"
            error={errors.fullName}
            leftIcon={<User className="w-4 h-4" />}
            required
          />

          <Input
            label="Institutional Email"
            name="institutionalEmail"
            type="email"
            value={formData.institutionalEmail}
            onChange={handleChange}
            placeholder="rajesh@college.edu"
            helperText="Official university/college domain email"
            error={errors.institutionalEmail}
            leftIcon={<Mail className="w-4 h-4" />}
            required
          />
        </div>

        {/* Institutional Affiliation */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <Select
            label="College / Institution"
            name="institutionId"
            value={formData.institutionId}
            onChange={handleChange}
            options={institutionOptions}
            required
          />

          <Input
            label="Department"
            name="department"
            value={formData.department}
            onChange={handleChange}
            placeholder="e.g. Electrical Engineering"
            error={errors.department}
            leftIcon={<Building className="w-4 h-4" />}
            required
          />
        </div>

        {/* Designation and ID */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <Select
            label="Designation"
            name="designation"
            value={formData.designation}
            onChange={handleChange}
            options={designationOptions}
            required
          />

          <Input
            label="Faculty ID / Employee Code"
            name="facultyId"
            value={formData.facultyId}
            onChange={handleChange}
            placeholder="e.g. DIT-EE-2024-09"
            error={errors.facultyId}
            leftIcon={<IdCard className="w-4 h-4" />}
            required
          />

          <Input
            label="Phone Number"
            name="phone"
            type="tel"
            value={formData.phone}
            onChange={handleChange}
            placeholder="+91 98765 43210"
            leftIcon={<Phone className="w-4 h-4" />}
          />
        </div>

        {/* Secondary Contact Email */}
        <Input
          label="Personal / Secondary Contact Email (Optional)"
          name="contactEmail"
          type="email"
          value={formData.contactEmail}
          onChange={handleChange}
          placeholder="rajesh.personal@gmail.com"
          error={errors.contactEmail}
          helperText="Used for backup recovery notifications"
          leftIcon={<Mail className="w-4 h-4" />}
        />

        {/* Password & Confirmation */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-1">
          <div>
            <Input
              label="Password"
              name="password"
              type="password"
              value={formData.password}
              onChange={handleChange}
              placeholder="••••••••••••"
              error={errors.password}
              leftIcon={<Lock className="w-4 h-4" />}
              required
            />
            {/* Password strength bar */}
            {formData.password && (
              <div className="mt-2 space-y-1">
                <div className="flex items-center justify-between text-[11px]">
                  <span className="text-neutral-500">Strength:</span>
                  <span
                    className={`font-semibold ${
                      passwordStrength.score >= 3
                        ? 'text-emerald-600 dark:text-emerald-400'
                        : passwordStrength.score === 2
                        ? 'text-amber-600 dark:text-amber-400'
                        : 'text-red-500'
                    }`}
                  >
                    {passwordStrength.label}
                  </span>
                </div>
                <div className="h-1.5 w-full bg-neutral-200 dark:bg-neutral-800 rounded-full overflow-hidden flex gap-1">
                  {[0, 1, 2, 3].map(step => (
                    <div
                      key={step}
                      className={`h-full flex-1 rounded-full transition-all ${
                        step <= passwordStrength.score
                          ? passwordStrength.score >= 3
                            ? 'bg-emerald-500'
                            : passwordStrength.score === 2
                            ? 'bg-amber-500'
                            : 'bg-red-500'
                          : 'bg-transparent'
                      }`}
                    />
                  ))}
                </div>
              </div>
            )}
          </div>

          <Input
            label="Confirm Password"
            name="confirmPassword"
            type="password"
            value={formData.confirmPassword}
            onChange={handleChange}
            placeholder="••••••••••••"
            error={errors.confirmPassword}
            leftIcon={<Lock className="w-4 h-4" />}
            required
          />
        </div>

        <Button
          type="submit"
          variant="primary"
          size="md"
          fullWidth
          isLoading={isLoading}
          rightIcon={<ArrowRight className="w-4 h-4" />}
          className="mt-4"
        >
          Create Faculty Account & Verify
        </Button>
      </form>

      <div className="mt-6 pt-5 border-t border-neutral-200 dark:border-neutral-800 text-center">
        <p className="text-xs text-neutral-500 dark:text-neutral-400">
          Already registered?{' '}
          <Link
            to="/login"
            className="text-indigo-600 dark:text-indigo-400 hover:text-indigo-700 dark:hover:text-indigo-300 font-semibold"
          >
            Sign In Here
          </Link>
        </p>
      </div>
    </Card>
  );
};
