import React, { useEffect } from 'react';
import { UserCheck, Mail, User } from 'lucide-react';
import { useAuthStore } from '../../stores/useAuthStore';
import { useBookingStore } from '../../stores/useBookingStore';
import './ContactInfoCard.css';

export default function ContactInfoCard() {
  const { user, isAuthenticated, openAuthModal } = useAuthStore();
  const { contactInfo, setContactInfo } = useBookingStore();

  useEffect(() => {
    if (isAuthenticated && user) {
      const current = useBookingStore.getState().contactInfo;
      const nextFullName = current.fullName || user.fullName || '';
      const nextEmail = current.email || user.email || '';
      const nextPhone = current.phone || user.phone || '';
      if (
        nextFullName !== current.fullName ||
        nextEmail !== current.email ||
        nextPhone !== current.phone
      ) {
        setContactInfo({
          fullName: nextFullName,
          email: nextEmail,
          phone: nextPhone,
        });
      }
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
            Bạn chưa đăng nhập? <strong>Đăng nhập ngay</strong> để lưu thông tin, sử dụng voucher và tích điểm thưởng.
          </span>
        </div>
      )}

      <div className="contact-form-row-3">
        <div className="booking-form-group">
          <label htmlFor="contactFullName">
            Họ và tên người đặt vé <span className="req">*</span>
          </label>
          <input
            id="contactFullName"
            type="text"
            className="booking-form-input"
            placeholder="VD: NGUYEN VAN A"
            value={contactInfo.fullName}
            onChange={(e) => handleChange('fullName', e.target.value)}
            required
          />
        </div>

        <div className="booking-form-group">
          <label htmlFor="contactPhone">
            Số điện thoại di động <span className="req">*</span>
          </label>
          <input
            id="contactPhone"
            type="tel"
            inputMode="numeric"
            maxLength={10}
            className="booking-form-input"
            placeholder="VD: 0912345678 (đủ 10 số)"
            value={contactInfo.phone}
            onChange={(e) => handleChange('phone', e.target.value.replace(/\D/g, '').slice(0, 10))}
            required
          />
        </div>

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
