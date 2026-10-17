import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import './SearchPopover.css';

const WEEKDAYS = ['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN'];
const toDateKey = (date) => {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
};

export default function DatePickerPopover({ isOpen, onClose, value, onChange }) {
  const selectedDate = useMemo(() => {
    const parsed = value ? new Date(`${value}T00:00:00`) : new Date();
    return Number.isNaN(parsed.getTime()) ? new Date() : parsed;
  }, [value]);
  const [visibleMonth, setVisibleMonth] = useState(() => new Date(selectedDate.getFullYear(), selectedDate.getMonth(), 1));
  const popoverRef = useRef(null);

  useEffect(() => {
    if (!isOpen) return;
    setVisibleMonth(new Date(selectedDate.getFullYear(), selectedDate.getMonth(), 1));
    const closeOnOutside = (event) => {
      if (popoverRef.current?.contains(event.target) || event.target.closest('.date-trigger')) return;
      onClose();
    };
    const closeOnEscape = (event) => event.key === 'Escape' && onClose();
    document.addEventListener('mousedown', closeOnOutside);
    document.addEventListener('keydown', closeOnEscape);
    return () => {
      document.removeEventListener('mousedown', closeOnOutside);
      document.removeEventListener('keydown', closeOnEscape);
    };
  }, [isOpen, onClose, selectedDate]);

  if (!isOpen) return null;

  const todayKey = toDateKey(new Date());
  const firstWeekday = (visibleMonth.getDay() + 6) % 7;
  const daysInMonth = new Date(visibleMonth.getFullYear(), visibleMonth.getMonth() + 1, 0).getDate();
  const cells = Array.from({ length: 42 }, (_, index) => {
    const day = index - firstWeekday + 1;
    return day >= 1 && day <= daysInMonth ? day : null;
  });

  const changeMonth = (delta) => {
    setVisibleMonth((current) => new Date(current.getFullYear(), current.getMonth() + delta, 1));
  };

  return (
    <div className="search-popover date-picker-popover" ref={popoverRef}>
      <div className="date-picker-header">
        <button type="button" className="popover-icon-button" onClick={() => changeMonth(-1)} aria-label="Tháng trước"><ChevronLeft size={18} /></button>
        <strong>Tháng {visibleMonth.getMonth() + 1}, {visibleMonth.getFullYear()}</strong>
        <button type="button" className="popover-icon-button" onClick={() => changeMonth(1)} aria-label="Tháng sau"><ChevronRight size={18} /></button>
      </div>
      <div className="calendar-grid calendar-weekdays">
        {WEEKDAYS.map((day) => <span key={day}>{day}</span>)}
      </div>
      <div className="calendar-grid">
        {cells.map((day, index) => {
          if (!day) return <span className="calendar-empty" key={`empty-${index}`} />;
          const date = new Date(visibleMonth.getFullYear(), visibleMonth.getMonth(), day);
          const dateKey = toDateKey(date);
          const disabled = dateKey < todayKey;
          const selected = dateKey === value;
          const today = dateKey === todayKey;
          return (
            <button
              key={dateKey}
              type="button"
              className={`calendar-day ${selected ? 'selected' : ''} ${today ? 'today' : ''}`}
              disabled={disabled}
              aria-pressed={selected}
              onClick={() => { onChange(dateKey); onClose(); }}
            >
              {day}
            </button>
          );
        })}
      </div>
    </div>
  );
}
