import { create } from 'zustand';

const createSessionId = () => {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    const v = c === 'x' ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
};

// Helper tạo danh sách hành khách mặc định dựa trên số lượng khách
export const createDefaultPassengers = (passengersCount = { adults: 1, children: 0, infants: 0 }) => {
  const list = [];
  const adults = passengersCount?.adults || 1;
  const children = passengersCount?.children || 0;
  const infants = passengersCount?.infants || 0;

  for (let i = 0; i < adults; i++) {
    list.push({
      id: `adult-${i + 1}`,
      type: 'ADULT',
      typeLabel: 'Người lớn',
      number: i + 1,
      title: 'MR',
      lastName: '',
      firstName: '',
      phone: '',
      dateOfBirth: '',
      identityDocument: '',
      isFilled: false,
    });
  }

  for (let i = 0; i < children; i++) {
    list.push({
      id: `child-${i + 1}`,
      type: 'CHILD',
      typeLabel: 'Trẻ em',
      number: i + 1,
      title: 'MSTR',
      lastName: '',
      firstName: '',
      phone: '',
      dateOfBirth: '',
      identityDocument: '',
      isFilled: false,
    });
  }

  for (let i = 0; i < infants; i++) {
    list.push({
      id: `infant-${i + 1}`,
      type: 'INFANT',
      typeLabel: 'Em bé',
      number: i + 1,
      title: 'INF_M',
      lastName: '',
      firstName: '',
      phone: '',
      dateOfBirth: '',
      identityDocument: '',
      isFilled: false,
    });
  }

  return list;
};

export const useBookingStore = create((set) => ({
  // 1. Thông tin liên hệ (người đặt / nhận vé)
  contactInfo: {
    fullName: '',
    phone: '',
    email: '',
  },

  // 2. Danh sách hành khách
  passengers: createDefaultPassengers({ adults: 1, children: 0, infants: 0 }),

  // 3. Voucher đã áp dụng
  appliedVoucher: null, // { code, discountPercent, discountValue, discountType, title, voucherId }

  // 4. Ghế đã chọn & phiên giữ chỗ (cho Giai đoạn 3)
  passengerSeats: {}, // { [paxId]: { seatCode: '12A', seatType: 'extra-legroom', fee: 150000, desc: 'Ghế cửa sổ • Để chân rộng' } }
  selectedSeats: [], // ['12A', '12B'] mảng mã ghế
  lockExpiresAt: null, // Timestamp hết hạn giữ chỗ / thanh toán (5 phút)
  sessionId: createSessionId(),
  seatLockId: null,

  // 5. Phiên Booking, Saga, Payment & Kết quả đặt vé (cho Giai đoạn 4)
  bookingId: null,
  sagaId: null,
  paymentId: null,
  checkoutUrl: null,
  subtotalAmount: null,
  discountAmount: null,
  paymentMethod: 'VNPAY', // 'VNPAY' | 'MOMO' | 'BANK_TRANSFER' | 'MOCK'
  bookingResult: null,
  resultStatus: null, // 'SUCCESS' | 'FAILED' | 'EXPIRED' | null
  resultError: null,

  // 6. Actions
  setContactInfo: (info) => set((state) => ({
    contactInfo: { ...state.contactInfo, ...info },
  })),

  initPassengers: (passengersCount) => set((state) => {
    const totalExpected = (passengersCount?.adults || 1) + (passengersCount?.children || 0) + (passengersCount?.infants || 0);
    // Nếu số lượng không đổi và đã có dữ liệu, giữ nguyên
    if (state.passengers.length === totalExpected) {
      return state;
    }
    return {
      passengers: createDefaultPassengers(passengersCount),
      passengerSeats: {},
      selectedSeats: [],
    };
  }),

  updatePassenger: (index, field, value) => set((state) => {
    const list = [...state.passengers];
    if (list[index]) {
      list[index] = { ...list[index], [field]: value };
    }
    return { passengers: list };
  }),

  savePassenger: (index, data) => set((state) => {
    const list = [...state.passengers];
    if (list[index]) {
      list[index] = { ...list[index], ...data, isFilled: true };
    }
    return { passengers: list };
  }),

  applyVoucher: (voucher) => set({ appliedVoucher: voucher }),

  removeVoucher: () => set({ appliedVoucher: null }),

  setSelectedSeats: (seats) => set({ selectedSeats: seats }),

  // Gán ghế cho một hành khách cụ thể
  assignPassengerSeat: (passengerId, seatInfo) => set((state) => {
    const newPassengerSeats = {
      ...state.passengerSeats,
      [passengerId]: seatInfo,
    };
    const seatCodes = Object.values(newPassengerSeats).map((s) => s.seatCode);
    const updatedPassengers = state.passengers.map((p) => {
      if (p.id === passengerId) {
        return {
          ...p,
          seatNumber: seatInfo.seatCode,
          seatType: seatInfo.seatType,
          seatFee: seatInfo.fee,
        };
      }
      return p;
    });

    return {
      passengerSeats: newPassengerSeats,
      selectedSeats: seatCodes,
      passengers: updatedPassengers,
    };
  }),

  // Hủy gán ghế của một hành khách
  removePassengerSeat: (passengerId) => set((state) => {
    const newPassengerSeats = { ...state.passengerSeats };
    delete newPassengerSeats[passengerId];
    const seatCodes = Object.values(newPassengerSeats).map((s) => s.seatCode);
    const updatedPassengers = state.passengers.map((p) => {
      if (p.id === passengerId) {
        return {
          ...p,
          seatNumber: null,
          seatType: null,
          seatFee: 0,
        };
      }
      return p;
    });

    return {
      passengerSeats: newPassengerSeats,
      selectedSeats: seatCodes,
      passengers: updatedPassengers,
    };
  }),

  // Xóa toàn bộ ghế đã chọn
  clearAllPassengerSeats: () => set((state) => ({
    passengerSeats: {},
    selectedSeats: [],
    passengers: state.passengers.map((p) => ({
      ...p,
      seatNumber: null,
      seatType: null,
      seatFee: 0,
    })),
  })),

  // Cập nhật timestamp đếm ngược giữ ghế 5 phút
  setLockExpiresAt: (expiresAt) => set({ lockExpiresAt: expiresAt }),

  // Cập nhật thông tin khóa ghế từ POST /seats/locks
  setSeatLock: (lockData) => set((state) => {
    if (!lockData) {
      return { seatLockId: null, lockExpiresAt: null };
    }
    return {
      seatLockId: lockData.seatLockId ?? lockData.lockId ?? state.seatLockId,
      lockExpiresAt: lockData.lockExpiresAt ?? lockData.expiresAt ?? state.lockExpiresAt,
      ...(Array.isArray(lockData.seatNumbers) ? { selectedSeats: lockData.seatNumbers } : {}),
    };
  }),

  // Cập nhật thông tin phiên booking & saga từ POST /bookings hoặc POST /bookings/initiate
  setBookingSession: (bookingData) => set((state) => {
    if (!bookingData) {
      return {
        bookingId: null,
        sagaId: null,
        subtotalAmount: null,
        discountAmount: null,
      };
    }
    return {
      bookingId: bookingData.bookingId ?? bookingData.id ?? state.bookingId,
      sagaId: bookingData.sagaId ?? state.sagaId,
      seatLockId: bookingData.seatLockId ?? bookingData.lockId ?? state.seatLockId,
      subtotalAmount: bookingData.subtotalAmount ?? state.subtotalAmount,
      discountAmount: bookingData.discountAmount ?? state.discountAmount,
      lockExpiresAt:
        bookingData.lockExpiresAt ??
        bookingData.paymentDeadline ??
        bookingData.expiresAt ??
        state.lockExpiresAt,
    };
  }),

  // Cập nhật thông tin phiên thanh toán từ POST /payments/create-url
  setPaymentSession: (paymentData) => set((state) => {
    if (!paymentData) {
      return { paymentId: null, checkoutUrl: null };
    }
    return {
      paymentId: paymentData.paymentId ?? state.paymentId,
      checkoutUrl: paymentData.checkoutUrl ?? state.checkoutUrl,
      paymentMethod: paymentData.paymentMethod ?? paymentData.method ?? state.paymentMethod,
      lockExpiresAt: paymentData.expiresAt ?? state.lockExpiresAt,
    };
  }),

  // Cập nhật phương thức thanh toán
  setPaymentMethod: (method) => set({ paymentMethod: method }),

  // Lưu kết quả đặt vé
  setBookingResult: (result) => set({ bookingResult: result }),

  // Cập nhật trạng thái kết quả ('SUCCESS' | 'FAILED' | 'EXPIRED' | null) và lỗi (nếu có)
  setResultState: (resultOrStatus, error = null) => set(() => {
    if (resultOrStatus && typeof resultOrStatus === 'object') {
      return {
        resultStatus: resultOrStatus.resultStatus ?? resultOrStatus.status ?? null,
        resultError: resultOrStatus.resultError ?? resultOrStatus.error ?? null,
      };
    }
    return {
      resultStatus: resultOrStatus ?? null,
      resultError: error ?? null,
    };
  }),

  resetBooking: () => set({
    contactInfo: { fullName: '', phone: '', email: '' },
    passengers: createDefaultPassengers({ adults: 1, children: 0, infants: 0 }),
    appliedVoucher: null,
    passengerSeats: {},
    selectedSeats: [],
    lockExpiresAt: null,
    sessionId: createSessionId(),
    seatLockId: null,
    bookingId: null,
    sagaId: null,
    paymentId: null,
    checkoutUrl: null,
    subtotalAmount: null,
    discountAmount: null,
    paymentMethod: 'VNPAY',
    bookingResult: null,
    resultStatus: null,
    resultError: null,
  }),
}));

export default useBookingStore;
