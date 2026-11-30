import { create } from 'zustand';
import { authApi } from '../api/authApi';
import { loyaltyApi } from '../api/loyaltyApi';
import { connectSocket, disconnectSocket } from '../services/socketClient';
import { useToastStore } from './useToastStore';

const emptyLoyalty = { tier: 'SILVER', points: 0, pointsBalance: 0 };

export const useAuthStore = create((set) => ({
  user: null,
  loyalty: emptyLoyalty,
  isAuthenticated: false,
  isAuthModalOpen: false,
  authMode: 'login',
  isLoading: false,
  error: null,
  successMessage: null,

  openAuthModal: (mode = 'login') => set({
    isAuthModalOpen: true, authMode: mode, error: null, successMessage: null,
  }),
  closeAuthModal: () => set({ isAuthModalOpen: false, error: null, successMessage: null }),
  setAuthMode: (mode) => set({ authMode: mode, error: null, successMessage: null }),
  setUser: (user) => set({ user }),

  initAuth: async () => {
    try {
      const user = await authApi.getMe();
      if (!user) throw new Error('Session profile is unavailable');
      set({ user, isAuthenticated: true });
      connectSocket();
      try {
        const loyalty = await loyaltyApi.getMyLoyaltyProfile();
        if (loyalty) set({ loyalty: { ...loyalty, points: loyalty.points ?? loyalty.pointsBalance ?? 0 } });
      } catch {
        // Loyalty enrollment may not exist yet.
      }
    } catch {
      disconnectSocket();
      localStorage.removeItem('aero_user_profile');
      set({ user: null, loyalty: emptyLoyalty, isAuthenticated: false });
    }
  },

  login: async (email, password) => {
    set({ isLoading: true, error: null, successMessage: null });
    try {
      const result = await authApi.login({ email, password });
      const user = result?.user || null;
      connectSocket();
      set({ user, isAuthenticated: true, isAuthModalOpen: false });
      sessionStorage.setItem('aero_flash_toast', JSON.stringify({
        type: 'success', message: `Đăng nhập thành công! Chào mừng ${user?.fullName || email} quay lại.`
      }));
      window.location.reload();
    } catch (error) {
      const message = error.message || 'Đăng nhập thất bại.';
      set({ error: message });
      useToastStore.getState().showToast(message, 'error', 3000);
    } finally {
      set({ isLoading: false });
    }
  },

  register: async (userData) => {
    set({ isLoading: true, error: null, successMessage: null });
    try {
      const result = await authApi.register(userData);
      const message = 'Đăng ký thành công! Vui lòng kiểm tra email để kích hoạt.';
      set({ authMode: 'login', successMessage: message });
      useToastStore.getState().showToast(message, 'success', 4000);
      return result;
    } catch (error) {
      const message = error.message || 'Đăng ký thất bại.';
      set({ error: message });
      useToastStore.getState().showToast(message, 'error', 3000);
      return null;
    } finally {
      set({ isLoading: false });
    }
  },

  loginWithGoogle: async (authCode) => {
    set({ isLoading: true, error: null });
    try {
      if (!authCode) {
        authApi.startGoogleOAuth();
        return;
      }
      const result = await authApi.loginWithGoogle(authCode);
      connectSocket();
      set({ user: result?.user || null, isAuthenticated: true, isAuthModalOpen: false });
      window.location.reload();
    } catch (error) {
      const message = error.message || 'Đăng nhập Google không thành công.';
      set({ error: message });
      useToastStore.getState().showToast(message, 'error', 3000);
    } finally {
      set({ isLoading: false });
    }
  },

  logout: async () => {
    disconnectSocket();
    try {
      await authApi.logout();
    } catch {
      // The server may already have expired the session.
    }
    localStorage.removeItem('aero_user_profile');
    set({ user: null, loyalty: emptyLoyalty, isAuthenticated: false });
    window.location.href = '/';
  },
}));

export default useAuthStore;
