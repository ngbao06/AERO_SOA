import React, { useState, useEffect } from 'react';
import { User } from 'lucide-react';
import BookingStepperHeader from '../components/booking/BookingStepperHeader';
import SeatLockCountdown from '../components/booking/SeatLockCountdown';
import SeatMapFuselage from '../components/booking/SeatMapFuselage';
import SeatMapLegend from '../components/booking/SeatMapLegend';
import BookingSeatSummaryCard from '../components/booking/BookingSeatSummaryCard';
import { useSearchStore } from '../stores/useSearchStore';
import { useBookingStore } from '../stores/useBookingStore';
import { useToastStore } from '../stores/useToastStore';
import bookingApi from '../api/bookingApi';
import './SeatSelectionPage.css';

export default function SeatSelectionPage() {
  const selectedFlight = useSearchStore((state) => state.selectedFlight);
  const {
    passengers,
    passengerSeats,
    assignPassengerSeat,
    removePassengerSeat,
    clearAllPassengerSeats,
  } = useBookingStore();
  const showToast = useToastStore((state) => state.showToast);

  const [occupiedSeats, setOccupiedSeats] = useState(null);
  const [lockedSeats, setLockedSeats] = useState(null);
  const [cabinLayout, setCabinLayout] = useState(null);

  // Cuộn lên đầu trang khi vào trang
  useEffect(() => {
    window.scrollTo(0, 0);
  }, []);

  // Tải tình trạng ghế và cấu hình khoang thực tế từ Flight / Booking service
  useEffect(() => {
    let rawId = selectedFlight?.flightId || selectedFlight?.id;
    let flightId = 'FLT-0001';

    if (rawId) {
      if (typeof rawId === 'number') {
        flightId = `FLT-${String(rawId).padStart(4, '0')}`;
      } else if (typeof rawId === 'string') {
        const trimmed = rawId.trim();
        if (/^FLT-\d{4}$/i.test(trimmed)) {
          flightId = trimmed.toUpperCase();
        } else {
          const numMatch = trimmed.match(/(\d+)$/);
          if (numMatch) {
            flightId = `FLT-${numMatch[1].padStart(4, '0')}`;
          } else {
            flightId = 'FLT-0001';
          }
        }
      }
    }

    const fallbackLayout = {
      sections: [
        { rows: [1, 2, 3, 4], cabinClass: 'BUSINESS', seatsPerRow: ['A', 'B', 'C', 'D', 'E', 'F'] },
        { rows: Array.from({ length: 26 }, (_, i) => i + 5), cabinClass: 'ECONOMY', seatsPerRow: ['A', 'B', 'C', 'D', 'E', 'F'] },
      ],
    };

    bookingApi.getFlightSeats(flightId)
      .then((res) => {
        const layout = res?.cabinLayout || res?.data?.cabinLayout || null;
        if (layout && (Array.isArray(layout.sections) && layout.sections.length > 0 || Array.isArray(layout.rows) && layout.rows.length > 0)) {
          setCabinLayout(layout);
        } else {
          setCabinLayout(fallbackLayout);
        }

        const seats = res?.items || res?.seats || res?.data?.seats || (Array.isArray(res) ? res : []);
        const occ = new Set();
        const lck = new Set();
        seats.forEach((s) => {
          if (s.status === 'SOLD' || s.status === 'BLOCKED') {
            occ.add(s.seatNumber);
          } else if (s.status === 'LOCKED') {
            lck.add(s.seatNumber);
          }
        });
        setOccupiedSeats(occ);
        setLockedSeats(lck);
      })
      .catch((err) => {
        console.warn('Could not fetch live seat map, applying standard A321 layout:', err);
        setCabinLayout(fallbackLayout);
      });
  }, [selectedFlight]);

  // Hành khách đang chọn ghế (mặc định là hành khách đầu tiên chưa chọn ghế hoặc hành khách 1)
  const [activePassengerId, setActivePassengerId] = useState(() => {
    const firstUnassigned = passengers.find((p) => !passengerSeats[p.id]);
    return firstUnassigned ? firstUnassigned.id : passengers[0]?.id || 'adult-1';
  });

  const activePassenger = passengers.find((p) => p.id === activePassengerId) || passengers[0];

  // Xử lý khi người dùng click chọn 1 ghế trên sơ đồ thân máy bay
  const handleSelectSeat = (seatCode, category, posDesc) => {
    if (!activePassenger) return;

    // Gán ghế cho hành khách hiện tại
    assignPassengerSeat(activePassenger.id, {
      seatCode,
      seatType: category.code,
      fee: category.fee,
      desc: posDesc,
    });

    const paxName = activePassenger.firstName
      ? `${activePassenger.lastName} ${activePassenger.firstName}`
      : activePassenger.typeLabel || 'Hành khách';

    showToast(`Đã chọn ghế ${seatCode} cho ${paxName}.`, 'success', 2500);

    // Tự động chuyển sang hành khách tiếp theo chưa chọn ghế (nếu có)
    const nextUnassigned = passengers.find(
      (p) => p.id !== activePassenger.id && !passengerSeats[p.id]
    );
    if (nextUnassigned) {
      setTimeout(() => {
        setActivePassengerId(nextUnassigned.id);
      }, 350);
    }
  };

  // Xử lý khi hủy chọn ghế của hành khách hiện tại
  const handleUnselectSeat = (passengerId) => {
    const currentSeat = passengerSeats[passengerId];
    removePassengerSeat(passengerId);
    if (currentSeat) {
      showToast(`Đã hủy chọn ghế ${currentSeat.seatCode}.`, 'info', 2000);
    }
  };

  // Khi hết 5 phút giữ chỗ
  const handleTimeExpire = async () => {
    const { lockId, setLockData } = useBookingStore.getState();
    if (lockId) {
      try {
        await bookingApi.releaseSeatLock(lockId);
      } catch (err) {
        console.warn('Could not release lock on expire:', err);
      }
      setLockData(null, [], null);
    }
    clearAllPassengerSeats();
    showToast('Thời gian giữ chỗ 5 phút đã hết. Toàn bộ ghế đã được giải phóng.', 'warning', 4000);
  };

  return (
    <div className="seat-selection-page-wrapper">
      {/* 1. Mini Navbar: Hiển thị tiến trình 4 bước (Bước 1: Xanh lá Tick ✓, Bước 2: Màu Cam - Active) */}
      <BookingStepperHeader currentStep={2} />

      {/* 2. Container Nội dung chính */}
      <div className="seat-selection-main-container">
        {/* Bố cục 3 cột:
            - Cột 1 (Trái): Chú thích loại ghế (Sticky)
            - Cột 2 (Giữa): Ô chọn hành khách (Sticky có padding) + Sơ đồ thân máy bay
            - Cột 3 (Phải): Bộ đếm 5 phút + Bảng tóm tắt chọn ghế (Cả 2 Sticky)
        */}
        <div className="seat-selection-layout-grid">

          {/* CỘT 1 (BÊN TRÁI): BẢNG CHÚ THÍCH LOẠI GHẾ (STICKY, PADDING SO VỚI STEPPER) */}
          <aside className="seatmap-legend-column">
            <div className="seatmap-legend-sticky-wrapper">
              <SeatMapLegend />
            </div>
            
            {/* Bộ đếm thời gian giữ chỗ 5 phút */}
            <SeatLockCountdown onTimeExpire={handleTimeExpire} />
          </aside>

          {/* CỘT 2 (Ở GIỮA): Ô CHỌN HÀNH KHÁCH (STICKY, CÁC SEATMAP ĐI QUA SẼ BỊ ẨN) + SƠ ĐỒ MÁY BAY */}
          <main className="seatmap-main-column">

            {/* Ô chọn hành khách: sticky, có padding với stepper và seatmap, che phủ seatmap khi cuộn qua */}
            <div className="passenger-tabs-sticky-wrapper">
              <section className="passenger-tabs-strip-card" aria-label="Chọn hành khách chọn ghế">
                <div className="tabs-header-label">
                  <span>Chọn hành khách để gán hoặc đổi chỗ ngồi:</span>
                  <span className="active-pax-notice">
                    Đang chọn ghế cho:{' '}
                    <strong>
                      {activePassenger?.firstName
                        ? `${activePassenger.lastName} ${activePassenger.firstName}`
                        : `${activePassenger?.typeLabel || 'Hành khách'} 1`}
                    </strong>
                  </span>
                </div>

                <div className="passenger-tabs-list">
                  {passengers.map((pax, index) => {
                    const isActive = pax.id === activePassengerId;
                    const assignedSeat = passengerSeats[pax.id];
                    const paxDisplayName = pax.firstName
                      ? `${pax.lastName} ${pax.firstName}`
                      : `${pax.typeLabel || 'Hành khách'} ${index + 1}`;

                    return (
                      <button
                        key={pax.id || index}
                        type="button"
                        className={`passenger-tab-button ${isActive ? 'is-active' : ''} ${assignedSeat ? 'has-seat' : ''}`}
                        onClick={() => setActivePassengerId(pax.id)}
                      >
                        <div className="pax-tab-avatar">
                          <User size={15} />
                        </div>

                        <div className="pax-tab-text">
                          <div className="pax-tab-name">
                            {index + 1}. {paxDisplayName}
                          </div>
                          <div className="pax-tab-seat-status">
                            {assignedSeat ? (
                              <span className="seat-assigned-text">
                                Ghế: <strong>{assignedSeat.seatCode}</strong> ({assignedSeat.fee === 0 ? '0 ₫' : `+${(assignedSeat.fee / 1000)}k`})
                              </span>
                            ) : (
                              <span className="seat-unassigned-text">Chưa chọn ghế</span>
                            )}
                          </div>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </section>
            </div>

            {/* Sơ đồ thân tàu bay trực quan (Vietnam Airlines Fuselage Layout) */}
            <section className="fuselage-canvas-card">
              <SeatMapFuselage
                activePassenger={activePassenger}
                passengerSeats={passengerSeats}
                passengers={passengers}
                occupiedSeats={occupiedSeats}
                lockedSeats={lockedSeats}
                cabinLayout={cabinLayout}
                onSelectSeat={handleSelectSeat}
                onUnselectSeat={handleUnselectSeat}
              />
            </section>

          </main>

          {/* CỘT 3 (BÊN PHẢI): BỘ ĐẾM 5 PHÚT + BẢNG TÓM TẮT CHỌN GHẾ & GIÁ TIỀN (CẢ 2 STICKY) */}
          <aside className="seatmap-sidebar-column">
            <div className="seatmap-sidebar-sticky-wrapper">

              {/* Tóm tắt chọn ghế & Giá vé */}
              <BookingSeatSummaryCard
                activePassengerId={activePassengerId}
                onSelectPassenger={(paxId) => setActivePassengerId(paxId)}
              />
            </div>
          </aside>

        </div>

      </div>
    </div>
  );
}
