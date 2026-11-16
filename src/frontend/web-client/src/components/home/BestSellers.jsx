import React, { useCallback, useEffect, useState } from 'react';
import { AlertCircle, ArrowUpRight, Compass, MapPin, RefreshCw } from 'lucide-react';
import { flightApi } from '../../api/flightApi';
import { useSearchStore } from '../../stores/useSearchStore';
import { useToastStore } from '../../stores/useToastStore';
import { navigate } from '../../utils/navigation';
import './BestSellers.css';

const DESTINATION_IMAGE_BY_IATA = {
  DAD: '/assets/danang_best_seller.jpg',
  PQC: '/assets/phuquoc_bestseller.jpg',
  CXR: '/assets/nhatrang_best_seller.jpg',
  BMV: '/assets/bmt_best_seller.jpg',
  HAN: '/assets/hero-banner.jpg',
  SGN: '/assets/hero-banner.jpg',
};

const PREFERRED_HUB_ORDER = ['HAN', 'DAD', 'PQC', 'CXR', 'SGN', 'BMV', 'DLI', 'HUI'];

const getUpcomingDate = (daysAhead) => {
  const date = new Date();
  date.setDate(date.getDate() + daysAhead);
  return date.toISOString().split('T')[0];
};

export default function BestSellers({ onSelectDestination }) {
  const [destinations, setDestinations] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const setToAirport = useSearchStore((state) => state.setToAirport);
  const fromAirport = useSearchStore((state) => state.fromAirport);
  const showToast = useToastStore((state) => state.showToast);

  const loadDestinations = useCallback(async ({ notifyOnError = false } = {}) => {
    setLoading(true);
    setError(null);
    try {
      const airports = await flightApi.getAirports({ status: 'ACTIVE', pageSize: 50 });
      const activeAirports = (Array.isArray(airports) ? airports : []).filter(
        (ap) => ap && ap.iataCode && ap.status === 'ACTIVE'
      );

      if (activeAirports.length === 0) {
        setDestinations([]);
        return;
      }

      const sortedAirports = [...activeAirports].sort((a, b) => {
        const idxA = PREFERRED_HUB_ORDER.indexOf(a.iataCode);
        const idxB = PREFERRED_HUB_ORDER.indexOf(b.iataCode);
        const rankA = idxA === -1 ? 999 : idxA;
        const rankB = idxB === -1 ? 999 : idxB;
        return rankA - rankB;
      });

      const originCode = fromAirport?.iataCode || 'SGN';
      const selected = sortedAirports
        .filter((ap) => ap.iataCode !== originCode)
        .slice(0, 4);
      const topAirports = selected.length > 0 ? selected : sortedAirports.slice(0, 4);

      const dateOffsets = [1, 2, 3];
      const offerResults = await Promise.allSettled(
        topAirports.map((ap) => {
          const depCode = ap.iataCode === originCode ? (ap.iataCode === 'HAN' ? 'SGN' : 'HAN') : originCode;
          return Promise.allSettled(
            dateOffsets.map((days) =>
              flightApi.searchFlights({
                departureAirport: depCode,
                arrivalAirport: ap.iataCode,
                departureDate: getUpcomingDate(days),
                page: 1,
                pageSize: 5,
              })
            )
          );
        })
      );

      const mapped = topAirports.map((airport, index) => {
        const routeSettle = offerResults[index];
        let minEconomyPrice = null;
        let flightCount = 0;

        if (routeSettle?.status === 'fulfilled' && Array.isArray(routeSettle.value)) {
          routeSettle.value.forEach((dayRes) => {
            if (dayRes.status !== 'fulfilled') return;
            const items = Array.isArray(dayRes.value) ? dayRes.value : dayRes.value?.items || [];
            flightCount += items.length;
            items.forEach((f) => {
              const price = Number(f.prices?.economy ?? f.basePriceEconomy);
              if (Number.isFinite(price) && price > 0) {
                if (minEconomyPrice === null || price < minEconomyPrice) {
                  minEconomyPrice = price;
                }
              }
            });
          });
        }

        return {
          id: airport.id || airport.iataCode,
          airport,
          city: airport.city || airport.iataCode,
          airportName: airport.name,
          iataCode: airport.iataCode,
          country: airport.country || 'Việt Nam',
          image: DESTINATION_IMAGE_BY_IATA[airport.iataCode] || null,
          minPrice: minEconomyPrice,
          flightCount,
        };
      });

      setDestinations(mapped);
    } catch (err) {
      const msg = err?.message || 'Không thể tải danh sách điểm đến từ hệ thống.';
      setDestinations([]);
      setError(msg);
      if (notifyOnError) {
        showToast(msg, 'error', 3000);
      }
    } finally {
      setLoading(false);
    }
  }, [fromAirport?.iataCode, showToast]);

  useEffect(() => {
    loadDestinations();
  }, [loadDestinations]);

  const handleDestinationClick = (item) => {
    if (onSelectDestination) {
      onSelectDestination(item.airport);
      return;
    }
    setToAirport(item.airport);
    navigate('/flights/search/1');
  };

  return (
    <section className="bestsellers-section">
      <div className="container">
        <div className="section-header">
          <div className="section-badge">
            <Compass size={14} />
            <span>Mạng Bay AERO</span>
          </div>
          <h2 className="section-title">Điểm Đến Đang Khai Thác</h2>
          <p className="section-subtitle">
            Chọn điểm đến từ danh mục sân bay đang hoạt động để tìm chuyến bay phù hợp
          </p>
        </div>

        {loading && (
          <div className="bestsellers-grid" aria-busy="true">
            {[1, 2, 3, 4].map((idx) => (
              <div key={idx} className="destination-card destination-skeleton" />
            ))}
          </div>
        )}

        {!loading && error && (
          <div className="bestsellers-state-box error" role="alert">
            <AlertCircle size={22} />
            <p>{error}</p>
            <button
              type="button"
              className="btn btn-primary"
              onClick={() => loadDestinations({ notifyOnError: true })}
            >
              <RefreshCw size={15} />
              <span>Thử lại</span>
            </button>
          </div>
        )}

        {!loading && !error && destinations.length === 0 && (
          <div className="bestsellers-state-box">
            <MapPin size={22} />
            <p>Hiện chưa có điểm đến nào khả dụng trong danh mục sân bay.</p>
            <button
              type="button"
              className="btn btn-outline"
              onClick={() => loadDestinations({ notifyOnError: true })}
            >
              <RefreshCw size={15} />
              <span>Tải lại</span>
            </button>
          </div>
        )}

        {!loading && !error && destinations.length > 0 && (
          <div className="bestsellers-grid">
            {destinations.map((item) => (
              <button
                key={item.id}
                type="button"
                className="destination-card"
                onClick={() => handleDestinationClick(item)}
              >
                <div className="dest-image-wrap">
                  {item.image ? (
                    <img src={item.image} alt={item.city} className="dest-img" loading="lazy" />
                  ) : (
                    <div className="dest-img-fallback" aria-hidden="true">
                      <span>{item.iataCode}</span>
                    </div>
                  )}
                  <span className="dest-badge">{item.iataCode} · {item.country}</span>
                </div>

                <div className="dest-overlay-content">
                  <div className="dest-meta-top">
                    <span className="dest-flight-count">
                      {item.flightCount > 0
                        ? `${item.flightCount} chuyến sắp khởi hành`
                        : 'Đang mở tìm kiếm'}
                    </span>
                  </div>
                  <h3 className="dest-city-title">{item.city}</h3>
                  <p className="dest-desc-text">{item.airportName}</p>
                  <div className="dest-price-row">
                    <div>
                      <span className="dest-price-label">
                        {item.minPrice ? 'Giá vé tham khảo từ' : 'Khám phá lịch bay'}
                      </span>
                      <p className="dest-price-num">
                        {item.minPrice
                          ? `${item.minPrice.toLocaleString('vi-VN')} ₫`
                          : `Tìm vé đến ${item.iataCode}`}
                      </p>
                    </div>
                    <span className="dest-explore-btn" aria-hidden="true">
                      <ArrowUpRight size={18} />
                    </span>
                  </div>
                </div>
              </button>
            ))}
          </div>
        )}
      </div>
    </section>
  );
}
