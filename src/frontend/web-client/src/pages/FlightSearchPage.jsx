import React, { useState, useEffect, useMemo, useCallback } from 'react';
import { SearchX } from 'lucide-react';
import { useCurrentRoute, navigate } from '../utils/navigation';
import { useSearchStore } from '../stores/useSearchStore';
import { flightApi } from '../api/flightApi';
import FlightSearchCompactBar from '../components/flights/FlightSearchCompactBar';
import FlightFilterSidebar from '../components/flights/FlightFilterSidebar';
import FlightSearchResultCard from '../components/flights/FlightSearchResultCard';
import FlightPagination from '../components/flights/FlightPagination';
import FlightDateStrip from '../components/flights/FlightDateStrip';
import './FlightSearchPage.css';

// Helper sinh dữ liệu chuyến bay giả lập phong phú theo chặng bay
const generateMockFlightsForRoute = (fromIata, toIata) => {
  const airportFrom = { iataCode: fromIata || 'HAN', city: fromIata === 'SGN' ? 'TP. Hồ Chí Minh' : 'Hà Nội' };
  const airportTo = { iataCode: toIata || 'SGN', city: toIata === 'HAN' ? 'Hà Nội' : 'TP. Hồ Chí Minh' };

  return [
    {
      id: 'flight-vn-01',
      flightNumber: 'VN123',
      airline: { code: 'VN', name: 'Vietnam Airlines' },
      departure: { iataCode: airportFrom.iataCode, city: airportFrom.city, time: '06:00' },
      arrival: { iataCode: airportTo.iataCode, city: airportTo.city, time: '08:15' },
      duration: '2 giờ 15 phút',
      durationMinutes: 135,
      status: 'SCHEDULED',
      prices: { economy: 1250000, business: 3500000 },
    },
    {
      id: 'flight-vj-01',
      flightNumber: 'VJ130',
      airline: { code: 'VJ', name: 'Vietjet Air' },
      departure: { iataCode: airportFrom.iataCode, city: airportFrom.city, time: '07:30' },
      arrival: { iataCode: airportTo.iataCode, city: airportTo.city, time: '09:40' },
      duration: '2 giờ 10 phút',
      durationMinutes: 130,
      status: 'SCHEDULED',
      prices: { economy: 1100000, business: 3100000 },
    },
    {
      id: 'flight-qh-01',
      flightNumber: 'QH201',
      airline: { code: 'QH', name: 'Bamboo Airways' },
      departure: { iataCode: airportFrom.iataCode, city: airportFrom.city, time: '09:15' },
      arrival: { iataCode: airportTo.iataCode, city: airportTo.city, time: '11:25' },
      duration: '2 giờ 10 phút',
      durationMinutes: 130,
      status: 'SCHEDULED',
      prices: { economy: 1320000, business: 3600000 },
    },
    {
      id: 'flight-vn-02',
      flightNumber: 'VN125',
      airline: { code: 'VN', name: 'Vietnam Airlines' },
      departure: { iataCode: airportFrom.iataCode, city: airportFrom.city, time: '11:45' },
      arrival: { iataCode: airportTo.iataCode, city: airportTo.city, time: '14:00' },
      duration: '2 giờ 15 phút',
      durationMinutes: 135,
      status: 'SCHEDULED',
      prices: { economy: 1450000, business: 3800000 },
    },
    {
      id: 'flight-vj-02',
      flightNumber: 'VJ138',
      airline: { code: 'VJ', name: 'Vietjet Air' },
      departure: { iataCode: airportFrom.iataCode, city: airportFrom.city, time: '13:20' },
      arrival: { iataCode: airportTo.iataCode, city: airportTo.city, time: '15:35' },
      duration: '2 giờ 15 phút',
      durationMinutes: 135,
      status: 'SCHEDULED',
      prices: { economy: 980000, business: 2950000 },
    },
    {
      id: 'flight-qh-02',
      flightNumber: 'QH205',
      airline: { code: 'QH', name: 'Bamboo Airways' },
      departure: { iataCode: airportFrom.iataCode, city: airportFrom.city, time: '15:30' },
      arrival: { iataCode: airportTo.iataCode, city: airportTo.city, time: '17:40' },
      duration: '2 giờ 10 phút',
      durationMinutes: 130,
      status: 'SCHEDULED',
      prices: { economy: 1390000, business: 3700000 },
    },
    {
      id: 'flight-vn-03',
      flightNumber: 'VN129',
      airline: { code: 'VN', name: 'Vietnam Airlines' },
      departure: { iataCode: airportFrom.iataCode, city: airportFrom.city, time: '18:10' },
      arrival: { iataCode: airportTo.iataCode, city: airportTo.city, time: '20:25' },
      duration: '2 giờ 15 phút',
      durationMinutes: 135,
      status: 'SCHEDULED',
      prices: { economy: 1550000, business: 3950000 },
    },
    {
      id: 'flight-vj-03',
      flightNumber: 'VJ142',
      airline: { code: 'VJ', name: 'Vietjet Air' },
      departure: { iataCode: airportFrom.iataCode, city: airportFrom.city, time: '20:45' },
      arrival: { iataCode: airportTo.iataCode, city: airportTo.city, time: '22:55' },
      duration: '2 giờ 10 phút',
      durationMinutes: 130,
      status: 'SCHEDULED',
      prices: { economy: 1050000, business: 3100000 },
    },
    {
      id: 'flight-qh-03',
      flightNumber: 'QH209',
      airline: { code: 'QH', name: 'Bamboo Airways' },
      departure: { iataCode: airportFrom.iataCode, city: airportFrom.city, time: '22:00' },
      arrival: { iataCode: airportTo.iataCode, city: airportTo.city, time: '00:10' },
      duration: '2 giờ 10 phút',
      durationMinutes: 130,
      status: 'SCHEDULED',
      prices: { economy: 1220000, business: 3400000 },
    },
  ];
};

export default function FlightSearchPage() {
  const { pathname } = useCurrentRoute();

  // 1. Phân giải trang hiện tại từ pathname thuần túy: /flights/search/{pageNumber} (KHÔNG dùng query params)
  const pageMatch = pathname.match(/^\/flights\/search\/(\d+)/);
  const currentPage = pageMatch ? parseInt(pageMatch[1], 10) : 1;

  // 2. Dữ liệu tìm kiếm được lấy 100% từ Zustand Search Store (Zero Query Parameters)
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

  // 3. States cho dữ liệu & tải trang
  const [loading, setLoading] = useState(true);
  const [allFlights, setAllFlights] = useState([]);
  const [sortOption, setSortOption] = useState('CHEAPEST'); // 'CHEAPEST' | 'EARLIEST' | 'FASTEST'

  // 4. States cho bộ lọc
  const [filters, setFilters] = useState({
    airlines: ['VN', 'VJ', 'QH'],
    departureTimeSlots: ['early', 'morning', 'afternoon', 'evening'],
    maxPrice: 5000000,
    cabinClass: 'ALL',
  });

  // Tải dữ liệu chuyến bay
  const fetchFlights = useCallback(async () => {
    setLoading(true);
    try {
      const result = await flightApi.searchFlights({
        departureAirport: fromIata,
        arrivalAirport: toIata,
        departureDate,
        cabinClass,
      });

      if (Array.isArray(result) && result.length > 0) {
        setAllFlights(result);
      } else if (result?.items && Array.isArray(result.items) && result.items.length > 0) {
        setAllFlights(result.items);
      } else {
        const fallback = generateMockFlightsForRoute(fromIata, toIata);
        setAllFlights(fallback);
      }
    } catch {
      const fallback = generateMockFlightsForRoute(fromIata, toIata);
      setAllFlights(fallback);
    } finally {
      setLoading(false);
    }
  }, [fromIata, toIata, departureDate, cabinClass]);

  useEffect(() => {
    fetchFlights();
  }, [fetchFlights]);

  // Đếm số lượng chuyến bay theo từng hãng để hiển thị ở bộ lọc
  const airlineCounts = useMemo(() => {
    const counts = { VN: 0, VJ: 0, QH: 0 };
    allFlights.forEach((f) => {
      const code = (f.airline?.code || f.airlineCode || f.flightNumber?.substring(0, 2) || '').toUpperCase();
      if (counts[code] !== undefined) {
        counts[code] += 1;
      }
    });
    return counts;
  }, [allFlights]);

  // Lọc chuyến bay theo tiêu chí
  const filteredFlights = useMemo(() => {
    return allFlights.filter((flight) => {
      const code = (flight.airline?.code || flight.airlineCode || flight.flightNumber?.substring(0, 2) || '').toUpperCase();

      // 1. Lọc hãng bay: YÊU CẦU NẾU KHÔNG CHECK Ô NÀO -> TRẢ KẾT QUẢ RỖNG
      if (!filters.airlines || filters.airlines.length === 0) {
        return false;
      }
      if (!filters.airlines.includes(code)) {
        return false;
      }

      // 2. Lọc khung giờ cất cánh
      const timeStr = flight.departure?.time 
        ? (flight.departure.time.includes('T') ? flight.departure.time.split('T')[1].substring(0, 5) : flight.departure.time)
        : flight.departureTime || '08:00';
      const hour = parseInt(timeStr.split(':')[0], 10);

      const isSlotMatch = (filters.departureTimeSlots || []).some((slot) => {
        if (slot === 'early') return hour >= 0 && hour < 6;
        if (slot === 'morning') return hour >= 6 && hour < 12;
        if (slot === 'afternoon') return hour >= 12 && hour < 18;
        if (slot === 'evening') return hour >= 18 && hour < 24;
        return true;
      });

      if (!isSlotMatch) return false;

      // 3. Lọc khoảng giá
      const price = flight.prices?.economy || flight.priceEconomy || 1200000;
      if (filters.maxPrice && price > filters.maxPrice) {
        return false;
      }

      // 4. Lọc hạng vé
      if (filters.cabinClass && filters.cabinClass !== 'ALL') {
        if (filters.cabinClass === 'BUSINESS' && !flight.prices?.business) {
          return false;
        }
      }

      return true;
    });
  }, [allFlights, filters]);

  // Sắp xếp chuyến bay
  const sortedFlights = useMemo(() => {
    const list = [...filteredFlights];
    if (sortOption === 'CHEAPEST') {
      list.sort((a, b) => {
        const pA = a.prices?.economy || a.priceEconomy || 0;
        const pB = b.prices?.economy || b.priceEconomy || 0;
        return pA - pB;
      });
    } else if (sortOption === 'EARLIEST') {
      list.sort((a, b) => {
        const tA = a.departure?.time || a.departureTime || '';
        const tB = b.departure?.time || b.departureTime || '';
        return tA.localeCompare(tB);
      });
    } else if (sortOption === 'FASTEST') {
      list.sort((a, b) => (a.durationMinutes || 135) - (b.durationMinutes || 135));
    }
    return list;
  }, [filteredFlights, sortOption]);

  // Phân trang: 5 chuyến bay mỗi trang
  const PAGE_SIZE = 5;
  const totalItems = sortedFlights.length;
  const totalPages = Math.max(1, Math.ceil(totalItems / PAGE_SIZE));
  const safeCurrentPage = Math.min(Math.max(1, currentPage), totalPages);

  const paginatedFlights = useMemo(() => {
    const start = (safeCurrentPage - 1) * PAGE_SIZE;
    return sortedFlights.slice(start, start + PAGE_SIZE);
  }, [sortedFlights, safeCurrentPage]);

  // Xử lý chuyển trang: /flights/search/{newPage} (Zero query parameters)
  const handlePageChange = (newPage) => {
    navigate(`/flights/search/${newPage}`);
    window.scrollTo({ top: 120, behavior: 'smooth' });
  };

  // Xử lý chọn ngày mới từ Date Strip tuần bên phải
  const handleSelectDate = (newDate) => {
    setDepartureDate(newDate);
    navigate('/flights/search/1');
  };

  // Xử lý khi bấm nút "Chọn vé" -> chuyển sang Giai đoạn 2: Xác nhận thông tin hành khách & Voucher
  const handleSelectCabin = (flight, selectedCabin) => {
    setSelectedFlight(flight);
    setCabinClass(selectedCabin);
    navigate('/booking/passengers');
  };

  // Đặt lại bộ lọc
  const handleResetFilters = () => {
    setFilters({
      airlines: ['VN', 'VJ', 'QH'],
      departureTimeSlots: ['early', 'morning', 'afternoon', 'evening'],
      maxPrice: 5000000,
      cabinClass: 'ALL',
    });
  };

  const airportFromName = fromAirport?.city || fromIata;
  const airportToName = toAirport?.city || toIata;

  return (
    <div className="flight-search-page-wrapper">
      {/* 1. Thanh tìm kiếm thu gọn 1 hàng ngang (Kế dưới Navbar) */}
      <FlightSearchCompactBar
        onSearch={() => {
          fetchFlights();
        }}
      />

      <div className="flight-search-container">
        
        {/* Tiêu đề & Tóm tắt hành trình */}
        <div className="search-results-hero-strip">
          <div className="search-results-heading">
            <h1>Chuyến bay từ {airportFromName} ({fromIata}) đến {airportToName} ({toIata})</h1>
            <p>
              Khởi hành: <strong>{departureDate}</strong> · {totalPassengers} hành khách
            </p>
          </div>
        </div>

        {/* 2. Bố cục 3 Cột: Cột trái (Bộ lọc) | Cột giữa (Kết quả) | Cột phải (Lịch tuần) */}
        <div className="search-results-layout-grid">
          
          {/* Cột trái: Bộ lọc (Sticky, Header cố định, slider nhả chuột mới lọc) */}
          <FlightFilterSidebar
            filters={filters}
            onChangeFilters={setFilters}
            onResetFilters={handleResetFilters}
            availableAirlines={['VN', 'VJ', 'QH']}
            airlineCounts={airlineCounts}
            maxPriceLimit={5000000}
            minPriceLimit={800000}
          />

          {/* Cột giữa: Danh sách kết quả */}
          <main className="results-stream-column">
            
            {/* Thanh sắp xếp */}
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

            {/* Trạng thái Đang tải (Skeleton) */}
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

            {/* Trạng thái Rỗng (Empty State khi không có chuyến hoặc uncheck toàn bộ hãng) */}
            {!loading && totalItems === 0 && (
              <div className="results-empty-card">
                <div className="empty-state-icon-circle">
                  <SearchX size={32} />
                </div>
                <h3 className="empty-state-title">Không tìm thấy chuyến bay phù hợp</h3>
                <p className="empty-state-desc">
                  Rất tiếc, không có chuyến bay nào khớp với bộ lọc của bạn cho hành trình{' '}
                  <strong>{fromIata} ➔ {toIata}</strong> vào ngày {departureDate}. Bạn có thể đặt lại bộ lọc hoặc chọn ngày khác.
                </p>
                <button
                  type="button"
                  className="btn-empty-reset"
                  onClick={handleResetFilters}
                >
                  Đặt lại toàn bộ lọc
                </button>
              </div>
            )}

            {/* Danh sách thẻ chuyến bay dọc */}
            {!loading && totalItems > 0 && (
              <div className="flight-cards-vertical-list">
                {paginatedFlights.map((flight) => (
                  <FlightSearchResultCard
                    key={flight.id || flight.flightNumber}
                    flight={flight}
                    onSelectCabin={handleSelectCabin}
                  />
                ))}
              </div>
            )}

            {/* Phân trang chuẩn (1 ... 50 ... n) */}
            {!loading && totalPages > 1 && (
              <FlightPagination
                currentPage={safeCurrentPage}
                totalPages={totalPages}
                totalItems={totalItems}
                onPageChange={handlePageChange}
              />
            )}

          </main>

          {/* Cột phải: Lịch tuần (Thứ 2 đến Chủ nhật, chuyển cả tuần, vị trí fixed/sticky trên cột phải) */}
          <div className="date-strip-right-col">
            <FlightDateStrip
              selectedDate={departureDate}
              onSelectDate={handleSelectDate}
              lowestPrice={1100000}
            />
          </div>

        </div>
      </div>
    </div>
  );
}
