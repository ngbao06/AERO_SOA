/**
 * Định dạng tiền tệ VND
 */
export function formatCurrency(amount) {
  if (amount === undefined || amount === null) return '0 ₫';
  const num = typeof amount === 'string' ? parseFloat(amount) : amount;
  return new Intl.NumberFormat('vi-VN', {
    style: 'currency',
    currency: 'VND',
    maximumFractionDigits: 0,
  }).format(num);
}

/**
 * Định dạng ngày giờ ISO-8601 sang chuẩn Việt Nam
 */
export function formatDateTime(isoString) {
  if (!isoString) return '—';
  try {
    const date = new Date(isoString);
    return new Intl.DateTimeFormat('vi-VN', {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    }).format(date);
  } catch {
    return isoString;
  }
}

/**
 * Định dạng ngày (DD/MM/YYYY)
 */
export function formatDate(isoString) {
  if (!isoString) return '—';
  try {
    const date = new Date(isoString);
    return new Intl.DateTimeFormat('vi-VN', {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
    }).format(date);
  } catch {
    return isoString;
  }
}

/**
 * Lấy label và variant cho status Chuyến bay (Flight)
 */
export function getFlightStatusMeta(status) {
  switch (status) {
    case 'SCHEDULED':
      return { label: 'Đúng giờ', variant: 'info' };
    case 'BOARDING':
      return { label: 'Đang lên máy bay', variant: 'warning' };
    case 'DELAYED':
      return { label: 'Bị hoãn', variant: 'danger' };
    case 'DEPARTED':
      return { label: 'Đã khởi hành', variant: 'success' };
    case 'CANCELLED':
      return { label: 'Đã hủy', variant: 'neutral' };
    default:
      return { label: status || '—', variant: 'neutral' };
  }
}

/**
 * Lấy label và variant cho status Đặt chỗ (Booking)
 */
export function getBookingStatusMeta(status) {
  switch (status) {
    case 'PENDING_PAYMENT':
      return { label: 'Chờ thanh toán', variant: 'warning' };
    case 'CONFIRMED':
      return { label: 'Đã xác nhận', variant: 'success' };
    case 'CANCELLED':
      return { label: 'Đã hủy', variant: 'danger' };
    case 'EXPIRED':
      return { label: 'Hết hạn', variant: 'neutral' };
    default:
      return { label: status || '—', variant: 'neutral' };
  }
}

/**
 * Lấy label và variant cho status Thanh toán (Payment)
 */
export function getPaymentStatusMeta(status) {
  switch (status) {
    case 'PROCESSING':
      return { label: 'Đang xử lý', variant: 'warning' };
    case 'COMPLETED':
      return { label: 'Thành công', variant: 'success' };
    case 'FAILED':
      return { label: 'Thất bại', variant: 'danger' };
    case 'CANCELLED':
      return { label: 'Đã hủy', variant: 'neutral' };
    case 'REFUNDED':
      return { label: 'Đã hoàn tiền', variant: 'info' };
    default:
      return { label: status || '—', variant: 'neutral' };
  }
}

/**
 * Lấy label và variant cho status User
 */
export function getUserStatusMeta(status) {
  switch (status) {
    case 'ACTIVE':
      return { label: 'Hoạt động', variant: 'success' };
    case 'PENDING_VERIFICATION':
      return { label: 'Chờ kích hoạt', variant: 'warning' };
    case 'SUSPENDED':
      return { label: 'Bị tạm khóa', variant: 'danger' };
    case 'INACTIVE':
      return { label: 'Ngừng hoạt động', variant: 'neutral' };
    default:
      return { label: status || '—', variant: 'neutral' };
  }
}

/**
 * Chuyển đổi ISO-8601 hoặc Date sang chuỗi YYYY-MM-DDTHH:mm theo giờ local cho input datetime-local
 */
export function toLocalDateTimeInputValue(value) {
  if (!value) return '';
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) return '';

  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  const hours = String(date.getHours()).padStart(2, '0');
  const minutes = String(date.getMinutes()).padStart(2, '0');
  return `${year}-${month}-${day}T${hours}:${minutes}`;
}

/**
 * Chuyển đổi giá trị từ input datetime-local (YYYY-MM-DDTHH:mm theo giờ local) sang ISO-8601 UTC
 */
export function fromLocalDateTimeInputValue(localValue) {
  if (!localValue) return '';
  const date = new Date(localValue);
  if (Number.isNaN(date.getTime())) return '';
  return date.toISOString();
}

