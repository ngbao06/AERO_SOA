import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowRight,
  Check,
  Clock,
  Copy,
  Gift,
  LogIn,
  RefreshCw,
  Sparkles,
  Tag,
} from 'lucide-react';
import { loyaltyApi } from '../../api/loyaltyApi';
import { useAuthStore } from '../../stores/useAuthStore';
import { useToastStore } from '../../stores/useToastStore';
import { navigate } from '../../utils/navigation';
import './WelcomeVoucher.css';

const formatVoucherMeta = (voucher) => {
  const isPercent = voucher.discountType === 'PERCENT' || voucher.discountType === 'PERCENTAGE';
  const rawVal = Number(voucher.discountValue) || 0;
  const discountPill = isPercent
    ? `-${rawVal}%`
    : rawVal >= 1000
      ? `-${Math.round(rawVal / 1000)}K`
      : `-${rawVal.toLocaleString('vi-VN')}₫`;

  const title = isPercent
    ? `Giảm ${rawVal}% giá vé với mã ${voucher.code}`
    : `Giảm ${rawVal.toLocaleString('vi-VN')} ₫ cho đặt chỗ của bạn`;

  const expiry = voucher.expiresAt
    ? new Date(voucher.expiresAt).toLocaleDateString('vi-VN')
    : 'Theo thời hạn chương trình';

  const ownerNote = voucher.ownerUserId
    ? 'Ưu đãi riêng của bạn'
    : Number(voucher.pointsCost || 0) > 0
      ? `Đổi với ${Number(voucher.pointsCost).toLocaleString('vi-VN')} điểm`
      : 'Quà tặng thành viên mới';

  return { discountPill, title, expiry, ownerNote, isPercent, rawVal };
};

export default function WelcomeVoucher() {
  const [vouchers, setVouchers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [copied, setCopied] = useState(false);
  const copyTimerRef = useRef(null);

  const openAuthModal = useAuthStore((state) => state.openAuthModal);
  const isAuthenticated = useAuthStore((state) => state.isAuthenticated);
  const showToast = useToastStore((state) => state.showToast);

  const loadVouchers = useCallback(async ({ notifyOnError = false } = {}) => {
    setLoading(true);
    setError(null);
    try {
      const response = isAuthenticated
        ? await loyaltyApi.getMyVouchers({ page: 1, pageSize: 20 })
        : await loyaltyApi.getVouchers({ page: 1, pageSize: 10 });
      const items = Array.isArray(response) ? response : response?.items || [];
      const now = Date.now();
      const active = items.filter((item) => {
        if (item.status && item.status !== 'AVAILABLE') return false;
        if (!item.expiresAt) return true;
        return new Date(item.expiresAt).getTime() > now;
      });
      setVouchers(active);
    } catch (err) {
      setVouchers([]);
      setError({
        status: err?.status ?? null,
        message: err?.message || 'Không thể tải danh sách voucher ưu đãi.',
      });
      if (notifyOnError && err?.status !== 401) {
        showToast(err?.message || 'Không thể tải voucher ưu đãi.', 'error', 3000);
      }
    } finally {
      setLoading(false);
    }
  }, [isAuthenticated, showToast]);

  useEffect(() => {
    loadVouchers();
  }, [loadVouchers, isAuthenticated]);

  useEffect(() => () => {
    if (copyTimerRef.current) {
      clearTimeout(copyTimerRef.current);
    }
  }, []);

  const featuredVoucher =
    vouchers.find((v) => v.code?.toUpperCase().includes('WELCOME')) || vouchers[0] || null;

  const handleCopy = async () => {
    if (!featuredVoucher?.code) return;
    try {
      if (navigator?.clipboard?.writeText) {
        await navigator.clipboard.writeText(featuredVoucher.code);
      }
      setCopied(true);
      showToast(`Đã sao chép mã ${featuredVoucher.code}`, 'success', 2500);
      if (copyTimerRef.current) {
        clearTimeout(copyTimerRef.current);
      }
      copyTimerRef.current = setTimeout(() => setCopied(false), 2500);
    } catch {
      showToast('Không thể sao chép mã. Vui lòng thử lại.', 'error', 2500);
    }
  };

  if (loading) {
    return (
      <section id="promotions-section" className="welcome-voucher-section" aria-label="Ưu đãi thành viên">
        <div className="container">
          <div className="voucher-banner-card voucher-skeleton-card" aria-busy="true">
            <div className="voucher-card-left">
              <div className="voucher-skeleton-circle" />
              <div className="voucher-skeleton-lines">
                <div className="voucher-skeleton-line short" />
                <div className="voucher-skeleton-line long" />
                <div className="voucher-skeleton-line medium" />
              </div>
            </div>
            <div className="voucher-skeleton-cta" />
          </div>
        </div>
      </section>
    );
  }

  if (error) {
    const isAuthRequired = error.status === 401 || !isAuthenticated;
    return (
      <section id="promotions-section" className="welcome-voucher-section" aria-label="Ưu đãi thành viên">
        <div className="container">
          <div className="voucher-banner-card voucher-state-card">
            <div className="voucher-card-left">
              <div className="voucher-icon-badge" aria-hidden="true">
                {isAuthRequired ? <Gift /> : <AlertCircle />}
              </div>
              <div className="voucher-text-content">
                <div className="voucher-tag-row">
                  <span className="badge badge-accent">
                    <Sparkles data-icon="inline-start" />
                    {isAuthRequired ? 'Kho Voucher Thành Viên' : 'Lỗi Tải Dữ Liệu'}
                  </span>
                </div>
                <h3 className="voucher-card-title">
                  {isAuthRequired
                    ? 'Đăng nhập để mở khóa mã giảm giá dành riêng cho bạn'
                    : 'Không thể tải danh sách voucher hiện hành'}
                </h3>
                <p className="voucher-card-desc">
                  {isAuthRequired
                    ? 'Đăng nhập hoặc đăng ký tài khoản AERO để xem toàn bộ voucher khả dụng từ hệ thống.'
                    : error.message}
                </p>
              </div>
            </div>

            <div className="voucher-state-actions">
              {isAuthRequired ? (
                <>
                  <button
                    type="button"
                    className="btn btn-copy-coupon"
                    onClick={() => openAuthModal('login')}
                  >
                    <LogIn size={16} />
                    <span>Đăng nhập</span>
                  </button>
                  <button
                    type="button"
                    className="btn btn-claim-now"
                    onClick={() => openAuthModal('register')}
                  >
                    <span>Đăng ký</span>
                    <ArrowRight size={16} />
                  </button>
                </>
              ) : (
                <button
                  type="button"
                  className="btn btn-copy-coupon"
                  onClick={() => loadVouchers({ notifyOnError: true })}
                >
                  <RefreshCw size={16} />
                  <span>Thử lại</span>
                </button>
              )}
            </div>
          </div>
        </div>
      </section>
    );
  }

  if (!featuredVoucher) {
    return (
      <section id="promotions-section" className="welcome-voucher-section" aria-label="Ưu đãi thành viên">
        <div className="container">
          <div className="voucher-banner-card voucher-state-card">
            <div className="voucher-card-left">
              <div className="voucher-icon-badge" aria-hidden="true">
                <Tag />
              </div>
              <div className="voucher-text-content">
                <h3 className="voucher-card-title">Hiện chưa có mã voucher khả dụng</h3>
                <p className="voucher-card-desc">
                  Hãy kiểm tra trang Khuyến mãi hoặc tích lũy dặm bay để đổi ưu đãi mới nhất từ AERO.
                </p>
              </div>
            </div>
            <div className="voucher-state-actions">
              <button
                type="button"
                className="btn btn-claim-now"
                onClick={() => navigate('/promotions')}
              >
                <span>Xem ưu đãi</span>
                <ArrowRight size={16} />
              </button>
              <button
                type="button"
                className="btn btn-outline"
                onClick={() => loadVouchers({ notifyOnError: true })}
              >
                <RefreshCw size={16} />
                <span>Làm mới</span>
              </button>
            </div>
          </div>
        </div>
      </section>
    );
  }

  const meta = formatVoucherMeta(featuredVoucher);

  return (
    <section id="promotions-section" className="welcome-voucher-section" aria-label="Ưu đãi thành viên">
      <div className="container">
        <div className="voucher-banner-card">
          <div className="voucher-card-left">
            <div className="voucher-icon-badge-wrapper">
              <div className="voucher-icon-badge" aria-hidden="true">
                <Gift />
              </div>
              <span className="voucher-discount-pill">{meta.discountPill}</span>
            </div>

            <div className="voucher-text-content">
              <div className="voucher-tag-row">
                <span className="badge badge-accent">
                  <Sparkles data-icon="inline-start" />
                  Ưu Đãi Đặc Biệt
                </span>
                <span className="voucher-expiry">
                  <Clock data-icon="inline-start" />
                  Hạn dùng đến {meta.expiry}
                </span>
              </div>

              <h3 className="voucher-card-title">{meta.title}</h3>
              <p className="voucher-card-desc">
                Áp dụng trực tiếp ở bước nhập thông tin hành khách khi đặt vé trên AERO.
              </p>

              <div className="voucher-perks-row">
                <span className="voucher-perk-chip">{meta.ownerNote}</span>
                {featuredVoucher.status && (
                  <span className="voucher-perk-chip">Trạng thái: {featuredVoucher.status}</span>
                )}
                {vouchers.length > 1 && (
                  <span className="voucher-perk-chip">+{vouchers.length - 1} mã khác đang mở</span>
                )}
              </div>
            </div>
          </div>

          <div className="voucher-ticket-divider" aria-hidden="true" />

          <div className="voucher-card-right">
            <button
              type="button"
              className="voucher-coupon-box"
              onClick={handleCopy}
              title="Nhấp để sao chép mã giảm giá"
            >
              <span className="coupon-sub-label">MÃ GIẢM GIÁ</span>
              <span className="coupon-code-text">{featuredVoucher.code}</span>
              <span className="coupon-hint">{copied ? 'Đã sao chép vào bộ nhớ!' : 'Chạm để sao chép'}</span>
            </button>

            <div className="voucher-actions-group">
              <button
                type="button"
                className={`btn btn-copy-coupon ${copied ? 'btn-copied' : ''}`}
                onClick={handleCopy}
                aria-live="polite"
              >
                {copied ? (
                  <>
                    <Check data-icon="inline-start" />
                    <span>Đã sao chép!</span>
                  </>
                ) : (
                  <>
                    <Copy data-icon="inline-start" />
                    <span>Sao chép mã</span>
                  </>
                )}
              </button>

              {!isAuthenticated ? (
                <button
                  type="button"
                  className="btn btn-outline btn-claim-now"
                  onClick={() => openAuthModal('register')}
                >
                  <span>Đăng ký nhận</span>
                  <ArrowRight data-icon="inline-end" />
                </button>
              ) : (
                <button
                  type="button"
                  className="btn btn-outline btn-claim-now"
                  onClick={() => navigate('/promotions')}
                >
                  <span>Tất cả ưu đãi</span>
                  <ArrowRight data-icon="inline-end" />
                </button>
              )}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
