import React, { useState, useEffect, useCallback } from 'react';
import { User, Plane, AlertTriangle, RefreshCw, ArrowLeft } from 'lucide-react';
import BookingStepperHeader from '../components/booking/BookingStepperHeader';
import SeatLockCountdown from '../components/booking/SeatLockCountdown';
import SeatMapFuselage from '../components/booking/SeatMapFuselage';
import SeatMapLegend from '../components/booking/SeatMapLegend';
import BookingSeatSummaryCard from '../components/booking/BookingSeatSummaryCard';
import { bookingApi } from '../api/bookingApi';
import { useSearchStore } from '../stores/useSearchStore';
import { useBookingStore } from '../stores/useBookingStore';
import { useAuthStore } from '../stores/useAuthStore';
import { useToastStore } from '../stores/useToastStore';
import { navigate } from '../utils/navigation';
import {
  formatPassengersForContract,
  getPassengerDisplayName,
  parseExpiryMs,
} from '../components/booking/bookingFormatters';
import './SeatSelectionPage.css';

export default function SeatSelectionPage() {
  const selectedFlight = useSearchStore((state) => state.selectedFlight);
  const {
    passengers,
    passengerSeats,
    appliedVoucher,
    bookingId,
    bookingResult,
    seatLockId,
    lockExpiresAt,
    resultStatus,
    assignPassengerSeat,
    removePassengerSeat,
    clearAllPassengerSeats,
    setLockExpiresAt,
    setSeatLock,
    setBookingSession,
    setPaymentSession,
    setBookingResult,
    setResultState,
  } = useBookingStore();
  const { user, isAuthenticated, openAuthModal } = useAuthStore();
  const showToast = useToastStore((state) => state.showToast);

  const [seats, setSeats] = useState([]);
  const [loadingSeats, setLoadingSeats] = useState(false);
  const [seatsError, setSeatsError] = useState(null);
  const [isInitiating, setIsInitiating] = useState(false);

  const [activePassengerId, setActivePassengerId] = useState(() => {
    const firstUnassigned = passengers.find((p) => !passengerSeats[p.id]);
    return firstUnassigned ? firstUnassigned.id : passengers[0]?.id || 'adult-1';
  });

  useEffect(() => {
    window.scrollTo(0, 0);
  }, []);

  // Reset expired timer state when returning to select seats for a fresh attempt
  useEffect(() => {
    const expiryMs = parseExpiryMs(lockExpiresAt);
    if (resultStatus === 'EXPIRED' || (expiryMs && expiryMs <= Date.now() && !bookingId)) {
      setResultState(null, null);
      setLockExpiresAt(null);
    }
  }, [resultStatus, lockExpiresAt, bookingId, setResultState, setLockExpiresAt]);

  const fetchSeats = useCallback(async () => {
    if (!selectedFlight?.id) return [];
    setLoadingSeats(true);
    setSeatsError(null);
    try {
      const res = await bookingApi.getFlightSeats(selectedFlight.id, {
        includeTemporaryLocks: true,
      });
      const items = Array.isArray(res) ? res : res?.items || [];
      setSeats(items);
      return items;
    } catch (err) {
      const msg = err?.message || 'Không thể tải sơ đồ ghế của chuyến bay.';
      setSeatsError(msg);
      showToast(msg, 'error', 4000);
      return [];
    } finally {
      setLoadingSeats(false);
    }
  }, [selectedFlight?.id, showToast]);

  useEffect(() => {
    fetchSeats();
  }, [fetchSeats]);

  const activePassenger = passengers.find((p) => p.id === activePassengerId) || passengers[0];

  const handleSelectSeat = (seatCode, category, posDesc, seatObj) => {
    if (!activePassenger) return;

    assignPassengerSeat(activePassenger.id, {
      seatCode,
      seatType: category.code,
      cabinClass: seatObj?.cabinClass || 'ECONOMY',
      fee: 0,
      desc: posDesc,
    });

    const paxName = getPassengerDisplayName(activePassenger, 0);
    showToast(`Đã chọn ghế ${seatCode} cho ${paxName}.`, 'success', 2500);

    const nextUnassigned = passengers.find(
      (p) => p.id !== activePassenger.id && !passengerSeats[p.id]
    );
    if (nextUnassigned) {
      setActivePassengerId(nextUnassigned.id);
    }
  };

  const handleUnselectSeat = (passengerId) => {
    const currentSeat = passengerSeats[passengerId];
    removePassengerSeat(passengerId);
    if (currentSeat) {
      showToast(`Đã hủy chọn ghế ${currentSeat.seatCode}.`, 'info', 2000);
    }
  };

  const handleTimeExpire = useCallback(async () => {
    const state = useBookingStore.getState();
    const activeLockId = state.seatLockId;
    const activeBookingId = state.bookingId;

    if (activeLockId) {
      await bookingApi.releaseSeatLock(activeLockId).catch(() => {});
    }

    clearAllPassengerSeats();
    setSeatLock(null);
    setResultState('EXPIRED', 'Đã hết thời gian giữ ghế 5 phút.');
    navigate(
      activeBookingId
        ? `/booking/result?status=expired&bookingId=${encodeURIComponent(activeBookingId)}`
        : '/booking/result?status=expired'
    );
  }, [clearAllPassengerSeats, setSeatLock, setResultState]);

  const handleProceedToPayment = async () => {
    if (!selectedFlight?.id) return;

    const assignedSeatsCount = Object.keys(passengerSeats).length;
    if (assignedSeatsCount === 0) {
      showToast('Vui lòng chọn chỗ ngồi cho chuyến bay trước khi tiếp tục thanh toán.', 'error');
      return;
    }

    if (assignedSeatsCount < passengers.length) {
      const missingCount = passengers.length - assignedSeatsCount;
      showToast(
        `Vui lòng chọn đủ ghế cho toàn bộ hành khách (còn ${missingCount} hành khách chưa có ghế).`,
        'error'
      );
      return;
    }

    // Check passenger names are filled before submitting to Booking Service
    const hasIncompletePassenger = passengers.some(
      (p) => !((p.lastName && p.firstName) || p.fullName)
    );
    if (hasIncompletePassenger) {
      showToast('Vui lòng điền đầy đủ họ tên hành khách trước khi giữ ghế.', 'error', 3500);
      navigate('/booking/passengers');
      return;
    }

    // Require authentication before calling bookingApi.initiateBooking
    const token = typeof window !== 'undefined' ? localStorage.getItem('aero_access_token') : null;
    if (!isAuthenticated || !user || !token) {
      showToast('Vui lòng đăng nhập để giữ ghế và tiếp tục thanh toán.', 'info', 3500);
      openAuthModal('login');
      return;
    }

    const seatNumbers = passengers.map((pax) => passengerSeats[pax.id]?.seatCode).filter(Boolean);
    const formattedPassengers = formatPassengersForContract(passengers);

    // If an active booking already exists with identical flight/seats/voucher and isn't expired, reuse it
    const existingSeats =
      bookingResult?.lockedSeats ||
      bookingResult?.tickets?.map((t) => t.seatNumber).filter(Boolean) ||
      [];
    const sameSeats =
      existingSeats.length === seatNumbers.length &&
      existingSeats.every((s, idx) => s === seatNumbers[idx]);
    const existingExpiry = parseExpiryMs(lockExpiresAt);
    const isExistingUnexpired = !existingExpiry || existingExpiry > Date.now();
    const sameFlight = (bookingResult?.flightId || bookingResult?.flight?.id) === selectedFlight.id;
    const sameVoucher = (bookingResult?.initiatedVoucherCode || null) === (appliedVoucher?.code || null);

    if (bookingId && sameFlight && sameSeats && sameVoucher && isExistingUnexpired) {
      navigate('/booking/payment');
      window.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }

    setIsInitiating(true);
    try {
      // Cancel obsolete pending booking if user changed seats/voucher
      if (bookingId) {
        await bookingApi
          .cancelBooking(bookingId, 'Passenger updated seat or voucher selection')
          .catch(() => {});
        setBookingSession(null);
        setPaymentSession(null);
        setSeatLock(null);
      } else if (seatLockId) {
        await bookingApi.releaseSeatLock(seatLockId).catch(() => {});
        setSeatLock(null);
      }

      const initiated = await bookingApi.initiateBooking({
        flightId: selectedFlight.id,
        seatNumbers,
        passengers: formattedPassengers,
        voucherCode: appliedVoucher?.code || undefined,
      });

      setBookingSession(initiated);
      setBookingResult({
        ...initiated,
        flight: selectedFlight,
        initiatedVoucherCode: appliedVoucher?.code || null,
      });

      showToast('Giữ ghế thành công! Vui lòng hoàn tất thanh toán trong 5 phút.', 'success', 3000);
      navigate('/booking/payment');
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } catch (err) {
      const msg = err?.message || 'Không thể giữ ghế cho đặt chỗ này. Vui lòng thử lại.';
      showToast(msg, 'error', 4500);

      if (
        err?.status === 409 ||
        err?.code === 'SEAT_ALREADY_LOCKED' ||
        err?.code === 'SEAT_LOCK_CONFLICT'
      ) {
        const refreshedSeats = await fetchSeats();
        const refreshedByCode = {};
        refreshedSeats.forEach((s) => {
          if (s?.seatNumber) refreshedByCode[s.seatNumber.toUpperCase()] = s;
        });

        passengers.forEach((pax) => {
          const assigned = passengerSeats[pax.id];
          if (!assigned?.seatCode) return;
          const remoteSeat = refreshedByCode[assigned.seatCode.toUpperCase()];
          if (
            !remoteSeat ||
            remoteSeat.status !== 'AVAILABLE' ||
            remoteSeat.temporarilyLocked
          ) {
            removePassengerSeat(pax.id);
          }
        });
      }
    } finally {
      setIsInitiating(false);
    }
  };

  return (
    <div className="seat-selection-page-wrapper">
      <BookingStepperHeader currentStep={2} />

      <div className="seat-selection-main-container">
        {!selectedFlight?.id ? (
          <div className="seat-state-card">
            <div className="seat-state-icon-circle">
              <Plane size={32} />
            </div>
            <h2>Chưa có chuyến bay nào được chọn</h2>
            <p>
              Vui lòng chọn chuyến bay từ trang tìm kiếm để xem sơ đồ ghế thực tế và giữ chỗ.
            </p>
            <button
              type="button"
              className="btn btn-primary"
              onClick={() => navigate('/flights/search/1')}
            >
              <ArrowLeft size={16} />
              <span>Tìm kiếm chuyến bay</span>
            </button>
          </div>
        ) : (
          <div className="seat-selection-layout-grid">
            <aside className="seatmap-legend-column">
              <div className="seatmap-legend-sticky-wrapper">
                <SeatMapLegend />
              </div>

              <SeatLockCountdown onTimeExpire={handleTimeExpire} />
            </aside>

            <main className="seatmap-main-column">
              <div className="passenger-tabs-sticky-wrapper">
                <section className="passenger-tabs-strip-card" aria-label="Chọn hành khách chọn ghế">
                  <div className="tabs-header-label">
                    <span>Chọn hành khách để gán hoặc đổi chỗ ngồi:</span>
                    <span className="active-pax-notice">
                      Đang chọn ghế cho:{' '}
                      <strong>{getPassengerDisplayName(activePassenger, 0)}</strong>
                    </span>
                  </div>

                  <div className="passenger-tabs-list">
                    {passengers.map((pax, index) => {
                      const isActive = pax.id === activePassengerId;
                      const assignedSeat = passengerSeats[pax.id];
                      const paxDisplayName = getPassengerDisplayName(pax, index);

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
                                  Ghế: <strong>{assignedSeat.seatCode}</strong>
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

              <section className="fuselage-canvas-card">
                {loadingSeats ? (
                  <div className="seatmap-loading-box">
                    <RefreshCw size={26} className="seatmap-spin-icon" />
                    <p>Đang tải sơ đồ ghế thực tế của chuyến bay {selectedFlight.flightNumber}...</p>
                  </div>
                ) : seatsError ? (
                  <div className="seatmap-error-box" role="alert">
                    <AlertTriangle size={28} />
                    <h3>Không thể tải sơ đồ ghế</h3>
                    <p>{seatsError}</p>
                    <button type="button" className="btn btn-primary" onClick={fetchSeats}>
                      <RefreshCw size={15} />
                      <span>Thử lại</span>
                    </button>
                  </div>
                ) : seats.length === 0 ? (
                  <div className="seatmap-error-box">
                    <Plane size={28} />
                    <h3>Chưa có dữ liệu sơ đồ ghế</h3>
                    <p>Chuyến bay hiện chưa có danh sách ghế khả dụng.</p>
                    <button type="button" className="btn btn-primary" onClick={fetchSeats}>
                      <RefreshCw size={15} />
                      <span>Tải lại</span>
                    </button>
                  </div>
                ) : (
                  <SeatMapFuselage
                    seats={seats}
                    activePassenger={activePassenger}
                    passengerSeats={passengerSeats}
                    passengers={passengers}
                    onSelectSeat={handleSelectSeat}
                    onUnselectSeat={handleUnselectSeat}
                  />
                )}
              </section>
            </main>

            <aside className="seatmap-sidebar-column">
              <div className="seatmap-sidebar-sticky-wrapper">
                <BookingSeatSummaryCard
                  activePassengerId={activePassengerId}
                  onSelectPassenger={(paxId) => setActivePassengerId(paxId)}
                  onProceedToPayment={handleProceedToPayment}
                  isSubmitting={isInitiating}
                />
              </div>
            </aside>
          </div>
        )}
      </div>
    </div>
  );
}
