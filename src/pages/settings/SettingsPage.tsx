import React, { useState } from 'react';
import { useSettings } from '../../context/SettingsContext';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { Card, CardHeader } from '../../components/ui/Card';
import { Button } from '../../components/ui/Button';
import { Input } from '../../components/ui/Input';
import { Select } from '../../components/ui/Select';
import { ConfirmDialog } from '../../components/feedback/ConfirmDialog';
import { authService } from '../../services/authService';
import { ThemeMode, ContentDifficulty, ContentLanguage, QuestionStyle } from '../../types/settings';
import {
  Sun,
  Moon,
  Laptop,
  Bell,
  Sliders,
  Shield,
  Lock,
  RotateCcw,
  Check,
  AlertCircle,
  Eye,
  LogOut,
} from 'lucide-react';

export const SettingsPage: React.FC = () => {
  const { settings, updateSettings, resetSettings, setTheme } = useSettings();
  const { user, logout } = useAuth();
  const { success, error: toastError } = useToast();

  // Tab navigation
  const [activeTab, setActiveTab] = useState<'appearance' | 'notifications' | 'academic' | 'account'>('appearance');

  // Change Password state
  const [passwordForm, setPasswordForm] = useState({
    currentPassword: '',
    newPassword: '',
    confirmPassword: '',
  });
  const [passwordError, setPasswordError] = useState('');
  const [isChangingPassword, setIsChangingPassword] = useState(false);

  // Modals state
  const [isResetConfirmOpen, setIsResetConfirmOpen] = useState(false);
  const [isResetting, setIsResetting] = useState(false);
  const [isLogoutConfirmOpen, setIsLogoutConfirmOpen] = useState(false);

  // Toggle notification handler
  const handleToggleNotification = async (key: keyof typeof settings.notifications) => {
    const updated = {
      ...settings.notifications,
      [key]: !settings.notifications[key],
    };
    try {
      await updateSettings({ notifications: updated });
      success('Notification preferences updated.', 'Saved');
    } catch {
      toastError('Failed to save notification preferences.', 'Error');
    }
  };

  // Academic preference handler
  const handleAcademicChange = async (key: keyof typeof settings.academic, value: any) => {
    const updated = {
      ...settings.academic,
      [key]: value,
    };
    try {
      await updateSettings({ academic: updated });
      success('Academic preferences updated.', 'Saved');
    } catch {
      toastError('Failed to update academic preferences.', 'Error');
    }
  };

  // Change password submission
  const handlePasswordSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setPasswordError('');

    if (!passwordForm.currentPassword) {
      setPasswordError('Current password is required.');
      return;
    }
    if (passwordForm.newPassword.length < 8) {
      setPasswordError('New password must be at least 8 characters.');
      return;
    }
    if (passwordForm.newPassword !== passwordForm.confirmPassword) {
      setPasswordError('New passwords do not match.');
      return;
    }

    setIsChangingPassword(true);
    try {
      await authService.changePassword(user?.id || 'fac-01', passwordForm);
      setPasswordForm({ currentPassword: '', newPassword: '', confirmPassword: '' });
      success('Password changed successfully. (Frontend simulation)', 'Password Updated');
    } catch (err: any) {
      setPasswordError(err.message || 'Failed to update password.');
      toastError(err.message || 'Password update failed.', 'Error');
    } finally {
      setIsChangingPassword(false);
    }
  };

  // Reset settings
  const handleConfirmReset = async () => {
    setIsResetting(true);
    try {
      await resetSettings();
      setIsResetConfirmOpen(false);
      success('Settings reset to platform defaults.', 'Reset Complete');
    } catch {
      toastError('Failed to reset settings.', 'Error');
    } finally {
      setIsResetting(false);
    }
  };

  return (
    <div className="space-y-6 max-w-5xl mx-auto animate-in fade-in duration-200">
      {/* Settings Navigation Tabs */}
      <div className="flex items-center gap-1 p-1 bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded-xl overflow-x-auto">
        <button
          type="button"
          onClick={() => setActiveTab('appearance')}
          className={`flex items-center gap-2 px-3.5 py-2 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap ${
            activeTab === 'appearance'
              ? 'bg-neutral-100 dark:bg-neutral-800 text-neutral-900 dark:text-neutral-100'
              : 'text-neutral-500 hover:text-neutral-800 dark:text-neutral-400 dark:hover:text-neutral-200'
          }`}
        >
          <Sun className="w-3.5 h-3.5" />
          <span>Appearance</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('notifications')}
          className={`flex items-center gap-2 px-3.5 py-2 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap ${
            activeTab === 'notifications'
              ? 'bg-neutral-100 dark:bg-neutral-800 text-neutral-900 dark:text-neutral-100'
              : 'text-neutral-500 hover:text-neutral-800 dark:text-neutral-400 dark:hover:text-neutral-200'
          }`}
        >
          <Bell className="w-3.5 h-3.5" />
          <span>Notifications</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('academic')}
          className={`flex items-center gap-2 px-3.5 py-2 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap ${
            activeTab === 'academic'
              ? 'bg-neutral-100 dark:bg-neutral-800 text-neutral-900 dark:text-neutral-100'
              : 'text-neutral-500 hover:text-neutral-800 dark:text-neutral-400 dark:hover:text-neutral-200'
          }`}
        >
          <Sliders className="w-3.5 h-3.5" />
          <span>Academic Preferences</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('account')}
          className={`flex items-center gap-2 px-3.5 py-2 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap ${
            activeTab === 'account'
              ? 'bg-neutral-100 dark:bg-neutral-800 text-neutral-900 dark:text-neutral-100'
              : 'text-neutral-500 hover:text-neutral-800 dark:text-neutral-400 dark:hover:text-neutral-200'
          }`}
        >
          <Shield className="w-3.5 h-3.5" />
          <span>Security & Account</span>
        </button>
      </div>

      {/* Tab 1: Appearance */}
      {activeTab === 'appearance' && (
        <Card padding="lg">
          <CardHeader
            title="Appearance & Interface Theme"
            description="Customize the visual presentation of EduGen Faculty platform."
          />

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 mt-6">
            <button
              type="button"
              onClick={() => setTheme('light')}
              className={`p-4 rounded-xl border text-left transition-all ${
                settings.theme === 'light'
                  ? 'border-indigo-600 ring-2 ring-indigo-500/20 bg-indigo-50/40 dark:bg-indigo-950/20'
                  : 'border-neutral-200 dark:border-neutral-800 hover:border-neutral-300 dark:hover:border-neutral-700 bg-white dark:bg-neutral-900'
              }`}
            >
              <div className="flex items-center justify-between mb-3">
                <div className="p-2 rounded-lg bg-amber-50 dark:bg-neutral-800 text-amber-600 dark:text-amber-400">
                  <Sun className="w-5 h-5" />
                </div>
                {settings.theme === 'light' && (
                  <Check className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
                )}
              </div>
              <h4 className="text-sm font-semibold text-neutral-900 dark:text-neutral-100">
                Light Mode
              </h4>
              <p className="mt-1 text-xs text-neutral-500 dark:text-neutral-400">
                Clean academic white surfaces with neutral high-contrast typography.
              </p>
            </button>

            <button
              type="button"
              onClick={() => setTheme('dark')}
              className={`p-4 rounded-xl border text-left transition-all ${
                settings.theme === 'dark'
                  ? 'border-indigo-600 ring-2 ring-indigo-500/20 bg-indigo-50/40 dark:bg-indigo-950/20'
                  : 'border-neutral-200 dark:border-neutral-800 hover:border-neutral-300 dark:hover:border-neutral-700 bg-white dark:bg-neutral-900'
              }`}
            >
              <div className="flex items-center justify-between mb-3">
                <div className="p-2 rounded-lg bg-indigo-50 dark:bg-neutral-800 text-indigo-600 dark:text-indigo-400">
                  <Moon className="w-5 h-5" />
                </div>
                {settings.theme === 'dark' && (
                  <Check className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
                )}
              </div>
              <h4 className="text-sm font-semibold text-neutral-900 dark:text-neutral-100">
                Dark Mode
              </h4>
              <p className="mt-1 text-xs text-neutral-500 dark:text-neutral-400">
                Deep slate theme engineered for reduced eye strain during late-night grading.
              </p>
            </button>

            <button
              type="button"
              onClick={() => setTheme('system')}
              className={`p-4 rounded-xl border text-left transition-all ${
                settings.theme === 'system'
                  ? 'border-indigo-600 ring-2 ring-indigo-500/20 bg-indigo-50/40 dark:bg-indigo-950/20'
                  : 'border-neutral-200 dark:border-neutral-800 hover:border-neutral-300 dark:hover:border-neutral-700 bg-white dark:bg-neutral-900'
              }`}
            >
              <div className="flex items-center justify-between mb-3">
                <div className="p-2 rounded-lg bg-neutral-100 dark:bg-neutral-800 text-neutral-600 dark:text-neutral-300">
                  <Laptop className="w-5 h-5" />
                </div>
                {settings.theme === 'system' && (
                  <Check className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
                )}
              </div>
              <h4 className="text-sm font-semibold text-neutral-900 dark:text-neutral-100">
                System Default
              </h4>
              <p className="mt-1 text-xs text-neutral-500 dark:text-neutral-400">
                Automatically matches your operating system theme settings.
              </p>
            </button>
          </div>
        </Card>
      )}

      {/* Tab 2: Notifications */}
      {activeTab === 'notifications' && (
        <Card padding="lg">
          <CardHeader
            title="Notification Channels & Alerts"
            description="Control when and how you receive alerts regarding assessments, syllabus sync, and system notices."
          />

          <div className="divide-y divide-neutral-100 dark:divide-neutral-800/80 mt-4">
            <div className="py-4 flex items-center justify-between gap-4">
              <div>
                <h4 className="text-sm font-semibold text-neutral-900 dark:text-neutral-100">
                  Institutional Email Alerts
                </h4>
                <p className="text-xs text-neutral-500 dark:text-neutral-400 mt-0.5">
                  Receive email summaries for completed question bank batches and course exports.
                </p>
              </div>
              <input
                type="checkbox"
                checked={settings.notifications.emailNotifications}
                onChange={() => handleToggleNotification('emailNotifications')}
                className="w-5 h-5 rounded text-indigo-600 focus:ring-indigo-500 border-neutral-300 dark:border-neutral-700 dark:bg-neutral-800 cursor-pointer"
              />
            </div>

            <div className="py-4 flex items-center justify-between gap-4">
              <div>
                <h4 className="text-sm font-semibold text-neutral-900 dark:text-neutral-100">
                  Content Generation Notifications
                </h4>
                <p className="text-xs text-neutral-500 dark:text-neutral-400 mt-0.5">
                  Alerts when AI question generation or syllabus unit drafting completes.
                </p>
              </div>
              <input
                type="checkbox"
                checked={settings.notifications.contentGenerationNotifications}
                onChange={() => handleToggleNotification('contentGenerationNotifications')}
                className="w-5 h-5 rounded text-indigo-600 focus:ring-indigo-500 border-neutral-300 dark:border-neutral-700 dark:bg-neutral-800 cursor-pointer"
              />
            </div>

            <div className="py-4 flex items-center justify-between gap-4">
              <div>
                <h4 className="text-sm font-semibold text-neutral-900 dark:text-neutral-100">
                  Assessment Schedule Notifications
                </h4>
                <p className="text-xs text-neutral-500 dark:text-neutral-400 mt-0.5">
                  Reminders for mid-term exam paper deadlines and rubric submissions.
                </p>
              </div>
              <input
                type="checkbox"
                checked={settings.notifications.assessmentNotifications}
                onChange={() => handleToggleNotification('assessmentNotifications')}
                className="w-5 h-5 rounded text-indigo-600 focus:ring-indigo-500 border-neutral-300 dark:border-neutral-700 dark:bg-neutral-800 cursor-pointer"
              />
            </div>

            <div className="py-4 flex items-center justify-between gap-4">
              <div>
                <h4 className="text-sm font-semibold text-neutral-900 dark:text-neutral-100">
                  Accreditation & System Updates
                </h4>
                <p className="text-xs text-neutral-500 dark:text-neutral-400 mt-0.5">
                  Critical institutional compliance, security advisories, and platform releases.
                </p>
              </div>
              <input
                type="checkbox"
                checked={settings.notifications.systemNotifications}
                onChange={() => handleToggleNotification('systemNotifications')}
                className="w-5 h-5 rounded text-indigo-600 focus:ring-indigo-500 border-neutral-300 dark:border-neutral-700 dark:bg-neutral-800 cursor-pointer"
              />
            </div>
          </div>
        </Card>
      )}

      {/* Tab 3: Academic Preferences */}
      {activeTab === 'academic' && (
        <Card padding="lg">
          <CardHeader
            title="Academic & Generation Defaults"
            description="Configure the default parameters used when generating questions, Bloom outcome mapping, and assessment papers."
          />

          <div className="space-y-5 mt-6">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <Select
                label="Default Difficulty Level"
                value={settings.academic.defaultDifficulty}
                onChange={e => handleAcademicChange('defaultDifficulty', e.target.value as ContentDifficulty)}
                options={[
                  { value: 'easy', label: 'Easy (Fundamental recall)' },
                  { value: 'medium', label: 'Medium (Application & analysis)' },
                  { value: 'hard', label: 'Hard (Complex synthesis & evaluation)' },
                ]}
              />

              <Select
                label="Primary Content Language"
                value={settings.academic.defaultContentLanguage}
                onChange={e => handleAcademicChange('defaultContentLanguage', e.target.value as ContentLanguage)}
                options={[
                  { value: 'English', label: 'English (US / Academic)' },
                  { value: 'Spanish', label: 'Spanish' },
                  { value: 'French', label: 'French' },
                  { value: 'German', label: 'German' },
                  { value: 'Hindi', label: 'Hindi' },
                ]}
              />

              <Select
                label="Default Question Style"
                value={settings.academic.defaultQuestionStyle}
                onChange={e => handleAcademicChange('defaultQuestionStyle', e.target.value as QuestionStyle)}
                options={[
                  { value: 'bloom-aligned', label: 'Bloom-Aligned Outcome Based' },
                  { value: 'conceptual', label: 'Conceptual & Theory-Driven' },
                  { value: 'application-oriented', label: 'Case Study & Application' },
                  { value: 'analytical', label: 'Analytical & Quantitative' },
                ]}
              />
            </div>

            <div className="pt-4 border-t border-neutral-100 dark:border-neutral-800 space-y-4">
              <div className="flex items-center justify-between">
                <div>
                  <h4 className="text-sm font-semibold text-neutral-900 dark:text-neutral-100">
                    Enable Bloom’s Taxonomy Tagging
                  </h4>
                  <p className="text-xs text-neutral-500 dark:text-neutral-400 mt-0.5">
                    Automatically classify each generated question into Remember, Understand, Apply, Analyze, Evaluate, or Create.
                  </p>
                </div>
                <input
                  type="checkbox"
                  checked={settings.academic.enableBloomTaxonomyTags}
                  onChange={e => handleAcademicChange('enableBloomTaxonomyTags', e.target.checked)}
                  className="w-5 h-5 rounded text-indigo-600 focus:ring-indigo-500 border-neutral-300 dark:border-neutral-700 dark:bg-neutral-800 cursor-pointer"
                />
              </div>

              <div className="flex items-center justify-between">
                <div>
                  <h4 className="text-sm font-semibold text-neutral-900 dark:text-neutral-100">
                    Auto-Save Draft Assessment Banks
                  </h4>
                  <p className="text-xs text-neutral-500 dark:text-neutral-400 mt-0.5">
                    Periodically cache question generator edits locally to avoid accidental loss.
                  </p>
                </div>
                <input
                  type="checkbox"
                  checked={settings.academic.autoSaveDrafts}
                  onChange={e => handleAcademicChange('autoSaveDrafts', e.target.checked)}
                  className="w-5 h-5 rounded text-indigo-600 focus:ring-indigo-500 border-neutral-300 dark:border-neutral-700 dark:bg-neutral-800 cursor-pointer"
                />
              </div>
            </div>
          </div>
        </Card>
      )}

      {/* Tab 4: Account & Security */}
      {activeTab === 'account' && (
        <div className="space-y-6">
          {/* Change Password Card */}
          <Card padding="lg">
            <CardHeader
              title="Change Account Password"
              description="Update your faculty portal authentication credentials."
            />

            {passwordError && (
              <div className="mb-4 p-3 rounded-lg bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900/50 flex items-start gap-2.5 text-xs text-red-700 dark:text-red-300">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{passwordError}</span>
              </div>
            )}

            <form onSubmit={handlePasswordSubmit} className="space-y-4 max-w-md">
              <Input
                label="Current Password"
                type="password"
                value={passwordForm.currentPassword}
                onChange={e => setPasswordForm(prev => ({ ...prev, currentPassword: e.target.value }))}
                placeholder="••••••••••••"
                required
              />

              <Input
                label="New Password"
                type="password"
                value={passwordForm.newPassword}
                onChange={e => setPasswordForm(prev => ({ ...prev, newPassword: e.target.value }))}
                placeholder="At least 8 characters"
                helperText="Must be minimum 8 characters long"
                required
              />

              <Input
                label="Confirm New Password"
                type="password"
                value={passwordForm.confirmPassword}
                onChange={e => setPasswordForm(prev => ({ ...prev, confirmPassword: e.target.value }))}
                placeholder="••••••••••••"
                required
              />

              <Button
                type="submit"
                variant="primary"
                size="sm"
                isLoading={isChangingPassword}
                leftIcon={<Lock className="w-3.5 h-3.5" />}
              >
                Update Password
              </Button>
            </form>
          </Card>

          {/* Reset & Danger Zone */}
          <Card padding="lg">
            <CardHeader
              title="Preferences Management & Session Actions"
              description="Reset customized preferences or terminate current session."
            />

            <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 pt-2">
              <div>
                <h4 className="text-sm font-semibold text-neutral-900 dark:text-neutral-100">
                  Reset Settings to Default
                </h4>
                <p className="text-xs text-neutral-500 dark:text-neutral-400 mt-0.5">
                  Restores theme, alert toggles, and generation defaults to standard settings.
                </p>
              </div>
              <Button
                variant="outline"
                size="sm"
                onClick={() => setIsResetConfirmOpen(true)}
                leftIcon={<RotateCcw className="w-3.5 h-3.5" />}
              >
                Reset Defaults
              </Button>
            </div>
          </Card>
        </div>
      )}

      {/* Reset Confirmation Dialog */}
      <ConfirmDialog
        isOpen={isResetConfirmOpen}
        onClose={() => setIsResetConfirmOpen(false)}
        onConfirm={handleConfirmReset}
        title="Reset All Preferences?"
        message="Are you sure you want to revert all system, notification, and academic settings to default? Your faculty profile and courses will not be altered."
        confirmLabel="Reset to Defaults"
        cancelLabel="Keep Custom Settings"
        variant="warning"
        isLoading={isResetting}
      />
    </div>
  );
};
