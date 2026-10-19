import mongoose from 'mongoose';

const { Schema, model } = mongoose;

const notificationCampaignSchema = new Schema(
  {
    campaign_id: { type: String, required: true, unique: true },
    template: { type: String, required: true },
    channels: [{ type: String, enum: ['EMAIL', 'SMS', 'PUSH'], required: true }],
    audience: { type: Schema.Types.Mixed, default: {} },
    title: String,
    data: Schema.Types.Mixed,
    status: { type: String, enum: ['SCHEDULED', 'QUEUED', 'PROCESSING', 'COMPLETED', 'FAILED'], default: 'SCHEDULED', required: true },
    scheduled_at: { type: Date, required: true },
    last_enqueue_error: {
      message: String,
      occurred_at: Date
    },
    delivery: {
      target_count: { type: Number, default: 0 },
      sent_count: { type: Number, default: 0 },
      failed_count: { type: Number, default: 0 },
      started_at: Date,
      completed_at: Date,
      error: String
    }
  },
  {
    collection: 'notification_campaigns',
    versionKey: false,
    timestamps: { createdAt: 'created_at', updatedAt: 'updated_at' }
  }
);

notificationCampaignSchema.index({ status: 1, scheduled_at: 1 });

export const NotificationCampaign =
  mongoose.models.NotificationCampaign || model('NotificationCampaign', notificationCampaignSchema);

export default NotificationCampaign;
