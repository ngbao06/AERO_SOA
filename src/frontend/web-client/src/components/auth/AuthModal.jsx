import React, { useState } from 'react';
import { X, Mail, Lock, User, Phone, ArrowRight, ShieldCheck } from 'lucide-react';
import { useAuthStore } from '../../stores/useAuthStore';
import './AuthModal.css';

export default function AuthModal() {
  const {
    isAuthModalOpen,
    closeAuthModal,
    authMode,
    setAuthMode,
    login,
    register,
    loginWithGoogle,
    isLoading,
    error,
    successMessage,
  } = useAuthStore();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [fullName, setFullName] = useState('');
  const [phone, setPhone] = useState('');

  if (!isAuthModalOpen) return null;

  const isLogin = authMode !== 'register';

  const handleSubmit = (e) => {
    e.preventDefault();
    if (isLogin) {
      login(email, password);
    } else {
      register({
        fullName,
        email,
        password,
        ...(phone.trim() ? { phone: phone.trim() } : {}),
      });
    }
  };

  const handleGoogleLogin = () => {
    loginWithGoogle();
  };

  const handleSwitchMode = (mode) => {
    setAuthMode(mode);
  };

  return (
    <div className="modal-backdrop animate-fade-in" onClick={closeAuthModal}>
      <div className="modal-dialog" onClick={(e) => e.stopPropagation()}>
        <button type="button" className="modal-close-btn" onClick={closeAuthModal} aria-label="Đóng">
          <X size={20} />
        </button>

        {/* Modal Header */}
        <div className="modal-header">
          <h2 className="modal-title">
            {isLogin ? 'Đăng nhập' : 'Đăng ký tài khoản'}
          </h2>
          <p className="modal-subtext">
            {isLogin 
              ? 'Chào mừng bạn quay lại với hệ sinh thái bay AERO!' 
              : 'Đăng ký ngay để nhận Voucher WELCOME10 giảm 10% vé đầu tiên!'}
          </p>
        </div>

        {/* Form Body */}
        <form onSubmit={handleSubmit} className="modal-form">
          {error && <div className="form-error-alert" role="alert">{error}</div>}
          {successMessage && <div className="form-success-alert" role="status">{successMessage}</div>}

          {!isLogin && (
            <>
              <div className="form-group">
                <label className="form-label">Họ và tên</label>
                <div className="input-with-icon">
                  <User size={18} className="input-icon" />
                  <input 
                    type="text" 
                    className="form-input" 
                    placeholder="Ví dụ: Nguyễn Văn A"
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    required 
                  />
                </div>
              </div>

              <div className="form-group">
                <label className="form-label">Số điện thoại</label>
                <div className="input-with-icon">
                  <Phone size={18} className="input-icon" />
                  <input 
                    type="tel" 
                    className="form-input" 
                    placeholder="Ví dụ: +84901234567"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    required 
                  />
                </div>
              </div>
            </>
          )}

          <div className="form-group">
            <label className="form-label">Email</label>
            <div className="input-with-icon">
              <Mail size={18} className="input-icon" />
              <input 
                type="email" 
                className="form-input" 
                placeholder="passenger@example.com"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required 
              />
            </div>
          </div>

          <div className="form-group">
            <label className="form-label">Mật khẩu</label>
            <div className="input-with-icon">
              <Lock size={18} className="input-icon" />
              <input 
                type="password" 
                className="form-input" 
                placeholder={isLogin ? 'Nhập mật khẩu của bạn' : 'Tối thiểu 8 ký tự (hoa, thường, số, ký tự đặc biệt)'}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required 
              />
            </div>
          </div>

          <button type="submit" className="btn btn-primary btn-submit-auth" disabled={isLoading}>
            <span>{isLoading ? 'Đang xử lý...' : (isLogin ? 'Đăng nhập ngay' : 'Đăng ký tài khoản')}</span>
            <ArrowRight size={18} />
          </button>
        </form>

        {/* Social / Google OAuth2 */}
        <div className="auth-separator">
          <span>hoặc tiếp tục với</span>
        </div>

        <button type="button" className="btn btn-google" onClick={handleGoogleLogin} disabled={isLoading}>
          <svg width="18" height="18" viewBox="0 0 24 24">
            <path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"/>
            <path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"/>
            <path fill="#FBBC05" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.06H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.94l2.85-2.22.81-.63z"/>
            <path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.06l3.66 2.84c.87-2.6 3.3-4.52 6.16-4.52z"/>
          </svg>
          <span>Tiếp tục với Google</span>
        </button>

        {/* Switch Login / Register prompt */}
        <div className="auth-switch-prompt">
          {isLogin ? (
            <span>
              Chưa có tài khoản?{' '}
              <button 
                type="button" 
                className="auth-switch-link" 
                onClick={() => handleSwitchMode('register')}
              >
                Đăng ký
              </button>
            </span>
          ) : (
            <span>
              Đã có tài khoản?{' '}
              <button 
                type="button" 
                className="auth-switch-link" 
                onClick={() => handleSwitchMode('login')}
              >
                Đăng nhập
              </button>
            </span>
          )}
        </div>

        <div className="auth-footer-note">
          <ShieldCheck size={14} />
          <span>Bảo mật thông tin theo tiêu chuẩn quốc tế</span>
        </div>
      </div>
    </div>
  );
}
