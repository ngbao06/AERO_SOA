import React, { useState, useEffect, useMemo, useCallback } from 'react';
import { SearchX, AlertTriangle, RefreshCw } from 'lucide-react';
import { useCurrentRoute, navigate } from '../utils/navigation';
import { useSearchStore } from '../stores/useSearchStore';
import { useToastStore } from '../stores/useToastStore';
import { flightApi } from '../api/flightApi';
import { loadAirports } from '../components/search/airportLoader';
import FlightSearchCompactBar from '../components/flights/FlightSearchCompactBar';
import FlightFilterSidebar from '../components/flights/FlightFilterSidebar';
import FlightSearchResultCard from '../components/flights/FlightSearchResultCard';
import FlightPagination from '../components/flights/FlightPagination';
import FlightDateStrip from '../components/flights/FlightDateStrip';
import './FlightSearchPage.css';

const ALL_TIME_SLOTS = ['early', 'morning', 'afternoon', 'evening'];

const extractDepartureHour = (flight) => {
  const raw = flight.departure?.time || flight.departureTime;
  if (!raw) return 8;
  if (/^\d{2}:\d{2}/.test(raw)) {
    return parseInt(raw.slice(0, 2), 10);
  }
  const parsed = new Date(raw);
  return Number.isNaN(parsed.getTime()) ? 8 : parsed.getHours();
};

const computeDurationMinutes = (flight) => {
  if (typeof flight.durationMinutes === 'number' && flight.durationMinutes > 0) {
    return flight.durationMinutes;
  }
  const depRaw = flight.departure?.time || flight.departureTime;
  const arrRaw = flight.arrival?.time || flight.arrivalTime;
  const depMs = depRaw ? Date.parse(depRaw) : NaN;
  const arrMs = arrRaw ? Date.parse(arrRaw) : NaN;
  if (!Number.isNaN(depMs) && !Number.isNaN(arrMs) && arrMs > depMs) {
    return Math.round((arrMs - depMs) / 60000);
  }
  return null;
};

const formatDurationLabel = (mins) => {
  if (!mins || mins <= 0) return null;
  const hours = Math.floor(mins / 60);
  const rem = mins % 60;
  return rem > 0 ? `${hours} giờ ${rem} phút` : `${hours} giờ`;
};

const getAirlineCode = (flight) =>
  (flight.airline?.code || flight.airlineCode || flight.flightNumber?.substring(0, 2) || '').toUpperCase();

const getEconomyPrice = (flight) =>
  Number(flight.prices?.economy ?? flight.basePriceEconomy ?? flight.priceEconomy ?? 0);

const getBusinessPrice = (flight) =>
  Number(flight.prices?.business ?? flight.basePriceBusiness ?? flight.priceBusiness ?? 0);

export default function FlightSearchPage() {
  const { pathname } = useCurrentRoute();
  const showToast = useToastStore((state) => state.showToast);

  const pageMatch = pathname.match(/^\/flights\/search\/(\d+)/);
  const currentPage = pageMatch ? parseInt(pageMatch[1], 10) : 1;

  const fromAirport = useSearchStore((state) => state.fromAirport);
  const toAirport = useSearchStore((state) => state.toAirport);
  const departureDate = useSearchStore((state) => state.departureDate);
  const passengers = useSearchStore((state) => state.passengers);
  const cabinClass = useSearchStore((state) => state.cabinClass);
  const setDepartureDate = useSearchStore((state) => state.setDepartureDate);
  const setSelectedFlight = useSearchStore((state) => state.setSelectedFlight);
  const setCabinClass = useSearchStore((state) => state.setCabinClass);

  const fromIata = fromAirport?.iataCode || 'HAN';
  const toIata = toAirport?.iataCode || 'SGN';
  const totalPassengers = passengers.adults + passengers.children + passengers.infants;

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [airports, setAirports] = useState([]);
  const [allFlights, setAllFlights] = useState([]);
  const [sortOption, setSortOption] = useState('CHEAPEST');

  const [filters, setFilters] = useState({
    airlines: [],
    departureTimeSlots: ALL_TIME_SLOTS,
    maxPrice: 10000000,
    cabinClass: 'ALL',
  });

  useEffect(() => {
    let active = true;
    loadAirports()
      .then((list) => {
        if (active) setAirports(list);
      })
      .catch(() => {
        // Handled by AirportSelectModal / search error handling
      });
    return () => {
      active = false;
    };
  }, []);

  const airportByIata = useMemo(() => {
    const map = {};
    airports.forEach((a) => {
      if (a?.iataCode) {
        map[a.iataCode.toUpperCase()] = a;
      }
    });
    return map;
  }, [airports]);

  const fetchFlights = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const result = await flightApi.searchFlights({
        departureAirport: fromIata,
        arrivalAirport: toIata,
        departureDate,
        passengers: totalPassengers,
        cabinClass,
        pageSize: 100,
      });

      const rawItems = Array.isArray(result) ? result : result?.items || [];
      setAllFlights(rawItems);

      const discoveredAirlines = Array.from(
        new Set(rawItems.map(getAirlineCode).filter(Boolean))
      );
      const maxFlightPrice = rawItems.reduce((acc, f) => {
        const p = Math.max(getEconomyPrice(f), getBusinessPrice(f));
        return p > acc ? p : acc;
      }, 0);
      const computedMax = maxFlightPrice > 0 ? Math.ceil(maxFlightPrice / 100000) * 100000 : 10000000;

      setFilters({
        airlines: discoveredAirlines,
        departureTimeSlots: ALL_TIME_SLOTS,
        maxPrice: computedMax,
        cabinClass: 'ALL',
      });
    } catch (err) {
      const msg = err?.message || 'Không thể tải danh sách chuyến bay. Vui lòng thử lại.';
      setAllFlights([]);
      setError(msg);
      showToast(msg, 'error', 4000);
    } finally {
      setLoading(false);
    }
  }, [fromIata, toIata, departureDate, totalPassengers, cabinClass, showToast]);

  useEffect(() => {
    fetchFlights();
  }, [fetchFlights]);

  const enrichedFlights = useMemo(() => {
    return allFlights.map((flight) => {
      const depCode = (flight.departure?.iataCode || fromIata).toUpperCase();
      const arrCode = (flight.arrival?.iataCode || toIata).toUpperCase();
      const depAirportInfo = airportByIata[depCode];
      const arrAirportInfo = airportByIata[arrCode];
      const mins = computeDurationMinutes(flight);
      const durationLabel = formatDurationLabel(mins);

      return {
        ...flight,
        durationMinutes: mins ?? flight.durationMinutes ?? null,
        duration: flight.duration || durationLabel || undefined,
        departure: {
          ...flight.departure,
          iataCode: depCode,
          city: flight.departure?.city || depAirportInfo?.city || (depCode === fromIata ? fromAirport?.city : '') || '',
          airportName: flight.departure?.airportName || depAirportInfo?.name || '',
        },
        arrival: {
          ...flight.arrival,
          iataCode: arrCode,
          city: flight.arrival?.city || arrAirportInfo?.city || (arrCode === toIata ? toAirport?.city : '') || '',
          airportName: flight.arrival?.airportName || arrAirportInfo?.name || '',
        },
      };
    });
  }, [allFlights, airportByIata, fromIata, toIata, fromAirport, toAirport]);

  const { availableAirlines, airlineNames, airlineCounts, minPriceLimit, maxPriceLimit, lowestEconomyPrice } =
    useMemo(() => {
      const counts = {};
      const names = {};
      const codes = [];
      let minP = Infinity;
      let maxP = 0;

      enrichedFlights.forEach((f) => {
        const code = getAirlineCode(f);
        if (code) {
          if (counts[code] === undefined) {
            counts[code] = 0;
            codes.push(code);
          }
          counts[code] += 1;
          if (!names[code]) {
            names[code] = f.airline?.name || code;
          }
        }
        const eco = getEconomyPrice(f);
        const bus = getBusinessPrice(f);
        if (eco > 0 && eco < minP) minP = eco;
        if (eco > maxP) maxP = eco;
        if (bus > maxP) maxP = bus;
      });

      const minLimit = Number.isFinite(minP) ? Math.floor(minP / 100000) * 100000 : 500000;
      const maxLimit = maxP > 0 ? Math.ceil(maxP / 100000) * 100000 : 10000000;

      return {
        availableAirlines: codes,
        airlineNames: names,
        airlineCounts: counts,
        minPriceLimit: minLimit,
        maxPriceLimit: Math.max(minLimit, maxLimit),
        lowestEconomyPrice: Number.isFinite(minP) ? minP : null,
      };
    }, [enrichedFlights]);

  const filteredFlights = useMemo(() => {
    return enrichedFlights.filter((flight) => {
      const code = getAirlineCode(flight);

      if (!filters.airlines || filters.airlines.length === 0) {
        return false;
      }
      if (code && !filters.airlines.includes(code)) {
        return false;
      }

      const hour = extractDepartureHour(flight);
      const isSlotMatch = (filters.departureTimeSlots || []).some((slot) => {
        if (slot === 'early') return hour >= 0 && hour < 6;
        if (slot === 'morning') return hour >= 6 && hour < 12;
        if (slot === 'afternoon') return hour >= 12 && hour < 18;
        if (slot === 'evening') return hour >= 18 && hour < 24;
        return true;
      });
      if (!isSlotMatch) return false;

      const ecoPrice = getEconomyPrice(flight);
      if (filters.maxPrice && ecoPrice > 0 && ecoPrice > filters.maxPrice) {
        return false;
      }

      if (filters.cabinClass === 'ECONOMY' && ecoPrice <= 0) {
        return false;
      }
      if (filters.cabinClass === 'BUSINESS' && getBusinessPrice(flight) <= 0) {
        return false;
      }

      return true;
    });
  }, [enrichedFlights, filters]);

  const sortedFlights = useMemo(() => {
    const list = [...filteredFlights];
    if (sortOption === 'CHEAPEST') {
      list.sort((a, b) => getEconomyPrice(a) - getEconomyPrice(b));
    } else if (sortOption === 'EARLIEST') {
      list.sort((a, b) => {
        const tA = a.departure?.time || a.departureTime || '';
        const tB = b.departure?.time || b.departureTime || '';
        return tA.localeCompare(tB);
      });
    } else if (sortOption === 'FASTEST') {
      list.sort((a, b) => (a.durationMinutes || 9999) - (b.durationMinutes || 9999));
    }
    return list;
  }, [filteredFlights, sortOption]);

  const PAGE_SIZE = 5;
  const totalItems = sortedFlights.length;
  const totalPages = Math.max(1, Math.ceil(totalItems / PAGE_SIZE));
  const safeCurrentPage = Math.min(Math.max(1, currentPage), totalPages);

  const paginatedFlights = useMemo(() => {
    const start = (safeCurrentPage - 1) * PAGE_SIZE;
    return sortedFlights.slice(start, start + PAGE_SIZE);
  }, [sortedFlights, safeCurrentPage]);

  const handlePageChange = (newPage) => {
    navigate(`/flights/search/${newPage}`);
    window.scrollTo({ top: 120, behavior: 'smooth' });
  };

  const handleSelectDate = (newDate) => {
    setDepartureDate(newDate);
    navigate('/flights/search/1');
  };

  const handleSelectCabin = (flight, selectedCabin) => {
    setSelectedFlight(flight);
    setCabinClass(selectedCabin);
    navigate('/booking/passengers');
  };

  const handleResetFilters = () => {
    setFilters({
      airlines: availableAirlines,
      departureTimeSlots: ALL_TIME_SLOTS,
      maxPrice: maxPriceLimit,
      cabinClass: 'ALL',
    });
  };

  const airportFromName = fromAirport?.city || airportByIata[fromIata]?.city || fromIata;
  const airportToName = toAirport?.city || airportByIata[toIata]?.city || toIata;

  return (
    <div className="flight-search-page-wrapper">
      <FlightSearchCompactBar onSearch={fetchFlights} />

      <div className="flight-search-container">
        <div className="search-results-hero-strip">
          <div className="search-results-heading">
            <h1>
              {airportFromName} ({fromIata}) ➔ {airportToName} ({toIata})
            </h1>
            <p>
              Ngày khởi hành: <strong>{departureDate}</strong> • {totalPassengers} hành khách
            </p>
          </div>
        </div>

        <div className="search-results-layout-grid">
          <FlightFilterSidebar
            filters={filters}
            onChangeFilters={setFilters}
            onResetFilters={handleResetFilters}
            availableAirlines={availableAirlines}
            airlineNames={airlineNames}
            airlineCounts={airlineCounts}
            maxPriceLimit={maxPriceLimit}
            minPriceLimit={minPriceLimit}
          />

          <main className="results-stream-column">
            <div className="results-sort-bar">
              <div className="results-count-text">
                Tìm thấy <strong>{totalItems}</strong> chuyến bay
              </div>
              <div className="sort-options-tabs">
                <button
                  type="button"
                  className={`sort-tab-btn ${sortOption === 'CHEAPEST' ? 'active' : ''}`}
                  onClick={() => setSortOption('CHEAPEST')}
                >
                  Giá thấp nhất
                </button>
                <button
                  type="button"
                  className={`sort-tab-btn ${sortOption === 'EARLIEST' ? 'active' : ''}`}
                  onClick={() => setSortOption('EARLIEST')}
                >
                  Cất cánh sớm nhất
                </button>
                <button
                  type="button"
                  className={`sort-tab-btn ${sortOption === 'FASTEST' ? 'active' : ''}`}
                  onClick={() => setSortOption('FASTEST')}
                >
                  Bay nhanh nhất
                </button>
              </div>
            </div>

            {loading && (
              <div className="flight-cards-vertical-list">
                {[1, 2, 3].map((idx) => (
                  <div key={idx} className="skeleton-card">
                    <div className="skeleton-shimmer" style={{ height: '24px', width: '35%' }} />
                    <div className="skeleton-shimmer" style={{ height: '60px', width: '100%' }} />
                    <div className="skeleton-shimmer" style={{ height: '36px', width: '50%', alignSelf: 'flex-end' }} />
                  </div>
                ))}
              </div>
            )}

            {!loading && error && (
              <div className="results-empty-card results-error-card" role="alert">
                <div className="empty-state-icon-circle error-icon-circle">
                  <AlertTriangle size={32} />
                </div>
                <h3 className="empty-state-title">Không thể tải danh sách chuyến bay</h3>
                <p className="empty-state-desc">
                  {error}
                </p>
                <button
                  type="button"
                  className="btn-empty-reset"
                  onClick={fetchFlights}
                >
                  <RefreshCw size={15} />
                  <span>Thử lại</span>
                </button>
              </div>
            )}

            {!loading && !error && totalItems === 0 && (
              <div className="results-empty-card">
                <div className="empty-state-icon-circle">
                  <SearchX size={32} />
                </div>
                <h3 className="empty-state-title">
                  {enrichedFlights.length === 0
                    ? 'Không có chuyến bay nào cho hành trình này'
                    : 'Không tìm thấy chuyến bay phù hợp bộ lọc'}
                </h3>
                <p className="empty-state-desc">
                  {enrichedFlights.length === 0 ? (
                    <>
                      Hiện chưa có chuyến bay mở bán từ <strong>{airportFromName} ({fromIata})</strong> đến{' '}
                      <strong>{airportToName} ({toIata})</strong> vào ngày <strong>{departureDate}</strong>. Vui lòng thử chọn ngày khởi hành khác.
                    </>
                  ) : (
                    <>
                      Không có chuyến bay nào khớp với bộ lọc hiện tại cho hành trình{' '}
                      <strong>{airportFromName} ({fromIata}) ➔ {airportToName} ({toIata})</strong>. Bạn có thể đặt lại bộ lọc để xem toàn bộ chuyến bay.
                    </>
                  )}
                </p>
                {enrichedFlights.length > 0 ? (
                  <button
                    type="button"
                    className="btn-empty-reset"
                    onClick={handleResetFilters}
                  >
                    Đặt lại toàn bộ lọc
                  </button>
                ) : (
                  <button
                    type="button"
                    className="btn-empty-reset"
                    onClick={fetchFlights}
                  >
                    <RefreshCw size={15} />
                    <span>Tải lại chuyến bay</span>
                  </button>
                )}
              </div>
            )}

            {!loading && !error && totalItems > 0 && (
              <div className="flight-cards-vertical-list">
                {paginatedFlights.map((flight) => (
                  <FlightSearchResultCard
                    key={flight.id || flight.flightNumber}
                    flight={flight}
                    preferredCabin={filters.cabinClass}
                    onSelectCabin={handleSelectCabin}
                  />
                ))}
              </div>
            )}

            {!loading && !error && totalPages > 1 && (
              <FlightPagination
                currentPage={safeCurrentPage}
                totalPages={totalPages}
                totalItems={totalItems}
                onPageChange={handlePageChange}
              />
            )}
          </main>

          <div className="date-strip-right-col">
            <FlightDateStrip
              selectedDate={departureDate}
              onSelectDate={handleSelectDate}
              lowestPrice={lowestEconomyPrice}
            />
          </div>
        </div>
      </div>
    </div>
  );
}
