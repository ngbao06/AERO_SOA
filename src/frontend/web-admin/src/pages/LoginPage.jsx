import React, { useState } from 'react';
import { ShieldCheck, Lock, Mail, AlertCircle, Loader2 } from 'lucide-react';
import { useAuthStore } from '../stores/useAuthStore';
import { useToastStore } from '../stores/useToastStore';
import { navigate } from '../utils/navigation';
import logoImg from '../assets/logo.png';
import './LoginPage.css';

export default function LoginPage() {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [isLoading, setIsLoading] = useState(false);

  const login = useAuthStore((state) => state.login);
  const showToast = useToastStore((state) => state.showToast);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');

    if (!email || !password) {
      setError('Vui lòng nhập đầy đủ Email và Mật khẩu.');
      return;
    }

    setIsLoading(true);
    try {
      await login(email, password);
      showToast('Đăng nhập thành công với vai trò Quản trị viên!', 'success');
      navigate('/dashboard');
    } catch (err) {
      setError(err.message || 'Đăng nhập thất bại. Vui lòng kiểm tra lại thông tin.');
    } finally {
      setIsLoading(false);
    }
  };

  const fillDemoAdmin = () => {
    setEmail('admin@aero.test');
    setPassword('AdminSecret!123');
  };

  return (
    <div className="login-page-root">
      <div className="login-card">
        <div className="login-brand">
          <img src={logoImg} alt="AERO Admin" className="login-brand-logo" />
          <h2 className="login-title">AERO Portal Quản Trị</h2>
          <p className="login-subtitle">Hệ thống Điều hành & Quản lý Hạ tầng Hàng không</p>
        </div>

        {error && (
          <div className="login-error-alert">
            <AlertCircle size={18} style={{ flexShrink: 0 }} />
            <span>{error}</span>
          </div>
        )}

        <form className="login-form" onSubmit={handleSubmit}>
          <div className="form-group">
            <label className="form-label" htmlFor="admin-email">
              <Mail size={14} /> Email quản trị
            </label>
            <input
              id="admin-email"
              type="email"
              placeholder="admin@aero.test"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              disabled={isLoading}
              required
            />
          </div>

          <div className="form-group">
            <label className="form-label" htmlFor="admin-password">
              <Lock size={14} /> Mật khẩu bảo mật
            </label>
            <input
              id="admin-password"
              type="password"
              placeholder="••••••••"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              disabled={isLoading}
              required
            />
          </div>

          <button
            type="submit"
            className="btn btn-primary"
            style={{ width: '100%', padding: '12px', fontSize: '14.5px', marginTop: '6px' }}
            disabled={isLoading}
          >
            {isLoading ? (
              <>
                <Loader2 size={18} style={{ animation: 'spin 1s linear infinite' }} />
                <span>Đang xác thực...</span>
              </>
            ) : (
              <>
                <ShieldCheck size={18} />
                <span>Đăng nhập Quản trị viên</span>
              </>
            )}
          </button>
        </form>

        <div className="login-demo-box">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <strong>Tài khoản Quản trị viên đã seed:</strong>
            <button
              type="button"
              onClick={fillDemoAdmin}
              style={{ color: 'var(--primary)', fontWeight: 600, fontSize: '11.5px', textDecoration: 'underline' }}
            >
              Tự điền mẫu
            </button>
          </div>
          <div>Email: <code>admin@aero.test</code></div>
          <div>Mật khẩu: <code>AdminSecret!123</code></div>
        </div>
      </div>
    </div>
  );
}

