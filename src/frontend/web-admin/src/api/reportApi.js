import axiosClient from './axiosClient';

export const reportApi = {
  // GET /api/v1/reports/dashboard
  getDashboard: async (params = { preset: 'TODAY' }) => {
    return axiosClient.get('/reports/dashboard', { params });
  },

  // GET /api/v1/reports/revenue
  getRevenue: async (params = {}) => {
    return axiosClient.get('/reports/revenue', { params });
  },

  // GET /api/v1/reports/load-factor
  getLoadFactor: async (params = {}) => {
    return axiosClient.get('/reports/load-factor', { params });
  },

  // GET /api/v1/reports/snapshots
  getSnapshots: async (params = {}) => {
    return axiosClient.get('/reports/snapshots', { params });
  },

  // POST /api/v1/reports/snapshots/rebuild
  rebuildSnapshots: async (data) => {
    return axiosClient.post('/reports/snapshots/rebuild', data);
  },
};

export default reportApi;

