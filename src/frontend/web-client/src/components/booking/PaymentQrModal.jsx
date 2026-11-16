import React, { useState, useEffect, useCallback, useRef } from 'react';
import {
  X,
  Clock,
  RefreshCw,
  ShieldCheck,
  Copy,
  Check,
  ExternalLink,
  QrCode,
} from 'lucide-react';
import { bookingApi } from '../../api/bookingApi';
import { paymentApi } from '../../api/paymentApi';
import { useToastStore } from '../../stores/useToastStore';
import { formatVND, parseExpiryMs, PAYMENT_METHOD_LABELS } from './bookingFormatters';
import './PaymentQrModal.css';

export default function PaymentQrModal({
  isOpen,
  onClose,
  bookingId,
  paymentId,
  paymentMethod,
  amount,
  checkoutUrl,
  expiresAt,
  onPaymentConfirmed,
  onPaymentFailed,
  onPaymentExpired,
}) {
  const showToast = useToastStore((state) => state.showToast);

  const [secondsRemaining, setSecondsRemaining] = useState(300);
  const [copiedField, setCopiedField] = useState(null);
  const [isCheckingStatus, setIsCheckingStatus] = useState(false);
  const [statusMessage, setStatusMessage] = useState('Đang chờ xác nhận từ cổng thanh toán...');
  const [qrImgError, setQrImgError] = useState(false);

  const resolvedRef = useRef(false);

  useEffect(() => {
    if (isOpen) {
      resolvedRef.current = false;
      setQrImgError(false);
      setStatusMessage('Đang chờ xác nhận từ cổng thanh toán...');
    }
  }, [isOpen, paymentId, checkoutUrl]);

  const checkStatusNow = useCallback(
    async ({ manual = false, fromExpiry = false } = {}) => {
      if (!isOpen || !bookingId || resolvedRef.current) return;
      if (manual) setIsCheckingStatus(true);

      try {
        const [bookingRes, paymentRes] = await Promise.allSettled([
          bookingApi.getBookingStatus(bookingId),
          paymentId ? paymentApi.getPaymentStatus(paymentId) : Promise.resolve(null),
        ]);

        if (resolvedRef.current) return;

        const bookingStatusData =
          bookingRes.status === 'fulfilled' ? bookingRes.value : null;
        const paymentStatusData =
          paymentRes.status === 'fulfilled' ? paymentRes.value : null;

        const bookingStatus = bookingStatusData?.bookingStatus;
        const paymentStatus = paymentStatusData?.status;

        if (bookingStatus === 'CONFIRMED') {
          resolvedRef.current = true;
          onPaymentConfirmed?.({
            bookingId,
            paymentId,
            paymentMethod,
            amount,
          });
          return;
        }

        if (
          bookingStatus === 'PAYMENT_FAILED' ||
          bookingStatus === 'CANCELLED' ||
          paymentStatus === 'FAILED' ||
          paymentStatus === 'CANCELLED'
        ) {
          resolvedRef.current = true;
          const failReason =
            paymentStatus === 'FAILED' || bookingStatus === 'PAYMENT_FAILED'
              ? 'Giao dịch thanh toán không thành công. Hệ thống Saga đã tự động giải phóng ghế và hoàn trả voucher (nếu có).'
              : 'Giao dịch đặt vé đã bị hủy và bồi hoàn bởi hệ thống.';
          onPaymentFailed?.(failReason);
          return;
        }

        if (bookingStatus === 'EXPIRED') {
          resolvedRef.current = true;
          onPaymentExpired?.('Đơn đặt chỗ đã hết thời gian giữ ghế và thanh toán 5 phút.');
          return;
        }

        if (fromExpiry) {
          resolvedRef.current = true;
          onPaymentExpired?.('Phiên thanh toán 5 phút đã hết hạn.');
          return;
        }

        if (paymentStatus === 'COMPLETED') {
          setStatusMessage('Cổng thanh toán đã xác nhận — hệ thống đang xuất vé điện tử...');
          if (manual) {
            showToast('Thanh toán đã ghi nhận! Hệ thống đang hoàn tất phát hành vé...', 'info', 3000);
          }
        } else {
          setStatusMessage('Đang chờ xác nhận từ cổng thanh toán...');
          if (manual) {
            showToast('Giao dịch đang ở trạng thái chờ thanh toán. Vui lòng hoàn tất trên cổng Sandbox.', 'info', 3000);
          }
        }
      } catch (err) {
        if (manual) {
          showToast(err?.message || 'Không thể kiểm tra trạng thái thanh toán.', 'error', 3500);
        }
      } finally {
        if (manual) setIsCheckingStatus(false);
      }
    },
    [
      isOpen,
      bookingId,
      paymentId,
      paymentMethod,
      amount,
      onPaymentConfirmed,
      onPaymentFailed,
      onPaymentExpired,
      showToast,
    ]
  );

  // Countdown from real backend expiresAt
  useEffect(() => {
    if (!isOpen) return undefined;

    const expiryMs = parseExpiryMs(expiresAt) || Date.now() + 5 * 60 * 1000;
    const calcRemaining = () => Math.max(0, Math.floor((expiryMs - Date.now()) / 1000));

    const initial = calcRemaining();
    setSecondsRemaining(initial);
    if (initial <= 0) {
      checkStatusNow({ manual: false, fromExpiry: true });
      return undefined;
    }

    const timer = setInterval(() => {
      const rem = calcRemaining();
      setSecondsRemaining(rem);
      if (rem <= 0) {
        clearInterval(timer);
        checkStatusNow({ manual: false, fromExpiry: true });
      }
    }, 1000);

    return () => clearInterval(timer);
  }, [isOpen, expiresAt, checkStatusNow]);

  // Poll booking/payment status every 3s while modal is open
  useEffect(() => {
    if (!isOpen || !bookingId) return undefined;
    const pollId = setInterval(() => {
      checkStatusNow({ manual: false });
    }, 3000);

    return () => clearInterval(pollId);
  }, [isOpen, bookingId, checkStatusNow]);

  // Listen to real-time Socket.IO notification events dispatched on window
  useEffect(() => {
    if (!isOpen || !bookingId || typeof window === 'undefined') return undefined;

    const handleAeroNotification = (event) => {
      const detail = event?.detail;
      if (!detail) return;
      const matchesBooking = detail.bookingId && detail.bookingId === bookingId;
      const matchesPayment = detail.paymentId && paymentId && detail.paymentId === paymentId;
      if (matchesBooking || matchesPayment || detail.type === 'TicketIssued') {
        checkStatusNow({ manual: false });
      }
    };

    window.addEventListener('aero:notification', handleAeroNotification);
    return () => window.removeEventListener('aero:notification', handleAeroNotification);
  }, [isOpen, bookingId, paymentId, checkStatusNow]);

  if (!isOpen) return null;

  const minutes = Math.floor(secondsRemaining / 60);
  const seconds = secondsRemaining % 60;
  const isMoMo = paymentMethod === 'MOMO';
  const isBankTransfer = paymentMethod === 'BANK_TRANSFER';
  const methodLabel = PAYMENT_METHOD_LABELS[paymentMethod] || paymentMethod;

  const handleCopy = (field, value, label) => {
    if (!value) return;
    navigator.clipboard?.writeText(value);
    setCopiedField(field);
    showToast(`Đã sao chép ${label}.`, 'success', 2000);
  };

  const handleOpenCheckoutUrl = () => {
    if (!checkoutUrl) {
      showToast('Chưa có liên kết thanh toán từ cổng thanh toán.', 'error');
      return;
    }
    window.open(checkoutUrl, '_blank', 'noopener,noreferrer');
  };

  return (
    <div className="payment-qr-modal-backdrop" onClick={onClose} role="dialog" aria-modal="true">
      <div className="payment-qr-modal-card" onClick={(e) => e.stopPropagation()}>
        <div className={`qr-modal-header ${isMoMo ? 'momo-header' : 'vnpay-header'}`}>
          <div className="qr-modal-title-col">
            <h1 className="qr-badge-provider">{methodLabel}</h1>
            <h3>Hoàn tất thanh toán phiên giao dịch</h3>
          </div>
          <button
            type="button"
            className="qr-modal-close-btn"
            onClick={onClose}
            aria-label="Đóng popup thanh toán"
          >
            <X size={20} />
          </button>
        </div>

        <div className="qr-modal-body">
          <div className="qr-code-frame-box">
            <div className="qr-svg-wrapper">
              {isBankTransfer && checkoutUrl && !qrImgError ? (
                <img
                  src={checkoutUrl}
                  alt="Mã VietQR thanh toán"
                  className="qr-vietqr-image"
                  onError={() => setQrImgError(true)}
                />
              ) : (
                <div className="qr-sandbox-gateway-box">
                  <QrCode size={68} className="qr-sandbox-icon" />
                  <span className="qr-sandbox-title">{methodLabel}</span>
                  <button
                    type="button"
                    className="btn-open-sandbox"
                    onClick={handleOpenCheckoutUrl}
                    disabled={!checkoutUrl}
                  >
                    <ExternalLink size={14} />
                    <span>Mở trang Sandbox</span>
                  </button>
                </div>
              )}
            </div>

            <div className="qr-countdown-strip">
              <Clock size={14} className="qr-clock-icon" />
              <span>
                Phiên hết hạn sau:{' '}
                <strong>
                  {String(minutes).padStart(2, '0')}:{String(seconds).padStart(2, '0')}
                </strong>
              </span>
            </div>
          </div>

          <div className="qr-details-frame-box">
            <div className="qr-amount-banner">
              <span className="qr-amount-label">Số tiền cần thanh toán</span>
              <span className="qr-amount-number">{formatVND(amount)}</span>
            </div>

            <div className="qr-meta-specs-list">
              <div className="qr-meta-row">
                <span className="qr-meta-label">Mã giao dịch (Payment ID):</span>
                <span
                  className="qr-meta-val copyable"
                  onClick={() => handleCopy('paymentId', paymentId, 'Payment ID')}
                  title="Bấm để sao chép"
                >
                  {paymentId ? `${paymentId.slice(0, 12)}…` : '--'}
                  {copiedField === 'paymentId' ? (
                    <Check size={14} className="copy-icon text-success" />
                  ) : (
                    <Copy size={14} className="copy-icon" />
                  )}
                </span>
              </div>

              <div className="qr-meta-row">
                <span className="qr-meta-label">Mã đặt chỗ (Booking ID):</span>
                <span
                  className="qr-meta-val copyable"
                  onClick={() => handleCopy('bookingId', bookingId, 'Booking ID')}
                  title="Bấm để sao chép"
                >
                  {bookingId ? `${bookingId.slice(0, 12)}…` : '--'}
                  {copiedField === 'bookingId' ? (
                    <Check size={14} className="copy-icon text-success" />
                  ) : (
                    <Copy size={14} className="copy-icon" />
                  )}
                </span>
              </div>

              <div className="qr-meta-row">
                <span className="qr-meta-label">Cổng xử lý:</span>
                <span className="qr-meta-val">{methodLabel}</span>
              </div>

              {checkoutUrl && (
                <div className="qr-meta-row">
                  <span className="qr-meta-label">URL Thanh toán:</span>
                  <span
                    className="qr-meta-val copyable"
                    onClick={() => handleCopy('checkoutUrl', checkoutUrl, 'Checkout URL')}
                    title={checkoutUrl}
                  >
                    Sao chép liên kết
                    {copiedField === 'checkoutUrl' ? (
                      <Check size={14} className="copy-icon text-success" />
                    ) : (
                      <Copy size={14} className="copy-icon" />
                    )}
                  </span>
                </div>
              )}
            </div>

            <div className="qr-instructions-box">
              <div className="instruction-step">
                <span className="step-num">1</span>
                <span>
                  {isBankTransfer
                    ? 'Quét mã VietQR bằng ứng dụng ngân hàng của bạn'
                    : 'Bấm "Mở trang Sandbox" để thực hiện thanh toán trên cổng thanh toán'}
                </span>
              </div>
              <div className="instruction-step">
                <span className="step-num">2</span>
                <span>
                  Hệ thống tự động kiểm tra trạng thái mỗi 3 giây và nhận thông báo real-time qua Socket.IO
                </span>
              </div>
              <div className="instruction-step">
                <span className="step-num">3</span>
                <span>
                  Hoặc bấm <strong>Kiểm tra trạng thái thanh toán</strong> ngay sau khi hoàn tất
                </span>
              </div>
            </div>

            <div className="qr-live-status-pill" aria-live="polite">
              {statusMessage}
            </div>
          </div>
        </div>

        <div className="qr-modal-footer">
          {checkoutUrl && (
            <button
              type="button"
              className="btn-open-sandbox-footer"
              onClick={handleOpenCheckoutUrl}
            >
              <ExternalLink size={16} />
              <span>Mở cổng Sandbox</span>
            </button>
          )}

          <button
            type="button"
            className="btn-sim-paid"
            onClick={() => checkStatusNow({ manual: true })}
            disabled={isCheckingStatus}
          >
            <RefreshCw size={17} className={isCheckingStatus ? 'qr-spin-icon' : ''} />
            <span>
              {isCheckingStatus ? 'Đang kiểm tra...' : 'Kiểm tra trạng thái thanh toán'}
            </span>
          </button>

          <button type="button" className="btn-cancel-qr" onClick={onClose}>
            Đổi phương thức
          </button>
        </div>

        <div className="qr-modal-security-note">
          <ShieldCheck size={14} />
          <span>Vé điện tử (E-ticket) được phát hành tự động ngay sau khi cổng thanh toán gửi webhook xác nhận.</span>
        </div>
      </div>
    </div>
  );
}
