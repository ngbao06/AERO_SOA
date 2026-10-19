import React, { useMemo, useState } from 'react';
import {
  ArrowLeftRight,
  CalendarDays,
  CheckCircle2,
  ChevronDown,
  Clock3,
  Search,
  TicketCheck,
  Users,
} from 'lucide-react';
import { useSearchStore } from '../../stores/useSearchStore';
import AirportSelectModal from './AirportSelectModal';
import PassengerPopover from './PassengerPopover';
import DatePickerPopover from './DatePickerPopover';
import CabinClassPopover from './CabinClassPopover';
import { navigate } from '../../utils/navigation';
import './FlightSearchWidget.css';

const CABIN_LABELS = {
  ECONOMY: 'Phổ thông',
  BUSINESS: 'Thương gia',
};

const formatDepartureDate = (value) => {
  if (!value) return { primary: 'Chọn ngày', secondary: 'Ngày khởi hành' };
  const date = new Date(`${value}T00:00:00`);
  return {
    primary: new Intl.DateTimeFormat('vi-VN', { day: '2-digit', month: 'short', year: 'numeric' }).format(date),
    secondary: new Intl.DateTimeFormat('vi-VN', { weekday: 'long' }).format(date),
  };
};

export default function FlightSearchWidget({ onSearchSubmit }) {
  const {
    fromAirport,
    setFromAirport,
    toAirport,
    setToAirport,
    swapAirports,
    departureDate,
    setDepartureDate,
    passengers,
    cabinClass,
    setCabinClass,
  } = useSearchStore();

  const [activePopover, setActivePopover] = useState(null);
  const [swapRotation, setSwapRotation] = useState(0);
  const [validationError, setValidationError] = useState('');
  const totalPassengers = passengers.adults + passengers.children + passengers.infants;
  const formattedDate = useMemo(() => formatDepartureDate(departureDate), [departureDate]);

  const togglePopover = (name) => {
    setValidationError('');
    setActivePopover((current) => current === name ? null : name);
  };

  const handleSwap = () => {
    swapAirports();
    setSwapRotation((rotation) => rotation + 180);
    setValidationError('');
  };

  const handleFormSubmit = (event) => {
    event.preventDefault();
    if (!fromAirport || !toAirport || !departureDate) {
      setValidationError('Vui lòng chọn đủ điểm đi, điểm đến và ngày khởi hành.');
      return;
    }
    if (fromAirport.iataCode === toAirport.iataCode) {
      setValidationError('Điểm đi và điểm đến phải khác nhau.');
      return;
    }
    setValidationError('');
    const searchData = {
      from: fromAirport.iataCode,
      to: toAirport.iataCode,
      departureDate,
      passengers: totalPassengers,
      cabinClass,
    };
    if (onSearchSubmit) {
      onSearchSubmit(searchData);
    } else {
      const query = new URLSearchParams({
        from: searchData.from,
        to: searchData.to,
        departureDate: searchData.departureDate,
        passengers: String(searchData.passengers),
        cabinClass: searchData.cabinClass,
        tripType: 'one-way',
      });
      navigate(`/flights?${query.toString()}`);
    }
  };

  return (
    <div className="search-widget-container">
      <div className="search-widget-card">
        <form onSubmit={handleFormSubmit} className="search-widget-form">
          {/* Hàng 1: Điểm đi, Điểm đến, Ngày khởi hành */}
          <div className="search-row-primary">
            <div className="search-field-group airport-group">
              <span className="field-label">Từ</span>
              <button
                type="button"
                className={`search-field airport-field ${activePopover === 'from' ? 'active-field' : ''}`}
                onClick={() => togglePopover('from')}
              >
                <span className="field-content">
                  <strong>{fromAirport?.city} ({fromAirport?.iataCode})</strong>
                  <small>{fromAirport?.name}</small>
                </span>
              </button>
              <AirportSelectModal
                isOpen={activePopover === 'from'}
                onClose={() => setActivePopover(null)}
                onSelect={setFromAirport}
                title="Chọn điểm khởi hành"
              />
            </div>

            <button
              type="button"
              className="btn-swap-airports"
              title="Đổi điểm đi và đến"
              aria-label="Đổi điểm đi và đến"
              onClick={handleSwap}
            >
              <ArrowLeftRight size={18} style={{ transform: `rotate(${swapRotation}deg)` }} />
            </button>

            <div className="search-field-group airport-group">
              <span className="field-label">Đến</span>
              <button
                type="button"
                className={`search-field airport-field ${activePopover === 'to' ? 'active-field' : ''}`}
                onClick={() => togglePopover('to')}
              >
                <span className="field-content">
                  <strong>{toAirport?.city} ({toAirport?.iataCode})</strong>
                  <small>{toAirport?.name}</small>
                </span>
              </button>
              <AirportSelectModal
                isOpen={activePopover === 'to'}
                onClose={() => setActivePopover(null)}
                onSelect={setToAirport}
                title="Chọn điểm đến"
              />
            </div>

            <div className="search-field-group date-popover-anchor">
              <span className="field-label">Ngày khởi hành</span>
              <button
                type="button"
                className={`search-field date-trigger ${activePopover === 'date' ? 'active-field' : ''}`}
                onClick={() => togglePopover('date')}
              >
                <CalendarDays size={19} className="search-field-icon" />
                <span className="field-content">
                  <strong>{formattedDate.primary}</strong>
                  <small>{formattedDate.secondary}</small>
                </span>
              </button>
              <DatePickerPopover
                isOpen={activePopover === 'date'}
                onClose={() => setActivePopover(null)}
                value={departureDate}
                onChange={setDepartureDate}
              />
            </div>
          </div>

          {/* Hàng 2: Số lượng hành khách, Hạng ghế, Nút Tìm chuyến bay */}
          <div className="search-row-secondary">
            <div className="search-field-group passenger-popover-anchor">
              <span className="field-label">Hành khách</span>
              <button
                type="button"
                className={`search-field passenger-trigger passenger-top-trigger ${activePopover === 'passengers' ? 'active-field' : ''}`}
                onClick={() => togglePopover('passengers')}
              >
                <Users size={19} className="search-field-icon" />
                <span className="field-content">
                  <strong>{totalPassengers} hành khách</strong>
                  <small>
                    {passengers.children + passengers.infants > 0
                      ? `${passengers.children} trẻ em · ${passengers.infants} em bé`
                      : 'Không có trẻ em'}
                  </small>
                </span>
                <ChevronDown
                  size={15}
                  className={activePopover === 'passengers' ? 'trigger-chevron open' : 'trigger-chevron'}
                />
              </button>
              <PassengerPopover
                isOpen={activePopover === 'passengers'}
                onClose={() => setActivePopover(null)}
              />
            </div>

            <div className="search-field-group cabin-popover-anchor">
              <span className="field-label">Hạng ghế</span>
              <button
                type="button"
                className={`search-field cabin-class-trigger ${activePopover === 'cabin' ? 'active-field' : ''}`}
                onClick={() => togglePopover('cabin')}
              >
                <span className="field-content">
                  <strong>{CABIN_LABELS[cabinClass]}</strong>
                  <small>{cabinClass === 'BUSINESS' ? 'Business' : 'Economy'}</small>
                </span>
                <ChevronDown
                  size={15}
                  className={activePopover === 'cabin' ? 'trigger-chevron open' : 'trigger-chevron'}
                />
              </button>
              <CabinClassPopover
                isOpen={activePopover === 'cabin'}
                onClose={() => setActivePopover(null)}
                value={cabinClass}
                onChange={setCabinClass}
              />
            </div>

            <div className="search-field-group search-submit-group">
              <button type="submit" className="btn btn-accent btn-search-cta">
                <Search size={20} />
                <span>Tìm chuyến bay</span>
              </button>
            </div>
          </div>
        </form>

        {validationError && <p className="search-validation-error" role="alert">{validationError}</p>}

        <div className="search-quick-bar" aria-label="Quyền lợi tìm kiếm">
          <span><CheckCircle2 size={15} />Check-in trực tuyến</span>
          <span><Clock3 size={15} />Giữ ghế an toàn trong 5 phút</span>
          <span><TicketCheck size={15} />Nhận PNR và QR tức thì</span>
        </div>
      </div>
    </div>
  );
}
