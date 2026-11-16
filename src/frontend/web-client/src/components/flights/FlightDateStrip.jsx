import React, { useState, useEffect, useMemo, useCallback } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import './FlightDateStrip.css';

const getMondayOfWeek = (dateStr) => {
  const d = dateStr ? new Date(`${dateStr}T00:00:00`) : new Date();
  const day = d.getDay();
  const diff = (day + 6) % 7;
  d.setDate(d.getDate() - diff);
  d.setHours(0, 0, 0, 0);
  return d;
};

const toIsoDate = (d) => {
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
};

const WEEKDAY_NAMES = [
  'Thứ 2',
  'Thứ 3',
  'Thứ 4',
  'Thứ 5',
  'Thứ 6',
  'Thứ 7',
  'Chủ nhật',
];

export default function FlightDateStrip({
  selectedDate,
  onSelectDate,
  lowestPrice = null,
}) {
  const currentWeekMonday = useMemo(() => {
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    return getMondayOfWeek(toIsoDate(today));
  }, []);

  const getOffsetFromDate = useCallback(
    (dateStr) => {
      if (!dateStr) return 0;
      const targetMonday = getMondayOfWeek(dateStr);
      const diffTime = targetMonday.getTime() - currentWeekMonday.getTime();
      const diffWeeks = Math.round(diffTime / (7 * 24 * 60 * 60 * 1000));
      return Math.min(3, Math.max(0, diffWeeks));
    },
    [currentWeekMonday]
  );

  const [weekOffset, setWeekOffset] = useState(() => getOffsetFromDate(selectedDate));

  useEffect(() => {
    if (selectedDate) {
      setWeekOffset(getOffsetFromDate(selectedDate));
    }
  }, [selectedDate, getOffsetFromDate]);

  const handleShiftWeek = (deltaWeeks) => {
    setWeekOffset((prev) => Math.min(3, Math.max(0, prev + deltaWeeks)));
  };

  const displayMonday = useMemo(() => {
    const d = new Date(currentWeekMonday);
    d.setDate(currentWeekMonday.getDate() + weekOffset * 7);
    return d;
  }, [currentWeekMonday, weekOffset]);

  const weekDays = useMemo(() => {
    const days = [];
    const today = new Date();
    today.setHours(0, 0, 0, 0);

    for (let i = 0; i < 7; i++) {
      const dayDate = new Date(displayMonday);
      dayDate.setDate(displayMonday.getDate() + i);
      const iso = toIsoDate(dayDate);
      const isPast = dayDate < today;
      const isSelected = iso === selectedDate;

      days.push({
        iso,
        weekday: WEEKDAY_NAMES[i],
        shortDate: `${String(dayDate.getDate()).padStart(2, '0')}/${String(dayDate.getMonth() + 1).padStart(2, '0')}`,
        isPast,
        isSelected,
      });
    }
    return days;
  }, [displayMonday, selectedDate]);

  const endSunday = new Date(displayMonday);
  endSunday.setDate(displayMonday.getDate() + 6);
  const weekRangeText = `${String(displayMonday.getDate()).padStart(2, '0')}/${String(displayMonday.getMonth() + 1).padStart(2, '0')} - ${String(endSunday.getDate()).padStart(2, '0')}/${String(endSunday.getMonth() + 1).padStart(2, '0')}`;
  const weekTitleText = weekOffset === 0 ? 'Tuần này' : `Tuần +${weekOffset}`;

  const formatShortMoney = (val) => {
    const num = Number(val);
    if (!Number.isFinite(num) || num <= 0) return 'Xem chuyến';
    if (num >= 1000000) {
      return `${(num / 1000000).toFixed(1).replace('.0', '')}tr ₫`;
    }
    return `${Math.round(num / 1000)}k ₫`;
  };

  return (
    <aside className="date-strip-sidebar-card">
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

      <div className="date-strip-days-list">
        {weekDays.map((item) => {
          let labelText = 'Chọn ngày';
          if (item.isPast) {
            labelText = 'Đã qua';
          } else if (item.isSelected && lowestPrice && Number(lowestPrice) > 0) {
            labelText = formatShortMoney(lowestPrice);
          }

          return (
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
              <div className="date-strip-day-price">{labelText}</div>
            </div>
          );
        })}
      </div>
    </aside>
  );
}
