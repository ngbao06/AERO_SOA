import axiosClient from './axiosClient';

export const userApi = {
  // GET /api/v1/users
  getUsers: async (params = {}) => {
    return axiosClient.get('/users', { params });
  },

  // GET /api/v1/users/{userId}
  getUser: async (userId) => {
    return axiosClient.get(`/users/${userId}`);
  },

  // PATCH /api/v1/users/{userId}/role
  updateUserRole: async (userId, role, reason = 'Admin role update') => {
    return axiosClient.patch(`/users/${userId}/role`, { role, reason });
  },

  // PATCH /api/v1/users/{userId}/status
  updateUserStatus: async (userId, status, reason = 'Admin status update') => {
    return axiosClient.patch(`/users/${userId}/status`, { status, reason });
  },

  // DELETE /api/v1/users/{userId}
  deleteUser: async (userId) => {
    return axiosClient.delete(`/users/${userId}`);
  },
};

export default userApi;

