import React from 'react';
import { User, Receipt, Plane, Award, RotateCcw, LogOut, ChevronRight, ShieldCheck, Sparkles } from 'lucide-react';
import { navigate } from '../../utils/navigation';
import { useAuthStore } from '../../stores/useAuthStore';
import './ProfileSidebar.css';

export default function ProfileSidebar({ activeRoute, userProfile, loyaltyData }) {
  const logout = useAuthStore((state) => state.logout);
  const pointsValue = loyaltyData?.pointsBalance ?? loyaltyData?.points ?? 0;
  const tierLabel = loyaltyData?.tier || 'SILVER';

  const navItems = [
    {
      id: 'account',
      title: 'Quản lý tài khoản',
      desc: 'Hồ sơ, bảo mật & thông báo',
      icon: User,
      href: '/me?menu=account',
      isActive: activeRoute === 'account' || activeRoute === 'security' || activeRoute === 'notifications',
    },
    {
      id: 'purchased',
      title: 'Danh sách giao dịch',
      desc: 'Lịch sử thanh toán & biên lai',
      icon: Receipt,
      href: '/purchased',
      isActive: activeRoute === 'purchased',
    },
    {
      id: 'mybooking',
      title: 'Vé đã đặt',
      desc: 'Quản lý đặt chỗ & hủy vé',
      icon: Plane,
      href: '/mybooking',
      isActive: activeRoute === 'mybooking',
    },
    {
      id: 'loyalty',
      title: 'Khách hàng thân thiết',
      desc: 'Điểm thưởng & Vouchers',
      icon: Award,
      href: '/loyalty/points',
      isActive: activeRoute === 'loyalty' || activeRoute === 'loyalty-points' || activeRoute === 'loyalty-vouchers',
    },
    {
      id: 'refund',
      title: 'Thanh toán & Hoàn tiền',
      desc: 'Theo dõi & yêu cầu hoàn tiền',
      icon: RotateCcw,
      href: '/payment/refund',
      isActive: activeRoute === 'refund',
    },
  ];

  return (
    <aside className="profile-sidebar">
      <div className="profile-card">
        <div className="profile-card-header">
          <div className="profile-avatar-circle">
            {userProfile?.fullName ? userProfile.fullName[0].toUpperCase() : 'U'}
          </div>
          <div className="profile-user-info">
            <h3 className="profile-user-name">
              {userProfile?.fullName || userProfile?.email || 'Thành viên AERO'}
            </h3>
            <p className="profile-user-email">
              {userProfile?.email || '—'}
            </p>
            <div className="profile-tier-badge">
              <Sparkles size={12} />
              <span>Hạng {tierLabel}</span>
            </div>
          </div>
        </div>

        <div className="profile-miles-summary">
          <div>
            <span className="profile-miles-label">Điểm tích lũy</span>
            <div className="profile-miles-val">
              {Number(pointsValue).toLocaleString('vi-VN')} <span className="profile-miles-unit">điểm</span>
            </div>
          </div>
          <div className="profile-miles-tag">
            Khả dụng
          </div>
        </div>
      </div>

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

      <div className="profile-sidebar-security-note">
        <ShieldCheck size={16} className="profile-sidebar-note-icon" />
        <span>
          Dữ liệu vé bay và giao dịch thanh toán được bảo vệ theo chuẩn JWT &amp; Saga Distributed Transaction.
        </span>
      </div>
    </aside>
  );
}
