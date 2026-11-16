import React, { useState, useEffect, useRef } from 'react';
import { Clock, AlertTriangle } from 'lucide-react';
import { useBookingStore } from '../../stores/useBookingStore';
import { useToastStore } from '../../stores/useToastStore';
import { parseExpiryMs } from './bookingFormatters';
import './SeatLockCountdown.css';

export default function SeatLockCountdown({ onTimeExpire }) {
  const { lockExpiresAt, setLockExpiresAt } = useBookingStore();
  const showToast = useToastStore((state) => state.showToast);
  const hasExpiredRef = useRef(false);
  const warnedOneMinuteRef = useRef(false);

  useEffect(() => {
    if (!lockExpiresAt) {
      const fiveMinutesLater = Date.now() + 5 * 60 * 1000;
      setLockExpiresAt(fiveMinutesLater);
    }
  }, [lockExpiresAt, setLockExpiresAt]);

  const [secondsRemaining, setSecondsRemaining] = useState(() => {
    const expiryMs = parseExpiryMs(lockExpiresAt);
    if (!expiryMs) return 300;
    return Math.max(0, Math.floor((expiryMs - Date.now()) / 1000));
  });

  useEffect(() => {
    const expiryMs = parseExpiryMs(lockExpiresAt);
    if (!expiryMs) return undefined;

    const initialDiff = Math.max(0, Math.floor((expiryMs - Date.now()) / 1000));
    setSecondsRemaining(initialDiff);
    if (initialDiff > 0) {
      hasExpiredRef.current = false;
    }
    if (initialDiff > 60) {
      warnedOneMinuteRef.current = false;
    }

    const triggerExpiry = () => {
      if (hasExpiredRef.current) return;
      hasExpiredRef.current = true;
      showToast(
        'Thời gian giữ chỗ 5 phút đã hết. Chỗ ngồi đã được mở lại cho các hành khách khác.',
        'error',
        5000
      );
      if (onTimeExpire) {
        onTimeExpire();
      }
    };

    if (initialDiff <= 0) {
      triggerExpiry();
      return undefined;
    }

    const timer = setInterval(() => {
      const diff = Math.max(0, Math.floor((expiryMs - Date.now()) / 1000));
      setSecondsRemaining(diff);

      if (diff <= 60 && diff > 0 && !warnedOneMinuteRef.current) {
        warnedOneMinuteRef.current = true;
        showToast(
          'Thời gian giữ chỗ chỉ còn 1 phút! Vui lòng hoàn tất chọn ghế và tiếp tục thanh toán.',
          'warning',
          4000
        );
      }

      if (diff <= 0) {
        clearInterval(timer);
        triggerExpiry();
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
