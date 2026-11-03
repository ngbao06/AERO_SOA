import React, { useEffect } from 'react';
import BookingStepperHeader from '../components/booking/BookingStepperHeader';
import ContactInfoCard from '../components/booking/ContactInfoCard';
import PassengerListCard from '../components/booking/PassengerListCard';
import VoucherCard from '../components/booking/VoucherCard';
import BookingPriceSummaryCard from '../components/booking/BookingPriceSummaryCard';
import './PassengerBookingPage.css';

export default function PassengerBookingPage() {
  useEffect(() => {
    window.scrollTo(0, 0);
  }, []);

  return (
    <div className="passenger-booking-page-wrapper">
      {/* 1. Mini Navbar: Hiển thị tiến trình 4 bước (Bước 1: Màu Cam - Active) */}
      <BookingStepperHeader currentStep={1} />

      {/* 2. Nội dung chính: 2 Cột (Trái: Form nhập liệu | Phải: Tóm tắt chuyến đi & Giá không tax) */}
      <div className="passenger-booking-container">

        <div className="passenger-booking-layout-grid">
          {/* Cột trái: Các biểu mẫu nhập thông tin */}
          <main className="booking-forms-main-col">
            {/* 1. Thông tin liên hệ (người đặt vé/nhận E-ticket) */}
            <ContactInfoCard />

            {/* 2. Thông tin từng hành khách bay */}
            <PassengerListCard />

            {/* 3. Mã giảm giá & Voucher (Bị làm mờ và yêu cầu đăng nhập nếu là khách vãng lai) */}
            <VoucherCard />
          </main>

          {/* Cột phải: Tóm tắt chuyến bay & Chi tiết giá (Sticky) */}
          <div className="booking-summary-side-col">
            <BookingPriceSummaryCard />
          </div>
        </div>

      </div>
    </div>
  );
}

