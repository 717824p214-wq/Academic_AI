import React, { useState, useEffect, useMemo } from 'react';
import { useNavigate, useParams, Link } from 'react-router-dom';
import { useCourses } from '../../context/CourseContext';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { Card, CardHeader } from '../../components/ui/Card';
import { Button } from '../../components/ui/Button';
import { Input } from '../../components/ui/Input';
import { Select } from '../../components/ui/Select';
import { ConfirmDialog } from '../../components/feedback/ConfirmDialog';
import { Course } from '../../types/course';
import { PdfSourceInput, AttachedPdfSource } from '../../components/ui/PdfSourceInput';
import {
  BookOpen,
  ArrowLeft,
  Save,
  Check,
  X,
  Layers,
  FileText,
  AlertCircle,
  FolderOpen,
} from 'lucide-react';

export const CourseFormPage: React.FC = () => {
  const navigate = useNavigate();
  const { courseId } = useParams<{ courseId: string }>();
  const isEditing = Boolean(courseId);

  const { courses, createCourse, updateCourse, getCourseById } = useCourses();
  const { user } = useAuth();
  const { success, error: toastError } = useToast();

  const [syllabusPdf, setSyllabusPdf] = useState<AttachedPdfSource | null>(null);
  const [descriptionPdf, setDescriptionPdf] = useState<AttachedPdfSource | null>(null);

  const [formData, setFormData] = useState({
    courseCode: '',
    title: '',
    department: user?.department || 'Computer Science & Engineering',
    program: 'B.Tech Computer Science',
    semester: 5,
    academicYear: '2025-2026',
    credits: 4,
    description: '',
    syllabus: '',
  });

  const [initialData, setInitialData] = useState(formData);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [showUnsavedModal, setShowUnsavedModal] = useState(false);
  const [pendingNavigationPath, setPendingNavigationPath] = useState<string | null>(null);

  // Load existing course if editing
  useEffect(() => {
    if (isEditing && courseId) {
      const existing = getCourseById(courseId);
      if (existing) {
        const loaded = {
          courseCode: existing.courseCode,
          title: existing.title,
          department: existing.department,
          program: existing.program || 'B.Tech Computer Science',
          semester: Number(existing.semester) || 1,
          academicYear: existing.academicYear || '2025-2026',
          credits: existing.credits || 3,
          description: existing.description || '',
          syllabus: existing.syllabus || '',
        };
        setFormData(loaded);
        setInitialData(loaded);
      } else {
        toastError('Course not found.', 'Error');
        navigate('/courses');
      }
    }
  }, [isEditing, courseId, getCourseById, navigate, toastError]);

  // Is form dirty?
  const isDirty = useMemo(() => {
    return JSON.stringify(formData) !== JSON.stringify(initialData);
  }, [formData, initialData]);

  const handleChange = (
    e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>
  ) => {
    const { name, value } = e.target;
    setFormData(prev => ({
      ...prev,
      [name]: name === 'semester' || name === 'credits' ? Number(value) : value,
    }));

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

    if (!formData.courseCode.trim()) {
      newErrors.courseCode = 'Course code is required (e.g. CS301).';
    } else {
      // Check duplicate code
      const upperCode = formData.courseCode.trim().toUpperCase();
      const duplicate = courses.find(
        c =>
          c.courseCode.toUpperCase() === upperCode &&
          (!isEditing || c.id !== courseId)
      );
      if (duplicate) {
        newErrors.courseCode = `Course code "${upperCode}" already exists in your curriculum.`;
      }
    }

    if (!formData.title.trim()) {
      newErrors.title = 'Course title cannot be blank.';
    }

    if (!formData.department.trim()) {
      newErrors.department = 'Academic department is required.';
    }

    if (!formData.semester || formData.semester < 1 || formData.semester > 8) {
      newErrors.semester = 'Semester must be a valid number between 1 and 8.';
    }

    if (!formData.credits || formData.credits <= 0) {
      newErrors.credits = 'Credits must be a positive integer.';
    }

    setErrors(newErrors);
    return Object.keys(newErrors).length === 0;
  };

  const handleSave = async (andOpen: boolean = false) => {
    if (!validate()) return;

    setIsSubmitting(true);
    try {
      let targetId = courseId;

      if (isEditing && courseId) {
        await updateCourse(courseId, {
          courseCode: formData.courseCode.trim().toUpperCase(),
          title: formData.title.trim(),
          department: formData.department.trim(),
          program: formData.program.trim(),
          semester: formData.semester,
          academicYear: formData.academicYear.trim(),
          credits: formData.credits,
          description: formData.description.trim(),
          syllabus: formData.syllabus.trim(),
        });
        success(`Course "${formData.courseCode}" updated successfully.`, 'Changes Saved');
      } else {
        const created = await createCourse({
          facultyId: user?.id || 'fac-ananya-01',
          courseCode: formData.courseCode.trim().toUpperCase(),
          title: formData.title.trim(),
          department: formData.department.trim(),
          program: formData.program.trim(),
          semester: formData.semester,
          academicYear: formData.academicYear.trim(),
          credits: formData.credits,
          description: formData.description.trim(),
          syllabus: formData.syllabus.trim(),
          units: [],
          courseOutcomes: [],
          references: [],
          customResources: [],
          status: 'active',
        });
        targetId = created.id;
        success(`Course "${created.courseCode}" created successfully.`, 'Course Created');
      }

      setInitialData(formData); // reset dirty flag

      if (andOpen && targetId) {
        navigate(`/courses/${targetId}`);
      } else {
        navigate('/courses');
      }
    } catch (err: any) {
      toastError(err.message || 'Failed to save course.', 'Error');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleCancel = () => {
    if (isDirty) {
      setPendingNavigationPath(isEditing ? `/courses/${courseId}` : '/courses');
      setShowUnsavedModal(true);
    } else {
      navigate(isEditing ? `/courses/${courseId}` : '/courses');
    }
  };

  const handleConfirmLeave = () => {
    setShowUnsavedModal(false);
    if (pendingNavigationPath) {
      navigate(pendingNavigationPath);
    }
  };

  const semesterOptions = Array.from({ length: 8 }, (_, i) => ({
    value: String(i + 1),
    label: `Semester ${i + 1}`,
  }));

  return (
    <div className="max-w-4xl mx-auto space-y-6 animate-in fade-in duration-200">
      {/* Header bar */}
      <div className="flex items-center justify-between gap-4 pb-2 border-b border-neutral-200/80 dark:border-neutral-800">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={handleCancel}
            className="p-1.5 rounded-lg border border-neutral-300 dark:border-neutral-700 hover:bg-neutral-100 dark:hover:bg-neutral-800 transition-colors"
            title="Back"
          >
            <ArrowLeft className="w-4 h-4 text-neutral-600 dark:text-neutral-300" />
          </button>
          <div>
            <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-neutral-900 dark:text-neutral-100">
              {isEditing ? `Edit Course: ${formData.courseCode || 'Course'}` : 'Add New Academic Course'}
            </h1>
            <p className="mt-0.5 text-xs text-neutral-500 dark:text-neutral-400">
              {isEditing
                ? 'Update curriculum parameters, department affiliations, and syllabus outlines.'
                : 'Define core course attributes, credit weighting, and initial syllabus framework.'}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <Button variant="outline" size="sm" onClick={handleCancel}>
            Cancel
          </Button>
          <Button
            variant="primary"
            size="sm"
            onClick={() => handleSave(false)}
            isLoading={isSubmitting}
            leftIcon={<Save className="w-4 h-4" />}
          >
            {isEditing ? 'Save Changes' : 'Save Course'}
          </Button>
        </div>
      </div>

      {/* Main Form */}
      <Card padding="lg" className="space-y-6">
        {/* Section 1: Basic Information */}
        <div className="space-y-4">
          <div className="flex items-center gap-2 text-indigo-600 dark:text-indigo-400 border-b border-neutral-100 dark:border-neutral-800 pb-2">
            <BookOpen className="w-4 h-4" />
            <h2 className="text-xs font-bold uppercase tracking-wider">
              1. Basic Information
            </h2>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <Input
              label="Course Code"
              name="courseCode"
              value={formData.courseCode}
              onChange={handleChange}
              placeholder="e.g. CS301"
              error={errors.courseCode}
              helperText="Institutional curriculum code"
              required
            />

            <div className="sm:col-span-2">
              <Input
                label="Course Title"
                name="title"
                value={formData.title}
                onChange={handleChange}
                placeholder="e.g. Database Management Systems"
                error={errors.title}
                required
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <Input
              label="Academic Department"
              name="department"
              value={formData.department}
              onChange={handleChange}
              placeholder="e.g. Computer Science & Engineering"
              error={errors.department}
              required
            />

            <Input
              label="Academic Program"
              name="program"
              value={formData.program}
              onChange={handleChange}
              placeholder="e.g. B.Tech Computer Science"
              helperText="Degree or specialization track"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <Select
              label="Semester"
              name="semester"
              value={String(formData.semester)}
              onChange={handleChange}
              options={semesterOptions}
              error={errors.semester}
              required
            />

            <Input
              label="Academic Year"
              name="academicYear"
              value={formData.academicYear}
              onChange={handleChange}
              placeholder="e.g. 2025-2026"
            />

            <Input
              label="Credits"
              name="credits"
              type="number"
              min="1"
              max="12"
              value={String(formData.credits)}
              onChange={handleChange}
              error={errors.credits}
              helperText="Academic credit weighting"
              required
            />
          </div>

          <div>
            <PdfSourceInput
              label="Course Description & Objectives"
              textValue={formData.description}
              onTextChange={val => setFormData(prev => ({ ...prev, description: val }))}
              pdfFile={descriptionPdf}
              onPdfChange={setDescriptionPdf}
              rows={3}
              placeholder="Provide a concise summary of the course scope, prerequisites, and learning intentions..."
              helperText="Optional academic source: provide text, upload an existing syllabus/description PDF, or both."
            />
          </div>
        </div>

        {/* Section 2: Academic Information & Syllabus */}
        <div className="space-y-4 pt-4 border-t border-neutral-100 dark:border-neutral-800">
          <div className="flex items-center gap-2 text-indigo-600 dark:text-indigo-400 border-b border-neutral-100 dark:border-neutral-800 pb-2">
            <FileText className="w-4 h-4" />
            <h2 className="text-xs font-bold uppercase tracking-wider">
              2. Academic Syllabus Outline & Curriculum Reference
            </h2>
          </div>

          <div>
            <PdfSourceInput
              label="Detailed Syllabus Content & Units"
              textValue={formData.syllabus}
              onTextChange={val => setFormData(prev => ({ ...prev, syllabus: val }))}
              pdfFile={syllabusPdf}
              onPdfChange={setSyllabusPdf}
              rows={6}
              placeholder="Module 1: Introduction & Foundations...&#10;Module 2: Theoretical Principles...&#10;Module 3: Practical Applications..."
              helperText="Text OR PDF accepted: Paste syllabus outlines or attach official university curriculum PDF."
            />
          </div>
        </div>

        {/* Form Action Buttons Bar (Section 23) */}
        <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3 pt-6 border-t border-neutral-100 dark:border-neutral-800">
          <Button variant="outline" size="md" onClick={handleCancel}>
            Cancel
          </Button>

          <div className="flex items-center gap-3">
            <Button
              variant="outline"
              size="md"
              onClick={() => handleSave(true)}
              isLoading={isSubmitting}
              leftIcon={<FolderOpen className="w-4 h-4" />}
            >
              Save & Open Course
            </Button>

            <Button
              variant="primary"
              size="md"
              onClick={() => handleSave(false)}
              isLoading={isSubmitting}
              leftIcon={<Save className="w-4 h-4" />}
            >
              {isEditing ? 'Save Changes' : 'Save Course'}
            </Button>
          </div>
        </div>
      </Card>

      {/* Unsaved Changes Confirmation Dialog (Section 56) */}
      <ConfirmDialog
        isOpen={showUnsavedModal}
        onClose={() => setShowUnsavedModal(false)}
        onConfirm={handleConfirmLeave}
        title="Unsaved Changes"
        message="You have unsaved changes in this course form. Are you sure you want to discard your edits and leave?"
        confirmLabel="Leave"
        cancelLabel="Stay"
        variant="warning"
      />
    </div>
  );
};
