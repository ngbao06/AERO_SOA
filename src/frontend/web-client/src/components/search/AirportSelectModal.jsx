import React, { useState, useEffect, useRef } from 'react';
import { X, Search, MapPin } from 'lucide-react';
import { flightApi } from '../../api/flightApi';
import { MOCK_AIRPORTS } from '../../data/mockData';
import './AirportSelectModal.css';

export default function AirportSelectModal({ isOpen, onClose, onSelect, title = "Chọn sân bay" }) {
  const [searchTerm, setSearchTerm] = useState('');
  const [airports, setAirports] = useState(MOCK_AIRPORTS);
  const [isLoading, setIsLoading] = useState(false);
  const dropdownRef = useRef(null);

  // Gọi API /airports khi modal mở hoặc khi component mount
  useEffect(() => {
    let isMounted = true;

    const fetchAirports = async () => {
      setIsLoading(true);
      try {
        const data = await flightApi.getAirports();
        if (isMounted && Array.isArray(data) && data.length > 0) {
          setAirports(data);
        }
      } catch (err) {
        console.error('Lỗi khi tải danh sách sân bay từ API:', err);
      } finally {
        if (isMounted) setIsLoading(false);
      }
    };

    fetchAirports();

    return () => {
      isMounted = false;
    };
  }, []);

  useEffect(() => {
    if (!isOpen) {
      setSearchTerm('');
      return;
    }

    const handleClickOutside = (e) => {
      if (dropdownRef.current && dropdownRef.current.contains(e.target)) {
        return;
      }
      if (e.target.closest('.airport-field')) {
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
  }, [isOpen, onClose]);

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
          <span>{searchTerm ? 'Kết quả tìm kiếm' : 'Sân bay phổ biến'}</span>
          {isLoading && <span style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>Đang cập nhật...</span>}
        </div>
        {filteredAirports.length > 0 ? (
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
                  <p className="airport-city-name">{airport.city}</p>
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
            <p>Không tìm thấy sân bay phù hợp với "{searchTerm}"</p>
          </div>
        )}
      </div>
    </div>
  );
}
