import { create } from 'zustand';

export const useToastStore = create((set, get) => ({
  toast: null, // { id: number, message: string, type: 'success' | 'error' | 'info', isExiting: boolean }
  timerId: null,

  /**
   * Hiển thị popup toast notification
   * @param {string} message Nội dung thông báo
   * @param {'success' | 'error' | 'info'} type Loại thông báo
   * @param {number} duration Thời gian hiển thị (mặc định 3000ms = 3s)
   */
  showToast: (message, type = 'info', duration = 3000) => {
    const existingTimer = get().timerId;
    if (existingTimer) {
      clearTimeout(existingTimer);
    }

    const id = Date.now();
    set({
      toast: { id, message, type, isExiting: false },
    });

    const timerId = setTimeout(() => {
      get().hideToast();
    }, duration);

    set({ timerId });
  },

  /**
   * Đóng toast với hiệu ứng slide-exit
   */
  hideToast: () => {
    const current = get().toast;
    if (!current) return;

    // Kích hoạt animation thoát (slide down / fade out)
    set({ toast: { ...current, isExiting: true } });

    setTimeout(() => {
      set({ toast: null, timerId: null });
    }, 320);
  },
}));

export default useToastStore;

