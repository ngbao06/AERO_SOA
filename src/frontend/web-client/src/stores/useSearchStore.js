import { create } from 'zustand';
import { MOCK_AIRPORTS } from '../data/mockData';

// Helper lấy ngày mai ở định dạng YYYY-MM-DD
const getDefaultDate = (daysAhead = 1) => {
  const d = new Date();
  d.setDate(d.getDate() + daysAhead);
  return d.toISOString().split('T')[0];
};

export const useSearchStore = create((set) => ({
  tripType: 'one-way', // Home search currently supports one-way journeys only
  fromAirport: MOCK_AIRPORTS[0], // HAN - Hà Nội
  toAirport: MOCK_AIRPORTS[1],   // SGN - TP.HCM
  departureDate: getDefaultDate(2),
  returnDate: getDefaultDate(7),
  passengers: {
    adults: 1,
    children: 0,
    infants: 0,
  },
  cabinClass: 'ECONOMY', // 'ECONOMY' | 'BUSINESS' (chuẩn Bounded Context)
  selectedFlight: null, // Chuyến bay đã chọn để chuyển sang bước chọn ghế

  setTripType: (type) => set({ tripType: type }),
  setSelectedFlight: (flight) => set({ selectedFlight: flight }),
  setFromAirport: (airport) => set({ fromAirport: airport }),
  setToAirport: (airport) => set({ toAirport: airport }),
  swapAirports: () => set((state) => ({
    fromAirport: state.toAirport,
    toAirport: state.fromAirport
  })),
  setDepartureDate: (date) => set((state) => {
    // Nếu ngày về trước ngày đi mới, tự động đẩy ngày về
    if (state.returnDate && state.returnDate < date) {
      return { departureDate: date, returnDate: date };
    }
    return { departureDate: date };
  }),
  setReturnDate: (date) => set({ returnDate: date }),
  setCabinClass: (cls) => set({ cabinClass: cls }),
  updatePassengers: (type, delta) => set((state) => {
    const current = state.passengers[type];
    const updated = Math.max(type === 'adults' ? 1 : 0, current + delta);
    return {
      passengers: {
        ...state.passengers,
        [type]: updated
      }
    };
  })
}));
