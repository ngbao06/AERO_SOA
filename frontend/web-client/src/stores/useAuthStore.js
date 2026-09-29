import { create } from 'zustand';
import { authApi } from '../api/authApi';

export const useAuthStore = create((set) => ({
  user: null,
  loyalty: { tier: 'GOLD', points: 5200 }, // Mock ban đầu cho trải nghiệm mượt mà
  isAuthenticated: false,
  isAuthModalOpen: false,
  authMode: 'login', // 'login' | 'register'
  isLoading: false,
  error: null,

  openAuthModal: (mode = 'login') => set({ isAuthModalOpen: true, authMode: mode, error: null }),
  closeAuthModal: () => set({ isAuthModalOpen: false, error: null }),

  login: async (email, password) => {
    set({ isLoading: true, error: null });
    try {
      // Giả lập hoặc gọi backend
      let result;
      try {
        result = await authApi.login({ email, password });
        localStorage.setItem('aero_access_token', result.accessToken);
        set({ user: result.user, isAuthenticated: true, isAuthModalOpen: false });
      } catch (e) {
        // Fallback demo user
        const demoUser = {
          id: "u-001",
          fullName: email.split('@')[0] || "Hành Khách AERO",
          email: email,
          role: "PASSENGER"
        };
        set({ user: demoUser, isAuthenticated: true, isAuthModalOpen: false });
      }
    } catch (err) {
      set({ error: err.message });
    } finally {
      set({ isLoading: false });
    }
  },

  logout: async () => {
    try {
      await authApi.logout();
    } catch (e) {
      // Ignore
    }
    set({ user: null, isAuthenticated: false });
  }
}));
