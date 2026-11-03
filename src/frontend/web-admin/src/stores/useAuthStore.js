import { create } from 'zustand';
import authApi from '../api/authApi';

export const useAuthStore = create((set, get) => ({
  user: null,
  token: localStorage.getItem('aero_admin_token') || null,
  isAuthenticated: !!localStorage.getItem('aero_admin_token'),
  isLoading: true,

  initAuth: async () => {
    const token = localStorage.getItem('aero_admin_token');
    const storedUser = localStorage.getItem('aero_admin_user');

    if (!token) {
      set({ user: null, token: null, isAuthenticated: false, isLoading: false });
      return;
    }

    if (storedUser) {
      try {
        const parsed = JSON.parse(storedUser);
        set({ user: parsed, token, isAuthenticated: true });
      } catch {
        // Ignored
      }
    }

    try {
      const profileRes = await authApi.getMe();
      const user = profileRes?.userProfile || profileRes?.user || profileRes;
      const role = user?.role || (Array.isArray(user?.roles) && user.roles[0]);
      const isAdmin = role === 'ADMIN' || (Array.isArray(user?.roles) && user.roles.includes('ADMIN'));

      if (!isAdmin) {
        localStorage.removeItem('aero_admin_token');
        localStorage.removeItem('aero_admin_refresh_token');
        localStorage.removeItem('aero_admin_user');
        set({ user: null, token: null, isAuthenticated: false, isLoading: false });
        return;
      }
      localStorage.setItem('aero_admin_user', JSON.stringify(user));
      set({ user, token, isAuthenticated: true, isLoading: false });
    } catch (err) {
      if (err?.message?.includes('401') || err?.response?.status === 401) {
        localStorage.removeItem('aero_admin_token');
        localStorage.removeItem('aero_admin_refresh_token');
        localStorage.removeItem('aero_admin_user');
        set({ user: null, token: null, isAuthenticated: false, isLoading: false });
      } else {
        set({ isLoading: false });
      }
    }
  },

  login: async (email, password) => {
    set({ isLoading: true });
    try {
      const res = await authApi.login({ email, password });
      // Hỗ trợ cả chuẩn response { userProfile } từ Identity Service và { user } từ SRS/APIs
      const user = res?.userProfile || res?.user || res?.data?.userProfile || res?.data?.user;

      if (!user) {
        throw new Error('Không nhận được dữ liệu hồ sơ người dùng từ máy chủ.');
      }

      const role = user.role || (Array.isArray(user.roles) && user.roles[0]);
      const isAdmin = role === 'ADMIN' || (Array.isArray(user.roles) && user.roles.includes('ADMIN'));

      if (!isAdmin) {
        throw new Error('Tài khoản của bạn không có vai trò Quản trị viên (ADMIN).');
      }

      const accessToken = res.accessToken || res.data?.accessToken || res.tokens?.accessToken;
      const refreshToken = res.refreshToken || res.data?.refreshToken || res.tokens?.refreshToken;

      localStorage.setItem('aero_admin_token', accessToken);
      if (refreshToken) {
        localStorage.setItem('aero_admin_refresh_token', refreshToken);
      }
      localStorage.setItem('aero_admin_user', JSON.stringify(user));

      set({
        user,
        token: accessToken,
        isAuthenticated: true,
        isLoading: false,
      });
      return user;
    } catch (err) {
      set({ isLoading: false });
      throw err;
    }
  },

  logout: async () => {
    try {
      await authApi.logout();
    } catch {
      // Ignored
    } finally {
      localStorage.removeItem('aero_admin_token');
      localStorage.removeItem('aero_admin_refresh_token');
      localStorage.removeItem('aero_admin_user');
      set({ user: null, token: null, isAuthenticated: false, isLoading: false });
    }
  },
}));

export default useAuthStore;

