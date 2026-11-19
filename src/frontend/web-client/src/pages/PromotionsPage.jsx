import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowRight,
  Check,
  Clock,
  Copy,
  Gift,
  LogIn,
  Plane,
  RefreshCw,
  Sparkles,
  Tag,
} from 'lucide-react';
import { flightApi } from '../api/flightApi';
import { loyaltyApi } from '../api/loyaltyApi';
import { useAuthStore } from '../stores/useAuthStore';
import { useSearchStore } from '../stores/useSearchStore';
import { useToastStore } from '../stores/useToastStore';
import { navigate } from '../utils/navigation';
import './PromotionsPage.css';

const PROMO_ROUTES = [
  { departureAirport: 'HAN', arrivalAirport: 'SGN', daysAhead: 1 },
  { departureAirport: 'HAN', arrivalAirport: 'SGN', daysAhead: 2 },
  { departureAirport: 'SGN', arrivalAirport: 'HAN', daysAhead: 2 },
  { departureAirport: 'SGN', arrivalAirport: 'DAD', daysAhead: 3 },
  { departureAirport: 'HAN', arrivalAirport: 'DAD', daysAhead: 2 },
  { departureAirport: 'DAD', arrivalAirport: 'SGN', daysAhead: 2 },
];

const getUpcomingDate = (daysAhead) => {
  const date = new Date();
  date.setDate(date.getDate() + daysAhead);
  return date.toISOString().split('T')[0];
};

const formatDateShort = (iso) => {
  if (!iso) return '—';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return String(iso);
  return new Intl.DateTimeFormat('vi-VN', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  }).format(date);
};

const formatTimeHm = (iso) => {
  if (!iso) return '--:--';
  const date = new Date(iso);
  if (!Number.isNaN(date.getTime()) && String(iso).includes('T')) {
    return new Intl.DateTimeFormat('vi-VN', {
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    }).format(date);
  }
  return String(iso).slice(0, 5);
};

const computeDuration = (depIso, arrIso) => {
  if (!depIso || !arrIso) return 'Bay thẳng';
  const start = new Date(depIso).getTime();
  const end = new Date(arrIso).getTime();
  if (Number.isNaN(start) || Number.isNaN(end) || end <= start) return 'Bay thẳng';
  const mins = Math.round((end - start) / 60000);
  return `${Math.floor(mins / 60)} giờ ${String(mins % 60).padStart(2, '0')} phút`;
};

const formatVoucherBadge = (v) => {
  const val = Number(v.discountValue) || 0;
  if (v.discountType === 'PERCENT' || v.discountType === 'PERCENTAGE') {
    return `Giảm ${val}%`;
  }
  return `Giảm ${val.toLocaleString('vi-VN')} ₫`;
};

export default function PromotionsPage() {
  const isAuthenticated = useAuthStore((state) => state.isAuthenticated);
  const openAuthModal = useAuthStore((state) => state.openAuthModal);
  const setFromAirport = useSearchStore((state) => state.setFromAirport);
  const setToAirport = useSearchStore((state) => state.setToAirport);
  const setDepartureDate = useSearchStore((state) => state.setDepartureDate);
  const setSelectedFlight = useSearchStore((state) => state.setSelectedFlight);
  const setCabinClass = useSearchStore((state) => state.setCabinClass);
  const showToast = useToastStore((state) => state.showToast);

  // Vouchers state
  const [vouchers, setVouchers] = useState([]);
  const [vouchersLoading, setVouchersLoading] = useState(true);
  const [vouchersError, setVouchersError] = useState(null);
  const [copiedCode, setCopiedCode] = useState(null);
  const copyTimerRef = useRef(null);

  // Promotional flights state
  const [deals, setDeals] = useState([]);
  const [dealsLoading, setDealsLoading] = useState(true);
  const [dealsError, setDealsError] = useState(null);
  const [originFilter, setOriginFilter] = useState('ALL');

  const loadVouchers = useCallback(async ({ notifyOnError = false } = {}) => {
    setVouchersLoading(true);
    setVouchersError(null);
    try {
      const res = await loyaltyApi.getVouchers({ page: 1, pageSize: 20 });
      const items = Array.isArray(res) ? res : res?.items || [];
      const now = Date.now();
      const active = items.filter((v) => {
        if (v.status && v.status !== 'AVAILABLE') return false;
        if (!v.expiresAt) return true;
        return new Date(v.expiresAt).getTime() > now;
      });
      setVouchers(active);
    } catch (err) {
      setVouchers([]);
      const errorObj = {
        status: err?.status ?? null,
        message: err?.message || 'Không thể tải danh sách mã ưu đãi.',
      };
      setVouchersError(errorObj);
      if (notifyOnError && err?.status !== 401) {
        showToast(errorObj.message, 'error', 3000);
      }
    } finally {
      setVouchersLoading(false);
    }
  }, [showToast]);

  const loadFlightDeals = useCallback(async ({ notifyOnError = false } = {}) => {
    setDealsLoading(true);
    setDealsError(null);
    try {
      const airportsPromise = flightApi.getAirports({ status: 'ACTIVE', pageSize: 100 });
      const searchPromises = PROMO_ROUTES.map((route) =>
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
        throw firstRejected?.reason || new Error('Không thể tải các chuyến bay ưu đãi.');
      }

      const uniqueMap = new Map();
      fulfilledRoutes.forEach((res) => {
        const items = Array.isArray(res.value) ? res.value : res.value?.items || [];
        items.forEach((raw) => {
          if (!raw?.id || uniqueMap.has(raw.id)) return;
          const depCode = raw.departure?.iataCode || 'HAN';
          const arrCode = raw.arrival?.iataCode || 'SGN';
          const depAirport = airportByCode[depCode] || airportById[raw.departure?.airportId] || null;
          const arrAirport = airportByCode[arrCode] || airportById[raw.arrival?.airportId] || null;
          const rawDepIso = raw.departure?.time || '';
          const rawArrIso = raw.arrival?.time || '';
          const depDate = rawDepIso.includes('T') ? rawDepIso.split('T')[0] : '';

          uniqueMap.set(raw.id, {
            id: raw.id,
            flightNumber: raw.flightNumber,
            airline: {
              id: raw.airline?.id,
              code: (raw.airline?.code || raw.flightNumber?.slice(0, 2) || 'VN').toUpperCase(),
              name: raw.airline?.name || raw.airline?.code || 'Hãng hàng không',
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
            dateDisplay: formatDateShort(rawDepIso),
            duration: computeDuration(rawDepIso, rawArrIso),
            prices: {
              economy: Number(raw.prices?.economy ?? 0),
              business: Number(raw.prices?.business ?? 0),
            },
          });
        });
      });

      const list = Array.from(uniqueMap.values()).sort(
        (a, b) => (a.prices.economy || 0) - (b.prices.economy || 0)
      );
      setDeals(list);
    } catch (err) {
      const msg = err?.message || 'Không thể tải danh sách chuyến bay ưu đãi.';
      setDeals([]);
      setDealsError(msg);
      if (notifyOnError) {
        showToast(msg, 'error', 3000);
      }
    } finally {
      setDealsLoading(false);
    }
  }, [showToast]);

  useEffect(() => {
    loadVouchers();
  }, [loadVouchers, isAuthenticated]);

  useEffect(() => {
    loadFlightDeals();
  }, [loadFlightDeals]);

  useEffect(() => () => {
    if (copyTimerRef.current) {
      clearTimeout(copyTimerRef.current);
    }
  }, []);

  const filteredDeals = useMemo(() => {
    if (originFilter === 'ALL') return deals;
    return deals.filter((d) => d.departure.iataCode === originFilter);
  }, [deals, originFilter]);

  const handleCopyVoucher = async (code) => {
    try {
      if (navigator?.clipboard?.writeText) {
        await navigator.clipboard.writeText(code);
      }
      setCopiedCode(code);
      showToast(`Đã sao chép mã ưu đãi ${code}!`, 'success', 2500);
      if (copyTimerRef.current) clearTimeout(copyTimerRef.current);
      copyTimerRef.current = setTimeout(() => setCopiedCode(null), 2200);
    } catch {
      showToast('Không thể sao chép mã ưu đãi.', 'error', 2500);
    }
  };

  const handleBookDeal = (flight) => {
    if (flight.departureAirportObj) setFromAirport(flight.departureAirportObj);
    if (flight.arrivalAirportObj) setToAirport(flight.arrivalAirportObj);
    if (flight.departureDate) setDepartureDate(flight.departureDate);
    setSelectedFlight(flight);
    setCabinClass('ECONOMY');
    navigate('/booking/passengers');
  };

  return (
    <div className="promotions-page-wrapper">
      <section className="promotions-hero">
        <div className="container">
          <div className="promotions-hero-badge">
            <Sparkles size={15} />
            <span>AERO Deals &amp; Vouchers</span>
          </div>
          <h1 className="promotions-hero-title">Ưu Đãi &amp; Quảng Cáo Chuyến Bay</h1>
          <p className="promotions-hero-subtitle">
            Khám phá kho mã giảm giá trực tiếp từ Loyalty Service và các đường bay giá tốt đang mở bán.
          </p>
        </div>
      </section>

      <div className="container promotions-main-container">
        {/* SECTION 1: REAL VOUCHERS */}
        <section className="promo-section-block" aria-labelledby="promo-vouchers-heading">
          <div className="promo-section-header">
            <div>
              <h2 id="promo-vouchers-heading" className="promo-section-title">
                Kho Mã Giảm Giá Đang Mở
              </h2>
              <p className="promo-section-subtitle">
                Sao chép mã ưu đãi 1 chạm để áp dụng tại bước nhập thông tin hành khách.
              </p>
            </div>
            <button
              type="button"
              className="btn btn-outline promo-refresh-btn"
              onClick={() => loadVouchers({ notifyOnError: true })}
              disabled={vouchersLoading}
            >
              <RefreshCw size={15} />
              <span>Làm mới voucher</span>
            </button>
          </div>

          {vouchersLoading && (
            <div className="promo-vouchers-grid" aria-busy="true">
              {[1, 2, 3].map((idx) => (
                <div key={idx} className="promo-voucher-card promo-skeleton-box" />
              ))}
            </div>
          )}

          {!vouchersLoading && vouchersError && (
            <div className="promo-state-card" role="alert">
              {vouchersError.status === 401 || !isAuthenticated ? (
                <>
                  <Gift size={26} className="promo-state-icon" />
                  <h3>Đăng nhập để xem toàn bộ mã ưu đãi</h3>
                  <p>
                    Hệ thống yêu cầu xác thực tài khoản để hiển thị mã giảm giá công khai và mã ưu đãi riêng của bạn.
                  </p>
                  <div className="promo-state-actions">
                    <button
                      type="button"
                      className="btn btn-primary"
                      onClick={() => openAuthModal('login')}
                    >
                      <LogIn size={16} />
                      <span>Đăng nhập ngay</span>
                    </button>
                    <button
                      type="button"
                      className="btn btn-outline"
                      onClick={() => loadVouchers({ notifyOnError: true })}
                    >
                      <RefreshCw size={15} />
                      <span>Thử lại</span>
                    </button>
                  </div>
                </>
              ) : (
                <>
                  <AlertCircle size={26} className="promo-state-icon error" />
                  <h3>Không thể tải danh sách voucher</h3>
                  <p>{vouchersError.message}</p>
                  <button
                    type="button"
                    className="btn btn-primary"
                    onClick={() => loadVouchers({ notifyOnError: true })}
                  >
                    <RefreshCw size={15} />
                    <span>Thử lại</span>
                  </button>
                </>
              )}
            </div>
          )}

          {!vouchersLoading && !vouchersError && vouchers.length === 0 && (
            <div className="promo-state-card">
              <Tag size={26} className="promo-state-icon" />
              <h3>Chưa có voucher khả dụng</h3>
              <p>Hiện chưa có chương trình mã giảm giá nào đang hoạt động.</p>
              <button
                type="button"
                className="btn btn-outline"
                onClick={() => loadVouchers({ notifyOnError: true })}
              >
                <RefreshCw size={15} />
                <span>Làm mới</span>
              </button>
            </div>
          )}

          {!vouchersLoading && !vouchersError && vouchers.length > 0 && (
            <div className="promo-vouchers-grid">
              {vouchers.map((voucher) => (
                <div key={voucher.id} className="promo-voucher-card">
                  <div className="promo-voucher-top">
                    <span className="promo-discount-badge">{formatVoucherBadge(voucher)}</span>
                    <span className="promo-expiry-tag">
                      <Clock size={13} />
                      HSD: {formatDateShort(voucher.expiresAt)}
                    </span>
                  </div>

                  <div className="promo-voucher-code-box">
                    <span className="promo-code-label">MÃ VOUCHER</span>
                    <strong className="promo-code-text">{voucher.code}</strong>
                  </div>

                  <p className="promo-voucher-meta">
                    {Number(voucher.pointsCost || 0) > 0
                      ? `Đổi bằng ${Number(voucher.pointsCost).toLocaleString('vi-VN')} điểm tích lũy`
                      : 'Quà tặng dành cho thành viên mới đăng nhập lần đầu'}
                  </p>

                  <div className="promo-voucher-actions">
                    <button
                      type="button"
                      className={`btn ${copiedCode === voucher.code ? 'btn-primary' : 'btn-outline'} promo-copy-btn`}
                      onClick={() => handleCopyVoucher(voucher.code)}
                    >
                      {copiedCode === voucher.code ? (
                        <>
                          <Check size={15} />
                          <span>Đã sao chép</span>
                        </>
                      ) : (
                        <>
                          <Copy size={15} />
                          <span>Sao chép mã</span>
                        </>
                      )}
                    </button>
                    <button
                      type="button"
                      className="btn btn-accent promo-use-btn"
                      onClick={() => navigate('/flights/search/1')}
                    >
                      <span>Tìm vé</span>
                      <ArrowRight size={15} />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>

        {/* SECTION 2: REAL PROMOTIONAL FLIGHTS */}
        <section className="promo-section-block" aria-labelledby="promo-flights-heading">
          <div className="promo-section-header">
            <div>
              <h2 id="promo-flights-heading" className="promo-section-title">
                Đường Bay Giá Tốt Đang Mở Bán
              </h2>
              <p className="promo-section-subtitle">
                Giá vé được cập nhật trực tiếp từ Flight Catalog Service cho 3 ngày khởi hành tới.
              </p>
            </div>

            <div className="promo-filter-bar">
              {[
                { id: 'ALL', label: 'Tất cả' },
                { id: 'HAN', label: 'Từ Hà Nội' },
                { id: 'SGN', label: 'Từ TP.HCM' },
                { id: 'DAD', label: 'Từ Đà Nẵng' },
              ].map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  className={`promo-filter-pill ${originFilter === tab.id ? 'active' : ''}`}
                  onClick={() => setOriginFilter(tab.id)}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          </div>

          {dealsLoading && (
            <div className="promo-flights-grid" aria-busy="true">
              {[1, 2, 3].map((idx) => (
                <div key={idx} className="promo-flight-card promo-skeleton-box" />
              ))}
            </div>
          )}

          {!dealsLoading && dealsError && (
            <div className="promo-state-card error" role="alert">
              <AlertCircle size={26} className="promo-state-icon error" />
              <h3>Không thể tải các chặng bay ưu đãi</h3>
              <p>{dealsError}</p>
              <button
                type="button"
                className="btn btn-primary"
                onClick={() => loadFlightDeals({ notifyOnError: true })}
              >
                <RefreshCw size={15} />
                <span>Thử lại</span>
              </button>
            </div>
          )}

          {!dealsLoading && !dealsError && filteredDeals.length === 0 && (
            <div className="promo-state-card">
              <Plane size={26} className="promo-state-icon" />
              <h3>Chưa có chuyến bay ưu đãi phù hợp</h3>
              <p>
                {deals.length > 0
                  ? 'Không có chuyến bay mở bán từ điểm đi đã chọn trong 3 ngày tới.'
                  : 'Chưa có chuyến bay mở bán trong 3 ngày tới cho các chặng phổ biến.'}
              </p>
              <button
                type="button"
                className="btn btn-primary"
                onClick={() => navigate('/flights/search/1')}
              >
                Tìm kiếm theo ngày khác
              </button>
            </div>
          )}

          {!dealsLoading && !dealsError && filteredDeals.length > 0 && (
            <div className="promo-flights-grid">
              {filteredDeals.map((flight) => (
                <article key={flight.id} className="promo-flight-card">
                  <div className="promo-flight-top">
                    <div className="promo-airline-wrap">
                      <span className="promo-airline-code">{flight.airline.code}</span>
                      <div>
                        <div className="promo-airline-name">{flight.airline.name}</div>
                        <div className="promo-flight-num">
                          {flight.flightNumber} · {flight.dateDisplay}
                        </div>
                      </div>
                    </div>
                    <span className="promo-flight-status">
                      {flight.status === 'DELAYED' ? 'Chậm giờ' : 'Đang mở bán'}
                    </span>
                  </div>

                  <div className="promo-flight-route">
                    <div>
                      <div className="promo-stop-time">{flight.departure.time}</div>
                      <div className="promo-stop-iata">{flight.departure.iataCode}</div>
                      <div className="promo-stop-city">{flight.departure.city}</div>
                    </div>

                    <div className="promo-route-mid">
                      <span>{flight.duration}</span>
                      <Plane size={16} className="promo-route-plane" />
                    </div>

                    <div className="promo-stop-right">
                      <div className="promo-stop-time">{flight.arrival.time}</div>
                      <div className="promo-stop-iata">{flight.arrival.iataCode}</div>
                      <div className="promo-stop-city">{flight.arrival.city}</div>
                    </div>
                  </div>

                  <div className="promo-flight-bottom">
                    <div>
                      <span className="promo-price-label">Phổ thông từ</span>
                      <div className="promo-price-value">
                        {flight.prices.economy > 0
                          ? `${flight.prices.economy.toLocaleString('vi-VN')} ₫`
                          : 'Liên hệ'}
                      </div>
                    </div>
                    <button
                      type="button"
                      className="btn btn-accent promo-book-btn"
                      onClick={() => handleBookDeal(flight)}
                    >
                      <span>Đặt ngay</span>
                      <ArrowRight size={15} />
                    </button>
                  </div>
                </article>
              ))}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
