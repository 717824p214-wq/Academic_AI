import React from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { Spinner } from '../components/ui/Spinner';

interface ProtectedRouteProps {
  children: React.ReactElement;
  requireVerification?: boolean;
}

export const ProtectedRoute: React.FC<ProtectedRouteProps> = ({
  children,
  requireVerification = true,
}) => {
  const { user, isAuthenticated, isVerified, isLoading } = useAuth();
  const location = useLocation();

  if (isLoading) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center p-6 bg-neutral-50 dark:bg-neutral-950 text-neutral-900 dark:text-neutral-100">
        <Spinner size="lg" className="text-indigo-600 dark:text-indigo-400 mb-3" />
        <p className="text-xs font-medium text-neutral-500 dark:text-neutral-400">
          Authenticating faculty session...
        </p>
      </div>
    );
  }

  // Not logged in -> redirect to login with return path
  if (!isAuthenticated || !user) {
    return <Navigate to="/login" state={{ from: location }} replace />;
  }

  // Logged in but verification is pending and route requires verification
  if (requireVerification && !isVerified) {
    return <Navigate to="/verify" replace />;
  }

  return children;
};
