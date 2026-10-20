import React, { useEffect } from 'react';
import { UserCheck, Mail, User } from 'lucide-react';
import { useAuthStore } from '../../stores/useAuthStore';
import { useBookingStore } from '../../stores/useBookingStore';
import './ContactInfoCard.css';

export default function ContactInfoCard() {
  const { user, isAuthenticated, openAuthModal } = useAuthStore();
  const { contactInfo, setContactInfo } = useBookingStore();

  // Tự động điền dữ liệu nếu người dùng đã đăng nhập
  useEffect(() => {
    if (isAuthenticated && user) {
      setContactInfo({
        fullName: contactInfo.fullName || user.fullName || '',
        email: contactInfo.email || user.email || '',
        phone: contactInfo.phone || user.phone || '',
      });
    }
  }, [isAuthenticated, user, setContactInfo]);

  const handleChange = (field, value) => {
    setContactInfo({ [field]: value });
  };

  return (
    <div className="booking-card contact-info-card">
      <div className="card-title-row">
        <h2 className="card-heading">
          <Mail size={20} className="card-heading-icon" />
          <span>Thông tin liên hệ (nhận vé/phiếu thanh toán)</span>
        </h2>
      </div>

      {/* Huy hiệu tài khoản nếu đã đăng nhập */}
      {isAuthenticated && user ? (
        <div className="user-logged-banner">
          <UserCheck size={16} />
          <span>
            Đăng nhập với tài khoản: <strong>{user.fullName || user.email}</strong>
          </span>
        </div>
      ) : (
        <div className="user-guest-banner" onClick={() => openAuthModal('login')} role="button" tabIndex={0}>
          <User size={16} />
          <span>
            Bạn chưa đăng nhập? <strong>Đăng nhập ngay</strong> để lưu thông tin và tích điểm thưởng.
          </span>
        </div>
      )}

      {/* Form các trường Họ tên, Số điện thoại và Email CHUNG 1 HÀNG */}
      <div className="contact-form-row-3">
        {/* 1. Họ và tên */}
        <div className="booking-form-group">
          <label htmlFor="contactFullName">
            Họ và tên người đặt vé <span className="req">*</span>
          </label>
          <input
            id="contactFullName"
            type="text"
            className="booking-form-input"
            placeholder="VD: Nguyen Van A"
            value={contactInfo.fullName}
            onChange={(e) => handleChange('fullName', e.target.value)}
            required
          />
        </div>

        {/* 2. Số điện thoại (loại bỏ ô +84) */}
        <div className="booking-form-group">
          <label htmlFor="contactPhone">
            Số điện thoại di động <span className="req">*</span>
          </label>
          <input
            id="contactPhone"
            type="tel"
            className="booking-form-input"
            placeholder="VD: 0912345678"
            value={contactInfo.phone}
            onChange={(e) => handleChange('phone', e.target.value)}
            required
          />
        </div>

        {/* 3. Email nhận vé điện tử */}
        <div className="booking-form-group">
          <label htmlFor="contactEmail">
            Email nhận vé điện tử <span className="req">*</span>
          </label>
          <input
            id="contactEmail"
            type="email"
            className="booking-form-input"
            placeholder="name@example.com"
            value={contactInfo.email}
            onChange={(e) => handleChange('email', e.target.value)}
            required
          />
        </div>
      </div>
      <span className="input-helper-note" style={{ marginTop: '8px', display: 'block' }}>
        Mã đặt chỗ PNR và vé điện tử E-ticket sẽ được gửi trực tiếp đến địa chỉ email này.
      </span>
    </div>
  );
}
