import React, { useState, useEffect, useRef, useCallback } from 'react';
import { X, Search, MapPin, AlertCircle, RefreshCw } from 'lucide-react';
import { useToastStore } from '../../stores/useToastStore';
import { loadAirports } from './airportLoader';
import './AirportSelectModal.css';

export default function AirportSelectModal({ isOpen, onClose, onSelect, title = 'Chọn sân bay' }) {
  const [searchTerm, setSearchTerm] = useState('');
  const [airports, setAirports] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState(null);
  const dropdownRef = useRef(null);
  const showToast = useToastStore((state) => state.showToast);

  const fetchAirports = useCallback(
    async ({ force = false, notifyOnError = false } = {}) => {
      setIsLoading(true);
      setError(null);
      try {
        const list = await loadAirports({ force });
        setAirports(list);
      } catch (err) {
        const msg = err?.message || 'Không thể tải danh sách sân bay từ máy chủ.';
        setError(msg);
        if (notifyOnError) {
          showToast(msg, 'error', 3500);
        }
      } finally {
        setIsLoading(false);
      }
    },
    [showToast]
  );

  useEffect(() => {
    fetchAirports({ force: false, notifyOnError: false });
  }, [fetchAirports]);

  useEffect(() => {
    if (!isOpen) {
      setSearchTerm('');
      return;
    }

    if (airports.length === 0 && !isLoading) {
      fetchAirports({ force: true, notifyOnError: true });
    }

    const handleClickOutside = (e) => {
      if (dropdownRef.current && dropdownRef.current.contains(e.target)) {
        return;
      }
      if (e.target.closest('.airport-field') || e.target.closest('.compact-field-btn')) {
        return;
      }
      onClose();
    };

    const handleKeyDown = (e) => {
      if (e.key === 'Escape') onClose();
    };

    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [isOpen, onClose, airports.length, isLoading, fetchAirports]);

  if (!isOpen) return null;

  const filteredAirports = airports.filter((airport) => {
    const term = searchTerm.toLowerCase();
    const city = (airport.city || '').toLowerCase();
    const code = (airport.iataCode || '').toLowerCase();
    const name = (airport.name || '').toLowerCase();
    return city.includes(term) || code.includes(term) || name.includes(term);
  });

  return (
    <div className="airport-dropdown-menu" ref={dropdownRef} onClick={(e) => e.stopPropagation()}>
      <div className="airport-dropdown-header">
        <span className="airport-dropdown-title">{title}</span>
        <button type="button" className="airport-dropdown-close" onClick={onClose} title="Đóng">
          <X size={15} />
        </button>
      </div>

      {/* Search Bar */}
      <div className="airport-search-wrap">
        <Search size={16} className="airport-search-icon" />
        <input
          type="text"
          className="airport-search-input"
          placeholder="Tìm theo thành phố, sân bay hoặc mã IATA..."
          value={searchTerm}
          onChange={(e) => setSearchTerm(e.target.value)}
          autoFocus
        />
        {searchTerm && (
          <button
            type="button"
            className="search-clear-btn"
            onClick={() => setSearchTerm('')}
            title="Xóa"
          >
            <X size={13} />
          </button>
        )}
      </div>

      {/* Airport List */}
      <div className="airport-list">
        <div className="airport-list-header">
          <span>{searchTerm ? 'Kết quả tìm kiếm' : 'Sân bay khả dụng'}</span>
          {isLoading && <span className="airport-loading-hint">Đang tải...</span>}
        </div>

        {isLoading && airports.length === 0 ? (
          <div className="airport-empty-state">
            <p>Đang tải danh sách sân bay...</p>
          </div>
        ) : error && airports.length === 0 ? (
          <div className="airport-error-state">
            <AlertCircle size={20} className="airport-error-icon" />
            <p>{error}</p>
            <button
              type="button"
              className="btn-airport-retry"
              onClick={() => fetchAirports({ force: true, notifyOnError: true })}
            >
              <RefreshCw size={14} />
              <span>Thử lại</span>
            </button>
          </div>
        ) : filteredAirports.length > 0 ? (
          filteredAirports.map((airport) => (
            <div
              key={airport.id || airport.iataCode}
              className="airport-item"
              onClick={() => {
                onSelect(airport);
                onClose();
              }}
            >
              <div className="airport-item-left">
                <div className="airport-icon-badge">
                  <MapPin size={16} />
                </div>
                <div className="airport-item-text">
                  <p className="airport-city-name">{airport.city || airport.name}</p>
                  <p className="airport-full-name">{airport.name}</p>
                </div>
              </div>
              <div className="airport-iata-badge">
                {airport.iataCode}
              </div>
            </div>
          ))
        ) : (
          <div className="airport-empty-state">
            <p>
              {searchTerm
                ? `Không tìm thấy sân bay phù hợp với "${searchTerm}"`
                : 'Chưa có dữ liệu sân bay khả dụng.'}
            </p>
          </div>
        )}
      </div>
    </div>
  );
}
