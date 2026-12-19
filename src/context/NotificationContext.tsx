import React, { createContext, useContext, useState, useEffect, useCallback, useMemo } from 'react';
import { NotificationItem } from '../types/notification';
import { notificationService } from '../services/notificationService';

interface NotificationContextValue {
  notifications: NotificationItem[];
  unreadCount: number;
  isLoading: boolean;
  markAsRead: (id: string) => Promise<void>;
  markAllAsRead: () => Promise<void>;
  deleteNotification: (id: string) => Promise<void>;
  addNotification: (
    title: string,
    message: string,
    type?: 'info' | 'success' | 'warning',
    actionUrl?: string
  ) => Promise<void>;
  refresh: () => Promise<void>;
}

const NotificationContext = createContext<NotificationContextValue | undefined>(undefined);

export const NotificationProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [isLoading, setIsLoading] = useState<boolean>(true);

  const refresh = useCallback(async () => {
    try {
      const list = await notificationService.getNotifications();
      setNotifications(list);
    } catch (e) {
      console.error('Failed to load notifications:', e);
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    refresh();
  }, [refresh]);

  const markAsRead = useCallback(async (id: string) => {
    const updated = await notificationService.markAsRead(id);
    setNotifications(updated);
  }, []);

  const markAllAsRead = useCallback(async () => {
    const updated = await notificationService.markAllAsRead();
    setNotifications(updated);
  }, []);

  const deleteNotification = useCallback(async (id: string) => {
    const updated = await notificationService.deleteNotification(id);
    setNotifications(updated);
  }, []);

  const addNotification = useCallback(
    async (
      title: string,
      message: string,
      type: 'info' | 'success' | 'warning' = 'info',
      actionUrl?: string
    ) => {
      const updated = await notificationService.addNotification(title, message, type, actionUrl);
      setNotifications(updated);
    },
    []
  );

  const unreadCount = useMemo(
    () => notifications.filter(n => !n.read).length,
    [notifications]
  );

  const value = useMemo(
    () => ({
      notifications,
      unreadCount,
      isLoading,
      markAsRead,
      markAllAsRead,
      deleteNotification,
      addNotification,
      refresh,
    }),
    [
      notifications,
      unreadCount,
      isLoading,
      markAsRead,
      markAllAsRead,
      deleteNotification,
      addNotification,
      refresh,
    ]
  );

  return <NotificationContext.Provider value={value}>{children}</NotificationContext.Provider>;
};

export function useNotifications(): NotificationContextValue {
  const context = useContext(NotificationContext);
  if (!context) {
    throw new Error('useNotifications must be used within a NotificationProvider');
  }
  return context;
}
