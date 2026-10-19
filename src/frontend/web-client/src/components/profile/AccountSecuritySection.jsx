import React, { useState } from 'react';
import { User, Shield, AlertTriangle, CheckCircle2, Lock, Smartphone, Mail, Save, Trash2, X } from 'lucide-react';
import { useToastStore } from '../../stores/useToastStore';
import { navigate } from '../../utils/navigation';
import './AccountSecuritySection.css';

export default function AccountSecuritySection({ subMenu = 'account', initialProfile }) {
  const { showToast } = useToastStore();
  const [activeTab, setActiveTab] = useState(subMenu === 'security' ? 'security' : 'account');

  // Form states for Personal Info
  const [formData, setFormData] = useState({
    fullName: initialProfile?.fullName || 'Nguyễn Văn An',
    email: initialProfile?.email || 'an.nguyen@example.com',
    phone: initialProfile?.phone || '0912 345 678',
    dob: initialProfile?.dob || '1995-08-15',
    gender: initialProfile?.gender || 'MALE',
    nationalId: initialProfile?.nationalId || '079095001234',
    passportNumber: initialProfile?.passportNumber || 'C9824102',
  });

  // Password change state
  const [passwordData, setPasswordData] = useState({
    currentPassword: '',
    newPassword: '',
    confirmPassword: '',
  });

  const [isSaving, setIsSaving] = useState(false);
  const [isDeleteModalOpen, setIsDeleteModalOpen] = useState(false);
  const [deleteConfirmationText, setDeleteConfirmationText] = useState('');

  const handleTabChange = (tab) => {
    setActiveTab(tab);
    navigate(`/me?menu=${tab}`);
  };

  const handleSaveProfile = (e) => {
    e.preventDefault();
    setIsSaving(true);
    setTimeout(() => {
      setIsSaving(false);
      showToast('Cập nhật thông tin cá nhân thành công!', 'success', 3000);
    }, 600);
  };

  const handleChangePassword = (e) => {
    e.preventDefault();
    if (!passwordData.currentPassword) {
      showToast('Vui lòng nhập mật khẩu hiện tại.', 'error', 3000);
      return;
    }
    if (passwordData.newPassword.length < 8) {
      showToast('Mật khẩu mới phải có tối thiểu 8 ký tự.', 'error', 3000);
      return;
    }
    if (passwordData.newPassword !== passwordData.confirmPassword) {
      showToast('Xác nhận mật khẩu mới không khớp.', 'error', 3000);
      return;
    }
    setIsSaving(true);
    setTimeout(() => {
      setIsSaving(false);
      setPasswordData({ currentPassword: '', newPassword: '', confirmPassword: '' });
      showToast('Đổi mật khẩu thành công! Vui lòng sử dụng mật khẩu mới cho lần đăng nhập tiếp theo.', 'success', 3500);
    }, 600);
  };

  const handleDeleteAccount = () => {
    if (deleteConfirmationText !== 'XOA TAI KHOAN') {
      showToast('Vui lòng nhập chính xác "XOA TAI KHOAN" để xác nhận.', 'error', 3000);
      return;
    }
    setIsDeleteModalOpen(false);
    showToast('Tài khoản của bạn đã được xóa thành công. Đang đăng xuất...', 'info', 3000);
    setTimeout(() => {
      localStorage.clear();
      window.location.href = '/';
    }, 1500);
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
      {/* 1. Header Card with Sub-tabs */}
      <div className="profile-section-card">
        <div className="profile-section-topbar">
          <div>
            <h1 className="profile-section-title">
              Quản lý tài khoản
            </h1>
            <p className="profile-section-subtitle">
              Quản lý hồ sơ định danh hành khách, phương thức xác thực và bảo mật tài khoản AERO.
            </p>
          </div>
        </div>

        {/* Sub-tab Pills */}
        <div className="profile-tab-pills">
          <button
            type="button"
            onClick={() => handleTabChange('account')}
            className={`profile-tab-pill ${activeTab === 'account' ? 'active' : ''}`}
          >
            <User size={15} />
            <span>Thông tin cá nhân</span>
          </button>
          <button
            type="button"
            onClick={() => handleTabChange('security')}
            className={`profile-tab-pill ${activeTab === 'security' ? 'active' : ''}`}
          >
            <Shield size={15} />
            <span>Đổi mật khẩu & Bảo mật</span>
          </button>
        </div>
      </div>

      {/* 2. TAB ACCOUNT: THÔNG TIN CÁ NHÂN */}
      {activeTab === 'account' && (
        <form onSubmit={handleSaveProfile} className="profile-section-card">
          <div>
            <div className="profile-subheading">
              1. Thông tin định danh hành khách
            </div>
            <div className="profile-subdesc">
              Thông tin này sẽ được tự động điền khi bạn đặt vé máy bay nội địa và quốc tế.
            </div>
          </div>

          <div className="profile-form-grid">
            <div className="profile-form-group">
              <label className="profile-label">
                <span>Họ và tên (như trên CCCD / Hộ chiếu) <span className="profile-label-required">*</span></span>
              </label>
              <input
                type="text"
                value={formData.fullName}
                onChange={(e) => setFormData({ ...formData, fullName: e.target.value })}
                required
                className="profile-input"
              />
            </div>

            <div className="profile-form-group">
              <label className="profile-label">
                <span>Ngày sinh <span className="profile-label-required">*</span></span>
              </label>
              <input
                type="date"
                value={formData.dob}
                onChange={(e) => setFormData({ ...formData, dob: e.target.value })}
                required
                className="profile-input"
              />
            </div>

            <div className="profile-form-group">
              <label className="profile-label">
                <span>Giới tính <span className="profile-label-required">*</span></span>
              </label>
              <select
                value={formData.gender}
                onChange={(e) => setFormData({ ...formData, gender: e.target.value })}
                className="profile-select"
              >
                <option value="MALE">Nam (Mr.)</option>
                <option value="FEMALE">Nữ (Ms./Mrs.)</option>
                <option value="OTHER">Khác</option>
              </select>
            </div>

            <div className="profile-form-group">
              <label className="profile-label">
                Số CCCD / CMND
              </label>
              <input
                type="text"
                value={formData.nationalId}
                onChange={(e) => setFormData({ ...formData, nationalId: e.target.value })}
                placeholder="Ví dụ: 079095001234"
                className="profile-input"
              />
            </div>

            <div className="profile-form-group">
              <label className="profile-label">
                Số Hộ chiếu (Passport)
              </label>
              <input
                type="text"
                value={formData.passportNumber}
                onChange={(e) => setFormData({ ...formData, passportNumber: e.target.value })}
                placeholder="Ví dụ: C9824102"
                className="profile-input"
              />
            </div>
          </div>

          {/* 2. Liên kết Email Google OAuth & Số điện thoại */}
          <div style={{ borderTop: '1px solid var(--border)', paddingTop: '20px' }}>
            <div className="profile-subheading">
              2. Thông tin liên hệ & Đăng nhập
            </div>
            <div className="profile-subdesc">
              Email dùng để nhận vé điện tử E-Ticket, hóa đơn VAT và đăng nhập an toàn.
            </div>

            <div className="profile-form-grid">
              {/* Google OAuth Linked Box */}
              <div className="profile-form-group">
                <label className="profile-label">
                  <span>Email tài khoản (Google OAuth)</span>
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: '4px', fontSize: '0.72rem', fontWeight: 700, color: '#059669', background: '#ECFDF5', padding: '2px 8px', borderRadius: '6px' }}>
                    <CheckCircle2 size={12} />
                    Đã liên kết Google
                  </span>
                </label>
                <div className="profile-input-wrap">
                  <Mail size={16} className="profile-input-icon" />
                  <input
                    type="email"
                    value={formData.email}
                    disabled
                    className="profile-input with-icon"
                  />
                </div>
                <span className="profile-helper-text">
                  Tài khoản được bảo vệ bởi Google OAuth 2.0. Để đổi email, vui lòng liên hệ CSKH.
                </span>
              </div>

              {/* Phone number */}
              <div className="profile-form-group">
                <label className="profile-label">
                  <span>Số điện thoại liên hệ</span>
                  <span style={{ fontSize: '0.72rem', color: 'var(--primary)', fontWeight: 600 }}>Nhận SMS giờ bay</span>
                </label>
                <div className="profile-input-wrap">
                  <Smartphone size={16} className="profile-input-icon" />
                  <input
                    type="tel"
                    value={formData.phone}
                    onChange={(e) => setFormData({ ...formData, phone: e.target.value })}
                    placeholder="0912 345 678"
                    className="profile-input with-icon"
                  />
                </div>
                <span className="profile-helper-text">
                  Hãng bay sẽ gửi thông báo thay đổi cửa ra máy bay (Gate) qua số này.
                </span>
              </div>
            </div>
          </div>

          {/* Action Bar */}
          <div className="profile-form-footer">
            <button
              type="submit"
              disabled={isSaving}
              className="btn btn-primary"
            >
              <Save size={16} />
              <span>{isSaving ? 'Đang lưu...' : 'Lưu thông tin cá nhân'}</span>
            </button>
          </div>
        </form>
      )}

      {/* 3. TAB SECURITY: ĐỔI MẬT KHẨU & VÙNG NGUY HIỂM */}
      {activeTab === 'security' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
          {/* Form đổi mật khẩu */}
          <form onSubmit={handleChangePassword} className="profile-section-card">
            <div>
              <div className="profile-subheading">Đổi mật khẩu tài khoản</div>
              <div className="profile-subdesc">
                Nên sử dụng mật khẩu mạnh kết hợp chữ hoa, chữ thường, số và ký tự đặc biệt.
              </div>
            </div>

            <div style={{ maxWidth: '420px', display: 'flex', flexDirection: 'column', gap: '14px' }}>
              <div className="profile-form-group">
                <label className="profile-label">
                  Mật khẩu hiện tại
                </label>
                <div className="profile-input-wrap">
                  <Lock size={16} className="profile-input-icon" />
                  <input
                    type="password"
                    value={passwordData.currentPassword}
                    onChange={(e) => setPasswordData({ ...passwordData, currentPassword: e.target.value })}
                    placeholder="Nhập mật khẩu đang dùng"
                    className="profile-input with-icon"
                  />
                </div>
              </div>

              <div className="profile-form-group">
                <label className="profile-label">
                  Mật khẩu mới
                </label>
                <div className="profile-input-wrap">
                  <Lock size={16} className="profile-input-icon" />
                  <input
                    type="password"
                    value={passwordData.newPassword}
                    onChange={(e) => setPasswordData({ ...passwordData, newPassword: e.target.value })}
                    placeholder="Tối thiểu 8 ký tự"
                    className="profile-input with-icon"
                  />
                </div>
              </div>

              <div className="profile-form-group">
                <label className="profile-label">
                  Xác nhận mật khẩu mới
                </label>
                <div className="profile-input-wrap">
                  <Lock size={16} className="profile-input-icon" />
                  <input
                    type="password"
                    value={passwordData.confirmPassword}
                    onChange={(e) => setPasswordData({ ...passwordData, confirmPassword: e.target.value })}
                    placeholder="Nhập lại mật khẩu mới"
                    className="profile-input with-icon"
                  />
                </div>
              </div>

              <div style={{ paddingTop: '8px' }}>
                <button
                  type="submit"
                  disabled={isSaving}
                  className="btn btn-primary"
                >
                  <Save size={16} />
                  <span>{isSaving ? 'Đang cập nhật...' : 'Cập nhật mật khẩu mới'}</span>
                </button>
              </div>
            </div>
          </form>

          {/* Danger Zone: Xóa tài khoản */}
          <div className="profile-danger-box">
            <div className="profile-danger-icon-wrap">
              <AlertTriangle size={20} />
            </div>
            <div className="profile-danger-content">
              <h3 className="profile-danger-title">
                Vùng nguy hiểm: Xóa tài khoản vĩnh viễn
              </h3>
              <p className="profile-danger-desc">
                Khi thực hiện xóa tài khoản, tất cả lịch sử chuyến bay, dặm tích lũy AERO Miles và các voucher đang sở hữu sẽ bị hủy vĩnh viễn và không thể khôi phục.
              </p>
              <div>
                <button
                  type="button"
                  onClick={() => setIsDeleteModalOpen(true)}
                  className="profile-danger-btn"
                >
                  <Trash2 size={15} />
                  <span>Yêu cầu xóa tài khoản</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Confirmation Modal for Delete Account */}
      {isDeleteModalOpen && (
        <div className="profile-modal-overlay">
          <div className="profile-modal-box">
            <div className="profile-modal-header">
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px', color: '#DC2626', fontWeight: 800, fontSize: '0.95rem' }}>
                <AlertTriangle size={18} />
                <span>Xác nhận xóa tài khoản</span>
              </div>
              <button
                type="button"
                onClick={() => setIsDeleteModalOpen(false)}
                className="profile-modal-close-btn"
              >
                <X size={18} />
              </button>
            </div>

            <div className="profile-modal-body">
              <p style={{ lineHeight: 1.6, color: 'var(--text-muted)' }}>
                Hành động này <b>không thể hoàn tác</b>. Toàn bộ vé bay, giao dịch thanh toán và điểm thưởng sẽ bị xóa. Để xác nhận, vui lòng nhập chính xác cụm từ <span style={{ fontFamily: 'monospace', fontWeight: 800, color: '#DC2626' }}>XOA TAI KHOAN</span> vào ô bên dưới:
              </p>

              <input
                type="text"
                value={deleteConfirmationText}
                onChange={(e) => setDeleteConfirmationText(e.target.value)}
                placeholder="XOA TAI KHOAN"
                className="profile-input"
                style={{ fontFamily: 'monospace', borderColor: '#FCA5A5', backgroundColor: '#FEF2F2' }}
              />
            </div>

            <div className="profile-modal-footer">
              <button
                type="button"
                onClick={() => setIsDeleteModalOpen(false)}
                className="btn btn-outline"
              >
                Hủy bỏ
              </button>
              <button
                type="button"
                onClick={handleDeleteAccount}
                className="btn"
                style={{ backgroundColor: '#DC2626', color: '#ffffff' }}
              >
                Xóa vĩnh viễn
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
