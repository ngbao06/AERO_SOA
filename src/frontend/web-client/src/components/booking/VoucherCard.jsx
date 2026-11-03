import React, { useState } from 'react';
import { Ticket, Lock, CheckCircle, X, Sparkles } from 'lucide-react';
import { useAuthStore } from '../../stores/useAuthStore';
import { useToastStore } from '../../stores/useToastStore';
import { useBookingStore } from '../../stores/useBookingStore';
import './VoucherCard.css';

const SUGGESTED_VOUCHERS = [
  { code: 'WELCOME10', title: 'WELCOME10 (Giảm 10%)', discountType: 'PERCENT', discountValue: 10 },
  { code: 'AEROFLY50', title: 'AEROFLY50 (Giảm 50.000 ₫)', discountType: 'FIXED', discountValue: 50000 },
  { code: 'SUMMER2026', title: 'SUMMER2026 (Giảm 100.000 ₫)', discountType: 'FIXED', discountValue: 100000 },
];

export default function VoucherCard() {
  const { user, isAuthenticated, openAuthModal } = useAuthStore();
  const showToast = useToastStore((state) => state.showToast);
  const { appliedVoucher, applyVoucher, removeVoucher } = useBookingStore();

  const [inputCode, setInputCode] = useState('');
  const [loading, setLoading] = useState(false);

  // Xử lý khi click vào card lúc chưa đăng nhập
  const handleLockedClick = (e) => {
    e.preventDefault();
    e.stopPropagation();
    showToast('Vui lòng đăng nhập để sử dụng mã giảm giá & voucher!', 'info', 3500);
    openAuthModal('login');
  };

  const handleApply = (codeToApply) => {
    const code = (codeToApply || inputCode).trim().toUpperCase();
    if (!code) {
      showToast('Vui lòng nhập mã giảm giá.', 'error');
      return;
    }

    setLoading(true);
    setTimeout(() => {
      setLoading(false);
      // Kiểm tra danh sách voucher hợp lệ
      const matched = SUGGESTED_VOUCHERS.find((v) => v.code === code);
      if (matched) {
        applyVoucher({
          code: matched.code,
          discountType: matched.discountType,
          discountValue: matched.discountValue,
          title: matched.title,
        });
        showToast(`Áp dụng voucher ${matched.code} thành công!`, 'success');
        setInputCode('');
      } else if (code.startsWith('AERO') || code.startsWith('FLY')) {
        // Fallback linh hoạt cho các mã voucher tự nhập khác
        applyVoucher({
          code,
          discountType: 'PERCENT',
          discountValue: 10,
          title: `${code} (Giảm 10%)`,
        });
        showToast(`Áp dụng voucher ${code} thành công!`, 'success');
        setInputCode('');
      } else {
        showToast('Mã voucher không tồn tại hoặc đã hết hạn sử dụng.', 'error');
      }
    }, 300);
  };

  const isLocked = !isAuthenticated || !user;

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

      {/* Lớp phủ chặn và làm mờ nếu chưa đăng nhập theo đúng yêu cầu */}
      {isLocked && (
        <div className="locked-overlay" onClick={handleLockedClick} role="button" tabIndex={0}>
        </div>
      )}

      {/* Nội dung form voucher */}
      <div className="voucher-content-body">
        {/* Nếu chưa áp dụng voucher */}
        {!appliedVoucher ? (
          <>
            <div className="voucher-input-group">
              <input
                type="text"
                className="booking-form-input voucher-field"
                placeholder="Nhập mã voucher (VD: WELCOME10)"
                value={inputCode}
                onChange={(e) => setInputCode(e.target.value.toUpperCase())}
                disabled={isLocked || loading}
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
                disabled={isLocked || loading}
              >
                {loading ? 'Đang kiểm tra...' : 'Áp dụng'}
              </button>
            </div>

            {/* Danh sách voucher gợi ý khả dụng */}
            <div className="voucher-suggestions-block">
              <div className="suggestions-title">
                <Sparkles size={14} />
                <span>Mã ưu đãi gợi ý cho bạn:</span>
              </div>
              <div className="voucher-chips-grid">
                {SUGGESTED_VOUCHERS.map((v) => (
                  <button
                    key={v.code}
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
                    <span>{v.discountType === 'PERCENT' ? `-${v.discountValue}%` : `-${(v.discountValue / 1000)}k ₫`}</span>
                  </button>
                ))}
              </div>
            </div>
          </>
        ) : (
          /* Trạng thái đã áp dụng voucher thành công */
          <div className="voucher-applied-box">
            <div className="voucher-applied-info">
              <CheckCircle size={20} className="check-applied-icon" />
              <div>
                <strong>{appliedVoucher.code}</strong>
                <span>
                  {appliedVoucher.discountType === 'PERCENT'
                    ? `Đã giảm ${appliedVoucher.discountValue}% giá vé cơ sở`
                    : `Đã giảm ${new Intl.NumberFormat('vi-VN').format(appliedVoucher.discountValue)} ₫`}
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

