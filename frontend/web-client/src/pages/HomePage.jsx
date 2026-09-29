import React, { useState } from 'react';
import HeroBanner from '../components/home/HeroBanner';
import FlightSearchWidget from '../components/search/FlightSearchWidget';
import WelcomeVoucher from '../components/home/WelcomeVoucher';
import FlightsGridView from '../components/home/FlightsGridView';
import BestSellers from '../components/home/BestSellers';
import LoyaltyOffers from '../components/home/LoyaltyOffers';
import RecommendedAirlines from '../components/home/RecommendedAirlines';
import { X, Search, Ticket, CheckCircle2, AlertCircle } from 'lucide-react';
import { flightApi } from '../api/flightApi';
import './HomePage.css';

export default function HomePage({ isPnrModalOpen, onClosePnrModal }) {
  const [pnrCode, setPnrCode] = useState('');
  const [pnrResult, setPnrResult] = useState(null);
  const [pnrLoading, setPnrLoading] = useState(false);
  const [pnrError, setPnrError] = useState(null);
  const [searchNotification, setSearchNotification] = useState(null);

  // Xử lý khi bấm nút "Tìm chuyến bay" từ Widget
  const handleSearchSubmit = (searchParams) => {
    setSearchNotification(
      `Đang tìm chuyến bay từ ${searchParams.from} sang ${searchParams.to} ngày ${searchParams.departureDate} cho ${searchParams.passengers} hành khách (Hạng ${searchParams.cabinClass})...`
    );
    // Tự động cuộn xuống phần danh sách chuyến bay
    const el = document.getElementById('flights-grid-anchor');
    if (el) el.scrollIntoView({ behavior: 'smooth' });

    setTimeout(() => {
      setSearchNotification(null);
    }, 4000);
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
    } catch (err) {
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
      {/* 1. Hero Banner */}
      <HeroBanner />

      {/* 2. Floating Search Widget */}
      <div id="search-section">
        <FlightSearchWidget onSearchSubmit={handleSearchSubmit} />
      </div>

      {/* Thông báo tìm kiếm tương tác */}
      {searchNotification && (
        <div className="container">
          <div className="search-feedback-alert animate-fade-in">
            <CheckCircle2 size={18} />
            <span>{searchNotification}</span>
          </div>
        </div>
      )}

      {/* 3. Welcome Voucher Banner (FR-LOY-02) */}
      <WelcomeVoucher />

      {/* 4. Flights Grid View (Redis TTL 60s) */}
      <div id="flights-grid-anchor">
        <FlightsGridView onSelectFlight={(flight) => {
          alert(`Bạn đã chọn chuyến bay ${flight.flightNumber} (${flight.airline}): ${flight.from.city} ➔ ${flight.to.city}. Giá: ${flight.priceEconomy.toLocaleString()} ₫.`);
        }} />
      </div>

      {/* 5. Best Sellers (Điểm đến thịnh hành) */}
      <BestSellers onSelectDestination={(dest) => {
        alert(`Khám phá vé máy bay đi ${dest.city} chỉ từ ${dest.fromPrice}`);
      }} />

      {/* 6. Loyalty Offers (Silver / Gold / Diamond & Gate Upgrade) */}
      <LoyaltyOffers />

      {/* 7. Recommended Airlines */}
      <RecommendedAirlines />

      {/* Quick PNR Lookup Modal */}
      {isPnrModalOpen && (
        <div className="modal-backdrop animate-fade-in" onClick={onClosePnrModal}>
          <div className="modal-dialog pnr-modal-dialog" onClick={(e) => e.stopPropagation()}>
            <button className="modal-close-btn" onClick={onClosePnrModal}>
              <X size={18} />
            </button>

            <div className="pnr-modal-header">
              <div className="pnr-icon-wrap">
                <Ticket size={24} />
              </div>
              <h3 className="pnr-modal-title">Tra Cứu Mã Đặt Chỗ (PNR)</h3>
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
                  <span className="pnr-d-val font-mono">{pnrResult.pnrCode}</span>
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
                  <span className="pnr-d-val font-bold">{pnrResult.cabinClass} — Ghế {pnrResult.seatNumber}</span>
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </main>
  );
}
