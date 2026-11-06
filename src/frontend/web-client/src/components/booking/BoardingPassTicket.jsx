import React from 'react';
import { Plane, Luggage, Clock, ShieldCheck, QrCode, AlertCircle, Info } from 'lucide-react';
import './BoardingPassTicket.css';

// SVG Barcode mimicking IATA Code 128 / PDF417
function AviationBarcode({ value }) {
  const bars = [
    2, 1, 3, 1, 1, 2, 4, 1, 2, 2, 1, 3, 2, 1, 1, 4, 2, 1, 3, 2,
    1, 2, 3, 1, 4, 1, 2, 1, 3, 2, 1, 1, 3, 2, 4, 1, 1, 2, 3, 1,
    2, 3, 1, 2, 1, 4, 2, 1, 3, 1, 2, 2, 4, 1, 1, 3, 2, 1, 4, 2,
    1, 2, 3, 1, 2, 4, 1, 1, 3, 2, 1, 4, 2, 1, 2, 3, 1, 2, 4, 1,
    3, 1, 2, 2, 1, 4, 2, 1, 3, 2, 1, 2, 3, 1, 4, 1, 2, 1, 3, 2
  ];

  let currentX = 0;
  const rects = bars.map((width, idx) => {
    const x = currentX;
    currentX += width + (idx % 2 === 0 ? 1.5 : 2);
    if (idx % 2 === 0) {
      return (
        <rect
          key={idx}
          x={x}
          y={0}
          width={width}
          height={38}
          fill="#111827"
        />
      );
    }
    return null;
  });

  return (
    <div className="aviation-barcode-wrap">
      <svg
        viewBox={`0 0 ${currentX} 40`}
        preserveAspectRatio="none"
        className="aviation-barcode-svg"
      >
        {rects}
      </svg>
      <div className="aviation-barcode-string">{value}</div>
    </div>
  );
}

// Extract standard "HH:mm" from any time format (ISO timestamp, Date string, or HH:mm)
export const extractFlightTime = (timeVal, fallback = '22:40') => {
  if (!timeVal) return fallback;
  const str = String(timeVal).trim();
  // 1. Matches ISO timestamp with 'T': e.g. "2026-11-06T19:34:20.864803+00:00"
  const isoMatch = str.match(/T(\d{2}):(\d{2})/);
  if (isoMatch) {
    return `${isoMatch[1]}:${isoMatch[2]}`;
  }
  // 2. Matches standard time: "19:34" or "19:34:00"
  const timeMatch = str.match(/(\d{1,2}):(\d{2})/);
  if (timeMatch) {
    return `${timeMatch[1].padStart(2, '0')}:${timeMatch[2]}`;
  }
  return fallback;
};

// Remove Vietnamese accents for machine-readable barcode
const removeVietnameseTones = (str) => {
  if (!str) return '';
  return str
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .toUpperCase();
};

// Format passenger full name naturally in uppercase (e.g. "NGUYỄN VĂN AN")
export const formatPassengerName = (pax, fallbackName = 'NGUYỄN VĂN AN') => {
  if (!pax) return fallbackName;
  if (pax.fullName && pax.fullName.trim()) {
    return pax.fullName.trim().toUpperCase();
  }
  const parts = [pax.lastName, pax.firstName].filter(Boolean).map((s) => s.trim());
  if (parts.length > 0) {
    return parts.join(' ').toUpperCase();
  }
  return fallbackName;
};

// Calculate boarding time = departure time - 40 minutes
export const calculateBoardingTime = (depTimeFormatted) => {
  if (!depTimeFormatted || !depTimeFormatted.includes(':')) return '22:00';
  const parts = depTimeFormatted.split(':');
  let h = parseInt(parts[0], 10);
  let m = parseInt(parts[1], 10);
  if (isNaN(h) || isNaN(m)) return '22:00';
  let totalMin = h * 60 + m - 40;
  if (totalMin < 0) totalMin += 24 * 60;
  const bHours = Math.floor(totalMin / 60);
  const bMinutes = totalMin % 60;
  return `${String(bHours).padStart(2, '0')}:${String(bMinutes).padStart(2, '0')}`;
};

// Format concise duration e.g. "2 giờ 10 phút" -> "2h 10m"
export const formatDuration = (dur) => {
  if (!dur) return '2h 10m';
  return String(dur)
    .replace(/giờ/i, 'h')
    .replace(/phút/i, 'm')
    .replace(/\s+/g, ' ')
    .trim();
};

// Format flight date: weekday, DD/MM/YYYY
export const extractFlightDate = (depDate, fallbackIso) => {
  const target = depDate || fallbackIso;
  if (!target) return 'Thứ Năm, 24/10/2026';
  try {
    const d = new Date(target);
    if (!isNaN(d.getTime())) {
      return d.toLocaleDateString('vi-VN', {
        weekday: 'short',
        day: '2-digit',
        month: '2-digit',
        year: 'numeric',
      });
    }
  } catch {}
  return String(target);
};

export default function BoardingPassTicket({
  pnr = 'AERO88F9',
  flight = {},
  passengers = [],
  passengerSeats = {},
  departureDate,
  paymentDetails = {},
  cabinClass = 'ECONOMY',
  contactInfo = {},
}) {
  const flightNumber = flight.flightNumber || flight.flightId || 'VN-210';
  const airlineName = flight.airline?.name || 'Vietnam Airlines';
  const airlineCode = flight.airline?.code || flightNumber.slice(0, 2) || 'VN';
  const depIata = flight.departure?.iataCode || flight.departureAirportCode || 'SGN';
  const depCity = flight.departure?.city || flight.departureCity || 'TP. Hồ Chí Minh';
  const arrIata = flight.arrival?.iataCode || flight.arrivalAirportCode || 'HAN';
  const arrCity = flight.arrival?.city || flight.arrivalCity || 'Hà Nội';
  const duration = formatDuration(flight.duration);
  const planeModel = flight.planeModel || 'Airbus A321 Neo';

  // Format clean HH:mm times
  const rawDepTime = flight.departure?.time || flight.departureTime;
  const rawArrTime = flight.arrival?.time || flight.arrivalTime;
  const depTime = extractFlightTime(rawDepTime, '22:40');
  const arrTime = extractFlightTime(rawArrTime, '00:50');
  const boardingTime = calculateBoardingTime(depTime);
  const formattedDate = extractFlightDate(departureDate, rawDepTime);

  const paxList =
    passengers && passengers.length > 0
      ? passengers
      : [{ id: 'pax-1', firstName: 'Văn An', lastName: 'Nguyễn', title: 'MR' }];

  const isBusiness =
    cabinClass?.toUpperCase() === 'BUSINESS' ||
    cabinClass?.toUpperCase() === 'THƯƠNG GIA';

  return (
    <div className="printable-ticket-wrapper">
      {/* 1. Header chuẩn in vé (Chỉ hiện khi Print hoặc trên đầu thẻ) */}
      <div className="print-official-header">
        <div className="official-header-left">
          <div className="official-brand-row">
            <span className="official-logo-icon">✈</span>
            <span className="official-company-name">AERO_SOA FLIGHT SERVICES</span>
          </div>
          <p className="official-doc-title">
            VÉ ĐIỆN TỬ &amp; THẺ LÊN TÀU BAY • ELECTRONIC TICKET &amp; BOARDING PASS
          </p>
        </div>
        <div className="official-header-right">
          <div className="pnr-summary-box">
            <span className="lbl">MÃ ĐẶT CHỖ / PNR:</span>
            <span className="val">{pnr}</span>
          </div>
          <div className="ticket-issue-date">
            Ngày xuất vé: {new Date().toLocaleDateString('vi-VN')}
          </div>
        </div>
      </div>

      {/* 2. Danh sách Boarding Passes */}
      <div className="boarding-passes-stack">
        {paxList.map((pax, index) => {
          const seat = passengerSeats[pax.id] || { seatCode: `${12 + index}A` };
          const paxDisplayName = formatPassengerName(pax, contactInfo?.fullName || 'NGUYỄN VĂN AN');
          const bcbpName = removeVietnameseTones(paxDisplayName).replace(/[^A-Z]/g, '');
          const seqNum = String(index + 38).padStart(3, '0');
          const gate = '08';
          const ticketNumber = `738-${String(pnr).replace(/[^0-9A-Z]/gi, '')}0${index + 1}94`;
          const bcbpCode = `M1${bcbpName} E${pnr} ${depIata}${arrIata}${airlineCode} ${flightNumber.replace('-', '')} ${seqNum}Y${seat.seatCode}`;

          return (
            <div key={pax.id || index} className="boarding-pass-card">
              {/* === DẢI HEADER LIỀN MẠCH TOÀN VÉ (UNIFIED TOP HEADER RIBBON) === */}
              <div className={`bp-card-header ${isBusiness ? 'business' : 'economy'}`}>
                {/* Header Thẻ chính */}
                <div className="bp-header-main">
                  <div className="bp-carrier-brand">
                    <span className="bp-carrier-dot" />
                    <strong>{airlineName}</strong>
                    <span className="bp-flight-chip">{flightNumber}</span>
                  </div>
                  <div className="bp-class-badge">
                    <span>{isBusiness ? 'THƯƠNG GIA • BUSINESS' : 'PHỔ THÔNG • ECONOMY'}</span>
                  </div>
                </div>

                {/* Vạch phân chia Header */}
                <div className="bp-header-divider" />

                {/* Header Cuống vé */}
                <div className="bp-header-stub">
                  <span>CUỐNG VÉ HÀNH KHÁCH</span>
                  <span className="bp-flight-chip small">{flightNumber}</span>
                </div>
              </div>

              {/* === THÂN VÉ (BODY ROW CHỨA THẺ CHÍNH + VẠCH XÉ + CUỐNG VÉ) === */}
              <div className="bp-card-body-row">
                {/* 1. THẺ CHÍNH (MAIN COUPON) */}
                <div className="bp-main-coupon">
                  {/* Tên hành khách & PNR */}
                  <div className="bp-pax-row">
                    <div className="bp-field-item">
                      <span className="bp-field-label">TÊN HÀNH KHÁCH / PASSENGER NAME</span>
                      <span className="bp-field-pax-name">{paxDisplayName}</span>
                    </div>
                    <div className="bp-field-item text-right">
                      <span className="bp-field-label">MÃ ĐẶT CHỖ / PNR</span>
                      <span className="bp-field-pnr-code">{pnr}</span>
                    </div>
                  </div>

                  {/* Lộ trình bay lớn (Flight Visual Route) */}
                  <div className="bp-route-row">
                    <div className="bp-airport-block">
                      <span className="bp-airport-iata">{depIata}</span>
                      <span className="bp-airport-city">{depCity}</span>
                      <span className="bp-airport-time">{depTime}</span>
                    </div>

                    <div className="bp-flight-arrow-block">
                      <span className="bp-duration-tag">{duration}</span>
                      <div className="bp-arrow-line">
                        <span className="bp-arrow-line-dot start" />
                        <span className="bp-arrow-line-dash" />
                        <Plane size={15} className="bp-plane-icon" />
                        <span className="bp-arrow-line-dash" />
                        <span className="bp-arrow-line-dot end" />
                      </div>
                      <span className="bp-flight-type">Bay thẳng • Non-stop</span>
                    </div>

                    <div className="bp-airport-block text-right">
                      <span className="bp-airport-iata">{arrIata}</span>
                      <span className="bp-airport-city">{arrCity}</span>
                      <span className="bp-airport-time">{arrTime}</span>
                    </div>
                  </div>

                  {/* Bảng thông số bay trọng yếu: Date, Gate, Boarding Time, Seat */}
                  <div className="bp-ops-grid">
                    <div className="bp-ops-box">
                      <span className="bp-ops-label">NGÀY BAY / DATE</span>
                      <span className="bp-ops-val date">{formattedDate}</span>
                    </div>

                    <div className="bp-ops-box highlight-gate">
                      <span className="bp-ops-label">CỬA / GATE</span>
                      <span className="bp-ops-val gate">{gate}</span>
                    </div>

                    <div className="bp-ops-box highlight-time">
                      <span className="bp-ops-label">GIỜ LÊN TÀU / BOARDING</span>
                      <span className="bp-ops-val time">{boardingTime}</span>
                    </div>

                    <div className="bp-ops-box highlight-seat">
                      <span className="bp-ops-label">SỐ GHẾ / SEAT</span>
                      <span className="bp-ops-val seat">{seat?.seatCode || '12A'}</span>
                    </div>
                  </div>

                  {/* Thông số phụ: Zone, Seq, Tàu bay, Số vé */}
                  <div className="bp-meta-strip">
                    <span><strong>ZONE:</strong> 2</span>
                    <span>•</span>
                    <span><strong>SEQ:</strong> {seqNum}</span>
                    <span>•</span>
                    <span><strong>TÀU BAY:</strong> {planeModel}</span>
                    <span>•</span>
                    <span><strong>SỐ VÉ:</strong> {ticketNumber}</span>
                  </div>

                  {/* Vùng Barcode & QR Code */}
                  <div className="bp-barcode-footer">
                    <div className="bp-barcode-col">
                      <AviationBarcode value={bcbpCode} />
                    </div>
                    <div className="bp-qr-col">
                      <div className="bp-qr-frame">
                        <QrCode size={52} className="bp-qr-icon" />
                      </div>
                      <span className="bp-qr-label">Quét tại Gate</span>
                    </div>
                  </div>

                  {/* Lưu ý đóng cửa */}
                  <div className="bp-gate-close-warning">
                    <AlertCircle size={13} style={{ flexShrink: 0 }} />
                    <span>Cửa ra máy bay đóng <strong>15 phút</strong> trước giờ khởi hành. Quý khách vui lòng có mặt đúng giờ.</span>
                  </div>
                </div>

                {/* 2. ĐƯỜNG RÃNH ĐỨT XÉ VÉ (PERFORATED TEAR-OFF LINE) */}
                <div className="bp-perforated-divider">
                  <div className="bp-dash-line" />
                  <div className="bp-scissors-icon">✂</div>
                </div>

                {/* 3. CUỐNG VÉ HÀNH KHÁCH (PASSENGER STUB / RECEIPT) */}
                <div className="bp-passenger-stub">
                  <div className="stub-body">
                    <div className="stub-field">
                      <span className="stub-label">HÀNH KHÁCH / PASSENGER</span>
                      <span className="stub-val-pax">{paxDisplayName}</span>
                    </div>

                    <div className="stub-field">
                      <span className="stub-label">CHẶNG BAY / ROUTE</span>
                      <span className="stub-val-route">{depIata} ✈ {arrIata}</span>
                    </div>

                    <div className="stub-field">
                      <span className="stub-label">NGÀY BAY / DATE</span>
                      <span className="stub-val">{formattedDate}</span>
                    </div>

                    <div className="stub-grid-2">
                      <div className="stub-field">
                        <span className="stub-label">CỬA / GATE</span>
                        <span className="stub-val-bold">{gate}</span>
                      </div>
                      <div className="stub-field">
                        <span className="stub-label">GIỜ LÊN TÀU</span>
                        <span className="stub-val-bold text-accent">{boardingTime}</span>
                      </div>
                    </div>

                    <div className="stub-seat-highlight">
                      <span className="stub-seat-label">SỐ GHẾ / SEAT</span>
                      <span className="stub-seat-val">{seat?.seatCode || '12A'}</span>
                      <span className="stub-class-label">{isBusiness ? 'BUSINESS' : 'ECONOMY'}</span>
                    </div>

                    <div className="stub-pnr-row">
                      <span>PNR: <strong>{pnr}</strong></span>
                      <span>SEQ: <strong>{seqNum}</strong></span>
                    </div>

                    <div className="stub-qr-row">
                      <QrCode size={36} className="stub-mini-qr" />
                      <span className="stub-keep-hint">Giữ cuống vé này trong suốt chuyến bay</span>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {/* 3. Quy định hành lý & Hướng dẫn làm thủ tục */}
      <div className="ticket-rules-and-notice-card">
        <div className="rules-section-title">
          <Info size={16} />
          <span>THÔNG TIN QUAN TRỌNG VÀ QUY ĐỊNH HÀNH TRÌNH / IMPORTANT NOTICE</span>
        </div>

        <div className="rules-grid">
          <div className="rule-box">
            <div className="rule-box-header">
              <Luggage size={16} className="rule-icon" />
              <strong>Tiêu chuẩn hành lý miễn cước</strong>
            </div>
            <ul>
              <li><strong>Hành lý xách tay:</strong> 01 kiện chính (tối đa 07kg/khách, kích thước 56x36x23cm).</li>
              <li><strong>Hành lý ký gửi:</strong> 01 kiện tiêu chuẩn 23kg theo hạng đặt chỗ {isBusiness ? 'Thương gia (32kg)' : 'Phổ thông'}.</li>
              <li>Không mang theo vật phẩm nguy hiểm, pin sạc dự phòng trong hành lý ký gửi.</li>
            </ul>
          </div>

          <div className="rule-box">
            <div className="rule-box-header">
              <Clock size={16} className="rule-icon" />
              <strong>Thời gian làm thủ tục tại sân bay</strong>
            </div>
            <ul>
              <li><strong>Quầy thủ tục:</strong> Mở trước 02 giờ và đóng trước <strong>40 phút</strong> so với giờ cất cánh nội địa.</li>
              <li><strong>Cửa ra tàu bay (Gate):</strong> Có mặt tại cửa lên máy bay trước <strong>30 phút</strong>; cửa đóng trước <strong>15 phút</strong>.</li>
              <li>Xuất trình vé điện tử cùng Căn cước công dân/Hộ chiếu hợp lệ tại cửa an ninh.</li>
            </ul>
          </div>
        </div>

        {/* Thông tin biên nhận thanh toán */}
        {paymentDetails && (
          <div className="ticket-payment-audit-strip">
            <div className="audit-item">
              <span className="audit-lbl">Phương thức:</span>
              <span className="audit-val">{paymentDetails.paymentMethod || 'VNPAY-QR'}</span>
            </div>
            <div className="audit-item">
              <span className="audit-lbl">Mã giao dịch:</span>
              <span className="audit-val font-mono">{paymentDetails.transactionId || 'AERO-TX-992144'}</span>
            </div>
            <div className="audit-item">
              <span className="audit-lbl">Tổng thanh toán:</span>
              <span className="audit-val font-bold text-accent">
                {Number(paymentDetails.totalAmount || 0).toLocaleString('vi-VN')} ₫
              </span>
            </div>
            <div className="audit-item">
              <span className="audit-lbl">Trạng thái vé:</span>
              <span className="audit-val text-success">
                <ShieldCheck size={14} style={{ display: 'inline', verticalAlign: 'middle', marginRight: '4px' }} />
                ĐÃ XÁC NHẬN (ISSUED)
              </span>
            </div>
          </div>
        )}

        <div className="ticket-legal-disclaimer">
          © {new Date().getFullYear()} AERO_SOA Airlines Alliance. Vé điện tử này có giá trị làm chứng từ vận chuyển hàng không theo quy định của Cục Hàng không Dân dụng Việt Nam và IATA.
        </div>
      </div>
    </div>
  );
}
