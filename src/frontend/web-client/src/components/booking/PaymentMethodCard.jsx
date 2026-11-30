import React from "react";
import {
  ShieldCheck,
  CheckCircle2,
  Circle,
  Plane,
  User,
  Phone,
  Mail,
} from "lucide-react";
import { useBookingStore } from "../../stores/useBookingStore";
import { useSearchStore } from "../../stores/useSearchStore";
import {
  formatTimeOnly,
  formatFlightDate,
  getPassengerDisplayName,
} from "./bookingFormatters";
import "./PaymentMethodCard.css";

export default function PaymentMethodCard() {
  const {
    paymentMethod,
    setPaymentMethod,
    passengers,
    passengerSeats,
    contactInfo,
    bookingId,
  } = useBookingStore();
  const { selectedFlight, fromAirport, toAirport, departureDate } =
    useSearchStore();

  const flight = selectedFlight;
  const depIata =
    flight?.departure?.iataCode ||
    flight?.departureAirport?.iataCode ||
    fromAirport?.iataCode ||
    "";
  const depCity =
    flight?.departure?.city ||
    flight?.departureAirport?.city ||
    fromAirport?.city ||
    depIata;
  const depTime = formatTimeOnly(
    flight?.departure?.time || flight?.departureTime,
  );

  const arrIata =
    flight?.arrival?.iataCode ||
    flight?.arrivalAirport?.iataCode ||
    toAirport?.iataCode ||
    "";
  const arrCity =
    flight?.arrival?.city ||
    flight?.arrivalAirport?.city ||
    toAirport?.city ||
    arrIata;
  const arrTime = formatTimeOnly(flight?.arrival?.time || flight?.arrivalTime);

  const flightDateStr =
    departureDate ||
    (flight?.departure?.time && flight.departure.time.includes("T")
      ? flight.departure.time.split("T")[0]
      : "");

  return (
    <div className="payment-method-card-wrapper">
      <section
        className="payment-method-box"
        aria-label="Lựa chọn phương thức thanh toán"
      >
        <div className="payment-method-header">
          <h2>Chọn phương thức thanh toán</h2>
          <p className="payment-method-subtitle">
            Giao dịch được xử lý an toàn qua cổng thanh toán liên kết trực tiếp
          </p>
        </div>

        <div className="payment-options-list">
          {/* MOMO */}
          <div
            className={`payment-option-card ${paymentMethod === "MOMO" ? "is-selected" : ""}`}
            onClick={() => setPaymentMethod("MOMO")}
            onKeyDown={(e) => {
              if (e.key === "Enter" || e.key === " ") {
                e.preventDefault();
                setPaymentMethod("MOMO");
              }
            }}
            role="radio"
            aria-checked={paymentMethod === "MOMO"}
            tabIndex={0}
          >
            <div className="option-radio-indicator">
              {paymentMethod === "MOMO" ? (
                <CheckCircle2
                  size={22}
                  className="radio-icon checked momo-checked"
                />
              ) : (
                <Circle size={22} className="radio-icon unchecked" />
              )}
            </div>

            <div className="option-brand-logo momo-logo"></div>

            <div className="option-info-col">
              <div className="option-title-row">
                <span className="option-title">Ví điện tử MoMo</span>
                <span className="option-badge-tag pink">
                  Thanh toán tức thì
                </span>
              </div>
              <p className="option-description">
                Thanh toán nhanh qua cổng Sandbox MoMo. Miễn phí giao dịch và
                xác nhận tức thì.
              </p>
            </div>
          </div>

          {/* STRIPE */}
          <div
            className={`payment-option-card ${paymentMethod === "STRIPE" ? "is-selected" : ""}`}
            onClick={() => setPaymentMethod("STRIPE")}
            onKeyDown={(e) => {
              if (e.key === "Enter" || e.key === " ") {
                e.preventDefault();
                setPaymentMethod("STRIPE");
              }
            }}
            role="radio"
            aria-checked={paymentMethod === "STRIPE"}
            tabIndex={0}
          >
            <div className="option-radio-indicator">
              {paymentMethod === "STRIPE" ? (
                <CheckCircle2
                  size={22}
                  className="radio-icon checked stripe-checked"
                />
              ) : (
                <Circle size={22} className="radio-icon unchecked" />
              )}
            </div>

            <div className="option-brand-logo stripe-logo"></div>

            <div className="option-info-col">
              <div className="option-title-row">
                <span className="option-title">
                  Thẻ quốc tế (Stripe Checkout)
                </span>
                <span className="option-badge-tag blue">Visa / Mastercard</span>
              </div>
              <p className="option-description">
                Thanh toán an toàn bằng thẻ quốc tế qua cổng Stripe Checkout với
                xác thực webhook HMAC.
              </p>
            </div>
          </div>
        </div>
      </section>

      <section
        className="booking-recap-box"
        aria-label="Thông tin vé và người nhận"
      >
        <div className="recap-header-title">
          <Plane size={18} className="plane-icon" />
          <span>Kiểm tra lại thông tin vé & liên hệ trước khi thanh toán</span>
          {bookingId && (
            <span className="recap-booking-id-pill">
              Mã đặt chỗ: {bookingId.slice(0, 8)}…
            </span>
          )}
        </div>

        {flight && (
          <div className="recap-flight-segment">
            <div className="recap-route">
              <strong>
                {depCity} ({depIata})
              </strong>
              <span className="route-arrow">➔</span>
              <strong>
                {arrCity} ({arrIata})
              </strong>
              <span className="recap-flight-number">
                • {flight.flightNumber} (
                {flight.airline?.name || flight.airlineName || ""})
              </span>
            </div>
            <div className="recap-flight-meta">
              <span>{formatFlightDate(flightDateStr)}</span>
              <span> • </span>
              <span>
                {depTime} - {arrTime}
              </span>
            </div>
          </div>
        )}

        <div className="recap-passengers-section">
          <div className="recap-sub-label">Hành khách & Chỗ ngồi:</div>
          <div className="recap-passengers-grid">
            {passengers.map((pax, index) => {
              const seat = passengerSeats[pax.id];
              const paxName = getPassengerDisplayName(pax, index);
              return (
                <div key={pax.id || index} className="recap-pax-item">
                  <div className="recap-pax-name">
                    <User size={14} className="user-icon" />
                    <span>{paxName}</span>
                    <span className="pax-type-badge">
                      ({pax.typeLabel || "Người lớn"})
                    </span>
                  </div>
                  <div className="recap-pax-seat">
                    Ghế: <strong>{seat?.seatCode || "Chưa gán"}</strong>
                    {seat?.desc && (
                      <span className="seat-sub-desc">({seat.desc})</span>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        <div className="recap-contact-section">
          <div className="recap-sub-label">Người nhận vé điện tử:</div>
          <div className="recap-contact-row">
            <span>
              <strong>{contactInfo.fullName || "Chưa cập nhật"}</strong>
            </span>
            <span>•</span>
            <span className="contact-item">
              <Phone size={13} /> {contactInfo.phone || "Chưa cập nhật"}
            </span>
            <span>•</span>
            <span className="contact-item">
              <Mail size={13} /> {contactInfo.email || "Chưa cập nhật"}
            </span>
          </div>
        </div>
      </section>
    </div>
  );
}
