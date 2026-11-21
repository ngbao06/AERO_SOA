import crypto from 'node:crypto';
import { loyaltyInternalClient } from '../../clients/loyalty.client.js';
import { notificationCampaignRepository } from '../../repositories/notificationCampaign.repository.js';
import { notificationLogRepository } from '../../repositories/notificationLog.repository.js';
import { userRepository } from '../../repositories/user.repository.js';
import { emailService } from './email.service.js';
import { NonRetryableNotificationError } from '../../events/notification.errors.js';

const deliveryId = (campaignId, userId, runId = '') =>
  crypto.createHash('sha256').update(runId ? `${campaignId}:${runId}:${userId}` : `${campaignId}:${userId}`).digest('hex');

export class CampaignService {
  constructor({
    campaigns = notificationCampaignRepository,
    notifications = notificationLogRepository,
    users = userRepository,
    email = emailService,
    loyaltyClient = loyaltyInternalClient
  } = {}) {
    this.campaigns = campaigns;
    this.notifications = notifications;
    this.users = users;
    this.email = email;
    this.loyaltyClient = loyaltyClient;
  }

  async handle(event, { isRetry = false } = {}) {
    const campaignId = event?.campaignId;
    const runId = event?.runId || '';
    if (!campaignId) throw new NonRetryableNotificationError('CampaignSend requires campaignId');
    let campaign = await this.campaigns.findByCampaignId(campaignId);
    if (!campaign) throw new NonRetryableNotificationError('Campaign does not exist');
    if (campaign.status === 'COMPLETED' && !runId) return { duplicate: true };
    if (campaign.status === 'SCHEDULED' || (runId && ['COMPLETED', 'FAILED'].includes(campaign.status))) {
      // sendCampaign() publishes to RabbitMQ before persisting status=QUEUED; wait briefly for DB commit
      await new Promise((resolve) => setTimeout(resolve, 250));
      campaign = await this.campaigns.findByCampaignId(campaignId);
      if (!campaign) throw new NonRetryableNotificationError('Campaign does not exist');
      if (campaign.status === 'COMPLETED' && !runId) return { duplicate: true };
      if (campaign.status === 'SCHEDULED' || (runId && ['COMPLETED', 'FAILED'].includes(campaign.status))) {
        throw new Error(`Campaign is still ${campaign.status} while waiting for QUEUED confirmation`);
      }
    }
    if (!['QUEUED', 'PROCESSING'].includes(campaign.status)) throw new NonRetryableNotificationError(`Campaign cannot be delivered from ${campaign.status}`);
    if (campaign.channels.some((channel) => channel !== 'EMAIL')) throw new NonRetryableNotificationError('Only EMAIL campaign delivery is supported');

    const audience = campaign.audience || {};
    let resolvedUserIds = [...(audience.userIds || [])];
    const hasTiers = Array.isArray(audience.tiers) && audience.tiers.length > 0;
    const hasRoles = Array.isArray(audience.roles) && audience.roles.length > 0;
    const hasExplicitUserIds = resolvedUserIds.length > 0;

    if (hasTiers) {
      const tierUserIds = await this.loyaltyClient.getUserIdsByTiers(audience.tiers);
      resolvedUserIds = [...new Set([...resolvedUserIds, ...tierUserIds])];
    }

    const sendToAll = !hasTiers && !hasRoles && !hasExplicitUserIds;
    const recipients = await this.users.findCampaignRecipients({
      userIds: resolvedUserIds,
      roles: audience.roles || [],
      sendToAll
    });
    console.log(`[CampaignService] Delivering campaign ${campaignId} to ${recipients.length} recipient(s)`);
    if (campaign.status === 'QUEUED') await this.campaigns.markProcessing(campaignId, recipients.length);
    let sentCount = 0;
    for (const user of recipients) {
      const eventId = deliveryId(campaignId, user.id, runId);
      const existing = await this.notifications.findByEventAndChannel(eventId, 'EMAIL');
      if (existing?.status === 'SENT') { sentCount += 1; continue; }
      if (!existing) await this.notifications.createIfAbsent({ eventId, userId: user.id, channel: 'EMAIL', template: campaign.template, status: 'RETRYING' });
      const response = await this.email.sendCampaign({ to: user.email, fullName: user.full_name, title: campaign.title, body: campaign.data?.body || campaign.data?.message || '' });
      await this.notifications.updateStatus(eventId, 'EMAIL', 'SENT', response);
      sentCount += 1;
    }
    await this.campaigns.markCompleted(campaignId, { targetCount: recipients.length, sentCount });
    console.log(`[CampaignService] Completed campaign ${campaignId}: sent=${sentCount}/${recipients.length}`);
    return { duplicate: false, targetCount: recipients.length, sentCount, isRetry };
  }

  async markFailed(event, error) {
    if (event?.campaignId) await this.campaigns.markFailed(event.campaignId, error);
  }
}

export const campaignService = new CampaignService();
export default campaignService;
