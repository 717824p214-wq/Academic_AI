export type ToastType = 'success' | 'error' | 'warning' | 'info';

export interface ToastMessage {
  id: string;
  type: ToastType;
  title?: string;
  message: string;
  duration?: number;
}

export interface BreadcrumbItem {
  label: string;
  href?: string;
  current?: boolean;
}

export interface SearchResultItem {
  id: string;
  title: string;
  subtitle: string;
  category: 'Faculty' | 'Courses' | 'Content' | 'History' | 'Navigation';
  href: string;
  badge?: string;
}

export interface StatCardData {
  title: string;
  value: string | number;
  label: string;
  change?: string;
  trend?: 'up' | 'down' | 'neutral';
  actionLabel?: string;
  actionHref?: string;
}
