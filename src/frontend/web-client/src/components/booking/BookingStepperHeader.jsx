import React from 'react';
import { Check, ChevronRight } from 'lucide-react';
import './BookingStepperHeader.css';

const BOOKING_STEPS = [
  { id: 1, name: 'Xác nhận thông tin hành khách', path: '/booking/passengers' },
  { id: 2, name: 'Chọn ghế máy bay', path: '/booking/seats' },
  { id: 3, name: 'Thanh toán', path: '/booking/payment' },
  { id: 4, name: 'Xác nhận', path: '/booking/result' },
];

export default function BookingStepperHeader({ currentStep = 1 }) {
  return (
    <nav className="booking-stepper-header-nav" aria-label="Tiến trình đặt vé">
      <div className="stepper-header-container">
        {BOOKING_STEPS.map((step, index) => {
          const isCompleted = step.id < currentStep;
          const isActive = step.id === currentStep;

          let statusClass = 'upcoming';
          if (isCompleted) statusClass = 'completed';
          if (isActive) statusClass = 'active';

          return (
            <React.Fragment key={step.id}>
              <div className={`stepper-step-item ${statusClass}`}>
                <div className="stepper-step-circle">
                  {isCompleted ? (
                    <Check size={16} strokeWidth={3} className="step-check-icon" />
                  ) : (
                    <span>{step.id}</span>
                  )}
                </div>
                <span className="stepper-step-label">{step.name}</span>
              </div>

              {index < BOOKING_STEPS.length - 1 && (
                <div className="stepper-step-divider">
                  <ChevronRight size={16} />
                </div>
              )}
            </React.Fragment>
          );
        })}
      </div>
    </nav>
  );
}
