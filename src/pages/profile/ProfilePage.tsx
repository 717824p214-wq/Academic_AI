import React, { useState, useRef } from 'react';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { Card, CardHeader } from '../../components/ui/Card';
import { Button } from '../../components/ui/Button';
import { Input } from '../../components/ui/Input';
import { Select } from '../../components/ui/Select';
import { ConfirmDialog } from '../../components/feedback/ConfirmDialog';
import { getInitials, formatDate } from '../../utils/formatters';
import { validateEmail } from '../../utils/validation';
import { PdfSourceInput, AttachedPdfSource } from '../../components/ui/PdfSourceInput';
import {
  User,
  Mail,
  Building,
  Briefcase,
  IdCard,
  Phone,
  ShieldCheck,
  Camera,
  Trash2,
  Edit2,
  Check,
  X,
  Lock,
  Calendar,
} from 'lucide-react';

export const ProfilePage: React.FC = () => {
  const { user, updateProfile, uploadAvatar, removeAvatar } = useAuth();
  const { success, error: toastError } = useToast();

  const [isEditing, setIsEditing] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [isRemoveAvatarOpen, setIsRemoveAvatarOpen] = useState(false);
  const [isRemovingAvatar, setIsRemovingAvatar] = useState(false);

  const fileInputRef = useRef<HTMLInputElement>(null);

  // Form state
  const [formData, setFormData] = useState({
    fullName: user?.fullName || '',
    contactEmail: user?.contactEmail || '',
    phone: user?.phone || '',
    department: user?.department || '',
    designation: user?.designation || '',
  });

  const [bio, setBio] = useState(
    () =>
      localStorage.getItem('edugen_faculty_bio') ||
      'Senior Academic Faculty specializing in Computer Science, Database Architectures, and Active Pedagogical Course Design.'
  );
  const [cvPdf, setCvPdf] = useState<AttachedPdfSource | null>(() => {
    try {
      const stored = localStorage.getItem('edugen_faculty_cv');
      return stored ? JSON.parse(stored) : null;
    } catch {
      return null;
    }
  });

  const [errors, setErrors] = useState<Record<string, string>>({});

  const designationOptions = [
    { value: 'Assistant Professor', label: 'Assistant Professor' },
    { value: 'Associate Professor', label: 'Associate Professor' },
    { value: 'Professor', label: 'Professor' },
    { value: 'Lecturer', label: 'Lecturer' },
    { value: 'Head of Department', label: 'Head of Department' },
    { value: 'Academic Coordinator', label: 'Academic Coordinator' },
    { value: 'Other', label: 'Other Faculty Designation' },
  ];

  const handleStartEdit = () => {
    setFormData({
      fullName: user?.fullName || '',
      contactEmail: user?.contactEmail || '',
      phone: user?.phone || '',
      department: user?.department || '',
      designation: user?.designation || '',
    });
    setErrors({});
    setIsEditing(true);
  };

  const handleCancelEdit = () => {
    setIsEditing(false);
    setErrors({});
  };

  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => {
    const { name, value } = e.target;
    setFormData(prev => ({ ...prev, [name]: value }));
    if (errors[name]) {
      setErrors(prev => {
        const next = { ...prev };
        delete next[name];
        return next;
      });
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    const newErrors: Record<string, string> = {};

    if (!formData.fullName.trim()) {
      newErrors.fullName = 'Full Name cannot be empty.';
    }

    if (formData.contactEmail && !validateEmail(formData.contactEmail)) {
      newErrors.contactEmail = 'Please provide a valid alternate email.';
    }

    if (!formData.department.trim()) {
      newErrors.department = 'Department is required.';
    }

    if (Object.keys(newErrors).length > 0) {
      setErrors(newErrors);
      return;
    }

    setIsSaving(true);
    try {
      await updateProfile(formData);
      localStorage.setItem('edugen_faculty_bio', bio);
      if (cvPdf) {
        localStorage.setItem('edugen_faculty_cv', JSON.stringify(cvPdf));
      } else {
        localStorage.removeItem('edugen_faculty_cv');
      }
      setIsEditing(false);
      success('Faculty profile updated successfully.', 'Changes Saved');
    } catch (err: any) {
      toastError(err.message || 'Failed to update profile.', 'Error');
    } finally {
      setIsSaving(false);
    }
  };

  // Avatar upload
  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (!file.type.startsWith('image/')) {
      toastError('Please select a valid image file (JPG, PNG, WebP).', 'Invalid File');
      return;
    }

    if (file.size > 5 * 1024 * 1024) {
      toastError('Image size exceeds 5MB limit.', 'File Too Large');
      return;
    }

    try {
      await uploadAvatar(file);
      success('Profile photo updated successfully.', 'Photo Changed');
    } catch (err: any) {
      toastError(err.message || 'Failed to update photo.', 'Upload Error');
    } finally {
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const handleConfirmRemoveAvatar = async () => {
    setIsRemovingAvatar(true);
    try {
      await removeAvatar();
      setIsRemoveAvatarOpen(false);
      success('Profile photo removed. Fallback initials restored.', 'Photo Removed');
    } catch (err: any) {
      toastError(err.message || 'Failed to remove photo.', 'Error');
    } finally {
      setIsRemovingAvatar(false);
    }
  };

  return (
    <div className="space-y-6 max-w-5xl mx-auto animate-in fade-in duration-200">
      {/* Profile Overview Card */}
      <Card padding="lg">
        <div className="flex flex-col md:flex-row items-start md:items-center justify-between gap-6 pb-6 border-b border-neutral-100 dark:border-neutral-800">
          <div className="flex flex-col sm:flex-row items-center gap-5 text-center sm:text-left">
            {/* Avatar Slot */}
            <div className="relative group">
              {user?.avatar ? (
                <img
                  src={user.avatar}
                  alt={user.fullName}
                  referrerPolicy="no-referrer"
                  className="w-24 h-24 sm:w-28 sm:h-28 rounded-full object-cover border-2 border-indigo-200 dark:border-neutral-700 shadow-sm"
                />
              ) : (
                <div className="w-24 h-24 sm:w-28 sm:h-28 rounded-full bg-indigo-100 text-indigo-700 dark:bg-indigo-950 dark:text-indigo-300 font-bold flex items-center justify-center text-3xl border-2 border-indigo-200 dark:border-indigo-800">
                  {getInitials(user?.fullName || '')}
                </div>
              )}

              {/* Hidden File Input */}
              <input
                ref={fileInputRef}
                type="file"
                accept="image/*"
                onChange={handleFileChange}
                className="hidden"
                aria-label="Upload faculty photo"
              />
            </div>

            {/* Basic Info */}
            <div className="space-y-1">
              <div className="flex items-center justify-center sm:justify-start gap-2">
                <h2 className="text-xl sm:text-2xl font-bold tracking-tight text-neutral-900 dark:text-neutral-100">
                  {user?.fullName}
                </h2>
                <span className="text-xs font-semibold text-emerald-600 dark:text-emerald-400 flex items-center gap-1 bg-emerald-50 dark:bg-emerald-950/60 px-2 py-0.5 rounded-full border border-emerald-200 dark:border-emerald-800">
                  <ShieldCheck className="w-3.5 h-3.5" /> Verified
                </span>
              </div>
              <p className="text-sm font-medium text-neutral-600 dark:text-neutral-300">
                {user?.designation} · {user?.department}
              </p>
              <p className="text-xs text-neutral-500 dark:text-neutral-400">
                {user?.institutionName}
              </p>
              <div className="pt-2 flex flex-wrap items-center justify-center sm:justify-start gap-2">
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => fileInputRef.current?.click()}
                  leftIcon={<Camera className="w-3.5 h-3.5" />}
                >
                  Change Photo
                </Button>
                {user?.avatar && (
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => setIsRemoveAvatarOpen(true)}
                    className="text-red-600 hover:text-red-700 dark:text-red-400"
                    leftIcon={<Trash2 className="w-3.5 h-3.5" />}
                  >
                    Remove Photo
                  </Button>
                )}
              </div>
            </div>
          </div>

          {/* Edit Mode Toggle Button */}
          {!isEditing && (
            <Button
              variant="primary"
              size="sm"
              onClick={handleStartEdit}
              leftIcon={<Edit2 className="w-3.5 h-3.5" />}
            >
              Edit Profile
            </Button>
          )}
        </div>

        {/* Form or Read View */}
        {isEditing ? (
          <form onSubmit={handleSave} className="mt-6 space-y-6">
            <div className="space-y-4">
              <h3 className="text-sm font-bold uppercase tracking-wider text-neutral-500 dark:text-neutral-400">
                Personal & Contact Details
              </h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <Input
                  label="Full Faculty Name"
                  name="fullName"
                  value={formData.fullName}
                  onChange={handleInputChange}
                  error={errors.fullName}
                  leftIcon={<User className="w-4 h-4" />}
                  required
                />
                <Input
                  label="Contact Phone Number"
                  name="phone"
                  value={formData.phone}
                  onChange={handleInputChange}
                  leftIcon={<Phone className="w-4 h-4" />}
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <Input
                  label="Personal / Alternate Email"
                  name="contactEmail"
                  type="email"
                  value={formData.contactEmail}
                  onChange={handleInputChange}
                  error={errors.contactEmail}
                  leftIcon={<Mail className="w-4 h-4" />}
                />
                <div className="space-y-1.5">
                  <Input
                    label="Institutional Email (Protected)"
                    value={user?.institutionalEmail}
                    disabled
                    helperText="Institutional email is bound to university accreditation"
                    leftIcon={<Lock className="w-4 h-4 text-neutral-400" />}
                  />
                </div>
              </div>
            </div>

            <div className="space-y-4 pt-4 border-t border-neutral-100 dark:border-neutral-800">
              <h3 className="text-sm font-bold uppercase tracking-wider text-neutral-500 dark:text-neutral-400">
                Academic Affiliation
              </h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <Select
                  label="Academic Designation"
                  name="designation"
                  value={formData.designation}
                  onChange={handleInputChange}
                  options={designationOptions}
                  required
                />
                <Input
                  label="Department"
                  name="department"
                  value={formData.department}
                  onChange={handleInputChange}
                  error={errors.department}
                  leftIcon={<Building className="w-4 h-4" />}
                  required
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <Input
                  label="Institution"
                  value={user?.institutionName}
                  disabled
                  leftIcon={<Building className="w-4 h-4 text-neutral-400" />}
                />
                <Input
                  label="Faculty ID (Protected)"
                  value={user?.facultyId}
                  disabled
                  helperText="Official university employee / faculty identifier"
                  leftIcon={<Lock className="w-4 h-4 text-neutral-400" />}
                />
              </div>
            </div>

            {/* Optional Faculty Bio & CV Source (Section 19) */}
            <div className="space-y-4 pt-4 border-t border-neutral-100 dark:border-neutral-800">
              <PdfSourceInput
                label="Faculty Academic Bio & Curriculum Vitae (CV)"
                textValue={bio}
                onTextChange={setBio}
                pdfFile={cvPdf}
                onPdfChange={setCvPdf}
                rows={3}
                placeholder="Enter academic biography, research areas, and publications summary..."
                helperText="Optional faculty profile: provide bio text, upload CV PDF, or both."
              />
            </div>

            {/* Actions */}
            <div className="flex items-center justify-end gap-3 pt-4 border-t border-neutral-100 dark:border-neutral-800">
              <Button
                variant="outline"
                size="sm"
                onClick={handleCancelEdit}
                disabled={isSaving}
                leftIcon={<X className="w-3.5 h-3.5" />}
              >
                Cancel
              </Button>
              <Button
                type="submit"
                variant="primary"
                size="sm"
                isLoading={isSaving}
                leftIcon={<Check className="w-3.5 h-3.5" />}
              >
                Save Changes
              </Button>
            </div>
          </form>
        ) : (
          <div className="mt-6 grid grid-cols-1 md:grid-cols-2 gap-6">
            {/* Personal Information */}
            <div className="space-y-4">
              <h3 className="text-xs font-bold uppercase tracking-wider text-neutral-400 dark:text-neutral-500">
                Personal Information
              </h3>
              <div className="space-y-3 bg-neutral-50/70 dark:bg-neutral-800/40 p-4 rounded-xl border border-neutral-200/60 dark:border-neutral-800 text-xs">
                <div>
                  <span className="text-neutral-500 dark:text-neutral-400 block mb-0.5">Full Legal Name</span>
                  <span className="font-semibold text-neutral-900 dark:text-neutral-100 text-sm">
                    {user?.fullName}
                  </span>
                </div>
                <div>
                  <span className="text-neutral-500 dark:text-neutral-400 block mb-0.5">Institutional Email</span>
                  <span className="font-mono text-neutral-800 dark:text-neutral-200">
                    {user?.institutionalEmail}
                  </span>
                </div>
                <div>
                  <span className="text-neutral-500 dark:text-neutral-400 block mb-0.5">Alternate Contact Email</span>
                  <span className="text-neutral-800 dark:text-neutral-200">
                    {user?.contactEmail || 'Not specified'}
                  </span>
                </div>
                <div>
                  <span className="text-neutral-500 dark:text-neutral-400 block mb-0.5">Phone Number</span>
                  <span className="font-mono text-neutral-800 dark:text-neutral-200">
                    {user?.phone || 'Not specified'}
                  </span>
                </div>
              </div>
            </div>

            {/* Professional Information */}
            <div className="space-y-4">
              <h3 className="text-xs font-bold uppercase tracking-wider text-neutral-400 dark:text-neutral-500">
                Academic & Accreditation
              </h3>
              <div className="space-y-3 bg-neutral-50/70 dark:bg-neutral-800/40 p-4 rounded-xl border border-neutral-200/60 dark:border-neutral-800 text-xs">
                <div>
                  <span className="text-neutral-500 dark:text-neutral-400 block mb-0.5">Institution</span>
                  <span className="font-semibold text-neutral-900 dark:text-neutral-100">
                    {user?.institutionName}
                  </span>
                </div>
                <div>
                  <span className="text-neutral-500 dark:text-neutral-400 block mb-0.5">Department</span>
                  <span className="text-neutral-800 dark:text-neutral-200">
                    {user?.department}
                  </span>
                </div>
                <div>
                  <span className="text-neutral-500 dark:text-neutral-400 block mb-0.5">Designation</span>
                  <span className="text-neutral-800 dark:text-neutral-200">
                    {user?.designation}
                  </span>
                </div>
                <div>
                  <span className="text-neutral-500 dark:text-neutral-400 block mb-0.5">Faculty ID</span>
                  <span className="font-mono font-semibold text-indigo-700 dark:text-indigo-400">
                    {user?.facultyId}
                  </span>
                </div>
                <div className="pt-2 border-t border-neutral-200/60 dark:border-neutral-700 flex items-center justify-between">
                  <span className="text-neutral-500 dark:text-neutral-400">Accreditation Verified</span>
                  <span className="font-mono text-neutral-700 dark:text-neutral-300">
                    {formatDate(user?.verifiedAt || user?.createdAt)}
                  </span>
                </div>
              </div>
            </div>

            {/* Academic Bio & CV Section (Section 19) */}
            <div className="mt-6 pt-6 border-t border-neutral-100 dark:border-neutral-800 space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-xs font-bold uppercase tracking-wider text-neutral-400 dark:text-neutral-500">
                  Academic Bio & Curriculum Vitae (CV)
                </h3>
                <span className="text-[11px] text-neutral-400">Accreditation Profile</span>
              </div>

              <div className="p-4 rounded-xl bg-neutral-50/70 dark:bg-neutral-800/40 border border-neutral-200/60 dark:border-neutral-800 space-y-3 text-xs">
                <p className="text-neutral-700 dark:text-neutral-300 leading-relaxed whitespace-pre-line">
                  {bio || 'No faculty bio provided yet.'}
                </p>

                {cvPdf ? (
                  <div className="flex items-center justify-between p-2.5 rounded-lg border border-indigo-200 dark:border-indigo-900/60 bg-white dark:bg-neutral-900 text-xs">
                    <div className="flex items-center gap-2">
                      <span className="p-1 rounded bg-red-100 dark:bg-red-950/60 text-red-600 font-bold text-[10px]">
                        PDF
                      </span>
                      <span className="font-semibold text-neutral-800 dark:text-neutral-200">
                        {cvPdf.name}
                      </span>
                      <span className="text-neutral-400 font-mono">({cvPdf.size})</span>
                    </div>
                    <span className="text-[10px] text-emerald-600 font-semibold bg-emerald-50 dark:bg-emerald-950/60 px-2 py-0.5 rounded-full border border-emerald-200 dark:border-emerald-800">
                      CV Attached
                    </span>
                  </div>
                ) : (
                  <span className="text-[11px] text-neutral-400 italic block">
                    No official CV PDF attached. Click Edit Profile to upload your curriculum vitae.
                  </span>
                )}
              </div>
            </div>
          </div>
        )}
      </Card>

      {/* Remove Avatar Confirmation Modal */}
      <ConfirmDialog
        isOpen={isRemoveAvatarOpen}
        onClose={() => setIsRemoveAvatarOpen(false)}
        onConfirm={handleConfirmRemoveAvatar}
        title="Remove Faculty Profile Photo?"
        message="Are you sure you want to remove your custom photo? Your profile will display your initials avatar until you upload a new photo."
        confirmLabel="Remove Photo"
        cancelLabel="Keep Photo"
        variant="danger"
        isLoading={isRemovingAvatar}
      />
    </div>
  );
};
