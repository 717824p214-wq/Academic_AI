import React from 'react';
import { useNavigate } from 'react-router-dom';
import { Card } from '../../components/ui/Card';
import { Button } from '../../components/ui/Button';
import { FileQuestion, Home, ArrowLeft } from 'lucide-react';

export const NotFoundPage: React.FC = () => {
  const navigate = useNavigate();

  return (
    <div className="min-h-screen flex items-center justify-center p-6 bg-neutral-50 dark:bg-neutral-950 text-neutral-900 dark:text-neutral-100">
      <Card className="max-w-md w-full text-center" padding="lg">
        <div className="w-14 h-14 rounded-full bg-neutral-100 dark:bg-neutral-800 text-neutral-500 dark:text-neutral-400 mx-auto flex items-center justify-center mb-4">
          <FileQuestion className="w-7 h-7" />
        </div>

        <div className="space-y-1">
          <span className="text-3xl font-extrabold text-indigo-600 dark:text-indigo-400 font-mono">
            404
          </span>
          <h2 className="text-lg font-bold text-neutral-900 dark:text-neutral-100">
            Page Not Found
          </h2>
          <p className="text-xs text-neutral-500 dark:text-neutral-400 leading-relaxed max-w-xs mx-auto">
            The requested faculty portal route or curriculum document does not exist.
          </p>
        </div>

        <div className="mt-6 flex items-center justify-center gap-3">
          <Button
            variant="outline"
            size="sm"
            onClick={() => navigate(-1)}
            leftIcon={<ArrowLeft className="w-4 h-4" />}
          >
            Go Back
          </Button>

          <Button
            variant="primary"
            size="sm"
            onClick={() => navigate('/dashboard')}
            leftIcon={<Home className="w-4 h-4" />}
          >
            Go to Dashboard
          </Button>
        </div>
      </Card>
    </div>
  );
};
