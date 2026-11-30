import React, { useEffect, useRef, useState } from 'react';
import { CheckCircle2, AlertCircle, Loader2, ArrowRight, MailCheck } from 'lucide-react';
import { authApi } from '../api/authApi';
import { navigate } from '../utils/navigation';
import { useAuthStore } from '../stores/useAuthStore';

export default function VerifyEmailPage() {
  const [status, setStatus] = useState('loading'); // 'loading' | 'success' | 'error'
  const [message, setMessage] = useState('Đang xác thực email và kích hoạt tài khoản của bạn...');
  const hasRequestedRef = useRef(false);
  const openAuthModal = useAuthStore((state) => state.openAuthModal);

  useEffect(() => {
    if (hasRequestedRef.current) return;
    hasRequestedRef.current = true;

    const searchParams = new URLSearchParams(window.location.search);
    const token = searchParams.get('token');

    if (!token) {
      setStatus('error');
      setMessage('Liên kết kích hoạt không hợp lệ hoặc thiếu mã xác thực (token).');
      return;
    }

    authApi
      .verifyEmail(token)
      .then(() => {
        setStatus('success');
        setMessage('Tài khoản của bạn đã được kích hoạt thành công! Bạn có thể đăng nhập ngay bây giờ.');
        window.history.replaceState({}, '', '/verify-email');
      })
      .catch((err) => {
        setStatus('error');
        setMessage(
          err?.message ||
            'Mã xác thực không hợp lệ hoặc đã hết hạn. Vui lòng kiểm tra lại liên kết kích hoạt.'
        );
      });
  }, []);

  const handleOpenLogin = () => {
    navigate('/');
    openAuthModal('login');
  };

  return (
    <main
      style={{
        minHeight: '65vh',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: '48px 16px',
        background: 'linear-gradient(180deg, #f8fafc 0%, #eef4ff 100%)',
      }}
    >
      <div
        style={{
          width: '100%',
          maxWidth: '480px',
          background: '#ffffff',
          borderRadius: '16px',
          padding: '36px 28px',
          boxShadow: '0 12px 32px rgba(15, 23, 42, 0.08)',
          border: '1px solid #e2e8f0',
          textAlign: 'center',
        }}
      >
        <div style={{ display: 'flex', justifyContent: 'center', marginBottom: '18px' }}>
          {status === 'loading' && (
            <Loader2 size={48} color="#0194f3" style={{ animation: 'spin 1s linear infinite' }} />
          )}
          {status === 'success' && <CheckCircle2 size={52} color="#16a34a" />}
          {status === 'error' && <AlertCircle size={52} color="#dc2626" />}
        </div>

        <h1 style={{ fontSize: '22px', fontWeight: 700, color: '#0f172a', marginBottom: '10px' }}>
          {status === 'loading' && 'Đang kích hoạt tài khoản'}
          {status === 'success' && 'Kích hoạt tài khoản thành công'}
          {status === 'error' && 'Kích hoạt tài khoản thất bại'}
        </h1>

        <p style={{ fontSize: '14.5px', color: '#475569', lineHeight: 1.6, marginBottom: '24px' }}>
          {message}
        </p>

        <div style={{ display: 'flex', gap: '12px', justifyContent: 'center', flexWrap: 'wrap' }}>
          {status === 'success' ? (
            <button
              type="button"
              onClick={handleOpenLogin}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '8px',
                padding: '11px 22px',
                borderRadius: '10px',
                border: 'none',
                background: '#0194f3',
                color: '#ffffff',
                fontWeight: 600,
                fontSize: '14px',
                cursor: 'pointer',
              }}
            >
              <MailCheck size={17} />
              <span>Đăng nhập ngay</span>
              <ArrowRight size={16} />
            </button>
          ) : (
            <button
              type="button"
              onClick={() => navigate('/')}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '8px',
                padding: '11px 22px',
                borderRadius: '10px',
                border: '1px solid #cbd5e1',
                background: '#ffffff',
                color: '#0f172a',
                fontWeight: 600,
                fontSize: '14px',
                cursor: 'pointer',
              }}
            >
              <span>Về trang chủ</span>
            </button>
          )}
        </div>
      </div>
    </main>
  );
}
