import { create } from 'zustand';
import authApi from '../api/authApi';

const isAdminUser = (user) => {
  const roles = Array.isArray(user?.roles) ? user.roles : [user?.role].filter(Boolean);
  return roles.includes('ADMIN');
};

export const useAuthStore = create((set) => ({
  user: null,
  isAuthenticated: false,
  isLoading: true,

  initAuth: async () => {
    try {
      const profile = await authApi.getMe();
      const user = profile?.user || profile;
      if (!isAdminUser(user)) throw new Error('ADMIN role is required');
      localStorage.setItem('aero_admin_user', JSON.stringify(user));
      set({ user, isAuthenticated: true, isLoading: false });
    } catch {
      localStorage.removeItem('aero_admin_user');
      set({ user: null, isAuthenticated: false, isLoading: false });
    }
  },

  login: async (email, password) => {
    set({ isLoading: true });
    try {
      const response = await authApi.login({ email, password });
      const user = response?.user || response?.data?.user;
      if (!user) throw new Error('Không nhận được hồ sơ người dùng từ máy chủ.');
      if (!isAdminUser(user)) {
        await authApi.logout();
        throw new Error('Tài khoản không có vai trò ADMIN.');
      }
      localStorage.setItem('aero_admin_user', JSON.stringify(user));
      set({ user, isAuthenticated: true, isLoading: false });
      return user;
    } catch (error) {
      set({ user: null, isAuthenticated: false, isLoading: false });
      throw error;
    }
  },

  logout: async () => {
    try {
      await authApi.logout();
    } finally {
      localStorage.removeItem('aero_admin_user');
      set({ user: null, isAuthenticated: false, isLoading: false });
    }
  },
}));

export default useAuthStore;
