export function formatVND(val) {
  const num = Number(val);
  if (!Number.isFinite(num)) return '0 ₫';
  return new Intl.NumberFormat('vi-VN', { style: 'currency', currency: 'VND' }).format(num);
}

export function formatTimeOnly(raw) {
  if (!raw) return '--:--';
  if (/^\d{2}:\d{2}/.test(raw)) return raw.slice(0, 5);
  const d = new Date(raw);
  if (Number.isNaN(d.getTime())) return '--:--';
  return d.toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit', hour12: false });
}

export function formatFlightDate(rawDate) {
  if (!rawDate) return '--';
  const normalized = rawDate.includes('T') ? rawDate : `${rawDate}T00:00:00`;
  const d = new Date(normalized);
  if (Number.isNaN(d.getTime())) return rawDate;
  return d.toLocaleDateString('vi-VN', {
    weekday: 'long',
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  });
}

export function computeFlightDuration(flight) {
  if (!flight) return '--';
  if (flight.duration) return flight.duration;
  const depRaw = flight.departure?.time || flight.departureTime;
  const arrRaw = flight.arrival?.time || flight.arrivalTime;
  const depMs = depRaw ? Date.parse(depRaw) : NaN;
  const arrMs = arrRaw ? Date.parse(arrRaw) : NaN;
  if (!Number.isNaN(depMs) && !Number.isNaN(arrMs) && arrMs > depMs) {
    const mins = Math.round((arrMs - depMs) / 60000);
    const hours = Math.floor(mins / 60);
    const rem = mins % 60;
    return rem > 0 ? `${hours} giờ ${rem} phút` : `${hours} giờ`;
  }
  return 'Bay thẳng';
}

export function getFlightPrices(flight) {
  if (!flight) return { economy: 0, business: 0 };
  const economy = Number(flight.prices?.economy ?? flight.basePriceEconomy ?? flight.priceEconomy ?? 0);
  const business = Number(flight.prices?.business ?? flight.basePriceBusiness ?? flight.priceBusiness ?? 0);
  return {
    economy: Number.isFinite(economy) ? economy : 0,
    business: Number.isFinite(business) ? business : 0,
  };
}

export function computeVoucherDiscount(subtotal, appliedVoucher) {
  if (!appliedVoucher || appliedVoucher.pendingVerification) return 0;
  const base = Number(subtotal);
  const val = Number(appliedVoucher.discountValue || 0);
  if (!Number.isFinite(base) || base <= 0 || !Number.isFinite(val) || val <= 0) return 0;
  if (appliedVoucher.discountType === 'PERCENT' || appliedVoucher.discountType === 'PERCENTAGE') {
    return Math.min(base, Math.round((base * val) / 100));
  }
  return Math.min(base, val);
}

export function getPassengerDisplayName(pax, index = 0) {
  if (!pax) return `Hành khách ${index + 1}`;
  if (pax.passengerName) return pax.passengerName;
  const combined = [pax.lastName, pax.firstName]
    .filter((p) => typeof p === 'string' && p.trim())
    .join(' ')
    .trim();
  if (combined) return combined;
  if (pax.fullName?.trim()) return pax.fullName.trim();
  return `${pax.typeLabel || 'Hành khách'} ${index + 1}`;
}

export function formatPassengersForContract(passengers = []) {
  const firstAdultDoc = passengers
    .find((p) => typeof p?.identityDocument === 'string' && p.identityDocument.trim())
    ?.identityDocument.trim();

  return passengers.map((pax, index) => {
    const fullName = getPassengerDisplayName(pax, index);
    const identityDocument =
      (typeof pax?.identityDocument === 'string' && pax.identityDocument.trim()) ||
      firstAdultDoc ||
      'CHILD-EXEMPT';
    return {
      fullName,
      identityDocument,
    };
  });
}

export function parseExpiryMs(expiresAt) {
  if (!expiresAt) return null;
  if (typeof expiresAt === 'number' && Number.isFinite(expiresAt)) return expiresAt;
  const parsed = Date.parse(expiresAt);
  return Number.isNaN(parsed) ? null : parsed;
}

export const PAYMENT_METHOD_LABELS = {
  VNPAY: 'VNPAY-QR',
  MOMO: 'Ví MoMo',
  BANK_TRANSFER: 'Chuyển khoản VietQR',
  MOCK: 'Cổng thanh toán Sandbox',
};
