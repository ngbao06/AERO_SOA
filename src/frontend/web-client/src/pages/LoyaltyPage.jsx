import React from 'react';
import { Award, Crown, ArrowLeft } from 'lucide-react';
import { useAuthStore } from '../stores/useAuthStore';
import { navigate } from '../utils/navigation';
import './PlaceholderPage.css';

export default function LoyaltyPage() {
  const { user, loyalty, isAuthenticated, openAuthModal } = useAuthStore();

  return (
    <div className="placeholder-page animate-fade-in">
      {/* Top Banner */}
      <section className="placeholder-hero">
        <div className="container placeholder-hero-content">
          <div className="placeholder-badge">
            <Crown size={14} />
            <span>Chương Trình Khách Hàng Thân Thiết</span>
          </div>
          <h1 className="placeholder-hero-title">AERO Loyalty Club</h1>
          <p className="placeholder-hero-desc">
            Tích lũy dặm bay sau mỗi hành trình hoàn thành và tận hưởng đặc quyền nâng hạng ghế Thương gia miễn phí.
          </p>
        </div>
      </section>

      {/* Main Content */}
      <div className="container">
        <div className="placeholder-card">
          <div className="placeholder-icon-wrap">
            <Award size={36} />
          </div>

          <h2 className="placeholder-title">Trung Tâm Hội Viên & Đổi Điểm Thưởng</h2>
          <p className="placeholder-desc">
            Khu vực quản lý điểm tích lũy, lịch sử dặm bay, đổi điểm lấy Voucher và thăng hạng thẻ 
            Silver, Gold, Diamond đang được hoàn thiện theo chuẩn FR-LOY của SRS.md.
          </p>

          {/* User Loyalty Status Box */}
          <div className="placeholder-params-box">
            <h3 className="placeholder-params-title">Trạng thái tài khoản thành viên</h3>
            {isAuthenticated && user ? (
              <div className="placeholder-params-grid">
                <div className="placeholder-param-item">
                  <span className="placeholder-param-label">Chủ thẻ</span>
                  <span className="placeholder-param-val">{user.fullName || user.email}</span>
                </div>
                <div className="placeholder-param-item">
                  <span className="placeholder-param-label">Hạng thẻ hiện tại</span>
                  <span className="placeholder-param-val" style={{ color: 'var(--gold)' }}>
                    Hạng {loyalty?.tier || 'SILVER'}
                  </span>
                </div>
                <div className="placeholder-param-item">
                  <span className="placeholder-param-label">Dặm thưởng khả dụng</span>
                  <span className="placeholder-param-val">
                    {(loyalty?.points || 0).toLocaleString('vi-VN')} dặm
                  </span>
                </div>
              </div>
            ) : (
              <div style={{ textAlign: 'center', padding: '10px 0' }}>
                <p style={{ fontSize: '0.9rem', color: 'var(--text-muted)', marginBottom: '12px' }}>
                  Đăng nhập tài khoản AERO để xem số dặm thưởng tích lũy và đặc quyền thành viên của bạn.
                </p>
                <button
                  type="button"
                  className="btn btn-primary"
                  onClick={() => openAuthModal('login')}
                >
                  <span>Đăng nhập ngay</span>
                </button>
              </div>
            )}
          </div>

          <div className="placeholder-actions">
            <button
              type="button"
              className="btn btn-primary btn-back-home"
              onClick={() => navigate('/')}
            >
              <ArrowLeft size={16} />
              <span>Quay lại trang chủ</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
