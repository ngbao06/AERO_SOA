import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AlertCircle, ArrowRight, ChevronLeft, ChevronRight, Plane, RefreshCw, Zap } from 'lucide-react';
import { flightApi } from '../../api/flightApi';
import { useToastStore } from '../../stores/useToastStore';
import { navigate } from '../../utils/navigation';
import './FlightsGridView.css';

const getUpcomingDate = (daysAhead) => {
  const date = new Date();
  date.setDate(date.getDate() + daysAhead);
  return date.toISOString().split('T')[0];
};

const POPULAR_ROUTE_QUERIES = [
  { departureAirport: 'HAN', arrivalAirport: 'SGN', daysAhead: 1 },
  { departureAirport: 'HAN', arrivalAirport: 'SGN', daysAhead: 2 },
  { departureAirport: 'SGN', arrivalAirport: 'HAN', daysAhead: 2 },
  { departureAirport: 'SGN', arrivalAirport: 'DAD', daysAhead: 3 },
  { departureAirport: 'HAN', arrivalAirport: 'DAD', daysAhead: 2 },
  { departureAirport: 'DAD', arrivalAirport: 'SGN', daysAhead: 2 },
];

const formatTimeHm = (isoOrTime) => {
  if (!isoOrTime) return '--:--';
  const parsed = new Date(isoOrTime);
  if (!Number.isNaN(parsed.getTime()) && String(isoOrTime).includes('T')) {
    return new Intl.DateTimeFormat('vi-VN', {
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    }).format(parsed);
  }
  return String(isoOrTime).slice(0, 5);
};

const formatDateShort = (isoString) => {
  if (!isoString) return '';
  const parsed = new Date(isoString);
  if (Number.isNaN(parsed.getTime())) return '';
  return new Intl.DateTimeFormat('vi-VN', { day: '2-digit', month: '2-digit' }).format(parsed);
};

const computeDurationText = (depIso, arrIso) => {
  if (!depIso || !arrIso) return 'Bay thẳng';
  const start = new Date(depIso).getTime();
  const end = new Date(arrIso).getTime();
  if (Number.isNaN(start) || Number.isNaN(end) || end <= start) return 'Bay thẳng';
  const diffMins = Math.round((end - start) / 60000);
  const hours = Math.floor(diffMins / 60);
  const mins = diffMins % 60;
  return `${hours} giờ ${String(mins).padStart(2, '0')} phút`;
};

const normalizeDealFlight = (raw, airportByCode, airportById) => {
  const depCode = raw.departure?.iataCode || 'HAN';
  const arrCode = raw.arrival?.iataCode || 'SGN';
  const depAirport = airportByCode[depCode] || airportById[raw.departure?.airportId] || null;
  const arrAirport = airportByCode[arrCode] || airportById[raw.arrival?.airportId] || null;

  const rawDepIso = raw.departure?.time || raw.departureTime || '';
  const rawArrIso = raw.arrival?.time || raw.arrivalTime || '';
  const depDate = rawDepIso.includes('T') ? rawDepIso.split('T')[0] : '';

  const airlineCode = (raw.airline?.code || raw.flightNumber?.slice(0, 2) || 'VN').toUpperCase();
  const airlineName = raw.airline?.name || airlineCode;
  const economyPrice = Number(raw.prices?.economy ?? raw.basePriceEconomy ?? 0);
  const businessPrice = Number(raw.prices?.business ?? raw.basePriceBusiness ?? 0);

  return {
    id: raw.id,
    flightNumber: raw.flightNumber,
    airlineCode,
    airlineName,
    airline: {
      id: raw.airline?.id,
      code: airlineCode,
      name: airlineName,
    },
    status: raw.status || 'SCHEDULED',
    departure: {
      airportId: raw.departure?.airportId || depAirport?.id,
      iataCode: depCode,
      city: depAirport?.city || depCode,
      name: depAirport?.name || depCode,
      time: formatTimeHm(rawDepIso),
      isoTime: rawDepIso,
    },
    arrival: {
      airportId: raw.arrival?.airportId || arrAirport?.id,
      iataCode: arrCode,
      city: arrAirport?.city || arrCode,
      name: arrAirport?.name || arrCode,
      time: formatTimeHm(rawArrIso),
      isoTime: rawArrIso,
    },
    departureAirportObj: depAirport,
    arrivalAirportObj: arrAirport,
    departureDate: depDate,
    dateLabel: formatDateShort(rawDepIso),
    duration: computeDurationText(rawDepIso, rawArrIso),
    prices: {
      economy: economyPrice,
      business: businessPrice,
    },
    priceEconomy: economyPrice,
  };
};

export default function FlightsGridView({ onSelectFlight }) {
  const [activeTab, setActiveTab] = useState('ALL');
  const [flights, setFlights] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [canScrollLeft, setCanScrollLeft] = useState(false);
  const [canScrollRight, setCanScrollRight] = useState(false);
  const scrollRef = useRef(null);
  const showToast = useToastStore((state) => state.showToast);

  const loadFlights = useCallback(async ({ notifyOnError = false } = {}) => {
    setLoading(true);
    setError(null);
    try {
      const airportsPromise = flightApi.getAirports({ status: 'ACTIVE', pageSize: 100 });
      const searchPromises = POPULAR_ROUTE_QUERIES.map((route) =>
        flightApi.searchFlights({
          departureAirport: route.departureAirport,
          arrivalAirport: route.arrivalAirport,
          departureDate: getUpcomingDate(route.daysAhead),
          page: 1,
          pageSize: 10,
        })
      );

      const [airportsResult, ...routeResults] = await Promise.allSettled([
        airportsPromise,
        ...searchPromises,
      ]);

      const airportList = airportsResult.status === 'fulfilled' ? airportsResult.value || [] : [];
      const airportByCode = {};
      const airportById = {};
      airportList.forEach((ap) => {
        if (ap?.iataCode) airportByCode[ap.iataCode] = ap;
        if (ap?.id) airportById[ap.id] = ap;
      });

      const fulfilledRoutes = routeResults.filter((r) => r.status === 'fulfilled');
      if (fulfilledRoutes.length === 0) {
        const firstRejected = routeResults.find((r) => r.status === 'rejected');
        throw firstRejected?.reason || new Error('Không thể kết nối đến dịch vụ chuyến bay.');
      }

      const uniqueMap = new Map();
      fulfilledRoutes.forEach((res) => {
        const payload = res.value;
        const items = Array.isArray(payload) ? payload : payload?.items || [];
        items.forEach((item) => {
          if (item?.id && !uniqueMap.has(item.id)) {
            uniqueMap.set(item.id, normalizeDealFlight(item, airportByCode, airportById));
          }
        });
      });

      const normalizedList = Array.from(uniqueMap.values()).sort(
        (a, b) => (a.prices?.economy || 0) - (b.prices?.economy || 0)
      );
      setFlights(normalizedList);
    } catch (err) {
      const msg = err?.message || 'Không thể tải danh sách chuyến bay hiện hành.';
      setFlights([]);
      setError(msg);
      if (notifyOnError) {
        showToast(msg, 'error', 3000);
      }
    } finally {
      setLoading(false);
    }
  }, [showToast]);

  useEffect(() => {
    loadFlights();
  }, [loadFlights]);

  const filteredFlights = useMemo(() => {
    return flights.filter((flight) => {
      if (activeTab === 'ALL') return true;
      return flight.departure.iataCode === activeTab;
    });
  }, [flights, activeTab]);

  const checkScrollState = useCallback(() => {
    if (scrollRef.current) {
      const { scrollLeft, scrollWidth, clientWidth } = scrollRef.current;
      setCanScrollLeft(scrollLeft > 5);
      setCanScrollRight(scrollLeft < scrollWidth - clientWidth - 5);
    }
  }, []);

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
    return undefined;
  }, [filteredFlights, checkScrollState]);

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
        <div className="section-header-flex">
          <div className="section-header-left">
            <div className="section-badge">
              <Zap size={14} />
              <span>Cập nhật thời gian thực</span>
            </div>
            <h2 className="section-title">Chuyến Bay Mở Bán Nổi Bật</h2>
            <p className="section-subtitle">
              Dữ liệu lịch bay và giá vé trực tiếp từ Flight Catalog Service cho các chặng nội địa phổ biến
            </p>
          </div>

          <div className="section-header-actions">
            <div className="flight-filter-tabs">
              {[
                { id: 'ALL', label: 'Tất cả' },
                { id: 'HAN', label: 'Từ Hà Nội' },
                { id: 'SGN', label: 'Từ TP.HCM' },
                { id: 'DAD', label: 'Từ Đà Nẵng' },
              ].map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  className={`filter-tab-btn ${activeTab === tab.id ? 'active' : ''}`}
                  onClick={() => handleTabChange(tab.id)}
                >
                  {tab.label}
                </button>
              ))}
            </div>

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

        <div className="flights-scroll-container">
          <div className="flights-cards-track" ref={scrollRef}>
            {loading && [1, 2, 3].map((idx) => (
              <div key={idx} className="flight-deal-card flight-deal-skeleton" aria-busy="true">
                <div className="flight-skel-line short" />
                <div className="flight-skel-line full" />
                <div className="flight-skel-line medium" />
              </div>
            ))}

            {!loading && error && (
              <div className="flights-empty-state flights-error-state" role="alert">
                <AlertCircle size={22} />
                <p>{error}</p>
                <button
                  type="button"
                  className="btn btn-primary"
                  onClick={() => loadFlights({ notifyOnError: true })}
                >
                  <RefreshCw size={15} />
                  <span>Thử lại</span>
                </button>
              </div>
            )}

            {!loading && !error && filteredFlights.length > 0 && filteredFlights.map((flight) => {
              const badgeKey = flight.airlineCode.toLowerCase();
              const badgeClass = ['vn', 'vj', 'qh'].includes(badgeKey) ? `badge-${badgeKey}` : 'badge-default';
              return (
                <div key={flight.id} className="flight-deal-card">
                  <div className="flight-card-top">
                    <div className="flight-airline-info">
                      <span className={`airline-code-badge ${badgeClass}`}>
                        {flight.airlineCode}
                      </span>
                      <div className="flight-airline-meta">
                        <span className="airline-name-text">{flight.airlineName}</span>
                        <span className="flight-number-text">
                          {flight.flightNumber}{flight.dateLabel ? ` · ${flight.dateLabel}` : ''}
                        </span>
                      </div>
                    </div>
                    <span className="flight-tag-pill">
                      {flight.status === 'DELAYED' ? 'Chậm giờ' : 'Đang mở bán'}
                    </span>
                  </div>

                  <div className="flight-route-info">
                    <div className="route-stop route-origin">
                      <span className="stop-time">{flight.departure.time}</span>
                      <span className="stop-city" title={flight.departure.city}>{flight.departure.city}</span>
                      <span className="stop-iata">{flight.departure.iataCode}</span>
                    </div>

                    <div className="route-flight-path">
                      <span className="path-duration">{flight.duration}</span>
                      <div className="path-line">
                        <span className="path-dot start" />
                        <span className="path-track" />
                        <Plane size={14} className="path-plane-icon" />
                        <span className="path-dot end" />
                      </div>
                      <span className="path-type">Bay thẳng</span>
                    </div>

                    <div className="route-stop route-destination text-right">
                      <span className="stop-time">{flight.arrival.time}</span>
                      <span className="stop-city" title={flight.arrival.city}>{flight.arrival.city}</span>
                      <span className="stop-iata">{flight.arrival.iataCode}</span>
                    </div>
                  </div>

                  <div className="flight-card-bottom">
                    <div className="price-group">
                      <span className="price-label">Giá phổ thông từ</span>
                      <span className="price-value">
                        {flight.priceEconomy > 0
                          ? <>{flight.priceEconomy.toLocaleString('vi-VN')} <small>₫</small></>
                          : 'Liên hệ'}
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
              );
            })}

            {!loading && !error && filteredFlights.length === 0 && (
              <div className="flights-empty-state">
                <p>
                  {flights.length > 0
                    ? 'Không có chuyến bay mở bán từ điểm đi đã chọn trong các ngày sắp tới.'
                    : 'Hiện chưa có chuyến bay khả dụng cho các chặng phổ biến trong 3 ngày tới.'}
                </p>
                <div className="flights-empty-actions">
                  {flights.length > 0 && activeTab !== 'ALL' && (
                    <button
                      type="button"
                      className="btn btn-outline"
                      onClick={() => handleTabChange('ALL')}
                    >
                      Xem tất cả chặng bay
                    </button>
                  )}
                  <button
                    type="button"
                    className="btn btn-primary"
                    onClick={() => navigate('/flights/search/1')}
                  >
                    Tìm chuyến bay theo ngày khác
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}
