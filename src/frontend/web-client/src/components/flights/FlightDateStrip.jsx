import React, { useState, useEffect, useMemo, useCallback } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import './FlightDateStrip.css';

// Helper tìm ngày Thứ 2 của tuần chứa dateStr
const getMondayOfWeek = (dateStr) => {
  const d = dateStr ? new Date(`${dateStr}T00:00:00`) : new Date();
  const day = d.getDay(); // 0: Chủ nhật, 1: Thứ 2, ...
  const diff = (day + 6) % 7; // Số ngày từ Thứ 2
  d.setDate(d.getDate() - diff);
  d.setHours(0, 0, 0, 0);
  return d;
};

const WEEKDAY_NAMES = [
  'Thứ 2',
  'Thứ 3',
  'Thứ 4',
  'Thứ 5',
  'Thứ 6',
  'Thứ 7',
  'Chủ nhật'
];

export default function FlightDateStrip({
  selectedDate,
  onSelectDate,
  lowestPrice = 1100000,
}) {
  // Monday của tuần hiện tại (Tuần này - Offset 0)
  const currentWeekMonday = useMemo(() => {
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    return getMondayOfWeek(today.toISOString().split('T')[0]);
  }, []);

  // Tính week offset từ dateStr: giới hạn từ 0 (tuần này) đến 3 (3 tuần sau)
  const getOffsetFromDate = useCallback((dateStr) => {
    if (!dateStr) return 0;
    const targetMonday = getMondayOfWeek(dateStr);
    const diffTime = targetMonday.getTime() - currentWeekMonday.getTime();
    const diffWeeks = Math.round(diffTime / (7 * 24 * 60 * 60 * 1000));
    return Math.min(3, Math.max(0, diffWeeks));
  }, [currentWeekMonday]);

  // Trạng thái tuần đang xem (0: tuần này, 1: tuần sau, 2: tuần sau nữa, 3: 3 tuần sau)
  const [weekOffset, setWeekOffset] = useState(() => getOffsetFromDate(selectedDate));

  // Cập nhật tuần khi selectedDate thay đổi từ nguồn khác
  useEffect(() => {
    if (selectedDate) {
      setWeekOffset(getOffsetFromDate(selectedDate));
    }
  }, [selectedDate, getOffsetFromDate]);

  // Chuyển lùi hoặc tiến 1 tuần (chỉ trong khoảng [0, 3])
  const handleShiftWeek = (deltaWeeks) => {
    setWeekOffset((prev) => Math.min(3, Math.max(0, prev + deltaWeeks)));
  };

  // Tính ngày Thứ 2 của tuần đang hiển thị
  const displayMonday = useMemo(() => {
    const d = new Date(currentWeekMonday);
    d.setDate(currentWeekMonday.getDate() + weekOffset * 7);
    return d;
  }, [currentWeekMonday, weekOffset]);

  // Sinh danh sách 7 ngày trong tuần từ Thứ 2 đến Chủ nhật
  const weekDays = useMemo(() => {
    const days = [];
    const today = new Date();
    today.setHours(0, 0, 0, 0);

    for (let i = 0; i < 7; i++) {
      const dayDate = new Date(displayMonday);
      dayDate.setDate(displayMonday.getDate() + i);
      const iso = dayDate.toISOString().split('T')[0];
      const isPast = dayDate < today;
      const isSelected = iso === selectedDate;

      // Giá ước lượng
      const priceVariance = (i % 3) * 70000 + (i >= 4 ? 150000 : 0);
      const estPrice = lowestPrice + priceVariance;

      days.push({
        iso,
        weekday: WEEKDAY_NAMES[i],
        shortDate: `${String(dayDate.getDate()).padStart(2, '0')}/${String(dayDate.getMonth() + 1).padStart(2, '0')}`,
        isPast,
        isSelected,
        estPrice,
      });
    }
    return days;
  }, [displayMonday, selectedDate, lowestPrice]);

  // Label tiêu đề tuần
  const endSunday = new Date(displayMonday);
  endSunday.setDate(displayMonday.getDate() + 6);
  const weekRangeText = `${String(displayMonday.getDate()).padStart(2, '0')}/${String(displayMonday.getMonth() + 1).padStart(2, '0')} - ${String(endSunday.getDate()).padStart(2, '0')}/${String(endSunday.getMonth() + 1).padStart(2, '0')}`;
  const weekTitleText = weekOffset === 0 ? 'Tuần này' : `Tuần +${weekOffset}`;

  const formatShortMoney = (val) => {
    if (val >= 1000000) {
      return `${(val / 1000000).toFixed(1).replace('.0', '')}tr ₫`;
    }
    return `${Math.round(val / 1000)}k ₫`;
  };

  return (
    <aside className="date-strip-sidebar-card">
      {/* Header tuần có nút chuyển tuần qua lại riêng (giới hạn tuần này -> 3 tuần sau) */}
      <div className="date-strip-week-nav">
        <button
          type="button"
          className="btn-week-nav"
          onClick={() => handleShiftWeek(-1)}
          disabled={weekOffset <= 0}
          title={weekOffset <= 0 ? 'Đang ở tuần hiện tại' : 'Tuần trước'}
        >
          <ChevronLeft size={16} />
        </button>

        <div className="date-strip-week-label">
          <div>{weekTitleText}</div>
          <div style={{ color: 'var(--primary)', fontSize: '0.72rem' }}>{weekRangeText}</div>
        </div>

        <button
          type="button"
          className="btn-week-nav"
          onClick={() => handleShiftWeek(1)}
          disabled={weekOffset >= 3}
          title={weekOffset >= 3 ? 'Giới hạn tối đa 3 tuần tới' : 'Tuần sau'}
        >
          <ChevronRight size={16} />
        </button>
      </div>

      {/* Danh sách 7 ngày từ Thứ 2 đến Chủ nhật */}
      <div className="date-strip-days-list">
        {weekDays.map((item) => (
          <div
            key={item.iso}
            className={`date-strip-day-card ${item.isSelected ? 'active' : ''} ${item.isPast ? 'disabled' : ''}`}
            onClick={() => {
              if (!item.isPast) {
                onSelectDate(item.iso);
              }
            }}
            role="button"
            tabIndex={item.isPast ? -1 : 0}
          >
            <div className="date-strip-day-meta">
              <span className="date-strip-day-weekday">{item.weekday}</span>
              <span className="date-strip-day-subdate">{item.shortDate}</span>
            </div>
            <div className="date-strip-day-price">
              {item.isPast ? 'Đã qua' : formatShortMoney(item.estPrice)}
            </div>
          </div>
        ))}
      </div>
    </aside>
  );
}
