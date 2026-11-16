import React, { useCallback, useEffect, useState } from 'react';
import {
  AlertCircle,
  Bell,
  CheckCircle2,
  CreditCard,
  Info,
  KeyRound,
  Lock,
  Mail,
  RefreshCw,
  Save,
  Shield,
  Smartphone,
  User,
  X,
} from 'lucide-react';
import { userClientApi } from '../../api/userClientApi';
import { useAuthStore } from '../../stores/useAuthStore';
import { useToastStore } from '../../stores/useToastStore';
import { navigate } from '../../utils/navigation';
import './AccountSecuritySection.css';

const toDateInput = (value) => {
  if (!value) return '';
  return String(value).slice(0, 10);
};

const formatDateTime = (iso) => {
  if (!iso) return '—';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return String(iso);
  return new Intl.DateTimeFormat('vi-VN', {
    dateStyle: 'short',
    timeStyle: 'short',
  }).format(date);
};

export default function AccountSecuritySection({ subMenu = 'account', initialProfile }) {
  const showToast = useToastStore((state) => state.showToast);
  const setUser = useAuthStore((state) => state.setUser);
  const initAuth = useAuthStore((state) => state.initAuth);

  const [activeTab, setActiveTab] = useState(subMenu || 'account');

  useEffect(() => {
    if (subMenu && ['account', 'security', 'notifications'].includes(subMenu)) {
      setActiveTab(subMenu);
    }
  }, [subMenu]);

  // Profile state
  const [profileLoading, setProfileLoading] = useState(true);
  const [profileError, setProfileError] = useState(null);
  const [isSavingProfile, setIsSavingProfile] = useState(false);
  const [formData, setFormData] = useState({
    fullName: initialProfile?.fullName || '',
    email: initialProfile?.email || '',
    phone: initialProfile?.phone || '',
    dateOfBirth: toDateInput(initialProfile?.dateOfBirth),
    identityDocument: '',
    role: initialProfile?.role || '',
    status: initialProfile?.status || '',
  });

  // Password state
  const [passwordData, setPasswordData] = useState({
    currentPassword: '',
    newPassword: '',
    confirmPassword: '',
  });
  const [isChangingPassword, setIsChangingPassword] = useState(false);
  const [passwordError, setPasswordError] = useState(null);

  // Email change OTP state
  const [emailStep, setEmailStep] = useState('REQUEST'); // 'REQUEST' | 'VERIFY'
  const [emailRequestForm, setEmailRequestForm] = useState({
    newEmail: '',
    currentPassword: '',
  });
  const [otpMeta, setOtpMeta] = useState(null); // { maskedEmail, expiresIn }
  const [otpInput, setOtpInput] = useState('');
  const [isProcessingEmail, setIsProcessingEmail] = useState(false);
  const [emailError, setEmailError] = useState(null);

  // Notifications history state
  const [notifications, setNotifications] = useState([]);
  const [notifLoading, setNotifLoading] = useState(false);
  const [notifError, setNotifError] = useState(null);
  const [notifChannel, setNotifChannel] = useState('ALL');
  const [notifStatus, setNotifStatus] = useState('ALL');
  const [notifPage, setNotifPage] = useState(1);
  const [notifTotalPages, setNotifTotalPages] = useState(1);
  const [selectedNotif, setSelectedNotif] = useState(null);
  const [notifDetailLoading, setNotifDetailLoading] = useState(false);

  const loadMyProfile = useCallback(async () => {
    setProfileLoading(true);
    setProfileError(null);
    try {
      const me = await userClientApi.getMe();
      if (me) {
        setUser(me);
        setFormData((prev) => ({
          ...prev,
          fullName: me.fullName || '',
          email: me.email || '',
          phone: me.phone || '',
          dateOfBirth: toDateInput(me.dateOfBirth),
          role: me.role || '',
          status: me.status || '',
        }));
      }
    } catch (err) {
      const msg = err?.message || 'Không thể tải thông tin tài khoản.';
      setProfileError(msg);
      showToast(msg, 'error', 3000);
    } finally {
      setProfileLoading(false);
    }
  }, [setUser, showToast]);

  useEffect(() => {
    loadMyProfile();
  }, [loadMyProfile]);

  const loadNotifications = useCallback(async ({ notifyOnError = false } = {}) => {
    setNotifLoading(true);
    setNotifError(null);
    try {
      const params = {
        page: notifPage,
        pageSize: 15,
        ...(notifChannel !== 'ALL' ? { channel: notifChannel } : {}),
        ...(notifStatus !== 'ALL' ? { status: notifStatus } : {}),
      };
      const res = await userClientApi.getNotifications(params);
      const list = res?.notifications || res?.items || (Array.isArray(res) ? res : []);
      const totalPages = res?.pagination?.totalPages ?? res?.totalPages ?? 1;
      setNotifications(list);
      setNotifTotalPages(Math.max(1, totalPages));
    } catch (err) {
      const msg = err?.message || 'Không thể tải lịch sử thông báo.';
      setNotifications([]);
      setNotifError(msg);
      if (notifyOnError) {
        showToast(msg, 'error', 3000);
      }
    } finally {
      setNotifLoading(false);
    }
  }, [notifPage, notifChannel, notifStatus, showToast]);

  useEffect(() => {
    if (activeTab === 'notifications') {
      loadNotifications();
    }
  }, [activeTab, loadNotifications]);

  useEffect(() => {
    if (activeTab !== 'notifications') return undefined;
    const handleRealtimeNotification = () => {
      loadNotifications();
    };
    window.addEventListener('aero:notification', handleRealtimeNotification);
    return () => window.removeEventListener('aero:notification', handleRealtimeNotification);
  }, [activeTab, loadNotifications]);

  const handleTabChange = (tab) => {
    setActiveTab(tab);
    navigate(`/me?menu=${tab}`);
  };

  const handleSaveProfile = async (e) => {
    e.preventDefault();
    const trimmedName = formData.fullName.trim();
    const trimmedPhone = formData.phone.trim();
    const trimmedDoc = formData.identityDocument.trim();

    if (trimmedName.length < 2) {
      showToast('Họ và tên phải có ít nhất 2 ký tự.', 'error', 3000);
      return;
    }
    if (trimmedPhone && !/^\+?[0-9]{9,15}$/.test(trimmedPhone)) {
      showToast('Số điện thoại phải gồm 9–15 chữ số (có thể bắt đầu bằng +).', 'error', 3000);
      return;
    }
    if (trimmedDoc && (trimmedDoc.length < 6 || trimmedDoc.length > 50)) {
      showToast('Số CCCD / Hộ chiếu phải từ 6 đến 50 ký tự.', 'error', 3000);
      return;
    }

    const payload = { fullName: trimmedName };
    if (trimmedPhone) payload.phone = trimmedPhone;
    if (formData.dateOfBirth) payload.dateOfBirth = formData.dateOfBirth;
    if (trimmedDoc) payload.identityDocument = trimmedDoc;

    setIsSavingProfile(true);
    try {
      const updatedUser = await userClientApi.updateProfile(payload);
      setUser(updatedUser);
      setFormData((prev) => ({
        ...prev,
        fullName: updatedUser.fullName || prev.fullName,
        phone: updatedUser.phone || prev.phone,
        dateOfBirth: toDateInput(updatedUser.dateOfBirth) || prev.dateOfBirth,
        identityDocument: '',
      }));
      await initAuth();
      showToast('Cập nhật thông tin cá nhân thành công!', 'success', 3000);
    } catch (err) {
      showToast(err?.message || 'Cập nhật hồ sơ thất bại.', 'error', 3500);
    } finally {
      setIsSavingProfile(false);
    }
  };

  const handleChangePassword = async (e) => {
    e.preventDefault();
    setPasswordError(null);

    if (!passwordData.currentPassword) {
      const msg = 'Vui lòng nhập mật khẩu hiện tại.';
      setPasswordError(msg);
      showToast(msg, 'error', 3000);
      return;
    }
    if (passwordData.newPassword.length < 8) {
      const msg = 'Mật khẩu mới phải có tối thiểu 8 ký tự.';
      setPasswordError(msg);
      showToast(msg, 'error', 3000);
      return;
    }
    if (passwordData.newPassword !== passwordData.confirmPassword) {
      const msg = 'Xác nhận mật khẩu mới không khớp.';
      setPasswordError(msg);
      showToast(msg, 'error', 3000);
      return;
    }

    setIsChangingPassword(true);
    try {
      await userClientApi.changePassword({
        currentPassword: passwordData.currentPassword,
        newPassword: passwordData.newPassword,
      });
      setPasswordData({ currentPassword: '', newPassword: '', confirmPassword: '' });
      showToast('Đổi mật khẩu thành công!', 'success', 3500);
    } catch (err) {
      const msg = err?.message || 'Đổi mật khẩu thất bại.';
      setPasswordError(msg);
      showToast(msg, 'error', 3500);
    } finally {
      setIsChangingPassword(false);
    }
  };

  const handleRequestEmailChange = async (e) => {
    e.preventDefault();
    setEmailError(null);

    const trimmedEmail = emailRequestForm.newEmail.trim();
    if (!trimmedEmail || !emailRequestForm.currentPassword) {
      const msg = 'Vui lòng nhập email mới và mật khẩu hiện tại.';
      setEmailError(msg);
      showToast(msg, 'error', 3000);
      return;
    }

    setIsProcessingEmail(true);
    try {
      const res = await userClientApi.requestChangeEmail({
        newEmail: trimmedEmail,
        currentPassword: emailRequestForm.currentPassword,
      });
      setOtpMeta({
        maskedEmail: res?.maskedEmail || trimmedEmail,
        expiresIn: res?.expiresIn || 300,
      });
      setEmailStep('VERIFY');
      setOtpInput('');
      showToast(
        `Đã gửi mã OTP xác thực tới ${res?.maskedEmail || trimmedEmail}.`,
        'success',
        4000
      );
    } catch (err) {
      const msg = err?.message || 'Không thể gửi yêu cầu đổi email.';
      setEmailError(msg);
      showToast(msg, 'error', 3500);
    } finally {
      setIsProcessingEmail(false);
    }
  };

  const handleVerifyEmailChange = async (e) => {
    e.preventDefault();
    setEmailError(null);
    const otp = otpInput.trim();
    if (otp.length < 4) {
      const msg = 'Mã OTP phải có ít nhất 4 ký tự.';
      setEmailError(msg);
      showToast(msg, 'error', 3000);
      return;
    }

    setIsProcessingEmail(true);
    try {
      const verified = await userClientApi.verifyEmailChange({ otp });
      const nextEmail = verified?.email || emailRequestForm.newEmail.trim();
      setUser({ email: nextEmail });
      setFormData((prev) => ({ ...prev, email: nextEmail }));
      await initAuth();

      setEmailStep('REQUEST');
      setEmailRequestForm({ newEmail: '', currentPassword: '' });
      setOtpInput('');
      setOtpMeta(null);
      showToast(`Đổi email thành công sang ${nextEmail}!`, 'success', 4000);
    } catch (err) {
      const msg = err?.message || 'Mã OTP không hợp lệ hoặc đã hết hạn.';
      setEmailError(msg);
      showToast(msg, 'error', 3500);
    } finally {
      setIsProcessingEmail(false);
    }
  };

  const handleViewNotificationDetail = async (notif) => {
    setSelectedNotif(notif);
    setNotifDetailLoading(true);
    try {
      const detail = await userClientApi.getNotificationById(notif.id);
      if (detail) setSelectedNotif(detail);
    } catch (err) {
      showToast(err?.message || 'Không thể tải chi tiết thông báo.', 'error', 3000);
    } finally {
      setNotifDetailLoading(false);
    }
  };

  return (
    <div className="account-sec-stack">
      <div className="profile-section-card">
        <div className="profile-section-topbar">
          <div>
            <h1 className="profile-section-title">Quản lý tài khoản</h1>
            <p className="profile-section-subtitle">
              Quản lý hồ sơ hành khách, bảo mật mật khẩu, đổi email qua OTP và lịch sử thông báo.
            </p>
          </div>
          {formData.status && (
            <span className="status-badge success">
              <CheckCircle2 size={13} />
              {formData.status} · {formData.role || 'PASSENGER'}
            </span>
          )}
        </div>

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
            <span>Bảo mật &amp; Đổi Email</span>
          </button>
          <button
            type="button"
            onClick={() => handleTabChange('notifications')}
            className={`profile-tab-pill ${activeTab === 'notifications' ? 'active' : ''}`}
          >
            <Bell size={15} />
            <span>Lịch sử thông báo</span>
          </button>
        </div>
      </div>

      {/* TAB 1: ACCOUNT PROFILE */}
      {activeTab === 'account' && (
        <>
          {profileLoading && !formData.email ? (
            <div className="profile-section-card" aria-busy="true">
              <p className="profile-subdesc">Đang đồng bộ thông tin hồ sơ từ Identity Service...</p>
            </div>
          ) : profileError && !formData.email ? (
            <div className="profile-section-card" role="alert">
              <div className="account-alert error">
                <AlertCircle size={18} />
                <span>{profileError}</span>
              </div>
              <div>
                <button type="button" className="btn btn-primary" onClick={loadMyProfile}>
                  <RefreshCw size={15} />
                  <span>Thử lại</span>
                </button>
              </div>
            </div>
          ) : (
            <form onSubmit={handleSaveProfile} className="profile-section-card">
              <div>
                <div className="profile-subheading">1. Thông tin định danh hành khách</div>
                <div className="profile-subdesc">
                  Cập nhật thông tin cá nhân trực tiếp qua API <code>PATCH /api/v1/users/me</code>.
                </div>
              </div>

              <div className="profile-form-grid">
                <div className="profile-form-group">
                  <label className="profile-label" htmlFor="profile-fullname">
                    <span>
                      Họ và tên <span className="profile-label-required">*</span>
                    </span>
                  </label>
                  <input
                    id="profile-fullname"
                    type="text"
                    value={formData.fullName}
                    onChange={(e) => setFormData({ ...formData, fullName: e.target.value })}
                    required
                    minLength={2}
                    maxLength={255}
                    className="profile-input"
                  />
                </div>

                <div className="profile-form-group">
                  <label className="profile-label" htmlFor="profile-dob">
                    <span>Ngày sinh</span>
                  </label>
                  <input
                    id="profile-dob"
                    type="date"
                    value={formData.dateOfBirth}
                    onChange={(e) => setFormData({ ...formData, dateOfBirth: e.target.value })}
                    className="profile-input"
                  />
                </div>

                <div className="profile-form-group">
                  <label className="profile-label" htmlFor="profile-phone">
                    <span>Số điện thoại</span>
                  </label>
                  <div className="profile-input-wrap">
                    <Smartphone size={16} className="profile-input-icon" />
                    <input
                      id="profile-phone"
                      type="tel"
                      value={formData.phone}
                      onChange={(e) => setFormData({ ...formData, phone: e.target.value })}
                      placeholder="+84901234567"
                      className="profile-input with-icon"
                    />
                  </div>
                </div>

                <div className="profile-form-group">
                  <label className="profile-label" htmlFor="profile-id-doc">
                    <span>Cập nhật số CCCD / Hộ chiếu</span>
                  </label>
                  <div className="profile-input-wrap">
                    <CreditCard size={16} className="profile-input-icon" />
                    <input
                      id="profile-id-doc"
                      type="text"
                      value={formData.identityDocument}
                      onChange={(e) => setFormData({ ...formData, identityDocument: e.target.value })}
                      placeholder="Để trống nếu giữ nguyên giấy tờ đã lưu"
                      className="profile-input with-icon"
                    />
                  </div>
                  <span className="profile-helper-text">
                    Vì lý do bảo mật, hệ thống không hiển thị lại số giấy tờ đã mã hóa.
                  </span>
                </div>

                <div className="profile-form-group profile-form-span-2">
                  <label className="profile-label" htmlFor="profile-email-readonly">
                    <span>Email tài khoản hiện tại</span>
                    <button
                      type="button"
                      className="profile-inline-action"
                      onClick={() => handleTabChange('security')}
                    >
                      Đổi email qua OTP
                    </button>
                  </label>
                  <div className="profile-input-wrap">
                    <Mail size={16} className="profile-input-icon" />
                    <input
                      id="profile-email-readonly"
                      type="email"
                      value={formData.email}
                      disabled
                      className="profile-input with-icon"
                    />
                  </div>
                </div>
              </div>

              <div className="profile-form-footer">
                <button type="submit" disabled={isSavingProfile} className="btn btn-primary">
                  <Save size={16} />
                  <span>{isSavingProfile ? 'Đang lưu...' : 'Lưu thông tin cá nhân'}</span>
                </button>
              </div>
            </form>
          )}
        </>
      )}

      {/* TAB 2: SECURITY (PASSWORD + EMAIL OTP + ADMIN POLICY NOTE) */}
      {activeTab === 'security' && (
        <div className="account-sec-stack">
          <form onSubmit={handleChangePassword} className="profile-section-card">
            <div>
              <div className="profile-subheading">1. Đổi mật khẩu tài khoản</div>
              <div className="profile-subdesc">
                Mật khẩu mới cần tối thiểu 8 ký tự, kết hợp chữ hoa, chữ thường, số và ký tự đặc biệt.
              </div>
            </div>

            {passwordError && (
              <div className="account-alert error" role="alert">
                <AlertCircle size={16} />
                <span>{passwordError}</span>
              </div>
            )}

            <div className="security-form-stack">
              <div className="profile-form-group">
                <label className="profile-label" htmlFor="sec-current-pw">Mật khẩu hiện tại</label>
                <div className="profile-input-wrap">
                  <Lock size={16} className="profile-input-icon" />
                  <input
                    id="sec-current-pw"
                    type="password"
                    value={passwordData.currentPassword}
                    onChange={(e) => setPasswordData({ ...passwordData, currentPassword: e.target.value })}
                    placeholder="Nhập mật khẩu đang dùng"
                    className="profile-input with-icon"
                    required
                  />
                </div>
              </div>

              <div className="profile-form-group">
                <label className="profile-label" htmlFor="sec-new-pw">Mật khẩu mới</label>
                <div className="profile-input-wrap">
                  <Lock size={16} className="profile-input-icon" />
                  <input
                    id="sec-new-pw"
                    type="password"
                    value={passwordData.newPassword}
                    onChange={(e) => setPasswordData({ ...passwordData, newPassword: e.target.value })}
                    placeholder="Tối thiểu 8 ký tự"
                    className="profile-input with-icon"
                    minLength={8}
                    required
                  />
                </div>
              </div>

              <div className="profile-form-group">
                <label className="profile-label" htmlFor="sec-confirm-pw">Xác nhận mật khẩu mới</label>
                <div className="profile-input-wrap">
                  <Lock size={16} className="profile-input-icon" />
                  <input
                    id="sec-confirm-pw"
                    type="password"
                    value={passwordData.confirmPassword}
                    onChange={(e) => setPasswordData({ ...passwordData, confirmPassword: e.target.value })}
                    placeholder="Nhập lại mật khẩu mới"
                    className="profile-input with-icon"
                    minLength={8}
                    required
                  />
                </div>
              </div>

              <div>
                <button type="submit" disabled={isChangingPassword} className="btn btn-primary">
                  <Save size={16} />
                  <span>{isChangingPassword ? 'Đang cập nhật...' : 'Cập nhật mật khẩu mới'}</span>
                </button>
              </div>
            </div>
          </form>

          {/* 2. OTP Email Change Flow */}
          <div className="profile-section-card">
            <div>
              <div className="profile-subheading">2. Đổi địa chỉ Email (Xác thực OTP)</div>
              <div className="profile-subdesc">
                Hệ thống gửi mã OTP có hiệu lực 5 phút tới email mới để xác nhận thay đổi.
              </div>
            </div>

            {emailError && (
              <div className="account-alert error" role="alert">
                <AlertCircle size={16} />
                <span>{emailError}</span>
              </div>
            )}

            {emailStep === 'REQUEST' ? (
              <form onSubmit={handleRequestEmailChange} className="security-form-stack">
                <div className="profile-form-group">
                  <label className="profile-label" htmlFor="email-new-address">Email mới</label>
                  <div className="profile-input-wrap">
                    <Mail size={16} className="profile-input-icon" />
                    <input
                      id="email-new-address"
                      type="email"
                      value={emailRequestForm.newEmail}
                      onChange={(e) => setEmailRequestForm({ ...emailRequestForm, newEmail: e.target.value })}
                      placeholder="new-email@example.com"
                      className="profile-input with-icon"
                      required
                    />
                  </div>
                </div>

                <div className="profile-form-group">
                  <label className="profile-label" htmlFor="email-current-pw">Mật khẩu hiện tại để xác nhận</label>
                  <div className="profile-input-wrap">
                    <Lock size={16} className="profile-input-icon" />
                    <input
                      id="email-current-pw"
                      type="password"
                      value={emailRequestForm.currentPassword}
                      onChange={(e) => setEmailRequestForm({ ...emailRequestForm, currentPassword: e.target.value })}
                      placeholder="Nhập mật khẩu hiện tại"
                      className="profile-input with-icon"
                      required
                    />
                  </div>
                </div>

                <div>
                  <button type="submit" disabled={isProcessingEmail} className="btn btn-primary">
                    <KeyRound size={16} />
                    <span>{isProcessingEmail ? 'Đang gửi OTP...' : 'Gửi mã OTP tới email mới'}</span>
                  </button>
                </div>
              </form>
            ) : (
              <form onSubmit={handleVerifyEmailChange} className="security-form-stack">
                <div className="account-alert info">
                  <Info size={16} />
                  <span>
                    Mã OTP đã được gửi tới <strong>{otpMeta?.maskedEmail}</strong> (hết hạn sau{' '}
                    {otpMeta?.expiresIn || 300} giây).
                  </span>
                </div>

                <div className="profile-form-group">
                  <label className="profile-label" htmlFor="email-otp-code">Mã xác thực OTP</label>
                  <div className="profile-input-wrap">
                    <KeyRound size={16} className="profile-input-icon" />
                    <input
                      id="email-otp-code"
                      type="text"
                      value={otpInput}
                      onChange={(e) => setOtpInput(e.target.value)}
                      placeholder="Nhập mã OTP từ hộp thư mới"
                      className="profile-input with-icon"
                      minLength={4}
                      maxLength={10}
                      required
                    />
                  </div>
                </div>

                <div className="otp-actions-row">
                  <button type="submit" disabled={isProcessingEmail} className="btn btn-primary">
                    <CheckCircle2 size={16} />
                    <span>{isProcessingEmail ? 'Đang xác thực...' : 'Xác nhận đổi Email'}</span>
                  </button>
                  <button
                    type="button"
                    className="btn btn-outline"
                    disabled={isProcessingEmail}
                    onClick={() => {
                      setEmailStep('REQUEST');
                      setEmailError(null);
                      setOtpInput('');
                    }}
                  >
                    Nhập lại email khác
                  </button>
                </div>
              </form>
            )}
          </div>

          {/* 3. Account Deletion Policy Note (Admin-only per contract) */}
          <div className="profile-info-policy-box">
            <div className="profile-info-policy-icon">
              <Info size={20} />
            </div>
            <div>
              <h3 className="profile-info-policy-title">Yêu cầu khóa hoặc xóa tài khoản</h3>
              <p className="profile-info-policy-desc">
                Theo chính sách bảo mật và lưu vết giao dịch vé máy bay, thao tác vô hiệu hóa hoặc xóa tài khoản
                thuộc thẩm quyền Quản trị viên (Admin). Nếu bạn cần đóng tài khoản, vui lòng liên hệ đội ngũ CSKH
                AERO qua email <strong>cskh@aero.vn</strong> hoặc hotline <strong>1900 6868</strong>.
              </p>
              <button
                type="button"
                className="btn btn-outline"
                onClick={() => navigate('/contactus')}
              >
                Liên hệ CSKH AERO
              </button>
            </div>
          </div>
        </div>
      )}

      {/* TAB 3: PERSONAL NOTIFICATIONS HISTORY */}
      {activeTab === 'notifications' && (
        <div className="profile-section-card">
          <div className="notif-header-row">
            <div>
              <div className="profile-subheading">Lịch sử thông báo cá nhân</div>
              <div className="profile-subdesc">
                Đồng bộ từ <code>GET /api/v1/notifications</code> và cập nhật tự động qua Socket.IO.
              </div>
            </div>

            <button
              type="button"
              className="btn btn-outline"
              onClick={() => loadNotifications({ notifyOnError: true })}
              disabled={notifLoading}
            >
              <RefreshCw size={15} />
              <span>Làm mới</span>
            </button>
          </div>

          <div className="notif-filters-row">
            <div className="notif-filter-group">
              <label className="profile-label" htmlFor="notif-channel-filter">Kênh gửi</label>
              <select
                id="notif-channel-filter"
                className="profile-select"
                value={notifChannel}
                onChange={(e) => {
                  setNotifChannel(e.target.value);
                  setNotifPage(1);
                }}
              >
                <option value="ALL">Tất cả kênh</option>
                <option value="EMAIL">EMAIL</option>
                <option value="SMS">SMS</option>
                <option value="PUSH">PUSH</option>
              </select>
            </div>
            <div className="notif-filter-group">
              <label className="profile-label" htmlFor="notif-status-filter">Trạng thái</label>
              <select
                id="notif-status-filter"
                className="profile-select"
                value={notifStatus}
                onChange={(e) => {
                  setNotifStatus(e.target.value);
                  setNotifPage(1);
                }}
              >
                <option value="ALL">Tất cả trạng thái</option>
                <option value="SENT">SENT</option>
                <option value="RETRYING">RETRYING</option>
                <option value="FAILED">FAILED</option>
              </select>
            </div>
          </div>

          {notifLoading && (
            <div className="notif-state-box" aria-busy="true">
              <p>Đang tải danh sách thông báo...</p>
            </div>
          )}

          {!notifLoading && notifError && (
            <div className="notif-state-box error" role="alert">
              <AlertCircle size={20} />
              <p>{notifError}</p>
              <button
                type="button"
                className="btn btn-primary"
                onClick={() => loadNotifications({ notifyOnError: true })}
              >
                <RefreshCw size={15} />
                <span>Thử lại</span>
              </button>
            </div>
          )}

          {!notifLoading && !notifError && notifications.length === 0 && (
            <div className="notif-state-box">
              <Bell size={24} />
              <p>Chưa có bản ghi thông báo nào khớp với bộ lọc hiện tại.</p>
            </div>
          )}

          {!notifLoading && !notifError && notifications.length > 0 && (
            <>
              <div className="notif-list">
                {notifications.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    className="notif-row-btn"
                    onClick={() => handleViewNotificationDetail(item)}
                  >
                    <div className="notif-row-left">
                      <span className="notif-channel-chip">{item.channel}</span>
                      <div>
                        <div className="notif-template-title">{item.template}</div>
                        <div className="notif-timestamp">{formatDateTime(item.timestamp)}</div>
                      </div>
                    </div>
                    <span className={`notif-status-pill ${String(item.status || '').toLowerCase()}`}>
                      {item.status}
                    </span>
                  </button>
                ))}
              </div>

              {notifTotalPages > 1 && (
                <div className="notif-pagination">
                  <button
                    type="button"
                    className="btn btn-outline"
                    disabled={notifPage <= 1}
                    onClick={() => setNotifPage((p) => Math.max(1, p - 1))}
                  >
                    Trang trước
                  </button>
                  <span className="notif-page-info">
                    Trang {notifPage} / {notifTotalPages}
                  </span>
                  <button
                    type="button"
                    className="btn btn-outline"
                    disabled={notifPage >= notifTotalPages}
                    onClick={() => setNotifPage((p) => p + 1)}
                  >
                    Trang sau
                  </button>
                </div>
              )}
            </>
          )}
        </div>
      )}

      {/* Notification Detail Modal */}
      {selectedNotif && (
        <div className="profile-modal-overlay" onClick={() => setSelectedNotif(null)}>
          <div className="profile-modal-box" onClick={(e) => e.stopPropagation()} role="dialog" aria-modal="true">
            <div className="profile-modal-header">
              <h3 className="profile-modal-title">Chi tiết thông báo</h3>
              <button
                type="button"
                onClick={() => setSelectedNotif(null)}
                className="profile-modal-close-btn"
                aria-label="Đóng chi tiết thông báo"
              >
                <X size={18} />
              </button>
            </div>
            <div className="profile-modal-body">
              {notifDetailLoading && <p className="profile-subdesc">Đang tải chi tiết...</p>}
              <div className="notif-detail-row">
                <span>Mã thông báo:</span>
                <code>{selectedNotif.id}</code>
              </div>
              <div className="notif-detail-row">
                <span>Mẫu thông báo:</span>
                <strong>{selectedNotif.template}</strong>
              </div>
              <div className="notif-detail-row">
                <span>Kênh gửi:</span>
                <strong>{selectedNotif.channel}</strong>
              </div>
              <div className="notif-detail-row">
                <span>Trạng thái:</span>
                <strong>{selectedNotif.status}</strong>
              </div>
              <div className="notif-detail-row">
                <span>Thời gian:</span>
                <strong>{formatDateTime(selectedNotif.timestamp)}</strong>
              </div>
            </div>
            <div className="profile-modal-footer">
              <button
                type="button"
                onClick={() => setSelectedNotif(null)}
                className="btn btn-primary"
              >
                Đóng
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
