import React, { useState, useRef, useEffect } from 'react';
import { Plane, ArrowRight, Zap, ChevronLeft, ChevronRight, Loader2 } from 'lucide-react';
import { flightApi } from '../../api/flightApi';
import './FlightsGridView.css';

const CITY_NAME_MAP = {
  HAN: 'Hà Nội',
  SGN: 'TP. Hồ Chí Minh',
  DAD: 'Đà Nẵng',
  CXR: 'Khánh Hòa',
  PQC: 'Kiên Giang',
  HPH: 'Hải Phòng',
};

export default function FlightsGridView({ onSelectFlight }) {
  const [activeTab, setActiveTab] = useState('ALL');
  const [flights, setFlights] = useState([]);
  const [loading, setLoading] = useState(true);
  const [canScrollLeft, setCanScrollLeft] = useState(false);
  const [canScrollRight, setCanScrollRight] = useState(true);
  const scrollRef = useRef(null);

  // Tải dữ liệu chuyến bay thực tế từ Backend Database (Seed)
  useEffect(() => {
    let isMounted = true;
    setLoading(true);

    const params = {
      pageSize: 20,
    };
    if (activeTab !== 'ALL') {
      params.departureAirport = activeTab;
    }

    flightApi.searchFlights(params)
      .then((data) => {
        if (!isMounted) return;
        const list = Array.isArray(data) ? data : (data?.items || []);
        const formatted = list.map((item, idx) => {
          const fid = item.flightId || item.id || `FLT-${String(idx + 1).padStart(4, '0')}`;
          const depIata = item.departure?.iataCode || item.departureAirport || 'HAN';
          const arrIata = item.arrival?.iataCode || item.arrivalAirport || 'SGN';
          const depTimeRaw = item.departure?.time || item.departureTime || '';
          const arrTimeRaw = item.arrival?.time || item.arrivalTime || '';
          const depTime = depTimeRaw.includes('T') ? depTimeRaw.split('T')[1].substring(0, 5) : (depTimeRaw.substring(0, 5) || '08:00');
          const arrTime = arrTimeRaw.includes('T') ? arrTimeRaw.split('T')[1].substring(0, 5) : (arrTimeRaw.substring(0, 5) || '10:15');
          const airlineCode = (item.airline?.code || item.flightNumber?.substring(0, 2) || 'VN').toUpperCase();
          const price = item.prices?.economy || item.economyPrice || 1200000;

          return {
            ...item,
            id: fid,
            flightId: fid,
            flightNumber: item.flightNumber || `VN${100 + idx}`,
            airline: item.airline?.name || item.airlineName || 'Vietnam Airlines',
            airlineCode,
            from: {
              iata: depIata,
              city: item.departure?.city || CITY_NAME_MAP[depIata] || depIata,
            },
            to: {
              iata: arrIata,
              city: item.arrival?.city || CITY_NAME_MAP[arrIata] || arrIata,
            },
            departureTime: depTime,
            arrivalTime: arrTime,
            duration: '2 giờ 10 phút',
            type: 'Bay thẳng',
            priceEconomy: price,
            economyPrice: price,
            tag: idx === 0 ? 'Phổ biến' : idx % 2 === 0 ? 'Giá tốt' : 'Ưu đãi',
          };
        });
        setFlights(formatted);
      })
      .catch((err) => {
        console.warn('Could not fetch real flights for grid:', err);
        if (isMounted) setFlights([]);
      })
      .finally(() => {
        if (isMounted) setLoading(false);
      });

    return () => {
      isMounted = false;
    };
  }, [activeTab]);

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
  }, [flights]);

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
            {loading ? (
              <div className="flights-loading-state" style={{ padding: '2.5rem', textAlign: 'center', width: '100%', color: '#0b7189' }}>
                <Loader2 size={28} className="animate-spin" style={{ margin: '0 auto 0.5rem' }} />
                <p style={{ fontSize: '0.9rem', color: '#64748b' }}>Đang tải danh sách vé máy bay trực tiếp từ hệ thống...</p>
              </div>
            ) : flights.length > 0 ? (
              flights.map((flight) => (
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
