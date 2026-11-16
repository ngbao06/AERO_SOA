import React, { useEffect, useState } from 'react';
import HeroBanner from '../components/home/HeroBanner';
import FlightSearchWidget from '../components/search/FlightSearchWidget';
import WelcomeVoucher from '../components/home/WelcomeVoucher';
import FlightsGridView from '../components/home/FlightsGridView';
import BestSellers from '../components/home/BestSellers';
import LoyaltyOffers from '../components/home/LoyaltyOffers';
import { X, Ticket, AlertCircle, CheckCircle2 } from 'lucide-react';
import { useSearchStore } from '../stores/useSearchStore';
import { useAuthStore } from '../stores/useAuthStore';
import { useToastStore } from '../stores/useToastStore';
import { flightApi } from '../api/flightApi';
import { navigate } from '../utils/navigation';
import './HomePage.css';

export default function HomePage({ isPnrModalOpen, onClosePnrModal }) {
  const [pnrCode, setPnrCode] = useState('');
  const [pnrResult, setPnrResult] = useState(null);
  const [pnrLoading, setPnrLoading] = useState(false);
  const [pnrError, setPnrError] = useState(null);

  const openAuthModal = useAuthStore((state) => state.openAuthModal);
  const showToast = useToastStore((state) => state.showToast);

  useEffect(() => {
    if (!isPnrModalOpen) return undefined;
    const closeOnEscape = (event) => {
      if (event.key === 'Escape') onClosePnrModal();
    };
    document.addEventListener('keydown', closeOnEscape);
    return () => document.removeEventListener('keydown', closeOnEscape);
  }, [isPnrModalOpen, onClosePnrModal]);

  const setFromAirport = useSearchStore((state) => state.setFromAirport);
  const setToAirport = useSearchStore((state) => state.setToAirport);
  const setDepartureDate = useSearchStore((state) => state.setDepartureDate);
  const setSelectedFlight = useSearchStore((state) => state.setSelectedFlight);
  const setCabinClass = useSearchStore((state) => state.setCabinClass);

  const handleSearchSubmit = () => {
    navigate('/flights/search/1');
  };

  // Tra cứu mã PNR trực tiếp qua Gateway API (không fallback mock)
  const handlePnrLookup = async (e) => {
    e.preventDefault();
    const normalizedCode = pnrCode.trim().toUpperCase();
    if (!normalizedCode) return;

    setPnrLoading(true);
    setPnrError(null);
    setPnrResult(null);

    try {
      const ticketData = await flightApi.getTicketByPnr(normalizedCode);
      let flightDisplay = ticketData?.flightNumber || null;

      if (!flightDisplay && ticketData?.flightId) {
        try {
          const flightDetail = await flightApi.getFlightById(ticketData.flightId);
          if (flightDetail?.flightNumber) {
            const depCode = flightDetail.departureAirport?.iataCode || '';
            const arrCode = flightDetail.arrivalAirport?.iataCode || '';
            flightDisplay = depCode && arrCode
              ? `${flightDetail.flightNumber} (${depCode} → ${arrCode})`
              : flightDetail.flightNumber;
          }
        } catch {
          // Hiển thị flightId nếu chi tiết chuyến bay không truy xuất được
        }
      }

      setPnrResult({
        ...ticketData,
        flightDisplay: flightDisplay || ticketData?.flightId || 'Chưa xác định',
      });
    } catch (err) {
      const status = err?.status ?? null;
      const message = err?.message || 'Không tìm thấy thông tin vé với mã PNR này.';
      setPnrError({ status, message });
      showToast(message, 'error', 3500);
    } finally {
      setPnrLoading(false);
    }
  };

  return (
    <main className="homepage-main">
      <HeroBanner>
        <FlightSearchWidget onSearchSubmit={handleSearchSubmit} />
      </HeroBanner>

      {/* Welcome Voucher Banner */}
      <WelcomeVoucher />

      {/* Flights Grid View */}
      <div id="flights-grid-anchor">
        <FlightsGridView
          onSelectFlight={(flight) => {
            if (flight.departureAirportObj) setFromAirport(flight.departureAirportObj);
            if (flight.arrivalAirportObj) setToAirport(flight.arrivalAirportObj);
            if (flight.departureDate) setDepartureDate(flight.departureDate);
            setSelectedFlight(flight);
            setCabinClass('ECONOMY');
            navigate('/booking/passengers');
          }}
        />
      </div>

      {/* Best Sellers (Điểm đến từ Flight Catalog) */}
      <BestSellers
        onSelectDestination={(airport) => {
          if (airport?.iataCode) {
            setToAirport(airport);
          }
          navigate('/flights/search/1');
        }}
      />

      {/* Loyalty Offers (Silver / Gold / Diamond & Gate Upgrade) */}
      <LoyaltyOffers />

      {/* Quick PNR Lookup Modal */}
      {isPnrModalOpen && (
        <div className="modal-backdrop animate-fade-in" onClick={onClosePnrModal}>
          <div
            className="modal-dialog pnr-modal-dialog"
            role="dialog"
            aria-modal="true"
            aria-labelledby="pnr-modal-title"
            onClick={(e) => e.stopPropagation()}
          >
            <button
              type="button"
              className="modal-close-btn"
              onClick={onClosePnrModal}
              aria-label="Đóng cửa sổ tra cứu PNR"
            >
              <X size={18} />
            </button>

            <div className="pnr-modal-header">
              <div className="pnr-icon-wrap">
                <Ticket size={24} />
              </div>
              <h3 className="pnr-modal-title" id="pnr-modal-title">Tra Cứu Mã Đặt Chỗ (PNR)</h3>
              <p className="pnr-modal-sub">
                Nhập mã PNR trên vé điện tử để kiểm tra trạng thái vé &amp; thông tin ghế
              </p>
            </div>

            <form onSubmit={handlePnrLookup} className="pnr-search-form">
              <div className="pnr-input-group">
                <input
                  type="text"
                  className="pnr-code-input"
                  placeholder="Ví dụ: ABC123XYZ"
                  value={pnrCode}
                  onChange={(e) => setPnrCode(e.target.value.toUpperCase())}
                  maxLength={16}
                  autoFocus
                  required
                />
                <button type="submit" className="btn btn-primary" disabled={pnrLoading}>
                  {pnrLoading ? 'Đang tra...' : 'Tra cứu'}
                </button>
              </div>
            </form>

            {pnrError && (
              <div className="pnr-error-box" role="alert">
                <AlertCircle size={16} />
                <div className="pnr-error-content">
                  <span>{pnrError.message}</span>
                  {pnrError.status === 401 && (
                    <button
                      type="button"
                      className="pnr-login-link"
                      onClick={() => {
                        onClosePnrModal();
                        openAuthModal('login');
                      }}
                    >
                      Đăng nhập ngay
                    </button>
                  )}
                </div>
              </div>
            )}

            {pnrResult && (
              <div className="pnr-result-card animate-fade-in">
                <div className="pnr-status-badge">
                  <CheckCircle2 size={16} />
                  <span>Trạng thái vé: {pnrResult.status}</span>
                </div>
                <div className="pnr-detail-row">
                  <span className="pnr-d-label">Mã PNR:</span>
                  <span className="pnr-d-val pnr-font-mono">{pnrResult.pnrCode}</span>
                </div>
                <div className="pnr-detail-row">
                  <span className="pnr-d-label">Hành khách:</span>
                  <span className="pnr-d-val">{pnrResult.passenger?.fullName || '—'}</span>
                </div>
                <div className="pnr-detail-row">
                  <span className="pnr-d-label">Chuyến bay:</span>
                  <span className="pnr-d-val">{pnrResult.flightDisplay}</span>
                </div>
                <div className="pnr-detail-row">
                  <span className="pnr-d-label">Hạng ghế / Số ghế:</span>
                  <span className="pnr-d-val pnr-d-emphasis">
                    {pnrResult.cabinClass} — Ghế {pnrResult.seatNumber}
                  </span>
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </main>
  );
}
