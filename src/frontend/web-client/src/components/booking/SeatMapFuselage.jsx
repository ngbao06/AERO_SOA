import React from 'react';
import { Lock, X, Check, ArrowUp } from 'lucide-react';
import { useToastStore } from '../../stores/useToastStore';
import {
  getSeatCategory,
  getSeatPositionDesc,
} from '../../data/seatLayoutData';
import './SeatMapFuselage.css';

export default function SeatMapFuselage({
  activePassenger,
  passengerSeats = {},
  passengers = [],
  onSelectSeat,
  onUnselectSeat,
  occupiedSeats = null,
  lockedSeats = null,
  cabinLayout = null,
}) {
  const activePaxId = activePassenger?.id;
  const showToast = useToastStore((state) => state.showToast);

  // Helper kiểm tra ghế đã bán hoặc bị khóa
  const isSeatOccupied = (code) => {
    if (occupiedSeats && occupiedSeats instanceof Set) return occupiedSeats.has(code);
    return false;
  };

  const isSeatLocked = (code) => {
    if (lockedSeats && lockedSeats instanceof Set) return lockedSeats.has(code);
    return false;
  };

  // Tạo map tra cứu nhanh: seatCode -> { passengerId, passengerName, passengerNumber }
  const seatAssignedMap = {};
  Object.entries(passengerSeats).forEach(([paxId, seatInfo]) => {
    if (seatInfo?.seatCode) {
      const p = passengers.find((item) => item.id === paxId);
      seatAssignedMap[seatInfo.seatCode] = {
        passengerId: paxId,
        passengerName: p?.firstName ? `${p.lastName} ${p.firstName}` : `Hành khách`,
        passengerNumber: p?.number || 1,
        isCurrentActive: paxId === activePaxId,
      };
    }
  });

  // Tách cấu hình khoang động từ cabinLayout (sections hoặc rows)
  const sections = cabinLayout?.sections;
  const layoutRows = cabinLayout?.rows;

  let bRows = [];
  let eRows = [];
  let bSeatsPerRow = ['A', 'C', 'D', 'G'];
  let eSeatsPerRow = ['A', 'B', 'C', 'D', 'E', 'F'];

  if (Array.isArray(sections) && sections.length > 0) {
    const businessSection = sections.find((s) => s.cabinClass?.toUpperCase() === 'BUSINESS');
    const economySection = sections.find((s) => s.cabinClass?.toUpperCase() === 'ECONOMY');
    if (businessSection?.seatsPerRow) bSeatsPerRow = businessSection.seatsPerRow;
    if (businessSection?.rows) bRows = businessSection.rows;
    if (economySection?.seatsPerRow) eSeatsPerRow = economySection.seatsPerRow;
    if (economySection?.rows) eRows = economySection.rows;
  } else if (Array.isArray(layoutRows) && layoutRows.length > 0) {
    const bColsSet = new Set();
    const eColsSet = new Set();
    layoutRows.forEach((r) => {
      const rNum = r.row || r.rowNumber;
      const rSeats = r.seats || [];
      const isBiz = rSeats.some((s) => (s.cabinClass || s.cabin_class || '').toUpperCase() === 'BUSINESS');
      if (isBiz) {
        bRows.push(rNum);
        rSeats.forEach((s) => {
          const letter = s.number ? s.number.replace(/\d+/g, '') : null;
          if (letter) bColsSet.add(letter);
        });
      } else {
        eRows.push(rNum);
        rSeats.forEach((s) => {
          const letter = s.number ? s.number.replace(/\d+/g, '') : null;
          if (letter) eColsSet.add(letter);
        });
      }
    });
    if (bColsSet.size > 0) bSeatsPerRow = Array.from(bColsSet).sort();
    if (eColsSet.size > 0) eSeatsPerRow = Array.from(eColsSet).sort();
  } else {
    bRows = [];
    eRows = [];
  }

  if (bRows.length === 0 && eRows.length === 0) {
    return (
      <div className="fuselage-empty-state" style={{ padding: '3rem 1.5rem', textAlign: 'center', color: '#64748b' }}>
        <p style={{ fontWeight: 600, fontSize: '1.1rem', marginBottom: '0.5rem', color: '#1e293b' }}>
          Không thể hiển thị sơ đồ ghế
        </p>
        <p style={{ fontSize: '0.9rem' }}>
          Sơ đồ ghế của tàu bay chưa được cấu hình hoặc đang được đồng bộ từ Flight Catalog Service.
        </p>
      </div>
    );
  }

  const bMid = Math.ceil(bSeatsPerRow.length / 2);
  const bLeftCols = bSeatsPerRow.slice(0, bMid);
  const bRightCols = bSeatsPerRow.slice(bMid);

  const eMid = Math.ceil(eSeatsPerRow.length / 2);
  const eLeftCols = eSeatsPerRow.slice(0, eMid);
  const eRightCols = eSeatsPerRow.slice(eMid);
  const exitRowsSet = new Set([12, 27]);

  const handleSeatClick = (seatCode, rowNum, colLetter, isBusiness) => {
    // 1. Kiểm tra nếu ghế đã bán
    if (isSeatOccupied(seatCode)) return;

    // 2. Kiểm tra nếu ghế đang bị người khác khóa
    if (isSeatLocked(seatCode)) return;

    // 3. Kiểm tra nếu chính hành khách đang chọn ghế này -> Click lại để hủy chọn
    const assignedInfo = seatAssignedMap[seatCode];
    if (assignedInfo && assignedInfo.isCurrentActive) {
      onUnselectSeat(activePaxId);
      return;
    }

    // 4. Nếu ghế đã được chọn bởi hành khách KHÁC cùng đoàn
    if (assignedInfo && !assignedInfo.isCurrentActive) {
      showToast(
        `Ghế ${seatCode} hiện đang được chọn bởi ${assignedInfo.passengerName}. Vui lòng chọn ghế khác!`,
        'warning'
      );
      return;
    }

    // 5. Chọn ghế cho hành khách hiện tại
    const category = getSeatCategory(rowNum, colLetter);
    const posDesc = getSeatPositionDesc(seatCode, isBusiness ? 'BUSINESS' : 'ECONOMY');
    onSelectSeat(seatCode, category, posDesc);
  };

  return (
    <div className="seatmap-fuselage-container" aria-label="Sơ đồ thân tàu bay Airbus A321">

      {/* Mũi máy bay & Buồng lái */}
      <div className="fuselage-nose-cone">
        <div className="cockpit-windows-cluster">
          <div className="cockpit-pane cockpit-pane-left" />
          <div className="cockpit-pane cockpit-pane-mid-left" />
          <div className="cockpit-pane cockpit-pane-mid-right" />
          <div className="cockpit-pane cockpit-pane-right" />
        </div>
        <div className="airplane-flight-heading">
          <ArrowUp size={14} strokeWidth={2.5} />
          <span>Đầu máy bay / Hướng bay</span>
        </div>
      </div>

      {/* Khu vực dịch vụ phía trước */}
      <div className="fuselage-facility-row">
        <span className="facility-badge">🚪 Cửa L1</span>
        <span className="facility-badge">🍳 Bếp Galley</span>
        <span className="facility-badge">🚻 WC Trước</span>
        <span className="facility-badge">🚪 Cửa R1</span>
      </div>

      {/* =====================================================================
          1. KHOANG THƯƠNG GIA (BUSINESS CLASS - CẤU HÌNH 2-2: A C - D G)
          ===================================================================== */}
      <div className="cabin-division-header business-header">
        <div className="cabin-division-title">Khoang Thương gia (Business Class)</div>
        <div className="cabin-division-subtitle">Cấu hình 2 - 2 • Ghế rộng rãi</div>
      </div>

      {/* Tiêu đề cột khoang Thương gia */}
      <div className="fuselage-col-letters-row">
        {bLeftCols.map((c) => (
          <div key={`b-col-${c}`} className="col-letter-box wide">{c}</div>
        ))}
        <div className="aisle-spacer-box" />
        {bRightCols.map((c) => (
          <div key={`b-col-${c}`} className="col-letter-box wide">{c}</div>
        ))}
      </div>

      {/* Các hàng ghế Thương gia */}
      {bRows.map((rowNum) => {
        return (
          <div key={`row-${rowNum}`} className="fuselage-seat-row">
            {/* Cặp ghế bên trái */}
            {bLeftCols.map((col) => {
              const seatCode = `${rowNum}${col}`;
              return renderSeatButton({
                seatCode,
                rowNum,
                col,
                isBusiness: true,
                isOccupied: isSeatOccupied(seatCode),
                isLocked: isSeatLocked(seatCode),
                seatAssignedMap,
                onSeatClick: () => handleSeatClick(seatCode, rowNum, col, true),
              });
            })}

            {/* Số hàng ở giữa lối đi */}
            <div className="fuselage-row-label">{rowNum}</div>

            {/* Cặp ghế bên phải */}
            {bRightCols.map((col) => {
              const seatCode = `${rowNum}${col}`;
              return renderSeatButton({
                seatCode,
                rowNum,
                col,
                isBusiness: true,
                isOccupied: isSeatOccupied(seatCode),
                isLocked: isSeatLocked(seatCode),
                seatAssignedMap,
                onSeatClick: () => handleSeatClick(seatCode, rowNum, col, true),
              });
            })}
          </div>
        );
      })}

      {/* =====================================================================
          VÁCH NGĂN KHOANG THƯƠNG GIA & PHỔ THÔNG
          ===================================================================== */}
      <div className="cabin-curtain-divider">
        <div className="curtain-line" />
        <span className="curtain-label">Vách ngăn khoang Phổ thông</span>
        <div className="curtain-line" />
      </div>

      {/* =====================================================================
          2. KHOANG PHỔ THÔNG (ECONOMY CLASS - CẤU HÌNH 3-3: A B C - D E F)
          ===================================================================== */}
      <div className="cabin-division-header economy-header">
        <div className="cabin-division-title">Khoang Phổ thông (Economy Class)</div>
        <div className="cabin-division-subtitle">Cấu hình 3 - 3 • Lối đi trung tâm</div>
      </div>

      {/* Tiêu đề cột khoang Phổ thông */}
      <div className="fuselage-col-letters-row">
        {eLeftCols.map((c) => (
          <div key={`e-col-${c}`} className="col-letter-box">{c}</div>
        ))}
        <div className="aisle-spacer-box" />
        {eRightCols.map((c) => (
          <div key={`e-col-${c}`} className="col-letter-box">{c}</div>
        ))}
      </div>

      {/* Các hàng ghế Phổ thông */}
      {eRows.map((rowNum) => {
        const isExitRow = exitRowsSet.has(rowNum);

        return (
          <React.Fragment key={`row-${rowNum}`}>
            {/* Nếu là hàng thoát hiểm -> Vẽ thanh chỉ báo cửa thoát hiểm EXIT */}
            {isExitRow && (
              <div className="fuselage-exit-row-banner">
                <span className="emergency-exit-sign">🚪 EXIT</span>
                <div className="emergency-exit-guideline">
                  <span>CỬA THOÁT HIỂM • ĐỂ CHÂN RỘNG</span>
                </div>
                <span className="emergency-exit-sign">EXIT 🚪</span>
              </div>
            )}

            <div className={`fuselage-seat-row ${isExitRow ? 'is-exit-row' : ''}`}>
              {/* Dãy ghế bên trái */}
              {eLeftCols.map((col) => {
                const seatCode = `${rowNum}${col}`;
                return renderSeatButton({
                  seatCode,
                  rowNum,
                  col,
                  isBusiness: false,
                  isOccupied: isSeatOccupied(seatCode),
                  isLocked: isSeatLocked(seatCode),
                  seatAssignedMap,
                  onSeatClick: () => handleSeatClick(seatCode, rowNum, col, false),
                });
              })}

              {/* Số hàng ở giữa lối đi */}
              <div className={`fuselage-row-label ${isExitRow ? 'exit-row-num' : ''}`}>
                {rowNum}
              </div>

              {/* Dãy ghế bên phải */}
              {eRightCols.map((col) => {
                const seatCode = `${rowNum}${col}`;
                return renderSeatButton({
                  seatCode,
                  rowNum,
                  col,
                  isBusiness: false,
                  isOccupied: isSeatOccupied(seatCode),
                  isLocked: isSeatLocked(seatCode),
                  seatAssignedMap,
                  onSeatClick: () => handleSeatClick(seatCode, rowNum, col, false),
                });
              })}
            </div>
          </React.Fragment>
        );
      })}

      {/* Khu vực dịch vụ phía sau */}
      <div className="fuselage-facility-row rear-facility">
        <span className="facility-badge">🚪 Cửa L2</span>
        <span className="facility-badge">🚻 WC Sau</span>
        <span className="facility-badge">🍳 Bếp Sau</span>
        <span className="facility-badge">🚪 Cửa R2</span>
      </div>
    </div>
  );
}

/**
 * Helper render từng nút ghế máy bay
 */
function renderSeatButton({
  seatCode,
  rowNum,
  col,
  isBusiness,
  isOccupied = false,
  isLocked = false,
  seatAssignedMap,
  onSeatClick,
}) {
  const assignedInfo = seatAssignedMap[seatCode];
  const isSelectedByActive = assignedInfo?.isCurrentActive;
  const isSelectedByOtherInBooking = assignedInfo && !assignedInfo.isCurrentActive;

  const category = getSeatCategory(rowNum, col);

  // Xác định class CSS
  let seatClasses = `fuselage-seat-item ${isBusiness ? 'business-seat' : ''} ${category.colorClass}`;

  if (isOccupied) {
    seatClasses += ' is-occupied';
  } else if (isLocked) {
    seatClasses += ' is-locked';
  } else if (isSelectedByActive) {
    seatClasses += ' is-selected-active';
  } else if (isSelectedByOtherInBooking) {
    seatClasses += ' is-selected-other-pax';
  }

  // Label phụ phí nhỏ bên dưới mã ghế
  let miniPriceLabel = '0 ₫';
  if (category.fee >= 500000) miniPriceLabel = '+500k';
  else if (category.fee >= 150000) miniPriceLabel = '+150k';
  else if (category.fee >= 80000) miniPriceLabel = '+80k';

  // Tooltip
  let tooltipText = `Ghế ${seatCode}`;
  if (isOccupied) {
    tooltipText += ' • Đã bán (Không khả dụng)';
  } else if (isLocked) {
    tooltipText += ' • Đang được khách khác giữ chỗ 5 phút';
  } else if (isSelectedByActive) {
    tooltipText += ' • Đang được bạn chọn (Nhấn để hủy)';
  } else if (isSelectedByOtherInBooking) {
    tooltipText += ` • Đã được chọn bởi ${assignedInfo.passengerName}`;
  } else {
    tooltipText += ` • ${category.label} (${category.fee === 0 ? 'Miễn phí' : `+${category.fee.toLocaleString('vi-VN')} ₫`})`;
  }

  return (
    <button
      key={seatCode}
      type="button"
      className={seatClasses}
      onClick={onSeatClick}
      disabled={isOccupied || isLocked}
      title={tooltipText}
      aria-label={tooltipText}
    >
      {/* Trạng thái đã bán */}
      {isOccupied && (
        <X size={14} strokeWidth={3} className="seat-occupied-x" />
      )}

      {/* Trạng thái bị khóa 5 phút */}
      {isLocked && !isOccupied && (
        <Lock size={12} className="seat-locked-icon" />
      )}

      {/* Đang chọn bởi hành khách hiện tại */}
      {isSelectedByActive && (
        <Check size={16} strokeWidth={3} className="seat-active-check" />
      )}

      {/* Đang chọn bởi hành khách khác cùng booking */}
      {isSelectedByOtherInBooking && (
        <span className="other-pax-num-badge">{assignedInfo.passengerNumber}</span>
      )}

      {/* Ghế trống khả dụng */}
      {!isOccupied && !isLocked && !isSelectedByActive && !isSelectedByOtherInBooking && (
        <>
          <span className="seat-code-text">{seatCode}</span>
          <span className="seat-price-mini-text">{miniPriceLabel}</span>
        </>
      )}
    </button>
  );
}
