import { NotificationCampaign } from '../models/notificationCampaign.model.js';

const toDomain = (document) => {
  if (!document) return null;
  const value = typeof document.toObject === 'function' ? document.toObject() : document;
  return {
    ...value,
    campaignId: value.campaign_id,
    scheduledAt: value.scheduled_at
  };
};

export class NotificationCampaignRepository {
  constructor(model = NotificationCampaign) {
    this.model = model;
  }

  async create(data) {
    const document = await this.model.create({
      campaign_id: data.campaignId,
      template: data.template,
      channels: data.channels,
      audience: data.audience || {},
      title: data.title,
      data: data.data,
      status: data.status || 'SCHEDULED',
      scheduled_at: new Date(data.scheduledAt)
    });
    return toDomain(document);
  }

  async findByCampaignId(campaignId) {
    const document = await this.model.findOne({ campaign_id: campaignId }).lean();
    return toDomain(document);
  }

  async findAll({ page = 1, limit = 20, status } = {}) {
    const filter = {};
    if (status) filter.status = status;
    const safePage = Math.max(1, Number(page));
    const safeLimit = Math.min(100, Math.max(1, Number(limit)));
    const skip = (safePage - 1) * safeLimit;
    const [docs, count] = await Promise.all([
      this.model.find(filter).sort({ created_at: -1 }).skip(skip).limit(safeLimit).lean(),
      this.model.countDocuments(filter)
    ]);
    return {
      rows: docs.map(toDomain),
      count
    };
  }

  async markQueued(campaignId, { allowResend = false } = {}) {
    const allowedStatuses = allowResend ? { $in: ['SCHEDULED', 'COMPLETED', 'FAILED'] } : 'SCHEDULED';
    const document = await this.model.findOneAndUpdate(
      { campaign_id: campaignId, status: allowedStatuses },
      { $set: { status: 'QUEUED' }, $unset: { last_enqueue_error: 1 } },
      { returnDocument: 'after' }
    ).lean();
    return toDomain(document);
  }

  async recordEnqueueFailure(campaignId, error) {
    const document = await this.model.findOneAndUpdate(
      { campaign_id: campaignId, status: 'SCHEDULED' },
      {
        $set: {
          last_enqueue_error: {
            message: String(error?.message || 'RabbitMQ publish failed').slice(0, 500),
            occurred_at: new Date()
          }
        }
      },
      { returnDocument: 'after' }
    ).lean();
    return toDomain(document);
  }

  async markProcessing(campaignId, targetCount) {
    const document = await this.model.findOneAndUpdate(
      { campaign_id: campaignId, status: 'QUEUED' },
      { $set: { status: 'PROCESSING', delivery: { target_count: targetCount, sent_count: 0, failed_count: 0, started_at: new Date() } } },
      { returnDocument: 'after' }
    ).lean();
    return toDomain(document);
  }

  async markCompleted(campaignId, { targetCount, sentCount }) {
    return this.model.findOneAndUpdate(
      { campaign_id: campaignId, status: { $in: ['QUEUED', 'PROCESSING'] } },
      { $set: { status: 'COMPLETED', 'delivery.target_count': targetCount, 'delivery.sent_count': sentCount, 'delivery.failed_count': 0, 'delivery.completed_at': new Date() }, $unset: { 'delivery.error': 1 } },
      { returnDocument: 'after', lean: true }
    );
  }

  async markFailed(campaignId, error, counts = {}) {
    return this.model.findOneAndUpdate(
      { campaign_id: campaignId, status: { $in: ['QUEUED', 'PROCESSING'] } },
      { $set: { status: 'FAILED', 'delivery.target_count': counts.targetCount || 0, 'delivery.sent_count': counts.sentCount || 0, 'delivery.failed_count': counts.failedCount || 0, 'delivery.completed_at': new Date(), 'delivery.error': String(error?.message || 'Campaign delivery failed').slice(0, 500) } },
      { returnDocument: 'after', lean: true }
    );
  }
}

export const notificationCampaignRepository = new NotificationCampaignRepository();
export default notificationCampaignRepository;
