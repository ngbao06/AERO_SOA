import React, { useEffect, useRef } from 'react';
import { Minus, Plus, Users } from 'lucide-react';
import { useSearchStore } from '../../stores/useSearchStore';
import './PassengerPopover.css';

export default function PassengerPopover({ isOpen, onClose }) {
  const { passengers, updatePassengers } = useSearchStore();
  const popoverRef = useRef(null);

  useEffect(() => {
    if (!isOpen) return;

    const handleClickOutside = (e) => {
      if (popoverRef.current && popoverRef.current.contains(e.target)) {
        return;
      }
      if (e.target.closest('.passenger-top-trigger')) {
        return;
      }
      onClose();
    };

    const handleKeyDown = (e) => {
      if (e.key === 'Escape') onClose();
    };

    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  return (
    <div className="passenger-popover-card" ref={popoverRef} onClick={(e) => e.stopPropagation()}>
      <div className="passenger-row">
        <div className="passenger-info">
          <p className="passenger-title">Người lớn</p>
          <p className="passenger-desc">Từ 12 tuổi trở lên</p>
        </div>
        <div className="passenger-counter">
          <button 
            type="button" 
            className="counter-btn"
            disabled={passengers.adults <= 1}
            onClick={() => updatePassengers('adults', -1)}
          >
            <Minus size={14} />
          </button>
          <span className="counter-value">{passengers.adults}</span>
          <button 
            type="button" 
            className="counter-btn"
            onClick={() => updatePassengers('adults', 1)}
          >
            <Plus size={14} />
          </button>
        </div>
      </div>

      <div className="passenger-row">
        <div className="passenger-info">
          <p className="passenger-title">Trẻ em</p>
          <p className="passenger-desc">Từ 2 đến 11 tuổi</p>
        </div>
        <div className="passenger-counter">
          <button 
            type="button" 
            className="counter-btn"
            disabled={passengers.children <= 0}
            onClick={() => updatePassengers('children', -1)}
          >
            <Minus size={14} />
          </button>
          <span className="counter-value">{passengers.children}</span>
          <button 
            type="button" 
            className="counter-btn"
            onClick={() => updatePassengers('children', 1)}
          >
            <Plus size={14} />
          </button>
        </div>
      </div>

      <div className="passenger-row">
        <div className="passenger-info">
          <p className="passenger-title">Em bé</p>
          <p className="passenger-desc">Dưới 2 tuổi (ngồi cùng)</p>
        </div>
        <div className="passenger-counter">
          <button 
            type="button" 
            className="counter-btn"
            disabled={passengers.infants <= 0}
            onClick={() => updatePassengers('infants', -1)}
          >
            <Minus size={14} />
          </button>
          <span className="counter-value">{passengers.infants}</span>
          <button 
            type="button" 
            className="counter-btn"
            onClick={() => updatePassengers('infants', 1)}
          >
            <Plus size={14} />
          </button>
        </div>
      </div>

      <div className="passenger-actions">
        <button type="button" className="btn btn-primary btn-sm btn-full" onClick={onClose}>
          Hoàn tất
        </button>
      </div>
    </div>
  );
}
