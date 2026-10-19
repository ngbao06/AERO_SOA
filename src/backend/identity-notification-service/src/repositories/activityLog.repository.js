import { ActivityLog } from '../models/activityLog.model.js';

const SENSITIVE_KEY = /password|token|otp|secret|identity[_-]?document/i;

const redactSensitiveMetadata = (value) => {
  if (Array.isArray(value)) return value.map(redactSensitiveMetadata);
  if (!value || typeof value !== 'object') return value;
  return Object.fromEntries(
    Object.entries(value)
      .filter(([key]) => !SENSITIVE_KEY.test(key))
      .map(([key, nested]) => [key, redactSensitiveMetadata(nested)])
  );
};

/** Append-only MongoDB audit access. Mutation and delete methods are intentionally absent. */
export class ActivityLogRepository {
  constructor(model = ActivityLog) {
    this.model = model;
  }

  async create(data) {
    return this.model.create({
      actor_id: data.actor_id || data.actorId,
      actor_role: data.actor_role || data.actorRole,
      action: data.action,
      target_entity: data.target_entity || data.targetEntity,
      target_id: data.target_id || data.targetId,
      metadata: redactSensitiveMetadata(data.metadata || {}),
      timestamp: data.timestamp ? new Date(data.timestamp) : new Date()
    });
  }
}

export const activityLogRepository = new ActivityLogRepository();
export default activityLogRepository;
