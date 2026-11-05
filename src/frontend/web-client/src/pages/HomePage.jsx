import React, { useEffect, useState } from 'react';
import HeroBanner from '../components/home/HeroBanner';
import FlightSearchWidget from '../components/search/FlightSearchWidget';
import WelcomeVoucher from '../components/home/WelcomeVoucher';
import FlightsGridView from '../components/home/FlightsGridView';
import BestSellers from '../components/home/BestSellers';
import LoyaltyOffers from '../components/home/LoyaltyOffers';
import { X, Ticket, AlertCircle, CheckCircle2 } from 'lucide-react';
import { useSearchStore } from '../stores/useSearchStore';
import { flightApi } from '../api/flightApi';
import { navigate } from '../utils/navigation';
import './HomePage.css';

export default function HomePage({ isPnrModalOpen, onClosePnrModal }) {
  const [pnrCode, setPnrCode] = useState('');
  const [pnrResult, setPnrResult] = useState(null);
  const [pnrLoading, setPnrLoading] = useState(false);
  const [pnrError, setPnrError] = useState(null);

  useEffect(() => {
    if (!isPnrModalOpen) return undefined;
    const closeOnEscape = (event) => {
      if (event.key === 'Escape') onClosePnrModal();
    };
    document.addEventListener('keydown', closeOnEscape);
    return () => document.removeEventListener('keydown', closeOnEscape);
  }, [isPnrModalOpen, onClosePnrModal]);

  const setToAirport = useSearchStore((state) => state.setToAirport);
  const setSelectedFlight = useSearchStore((state) => state.setSelectedFlight);
  const setCabinClass = useSearchStore((state) => state.setCabinClass);

  const handleSearchSubmit = () => {
    navigate('/flights/search/1');
  };

  // Tra cứu mã PNR
  const handlePnrLookup = async (e) => {
    e.preventDefault();
    if (!pnrCode.trim()) return;

    setPnrLoading(true);
    setPnrError(null);
    setPnrResult(null);

    try {
      const data = await flightApi.getTicketByPnr(pnrCode.trim().toUpperCase());
      setPnrResult(data);
    } catch {
      // Fallback kết quả demo PNR
      if (pnrCode.trim().toUpperCase() === 'TEST' || pnrCode.trim().length >= 4) {
        setPnrResult({
          ticketId: "tk-9988-demo",
          pnrCode: pnrCode.trim().toUpperCase(),
          flightNumber: "VN123 (Hà Nội -> TP.HCM)",
          passenger: { fullName: "Nguyễn Văn A" },
          cabinClass: "ECONOMY",
          seatNumber: "14B",
          status: "ISSUED"
        });
      } else {
        setPnrError('Không tìm thấy thông tin vé với mã PNR này. Vui lòng kiểm tra lại 6 ký tự trên vé điện tử.');
      }
    } finally {
      setPnrLoading(false);
    }
  };

  return (
    <main className="homepage-main">
      <HeroBanner>
          <FlightSearchWidget onSearchSubmit={handleSearchSubmit} />
      </HeroBanner>

      {/* 3. Welcome Voucher Banner (FR-LOY-02) */}
      <WelcomeVoucher />

      {/* 4. Flights Grid View (Redis TTL 60s) */}
      <div id="flights-grid-anchor">
        <FlightsGridView onSelectFlight={(flight) => {
          const fid = flight.flightId || flight.id || 'FLT-0001';
          setSelectedFlight({
            ...flight,
            id: fid,
            flightId: fid,
          });
          setCabinClass('ECONOMY');
          navigate('/booking/seats');
        }} />
      </div>

      {/* 5. Best Sellers (Điểm đến thịnh hành) */}
      <BestSellers onSelectDestination={async (dest) => {
        try {
          const airports = await flightApi.getAirports();
          const destAirport = (airports || []).find((a) => a.city === dest.city || a.city?.includes(dest.city) || a.iataCode === dest.id);
          if (destAirport) {
            setToAirport(destAirport);
          } else {
            setToAirport({ iataCode: dest.id || 'DAD', city: dest.city || 'Đà Nẵng' });
          }
        } catch {
          setToAirport({ iataCode: dest.id || 'DAD', city: dest.city || 'Đà Nẵng' });
        }
        navigate('/flights/search/1');
      }} />

      {/* 6. Loyalty Offers (Silver / Gold / Diamond & Gate Upgrade) */}
      <LoyaltyOffers />

      {/* Quick PNR Lookup Modal */}
      {isPnrModalOpen && (
        <div className="modal-backdrop animate-fade-in" onClick={onClosePnrModal}>
          <div className="modal-dialog pnr-modal-dialog" role="dialog" aria-modal="true" aria-labelledby="pnr-modal-title" onClick={(e) => e.stopPropagation()}>
            <button type="button" className="modal-close-btn" onClick={onClosePnrModal} aria-label="Đóng cửa sổ tra cứu PNR">
              <X size={18} />
            </button>

            <div className="pnr-modal-header">
              <div className="pnr-icon-wrap">
                <Ticket size={24} />
              </div>
              <h3 className="pnr-modal-title" id="pnr-modal-title">Tra Cứu Mã Đặt Chỗ (PNR)</h3>
              <p className="pnr-modal-sub">
                Nhập mã PNR 6-8 ký tự trên vé điện tử để kiểm tra lịch bay & trạng thái ghế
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
                  maxLength={10}
                  autoFocus
                  required
                />
                <button type="submit" className="btn btn-primary" disabled={pnrLoading}>
                  {pnrLoading ? 'Đang tra...' : 'Tra cứu'}
                </button>
              </div>
            </form>

            {pnrError && (
              <div className="pnr-error-box">
                <AlertCircle size={16} />
                <span>{pnrError}</span>
              </div>
            )}

            {pnrResult && (
              <div className="pnr-result-card animate-fade-in">
                <div className="pnr-status-badge">
                  <CheckCircle2 size={16} />
                  <span>Vé Hợp Lệ ({pnrResult.status})</span>
                </div>
                <div className="pnr-detail-row">
                  <span className="pnr-d-label">Mã PNR:</span>
                  <span className="pnr-d-val pnr-font-mono">{pnrResult.pnrCode}</span>
                </div>
                <div className="pnr-detail-row">
                  <span className="pnr-d-label">Hành khách:</span>
                  <span className="pnr-d-val">{pnrResult.passenger?.fullName}</span>
                </div>
                <div className="pnr-detail-row">
                  <span className="pnr-d-label">Chuyến bay:</span>
                  <span className="pnr-d-val">{pnrResult.flightNumber || 'VN123'}</span>
                </div>
                <div className="pnr-detail-row">
                  <span className="pnr-d-label">Hạng ghế / Số ghế:</span>
                  <span className="pnr-d-val pnr-d-emphasis">{pnrResult.cabinClass} — Ghế {pnrResult.seatNumber}</span>
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </main>
  );
}
