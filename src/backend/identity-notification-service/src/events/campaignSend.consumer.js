import { z } from 'zod';
import { campaignService } from '../services/notification/campaign.service.js';
import { NonRetryableNotificationError } from './notification.errors.js';

export const CAMPAIGN_SEND_ROUTING_KEY = 'notification.campaign.send';
export const CAMPAIGN_SEND_EVENT_TYPE = 'CampaignSend';
const schema = z.object({ campaignId: z.string().uuid(), eventVersion: z.number().optional(), occurredAt: z.string().optional(), template: z.string().optional(), status: z.literal('QUEUED').optional() }).passthrough();

export class CampaignSendHandler {
  constructor(service = campaignService) { this.service = service; }
  async handle(rawEvent, options) {
    let event;
    try { event = schema.parse(rawEvent); } catch (error) { throw new NonRetryableNotificationError(`Invalid CampaignSend event: ${error.message}`); }
    return this.service.handle(event, options);
  }
  async markFailed(event, error) { return this.service.markFailed(event, error); }
}

export const campaignSendHandler = new CampaignSendHandler();
