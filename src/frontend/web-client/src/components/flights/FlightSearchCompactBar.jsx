import React, { useState, useEffect, useMemo } from 'react';
import {
  PlaneTakeoff,
  PlaneLanding,
  Calendar,
  Users,
  ArrowLeftRight,
  Search,
  ChevronDown,
} from 'lucide-react';
import { useSearchStore } from '../../stores/useSearchStore';
import { useToastStore } from '../../stores/useToastStore';
import { navigate } from '../../utils/navigation';
import AirportSelectModal from '../search/AirportSelectModal';
import DatePickerPopover from '../search/DatePickerPopover';
import PassengerPopover from '../search/PassengerPopover';
import { loadAirports } from '../search/airportLoader';
import './FlightSearchCompactBar.css';

const formatShortDate = (dateStr) => {
  if (!dateStr) return 'Chọn ngày';
  try {
    const d = new Date(`${dateStr}T00:00:00`);
    return new Intl.DateTimeFormat('vi-VN', {
      weekday: 'short',
      day: '2-digit',
      month: '2-digit',
    }).format(d);
  } catch {
    return dateStr;
  }
};

export default function FlightSearchCompactBar({ onSearch }) {
  const {
    fromAirport,
    setFromAirport,
    toAirport,
    setToAirport,
    swapAirports,
    departureDate,
    setDepartureDate,
    passengers,
  } = useSearchStore();
  const showToast = useToastStore((state) => state.showToast);

  const [activePopover, setActivePopover] = useState(null);

  useEffect(() => {
    if (!fromAirport || !toAirport) {
      loadAirports().catch(() => {
        // Error surfaced by FlightSearchPage or AirportSelectModal
      });
    }
  }, [fromAirport, toAirport]);

  const totalPassengers = passengers.adults + passengers.children + passengers.infants;
  const formattedDate = useMemo(() => formatShortDate(departureDate), [departureDate]);

  const togglePopover = (name) => {
    setActivePopover((curr) => (curr === name ? null : name));
  };

  const handleSwap = (e) => {
    e.stopPropagation();
    swapAirports();
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    setActivePopover(null);
    if (!fromAirport || !toAirport || !departureDate) {
      showToast('Vui lòng chọn đủ điểm khởi hành, điểm đến và ngày đi.', 'error');
      return;
    }
    if (fromAirport.iataCode === toAirport.iataCode) {
      showToast('Điểm khởi hành và điểm đến phải khác nhau.', 'error');
      return;
    }

    navigate('/flights/search/1');
    if (onSearch) {
      onSearch();
    }
  };

  return (
    <div className="search-compact-bar">
      <form className="search-compact-container" onSubmit={handleSubmit}>
        {/* 1. Điểm khởi hành */}
        <div className="compact-popover-anchor compact-origin-btn">
          <div
            className={`compact-field-btn origin-trigger ${activePopover === 'fromAirport' ? 'active' : ''}`}
            onClick={() => togglePopover('fromAirport')}
            role="button"
            tabIndex={0}
          >
            <PlaneTakeoff size={17} className="field-icon" />
            <div className="compact-field-content">
              <span>Điểm khởi hành</span>
              <strong>
                {fromAirport
                  ? `${fromAirport.city || fromAirport.name} (${fromAirport.iataCode})`
                  : 'Chọn điểm đi'}
              </strong>
            </div>
            <ChevronDown size={14} style={{ color: 'var(--text-muted)', marginLeft: 'auto' }} />
          </div>

          <AirportSelectModal
            isOpen={activePopover === 'fromAirport'}
            onClose={() => setActivePopover(null)}
            onSelect={(airport) => {
              setFromAirport(airport);
              setActivePopover(null);
            }}
            title="Chọn sân bay khởi hành"
          />
        </div>

        {/* Nút đảo chiều */}
        <button
          type="button"
          className="btn-compact-swap"
          onClick={handleSwap}
          title="Đổi chiều điểm đi / điểm đến"
        >
          <ArrowLeftRight size={14} />
        </button>

        {/* 2. Điểm đến */}
        <div className="compact-popover-anchor compact-destination-btn">
          <div
            className={`compact-field-btn destination-trigger ${activePopover === 'toAirport' ? 'active' : ''}`}
            onClick={() => togglePopover('toAirport')}
            role="button"
            tabIndex={0}
          >
            <PlaneLanding size={17} className="field-icon" />
            <div className="compact-field-content">
              <span>Điểm đến</span>
              <strong>
                {toAirport
                  ? `${toAirport.city || toAirport.name} (${toAirport.iataCode})`
                  : 'Chọn điểm đến'}
              </strong>
            </div>
            <ChevronDown size={14} style={{ color: 'var(--text-muted)', marginLeft: 'auto' }} />
          </div>

          <AirportSelectModal
            isOpen={activePopover === 'toAirport'}
            onClose={() => setActivePopover(null)}
            onSelect={(airport) => {
              setToAirport(airport);
              setActivePopover(null);
            }}
            title="Chọn sân bay đến"
          />
        </div>

        {/* 3. Ngày khởi hành */}
        <div className="compact-popover-anchor compact-date-btn">
          <div
            className={`compact-field-btn date-trigger ${activePopover === 'departureDate' ? 'active' : ''}`}
            onClick={() => togglePopover('departureDate')}
            role="button"
            tabIndex={0}
          >
            <Calendar size={17} className="field-icon" />
            <div className="compact-field-content">
              <span>Ngày đi</span>
              <strong>{formattedDate}</strong>
            </div>
            <ChevronDown size={14} style={{ color: 'var(--text-muted)', marginLeft: 'auto' }} />
          </div>

          <DatePickerPopover
            isOpen={activePopover === 'departureDate'}
            value={departureDate}
            onChange={(d) => {
              setDepartureDate(d);
              setActivePopover(null);
            }}
            onClose={() => setActivePopover(null)}
          />
        </div>

        {/* 4. Hành khách */}
        <div className="compact-popover-anchor compact-passenger-btn">
          <div
            className={`compact-field-btn passenger-top-trigger ${activePopover === 'passengers' ? 'active' : ''}`}
            onClick={() => togglePopover('passengers')}
            role="button"
            tabIndex={0}
          >
            <Users size={17} className="field-icon" />
            <div className="compact-field-content">
              <span>Hành khách</span>
              <strong>{totalPassengers} Khách</strong>
            </div>
            <ChevronDown size={14} style={{ color: 'var(--text-muted)', marginLeft: 'auto' }} />
          </div>

          <PassengerPopover
            isOpen={activePopover === 'passengers'}
            onClose={() => setActivePopover(null)}
          />
        </div>

        {/* Nút Tìm kiếm */}
        <button type="submit" className="btn-compact-submit">
          <Search size={16} />
          <span>Tìm chuyến</span>
        </button>
      </form>
    </div>
  );
}
