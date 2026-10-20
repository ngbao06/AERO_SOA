import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight, Info } from 'lucide-react';
import './SearchPopover.css';

const WEEKDAYS = ['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN'];

const toDateKey = (date) => {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
};

// Helper tính tuổi dựa trên ngày sinh và ngày hiện tại
export const calculateAge = (dateStrOrObj) => {
  if (!dateStrOrObj) return null;
  const d = typeof dateStrOrObj === 'string' ? new Date(`${dateStrOrObj}T00:00:00`) : dateStrOrObj;
  if (Number.isNaN(d.getTime())) return null;
  const today = new Date();
  let age = today.getFullYear() - d.getFullYear();
  const m = today.getMonth() - d.getMonth();
  if (m < 0 || (m === 0 && today.getDate() < d.getDate())) {
    age--;
  }
  return age;
};

// Helper kiểm tra tính hợp lệ của ngày sinh theo loại hành khách
export const isBirthDateValidForPassenger = (dateObj, passengerType) => {
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  if (dateObj > today) return false;

  const age = calculateAge(dateObj);
  if (passengerType === 'ADULT') {
    return age >= 12;
  }
  if (passengerType === 'CHILD') {
    return age >= 2 && age < 12;
  }
  if (passengerType === 'INFANT') {
    return age >= 0 && age < 2;
  }
  return true;
};

export default function DatePickerPopover({
  isOpen,
  onClose,
  value,
  onChange,
  isBirthDate = false,
  passengerType = 'ADULT',
}) {
  const selectedDate = useMemo(() => {
    if (value) {
      const parsed = new Date(`${value}T00:00:00`);
      if (!Number.isNaN(parsed.getTime())) return parsed;
    }
    // Năm mặc định hợp lý khi mở popover ngày sinh
    if (isBirthDate) {
      const now = new Date();
      if (passengerType === 'ADULT') return new Date(now.getFullYear() - 25, 0, 1);
      if (passengerType === 'CHILD') return new Date(now.getFullYear() - 6, 0, 1);
      if (passengerType === 'INFANT') return new Date(now.getFullYear() - 1, 0, 1);
    }
    return new Date();
  }, [value, isBirthDate, passengerType]);

  const [visibleMonth, setVisibleMonth] = useState(() => new Date(selectedDate.getFullYear(), selectedDate.getMonth(), 1));
  const popoverRef = useRef(null);

  useEffect(() => {
    if (!isOpen) return;
    setVisibleMonth(new Date(selectedDate.getFullYear(), selectedDate.getMonth(), 1));

    // Tự động kiểm tra nếu popover tràn xuống đáy màn hình thì lật lên trên
    if (popoverRef.current) {
      const rect = popoverRef.current.getBoundingClientRect();
      if (rect.bottom > window.innerHeight - 15) {
        popoverRef.current.style.top = 'auto';
        popoverRef.current.style.bottom = 'calc(100% + 8px)';
      } else {
        popoverRef.current.style.top = 'calc(100% + 8px)';
        popoverRef.current.style.bottom = 'auto';
      }
      // Cho hiện popover qua bên phải
      popoverRef.current.style.left = '0px';
      popoverRef.current.style.right = 'auto';
    }

    const closeOnOutside = (event) => {
      if (
        popoverRef.current?.contains(event.target) ||
        event.target.closest('.date-trigger') ||
        event.target.closest('.birth-date-trigger')
      ) return;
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

  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const todayKey = toDateKey(today);

  const firstWeekday = (visibleMonth.getDay() + 6) % 7;
  const daysInMonth = new Date(visibleMonth.getFullYear(), visibleMonth.getMonth() + 1, 0).getDate();
  const cells = Array.from({ length: 42 }, (_, index) => {
    const day = index - firstWeekday + 1;
    return day >= 1 && day <= daysInMonth ? day : null;
  });

  const changeMonth = (delta) => {
    setVisibleMonth((current) => new Date(current.getFullYear(), current.getMonth() + delta, 1));
  };

  const handleMonthSelect = (m) => {
    setVisibleMonth(new Date(visibleMonth.getFullYear(), m, 1));
  };

  const handleYearSelect = (y) => {
    setVisibleMonth(new Date(y, visibleMonth.getMonth(), 1));
  };

  // Danh sách năm hiển thị trên select
  const currentYear = today.getFullYear();
  const years = [];
  if (isBirthDate) {
    for (let y = currentYear; y >= 1930; y--) {
      years.push(y);
    }
  } else {
    for (let y = currentYear; y <= currentYear + 2; y++) {
      years.push(y);
    }
  }

  // Tiêu đề quy định kiểm tra ngày hợp lệ
  let ruleText = '';
  if (isBirthDate) {
    if (passengerType === 'ADULT') ruleText = 'Quy định: Người lớn phải từ 12 tuổi trở lên.';
    else if (passengerType === 'CHILD') ruleText = 'Quy định: Trẻ em từ 2 đến dưới 12 tuổi.';
    else if (passengerType === 'INFANT') ruleText = 'Quy định: Em bé dưới 2 tuổi.';
  }

  return (
    <div className="search-popover date-picker-popover" ref={popoverRef}>
      <div className="date-picker-header">
        <button
          type="button"
          className="popover-icon-button"
          onClick={() => changeMonth(-1)}
          aria-label="Tháng trước"
        >
          <ChevronLeft size={18} />
        </button>

        <div className="date-picker-selectors">
          <select
            className="popover-select popover-select-month"
            value={visibleMonth.getMonth()}
            onChange={(e) => handleMonthSelect(Number(e.target.value))}
          >
            {Array.from({ length: 12 }, (_, i) => (
              <option key={i} value={i}>Tháng {i + 1}</option>
            ))}
          </select>

          <select
            className="popover-select popover-select-year"
            value={visibleMonth.getFullYear()}
            onChange={(e) => handleYearSelect(Number(e.target.value))}
          >
            {years.map((y) => (
              <option key={y} value={y}>Năm {y}</option>
            ))}
          </select>
        </div>

        <button
          type="button"
          className="popover-icon-button"
          onClick={() => changeMonth(1)}
          aria-label="Tháng sau"
        >
          <ChevronRight size={18} />
        </button>
      </div>

      <div className="calendar-grid calendar-weekdays">
        {WEEKDAYS.map((day) => <span key={day}>{day}</span>)}
      </div>

      <div className="calendar-grid">
        {cells.map((day, index) => {
          if (!day) return <span className="calendar-empty" key={`empty-${index}`} />;
          const date = new Date(visibleMonth.getFullYear(), visibleMonth.getMonth(), day);
          const dateKey = toDateKey(date);

          let disabled = false;
          if (isBirthDate) {
            // Kiểm tra ngày sinh hợp lệ: không ở tương lai & thỏa mãn độ tuổi hành khách
            disabled = date > today || !isBirthDateValidForPassenger(date, passengerType);
          } else {
            // Chuyến bay: không chọn ngày quá khứ
            disabled = dateKey < todayKey;
          }

          const selected = dateKey === value;
          const isToday = dateKey === todayKey;

          return (
            <button
              key={dateKey}
              type="button"
              className={`calendar-day ${selected ? 'selected' : ''} ${isToday ? 'today' : ''}`}
              disabled={disabled}
              aria-pressed={selected}
              onClick={() => { onChange(dateKey); onClose(); }}
            >
              {day}
            </button>
          );
        })}
      </div>

      {ruleText && (
        <div className="popover-rule-footer">
          <Info size={13} />
          <span>{ruleText}</span>
        </div>
      )}
    </div>
  );
}
