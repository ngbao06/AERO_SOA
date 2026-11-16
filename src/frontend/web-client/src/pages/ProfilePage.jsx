import React, { useMemo } from 'react';
import { Shield, LogIn } from 'lucide-react';
import { useAuthStore } from '../stores/useAuthStore';
import { useCurrentRoute, navigate } from '../utils/navigation';
import './ProfilePage.css';

import ProfileSidebar from '../components/profile/ProfileSidebar';
import AccountSecuritySection from '../components/profile/AccountSecuritySection';
import PurchasedTransactionsSection from '../components/profile/PurchasedTransactionsSection';
import MyBookingSection from '../components/profile/MyBookingSection';
import LoyaltySection from '../components/profile/LoyaltySection';
import PaymentRefundSection from '../components/profile/PaymentRefundSection';

export default function ProfilePage() {
  const { user, loyalty, isAuthenticated, openAuthModal } = useAuthStore();
  const { pathname, query } = useCurrentRoute();

  const { activeSection, subMenu, subTab } = useMemo(() => {
    if (pathname === '/purchased') {
      return { activeSection: 'purchased', subMenu: null, subTab: null };
    }
    if (pathname === '/mybooking') {
      return { activeSection: 'mybooking', subMenu: null, subTab: null };
    }
    if (pathname === '/loyalty/vouchers') {
      return { activeSection: 'loyalty', subMenu: null, subTab: 'vouchers' };
    }
    if (pathname.startsWith('/loyalty')) {
      return { activeSection: 'loyalty', subMenu: null, subTab: 'points' };
    }
    if (pathname === '/payment/refund' || pathname === '/refund') {
      return { activeSection: 'refund', subMenu: null, subTab: null };
    }

    const menuParam = query?.menu;
    if (menuParam === 'security') {
      return { activeSection: 'account', subMenu: 'security', subTab: null };
    }
    if (menuParam === 'notifications') {
      return { activeSection: 'account', subMenu: 'notifications', subTab: null };
    }
    return { activeSection: 'account', subMenu: 'account', subTab: null };
  }, [pathname, query]);

  return (
    <div className="profile-page-wrapper">
      <div className="profile-container">
        {!isAuthenticated && !user ? (
          <div className="profile-auth-prompt animate-fade-in">
            <div className="profile-auth-prompt-icon">
              <Shield size={32} />
            </div>
            <h2 className="profile-auth-prompt-title">
              Yêu cầu đăng nhập tài khoản
            </h2>
            <p className="profile-auth-prompt-desc">
              Vui lòng đăng nhập bằng Email hoặc Google OAuth để truy cập các dịch vụ quản lý tài khoản, xem danh sách vé đã đặt và dặm thưởng tích lũy.
            </p>
            <div className="profile-auth-prompt-actions">
              <button
                type="button"
                onClick={() => openAuthModal('login')}
                className="btn btn-primary"
              >
                <LogIn size={16} />
                <span>Đăng nhập ngay</span>
              </button>
              <button
                type="button"
                onClick={() => navigate('/')}
                className="btn btn-outline"
              >
                Về trang chủ
              </button>
            </div>
          </div>
        ) : (
          <div className="profile-layout-grid">
            <ProfileSidebar
              activeRoute={
                activeSection === 'loyalty'
                  ? `loyalty-${subTab}`
                  : activeSection === 'account'
                    ? subMenu
                    : activeSection
              }
              userProfile={user}
              loyaltyData={loyalty}
            />

            <main className="profile-main-content">
              {activeSection === 'account' && (
                <AccountSecuritySection
                  subMenu={subMenu}
                  initialProfile={user}
                />
              )}

              {activeSection === 'purchased' && (
                <PurchasedTransactionsSection />
              )}

              {activeSection === 'mybooking' && (
                <MyBookingSection />
              )}

              {activeSection === 'loyalty' && (
                <LoyaltySection subTab={subTab} />
              )}

              {activeSection === 'refund' && (
                <PaymentRefundSection />
              )}
            </main>
          </div>
        )}
      </div>
    </div>
  );
}
