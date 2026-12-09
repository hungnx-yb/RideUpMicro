import { Client } from '@stomp/stompjs';
import { Alert } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { BASE_URL } from '../config/api';

class NotificationSocketService {
  constructor() {
    this.client = null;
    this.subscribers = new Set();
    this.isConnected = false;
    this.currentToken = null;
  }

  async connect() {
    const token = await AsyncStorage.getItem('accessToken');
    if (!token) return;

    // Nếu đã có client đang hoạt động với cùng token thì giữ nguyên
    if (this.client && this.client.active && this.currentToken === token) return;

    // Nếu token đã đổi hoặc client cũ không còn active -> ngắt hoàn toàn trước khi tạo mới
    if (this.client) {
      this.disconnect();
    }

    this.currentToken = token;

    try {
      const wsUrl = BASE_URL.replace('http://', 'ws://').replace('https://', 'wss://') + '/api/notification/ws/notifications/websocket';
      
      this.client = new Client({
        webSocketFactory: () => new WebSocket(wsUrl),
        connectHeaders: { Authorization: `Bearer ${token}` },
        forceBinaryWSFrames: true,
        appendMissingNULLonIncoming: true,
        debug: function (str) {},
        reconnectDelay: 5000,
        heartbeatIncoming: 4000,
        heartbeatOutgoing: 4000,
        onConnect: (frame) => {
          console.log('Global Notification Socket Connected:', frame);
          this.isConnected = true;
          
          this.client.subscribe(`/user/queue/notifications`, (message) => {
            if (message.body) {
              try {
                const parsed = JSON.parse(message.body);
                this.subscribers.forEach(cb => cb(parsed));
              } catch (e) { console.error('Parse notification error', e); }
            }
          });

          // ADM-FEAT-04: thông báo phát sóng khẩn từ Admin (WebSocket Popup)
          const showAnnouncement = (message) => {
            try {
              const data = JSON.parse(message.body || '{}');
              // App tài xế chỉ hiển thị bản tin gửi cho Tất cả / Tài xế / gửi trực tiếp
              if (data.targetRole && !['ALL', 'DRIVER', 'DIRECT'].includes(data.targetRole)) return;
              Alert.alert(data.title || 'Thông báo từ VINFLASH', data.summary || data.content || '');
            } catch (e) { console.error('Parse announcement error', e); }
          };
          this.client.subscribe('/topic/announcements', showAnnouncement);
          this.client.subscribe('/user/queue/announcements', showAnnouncement);
        },
        onStompError: (frame) => {
          this.isConnected = false;
        },
        onWebSocketClose: () => {
          this.isConnected = false;
        }
      });
      
      this.client.activate();
    } catch (err) {
      console.log('Notification Socket Init Error:', err);
    }
  }

  disconnect() {
    if (this.client) {
      try {
        if (typeof this.client.deactivate === 'function') {
          this.client.deactivate();
        } else if (typeof this.client.disconnect === 'function') {
          this.client.disconnect();
        }
      } catch (e) {
        console.log('Notification Socket Disconnect Error:', e);
      } finally {
        this.client = null;
        this.isConnected = false;
        this.currentToken = null;
      }
    }
  }

  subscribe(callback) {
    this.subscribers.add(callback);
    return () => this.subscribers.delete(callback);
  }
}

export const notificationSocket = new NotificationSocketService();
