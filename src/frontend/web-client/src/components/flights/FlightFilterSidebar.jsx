import React, { useState, useEffect } from 'react';
import { Filter } from 'lucide-react';
import './FlightFilterSidebar.css';

const TIME_SLOTS = [
  { id: 'early', label: 'Sáng sớm', time: '00:00 - 06:00', start: 0, end: 6 },
  { id: 'morning', label: 'Buổi sáng', time: '06:00 - 12:00', start: 6, end: 12 },
  { id: 'afternoon', label: 'Buổi chiều', time: '12:00 - 18:00', start: 12, end: 18 },
  { id: 'evening', label: 'Buổi tối', time: '18:00 - 24:00', start: 18, end: 24 },
];

export default function FlightFilterSidebar({
  filters,
  onChangeFilters,
  onResetFilters,
  availableAirlines = ['VN', 'VJ', 'QH'],
  airlineCounts = {},
  maxPriceLimit = 5000000,
  minPriceLimit = 500000,
}) {
  // Local state cho thanh trượt giá: chỉ gửi request/lọc khi nhả chuột (onMouseUp)
  const [localPrice, setLocalPrice] = useState(filters.maxPrice || maxPriceLimit);

  useEffect(() => {
    setLocalPrice(filters.maxPrice || maxPriceLimit);
  }, [filters.maxPrice, maxPriceLimit]);

  const handleAirlineToggle = (code) => {
    const current = filters.airlines || [];
    const updated = current.includes(code)
      ? current.filter((c) => c !== code)
      : [...current, code];
    onChangeFilters({ ...filters, airlines: updated });
  };

  const handleTimeSlotToggle = (slotId) => {
    const current = filters.departureTimeSlots || [];
    const updated = current.includes(slotId)
      ? current.filter((s) => s !== slotId)
      : [...current, slotId];
    onChangeFilters({ ...filters, departureTimeSlots: updated });
  };

  // Kéo thanh trượt: chỉ cập nhật hiển thị số tiền tạm thời
  const handlePriceDrag = (e) => {
    setLocalPrice(Number(e.target.value));
  };

  // Nhả chuột hoặc kết thúc chạm: gửi request lọc
  const handlePriceCommit = () => {
    onChangeFilters({ ...filters, maxPrice: localPrice });
  };

  const handleCabinClassChange = (cabinClass) => {
    onChangeFilters({ ...filters, cabinClass });
  };

  const formatPrice = (val) => {
    return new Intl.NumberFormat('vi-VN', { style: 'currency', currency: 'VND' }).format(val);
  };

  return (
    <aside className="filter-sidebar-wrapper">
      {/* Header cố định trên đỉnh của sidebar */}
      <div className="filter-sidebar-header">
        <div className="filter-sidebar-title">
          <Filter size={18} />
          <span>Bộ Lọc Tìm Kiếm</span>
        </div>
        <button
          type="button"
          className="btn-filter-reset"
          onClick={() => {
            setLocalPrice(maxPriceLimit);
            onResetFilters();
          }}
          title="Khôi phục bộ lọc mặc định"
        >
          Đặt lại
        </button>
      </div>

      {/* Nội dung lọc cuộn bên dưới và ẩn khi kéo quá header */}
      <div className="filter-scrollable-body">
        
        {/* 1. Hãng hàng không (Không check ô nào -> trả rỗng) */}
        <div className="filter-section-block">
          <div className="filter-section-title">
            <span>Hãng hàng không</span>
          </div>
          {availableAirlines.map((code) => {
            const names = {
              VN: 'Vietnam Airlines',
              VJ: 'Vietjet Air',
              QH: 'Bamboo Airways',
            };
            const isChecked = (filters.airlines || []).includes(code);
            const count = airlineCounts[code] || 0;

            return (
              <label key={code} className="filter-checkbox-row">
                <div className="filter-checkbox-left">
                  <input
                    type="checkbox"
                    checked={isChecked}
                    onChange={() => handleAirlineToggle(code)}
                  />
                  <span className="filter-airline-code">{code}</span>
                  <span>{names[code] || code}</span>
                </div>
                <span className="filter-row-count">({count})</span>
              </label>
            );
          })}
        </div>

        {/* 2. Giờ cất cánh */}
        <div className="filter-section-block">
          <div className="filter-section-title">
            <span>Giờ cất cánh</span>
          </div>
          <div className="filter-slots-grid">
            {TIME_SLOTS.map((slot) => {
              const isActive = (filters.departureTimeSlots || []).includes(slot.id);
              return (
                <div
                  key={slot.id}
                  className={`filter-slot-card ${isActive ? 'active' : ''}`}
                  onClick={() => handleTimeSlotToggle(slot.id)}
                  role="button"
                  tabIndex={0}
                >
                  <strong>{slot.label}</strong>
                  <span>{slot.time}</span>
                </div>
              );
            })}
          </div>
        </div>

        {/* 3. Khoảng giá tối đa (Chỉ gửi request khi nhả chuột onMouseUp / onTouchEnd) */}
        <div className="filter-section-block">
          <div className="filter-section-title">
            <span>Khoảng giá tối đa</span>
          </div>
          <div className="price-slider-wrap">
            <input
              type="range"
              className="price-slider-input"
              min={minPriceLimit}
              max={maxPriceLimit}
              step={100000}
              value={localPrice}
              onChange={handlePriceDrag}
              onMouseUp={handlePriceCommit}
              onTouchEnd={handlePriceCommit}
            />
            <div className="price-slider-labels">
              <span>{formatPrice(minPriceLimit)}</span>
              <strong>{formatPrice(localPrice)}</strong>
            </div>
          </div>
        </div>

        {/* 4. Hạng vé (Cabin Class) */}
        <div className="filter-section-block">
          <div className="filter-section-title">
            <span>Hạng vé</span>
          </div>
          <label className="filter-checkbox-row">
            <div className="filter-checkbox-left">
              <input
                type="radio"
                name="cabinClassFilter"
                checked={!filters.cabinClass || filters.cabinClass === 'ALL'}
                onChange={() => handleCabinClassChange('ALL')}
              />
              <span>Tất cả các hạng</span>
            </div>
          </label>
          <label className="filter-checkbox-row">
            <div className="filter-checkbox-left">
              <input
                type="radio"
                name="cabinClassFilter"
                checked={filters.cabinClass === 'ECONOMY'}
                onChange={() => handleCabinClassChange('ECONOMY')}
              />
              <span>Chỉ Phổ thông (Economy)</span>
            </div>
          </label>
          <label className="filter-checkbox-row">
            <div className="filter-checkbox-left">
              <input
                type="radio"
                name="cabinClassFilter"
                checked={filters.cabinClass === 'BUSINESS'}
                onChange={() => handleCabinClassChange('BUSINESS')}
              />
              <span>Chỉ Thương gia (Business)</span>
            </div>
          </label>
        </div>

      </div>
    </aside>
  );
}
