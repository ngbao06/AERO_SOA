import React, { useState, useEffect } from 'react';
import { X, Clock, CheckCircle, ShieldCheck, Copy, Check } from 'lucide-react';
import { useBookingStore } from '../../stores/useBookingStore';
import { useToastStore } from '../../stores/useToastStore';
import bookingApi from '../../api/bookingApi';
import './PaymentQrModal.css';

const formatVND = (val) => {
  if (val === undefined || val === null) return '0 ₫';
  const num = typeof val === 'string' ? parseFloat(val) : val;
  return new Intl.NumberFormat('vi-VN', { style: 'currency', currency: 'VND' }).format(num);
};

export default function PaymentQrModal({ isOpen, onClose, onPaymentSuccess, totalAmount }) {
  const { paymentMethod, contactInfo, createdBooking, createdPayment } = useBookingStore();
  const showToast = useToastStore((state) => state.showToast);

  const [secondsRemaining, setSecondsRemaining] = useState(300); // 5 phút
  const [copiedCode, setCopiedCode] = useState(false);
  const [isProcessing, setIsProcessing] = useState(false);

  // Mã PNR và Transaction ID thực tế từ hệ thống Backend/APIs.md
  const effectivePnr = createdBooking?.pnr || '';
  const effectiveTxId = createdPayment?.paymentId || createdPayment?.id || createdPayment?.payment_id || '';

  const isMoMo = paymentMethod === 'MOMO';

  // Đếm ngược 5 phút
  useEffect(() => {
    if (!isOpen) return;
    setSecondsRemaining(300);

    const timer = setInterval(() => {
      setSecondsRemaining((prev) => {
        if (prev <= 1) {
          clearInterval(timer);
          showToast('Mã QR đã hết hiệu lực 5 phút. Vui lòng tạo lại giao dịch mới.', 'error');
          onClose();
          return 0;
        }
        return prev - 1;
      });
    }, 1000);

    return () => clearInterval(timer);
  }, [isOpen, onClose, showToast]);

  if (!isOpen) return null;

  const minutes = Math.floor(secondsRemaining / 60);
  const seconds = secondsRemaining % 60;

  const handleCopyOrderCode = () => {
    if (!effectiveTxId) return;
    navigator.clipboard?.writeText(effectiveTxId);
    setCopiedCode(true);
    showToast('Đã sao chép mã đơn hàng.', 'success', 2000);
    setTimeout(() => setCopiedCode(false), 2500);
  };

  const handleSimulatePaymentComplete = async () => {
    const paymentId = createdPayment?.paymentId || createdPayment?.id || createdPayment?.payment_id;
    if (!paymentId) {
      showToast('Không tìm thấy mã phiên thanh toán (paymentId) từ API Gateway.', 'error');
      return;
    }

    setIsProcessing(true);
    showToast('Đang kiểm tra và xác thực giao dịch qua cổng thanh toán...', 'info', 2000);

    try {
      const checkoutRes = await bookingApi.mockCheckout(paymentId, 'COMPLETED');
      const checkoutData = checkoutRes?.data || checkoutRes;
      const finalTx = checkoutData?.transactionId || checkoutData?.paymentId || checkoutData?.id || paymentId;
      const finalPaidAt = checkoutData?.paidAt || new Date().toISOString();

      setIsProcessing(false);
      onPaymentSuccess({
        pnr: effectivePnr || checkoutData?.pnr || 'AERO',
        transactionId: finalTx,
        paymentMethod: isMoMo ? 'Ví MoMo' : 'VNPAY-QR',
        amount: totalAmount,
        paidAt: finalPaidAt,
        customerEmail: contactInfo.email || 'nguyenvanan@gmail.com',
      });
    } catch (err) {
      setIsProcessing(false);
      showToast(err.message || 'Xác nhận thanh toán không thành công. Vui lòng thử lại.', 'error');
    }
  };

  return (
    <div className="payment-qr-modal-backdrop" onClick={onClose} role="dialog" aria-modal="true">
      <div className="payment-qr-modal-card" onClick={(e) => e.stopPropagation()}>
        {/* Header Modal */}
        <div className={`qr-modal-header ${isMoMo ? 'momo-header' : 'vnpay-header'}`}>
          <div className="qr-modal-title-col">
            <h1 className="qr-badge-provider">
              {isMoMo ? 'Ví điện tử MoMo' : 'Cổng VNPAY-QR'}
            </h1>
            <h3>Quét mã QR để thanh toán vé máy bay</h3>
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

        {/* Nội dung chính của Modal */}
        <div className="qr-modal-body">
          {/* Cột 1: Khung hình QR Code */}
          <div className="qr-code-frame-box">
            <div className="qr-svg-wrapper">
              {/* SVG QR Code minh họa chuẩn chuyên nghiệp kèm logo ở trung tâm */}
              <svg viewBox="0 0 200 200" width="180" height="180" className="qr-svg-graphic">
                <rect width="200" height="200" fill="#FFFFFF" />
                {/* 3 Position detection patterns (Eyes) */}
                {/* Top-Left Eye */}
                <rect x="15" y="15" width="45" height="45" rx="6" fill="#0C2340" />
                <rect x="22" y="22" width="31" height="31" rx="4" fill="#FFFFFF" />
                <rect x="29" y="29" width="17" height="17" rx="3" fill={isMoMo ? '#D82D8B' : '#005BAA'} />

                {/* Top-Right Eye */}
                <rect x="140" y="15" width="45" height="45" rx="6" fill="#0C2340" />
                <rect x="147" y="22" width="31" height="31" rx="4" fill="#FFFFFF" />
                <rect x="154" y="29" width="17" height="17" rx="3" fill={isMoMo ? '#D82D8B' : '#005BAA'} />

                {/* Bottom-Left Eye */}
                <rect x="15" y="140" width="45" height="45" rx="6" fill="#0C2340" />
                <rect x="22" y="147" width="31" height="31" rx="4" fill="#FFFFFF" />
                <rect x="29" y="154" width="17" height="17" rx="3" fill={isMoMo ? '#D82D8B' : '#005BAA'} />

                {/* Data Matrix Dots Pattern */}
                <path
                  d="M70 20h10v10H70zm20 0h10v10H90zm20 0h10v10h-10zm-30 20h20v10H80zm30 0h10v20h-10zm-40 20h10v10H70zm30 0h20v10h-20zm-20 20h10v10H80zm30 0h10v10h-10zm-40 10h20v10H70zm50 0h10v10h-10zm-30 20h10v20H90zm20 0h20v10h-20zm-40 10h10v10H70zm50 0h10v20h-10zm-20 20h20v10h-20zm-30 0h10v10H70zm40 10h10v10h-10zm-20 0h10v10H90zm-75-65h10v10H15zm20 0h10v10H35zm20 0h10v10H55zm95-20h10v10h-10zm20 0h10v10h-10zm-30 20h10v10h-10zm20 0h20v10h-20zm-30 20h20v10h-20zm30 0h10v10h-10zm-10 20h20v10h-20zm-20 10h10v10h-10zm30 0h10v10h-10zm-20 20h10v10h-10zm20 0h10v10h-10z"
                  fill="#1E293B"
                />

                {/* Central Brand Badge */}
                <rect x="76" y="76" width="48" height="48" rx="8" fill="#FFFFFF" stroke="#E2E8F0" strokeWidth="2" />
                {isMoMo ? (
                  <text x="100" y="104" textAnchor="middle" fill="#D82D8B" fontSize="11" fontWeight="900" fontFamily="sans-serif">
                    momo
                  </text>
                ) : (
                  <text x="100" y="104" textAnchor="middle" fill="#005BAA" fontSize="9.5" fontWeight="900" fontFamily="sans-serif">
                    VNPAY
                  </text>
                )}
              </svg>
            </div>

            {/* Bộ đếm thời gian hiệu lực QR */}
            <div className="qr-countdown-strip">
              <Clock size={14} className="qr-clock-icon" />
              <span>
                Mã QR hết hạn sau:{' '}
                <strong>
                  {String(minutes).padStart(2, '0')}:{String(seconds).padStart(2, '0')}
                </strong>
              </span>
            </div>
          </div>

          {/* Cột 2: Thông tin thanh toán & Hướng dẫn */}
          <div className="qr-details-frame-box">
            <div className="qr-amount-banner">
              <span className="qr-amount-label">Số tiền cần thanh toán</span>
              <span className="qr-amount-number">{formatVND(totalAmount)}</span>
            </div>

            <div className="qr-meta-specs-list">
              <div className="qr-meta-row">
                <span className="qr-meta-label">Đơn vị nhận:</span>
                <span className="qr-meta-val">AERO AIRLINE JSC</span>
              </div>
              <div className="qr-meta-row">
                <span className="qr-meta-label">Mã giao dịch:</span>
                <span className="qr-meta-val copyable" onClick={handleCopyOrderCode} title="Bấm để sao chép">
                  {effectiveTxId}
                  {copiedCode ? <Check size={14} className="copy-icon text-success" /> : <Copy size={14} className="copy-icon" />}
                </span>
              </div>
              <div className="qr-meta-row">
                <span className="qr-meta-label">Mã đặt chỗ (PNR):</span>
                <span className="qr-meta-val code-text">{effectivePnr}</span>
              </div>
              <div className="qr-meta-row">
                <span className="qr-meta-label">Cổng xử lý:</span>
                <span className="qr-meta-val">{isMoMo ? 'Ví MoMo Pay' : 'VNPAY-QR Gateway'}</span>
              </div>
            </div>

            {/* Hướng dẫn thao tác */}
            <div className="qr-instructions-box">
              <div className="instruction-step">
                <span className="step-num">1</span>
                <span>Mở ứng dụng <strong>{isMoMo ? 'MoMo' : 'Ngân hàng / Ví VNPAY'}</strong> trên điện thoại</span>
              </div>
              <div className="instruction-step">
                <span className="step-num">2</span>
                <span>Chọn tính năng <strong>Quét mã QR</strong> và hướng camera vào mã</span>
              </div>
              <div className="instruction-step">
                <span className="step-num">3</span>
                <span>Kiểm tra số tiền và bấm <strong>Xác nhận thanh toán</strong></span>
              </div>
            </div>
          </div>
        </div>

        {/* Footer Modal: Các nút bấm */}
        <div className="qr-modal-footer">
          <button
            type="button"
            className="btn-sim-paid"
            onClick={handleSimulatePaymentComplete}
            disabled={isProcessing || !effectiveTxId}
          >
            <CheckCircle size={18} />
            <span>{isProcessing ? 'Đang xác thực giao dịch...' : !effectiveTxId ? 'Đang khởi tạo phiên thanh toán...' : 'Tôi đã hoàn tất thanh toán'}</span>
          </button>

          <button
            type="button"
            className="btn-cancel-qr"
            onClick={onClose}
            disabled={isProcessing}
          >
            Đổi phương thức khác
          </button>
        </div>

        {/* Chân bảo mật */}
        <div className="qr-modal-security-note">
          <ShieldCheck size={14} />
          <span>Hệ thống tự động kích hoạt xuất vé điện tử (E-ticket) ngay sau khi cổng thanh toán xác nhận.</span>
        </div>
      </div>
    </div>
  );
}

