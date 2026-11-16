import React, { useMemo } from 'react';
import { Lock, X, Check, ArrowUp } from 'lucide-react';
import { useToastStore } from '../../stores/useToastStore';
import {
  BUSINESS_COLUMNS,
  ECONOMY_COLUMNS,
  SEAT_CATEGORIES,
  getSeatCategory,
  getSeatPositionDesc,
  A321_CABIN_ROWS,
} from '../../data/seatLayoutData';
import './SeatMapFuselage.css';

const parseSeatCode = (seatNumber) => {
  const match = String(seatNumber || '').trim().match(/^(\d+)([A-Za-z]+)$/);
  if (!match) return null;
  return {
    rowNum: parseInt(match[1], 10),
    col: match[2].toUpperCase(),
  };
};

const sortColumns = (cols, preferredOrder) => {
  const unique = Array.from(new Set(cols));
  return unique.sort((a, b) => {
    const idxA = preferredOrder.indexOf(a);
    const idxB = preferredOrder.indexOf(b);
    if (idxA !== -1 && idxB !== -1) return idxA - idxB;
    if (idxA !== -1) return -1;
    if (idxB !== -1) return 1;
    return a.localeCompare(b);
  });
};

export default function SeatMapFuselage({
  seats = [],
  activePassenger,
  passengerSeats = {},
  passengers = [],
  onSelectSeat,
  onUnselectSeat,
}) {
  const activePaxId = activePassenger?.id;
  const showToast = useToastStore((state) => state.showToast);

  const seatByNumber = useMemo(() => {
    const map = {};
    seats.forEach((seat) => {
      if (seat?.seatNumber) {
        map[seat.seatNumber.toUpperCase()] = seat;
      }
    });
    return map;
  }, [seats]);

  const a321ExitRows = useMemo(() => {
    const set = new Set();
    A321_CABIN_ROWS.forEach((r) => {
      if (r.isExitRow) set.add(r.row);
    });
    return set;
  }, []);

  const cabinLayout = useMemo(() => {
    const businessRowSet = new Set();
    const economyRowSet = new Set();
    const businessColsRaw = [];
    const economyColsRaw = [];

    seats.forEach((seat) => {
      const parsed = parseSeatCode(seat?.seatNumber);
      if (!parsed) return;
      if (seat.cabinClass === 'BUSINESS') {
        businessRowSet.add(parsed.rowNum);
        businessColsRaw.push(parsed.col);
      } else {
        economyRowSet.add(parsed.rowNum);
        economyColsRaw.push(parsed.col);
      }
    });

    const businessCols = sortColumns(
      businessColsRaw.length > 0 ? businessColsRaw : BUSINESS_COLUMNS,
      BUSINESS_COLUMNS
    );
    const economyCols = sortColumns(
      economyColsRaw.length > 0 ? economyColsRaw : ECONOMY_COLUMNS,
      ECONOMY_COLUMNS
    );

    const splitAisle = (cols) => {
      const mid = Math.ceil(cols.length / 2);
      return {
        left: cols.slice(0, mid),
        right: cols.slice(mid),
      };
    };

    const businessRows = Array.from(businessRowSet).sort((a, b) => a - b);
    const economyRows = Array.from(economyRowSet)
      .sort((a, b) => a - b)
      .map((rowNum) => ({
        row: rowNum,
        isExitRow: a321ExitRows.has(rowNum),
      }));

    return {
      businessRows,
      businessSides: splitAisle(businessCols),
      economyRows,
      economySides: splitAisle(economyCols),
    };
  }, [seats, a321ExitRows]);

  const seatAssignedMap = useMemo(() => {
    const map = {};
    Object.entries(passengerSeats).forEach(([paxId, seatInfo]) => {
      if (seatInfo?.seatCode) {
        const p = passengers.find((item) => item.id === paxId);
        const paxName = p?.firstName
          ? `${p.lastName} ${p.firstName}`.trim()
          : p?.fullName || `Hành khách`;
        map[seatInfo.seatCode.toUpperCase()] = {
          passengerId: paxId,
          passengerName: paxName,
          passengerNumber: p?.number || 1,
          isCurrentActive: paxId === activePaxId,
        };
      }
    });
    return map;
  }, [passengerSeats, passengers, activePaxId]);

  const handleSeatClick = (seatCode, rowNum, colLetter, isBusiness) => {
    const seatObj = seatByNumber[seatCode];
    if (!seatObj) return;

    const isOccupied = seatObj.status === 'SOLD' || seatObj.status === 'BLOCKED';
    if (isOccupied) return;

    const isLocked = seatObj.status === 'LOCKED' || seatObj.temporarilyLocked === true;
    if (isLocked) return;

    const assignedInfo = seatAssignedMap[seatCode];
    if (assignedInfo && assignedInfo.isCurrentActive) {
      onUnselectSeat(activePaxId);
      return;
    }

    if (assignedInfo && !assignedInfo.isCurrentActive) {
      showToast(
        `Ghế ${seatCode} hiện đang được chọn bởi ${assignedInfo.passengerName}. Vui lòng chọn ghế khác!`,
        'warning'
      );
      return;
    }

    const effectiveCabin = seatObj.cabinClass || (isBusiness ? 'BUSINESS' : 'ECONOMY');
    const category =
      effectiveCabin === 'BUSINESS' ? SEAT_CATEGORIES.BUSINESS : getSeatCategory(rowNum, colLetter);
    const posDesc = getSeatPositionDesc(seatCode, effectiveCabin);
    onSelectSeat(seatCode, category, posDesc, seatObj);
  };

  const renderRowSeats = (cols, rowNum, isBusiness) =>
    cols.map((col) => {
      const seatCode = `${rowNum}${col}`;
      const seatObj = seatByNumber[seatCode];
      return renderSeatButton({
        seatCode,
        seatObj,
        rowNum,
        col,
        isBusiness,
        seatAssignedMap,
        onSeatClick: () => handleSeatClick(seatCode, rowNum, col, isBusiness),
      });
    });

  return (
    <div className="seatmap-fuselage-container" aria-label="Sơ đồ thân tàu bay">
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
        <span className="facility-badge">Cửa L1</span>
        <span className="facility-badge">Bếp Galley</span>
        <span className="facility-badge">WC Trước</span>
        <span className="facility-badge">Cửa R1</span>
      </div>

      {/* 1. KHOANG THƯƠNG GIA */}
      {cabinLayout.businessRows.length > 0 && (
        <>
          <div className="cabin-division-header business-header">
            <div className="cabin-division-title">Khoang Thương gia (Business Class)</div>
            <div className="cabin-division-subtitle">Ghế rộng rãi • Ưu tiên dịch vụ</div>
          </div>

          <div className="fuselage-col-letters-row">
            {cabinLayout.businessSides.left.map((col) => (
              <div key={`b-col-${col}`} className="col-letter-box wide">
                {col}
              </div>
            ))}
            <div className="aisle-spacer-box" />
            {cabinLayout.businessSides.right.map((col) => (
              <div key={`b-col-${col}`} className="col-letter-box wide">
                {col}
              </div>
            ))}
          </div>

          {cabinLayout.businessRows.map((rowNum) => (
            <div key={`row-${rowNum}`} className="fuselage-seat-row">
              {renderRowSeats(cabinLayout.businessSides.left, rowNum, true)}
              <div className="fuselage-row-label">{rowNum}</div>
              {renderRowSeats(cabinLayout.businessSides.right, rowNum, true)}
            </div>
          ))}
        </>
      )}

      {cabinLayout.businessRows.length > 0 && cabinLayout.economyRows.length > 0 && (
        <div className="cabin-curtain-divider">
          <div className="curtain-line" />
          <span className="curtain-label">Vách ngăn khoang Phổ thông</span>
          <div className="curtain-line" />
        </div>
      )}

      {/* 2. KHOANG PHỔ THÔNG */}
      {cabinLayout.economyRows.length > 0 && (
        <>
          <div className="cabin-division-header economy-header">
            <div className="cabin-division-title">Khoang Phổ thông (Economy Class)</div>
            <div className="cabin-division-subtitle">Lối đi trung tâm</div>
          </div>

          <div className="fuselage-col-letters-row">
            {cabinLayout.economySides.left.map((col) => (
              <div key={`e-col-${col}`} className="col-letter-box">
                {col}
              </div>
            ))}
            <div className="aisle-spacer-box" />
            {cabinLayout.economySides.right.map((col) => (
              <div key={`e-col-${col}`} className="col-letter-box">
                {col}
              </div>
            ))}
          </div>

          {cabinLayout.economyRows.map(({ row: rowNum, isExitRow }) => (
            <React.Fragment key={`row-${rowNum}`}>
              {isExitRow && (
                <div className="fuselage-exit-row-banner">
                  <span className="emergency-exit-sign">EXIT</span>
                  <div className="emergency-exit-guideline">
                    <span>CỬA THOÁT HIỂM • ĐỂ CHÂN RỘNG</span>
                  </div>
                  <span className="emergency-exit-sign">EXIT</span>
                </div>
              )}

              <div className={`fuselage-seat-row ${isExitRow ? 'is-exit-row' : ''}`}>
                {renderRowSeats(cabinLayout.economySides.left, rowNum, false)}
                <div className={`fuselage-row-label ${isExitRow ? 'exit-row-num' : ''}`}>
                  {rowNum}
                </div>
                {renderRowSeats(cabinLayout.economySides.right, rowNum, false)}
              </div>
            </React.Fragment>
          ))}
        </>
      )}

      {/* Khu vực dịch vụ phía sau */}
      <div className="fuselage-facility-row rear-facility">
        <span className="facility-badge">Cửa L2</span>
        <span className="facility-badge">WC Sau</span>
        <span className="facility-badge">Bếp Sau</span>
        <span className="facility-badge">Cửa R2</span>
      </div>
    </div>
  );
}

function renderSeatButton({
  seatCode,
  seatObj,
  rowNum,
  col,
  isBusiness,
  seatAssignedMap,
  onSeatClick,
}) {
  const isMissingOnAircraft = !seatObj;
  const isOccupied =
    isMissingOnAircraft || seatObj.status === 'SOLD' || seatObj.status === 'BLOCKED';
  const isLocked =
    !isMissingOnAircraft &&
    (seatObj.status === 'LOCKED' || seatObj.temporarilyLocked === true);
  const assignedInfo = seatAssignedMap[seatCode];
  const isSelectedByActive = assignedInfo?.isCurrentActive;
  const isSelectedByOtherInBooking = assignedInfo && !assignedInfo.isCurrentActive;

  const effectiveCabin = seatObj?.cabinClass || (isBusiness ? 'BUSINESS' : 'ECONOMY');
  const category =
    effectiveCabin === 'BUSINESS' ? SEAT_CATEGORIES.BUSINESS : getSeatCategory(rowNum, col);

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

  let miniLabel = 'Phổ thông';
  if (effectiveCabin === 'BUSINESS') miniLabel = 'Thương gia';
  else if (category.code === 'EXTRA_LEGROOM') miniLabel = 'Chân rộng';
  else if (category.code === 'FORWARD') miniLabel = 'Phía trước';

  let tooltipText = `Ghế ${seatCode}`;
  if (isMissingOnAircraft) {
    tooltipText += ' • Không có trên tàu bay';
  } else if (isOccupied) {
    tooltipText += ' • Đã bán / Không khả dụng';
  } else if (isLocked) {
    tooltipText += ' • Đang được khách khác giữ chỗ 5 phút';
  } else if (isSelectedByActive) {
    tooltipText += ' • Đang được bạn chọn (Nhấn để hủy)';
  } else if (isSelectedByOtherInBooking) {
    tooltipText += ` • Đã được chọn bởi ${assignedInfo.passengerName}`;
  } else {
    tooltipText += ` • ${category.label}`;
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
      {isOccupied && <X size={14} strokeWidth={3} className="seat-occupied-x" />}

      {isLocked && !isOccupied && <Lock size={12} className="seat-locked-icon" />}

      {isSelectedByActive && <Check size={16} strokeWidth={3} className="seat-active-check" />}

      {isSelectedByOtherInBooking && (
        <span className="other-pax-num-badge">{assignedInfo.passengerNumber}</span>
      )}

      {!isOccupied && !isLocked && !isSelectedByActive && !isSelectedByOtherInBooking && (
        <>
          <span className="seat-code-text">{seatCode}</span>
          <span className="seat-price-mini-text">{miniLabel}</span>
        </>
      )}
    </button>
  );
}
