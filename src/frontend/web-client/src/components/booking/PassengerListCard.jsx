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
  const { passengers, initPassengers, savePassenger, updatePassenger } = useBookingStore();

  const [selectedPaxIndex, setSelectedPaxIndex] = useState(null);

  useEffect(() => {
    if (searchPassengers) {
      initPassengers(searchPassengers);
    }
  }, [searchPassengers, initPassengers]);

  // Pre-fill passenger 1 from authenticated user profile using ONLY real user fields
  useEffect(() => {
    if (!isAuthenticated || !user || passengers.length === 0) return;
    const firstPax = passengers[0];
    if (firstPax.isFilled || firstPax.lastName || firstPax.firstName) return;

    const fullName = (user.fullName || '').trim();
    const parts = fullName ? fullName.split(/\s+/) : [];
    const lastName = parts.length > 1 ? parts[0].toUpperCase() : '';
    const firstName = parts.length > 1 ? parts.slice(1).join(' ').toUpperCase() : fullName.toUpperCase();
    const realDob = user.dateOfBirth ? String(user.dateOfBirth).slice(0, 10) : '';
    const realIdDoc = (user.identityDocument || '').trim().toUpperCase();
    const realPhone = (user.phone || '').trim();

    if (lastName && firstName && realDob && realIdDoc.length >= 6) {
      savePassenger(0, {
        lastName,
        firstName,
        phone: realPhone,
        dateOfBirth: realDob,
        identityDocument: realIdDoc,
        title: 'MR',
      });
    } else if (fullName || realPhone || realDob || realIdDoc) {
      if (lastName) updatePassenger(0, 'lastName', lastName);
      if (firstName) updatePassenger(0, 'firstName', firstName);
      if (realPhone) updatePassenger(0, 'phone', realPhone);
      if (realDob) updatePassenger(0, 'dateOfBirth', realDob);
      if (realIdDoc) updatePassenger(0, 'identityDocument', realIdDoc);
    }
  }, [isAuthenticated, user, passengers, savePassenger, updatePassenger]);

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
      <div className="card-title-row">
        <h2 className="card-heading">
          <span>Thông tin hành khách</span>
        </h2>
      </div>

      <div className="traveloka-info-banner">
        <Info size={16} className="info-banner-icon" />
        <span>Chọn <strong>{passengersSummaryText}</strong></span>
      </div>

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
