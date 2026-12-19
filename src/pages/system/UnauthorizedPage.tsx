import React from 'react';
import { useNavigate } from 'react-router-dom';
import { Card } from '../../components/ui/Card';
import { Button } from '../../components/ui/Button';
import { ShieldAlert, Home, LogIn } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';

export const UnauthorizedPage: React.FC = () => {
  const navigate = useNavigate();
  const { isAuthenticated } = useAuth();

  return (
    <div className="min-h-screen flex items-center justify-center p-6 bg-neutral-50 dark:bg-neutral-950 text-neutral-900 dark:text-neutral-100">
      <Card className="max-w-md w-full text-center" padding="lg">
        <div className="w-14 h-14 rounded-full bg-amber-50 dark:bg-amber-950/50 text-amber-600 dark:text-amber-400 mx-auto flex items-center justify-center mb-4">
          <ShieldAlert className="w-7 h-7" />
        </div>

        <div className="space-y-1">
          <span className="text-3xl font-extrabold text-amber-600 dark:text-amber-400 font-mono">
            403
          </span>
          <h2 className="text-lg font-bold text-neutral-900 dark:text-neutral-100">
            Faculty Access Required
          </h2>
          <p className="text-xs text-neutral-500 dark:text-neutral-400 leading-relaxed max-w-xs mx-auto">
            You do not have permission to access this page. This portal is restricted to authenticated and verified academic faculty members.
          </p>
        </div>

        <div className="mt-6 flex items-center justify-center gap-3">
          <Button
            variant="outline"
            size="sm"
            onClick={() => navigate('/login')}
            leftIcon={<LogIn className="w-4 h-4" />}
          >
            Go to Login
          </Button>

          {isAuthenticated && (
            <Button
              variant="primary"
              size="sm"
              onClick={() => navigate('/dashboard')}
              leftIcon={<Home className="w-4 h-4" />}
            >
              Go to Dashboard
            </Button>
          )}
        </div>
      </Card>
    </div>
  );
};
