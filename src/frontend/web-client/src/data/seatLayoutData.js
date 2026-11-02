/**
 * Sơ đồ cấu hình ghế máy bay Airbus A321 (Vietnam Airlines standard layout)
 * - Khoang Thương gia (Business): Hàng 1 - 2 (Cấu hình 2-2: A C - D G)
 * - Khoang Phổ thông (Economy): Hàng 10 - 25 (Cấu hình 3-3: A B C - D E F)
 *   + Hàng 10: Ghế để chân rộng hàng đầu (+150.000 ₫)
 *   + Hàng 11: Ghế phía trước (+80.000 ₫)
 *   + Hàng 12: Hàng cửa thoát hiểm (Exit row) để chân rộng (+150.000 ₫)
 *   + Hàng 14-25: Ghế tiêu chuẩn (Miễn phí 0 ₫)
 */

export const BUSINESS_COLUMNS = ['A', 'C', 'D', 'G'];
export const ECONOMY_COLUMNS = ['A', 'B', 'C', 'D', 'E', 'F'];

export const SEAT_TYPES = {
  BUSINESS: {
    code: 'BUSINESS',
    label: 'Hạng Thương gia',
    fee: 500000,
    colorClass: 'business',
  },
  EXTRA_LEGROOM: {
    code: 'EXTRA_LEGROOM',
    label: 'Để chân rộng',
    fee: 150000,
    colorClass: 'extra-legroom',
  },
  FORWARD: {
    code: 'FORWARD',
    label: 'Ghế phía trước',
    fee: 80000,
    colorClass: 'forward',
  },
  STANDARD: {
    code: 'STANDARD',
    label: 'Ghế tiêu chuẩn',
    fee: 0,
    colorClass: 'standard',
  },
};

// Danh sách các ghế đã bán sẵn (Occupied / Sold)
export const OCCUPIED_SEATS = new Set([
  '1A', '1C', '2D', '2G',
  '10D',
  '11C', '11D',
  '14C',
  '15D', '15E',
  '16A',
  '18B', '18C',
  '20A', '20F',
  '22B', '22E',
  '24D',
]);

// Danh sách các ghế đang bị người dùng khác khóa tạm 5 phút (Locked / Held)
export const LOCKED_SEATS = new Set([
  '12D', '19A', '23F'
]);

/**
 * Xác định phân loại & phụ phí của ghế dựa trên số hàng
 */
export const getSeatCategory = (rowNumber, _colLetter) => {
  if (rowNumber <= 2) {
    return SEAT_TYPES.BUSINESS;
  }
  if (rowNumber === 10 || rowNumber === 12) {
    return SEAT_TYPES.EXTRA_LEGROOM;
  }
  if (rowNumber === 11) {
    return SEAT_TYPES.FORWARD;
  }
  return SEAT_TYPES.STANDARD;
};

/**
 * Mô tả vị trí ghế (Cửa sổ / Lối đi / Ở giữa)
 */
export const getSeatPositionDesc = (seatCode, cabinClass = 'ECONOMY') => {
  if (!seatCode) return '';
  const col = seatCode.slice(-1);
  const row = parseInt(seatCode.slice(0, -1), 10);

  let posText = '';
  if (cabinClass === 'BUSINESS' || row <= 2) {
    if (col === 'A' || col === 'G') posText = 'Cạnh cửa sổ';
    else posText = 'Cạnh lối đi';
    return `Thương gia • ${posText}`;
  }

  if (col === 'A' || col === 'F') {
    posText = 'Cạnh cửa sổ';
  } else if (col === 'C' || col === 'D') {
    posText = 'Cạnh lối đi';
  } else {
    posText = 'Ghế ở giữa';
  }

  if (row === 12) {
    return `${posText} • Cửa thoát hiểm`;
  }
  if (row === 10) {
    return `${posText} • Để chân rộng`;
  }
  if (row === 11) {
    return `${posText} • Phía trước`;
  }
  return `${posText} • Tiêu chuẩn`;
};

// Cấu hình các hàng ghế hiển thị trên máy bay
export const A321_CABIN_ROWS = [
  // Khoang Thương gia
  { row: 1, cabin: 'BUSINESS' },
  { row: 2, cabin: 'BUSINESS' },

  // Khoang Phổ thông
  { row: 10, cabin: 'ECONOMY', isExtraLegroom: true },
  { row: 11, cabin: 'ECONOMY', isForward: true },
  { row: 12, cabin: 'ECONOMY', isExitRow: true, isExtraLegroom: true },
  { row: 14, cabin: 'ECONOMY' },
  { row: 15, cabin: 'ECONOMY' },
  { row: 16, cabin: 'ECONOMY' },
  { row: 17, cabin: 'ECONOMY' },
  { row: 18, cabin: 'ECONOMY' },
  { row: 19, cabin: 'ECONOMY' },
  { row: 20, cabin: 'ECONOMY' },
  { row: 21, cabin: 'ECONOMY' },
  { row: 22, cabin: 'ECONOMY' },
  { row: 23, cabin: 'ECONOMY' },
  { row: 24, cabin: 'ECONOMY' },
  { row: 25, cabin: 'ECONOMY' },
];
