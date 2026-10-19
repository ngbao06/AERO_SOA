import crypto from 'node:crypto';
import { notificationCampaignRepository } from '../../repositories/notificationCampaign.repository.js';
import { notificationLogRepository } from '../../repositories/notificationLog.repository.js';
import { userRepository } from '../../repositories/user.repository.js';
import { emailService } from './email.service.js';
import { NonRetryableNotificationError } from '../../events/notification.errors.js';

const deliveryId = (campaignId, userId) => crypto.createHash('sha256').update(`${campaignId}:${userId}`).digest('hex');

export class CampaignService {
  constructor({ campaigns = notificationCampaignRepository, notifications = notificationLogRepository, users = userRepository, email = emailService } = {}) {
    this.campaigns = campaigns;
    this.notifications = notifications;
    this.users = users;
    this.email = email;
  }

  async handle(event, { isRetry = false } = {}) {
    const campaignId = event?.campaignId;
    if (!campaignId) throw new NonRetryableNotificationError('CampaignSend requires campaignId');
    const campaign = await this.campaigns.findByCampaignId(campaignId);
    if (!campaign) throw new NonRetryableNotificationError('Campaign does not exist');
    if (campaign.status === 'COMPLETED') return { duplicate: true };
    if (!['QUEUED', 'PROCESSING'].includes(campaign.status)) throw new NonRetryableNotificationError(`Campaign cannot be delivered from ${campaign.status}`);
    if (campaign.audience?.tiers?.length) throw new NonRetryableNotificationError('Loyalty-tier audience requires an approved cross-service contract');
    if (campaign.channels.some((channel) => channel !== 'EMAIL')) throw new NonRetryableNotificationError('Only EMAIL campaign delivery is supported');

    const recipients = await this.users.findCampaignRecipients(campaign.audience || {});
    if (campaign.status === 'QUEUED') await this.campaigns.markProcessing(campaignId, recipients.length);
    let sentCount = 0;
    for (const user of recipients) {
      const eventId = deliveryId(campaignId, user.id);
      const existing = await this.notifications.findByEventAndChannel(eventId, 'EMAIL');
      if (existing?.status === 'SENT') { sentCount += 1; continue; }
      if (!existing) await this.notifications.createIfAbsent({ eventId, userId: user.id, channel: 'EMAIL', template: campaign.template, status: 'RETRYING' });
      const response = await this.email.sendCampaign({ to: user.email, fullName: user.full_name, title: campaign.title, body: campaign.data?.body || campaign.data?.message || '' });
      await this.notifications.updateStatus(eventId, 'EMAIL', 'SENT', response);
      sentCount += 1;
    }
    await this.campaigns.markCompleted(campaignId, { targetCount: recipients.length, sentCount });
    return { duplicate: false, targetCount: recipients.length, sentCount, isRetry };
  }

  async markFailed(event, error) {
    if (event?.campaignId) await this.campaigns.markFailed(event.campaignId, error);
  }
}

export const campaignService = new CampaignService();
export default campaignService;
