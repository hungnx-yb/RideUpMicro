import React, { createContext, useState, useCallback, useEffect } from 'react';
import { apiService } from '../services/apiService';
import { notificationSocket } from '../services/notificationSocket';

export const NotificationContext = createContext();

export const NotificationProvider = ({ children }) => {
  const [unreadCount, setUnreadCount] = useState(0);
  const [notifications, setNotifications] = useState([]);

  const ensureSocketConnected = useCallback(async () => {
    if (!notificationSocket.isConnected) {
      await notificationSocket.connect();
    }
  }, []);

  const fetchUnreadCount = useCallback(async () => {
    try {
      await ensureSocketConnected();
      const res = await apiService.getUnreadNotificationCount();
      if (res?.data?.result !== undefined) {
        setUnreadCount(res.data.result);
      } else if (typeof res?.data === 'number') {
        setUnreadCount(res.data);
      }
    } catch (error) {
      console.log('Error fetching unread notification count:', error);
    }
  }, [ensureSocketConnected]);

  const fetchNotifications = useCallback(async (page = 0, size = 20) => {
    try {
      await ensureSocketConnected();
      const res = await apiService.getMyNotifications({ page, size });
      const data = res?.data?.result ?? res?.data ?? [];
      const items = Array.isArray(data) ? data : [];
      if (page === 0) {
        setNotifications(items);
      } else {
        setNotifications((prev) => {
          const seen = new Set(prev.map((n) => n.id));
          return [...prev, ...items.filter((n) => !n.id || !seen.has(n.id))];
        });
      }
      return {
        items,
        hasNext: typeof res?.data?.hasNext === 'boolean' ? res.data.hasNext : items.length >= size,
      };
    } catch (error) {
      console.log('Error fetching notifications:', error);
      return { items: [], hasNext: false };
    }
  }, [ensureSocketConnected]);

  const incrementUnreadCount = useCallback(() => {
    setUnreadCount((prev) => prev + 1);
  }, []);

  const decrementUnreadCount = useCallback(() => {
    setUnreadCount((prev) => Math.max(0, prev - 1));
  }, []);

  const clearUnreadCount = useCallback(() => {
    setUnreadCount(0);
  }, []);

  useEffect(() => {
    let unsubscribe = null;
    let isMounted = true;

    const setupSocket = async () => {
      // 1. Fetch initial count
      await fetchUnreadCount();

      // 2. Connect to WebSocket
      if (!notificationSocket.isConnected) {
        await notificationSocket.connect();
      }

      // 3. Subscribe to real-time events
      unsubscribe = notificationSocket.subscribe((newNoti) => {
        if (!isMounted) return;
        incrementUnreadCount();
        if (newNoti) {
          setNotifications((prev) => {
            if (newNoti.id && prev.some((n) => n.id === newNoti.id)) {
              return prev;
            }
            return [newNoti, ...prev];
          });
        }
      });
    };

    setupSocket();

    return () => {
      isMounted = false;
      if (unsubscribe) unsubscribe();
      // notificationSocket.disconnect(); // Không ngắt để các tab khác vẫn xài chung được
    };
  }, [fetchUnreadCount, incrementUnreadCount]);

  return (
    <NotificationContext.Provider
      value={{
        unreadCount,
        notifications,
        setNotifications,
        fetchNotifications,
        fetchUnreadCount,
        incrementUnreadCount,
        decrementUnreadCount,
        clearUnreadCount,
      }}
    >
      {children}
    </NotificationContext.Provider>
  );
};
