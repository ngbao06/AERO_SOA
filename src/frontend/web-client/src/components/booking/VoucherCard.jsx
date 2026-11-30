import React, { useState, useEffect, useCallback } from 'react';
import { Ticket, Lock, CheckCircle, X, Sparkles, RefreshCw, AlertCircle } from 'lucide-react';
import { useAuthStore } from '../../stores/useAuthStore';
import { useToastStore } from '../../stores/useToastStore';
import { useBookingStore } from '../../stores/useBookingStore';
import { useSearchStore } from '../../stores/useSearchStore';
import { loyaltyApi } from '../../api/loyaltyApi';
import './VoucherCard.css';

const VOUCHER_CODE_PATTERN = /^[A-Z0-9_-]{3,30}$/;

const formatVoucherDiscountLabel = (voucher) => {
  const val = Number(voucher?.discountValue || 0);
  if (voucher?.discountType === 'PERCENT' || voucher?.discountType === 'PERCENTAGE') {
    return `-${val}%`;
  }
  if (val >= 1000) {
    return `-${Math.round(val / 1000)}k ₫`;
  }
  return `-${new Intl.NumberFormat('vi-VN').format(val)} ₫`;
};

export default function VoucherCard() {
  const { user, isAuthenticated, openAuthModal } = useAuthStore();
  const showToast = useToastStore((state) => state.showToast);
  const { appliedVoucher, applyVoucher, removeVoucher, bookingId, passengers } = useBookingStore();
  const { selectedFlight, cabinClass } = useSearchStore();

  const [inputCode, setInputCode] = useState('');
  const [applying, setApplying] = useState(false);
  const [vouchers, setVouchers] = useState([]);
  const [loadingVouchers, setLoadingVouchers] = useState(false);
  const [vouchersError, setVouchersError] = useState(null);
  const [vouchersMeta, setVouchersMeta] = useState({ loaded: false, totalPages: 1 });

  const isLocked = !isAuthenticated || !user;

  const fetchAvailableVouchers = useCallback(async () => {
    if (isLocked) {
      setVouchers([]);
      setVouchersError(null);
      setVouchersMeta({ loaded: false, totalPages: 1 });
      return;
    }

    setLoadingVouchers(true);
    setVouchersError(null);
    try {
      const res = await loyaltyApi.getMyVouchers({ page: 1, pageSize: 100 });
      const items = Array.isArray(res) ? res : res?.items || [];
      const nowMs = Date.now();
      const activeItems = items.filter((v) => {
        if (v.status && v.status !== 'AVAILABLE') return false;
        if (v.expiresAt) {
          const expMs = Date.parse(v.expiresAt);
          if (!Number.isNaN(expMs) && expMs <= nowMs) return false;
        }
        return true;
      });
      setVouchers(activeItems);
      setVouchersMeta({
        loaded: true,
        totalPages: Number(res?.totalPages || 1),
      });
    } catch (err) {
      const msg = err?.message || 'Không thể tải danh sách voucher.';
      setVouchers([]);
      setVouchersError(msg);
      setVouchersMeta({ loaded: false, totalPages: 1 });
    } finally {
      setLoadingVouchers(false);
    }
  }, [isLocked]);

  useEffect(() => {
    fetchAvailableVouchers();
  }, [fetchAvailableVouchers]);

  const handleLockedClick = (e) => {
    e.preventDefault();
    e.stopPropagation();
    showToast('Vui lòng đăng nhập để xem và áp dụng mã giảm giá!', 'info', 3500);
    openAuthModal('login');
  };

  const estimatedOrderAmount = (() => {
    if (!selectedFlight) return undefined;
    const totalPax = Math.max(1, passengers.length);
    const unitPrice =
      cabinClass === 'BUSINESS'
        ? Number(selectedFlight.prices?.business ?? selectedFlight.basePriceBusiness ?? 0)
        : Number(selectedFlight.prices?.economy ?? selectedFlight.basePriceEconomy ?? 0);
    const total = unitPrice * totalPax;
    return total > 0 ? total.toFixed(2) : undefined;
  })();

  const handleApply = async (codeToApply) => {
    const code = (codeToApply || inputCode).trim().toUpperCase();
    if (!code) {
      showToast('Vui lòng nhập mã giảm giá.', 'error');
      return;
    }

    if (!VOUCHER_CODE_PATTERN.test(code)) {
      showToast('Mã voucher không hợp lệ (chỉ gồm chữ in hoa, số, "-" hoặc "_", từ 3-30 ký tự).', 'error');
      return;
    }

    if (bookingId) {
      setApplying(true);
      try {
        const res = await loyaltyApi.validateVoucher({
          code,
          bookingId,
          orderAmount: estimatedOrderAmount,
        });
        applyVoucher({
          voucherId: res.voucherId,
          code: res.code || code,
          discountType: res.discountType,
          discountValue: Number(res.discountValue || 0),
          expiresAt: res.expiresAt,
          pendingVerification: false,
        });
        showToast(`Áp dụng voucher ${res.code || code} thành công!`, 'success');
        setInputCode('');
      } catch (err) {
        const msg = err?.message || 'Mã voucher không hợp lệ, đã sử dụng hoặc đã hết hạn.';
        showToast(msg, 'error', 4000);
      } finally {
        setApplying(false);
      }
      return;
    }

    // Step 1 (before bookingId exists): match against real fetched vouchers first
    const matched = vouchers.find((v) => v.code?.toUpperCase() === code);
    if (matched) {
      applyVoucher({
        voucherId: matched.id,
        code: matched.code,
        discountType: matched.discountType,
        discountValue: Number(matched.discountValue || 0),
        expiresAt: matched.expiresAt,
        pendingVerification: false,
      });
      showToast(`Đã chọn voucher ${matched.code}!`, 'success');
      setInputCode('');
      return;
    }

    if (vouchersMeta.loaded && vouchersMeta.totalPages <= 1) {
      showToast('Mã voucher không tồn tại, đã hết hạn hoặc không khả dụng cho tài khoản của bạn.', 'error', 4000);
      return;
    }

    // Fallback when voucher list is paginated >100 or temporarily unavailable:
    // Record code cleanly for server-side verification during initiateBooking (no fake discount).
    applyVoucher({
      code,
      discountType: null,
      discountValue: 0,
      pendingVerification: true,
    });
    showToast(`Đã ghi nhận mã ${code}. Hệ thống sẽ xác thực khi khởi tạo đặt vé.`, 'info', 3500);
    setInputCode('');
  };

  return (
    <div
      className={`booking-card voucher-card-wrapper ${isLocked ? 'locked-state' : ''}`}
      onClick={isLocked ? handleLockedClick : undefined}
    >
      <div className="card-title-row">
        <h2 className="card-heading">
          <Ticket size={20} className="card-heading-icon" />
          <span>Mã giảm giá & Voucher ưu đãi</span>
        </h2>
        {isLocked && (
          <span className="locked-pill-badge">
            <Lock size={13} />
            <span>Yêu cầu đăng nhập</span>
          </span>
        )}
      </div>

      {isLocked && (
        <div className="locked-overlay" onClick={handleLockedClick} role="button" tabIndex={0}>
          <div className="locked-overlay-content">
            <div className="lock-icon-circle">
              <Lock size={20} />
            </div>
            <strong>Đăng nhập để sử dụng Voucher</strong>
            <p>Đăng nhập tài khoản AERO để xem ví voucher cá nhân và nhận ưu đãi giảm giá vé.</p>
            <button type="button" className="btn-locked-login" onClick={handleLockedClick}>
              Đăng nhập ngay
            </button>
          </div>
        </div>
      )}

      <div className="voucher-content-body">
        {!appliedVoucher ? (
          <>
            <div className="voucher-input-group">
              <input
                type="text"
                className="booking-form-input voucher-field"
                placeholder="Nhập mã voucher của bạn"
                value={inputCode}
                onChange={(e) => setInputCode(e.target.value.toUpperCase())}
                disabled={isLocked || applying}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    handleApply();
                  }
                }}
              />
              <button
                type="button"
                className="btn-apply-voucher"
                onClick={() => handleApply()}
                disabled={isLocked || applying}
              >
                {applying ? 'Đang kiểm tra...' : 'Áp dụng'}
              </button>
            </div>

            <div className="voucher-suggestions-block">
              <div className="suggestions-title">
                <Sparkles size={14} />
                <span>Voucher khả dụng từ tài khoản của bạn:</span>
              </div>

              {loadingVouchers ? (
                <p className="voucher-state-note">Đang tải danh sách voucher...</p>
              ) : vouchersError ? (
                <div className="voucher-error-box">
                  <span className="voucher-error-text">
                    <AlertCircle size={14} />
                    <span>{vouchersError}</span>
                  </span>
                  <button
                    type="button"
                    className="btn-voucher-retry"
                    onClick={(e) => {
                      e.stopPropagation();
                      fetchAvailableVouchers();
                    }}
                  >
                    <RefreshCw size={13} />
                    <span>Thử lại</span>
                  </button>
                </div>
              ) : vouchers.length > 0 ? (
                <div className="voucher-chips-grid">
                  {vouchers.map((v) => (
                    <button
                      key={v.id || v.code}
                      type="button"
                      className="voucher-chip-btn"
                      onClick={(e) => {
                        e.stopPropagation();
                        if (isLocked) {
                          handleLockedClick(e);
                          return;
                        }
                        handleApply(v.code);
                      }}
                    >
                      <strong>{v.code}</strong>
                      <span>{formatVoucherDiscountLabel(v)}</span>
                    </button>
                  ))}
                </div>
              ) : (
                <p className="voucher-state-note">
                  Hiện chưa có voucher khả dụng trong ví của bạn.
                </p>
              )}
            </div>
          </>
        ) : (
          <div className="voucher-applied-box">
            <div className="voucher-applied-info">
              <CheckCircle size={20} className="check-applied-icon" />
              <div>
                <strong>{appliedVoucher.code}</strong>
                <span>
                  {appliedVoucher.pendingVerification
                    ? 'Đã ghi nhận — sẽ được xác thực với máy chủ khi giữ ghế'
                    : appliedVoucher.discountType === 'PERCENT' || appliedVoucher.discountType === 'PERCENTAGE'
                      ? `Giảm ${appliedVoucher.discountValue}% tổng tiền vé`
                      : `Giảm ${new Intl.NumberFormat('vi-VN').format(appliedVoucher.discountValue || 0)} ₫`}
                </span>
              </div>
            </div>
            <button
              type="button"
              className="btn-remove-voucher"
              onClick={removeVoucher}
              title="Gỡ bỏ mã giảm giá này"
            >
              <X size={16} />
              <span>Gỡ bỏ</span>
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
