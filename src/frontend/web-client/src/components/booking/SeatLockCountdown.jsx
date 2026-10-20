import React, { useState, useEffect } from 'react';
import { Clock, AlertTriangle } from 'lucide-react';
import { useBookingStore } from '../../stores/useBookingStore';
import { useToastStore } from '../../stores/useToastStore';
import './SeatLockCountdown.css';

export default function SeatLockCountdown({ onTimeExpire }) {
  const { lockExpiresAt, setLockExpiresAt } = useBookingStore();
  const showToast = useToastStore((state) => state.showToast);

  // Khởi tạo thời điểm hết hạn (5 phút tính từ lúc vào trang nếu chưa có)
  useEffect(() => {
    if (!lockExpiresAt) {
      const fiveMinutesLater = Date.now() + 5 * 60 * 1000;
      setLockExpiresAt(fiveMinutesLater);
    }
  }, [lockExpiresAt, setLockExpiresAt]);

  const [secondsRemaining, setSecondsRemaining] = useState(() => {
    if (!lockExpiresAt) return 300;
    const diff = Math.max(0, Math.floor((lockExpiresAt - Date.now()) / 1000));
    return diff > 0 ? diff : 300;
  });

  useEffect(() => {
    const timer = setInterval(() => {
      if (!lockExpiresAt) return;
      const diff = Math.max(0, Math.floor((lockExpiresAt - Date.now()) / 1000));
      setSecondsRemaining(diff);

      if (diff === 60) {
        showToast('Thời gian giữ chỗ chỉ còn 1 phút! Vui lòng hoàn tất chọn ghế và tiếp tục thanh toán.', 'warning', 4000);
      }

      if (diff <= 0) {
        clearInterval(timer);
        showToast('Thời gian giữ chỗ 5 phút đã hết. Chỗ ngồi đã được mở lại cho các hành khách khác.', 'error', 5000);
        if (onTimeExpire) onTimeExpire();
      }
    }, 1000);

    return () => clearInterval(timer);
  }, [lockExpiresAt, onTimeExpire, showToast]);

  const minutes = Math.floor(secondsRemaining / 60);
  const seconds = secondsRemaining % 60;
  const isUrgent = secondsRemaining <= 60 && secondsRemaining > 0;
  const isExpired = secondsRemaining === 0;

  return (
    <div
      className={`seat-lock-countdown-badge ${isUrgent ? 'is-urgent' : ''} ${isExpired ? 'is-expired' : ''}`}
      role="timer"
      aria-live="polite"
      title="Hệ thống giữ chỗ ghế trong 5 phút"
    >
      <div className="countdown-icon-wrapper">
        {isUrgent ? (
          <AlertTriangle size={18} className="urgent-pulse-icon" />
        ) : (
          <Clock size={18} />
        )}
      </div>
      <div className="countdown-text-content">
        <span className="countdown-tag-title">Thời gian giữ chỗ</span>
        <span className="countdown-timer-value">
          {String(minutes).padStart(2, '0')}:{String(seconds).padStart(2, '0')}
        </span>
      </div>
    </div>
  );
}

