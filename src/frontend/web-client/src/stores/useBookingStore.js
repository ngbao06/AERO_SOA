import { create } from 'zustand';
import { persist } from 'zustand/middleware';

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

export const useBookingStore = create(
  persist(
    (set) => ({
      // 1. Thông tin liên hệ (người đặt / nhận vé)
      contactInfo: {
        fullName: '',
        phone: '',
        email: '',
      },

      // 2. Danh sách hành khách
      passengers: [
        {
          id: 'adult-1',
          type: 'ADULT',
          typeLabel: 'Người lớn',
          number: 1,
          title: 'MR',
          lastName: '',
          firstName: '',
          dateOfBirth: '',
          identityDocument: '',
          isFilled: false,
        }
      ],

      // 3. Voucher đã áp dụng
      appliedVoucher: null, // { code, discountPercent, discountValue, discountType, title, voucherId }

      // 4. Ghế đã chọn (cho Giai đoạn 3)
      passengerSeats: {}, // { [paxId]: { seatCode: '12A', seatType: 'extra-legroom', fee: 150000, desc: 'Ghế cửa sổ • Để chân rộng' } }
      selectedSeats: [], // ['12A', '12B'] mảng mã ghế (tương thích ngược)
      lockId: null, // Redis lockId
      lockTokens: [], // Mảng lockToken từ /seats/locks
      lockExpiresAt: null, // Timestamp hết hạn giữ chỗ (5 phút)

      // 5. Đơn đặt vé & Phiên thanh toán thực tế (Sprint 3)
      createdBooking: null, // { bookingId, pnr, status, totalAmount, expiresAt }
      createdPayment: null, // { paymentId, paymentUrl, amount, provider }
      paymentMethod: 'VNPAY', // 'VNPAY' | 'MOMO'
      bookingResult: null, // { pnr, status, ticketId, paidAt, totalAmount, paymentMethod }

      // 6. Actions
      setLockData: (lockId, lockTokens = [], expiresAt = null) => set({
        lockId,
        lockTokens,
        lockExpiresAt: expiresAt,
      }),

      setCreatedBooking: (booking) => set({ createdBooking: booking }),
      setCreatedPayment: (payment) => set({ createdPayment: payment }),
      setContactInfo: (info) => set((state) => ({
        contactInfo: { ...state.contactInfo, ...info }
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
          selectedSeats: []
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
          [passengerId]: seatInfo
        };
        const seatCodes = Object.values(newPassengerSeats).map((s) => s.seatCode);
        const updatedPassengers = state.passengers.map((p) => {
          if (p.id === passengerId) {
            return {
              ...p,
              seatNumber: seatInfo.seatCode,
              seatType: seatInfo.seatType,
              seatFee: seatInfo.fee
            };
          }
          return p;
        });

        return {
          passengerSeats: newPassengerSeats,
          selectedSeats: seatCodes,
          passengers: updatedPassengers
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
              seatFee: 0
            };
          }
          return p;
        });

        return {
          passengerSeats: newPassengerSeats,
          selectedSeats: seatCodes,
          passengers: updatedPassengers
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
          seatFee: 0
        }))
      })),

      // Cập nhật timestamp đếm ngược giữ ghế 5 phút
      setLockExpiresAt: (expiresAt) => set({ lockExpiresAt: expiresAt }),

      // Cập nhật phương thức thanh toán
      setPaymentMethod: (method) => set({ paymentMethod: method }),

      // Lưu kết quả đặt vé sau khi thanh toán thành công
      setBookingResult: (result) => set({ bookingResult: result }),

      resetBooking: () => set({
        contactInfo: { fullName: '', phone: '', email: '' },
        passengers: createDefaultPassengers({ adults: 1, children: 0, infants: 0 }),
        appliedVoucher: null,
        passengerSeats: {},
        selectedSeats: [],
        lockId: null,
        lockTokens: [],
        lockExpiresAt: null,
        createdBooking: null,
        createdPayment: null,
        paymentMethod: 'VNPAY',
        bookingResult: null,
      })
    }),
    {
      name: 'aero_booking_store',
      partialize: (state) => ({
        contactInfo: state.contactInfo,
        passengers: state.passengers,
        appliedVoucher: state.appliedVoucher,
        passengerSeats: state.passengerSeats,
        selectedSeats: state.selectedSeats,
        lockId: state.lockId,
        lockTokens: state.lockTokens,
        lockExpiresAt: state.lockExpiresAt,
        createdBooking: state.createdBooking,
        createdPayment: state.createdPayment,
        paymentMethod: state.paymentMethod,
        bookingResult: state.bookingResult,
      }),
    }
  )
);

export default useBookingStore;
