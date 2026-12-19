import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { authService } from '../../services/authService';
import { useToast } from '../../context/ToastContext';
import { Card } from '../../components/ui/Card';
import { Input } from '../../components/ui/Input';
import { Button } from '../../components/ui/Button';
import { Mail, ArrowLeft, CheckCircle2, ArrowRight } from 'lucide-react';
import { validateEmail } from '../../utils/validation';

export const ForgotPasswordPage: React.FC = () => {
  const [email, setEmail] = useState('');
  const [error, setError] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [isSubmitted, setIsSubmitted] = useState(false);

  const { success, error: toastError } = useToast();

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');

    if (!email.trim()) {
      setError('Please provide your registered faculty email.');
      return;
    }

    if (!validateEmail(email)) {
      setError('Please enter a valid email address.');
      return;
    }

    setIsLoading(true);
    try {
      await authService.requestPasswordReset({ email });
      setIsSubmitted(true);
      success('Password recovery instructions simulated.', 'Request Processed');
    } catch (err: any) {
      const msg = err.message || 'Failed to process request.';
      setError(msg);
      toastError(msg, 'Error');
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <Card className="w-full max-w-md mx-auto shadow-lg border-neutral-200/90 dark:border-neutral-800" padding="lg">
      <div className="mb-5">
        <Link
          to="/login"
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-neutral-500 hover:text-neutral-900 dark:hover:text-neutral-200 mb-4 transition-colors"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          <span>Back to Sign In</span>
        </Link>
        <h2 className="text-xl font-bold tracking-tight text-neutral-900 dark:text-neutral-100">
          Faculty Password Reset
        </h2>
        <p className="mt-1 text-xs text-neutral-500 dark:text-neutral-400">
          Enter your institutional email address to receive password recovery instructions.
        </p>
      </div>

      {isSubmitted ? (
        <div className="py-4 text-center space-y-4">
          <div className="w-12 h-12 rounded-full bg-emerald-50 dark:bg-emerald-950/60 text-emerald-600 dark:text-emerald-400 mx-auto flex items-center justify-center">
            <CheckCircle2 className="w-6 h-6" />
          </div>
          <div>
            <h3 className="text-sm font-semibold text-neutral-900 dark:text-neutral-100">
              Reset Request Processed
            </h3>
            <p className="mt-2 text-xs text-neutral-600 dark:text-neutral-400 leading-relaxed max-w-xs mx-auto">
              Demo mode: password reset request simulated successfully for <span className="font-semibold">{email}</span>.
            </p>
          </div>
          <div className="pt-2">
            <Link to="/login" className="block w-full">
              <Button variant="primary" size="md" fullWidth>
                Return to Faculty Login
              </Button>
            </Link>
          </div>
        </div>
      ) : (
        <form onSubmit={handleSubmit} className="space-y-4">
          <Input
            label="Institutional Email"
            type="email"
            value={email}
            onChange={e => {
              setEmail(e.target.value);
              setError('');
            }}
            placeholder="faculty@college.edu"
            error={error}
            leftIcon={<Mail className="w-4 h-4" />}
            required
          />

          <Button
            type="submit"
            variant="primary"
            size="md"
            fullWidth
            isLoading={isLoading}
            rightIcon={<ArrowRight className="w-4 h-4" />}
          >
            Send Reset Instructions
          </Button>

          <p className="text-[11px] text-neutral-400 dark:text-neutral-500 text-center pt-2">
            Note: This is a frontend prototype. Password reset actions are safely simulated locally.
          </p>
        </form>
      )}
    </Card>
  );
};
