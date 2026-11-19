import React from 'react';
import {
  LayoutDashboard,
  PlaneTakeoff,
  MapPin,
  Building2,
  Plane,
  Ticket,
  TicketPercent,
  Award,
  Users,
  Megaphone,
  BarChart3,
  Activity,
  Gauge,
  ExternalLink,
} from 'lucide-react';
import { navigate, useCurrentRoute } from '../../utils/navigation';
import { useAuthStore } from '../../stores/useAuthStore';
import logoImg from '../../assets/logo.png';
import './Sidebar.css';

export default function Sidebar() {
  const { pathname } = useCurrentRoute();
  const { user } = useAuthStore();

  const navGroups = [
    {
      title: 'TỔNG QUAN',
      items: [
        { label: 'Bảng điều khiển', path: '/dashboard', icon: LayoutDashboard },
      ],
    },
    {
      title: 'HẠ TẦNG & LỊCH BAY',
      items: [
        { label: 'Chuyến bay', path: '/flights', icon: PlaneTakeoff },
        { label: 'Sân bay', path: '/airports', icon: MapPin },
        { label: 'Hãng hàng không', path: '/airlines', icon: Building2 },
        { label: 'Đội máy bay', path: '/planes', icon: Plane },
      ],
    },
    {
      title: 'GIAO DỊCH & VÉ',
      items: [
        { label: 'Đơn đặt vé & Saga', path: '/bookings', icon: Ticket },
      ],
    },
    {
      title: 'KHÁCH HÀNG & ƯU ĐÃI',
      items: [
        { label: 'Mã giảm giá Voucher', path: '/vouchers', icon: TicketPercent },
        { label: 'Quy tắc thăng hạng', path: '/tier-rules', icon: Award },
        { label: 'Quản lý người dùng', path: '/users', icon: Users },
        { label: 'Chiến dịch thông báo', path: '/campaigns', icon: Megaphone },
      ],
    },
    {
      title: 'BÁO CÁO & THỐNG KÊ',
      items: [
        { label: 'Báo cáo doanh thu & tải', path: '/reports', icon: BarChart3 },
      ],
    },
    {
      title: 'GIÁM SÁT HỆ THỐNG',
      items: [
        { label: 'Grafana Dashboard', path: '/grafana/', icon: Activity, external: true },
        { label: 'Prometheus Metrics', path: '/prometheus/', icon: Gauge, external: true },
      ],
    },
  ];

  const getExternalMonitoringUrl = (targetPath) => {
    const activeToken = localStorage.getItem('aero_admin_token') || '';
    const gatewayOrigin =
      import.meta.env.VITE_GATEWAY_URL ||
      (typeof window !== 'undefined'
        ? `${window.location.protocol}//${window.location.hostname}`
        : 'http://localhost');
    const baseUrl = `${gatewayOrigin.replace(/\/+$/, '')}${targetPath}`;
    return activeToken ? `${baseUrl}?token=${encodeURIComponent(activeToken)}` : baseUrl;
  };

  const handleNav = (e, item) => {
    if (item.external) {
      const activeToken = localStorage.getItem('aero_admin_token');
      if (activeToken && typeof document !== 'undefined') {
        document.cookie = `aero_access_token=${encodeURIComponent(activeToken)}; path=/; max-age=86400; SameSite=Lax`;
        document.cookie = `aero_admin_token=${encodeURIComponent(activeToken)}; path=/; max-age=86400; SameSite=Lax`;
      }
      return;
    }
    e.preventDefault();
    navigate(item.path);
  };

  return (
    <aside className="admin-sidebar">
      <div className="sidebar-header">
        <img src={logoImg} alt="AERO Logo" className="sidebar-logo" />
        <div className="sidebar-brand-text">
          <span className="brand-title">AERO Portal</span>
          <span className="brand-subtitle">Quản trị Hệ thống Hàng không</span>
        </div>
      </div>

      <nav className="sidebar-nav">
        {navGroups.map((group, gIdx) => (
          <div key={gIdx} className="nav-group">
            <div className="nav-group-title">{group.title}</div>
            <ul className="nav-list">
              {group.items.map((item, iIdx) => {
                const Icon = item.icon;
                const isActive =
                  !item.external &&
                  (pathname === item.path || (item.path !== '/dashboard' && pathname.startsWith(item.path)));
                const href = item.external ? getExternalMonitoringUrl(item.path) : item.path;
                return (
                  <li key={iIdx}>
                    <a
                      href={href}
                      target={item.external ? '_blank' : undefined}
                      rel={item.external ? 'noopener noreferrer' : undefined}
                      className={`nav-item-link ${isActive ? 'active' : ''}`}
                      onClick={(e) => handleNav(e, item)}
                    >
                      <Icon size={18} />
                      <span className="nav-item-label">{item.label}</span>
                      {item.external && <ExternalLink size={14} className="nav-item-external-icon" />}
                    </a>
                  </li>
                );
              })}
            </ul>
          </div>
        ))}
      </nav>

      <div className="sidebar-footer">
        <div className="user-snippet">
          <div className="user-avatar">
            {user?.fullName ? user.fullName.charAt(0).toUpperCase() : 'A'}
          </div>
          <div className="user-info">
            <div className="user-name" title={user?.fullName || user?.email}>
              {user?.fullName || 'Quản trị viên'}
            </div>
            <div className="user-role-badge">ADMIN ROLE</div>
          </div>
        </div>
      </div>
    </aside>
  );
}

