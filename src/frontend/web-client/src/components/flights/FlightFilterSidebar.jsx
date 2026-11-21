import React, { useState, useEffect } from 'react';
import { SlidersHorizontal, ChevronDown, Clock, Plane, Sparkles, RotateCcw } from 'lucide-react';
import { getAirlineLogoSrc, preloadAirlineLogos } from '../../utils/airlineLogos';
import './FlightFilterSidebar.css';

const TIME_SLOTS = [
  { id: 'early', label: 'Sáng sớm', time: '00:00 – 06:00', start: 0, end: 6 },
  { id: 'morning', label: 'Buổi sáng', time: '06:00 – 12:00', start: 6, end: 12 },
  { id: 'afternoon', label: 'Buổi chiều', time: '12:00 – 18:00', start: 12, end: 18 },
  { id: 'evening', label: 'Buổi tối', time: '18:00 – 24:00', start: 18, end: 24 },
];

const CABIN_OPTIONS = [
  { id: 'ALL', label: 'Tất cả các hạng', sub: 'Phổ thông & Thương gia' },
  { id: 'ECONOMY', label: 'Phổ thông (Economy)', sub: 'Giá tiết kiệm nhất' },
  { id: 'BUSINESS', label: 'Thương gia (Business)', sub: 'Ưu tiên & tiện nghi' },
];

export default function FlightFilterSidebar({
  filters,
  onChangeFilters,
  onResetFilters,
  availableAirlines = [],
  airlineNames = {},
  airlineCounts = {},
  maxPriceLimit = 5000000,
  minPriceLimit = 500000,
}) {
  const [localPrice, setLocalPrice] = useState(filters.maxPrice || maxPriceLimit);
  const [isAirlinesOpen, setIsAirlinesOpen] = useState(false);

  useEffect(() => {
    preloadAirlineLogos();
  }, []);

  useEffect(() => {
    setLocalPrice(filters.maxPrice || maxPriceLimit);
  }, [filters.maxPrice, maxPriceLimit]);

  const selectedAirlines = filters.airlines || [];

  const handleAirlineToggle = (code) => {
    const updated = selectedAirlines.includes(code)
      ? selectedAirlines.filter((c) => c !== code)
      : [...selectedAirlines, code];
    onChangeFilters({ ...filters, airlines: updated });
  };

  const handleSelectAllAirlines = () => {
    const allSelected =
      availableAirlines.length > 0 && selectedAirlines.length === availableAirlines.length;
    onChangeFilters({
      ...filters,
      airlines: allSelected ? [] : [...availableAirlines],
    });
  };

  const handleTimeSlotToggle = (slotId) => {
    const current = filters.departureTimeSlots || [];
    const updated = current.includes(slotId)
      ? current.filter((s) => s !== slotId)
      : [...current, slotId];
    onChangeFilters({ ...filters, departureTimeSlots: updated });
  };

  const handlePriceDrag = (e) => {
    setLocalPrice(Number(e.target.value));
  };

  const handlePriceCommit = () => {
    onChangeFilters({ ...filters, maxPrice: localPrice });
  };

  const handleCabinClassChange = (cabinClass) => {
    onChangeFilters({ ...filters, cabinClass });
  };

  const formatPrice = (val) => {
    return new Intl.NumberFormat('vi-VN', { style: 'currency', currency: 'VND' }).format(val);
  };

  const airlineSummaryLabel =
    availableAirlines.length === 0
      ? 'Chưa có hãng'
      : selectedAirlines.length === availableAirlines.length
        ? `Tất cả (${availableAirlines.length})`
        : `${selectedAirlines.length}/${availableAirlines.length} hãng`;

  const allAirlinesSelected =
    availableAirlines.length > 0 && selectedAirlines.length === availableAirlines.length;

  return (
    <aside className="filter-sidebar-wrapper">
      <div className="filter-sidebar-header">
        <div className="filter-sidebar-title">
          <span className="filter-title-icon">
            <SlidersHorizontal size={15} />
          </span>
          <span>Bộ lọc</span>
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
          <RotateCcw size={13} />
          <span>Đặt lại</span>
        </button>
      </div>

      <div className="filter-scrollable-body">
        {/* 1. Hãng hàng không — Click để slide down */}
        <div className="filter-section-block">
          <button
            type="button"
            className={`filter-accordion-trigger ${isAirlinesOpen ? 'is-open' : ''}`}
            onClick={() => setIsAirlinesOpen((open) => !open)}
            aria-expanded={isAirlinesOpen}
          >
            <div className="filter-accordion-left">
              <Plane size={15} className="filter-section-icon" />
              <div className="filter-accordion-text">
                <span className="filter-accordion-title">Hãng hàng không</span>
                <span className="filter-accordion-summary">{airlineSummaryLabel}</span>
              </div>
            </div>
            <ChevronDown
              size={16}
              className={`filter-accordion-chevron ${isAirlinesOpen ? 'rotated' : ''}`}
            />
          </button>

          <div className={`filter-accordion-panel ${isAirlinesOpen ? 'is-open' : ''}`}>
            <div className="filter-accordion-inner">
              {availableAirlines.length === 0 ? (
                <p className="filter-empty-note">Chưa có hãng bay trong kết quả</p>
              ) : (
                <>
                  <div className="filter-airline-toolbar">
                    <button
                      type="button"
                      className="filter-inline-action"
                      onClick={handleSelectAllAirlines}
                    >
                      {allAirlinesSelected ? 'Bỏ chọn tất cả' : 'Chọn tất cả'}
                    </button>
                  </div>
                  <div className="filter-airlines-list">
                    {availableAirlines.map((code) => {
                      const isChecked = selectedAirlines.includes(code);
                      const count = airlineCounts[code] || 0;
                      const name = airlineNames[code] || code;
                      const logoSrc = getAirlineLogoSrc(name, code);

                      return (
                        <label
                          key={code}
                          className={`filter-airline-option ${isChecked ? 'is-checked' : ''}`}
                        >
                          <div className="filter-airline-left">
                            <input
                              type="checkbox"
                              checked={isChecked}
                              onChange={() => handleAirlineToggle(code)}
                            />
                            <div className="filter-airline-logo-box">
                              <img
                                src={logoSrc}
                                alt={name}
                                className="filter-airline-logo-img"
                                decoding="async"
                              />
                            </div>
                            <span className="filter-airline-name" title={name}>
                              {name}
                            </span>
                          </div>
                          <span className="filter-row-count">{count}</span>
                        </label>
                      );
                    })}
                  </div>
                </>
              )}
            </div>
          </div>
        </div>

        {/* 2. Giờ cất cánh */}
        <div className="filter-section-block">
          <div className="filter-section-title">
            <span className="filter-section-label">
              <Clock size={14} className="filter-section-icon" />
              Giờ cất cánh
            </span>
          </div>
          <div className="filter-slots-grid">
            {TIME_SLOTS.map((slot) => {
              const isActive = (filters.departureTimeSlots || []).includes(slot.id);
              return (
                <button
                  key={slot.id}
                  type="button"
                  className={`filter-slot-card ${isActive ? 'active' : ''}`}
                  onClick={() => handleTimeSlotToggle(slot.id)}
                  aria-pressed={isActive}
                >
                  <strong>{slot.label}</strong>
                  <span>{slot.time}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* 3. Khoảng giá tối đa */}
        <div className="filter-section-block">
          <div className="filter-section-title">
            <span className="filter-section-label">Giá vé tối đa</span>
            <strong className="filter-price-badge">{formatPrice(localPrice)}</strong>
          </div>
          <div className="price-slider-wrap">
            <input
              type="range"
              className="price-slider-input"
              min={minPriceLimit}
              max={Math.max(minPriceLimit, maxPriceLimit)}
              step={100000}
              value={Math.min(
                Math.max(localPrice, minPriceLimit),
                Math.max(minPriceLimit, maxPriceLimit)
              )}
              onChange={handlePriceDrag}
              onMouseUp={handlePriceCommit}
              onTouchEnd={handlePriceCommit}
            />
            <div className="price-slider-labels">
              <span>{formatPrice(minPriceLimit)}</span>
              <span>{formatPrice(Math.max(minPriceLimit, maxPriceLimit))}</span>
            </div>
          </div>
        </div>

        {/* 4. Hạng vé (Cabin Class) */}
        <div className="filter-section-block">
          <div className="filter-section-title">
            <span className="filter-section-label">
              <Sparkles size={14} className="filter-section-icon" />
              Hạng vé
            </span>
          </div>
          <div className="filter-cabin-list">
            {CABIN_OPTIONS.map((opt) => {
              const isSelected = (filters.cabinClass || 'ALL') === opt.id;
              return (
                <label
                  key={opt.id}
                  className={`filter-cabin-option ${isSelected ? 'is-selected' : ''}`}
                >
                  <input
                    type="radio"
                    name="cabinClassFilter"
                    checked={isSelected}
                    onChange={() => handleCabinClassChange(opt.id)}
                  />
                  <span className="filter-cabin-text">
                    <strong>{opt.label}</strong>
                    <small>{opt.sub}</small>
                  </span>
                </label>
              );
            })}
          </div>
        </div>
      </div>
    </aside>
  );
}
