import { Server } from 'socket.io';
import env from '../../config/env.js';
import { verifyAccessToken } from '../../config/jwt.js';
import { createCorsOriginValidator } from '../../config/cors.js';
import { tokenService } from '../auth/token.service.js';
import { userRepository } from '../../repositories/user.repository.js';
import { notificationLogRepository } from '../../repositories/notificationLog.repository.js';
import { validateTicketIssuedEvent } from '../../contracts/ticketIssued.contract.js';
import { NonRetryableNotificationError } from '../../events/notification.errors.js';
import { ACCESS_COOKIE, parseCookies } from '../../security/auth-session.js';

const socketAuthError = (code = 'AUTHENTICATION_REQUIRED') => {
  const error = new Error('Socket authentication failed');
  error.data = { code };
  return error;
};

export class WebSocketService {
  constructor({
    verifyToken = verifyAccessToken,
    tokens = tokenService,
    users = userRepository,
    allowedOrigins = env.CORS_ORIGINS
  } = {}) {
    this.verifyToken = verifyToken;
    this.tokens = tokens;
    this.users = users;
    this.allowedOrigins = allowedOrigins;
    this.io = null;
  }

  async authenticate(socket) {
    const token = parseCookies(socket.handshake?.headers?.cookie)[ACCESS_COOKIE];
    if (typeof token !== 'string' || token.length === 0) {
      throw socketAuthError();
    }

    let decoded;
    try {
      decoded = this.verifyToken(token);
    } catch {
      throw socketAuthError();
    }
    const userId = decoded.userId || decoded.sub;
    if (!decoded.sub || !userId || decoded.sub !== userId || !decoded.jti) {
      throw socketAuthError();
    }

    let revoked;
    try {
      revoked = await this.tokens.isAccessTokenBlacklisted(decoded.jti);
    } catch {
      throw socketAuthError('SERVICE_UNAVAILABLE');
    }
    if (revoked) throw socketAuthError('TOKEN_REVOKED');

    let user;
    try {
      user = await this.users.findById(userId);
    } catch {
      throw socketAuthError('SERVICE_UNAVAILABLE');
    }
    if (!user) throw socketAuthError();
    if (user.status !== 'ACTIVE') throw socketAuthError('FORBIDDEN');

    socket.data.user = { userId: user.id, role: user.role };
    return socket.data.user;
  }

  initialize(httpServer) {
    if (this.io) return this.io;
    this.io = new Server(httpServer, {
      path: '/socket.io/',
      serveClient: false,
      cors: {
        origin: createCorsOriginValidator(this.allowedOrigins),
        methods: ['GET', 'POST'],
        credentials: true
      }
    });
    this.io.use(async (socket, next) => {
      try {
        await this.authenticate(socket);
        next();
      } catch (error) {
        next(error);
      }
    });
    this.io.on('connection', (socket) => {
      socket.join(`user:${socket.data.user.userId}`);
    });
    return this.io;
  }

  emitToUser(userId, payload) {
    if (!this.io) throw new Error('Socket.IO server is not initialized');
    this.io.to(`user:${userId}`).emit('notification', payload);
    return true;
  }

  async close() {
    if (!this.io) return;
    const target = this.io;
    this.io = null;
    target.disconnectSockets(true);
    await new Promise((resolve) => target.close(resolve));
  }
}

export const websocketService = new WebSocketService();

export class TicketPushHandler {
  constructor({
    users = userRepository,
    notifications = notificationLogRepository,
    websocket = websocketService
  } = {}) {
    this.users = users;
    this.notifications = notifications;
    this.websocket = websocket;
  }

  async handle(rawEvent, { isRetry = false } = {}) {
    let event;
    try {
      event = validateTicketIssuedEvent(rawEvent);
    } catch (error) {
      throw new NonRetryableNotificationError(`Invalid TicketIssued push event: ${error.message}`);
    }

    const existing = await this.notifications.findByEventAndChannel(event.eventId, 'PUSH');
    if (existing?.status === 'SENT') return { duplicate: true, log: existing };
    if (existing?.status === 'RETRYING' && !isRetry) {
      return { duplicate: true, inProgress: true, log: existing };
    }

    const user = await this.users.findById(event.payload.userId);
    if (!user) throw new NonRetryableNotificationError('TicketIssued push refers to a missing user');
    if (user.status !== 'ACTIVE') {
      throw new NonRetryableNotificationError('TicketIssued push recipient is not active');
    }

    let claimed = existing;
    if (!existing) {
      const result = await this.notifications.createIfAbsent({
        eventId: event.eventId,
        userId: user.id,
        channel: 'PUSH',
        template: 'E_TICKET',
        status: 'RETRYING'
      });
      claimed = result.log;
      if (!result.created && claimed?.status === 'SENT') {
        return { duplicate: true, log: claimed };
      }
      if (!result.created && claimed?.status === 'RETRYING' && !isRetry) {
        return { duplicate: true, inProgress: true, log: claimed };
      }
    }

    const timestamp = new Date().toISOString();
    const payload = {
      notificationId: String(claimed?._id || claimed?.id || event.eventId),
      eventId: event.eventId,
      type: 'TicketIssued',
      template: 'E_TICKET',
      status: 'SENT',
      timestamp,
      bookingId: event.payload.bookingId,
      paymentId: event.payload.paymentId,
      tickets: event.payload.tickets.map((ticket) => ({
        ticketId: ticket.ticketId,
        seatId: ticket.seatId,
        pnrCode: ticket.pnrCode,
        ...(ticket.cabinClass ? { cabinClass: ticket.cabinClass } : {})
      }))
    };
    this.websocket.emitToUser(user.id, payload);
    const log = await this.notifications.updateStatus(event.eventId, 'PUSH', 'SENT', null);
    return { duplicate: false, log, payload };
  }

  async markFailed(event, error) {
    if (!event?.eventId) return;
    if (typeof this.notifications.recordFailure === 'function') {
      await this.notifications.recordFailure({
        eventId: event.eventId,
        channel: 'PUSH',
        userId: event.payload?.userId,
        template: 'E_TICKET',
        error
      });
    } else {
      await this.notifications.updateStatus(
        event.eventId,
        'PUSH',
        'FAILED',
        { error: error?.name || 'DeliveryError', message: error?.message || 'Delivery failed' },
        { userId: event.payload?.userId, template: 'E_TICKET' }
      );
    }
  }
}

export const ticketPushHandler = new TicketPushHandler();
export default websocketService;
