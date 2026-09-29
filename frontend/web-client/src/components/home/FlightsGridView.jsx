import React, { useState } from 'react';
import { Plane, Clock, ArrowRight, Zap, CheckCircle2 } from 'lucide-react';
import { MOCK_FLIGHT_DEALS } from '../../data/mockData';
import './FlightsGridView.css';

export default function FlightsGridView({ onSelectFlight }) {
  const [activeTab, setActiveTab] = useState('ALL');

  const filteredFlights = MOCK_FLIGHT_DEALS.filter(flight => {
    if (activeTab === 'ALL') return true;
    if (activeTab === 'HAN') return flight.from.iata === 'HAN';
    if (activeTab === 'SGN') return flight.from.iata === 'SGN';
    if (activeTab === 'DAD') return flight.from.iata === 'DAD';
    return true;
  });

  return (
    <section className="flights-grid-section">
      <div className="container">
        {/* Section Header */}
        <div className="section-header-flex">
          <div>
            <div className="section-badge">
              <Zap size={14} />
              <span>Cập nhật thời gian thực</span>
            </div>
            <h2 className="section-title">Vé Máy Bay Giá Tốt Hôm Nay</h2>
            <p className="section-subtitle">
              Các chặng bay nội địa & quốc tế phổ biến với giá vé ưu đãi nhất trong ngày
            </p>
          </div>

          {/* City Filter Tabs */}
          <div className="flight-filter-tabs">
            <button 
              className={`filter-tab-btn ${activeTab === 'ALL' ? 'active' : ''}`}
              onClick={() => setActiveTab('ALL')}
            >
              Tất cả
            </button>
            <button 
              className={`filter-tab-btn ${activeTab === 'HAN' ? 'active' : ''}`}
              onClick={() => setActiveTab('HAN')}
            >
              Từ Hà Nội
            </button>
            <button 
              className={`filter-tab-btn ${activeTab === 'SGN' ? 'active' : ''}`}
              onClick={() => setActiveTab('SGN')}
            >
              Từ TP.HCM
            </button>
            <button 
              className={`filter-tab-btn ${activeTab === 'DAD' ? 'active' : ''}`}
              onClick={() => setActiveTab('DAD')}
            >
              Từ Đà Nẵng
            </button>
          </div>
        </div>

        {/* Flight Cards Grid */}
        <div className="flights-cards-grid">
          {filteredFlights.map((flight) => (
            <div key={flight.id} className="flight-deal-card">
              {/* Card Header: Airline & Tag */}
              <div className="flight-card-top">
                <div className="flight-airline-info">
                  <span className="airline-code-badge">{flight.airlineCode}</span>
                  <span className="airline-name-text">{flight.airline}</span>
                </div>
                {flight.tag && (
                  <span className="flight-tag-pill">{flight.tag}</span>
                )}
              </div>

              {/* Route & Times */}
              <div className="flight-route-info">
                <div className="route-stop">
                  <span className="stop-time">{flight.departureTime}</span>
                  <span className="stop-city">{flight.from.city} ({flight.from.iata})</span>
                </div>

                <div className="route-flight-path">
                  <span className="path-duration">{flight.duration}</span>
                  <div className="path-line">
                    <Plane size={14} className="path-plane-icon" />
                  </div>
                  <span className="path-type">{flight.type}</span>
                </div>

                <div className="route-stop text-right">
                  <span className="stop-time">{flight.arrivalTime}</span>
                  <span className="stop-city">{flight.to.city} ({flight.to.iata})</span>
                </div>
              </div>

              {/* Card Footer: Price & CTA */}
              <div className="flight-card-bottom">
                <div className="price-group">
                  <span className="price-label">Giá từ</span>
                  <span className="price-value">
                    {flight.priceEconomy.toLocaleString('vi-VN')} <small>₫</small>
                  </span>
                </div>

                <button 
                  type="button" 
                  className="btn btn-primary btn-sm btn-choose-flight"
                  onClick={() => onSelectFlight && onSelectFlight(flight)}
                >
                  <span>Chọn vé</span>
                  <ArrowRight size={14} />
                </button>
              </div>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
