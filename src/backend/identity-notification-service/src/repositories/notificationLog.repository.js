import mongoose from 'mongoose';
import { NotificationLog } from '../models/notificationLog.model.js';

/** MongoDB notification-log access. Mongo failures are propagated. */
export class NotificationLogRepository {
  constructor(model = NotificationLog) {
    this.model = model;
  }

  async create(logData) {
    return this.model.create({
      event_id: logData.event_id || logData.eventId,
      user_id: logData.user_id || logData.userId,
      channel: logData.channel,
      template: logData.template,
      status: logData.status || 'SENT',
      provider_response: logData.provider_response || logData.providerResponse || null,
      timestamp: logData.timestamp ? new Date(logData.timestamp) : new Date()
    });
  }

  async findById(id) {
    if (!id || !mongoose.isValidObjectId(id)) return null;
    return this.model.findById(id).lean();
  }

  async findByEventAndChannel(eventId, channel) {
    return this.model.findOne({ event_id: eventId, channel }).lean();
  }

  async createIfAbsent(logData) {
    try {
      const created = await this.create(logData);
      return { log: created, created: true };
    } catch (error) {
      if (error?.code !== 11000) throw error;
      const log = await this.findByEventAndChannel(
        logData.event_id || logData.eventId,
        logData.channel
      );
      return { log, created: false };
    }
  }

  async updateStatus(eventId, channel, status, providerResponse = null, extra = {}) {
    if (!eventId || !channel) return null;
    const update = { $set: { status, provider_response: providerResponse } };
    const options = { returnDocument: 'after', lean: true };
    if (status === 'FAILED') {
      options.upsert = true;
      update.$setOnInsert = {
        user_id: extra.userId || extra.user_id || 'UNKNOWN',
        template: extra.template || 'UNKNOWN',
        timestamp: new Date()
      };
    }
    return this.model.findOneAndUpdate(
      { event_id: eventId, channel },
      update,
      options
    );
  }

  async recordFailure({ eventId, channel, userId, template, error, providerResponse = null }) {
    if (!eventId || !channel) return null;
    const errorPayload = providerResponse || {
      error: error?.name || 'DeliveryError',
      message: error?.message || 'Notification delivery failed'
    };
    return this.model.findOneAndUpdate(
      { event_id: eventId, channel },
      {
        $set: {
          status: 'FAILED',
          provider_response: errorPayload
        },
        $setOnInsert: {
          user_id: userId || 'UNKNOWN',
          template: template || 'UNKNOWN',
          timestamp: new Date()
        }
      },
      { upsert: true, returnDocument: 'after', lean: true }
    );
  }

  async findByUserId(userId, { page = 1, limit = 20, channel, status } = {}) {
    const query = { user_id: userId };
    if (channel) query.channel = channel;
    if (status) query.status = status;
    const offset = (Number(page) - 1) * Number(limit);
    const [rows, count] = await Promise.all([
      this.model.find(query).sort({ timestamp: -1 }).skip(offset).limit(Number(limit)).lean(),
      this.model.countDocuments(query)
    ]);
    return { rows, count };
  }

}

export const notificationLogRepository = new NotificationLogRepository();
export default notificationLogRepository;
