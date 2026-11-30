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
import PolicyPage from './pages/PolicyPage';
import PromotionsPage from './pages/PromotionsPage';
import VerifyEmailPage from './pages/VerifyEmailPage';
import { useCurrentRoute, navigate } from './utils/navigation';
import { useAuthStore } from './stores/useAuthStore';
import { useToastStore } from './stores/useToastStore';

const POLICY_ROUTES = new Set([
  '/terms',
  '/privacy',
  '/refund-policy',
  '/baggage-policy',
  '/help',
  '/contactus',
]);

export default function App() {
  const [isPnrModalOpen, setIsPnrModalOpen] = useState(false);
  const { pathname } = useCurrentRoute();
  const initAuth = useAuthStore((state) => state.initAuth);
  const showToast = useToastStore((state) => state.showToast);

  // Khởi tạo phiên đăng nhập từ HttpOnly cookie session khi tải ứng dụng,
  // Google OAuth returns only a success marker; tokens remain in HttpOnly cookies.
  // và hiển thị flash notification từ sessionStorage nếu có
  useEffect(() => {
    const searchParams = new URLSearchParams(window.location.search);
    const isVerifyEmailRoute = window.location.pathname === '/verify-email';
    const authSuccess = !isVerifyEmailRoute && searchParams.get('auth') === 'success';
    const authError = searchParams.get('authError');

    if (authSuccess) {
      window.history.replaceState({}, '', window.location.pathname);
      showToast('Đăng nhập Google thành công! Chào mừng bạn quay lại.', 'success', 3000);
    } else if (authError) {
      window.history.replaceState({}, '', window.location.pathname);
      showToast(`Đăng nhập Google thất bại: ${authError}`, 'error', 4000);
    } else {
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
    if (pathname === '/verify-email') {
      return <VerifyEmailPage />;
    }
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
    if (pathname === '/promotions' || pathname === '/ads') {
      return <PromotionsPage />;
    }
    if (POLICY_ROUTES.has(pathname)) {
      return <PolicyPage />;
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
      {/* Global Toast Popup Notification */}
      <ToastNotification />

      {/* Header Navbar */}
      <Navbar onOpenPnrModal={handleOpenPnrModal} />

      {/* Global Auth Modal */}
      <AuthModal />

      {/* Main Content Router */}
      {renderCurrentPage()}

      {/* Footer */}
      <Footer />
    </div>
  );
}
