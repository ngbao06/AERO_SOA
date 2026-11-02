import React, { useState, useEffect } from 'react';
import { UserPlus, Pencil, Check, Info } from 'lucide-react';
import { useSearchStore } from '../../stores/useSearchStore';
import { useAuthStore } from '../../stores/useAuthStore';
import { useBookingStore } from '../../stores/useBookingStore';
import PassengerInfoModal from './PassengerInfoModal';
import './PassengerListCard.css';

export default function PassengerListCard() {
  const searchPassengers = useSearchStore((state) => state.passengers);
  const { user, isAuthenticated } = useAuthStore();
  const { passengers, initPassengers, savePassenger } = useBookingStore();

  // State quản lý hành khách đang được mở popup điền thông tin (null hoặc index)
  const [selectedPaxIndex, setSelectedPaxIndex] = useState(null);

  // Khởi tạo danh sách hành khách theo tiêu chí tìm kiếm
  useEffect(() => {
    if (searchPassengers) {
      initPassengers(searchPassengers);
    }
  }, [searchPassengers, initPassengers]);

  // Nếu người dùng đã đăng nhập và hành khách 1 chưa điền, tự động nạp từ user profile
  useEffect(() => {
    if (isAuthenticated && user?.fullName && passengers.length > 0 && !passengers[0].isFilled) {
      const parts = user.fullName.trim().split(' ');
      const lastName = parts[0]?.toUpperCase() || 'NGUYEN';
      const firstName = parts.slice(1).join(' ')?.toUpperCase() || 'BAO';
      savePassenger(0, {
        lastName,
        firstName,
        dateOfBirth: user.dateOfBirth || '1998-05-15',
        identityDocument: '079200012345',
        title: 'MR',
      });
    }
  }, [isAuthenticated, user, passengers, savePassenger]);

  // Chuẩn bị text tóm tắt số lượng hành khách cho banner (VD: "Chọn 2 Người lớn, 1 Trẻ em, 1 Em bé")
  const summaryParts = [];
  if (searchPassengers?.adults) summaryParts.push(`${searchPassengers.adults} Người lớn`);
  if (searchPassengers?.children) summaryParts.push(`${searchPassengers.children} Trẻ em`);
  if (searchPassengers?.infants) summaryParts.push(`${searchPassengers.infants} Em bé`);
  const passengersSummaryText = summaryParts.length > 0 ? summaryParts.join(', ') : '1 Người lớn';

  const handleOpenModal = (index) => {
    setSelectedPaxIndex(index);
  };

  const handleSaveModal = (data) => {
    if (selectedPaxIndex !== null) {
      savePassenger(selectedPaxIndex, data);
      setSelectedPaxIndex(null);
    }
  };

  return (
    <div className="booking-card passenger-list-card">
      {/* 1. Tiêu đề card */}
      <div className="card-title-row">
        <h2 className="card-heading">
          <span>Thông tin hành khách</span>
        </h2>
      </div>

      {/* 2. Banner thông tin: Chọn X Người lớn, Y Trẻ em... (Chuẩn Traveloka) */}
      <div className="traveloka-info-banner">
        <Info size={16} className="info-banner-icon" />
        <span>Chọn <strong>{passengersSummaryText}</strong></span>
      </div>

      {/* 3. Danh sách thẻ hành khách (Chuẩn Traveloka) */}
      <div className="traveloka-pax-list">
        {passengers.map((pax, index) => {
          const isFilled = pax.isFilled && pax.lastName && pax.firstName;

          return (
            <div
              key={pax.id || index}
              className={`traveloka-pax-row ${isFilled ? 'filled' : 'unfilled'}`}
              onClick={() => handleOpenModal(index)}
              role="button"
              tabIndex={0}
            >
              {/* Bên trái: Checkbox xanh nếu đã điền, icon +👤 nếu chưa điền */}
              <div className="pax-row-left">
                {isFilled ? (
                  <div className="pax-checked-box">
                    <Check size={14} strokeWidth={3} />
                  </div>
                ) : (
                  <div className="pax-unfilled-icon">
                    <UserPlus size={18} />
                  </div>
                )}

                {/* Tiêu đề hành khách */}
                <div className="pax-row-info">
                  {isFilled ? (
                    <div className="pax-name-text">
                      (Họ) <strong>{pax.lastName}</strong>/(Tên) <strong>{pax.firstName}</strong>
                    </div>
                  ) : (
                    <div className="pax-unfilled-label">
                      {pax.typeLabel} {pax.number}
                    </div>
                  )}
                  <span className="pax-type-sub">
                    {pax.typeLabel} {pax.number}
                  </span>
                </div>
              </div>

              {/* Bên phải: Nút "Chỉnh sửa" hoặc "Thêm chi tiết +" */}
              <div className="pax-row-right">
                {isFilled ? (
                  <button
                    type="button"
                    className="btn-pax-edit"
                    onClick={(e) => {
                      e.stopPropagation();
                      handleOpenModal(index);
                    }}
                  >
                    <span>Chỉnh sửa</span>
                    <Pencil size={15} />
                  </button>
                ) : (
                  <button
                    type="button"
                    className="btn-pax-add"
                    onClick={(e) => {
                      e.stopPropagation();
                      handleOpenModal(index);
                    }}
                  >
                    <span>Thêm chi tiết +</span>
                  </button>
                )}
              </div>
            </div>
          );
        })}
      </div>

      {/* 5. Component Popup điền thông tin hành khách */}
      {selectedPaxIndex !== null && (
        <PassengerInfoModal
          isOpen={selectedPaxIndex !== null}
          onClose={() => setSelectedPaxIndex(null)}
          passenger={passengers[selectedPaxIndex]}
          onSave={handleSaveModal}
        />
      )}
    </div>
  );
}
