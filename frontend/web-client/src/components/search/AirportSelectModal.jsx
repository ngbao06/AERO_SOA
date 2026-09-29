import React, { useState, useEffect, useRef } from 'react';
import { X, Search, MapPin } from 'lucide-react';
import { MOCK_AIRPORTS } from '../../data/mockData';
import './AirportSelectModal.css';

export default function AirportSelectModal({ isOpen, onClose, onSelect, title = "Chọn sân bay" }) {
  const [searchTerm, setSearchTerm] = useState('');
  const dropdownRef = useRef(null);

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

  const filteredAirports = MOCK_AIRPORTS.filter(airport => 
    airport.city.toLowerCase().includes(searchTerm.toLowerCase()) ||
    airport.iataCode.toLowerCase().includes(searchTerm.toLowerCase()) ||
    airport.name.toLowerCase().includes(searchTerm.toLowerCase())
  );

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
        </div>
        {filteredAirports.length > 0 ? (
          filteredAirports.map((airport) => (
            <div 
              key={airport.id} 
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
