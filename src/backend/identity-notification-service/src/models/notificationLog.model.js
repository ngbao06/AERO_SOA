import mongoose from 'mongoose';

const { Schema, model } = mongoose;

/**
 * Mongoose Schema: NotificationLog
 * Ánh xạ collection `notification_logs` trong MongoDB (identity_mongo)
 * Tuân thủ Database_Design.md Section 5.5
 */
const notificationLogSchema = new Schema(
  {
    event_id: {
      type: String,
      required: true
    },
    user_id: {
      type: String,
      required: true,
      index: true
    },
    channel: {
      type: String,
      enum: ['EMAIL', 'SMS', 'PUSH'],
      required: true
    },
    template: {
      type: String,
      required: true
    },
    status: {
      type: String,
      enum: ['SENT', 'FAILED', 'RETRYING'],
      required: true
    },
    provider_response: {
      type: Schema.Types.Mixed
    },
    timestamp: {
      type: Date,
      default: Date.now,
      immutable: true
    }
  },
  {
    collection: 'notification_logs',
    versionKey: false
  }
);

notificationLogSchema.index({ user_id: 1, timestamp: -1 });
notificationLogSchema.index(
  { event_id: 1, channel: 1 },
  { unique: true, partialFilterExpression: { event_id: { $type: 'string' } } }
);

export const NotificationLog =
  mongoose.models.NotificationLog || model('NotificationLog', notificationLogSchema);

export default NotificationLog;
