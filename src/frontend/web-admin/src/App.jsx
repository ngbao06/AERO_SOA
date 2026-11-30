import React, { useEffect } from 'react';
import AdminLayout from './components/layout/AdminLayout';
import LoginPage from './pages/LoginPage';
import DashboardPage from './pages/DashboardPage';
import FlightsPage from './pages/FlightsPage';
import AirportsPage from './pages/AirportsPage';
import AirlinesPage from './pages/AirlinesPage';
import PlanesPage from './pages/PlanesPage';
import BookingsPage from './pages/BookingsPage';
import VouchersPage from './pages/VouchersPage';
import TierRulesPage from './pages/TierRulesPage';
import UsersPage from './pages/UsersPage';
import CampaignsPage from './pages/CampaignsPage';
import ReportsPage from './pages/ReportsPage';
import ToastNotification from './components/common/ToastNotification';
import { useCurrentRoute, navigate } from './utils/navigation';
import { useAuthStore } from './stores/useAuthStore';
import { Loader2 } from 'lucide-react';

export default function App() {
  const { pathname } = useCurrentRoute();
  const { isAuthenticated, isLoading, initAuth } = useAuthStore();

  useEffect(() => {
    initAuth();
  }, [initAuth]);

  // Khi đã đăng nhập mà đang ở trang /login hoặc /, tự động đồng bộ URL sang /dashboard
  useEffect(() => {
    if (isAuthenticated && (pathname === '/login' || pathname === '/')) {
      navigate('/dashboard');
    }
  }, [isAuthenticated, pathname]);

  // Loading state during auth initialization
  if (isLoading) {
    return (
      <div className="admin-auth-loading">
        <Loader2 size={36} color="var(--primary)" style={{ animation: 'spin 1s linear infinite' }} />
        <span style={{ fontSize: '14px', fontWeight: 600 }}>Đang kiểm tra phiên xác thực Quản trị...</span>
      </div>
    );
  }

  // Not logged in -> only allow login page
  if (!isAuthenticated) {
    return (
      <>
        <LoginPage />
        <ToastNotification />
      </>
    );
  }

  const renderCurrentPage = () => {
    if (pathname.startsWith('/flights')) return <FlightsPage />;
    if (pathname.startsWith('/airports')) return <AirportsPage />;
    if (pathname.startsWith('/airlines')) return <AirlinesPage />;
    if (pathname.startsWith('/planes')) return <PlanesPage />;
    if (pathname.startsWith('/bookings')) return <BookingsPage />;
    if (pathname.startsWith('/vouchers')) return <VouchersPage />;
    if (pathname.startsWith('/tier-rules')) return <TierRulesPage />;
    if (pathname.startsWith('/users')) return <UsersPage />;
    if (pathname.startsWith('/campaigns')) return <CampaignsPage />;
    if (pathname.startsWith('/reports')) return <ReportsPage />;
    return <DashboardPage />;
  };

  return (
    <AdminLayout>
      {renderCurrentPage()}
    </AdminLayout>
  );
}

