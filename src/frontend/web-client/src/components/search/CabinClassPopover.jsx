import React, { useState, useEffect, useRef } from 'react';
import { Check } from 'lucide-react';
import { flightApi } from '../../api/flightApi';
import './SearchPopover.css';

const DEFAULT_CABIN_OPTIONS = [
  { value: 'ECONOMY', label: 'Phổ thông', description: 'Economy · Tiết kiệm và linh hoạt' },
  { value: 'BUSINESS', label: 'Thương gia', description: 'Business · Ưu tiên và tiện nghi' },
];

export default function CabinClassPopover({ isOpen, onClose, value, onChange }) {
  const [cabinOptions, setCabinOptions] = useState(DEFAULT_CABIN_OPTIONS);
  const popoverRef = useRef(null);

  useEffect(() => {
    let isMounted = true;
    // Lấy dữ liệu các loại ghế từ flightApi
    flightApi.getCabinClasses().then((options) => {
      if (isMounted && Array.isArray(options) && options.length > 0) {
        setCabinOptions(options);
      }
    }).catch((err) => {
      console.warn('[CabinClassPopover] Lỗi lấy danh sách hạng ghế:', err);
    });

    return () => {
      isMounted = false;
    };
  }, []);

  useEffect(() => {
    if (!isOpen) return;
    const closeOnOutside = (event) => {
      if (popoverRef.current?.contains(event.target) || event.target.closest('.cabin-class-trigger')) return;
      onClose();
    };
    const closeOnEscape = (event) => event.key === 'Escape' && onClose();
    document.addEventListener('mousedown', closeOnOutside);
    document.addEventListener('keydown', closeOnEscape);
    return () => {
      document.removeEventListener('mousedown', closeOnOutside);
      document.removeEventListener('keydown', closeOnEscape);
    };
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  return (
    <div className="search-popover cabin-class-popover" ref={popoverRef} role="listbox" aria-label="Chọn hạng ghế">
      <p className="search-popover-title">Hạng ghế</p>
      {cabinOptions.map((option) => {
        const isSelected = option.value === value;
        return (
          <button
            key={option.value}
            type="button"
            className={`cabin-option ${isSelected ? 'selected' : ''}`}
            role="option"
            aria-selected={isSelected}
            onClick={() => { onChange(option.value); onClose(); }}
          >
            <span><strong>{option.label}</strong><small>{option.description}</small></span>
            {isSelected && <Check size={18} />}
          </button>
        );
      })}
    </div>
  );
}
