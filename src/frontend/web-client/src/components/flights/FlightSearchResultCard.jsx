import React, { useState } from 'react';
import { Plane, Luggage, Utensils, Wifi, ArrowRight } from 'lucide-react';
import './FlightSearchResultCard.css';

const AIRLINE_LOGOS = {
  VN: '/assets/logo/logo.png',
  HVN: '/assets/logo/logo.png',
  VJ: '/assets/logo/vj.svg',
  QH: '/assets/logo/bamboo.png',
};

const formatMoney = (val) => {
  if (val === undefined || val === null) return 'Liên hệ';
  const num = typeof val === 'string' ? parseFloat(val) : val;
  return new Intl.NumberFormat('vi-VN', { style: 'currency', currency: 'VND' }).format(num);
};

export default function FlightSearchResultCard({ flight, onSelectCabin }) {
  const [logoError, setLogoError] = useState(false);

  // Chuẩn hóa dữ liệu tương thích cả API Backend và mock data
  const flightNumber = flight.flightNumber || flight.flight_number || 'VN---';
  const airlineCode = (flight.airline?.code || flight.airlineCode || flightNumber.substring(0, 2)).toUpperCase();
  const airlineName = flight.airline?.name || flight.airline || flight.airlineName || 'Hãng hàng không';
  const airlineLogo = flight.airlineLogo || AIRLINE_LOGOS[airlineCode];
  
  // Điểm đi và đến
  const fromCode = flight.departure?.iataCode || flight.from?.iata || flight.departureAirport || 'HAN';
  const fromCity = flight.departure?.city || flight.from?.city || 'Hà Nội';
  const fromTime = flight.departure?.time 
    ? (flight.departure.time.includes('T') ? flight.departure.time.split('T')[1].substring(0, 5) : flight.departure.time)
    : (flight.departureTime ? (flight.departureTime.includes('T') ? flight.departureTime.split('T')[1].substring(0, 5) : flight.departureTime) : '08:00');

  const toCode = flight.arrival?.iataCode || flight.to?.iata || flight.arrivalAirport || 'SGN';
  const toCity = flight.arrival?.city || flight.to?.city || 'TP. Hồ Chí Minh';
  const toTime = flight.arrival?.time
    ? (flight.arrival.time.includes('T') ? flight.arrival.time.split('T')[1].substring(0, 5) : flight.arrival.time)
    : (flight.arrivalTime ? (flight.arrivalTime.includes('T') ? flight.arrivalTime.split('T')[1].substring(0, 5) : flight.arrivalTime) : '10:15');

  const duration = flight.duration || '2 giờ 00 phút';
  const flightStatus = flight.status || 'SCHEDULED';

  // Giá vé
  const priceEconomy = flight.prices?.economy || flight.priceEconomy || flight.economyPrice || 1200000;
  const priceBusiness = flight.prices?.business || flight.businessPrice || (priceEconomy * 2.8) || 3500000;

  const getAirlineBadgeClass = (code) => {
    switch (code) {
      case 'VJ': return 'badge-vj';
      case 'QH': return 'badge-qh';
      default: return 'badge-vn';
    }
  };

  return (
    <div className="search-result-card">
      {/* Top Header Bar */}
      <div className="card-top-header">
        <div className="card-top-left">
          {airlineLogo && !logoError ? (
            <div className="airline-logo-box">
              <img
                src={airlineLogo}
                alt={airlineName}
                className="airline-logo-img"
                onError={() => setLogoError(true)}
              />
            </div>
          ) : (
            <div className={`airline-badge-square ${getAirlineBadgeClass(airlineCode)}`}>
              {airlineCode}
            </div>
          )}
          <span className="card-airline-name">{airlineName}</span>
          <span className="card-flight-number">({flightNumber})</span>
        </div>
        <div>
          <span className={`flight-status-tag ${flightStatus === 'DELAYED' ? 'delayed' : ''}`}>
            {flightStatus === 'DELAYED' ? 'Hoãn chuyến' : 'Đúng giờ'}
          </span>
        </div>
      </div>

      {/* Main Body: Times & Route */}
      <div className="card-body-content">
        {/* Departure */}
        <div className="route-stop-block">
          <div className="route-stop-time">{fromTime}</div>
          <div className="route-stop-airport">{fromCode}</div>
          <div className="route-stop-city">{fromCity}</div>
        </div>

        {/* Flight path graphic */}
        <div className="route-path-center">
          <span className="path-duration-text">{duration}</span>
          <div className="path-line-svg">
            <Plane size={15} className="path-plane-icon" />
          </div>
          <span className="path-type-text">Bay thẳng</span>
        </div>

        {/* Arrival */}
        <div className="route-stop-block right">
          <div className="route-stop-time">{toTime}</div>
          <div className="route-stop-airport">{toCode}</div>
          <div className="route-stop-city">{toCity}</div>
        </div>
      </div>

      {/* Card Footer: Cabin Selection & Amenities */}
      <div className="card-cabin-options-bar">
        {/* Amenities */}
        <div className="card-amenities">
          <span className="amenity-item" title="Hành lý xách tay 7kg">
            <Luggage size={14} /> 7kg xách tay
          </span>
          <span className="amenity-item" title="Suất ăn nhẹ theo tiêu chuẩn">
            <Utensils size={14} /> Suất ăn nhẹ
          </span>
          <span className="amenity-item" title="Giải trí không dây">
            <Wifi size={14} /> Giải trí
          </span>
        </div>

        {/* Action / Cabin Price cards */}
        <div className="cabin-cta-group">
          {/* Economy Option */}
          <div className="cabin-price-card">
            <div className="cabin-price-info">
              <span className="cabin-title">Phổ thông</span>
              <span className="cabin-price-val">{formatMoney(priceEconomy)}</span>
            </div>
            <button
              type="button"
              className="btn-choose-cabin btn-choose-economy"
              onClick={() => {
                const fid = flight.flightId || flight.id || 'FLT-0001';
                onSelectCabin({ ...flight, id: fid, flightId: fid }, 'ECONOMY');
              }}
            >
              <span>Chọn vé</span>
              <ArrowRight size={14} />
            </button>
          </div>

          {/* Business Option */}
          <div className="cabin-price-card business">
            <div className="cabin-price-info">
              <span className="cabin-title">Thương gia</span>
              <span className="cabin-price-val">{formatMoney(priceBusiness)}</span>
            </div>
            <button
              type="button"
              className="btn-choose-cabin btn-choose-business"
              onClick={() => {
                const fid = flight.flightId || flight.id || 'FLT-0001';
                onSelectCabin({ ...flight, id: fid, flightId: fid }, 'BUSINESS');
              }}
            >
              <span>Chọn vé</span>
              <ArrowRight size={14} />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

