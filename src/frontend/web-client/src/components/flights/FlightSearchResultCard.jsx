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
  const num = Number(val);
  if (!Number.isFinite(num) || num <= 0) return 'Không khả dụng';
  return new Intl.NumberFormat('vi-VN', { style: 'currency', currency: 'VND' }).format(num);
};

const formatFlightTime = (raw) => {
  if (!raw) return '--:--';
  if (/^\d{2}:\d{2}/.test(raw)) return raw.slice(0, 5);
  const parsed = new Date(raw);
  if (Number.isNaN(parsed.getTime())) return '--:--';
  return parsed.toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit', hour12: false });
};

const formatDurationText = (flight) => {
  if (flight.duration) return flight.duration;
  const depRaw = flight.departure?.time || flight.departureTime;
  const arrRaw = flight.arrival?.time || flight.arrivalTime;
  const depMs = depRaw ? Date.parse(depRaw) : NaN;
  const arrMs = arrRaw ? Date.parse(arrRaw) : NaN;
  if (!Number.isNaN(depMs) && !Number.isNaN(arrMs) && arrMs > depMs) {
    const totalMins = Math.round((arrMs - depMs) / 60000);
    const hours = Math.floor(totalMins / 60);
    const mins = totalMins % 60;
    return mins > 0 ? `${hours} giờ ${mins} phút` : `${hours} giờ`;
  }
  return 'Bay thẳng';
};

const STATUS_LABELS = {
  SCHEDULED: { label: 'Đúng giờ', className: '' },
  DELAYED: { label: 'Hoãn chuyến', className: 'delayed' },
  BOARDING: { label: 'Đang lên tàu bay', className: '' },
  DEPARTED: { label: 'Đã cất cánh', className: 'delayed' },
  CANCELLED: { label: 'Đã hủy', className: 'delayed' },
};

export default function FlightSearchResultCard({ flight, onSelectCabin }) {
  const [logoError, setLogoError] = useState(false);

  const flightNumber = flight.flightNumber || flight.flight_number || '---';
  const airlineCode = (
    flight.airline?.code ||
    flight.airlineCode ||
    flightNumber.substring(0, 2) ||
    ''
  ).toUpperCase();
  const airlineName = flight.airline?.name || flight.airlineName || airlineCode || 'Hãng hàng không';
  const airlineLogo = AIRLINE_LOGOS[airlineCode];

  const fromCode = flight.departure?.iataCode || flight.departureAirport?.iataCode || '';
  const fromCity = flight.departure?.city || flight.departureAirport?.city || '';
  const fromTime = formatFlightTime(flight.departure?.time || flight.departureTime);

  const toCode = flight.arrival?.iataCode || flight.arrivalAirport?.iataCode || '';
  const toCity = flight.arrival?.city || flight.arrivalAirport?.city || '';
  const toTime = formatFlightTime(flight.arrival?.time || flight.arrivalTime);

  const duration = formatDurationText(flight);
  const flightStatus = flight.status || 'SCHEDULED';
  const statusMeta = STATUS_LABELS[flightStatus] || { label: flightStatus, className: '' };

  const priceEconomy = Number(flight.prices?.economy ?? flight.basePriceEconomy ?? flight.priceEconomy ?? 0);
  const priceBusiness = Number(flight.prices?.business ?? flight.basePriceBusiness ?? flight.priceBusiness ?? 0);
  const hasEconomy = Number.isFinite(priceEconomy) && priceEconomy > 0;
  const hasBusiness = Number.isFinite(priceBusiness) && priceBusiness > 0;

  const getAirlineBadgeClass = (code) => {
    switch (code) {
      case 'VJ':
        return 'badge-vj';
      case 'QH':
        return 'badge-qh';
      default:
        return 'badge-vn';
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
              {airlineCode || 'AE'}
            </div>
          )}
          <span className="card-airline-name">{airlineName}</span>
          <span className="card-flight-number">({flightNumber})</span>
        </div>
        <div>
          <span className={`flight-status-tag ${statusMeta.className}`}>
            {statusMeta.label}
          </span>
        </div>
      </div>

      {/* Main Body: Times & Route */}
      <div className="card-body-content">
        <div className="route-stop-block">
          <div className="route-stop-time">{fromTime}</div>
          <div className="route-stop-airport">{fromCode}</div>
          {fromCity && <div className="route-stop-city">{fromCity}</div>}
        </div>

        <div className="route-path-center">
          <span className="path-duration-text">{duration}</span>
          <div className="path-line-svg">
            <Plane size={15} className="path-plane-icon" />
          </div>
          <span className="path-type-text">Bay thẳng</span>
        </div>

        <div className="route-stop-block right">
          <div className="route-stop-time">{toTime}</div>
          <div className="route-stop-airport">{toCode}</div>
          {toCity && <div className="route-stop-city">{toCity}</div>}
        </div>
      </div>

      {/* Card Footer: Cabin Selection & Amenities */}
      <div className="card-cabin-options-bar">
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

        <div className="cabin-cta-group">
          <div className="cabin-price-card">
            <div className="cabin-price-info">
              <span className="cabin-title">Phổ thông</span>
              <span className="cabin-price-val">{formatMoney(priceEconomy)}</span>
            </div>
            <button
              type="button"
              className="btn-choose-cabin btn-choose-economy"
              disabled={!hasEconomy}
              onClick={() => onSelectCabin(flight, 'ECONOMY')}
            >
              <span>{hasEconomy ? 'Chọn vé' : 'Hết vé'}</span>
              {hasEconomy && <ArrowRight size={14} />}
            </button>
          </div>

          <div className="cabin-price-card business">
            <div className="cabin-price-info">
              <span className="cabin-title">Thương gia</span>
              <span className="cabin-price-val">{formatMoney(priceBusiness)}</span>
            </div>
            <button
              type="button"
              className="btn-choose-cabin btn-choose-business"
              disabled={!hasBusiness}
              onClick={() => onSelectCabin(flight, 'BUSINESS')}
            >
              <span>{hasBusiness ? 'Chọn vé' : 'Hết vé'}</span>
              {hasBusiness && <ArrowRight size={14} />}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
