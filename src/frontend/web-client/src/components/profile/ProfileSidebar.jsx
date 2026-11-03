import React from 'react';
import { User, Receipt, Plane, Award, RotateCcw, LogOut, ChevronRight, ShieldCheck, Sparkles } from 'lucide-react';
import { navigate } from '../../utils/navigation';
import { useAuthStore } from '../../stores/useAuthStore';
import './ProfileSidebar.css';

export default function ProfileSidebar({ activeRoute, userProfile, loyaltyData }) {
  const { logout } = useAuthStore();

  const navItems = [
    {
      id: 'account',
      title: 'Quản lý tài khoản',
      desc: 'Hồ sơ & bảo mật',
      icon: User,
      href: '/me?menu=account',
      isActive: activeRoute === 'account' || activeRoute === 'security',
    },
    {
      id: 'purchased',
      title: 'Danh sách giao dịch',
      desc: 'Lịch sử thanh toán & lỗi',
      icon: Receipt,
      href: '/purchased',
      isActive: activeRoute === 'purchased',
    },
    {
      id: 'mybooking',
      title: 'Vé đã đặt',
      desc: 'Hành trình hoàn thành',
      icon: Plane,
      href: '/mybooking',
      isActive: activeRoute === 'mybooking',
    },
    {
      id: 'loyalty',
      title: 'Khách hàng thân thiết',
      desc: 'Dặm thưởng & Vouchers',
      icon: Award,
      href: '/loyalty/points',
      isActive: activeRoute === 'loyalty' || activeRoute === 'loyalty-points' || activeRoute === 'loyalty-vouchers',
    },
    {
      id: 'refund',
      title: 'Thanh toán & Hoàn tiền',
      desc: 'Tra cứu & yêu cầu hoàn tiền',
      icon: RotateCcw,
      href: '/payment/refund',
      isActive: activeRoute === 'refund',
    },
  ];

  return (
    <aside className="profile-sidebar">
      {/* 1. User Profile Mini Card */}
      <div className="profile-card">
        <div className="profile-card-header">
          <div className="profile-avatar-circle">
            {userProfile?.fullName ? userProfile.fullName[0].toUpperCase() : 'A'}
          </div>
          <div className="profile-user-info">
            <h3 className="profile-user-name">
              {userProfile?.fullName || 'Hành khách AERO'}
            </h3>
            <p className="profile-user-email">
              {userProfile?.email}
            </p>
            <div className="profile-tier-badge">
              <Sparkles size={12} />
              <span>Hạng {loyaltyData?.tier || 'GOLD'}</span>
            </div>
          </div>
        </div>

        {/* Miles Balance Banner */}
        <div className="profile-miles-summary">
          <div>
            <span className="profile-miles-label">Dặm tích lũy</span>
            <div className="profile-miles-val">
              {(loyaltyData?.points || 0).toLocaleString('vi-VN')} <span className="profile-miles-unit">dặm</span>
            </div>
          </div>
          <div className="profile-miles-tag">
            Khả dụng
          </div>
        </div>
      </div>

      {/* 2. Main Navigation Items */}
      <nav className="profile-nav-list" aria-label="Menu chức năng tài khoản">
        {navItems.map((item) => {
          const Icon = item.icon;
          const active = item.isActive;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => navigate(item.href)}
              className={`profile-nav-btn ${active ? 'active' : ''}`}
            >
              <div className="profile-nav-item-left">
                <div className="profile-nav-icon-wrap">
                  <Icon size={16} />
                </div>
                <div>
                  <div className="profile-nav-title">{item.title}</div>
                  <div className="profile-nav-desc">{item.desc}</div>
                </div>
              </div>
              <ChevronRight size={16} className="profile-nav-arrow" />
            </button>
          );
        })}

        {/* Logout Action */}
        <div className="profile-nav-divider" />
        <button
          type="button"
          onClick={logout}
          className="profile-logout-btn"
        >
          <div className="profile-logout-icon-wrap">
            <LogOut size={16} />
          </div>
          <span>Đăng xuất tài khoản</span>
        </button>
      </nav>

      {/* Security Tip Footer */}
      <div className="profile-sidebar-security-note">
        <ShieldCheck size={16} style={{ flexShrink: 0, marginTop: '2px' }} />
        <span>
          Dữ liệu vé bay và giao dịch thanh toán được bảo mật theo tiêu chuẩn PCI-DSS & Saga Distributed Transaction.
        </span>
      </div>
    </aside>
  );
}
