import axiosClient from './axiosClient';

export const notificationApi = {
  // GET /api/v1/notifications/campaigns (ADMIN)
  getCampaigns: (params) => axiosClient.get('/notifications/campaigns', { params }),

  // POST /api/v1/notifications/campaigns (ADMIN)
  createCampaign: (data) => axiosClient.post('/notifications/campaigns', data),

  // POST /api/v1/notifications/campaigns/:campaignId/send (ADMIN)
  sendCampaign: (campaignId) => axiosClient.post(`/notifications/campaigns/${campaignId}/send`),

  // GET /api/v1/notifications
  getNotifications: (params) => axiosClient.get('/notifications', { params }),
};

export default notificationApi;
