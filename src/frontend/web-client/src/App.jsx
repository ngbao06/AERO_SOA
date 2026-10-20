import React, { useState, useEffect } from 'react';
import Navbar from './components/layout/Navbar';
import Footer from './components/layout/Footer';
import AuthModal from './components/auth/AuthModal';
import ToastNotification from './components/common/ToastNotification';
import HomePage from './pages/HomePage';
import FlightSearchPage from './pages/FlightSearchPage';
import PassengerBookingPage from './pages/PassengerBookingPage';
import SeatSelectionPage from './pages/SeatSelectionPage';
import PaymentBookingPage from './pages/PaymentBookingPage';
import BookingResultPage from './pages/BookingResultPage';
import ProfilePage from './pages/ProfilePage';
import { useCurrentRoute, navigate } from './utils/navigation';
import { useAuthStore } from './stores/useAuthStore';
import { useToastStore } from './stores/useToastStore';

export default function App() {
  const [isPnrModalOpen, setIsPnrModalOpen] = useState(false);
  const { pathname } = useCurrentRoute();
  const initAuth = useAuthStore((state) => state.initAuth);
  const showToast = useToastStore((state) => state.showToast);

  // Khởi tạo phiên đăng nhập từ localStorage khi tải ứng dụng,
  // xử lý callback redirect từ Google OAuth (?accessToken=...&refreshToken=...)
  // hoặc flash notification từ sessionStorage
  useEffect(() => {
    // 1. Kiểm tra tham số trả về từ Google OAuth redirect trên URL
    const searchParams = new URLSearchParams(window.location.search);
    const tokenFromUrl = searchParams.get('accessToken') || searchParams.get('token');
    const refreshFromUrl = searchParams.get('refreshToken');
    const authError = searchParams.get('authError');

    if (tokenFromUrl) {
      localStorage.setItem('aero_access_token', tokenFromUrl);
      if (refreshFromUrl) {
        localStorage.setItem('aero_refresh_token', refreshFromUrl);
      }
      window.history.replaceState({}, '', window.location.pathname);
      showToast('Đăng nhập Google thành công! Chào mừng bạn quay lại.', 'success', 3000);
    } else if (authError) {
      window.history.replaceState({}, '', window.location.pathname);
      showToast(`Đăng nhập Google thất bại: ${authError}`, 'error', 4000);
    } else {
      // 2. Kiểm tra flash toast từ sessionStorage
      try {
        const flash = sessionStorage.getItem('aero_flash_toast');
        if (flash) {
          sessionStorage.removeItem('aero_flash_toast');
          const parsed = JSON.parse(flash);
          if (parsed?.message) {
            showToast(parsed.message, parsed.type || 'success', 3000);
          }
        }
      } catch {
        // Ignored
      }
    }

    // 3. Tải thông tin người dùng và trạng thái auth
    initAuth();
  }, [initAuth, showToast]);

  const handleOpenPnrModal = () => {
    if (pathname !== '/') {
      navigate('/');
    }
    setIsPnrModalOpen(true);
  };

  // Điều hướng hiển thị trang dựa trên pathname
  const renderCurrentPage = () => {
    if (pathname === '/flights' || pathname.startsWith('/flights/search')) {
      return <FlightSearchPage />;
    }
    if (pathname === '/booking/passengers') {
      return <PassengerBookingPage />;
    }
    if (pathname.startsWith('/booking/seats')) {
      return <SeatSelectionPage />;
    }
    if (pathname.startsWith('/booking/payment')) {
      return <PaymentBookingPage />;
    }
    if (pathname.startsWith('/booking/result')) {
      return <BookingResultPage />;
    }
    if (
      pathname === '/me' ||
      pathname === '/account' ||
      pathname === '/purchased' ||
      pathname === '/mybooking' ||
      pathname.startsWith('/loyalty') ||
      pathname.startsWith('/payment') ||
      pathname === '/refund'
    ) {
      return <ProfilePage />;
    }
    return (
      <HomePage
        isPnrModalOpen={isPnrModalOpen}
        onClosePnrModal={() => setIsPnrModalOpen(false)}
      />
    );
  };

  return (
    <div className="app-container">
      {/* 0. Global Toast Popup Notification (Tự động slidedown & biến mất sau 3s) */}
      <ToastNotification />

      {/* 1. Header Navbar */}
      <Navbar onOpenPnrModal={handleOpenPnrModal} />

      {/* 2. Global Auth Modal (Login / Register / Google OAuth2) */}
      <AuthModal />

      {/* 3. Main Content Router */}
      {renderCurrentPage()}

      {/* 4. Footer */}
      <Footer />
    </div>
  );
}
