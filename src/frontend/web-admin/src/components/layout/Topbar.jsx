import React from 'react';
import { LogOut, ShieldCheck } from 'lucide-react';
import { useAuthStore } from '../../stores/useAuthStore';
import { useToastStore } from '../../stores/useToastStore';
import { useCurrentRoute } from '../../utils/navigation';
import './Topbar.css';

export default function Topbar() {
  const { pathname } = useCurrentRoute();
  const { logout, user } = useAuthStore();
  const { showToast } = useToastStore();

  const getPageTitle = () => {
    if (pathname === '/dashboard') return 'Bảng điều khiển Tổng quan';
    if (pathname.startsWith('/flights')) return 'Quản lý Lịch trình Chuyến bay';
    if (pathname.startsWith('/airports')) return 'Quản lý Danh mục Sân bay';
    if (pathname.startsWith('/airlines')) return 'Quản lý Hãng hàng không';
    if (pathname.startsWith('/planes')) return 'Quản lý Đội tàu bay';
    if (pathname.startsWith('/bookings')) return 'Quản lý Đơn đặt chỗ & Điều phối Saga';
    if (pathname.startsWith('/vouchers')) return 'Chương trình Ưu đãi Voucher';
    if (pathname.startsWith('/tier-rules')) return 'Cấu hình Quy tắc Thăng hạng Thành viên';
    if (pathname.startsWith('/users')) return 'Phân quyền & Tài khoản Người dùng';
    if (pathname.startsWith('/campaigns')) return 'Chiến dịch Thông báo Email';
    if (pathname.startsWith('/reports')) return 'Báo cáo Kinh doanh & Tải trọng';
    return 'Hệ thống Quản trị AERO_SOA';
  };

  const handleLogout = async () => {
    await logout();
    showToast('Đã đăng xuất khỏi phiên quản trị an toàn.', 'info');
  };

  return (
    <header className="admin-topbar">
      <div className="topbar-left">
        <h1 className="topbar-title">{getPageTitle()}</h1>
      </div>

      <div className="topbar-right">
        <div className="system-status-indicator" title="API Gateway kết nối bình thường">
          <span className="status-dot-pulse" />
          <span>Gateway: ACTIVE</span>
        </div>

        <div className="topbar-divider" />

        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
          <ShieldCheck size={18} color="var(--primary)" />
          <span style={{ fontSize: '13px', fontWeight: 600 }}>{user?.fullName || user?.email}</span>
        </div>

        <button
          type="button"
          className="logout-btn"
          onClick={handleLogout}
          title="Đăng xuất khỏi hệ thống"
        >
          <LogOut size={16} />
          <span>Đăng xuất</span>
        </button>
      </div>
    </header>
  );
}

