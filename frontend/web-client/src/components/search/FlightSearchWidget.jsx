import React, { useState } from 'react';
import { 
  ArrowLeftRight, 
  Calendar, 
  Users, 
  Search, 
  PlaneTakeoff, 
  PlaneLanding, 
  Sparkles, 
  CheckCircle2, 
  Clock, 
  Ticket,
  ChevronDown 
} from 'lucide-react';
import { useSearchStore } from '../../stores/useSearchStore';
import AirportSelectModal from './AirportSelectModal';
import PassengerPopover from './PassengerPopover';
import './FlightSearchWidget.css';

export default function FlightSearchWidget({ onSearchSubmit }) {
  const {
    tripType, setTripType,
    fromAirport, setFromAirport,
    toAirport, setToAirport,
    swapAirports,
    departureDate, setDepartureDate,
    returnDate, setReturnDate,
    passengers,
    cabinClass, setCabinClass
  } = useSearchStore();

  const [modalType, setModalType] = useState(null); // 'from' | 'to' | null
  const [isPassengerOpen, setIsPassengerOpen] = useState(false);

  // Tổng số hành khách
  const totalPassengers = passengers.adults + passengers.children + passengers.infants;

  const handleFormSubmit = (e) => {
    e.preventDefault();
    if (onSearchSubmit) {
      onSearchSubmit({
        from: fromAirport.iataCode,
        to: toAirport.iataCode,
        departureDate,
        returnDate: tripType === 'round-trip' ? returnDate : null,
        passengers: totalPassengers,
        cabinClass
      });
    }
  };

  return (
    <div className="search-widget-container">
      <div className="search-widget-card">
        {/* Top Controls: Trip Type, Passengers & Cabin Class */}
        <div className="search-top-bar">
          <div className="trip-type-tabs">
            <label className={`trip-type-label ${tripType === 'round-trip' ? 'active' : ''}`}>
              <input 
                type="radio" 
                name="tripType" 
                value="round-trip" 
                checked={tripType === 'round-trip'}
                onChange={() => setTripType('round-trip')}
              />
              <span>Khứ hồi</span>
            </label>

            <label className={`trip-type-label ${tripType === 'one-way' ? 'active' : ''}`}>
              <input 
                type="radio" 
                name="tripType" 
                value="one-way" 
                checked={tripType === 'one-way'}
                onChange={() => setTripType('one-way')}
              />
              <span>Một chiều</span>
            </label>
          </div>

          <div className="top-bar-right-controls">
            {/* Bộ chọn số lượng hành khách - Hiển thị dạng text và slide down */}
            <div className="passenger-top-dropdown">
              <button 
                type="button" 
                className={`passenger-top-trigger ${isPassengerOpen ? 'active' : ''}`}
                onClick={(e) => {
                  e.stopPropagation();
                  setIsPassengerOpen(!isPassengerOpen);
                }}
                title="Chọn số lượng hành khách"
              >
                <Users size={16} className="top-control-icon" />
                <span className="passenger-top-label">
                  {passengers.adults} Người lớn, {passengers.children} Trẻ em, {passengers.infants} Em bé
                </span>
                <ChevronDown size={14} className={`top-chevron ${isPassengerOpen ? 'rotated' : ''}`} />
              </button>

              <PassengerPopover 
                isOpen={isPassengerOpen} 
                onClose={() => setIsPassengerOpen(false)} 
              />
            </div>

            {/* Bộ chọn hạng ghế */}
            <div className="cabin-class-selector">
              <select 
                value={cabinClass} 
                onChange={(e) => setCabinClass(e.target.value)}
                className="cabin-select"
              >
                <option value="ECONOMY">Phổ thông (Economy)</option>
                <option value="BUSINESS">Thương gia (Business)</option>
              </select>
            </div>
          </div>
        </div>

        {/* Main Grid: Airports, Dates, CTA */}
        <form onSubmit={handleFormSubmit} className="search-inputs-grid">
          {/* 1. Departure Airport */}
          <div className="search-field-group airport-group">
            <label className="field-label">Từ</label>
            <div 
              className={`search-field airport-field ${modalType === 'from' ? 'active-field' : ''}`} 
              onClick={(e) => {
                e.stopPropagation();
                setModalType(modalType === 'from' ? null : 'from');
              }}
            >
              <div className="field-icon-wrap">
                <PlaneTakeoff size={20} />
              </div>
              <div className="field-content">
                <p className="airport-city-display">{fromAirport?.city} ({fromAirport?.iataCode})</p>
                <span className="airport-sub-display">{fromAirport?.name}</span>
              </div>
            </div>

            {/* Slide Down Dropdown chọn sân bay đi */}
            <AirportSelectModal 
              isOpen={modalType === 'from'}
              onClose={() => setModalType(null)}
              onSelect={(airport) => setFromAirport(airport)}
              title="Chọn điểm khởi hành"
            />
          </div>

          {/* Swap Button */}
          <button 
            type="button" 
            className="btn-swap-airports" 
            title="Đổi chiều sân bay"
            onClick={(e) => {
              e.stopPropagation();
              swapAirports();
            }}
          >
            <ArrowLeftRight size={18} />
          </button>

          {/* 2. Arrival Airport */}
          <div className="search-field-group airport-group">
            <label className="field-label">Đến</label>
            <div 
              className={`search-field airport-field ${modalType === 'to' ? 'active-field' : ''}`} 
              onClick={(e) => {
                e.stopPropagation();
                setModalType(modalType === 'to' ? null : 'to');
              }}
            >
              <div className="field-icon-wrap">
                <PlaneLanding size={20} />
              </div>
              <div className="field-content">
                <p className="airport-city-display">{toAirport?.city} ({toAirport?.iataCode})</p>
                <span className="airport-sub-display">{toAirport?.name}</span>
              </div>
            </div>

            {/* Slide Down Dropdown chọn sân bay đến */}
            <AirportSelectModal 
              isOpen={modalType === 'to'}
              onClose={() => setModalType(null)}
              onSelect={(airport) => setToAirport(airport)}
              title="Chọn điểm đến"
            />
          </div>

          {/* 3. Departure Date */}
          <div className="search-field-group">
            <label className="field-label">Ngày khởi hành</label>
            <div className="search-field date-field">
              <div className="field-icon-wrap">
                <Calendar size={20} />
              </div>
              <div className="field-content">
                <input 
                  type="date" 
                  className="date-native-input"
                  value={departureDate}
                  min={new Date().toISOString().split('T')[0]}
                  onChange={(e) => setDepartureDate(e.target.value)}
                  required
                />
              </div>
            </div>
          </div>

          {/* 4. Return Date (Optional if round-trip) */}
          <div className="search-field-group">
            <label className="field-label">Ngày về</label>
            <div className={`search-field date-field ${tripType === 'one-way' ? 'field-disabled' : ''}`}>
              <div className="field-icon-wrap">
                <Calendar size={20} />
              </div>
              <div className="field-content">
                {tripType === 'round-trip' ? (
                  <input 
                    type="date" 
                    className="date-native-input"
                    value={returnDate}
                    min={departureDate}
                    onChange={(e) => setReturnDate(e.target.value)}
                    required
                  />
                ) : (
                  <p className="date-placeholder">Một chiều</p>
                )}
              </div>
            </div>
          </div>

          {/* 5. CTA Button (Orange Traveloka Style) */}
          <div className="search-cta-wrap">
            <button type="submit" className="btn btn-accent btn-search-cta">
              <Search size={22} />
              <span>Tìm chuyến bay</span>
            </button>
          </div>
        </form>

        {/* Quick Utilities Bar */}
        <div className="search-quick-bar">
          <div className="quick-item">
            <CheckCircle2 size={16} className="quick-icon" />
            <span>Check-in trực tuyến trước 24h</span>
          </div>
          <div className="quick-item">
            <Clock size={16} className="quick-icon" />
            <span>Khóa giữ ghế 5 phút chống overbooking</span>
          </div>
          <div className="quick-item">
            <Ticket size={16} className="quick-icon" />
            <span>Nhận vé PNR & QR Code tức thì</span>
          </div>
        </div>
      </div>
    </div>
  );
}
