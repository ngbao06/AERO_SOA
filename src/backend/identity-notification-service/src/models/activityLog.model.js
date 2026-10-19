import mongoose from 'mongoose';

const { Schema, model } = mongoose;

const activityLogSchema = new Schema(
  {
    actor_id: { type: String, required: true },
    actor_role: {
      type: String,
      enum: ['ADMIN', 'GATE_AGENT', 'PASSENGER', 'SYSTEM'],
      required: true
    },
    action: { type: String, required: true },
    target_entity: { type: String, required: true },
    target_id: String,
    metadata: Schema.Types.Mixed,
    timestamp: { type: Date, default: Date.now, immutable: true }
  },
  { collection: 'activity_logs', versionKey: false }
);

activityLogSchema.index({ actor_id: 1, timestamp: -1 });
activityLogSchema.index({ target_entity: 1, target_id: 1, timestamp: -1 });

export const ActivityLog =
  mongoose.models.ActivityLog || model('ActivityLog', activityLogSchema);

export default ActivityLog;
