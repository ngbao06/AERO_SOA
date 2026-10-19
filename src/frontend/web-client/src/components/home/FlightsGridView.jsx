import React, { useState, useRef, useEffect } from 'react';
import { Plane, ArrowRight, Zap, ChevronLeft, ChevronRight } from 'lucide-react';
import { MOCK_FLIGHT_DEALS } from '../../data/mockData';
import './FlightsGridView.css';

export default function FlightsGridView({ onSelectFlight }) {
  const [activeTab, setActiveTab] = useState('ALL');
  const [canScrollLeft, setCanScrollLeft] = useState(false);
  const [canScrollRight, setCanScrollRight] = useState(true);
  const scrollRef = useRef(null);

  const filteredFlights = MOCK_FLIGHT_DEALS.filter(flight => {
    if (activeTab === 'ALL') return true;
    if (activeTab === 'HAN') return flight.from.iata === 'HAN';
    if (activeTab === 'SGN') return flight.from.iata === 'SGN';
    if (activeTab === 'DAD') return flight.from.iata === 'DAD';
    return true;
  });

  const checkScrollState = () => {
    if (scrollRef.current) {
      const { scrollLeft, scrollWidth, clientWidth } = scrollRef.current;
      setCanScrollLeft(scrollLeft > 5);
      setCanScrollRight(scrollLeft < scrollWidth - clientWidth - 5);
    }
  };

  useEffect(() => {
    checkScrollState();
    const el = scrollRef.current;
    if (el) {
      el.addEventListener('scroll', checkScrollState, { passive: true });
      window.addEventListener('resize', checkScrollState);
      return () => {
        el.removeEventListener('scroll', checkScrollState);
        window.removeEventListener('resize', checkScrollState);
      };
    }
  }, [filteredFlights]);

  const handleTabChange = (tab) => {
    setActiveTab(tab);
    if (scrollRef.current) {
      scrollRef.current.scrollTo({ left: 0, behavior: 'smooth' });
    }
  };

  const handleScroll = (direction) => {
    if (scrollRef.current) {
      const scrollAmount = direction === 'left' ? -380 : 380;
      scrollRef.current.scrollBy({ left: scrollAmount, behavior: 'smooth' });
    }
  };

  return (
    <section className="flights-grid-section">
      <div className="container">
        {/* Section Header */}
        <div className="section-header-flex">
          <div className="section-header-left">
            <div className="section-badge">
              <Zap size={14} />
              <span>Cập nhật thời gian thực</span>
            </div>
            <h2 className="section-title">Vé Máy Bay Giá Tốt Hôm Nay</h2>
            <p className="section-subtitle">
              Các chặng bay nội địa & quốc tế phổ biến với giá vé ưu đãi nhất trong ngày
            </p>
          </div>

          <div className="section-header-actions">
            {/* City Filter Tabs */}
            <div className="flight-filter-tabs">
              <button 
                type="button"
                className={`filter-tab-btn ${activeTab === 'ALL' ? 'active' : ''}`}
                onClick={() => handleTabChange('ALL')}
              >
                Tất cả
              </button>
              <button 
                type="button"
                className={`filter-tab-btn ${activeTab === 'HAN' ? 'active' : ''}`}
                onClick={() => handleTabChange('HAN')}
              >
                Từ Hà Nội
              </button>
              <button 
                type="button"
                className={`filter-tab-btn ${activeTab === 'SGN' ? 'active' : ''}`}
                onClick={() => handleTabChange('SGN')}
              >
                Từ TP.HCM
              </button>
              <button 
                type="button"
                className={`filter-tab-btn ${activeTab === 'DAD' ? 'active' : ''}`}
                onClick={() => handleTabChange('DAD')}
              >
                Từ Đà Nẵng
              </button>
            </div>

            {/* Scroll Navigation Buttons */}
            <div className="flight-scroll-nav">
              <button 
                type="button" 
                className="scroll-nav-btn" 
                onClick={() => handleScroll('left')}
                disabled={!canScrollLeft}
                aria-label="Cuộn sang trái"
                title="Chuyến bay trước"
              >
                <ChevronLeft size={18} />
              </button>
              <button 
                type="button" 
                className="scroll-nav-btn" 
                onClick={() => handleScroll('right')}
                disabled={!canScrollRight}
                aria-label="Cuộn sang phải"
                title="Chuyến bay tiếp theo"
              >
                <ChevronRight size={18} />
              </button>
            </div>
          </div>
        </div>

        {/* Horizontal Scroll Track (Scrollbar hidden) */}
        <div className="flights-scroll-container">
          <div className="flights-cards-track" ref={scrollRef}>
            {filteredFlights.length > 0 ? (
              filteredFlights.map((flight) => (
                <div key={flight.id} className="flight-deal-card">
                  {/* Card Top: Airline Code, Name, Flight Number, Tag */}
                  <div className="flight-card-top">
                    <div className="flight-airline-info">
                      <span className={`airline-code-badge badge-${flight.airlineCode.toLowerCase()}`}>
                        {flight.airlineCode}
                      </span>
                      <div className="flight-airline-meta">
                        <span className="airline-name-text">{flight.airline}</span>
                        <span className="flight-number-text">{flight.flightNumber}</span>
                      </div>
                    </div>
                    {flight.tag && (
                      <span className="flight-tag-pill">{flight.tag}</span>
                    )}
                  </div>

                  {/* Route & Times: Rectangular horizontal alignment */}
                  <div className="flight-route-info">
                    <div className="route-stop route-origin">
                      <span className="stop-time">{flight.departureTime}</span>
                      <span className="stop-city" title={flight.from.city}>{flight.from.city}</span>
                      <span className="stop-iata">{flight.from.iata}</span>
                    </div>

                    <div className="route-flight-path">
                      <span className="path-duration">{flight.duration}</span>
                      <div className="path-line">
                        <span className="path-dot start" />
                        <span className="path-track" />
                        <Plane size={14} className="path-plane-icon" />
                        <span className="path-dot end" />
                      </div>
                      <span className="path-type">{flight.type}</span>
                    </div>

                    <div className="route-stop route-destination text-right">
                      <span className="stop-time">{flight.arrivalTime}</span>
                      <span className="stop-city" title={flight.to.city}>{flight.to.city}</span>
                      <span className="stop-iata">{flight.to.iata}</span>
                    </div>
                  </div>

                  {/* Card Bottom: Price & CTA Button */}
                  <div className="flight-card-bottom">
                    <div className="price-group">
                      <span className="price-label">Giá chỉ từ</span>
                      <span className="price-value">
                        {flight.priceEconomy.toLocaleString('vi-VN')} <small>₫</small>
                      </span>
                    </div>

                    <button 
                      type="button" 
                      className="btn btn-primary btn-choose-flight"
                      onClick={() => onSelectFlight && onSelectFlight(flight)}
                    >
                      <span>Chọn vé</span>
                      <ArrowRight size={14} />
                    </button>
                  </div>
                </div>
              ))
            ) : (
              <div className="flights-empty-state">
                <p>Hiện chưa có vé khuyến mãi cho chặng bay này.</p>
              </div>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}
