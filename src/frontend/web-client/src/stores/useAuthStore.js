import { create } from 'zustand';
import { authApi } from '../api/authApi';
import { loyaltyApi } from '../api/loyaltyApi';
import { connectSocket, disconnectSocket } from '../services/socketClient';
import { useToastStore } from './useToastStore';

const syncClientAuthCookie = (token) => {
  if (typeof document === 'undefined') return;
  if (token) {
    document.cookie = `aero_access_token=${encodeURIComponent(token)}; path=/; max-age=86400; SameSite=Lax`;
  } else {
    document.cookie = 'aero_access_token=; path=/; max-age=0; SameSite=Lax';
  }
};

export const useAuthStore = create((set) => ({
  user: null,
  loyalty: { tier: 'SILVER', points: 0, pointsBalance: 0 },
  isAuthenticated: false,
  isAuthModalOpen: false,
  authMode: 'login', // 'login' | 'register'
  isLoading: false,
  error: null,
  successMessage: null,

  openAuthModal: (mode = 'login') => set({
    isAuthModalOpen: true,
    authMode: mode,
    error: null,
    successMessage: null,
  }),

  closeAuthModal: () => set({
    isAuthModalOpen: false,
    error: null,
    successMessage: null,
  }),

  setAuthMode: (mode) => set({
    authMode: mode,
    error: null,
    successMessage: null,
  }),

  setUser: (userData) => set((state) => {
    if (!userData) {
      localStorage.removeItem('aero_user_profile');
      return { user: null };
    }
    const nextUser = state.user ? { ...state.user, ...userData } : userData;
    localStorage.setItem('aero_user_profile', JSON.stringify(nextUser));
    return { user: nextUser };
  }),

  // Khởi tạo phiên đăng nhập từ localStorage khi reload trang
  initAuth: async () => {
    const token = localStorage.getItem('aero_access_token');
    if (!token) {
      syncClientAuthCookie(null);
      disconnectSocket();
      set({ user: null, isAuthenticated: false });
      return;
    }

    syncClientAuthCookie(token);

    // Nạp trước dữ liệu người dùng từ cache để giao diện hiển thị ngay lập tức
    try {
      const cached = localStorage.getItem('aero_user_profile');
      if (cached) {
        set({ user: JSON.parse(cached), isAuthenticated: true });
      }
    } catch {
      // Ignored
    }

    try {
      const user = await authApi.getMe();
      if (user) {
        localStorage.setItem('aero_user_profile', JSON.stringify(user));
        set({ user, isAuthenticated: true });

        const activeToken = localStorage.getItem('aero_access_token') || token;
        syncClientAuthCookie(activeToken);
        connectSocket(activeToken);

        // Nạp thông tin điểm & hạng thành viên nếu có
        try {
          const loyalty = await loyaltyApi.getMyLoyaltyProfile();
          if (loyalty) {
            set({
              loyalty: {
                ...loyalty,
                points: loyalty.points ?? loyalty.pointsBalance ?? 0,
              },
            });
          }
        } catch {
          // Chưa có loyalty profile hoặc service chưa sẵn sàng
        }
      }
    } catch {
      // Token hết hạn hoặc không hợp lệ -> xóa sạch token và ngắt socket
      disconnectSocket();
      localStorage.removeItem('aero_access_token');
      localStorage.removeItem('aero_refresh_token');
      localStorage.removeItem('aero_user_profile');
      syncClientAuthCookie(null);
      set({
        user: null,
        loyalty: { tier: 'SILVER', points: 0, pointsBalance: 0 },
        isAuthenticated: false,
      });
    }
  },

  // Đăng nhập Local (Email + Mật khẩu)
  login: async (email, password) => {
    set({ isLoading: true, error: null, successMessage: null });
    try {
      const result = await authApi.login({ email, password });
      if (result?.accessToken) {
        localStorage.setItem('aero_access_token', result.accessToken);
        syncClientAuthCookie(result.accessToken);
        connectSocket(result.accessToken);
      }
      if (result?.refreshToken) {
        localStorage.setItem('aero_refresh_token', result.refreshToken);
      }

      // Backend trả về userProfile trong data object (POST /api/v1/auth/login)
      const userProfile = result?.userProfile || result?.user || null;
      if (userProfile) {
        localStorage.setItem('aero_user_profile', JSON.stringify(userProfile));
      }

      set({
        user: userProfile,
        isAuthenticated: true,
        isAuthModalOpen: false,
        error: null,
      });

      // Lưu flash message vào sessionStorage để hiển thị popup sau khi reload trang
      sessionStorage.setItem('aero_flash_toast', JSON.stringify({
        type: 'success',
        message: `Đăng nhập thành công! Chào mừng ${userProfile?.fullName || email} quay lại.`
      }));

      // Reload lại trang theo yêu cầu để cập nhật toàn bộ Navbar và các trạng thái
      window.location.reload();
    } catch (err) {
      let errorMsg = err.message || 'Đăng nhập thất bại. Vui lòng kiểm tra lại email và mật khẩu.';
      if (errorMsg === 'Invalid email or password') {
        errorMsg = 'Email hoặc mật khẩu không chính xác. Vui lòng thử lại.';
      }
      set({ error: errorMsg });
      // Lập tức hiện popup notification báo lỗi, tự động slidedown biến mất sau 3s
      useToastStore.getState().showToast(errorMsg, 'error', 3000);
    } finally {
      set({ isLoading: false });
    }
  },

  // Đăng ký tài khoản Local (POST /api/v1/auth/register)
  register: async (userData) => {
    set({ isLoading: true, error: null, successMessage: null });
    try {
      const result = await authApi.register(userData);
      const successMsg = 'Đăng ký tài khoản thành công! Vui lòng kiểm tra email để kích hoạt hoặc đăng nhập.';
      set({
        authMode: 'login',
        successMessage: successMsg,
        error: null,
      });
      useToastStore.getState().showToast(successMsg, 'success', 4000);
      return result;
    } catch (err) {
      const errorMsg = err.message || 'Đăng ký tài khoản thất bại. Vui lòng kiểm tra lại thông tin.';
      set({ error: errorMsg });
      useToastStore.getState().showToast(errorMsg, 'error', 3000);
    } finally {
      set({ isLoading: false });
    }
  },

  // Bắt đầu luồng Google OAuth2
  loginWithGoogle: async (authCode) => {
    set({ isLoading: true, error: null, successMessage: null });
    try {
      if (authCode) {
        const result = await authApi.loginWithGoogle(authCode);
        if (result?.accessToken) {
          localStorage.setItem('aero_access_token', result.accessToken);
          syncClientAuthCookie(result.accessToken);
          connectSocket(result.accessToken);
        }
        if (result?.refreshToken) {
          localStorage.setItem('aero_refresh_token', result.refreshToken);
        }
        const userProfile = result?.userProfile || result?.user || null;
        if (userProfile) {
          localStorage.setItem('aero_user_profile', JSON.stringify(userProfile));
        }
        set({
          user: userProfile,
          isAuthenticated: true,
          isAuthModalOpen: false,
          error: null,
        });

        sessionStorage.setItem('aero_flash_toast', JSON.stringify({
          type: 'success',
          message: `Đăng nhập Google thành công! Chào mừng ${userProfile?.fullName || 'bạn'}.`
        }));

        window.location.reload();
      } else {
        authApi.startGoogleOAuth();
      }
    } catch (err) {
      const errorMsg = err.message || 'Đăng nhập Google không thành công.';
      set({ error: errorMsg });
      useToastStore.getState().showToast(errorMsg, 'error', 3000);
    } finally {
      set({ isLoading: false });
    }
  },

  // Đăng xuất
  logout: async () => {
    disconnectSocket();
    try {
      await authApi.logout();
    } catch {
      // Bỏ qua lỗi mạng khi logout
    }
    localStorage.removeItem('aero_access_token');
    localStorage.removeItem('aero_refresh_token');
    localStorage.removeItem('aero_user_profile');
    syncClientAuthCookie(null);
    set({
      user: null,
      loyalty: { tier: 'SILVER', points: 0, pointsBalance: 0 },
      isAuthenticated: false,
    });
    sessionStorage.setItem('aero_flash_toast', JSON.stringify({
      type: 'info',
      message: 'Bạn đã đăng xuất tài khoản.'
    }));
    window.location.reload();
    window.location.href = '/';
  },
}));

export default useAuthStore;
