import React from 'react';
import { Plane, Luggage, Clock, ShieldCheck, QrCode, AlertCircle, Info, Calendar, MapPin } from 'lucide-react';
import './BoardingPassTicket.css';

// SVG Barcode mimicking IATA Code 128 / PDF417 for genuine tickets
function AviationBarcode({ value }) {
  const bars = [
    2, 1, 3, 1, 1, 2, 4, 1, 2, 2, 1, 3, 2, 1, 1, 4, 2, 1, 3, 2,
    1, 2, 3, 1, 4, 1, 2, 1, 3, 2, 1, 1, 3, 2, 4, 1, 1, 2, 3, 1,
    2, 3, 1, 2, 1, 4, 2, 1, 3, 1, 2, 2, 4, 1, 1, 3, 2, 1, 4, 2,
    1, 2, 3, 1, 2, 4, 1, 1, 3, 2, 1, 4, 2, 1, 2, 3, 1, 2, 4, 1,
    3, 1, 2, 2, 1, 4, 2, 1, 3, 2, 1, 2, 3, 1, 4, 1, 2, 1, 3, 2,
    2, 1, 3, 1, 2, 4, 1, 2, 1, 3, 2, 1, 1, 4, 2, 1, 3, 2, 1, 2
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
          height={42}
          fill="currentColor"
        />
      );
    }
    return null;
  });

  return (
    <div className="aviation-barcode-wrap">
      <svg
        viewBox={`0 0 ${currentX} 44`}
        preserveAspectRatio="none"
        className="aviation-barcode-svg"
      >
        {rects}
      </svg>
      {value && <div className="aviation-barcode-string">{value}</div>}
    </div>
  );
}

// Extract standard "HH:mm" from any time format (ISO timestamp, Date string, or HH:mm)
export const extractFlightTime = (timeVal, fallback = '22:40') => {
  if (!timeVal) return fallback;
  const str = String(timeVal).trim();
  const isoMatch = str.match(/T(\d{2}):(\d{2})/);
  if (isoMatch) {
    return `${isoMatch[1]}:${isoMatch[2]}`;
  }
  const timeMatch = str.match(/(\d{1,2}):(\d{2})/);
  if (timeMatch) {
    return `${timeMatch[1].padStart(2, '0')}:${timeMatch[2]}`;
  }
  return fallback;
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

// Standardized Vietnamese date format with leading zeros: "T2, 09/11/2026"
export const formatAviationDate = (dateInput) => {
  if (!dateInput) return '';
  const d = dateInput instanceof Date ? dateInput : new Date(dateInput);
  if (isNaN(d.getTime())) return '';
  const day = String(d.getDate()).padStart(2, '0');
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const year = d.getFullYear();
  const weekdays = ['CN', 'T2', 'T3', 'T4', 'T5', 'T6', 'T7'];
  const wd = weekdays[d.getDay()];
  return `${wd}, ${day}/${month}/${year}`;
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

// Calculate Departure Date & Arrival Date (including overnight +1 day)
export const getFlightSchedule = (flight, departureDate) => {
  const rawDep = flight.departure?.time || flight.departureTime;
  const rawArr = flight.arrival?.time || flight.arrivalTime;

  const depTime = extractFlightTime(rawDep, '08:00');
  const arrTime = extractFlightTime(rawArr, '10:00');

  // 1. Xác định ngày khởi hành (ưu tiên departureDate người dùng chọn, hoặc rawDep)
  let depDateObj = null;
  if (departureDate) {
    depDateObj = new Date(departureDate);
  } else if (rawDep && (rawDep.includes('T') || rawDep.includes('-'))) {
    depDateObj = new Date(rawDep);
  }
  if (!depDateObj || isNaN(depDateObj.getTime())) {
    depDateObj = new Date();
  }

  // 2. Kiểm tra chuyến bay có qua đêm hay không (Overnight flight)
  let isNextDay = false;

  // Nếu cả rawDep và rawArr đều là ISO datetime hợp lệ từ backend:
  if (rawDep && rawArr && rawDep.includes('T') && rawArr.includes('T')) {
    const rawDepObj = new Date(rawDep);
    const rawArrObj = new Date(rawArr);
    if (!isNaN(rawDepObj.getTime()) && !isNaN(rawArrObj.getTime())) {
      const diffMs = rawArrObj.getTime() - rawDepObj.getTime();
      const depDay = rawDepObj.getUTCDate();
      const arrDay = rawArrObj.getUTCDate();
      if (diffMs > 0 && (arrDay !== depDay || diffMs >= 12 * 3600 * 1000)) {
        isNextDay = true;
      }
    }
  }

  // Fallback so sánh theo giờ: nếu giờ đến nhỏ hơn giờ đi (vd: đi 23:00 đến 01:30 sáng hôm sau)
  if (!isNextDay) {
    const [depH, depM] = depTime.split(':').map(Number);
    const [arrH, arrM] = arrTime.split(':').map(Number);
    if (!isNaN(depH) && !isNaN(arrH)) {
      if (arrH < depH || (arrH === depH && arrM < depM)) {
        isNextDay = true;
      }
    }
  }

  // 3. Ngày đến PHẢI neo theo ngày khởi hành của chuyến bay
  const arrDateObj = new Date(depDateObj);
  if (isNextDay) {
    arrDateObj.setDate(arrDateObj.getDate() + 1);
  }

  const depDateFormatted = formatAviationDate(depDateObj);
  const arrDateFormatted = formatAviationDate(arrDateObj);

  return {
    depTime,
    arrTime,
    depDateFormatted,
    arrDateFormatted,
    isNextDay,
  };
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
  const depIata = flight.departure?.iataCode || flight.departureAirportCode || 'SGN';
  const depCity = flight.departure?.city || flight.departureCity || 'TP. Hồ Chí Minh';
  const arrIata = flight.arrival?.iataCode || flight.arrivalAirportCode || 'HAN';
  const arrCity = flight.arrival?.city || flight.arrivalCity || 'Hà Nội';
  const planeModel = flight.planeModel || flight.model || 'Airbus A321 Neo';
  const duration = flight.duration || '2 giờ 10 phút';

  const { depTime, arrTime, depDateFormatted, arrDateFormatted, isNextDay } =
    getFlightSchedule(flight, departureDate);
  const boardingTime = calculateBoardingTime(depTime);

  const paxList =
    passengers && passengers.length > 0
      ? passengers
      : [{ id: 'pax-1', firstName: 'Văn An', lastName: 'Nguyễn', title: 'MR' }];

  const isBusiness =
    cabinClass?.toUpperCase() === 'BUSINESS' ||
    cabinClass?.toUpperCase() === 'THƯƠNG GIA';

  // Format today's issue date
  const issueDateFormatted = formatAviationDate(new Date());

  return (
    <div className="printable-ticket-wrapper">
      {/* 1. Header chuẩn in vé (Trang trọng, hiển thị trên đầu bản in/màn hình) */}
      <div className="print-official-header">
        <div className="official-header-left">
          <div className="official-brand-row">
            <span className="official-logo-icon">✈</span>
            <span className="official-company-name">AERO_SOA FLIGHT SERVICES</span>
          </div>
          <p className="official-doc-title">
            VÉ ĐIỆN TỬ &amp; THẺ LÊN MÁY BAY • ELECTRONIC TICKET &amp; BOARDING PASS
          </p>
        </div>
        <div className="official-header-right">
          <div className="pnr-summary-box">
            <span className="lbl">MÃ ĐẶT CHỖ (PNR):</span>
            <span className="val">{pnr}</span>
          </div>
          <div className="ticket-issue-date">
            Ngày xuất vé: {issueDateFormatted}
          </div>
        </div>
      </div>

      {/* 2. Danh sách Thẻ Boarding Pass */}
      <div className="boarding-passes-stack">
        {paxList.map((pax, index) => {
          const seat = passengerSeats[pax.id] || { seatCode: `${12 + index}A` };
          const paxDisplayName = formatPassengerName(pax, contactInfo?.fullName || 'NGUYỄN VĂN AN');

          // Ticket number: chỉ hiển thị nếu backend có cấp, KHÔNG tự chế định dạng giả
          const realTicketNumber = pax.ticketNumber || pax.ticketId || null;
          const isRealTicket = Boolean(realTicketNumber);

          // Cửa ra máy bay & số thứ tự: nếu chưa phân thì ghi rõ để tránh gây hiểu nhầm
          const gate = flight.gate || pax.gate || 'Chưa công bố';
          const isGateAssigned = gate !== 'Chưa công bố' && gate !== '--';
          const seqNum = pax.sequenceNumber || pax.seq || null;

          return (
            <div key={pax.id || index} className="boarding-pass-card">
              {/* === DẢI HEADER LIỀN MẠCH TOÀN VÉ === */}
              <div className={`bp-card-header ${isBusiness ? 'business' : 'economy'}`}>
                {/* Header bên Thẻ chính */}
                <div className="bp-header-main">
                  <div className="bp-carrier-brand">
                    <span className="bp-carrier-dot" />
                    <strong>{airlineName}</strong>
                    <span className="bp-flight-chip">{flightNumber}</span>
                  </div>
                  <div className="bp-header-badges">
                    {!isRealTicket && <span className="bp-sample-pill">Vé mẫu • Preview</span>}
                    <div className="bp-class-badge">
                      <span>{isBusiness ? 'THƯƠNG GIA • BUSINESS' : 'PHỔ THÔNG • ECONOMY'}</span>
                    </div>
                  </div>
                </div>

                {/* Vạch chia Header */}
                <div className="bp-header-divider" />

                {/* Header bên Cuống vé */}
                <div className="bp-header-stub">
                  <span>CUỐNG VÉ HÀNH KHÁCH</span>
                  <span className="bp-flight-chip small">{flightNumber}</span>
                </div>
              </div>

              {/* === THÂN VÉ (CARD BODY) === */}
              <div className="bp-card-body-row">
                {/* 1. THẺ CHÍNH (MAIN BOARDING PASS) */}
                <div className="bp-main-coupon">
                  {/* Tên hành khách & Mã PNR */}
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

                  {/* Lộ trình bay lớn (Đầy đủ Giờ đi, Ngày đi & Giờ đến, Ngày đến) */}
                  <div className="bp-route-row">
                    {/* Điểm Khởi Hành (Departure Endpoint) */}
                    <div className="bp-airport-block">
                      <span className="bp-endpoint-tag">KHỞI HÀNH / DEPARTURE</span>
                      <span className="bp-airport-iata">{depIata}</span>
                      <span className="bp-airport-city">
                        <MapPin size={13} style={{ display: 'inline', verticalAlign: 'middle', marginRight: '3px' }} />
                        {depCity}
                      </span>
                      <div className="bp-datetime-stack">
                        <span className="bp-airport-time">{depTime}</span>
                        <span className="bp-airport-date">
                          <Calendar size={13} style={{ display: 'inline', verticalAlign: 'middle', marginRight: '4px' }} />
                          {depDateFormatted}
                        </span>
                      </div>
                    </div>

                    {/* Vạch Lộ Trình & Thời Lượng Bay */}
                    <div className="bp-flight-arrow-block">
                      <span className="bp-duration-tag">{duration}</span>
                      <div className="bp-arrow-line">
                        <span className="bp-arrow-line-dot start" />
                        <span className="bp-arrow-line-dash" />
                        <div className="bp-plane-circle">
                          <Plane size={18} className="bp-plane-icon" />
                        </div>
                        <span className="bp-arrow-line-dash" />
                        <span className="bp-arrow-line-dot end" />
                      </div>
                      <span className="bp-flight-type">Bay thẳng</span>
                    </div>

                    {/* Điểm Đến (Arrival Endpoint) */}
                    <div className="bp-airport-block text-right">
                      <span className="bp-endpoint-tag right">ĐIỂM ĐẾN / ARRIVAL</span>
                      <span className="bp-airport-iata">{arrIata}</span>
                      <span className="bp-airport-city">
                        {arrCity}
                        <MapPin size={13} style={{ display: 'inline', verticalAlign: 'middle', marginLeft: '3px' }} />
                      </span>
                      <div className="bp-datetime-stack align-right">
                        <div className="bp-time-with-badge">
                          <span className="bp-airport-time">{arrTime}</span>
                          {isNextDay && <span className="bp-nextday-badge">+1 ngày</span>}
                        </div>
                        <span className="bp-airport-date">
                          <Calendar size={13} style={{ display: 'inline', verticalAlign: 'middle', marginRight: '4px' }} />
                          {arrDateFormatted}
                        </span>
                      </div>
                    </div>
                  </div>

                  {/* Bảng thông số khai thác trọng yếu: Cửa, Giờ lên máy bay, Số ghế, Ngày bay */}
                  <div className="bp-ops-grid">
                    <div className="bp-ops-box">
                      <span className="bp-ops-label">NGÀY BAY / DATE</span>
                      <span className="bp-ops-val date">{depDateFormatted}</span>
                    </div>

                    <div className="bp-ops-box highlight-gate">
                      <span className="bp-ops-label">CỬA / GATE</span>
                      <span className={`bp-ops-val gate ${!isGateAssigned ? 'unassigned' : ''}`}>
                        {gate}
                      </span>
                    </div>

                    <div className="bp-ops-box highlight-time">
                      <span className="bp-ops-label">GIỜ LÊN MÁY BAY / BOARDING</span>
                      <span className="bp-ops-val time">{boardingTime}</span>
                    </div>

                    <div className="bp-ops-box highlight-seat">
                      <span className="bp-ops-label">SỐ GHẾ / SEAT</span>
                      <span className="bp-ops-val seat">{seat?.seatCode || '12A'}</span>
                    </div>
                  </div>

                  {/* Thông số an ninh & máy bay */}
                  <div className="bp-meta-strip">
                    <span><strong>ZONE:</strong> {isBusiness ? '1' : '2'}</span>
                    {seqNum && (
                      <>
                        <span>•</span>
                        <span><strong>SEQ:</strong> {seqNum}</span>
                      </>
                    )}
                    <span>•</span>
                    <span><strong>TÀU BAY:</strong> {planeModel}</span>
                    {realTicketNumber && (
                      <>
                        <span>•</span>
                        <span><strong>SỐ VÉ ĐIỆN TỬ:</strong> {realTicketNumber}</span>
                      </>
                    )}
                  </div>

                  {/* Vùng Barcode / QR: chỉ hiển thị barcode thật nếu đã có số vé thực tế */}
                  <div className="bp-barcode-footer">
                    <div className="bp-barcode-col">
                      {isRealTicket ? (
                        <AviationBarcode value={`TKT:${realTicketNumber} PNR:${pnr}`} />
                      ) : (
                        <div className="bp-sample-ticket-notice">
                          <span className="bp-sample-tag">THẺ LÊN MÁY BAY ĐIỆN TỬ</span>
                          <p>
                            Quý khách vui lòng xuất trình mã PNR tại quầy thủ tục sân bay để nhận thẻ lên tàu bay chính thức.
                          </p>
                        </div>
                      )}
                    </div>
                    <div className="bp-qr-col">
                      <div className="bp-qr-frame">
                        <QrCode size={56} className="bp-qr-icon" />
                      </div>
                      <span className="bp-qr-label">
                        {isRealTicket ? 'Quét tại Gate & An ninh' : 'Mã xác thực PNR'}
                      </span>
                    </div>
                  </div>

                  {/* Cảnh báo giờ đóng cửa */}
                  <div className="bp-gate-close-warning">
                    <AlertCircle size={15} style={{ flexShrink: 0 }} />
                    <span>
                      Cửa ra máy bay đóng <strong>15 phút</strong> trước giờ khởi hành ({depTime}). Quý khách vui lòng có mặt tại cửa trước <strong>{boardingTime}</strong>.
                    </span>
                  </div>
                </div>

                {/* 2. RÃNH ĐỨT XÉ VÉ (PERFORATED TEAR-OFF LINE) */}
                <div className="bp-perforated-divider">
                  <div className="bp-dash-line" />
                  <div className="bp-scissors-icon">✂</div>
                </div>

                {/* 3. CUỐNG VÉ HÀNH KHÁCH (PASSENGER STUB - TINH GỌN, CÂN ĐỐI) */}
                <div className="bp-passenger-stub">
                  <div className="stub-body">
                    <div className="stub-field">
                      <span className="stub-label">HÀNH KHÁCH / PASSENGER</span>
                      <span className="stub-val-pax">{paxDisplayName}</span>
                    </div>

                    <div className="stub-field">
                      <span className="stub-label">CHẶNG BAY &amp; NGÀY / ROUTE &amp; DATE</span>
                      <span className="stub-val-route">{depIata} ✈ {arrIata}</span>
                      <span className="stub-val-date">{depDateFormatted}</span>
                    </div>

                    {/* Cửa & Giờ lên máy bay */}
                    <div className="stub-grid-2">
                      <div className="stub-box-item">
                        <span className="stub-label">CỬA / GATE</span>
                        <span className={`stub-val-bold ${!isGateAssigned ? 'unassigned' : ''}`}>
                          {gate}
                        </span>
                      </div>
                      <div className="stub-box-item">
                        <span className="stub-label">LÊN MÁY BAY</span>
                        <span className="stub-val-bold text-accent">{boardingTime}</span>
                      </div>
                    </div>

                    {/* Số ghế nổi bật */}
                    <div className="stub-seat-highlight">
                      <div>
                        <span className="stub-seat-label">SỐ GHẾ / SEAT</span>
                        <div className="stub-seat-val">{seat?.seatCode || '12A'}</div>
                      </div>
                      <span className="stub-class-label">{isBusiness ? 'BUSINESS' : 'ECONOMY'}</span>
                    </div>

                    {/* Mã PNR */}
                    <div className="stub-pnr-row">
                      <span>PNR: <strong>{pnr}</strong></span>
                      {realTicketNumber && <span>VÉ: <strong>{realTicketNumber}</strong></span>}
                    </div>

                    {/* Lời dặn cuống vé */}
                    <div className="stub-hint-box">
                      <Info size={14} style={{ flexShrink: 0, color: 'var(--primary)' }} />
                      <span className="stub-keep-hint">
                        Vui lòng giữ cuống vé cùng CCCD/Hộ chiếu trong suốt chuyến bay.
                      </span>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {/* 3. Bảng quy định hành lý & Điều kiện vận chuyển */}
      <div className="ticket-rules-and-notice-card">
        <div className="rules-section-title">
          <Info size={18} />
          <span>THÔNG TIN QUAN TRỌNG VÀ QUY ĐỊNH HÀNH TRÌNH / IMPORTANT NOTICE</span>
        </div>

        <div className="rules-grid">
          <div className="rule-box">
            <div className="rule-box-header">
              <Luggage size={18} className="rule-icon" />
              <strong>Tiêu chuẩn hành lý miễn cước</strong>
            </div>
            <ul>
              <li><strong>Hành lý xách tay:</strong> 01 kiện chính (tối đa 07kg/khách, kích thước tối đa 56x36x23cm).</li>
              <li><strong>Hành lý ký gửi:</strong> 01 kiện tiêu chuẩn 23kg theo hạng đặt chỗ {isBusiness ? 'Thương gia (32kg)' : 'Phổ thông'}.</li>
              <li>Không để sạc dự phòng, pin lithium, kim loại quý hoặc giấy tờ tùy thân trong hành lý ký gửi.</li>
            </ul>
          </div>

          <div className="rule-box">
            <div className="rule-box-header">
              <Clock size={18} className="rule-icon" />
              <strong>Thời gian làm thủ tục tại sân bay</strong>
            </div>
            <ul>
              <li><strong>Quầy làm thủ tục:</strong> Mở trước 02 giờ và đóng trước <strong>40 phút</strong> so với giờ cất cánh chuyến bay nội địa.</li>
              <li><strong>Cửa ra máy bay (Gate):</strong> Có mặt trước <strong>30 phút</strong>; cửa sẽ đóng trước <strong>15 phút</strong>.</li>
              <li>Xuất trình vé điện tử cùng Căn cước công dân/Hộ chiếu bản gốc hợp lệ tại cổng an ninh.</li>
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
              <span className="audit-val text-brand-status">
                <ShieldCheck size={16} style={{ display: 'inline', verticalAlign: 'middle', marginRight: '4px' }} />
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
