import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { Card } from '../../components/ui/Card';
import { Button } from '../../components/ui/Button';
import { Input } from '../../components/ui/Input';
import { DEMO_VERIFICATION_CODE } from '../../data/mockInstitutions';
import {
  ShieldCheck,
  Mail,
  KeyRound,
  CheckCircle2,
  AlertCircle,
  ArrowRight,
  RotateCcw,
  Sparkles,
} from 'lucide-react';

export const VerificationPage: React.FC = () => {
  const { user, verifyFaculty } = useAuth();
  const { success, error: toastError } = useToast();
  const navigate = useNavigate();

  const [activeTab, setActiveTab] = useState<'email' | 'code'>('email');
  const [emailInput, setEmailInput] = useState(user?.institutionalEmail || 'faculty@edugen.demo');
  const [codeInput, setCodeInput] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [verificationResult, setVerificationResult] = useState<{
    status: 'idle' | 'success' | 'failed';
    message?: string;
  }>({ status: 'idle' });

  const handleVerify = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsLoading(true);
    setVerificationResult({ status: 'idle' });

    try {
      if (activeTab === 'email') {
        await verifyFaculty({
          method: 'email',
          email: emailInput,
        });
      } else {
        await verifyFaculty({
          method: 'code',
          code: codeInput,
        });
      }

      setVerificationResult({
        status: 'success',
        message: 'Accreditation credentials successfully verified for your institution.',
      });
      success('Faculty account verified. Welcome to EduGen Faculty!', 'Verification Successful');
    } catch (err: any) {
      const msg = err.message || 'Verification could not be established.';
      setVerificationResult({
        status: 'failed',
        message: msg,
      });
      toastError(msg, 'Verification Failed');
    } finally {
      setIsLoading(false);
    }
  };

  const handleUseDemoCode = () => {
    setActiveTab('code');
    setCodeInput(DEMO_VERIFICATION_CODE);
  };

  const handleContinueToDashboard = () => {
    navigate('/dashboard', { replace: true });
  };

  return (
    <Card className="w-full max-w-lg mx-auto shadow-lg border-neutral-200/90 dark:border-neutral-800" padding="lg">
      {/* Progress Header */}
      <div className="mb-6">
        <div className="flex items-center justify-between text-xs text-neutral-400 mb-2 font-medium">
          <span className="text-emerald-600 dark:text-emerald-400 flex items-center gap-1 font-semibold">
            <CheckCircle2 className="w-3.5 h-3.5" /> 1. Registration
          </span>
          <span className="text-indigo-600 dark:text-indigo-400 font-bold flex items-center gap-1">
            <ShieldCheck className="w-3.5 h-3.5" /> 2. Faculty Verification
          </span>
          <span className="text-neutral-400">3. Portal Access</span>
        </div>
        <div className="h-1.5 w-full bg-neutral-100 dark:bg-neutral-800 rounded-full overflow-hidden flex">
          <div className="w-2/3 bg-indigo-600 h-full rounded-full transition-all duration-300" />
        </div>
      </div>

      <div className="mb-5">
        <h2 className="text-xl font-bold tracking-tight text-neutral-900 dark:text-neutral-100">
          Faculty Accreditation Verification
        </h2>
        <p className="mt-1 text-xs text-neutral-500 dark:text-neutral-400 leading-relaxed">
          Verify your academic identity to enable AI assessment and course outcome tools.
        </p>
      </div>

      {/* Success State Screen */}
      {verificationResult.status === 'success' ? (
        <div className="py-6 text-center space-y-4">
          <div className="w-14 h-14 rounded-full bg-emerald-50 dark:bg-emerald-950/60 text-emerald-600 dark:text-emerald-400 mx-auto flex items-center justify-center">
            <ShieldCheck className="w-8 h-8" />
          </div>
          <div>
            <h3 className="text-base font-bold text-neutral-900 dark:text-neutral-100">
              Faculty Account Verified
            </h3>
            <p className="mt-1 text-xs text-neutral-600 dark:text-neutral-400 max-w-sm mx-auto leading-relaxed">
              {verificationResult.message}
            </p>
          </div>
          <div className="pt-2">
            <Button
              variant="primary"
              size="md"
              fullWidth
              onClick={handleContinueToDashboard}
              rightIcon={<ArrowRight className="w-4 h-4" />}
            >
              Continue to Faculty Dashboard
            </Button>
          </div>
        </div>
      ) : (
        <>
          {/* Method Selection Tabs */}
          <div className="flex items-center gap-1 p-1 bg-neutral-100 dark:bg-neutral-800 rounded-lg mb-5">
            <button
              type="button"
              onClick={() => {
                setActiveTab('email');
                setVerificationResult({ status: 'idle' });
              }}
              className={`flex-1 py-1.5 text-xs font-semibold rounded-md transition-colors flex items-center justify-center gap-1.5 ${
                activeTab === 'email'
                  ? 'bg-white dark:bg-neutral-900 text-neutral-900 dark:text-white shadow-xs'
                  : 'text-neutral-500 hover:text-neutral-800 dark:text-neutral-400 dark:hover:text-neutral-200'
              }`}
            >
              <Mail className="w-3.5 h-3.5" />
              <span>Institutional Email</span>
            </button>

            <button
              type="button"
              onClick={() => {
                setActiveTab('code');
                setVerificationResult({ status: 'idle' });
              }}
              className={`flex-1 py-1.5 text-xs font-semibold rounded-md transition-colors flex items-center justify-center gap-1.5 ${
                activeTab === 'code'
                  ? 'bg-white dark:bg-neutral-900 text-neutral-900 dark:text-white shadow-xs'
                  : 'text-neutral-500 hover:text-neutral-800 dark:text-neutral-400 dark:hover:text-neutral-200'
              }`}
            >
              <KeyRound className="w-3.5 h-3.5" />
              <span>Institution Code</span>
            </button>
          </div>

          {/* Demo Code Helper Banner */}
          <div className="mb-4 p-3 rounded-lg bg-indigo-50/60 dark:bg-indigo-950/40 border border-indigo-100 dark:border-indigo-900/60 flex items-center justify-between text-xs">
            <div className="text-neutral-600 dark:text-neutral-300">
              <span className="font-semibold text-neutral-900 dark:text-neutral-100">Prototype Demo Code:</span>{' '}
              <code className="px-1.5 py-0.5 rounded bg-white dark:bg-neutral-800 font-mono text-indigo-600 dark:text-indigo-400 font-semibold border border-indigo-200 dark:border-indigo-800">
                {DEMO_VERIFICATION_CODE}
              </code>
            </div>
            <button
              type="button"
              onClick={handleUseDemoCode}
              className="text-indigo-600 dark:text-indigo-400 hover:underline font-semibold text-[11px]"
            >
              Apply Code
            </button>
          </div>

          {/* Failure Alert */}
          {verificationResult.status === 'failed' && (
            <div className="mb-4 p-3 rounded-lg bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900/50 flex items-start gap-2.5 text-xs text-red-700 dark:text-red-300">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <div>
                <span className="font-semibold block mb-0.5">Verification Rejected</span>
                <span>{verificationResult.message}</span>
              </div>
            </div>
          )}

          {/* Form */}
          <form onSubmit={handleVerify} className="space-y-4">
            {activeTab === 'email' ? (
              <Input
                label="Institutional Email Domain Check"
                type="email"
                value={emailInput}
                onChange={e => setEmailInput(e.target.value)}
                placeholder="faculty@college.edu or professor@univ.ac.in"
                helperText="Emails ending with .edu, .ac.in, or affiliated with recognized demo colleges are authenticated."
                leftIcon={<Mail className="w-4 h-4" />}
                required
              />
            ) : (
              <Input
                label="Institution Code Verification"
                type="text"
                value={codeInput}
                onChange={e => setCodeInput(e.target.value)}
                placeholder="e.g. EDUGEN2026"
                helperText={`Enter your department verification token or test code: ${DEMO_VERIFICATION_CODE}`}
                leftIcon={<KeyRound className="w-4 h-4" />}
                required
              />
            )}

            <div className="flex items-center gap-3 pt-2">
              <Button
                type="submit"
                variant="primary"
                size="md"
                fullWidth
                isLoading={isLoading}
                rightIcon={<ShieldCheck className="w-4 h-4" />}
              >
                Authenticate Faculty Credentials
              </Button>
            </div>
          </form>

          {/* Retry / Alternate help */}
          <div className="mt-5 pt-4 border-t border-neutral-200 dark:border-neutral-800 flex items-center justify-between text-xs text-neutral-500">
            <span>Need assistance?</span>
            <button
              type="button"
              onClick={handleUseDemoCode}
              className="text-indigo-600 dark:text-indigo-400 hover:underline flex items-center gap-1 font-medium"
            >
              <RotateCcw className="w-3 h-3" />
              <span>Use Instant Demo Pass</span>
            </button>
          </div>
        </>
      )}
    </Card>
  );
};
