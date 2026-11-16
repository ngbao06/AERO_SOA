import React, { useEffect } from 'react';
import { Plane, ArrowLeft } from 'lucide-react';
import BookingStepperHeader from '../components/booking/BookingStepperHeader';
import ContactInfoCard from '../components/booking/ContactInfoCard';
import PassengerListCard from '../components/booking/PassengerListCard';
import VoucherCard from '../components/booking/VoucherCard';
import BookingPriceSummaryCard from '../components/booking/BookingPriceSummaryCard';
import { useSearchStore } from '../stores/useSearchStore';
import { navigate } from '../utils/navigation';
import './PassengerBookingPage.css';

export default function PassengerBookingPage() {
  const selectedFlight = useSearchStore((state) => state.selectedFlight);

  useEffect(() => {
    window.scrollTo(0, 0);
  }, []);

  return (
    <div className="passenger-booking-page-wrapper">
      <BookingStepperHeader currentStep={1} />

      <div className="passenger-booking-container">
        {!selectedFlight?.id ? (
          <div className="booking-missing-flight-card">
            <div className="missing-flight-icon-circle">
              <Plane size={32} />
            </div>
            <h2>Chưa có chuyến bay nào được chọn</h2>
            <p>
              Vui lòng tìm kiếm và chọn một chuyến bay thực tế trước khi nhập thông tin hành khách và chọn ghế.
            </p>
            <button
              type="button"
              className="btn btn-primary"
              onClick={() => navigate('/flights/search/1')}
            >
              <ArrowLeft size={16} />
              <span>Tìm kiếm chuyến bay</span>
            </button>
          </div>
        ) : (
          <div className="passenger-booking-layout-grid">
            <main className="booking-forms-main-col">
              <ContactInfoCard />
              <PassengerListCard />
              <VoucherCard />
            </main>

            <div className="booking-summary-side-col">
              <BookingPriceSummaryCard />
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
