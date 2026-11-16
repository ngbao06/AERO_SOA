import { io } from 'socket.io-client';
import { useToastStore } from '../stores/useToastStore';

let socketInstance = null;
let activeToken = null;
const notificationListeners = new Set();

const formatNotificationToast = (payload) => {
  if (!payload || typeof payload !== 'object') {
    return { message: 'Bạn có thông báo mới.', type: 'info' };
  }

  if (typeof payload.message === 'string' && payload.message.trim()) {
    return {
      message: payload.message,
      type: payload.status === 'FAILED' ? 'error' : 'info',
    };
  }

  if (payload.type === 'TicketIssued' || Array.isArray(payload.tickets)) {
    const pnrList = Array.isArray(payload.tickets)
      ? payload.tickets.map((t) => t?.pnrCode).filter(Boolean)
      : [];
    const message = pnrList.length > 0
      ? `Vé điện tử đã được phát hành! Mã PNR: ${pnrList.join(', ')}`
      : 'Vé điện tử của bạn đã được phát hành!';
    return { message, type: 'success' };
  }

  if (typeof payload.title === 'string' && payload.title.trim()) {
    return { message: payload.title, type: 'info' };
  }

  return { message: 'Bạn có thông báo mới từ AERO Airlines.', type: 'info' };
};

const handleIncomingNotification = (payload) => {
  const { message, type } = formatNotificationToast(payload);
  useToastStore.getState().showToast(message, type, 5000);

  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent('aero:notification', { detail: payload }));
  }

  notificationListeners.forEach((callback) => {
    try {
      callback(payload);
    } catch {
      // Isolate listener errors from other subscribers
    }
  });
};

export const disconnectSocket = () => {
  if (socketInstance) {
    socketInstance.off('notification', handleIncomingNotification);
    socketInstance.disconnect();
    socketInstance = null;
  }
  activeToken = null;
};

export const connectSocket = (token) => {
  if (!token) {
    disconnectSocket();
    return null;
  }

  if (socketInstance && activeToken === token) {
    if (!socketInstance.connected) {
      socketInstance.connect();
    }
    return socketInstance;
  }

  if (socketInstance) {
    disconnectSocket();
  }

  const origin =
    import.meta.env?.VITE_SOCKET_URL ||
    (typeof window !== 'undefined' ? window.location.origin : '');

  activeToken = token;
  socketInstance = io(origin, {
    path: '/socket.io/',
    auth: { token },
    transports: ['websocket', 'polling'],
  });

  socketInstance.on('notification', handleIncomingNotification);

  return socketInstance;
};

export const onNotification = (callback) => {
  if (typeof callback !== 'function') {
    return () => {};
  }
  notificationListeners.add(callback);
  return () => {
    notificationListeners.delete(callback);
  };
};

export const getSocket = () => socketInstance;

export default {
  connectSocket,
  disconnectSocket,
  onNotification,
  getSocket,
};
