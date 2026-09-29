import React from 'react';
import { Compass, ArrowUpRight } from 'lucide-react';
import { MOCK_BEST_SELLERS } from '../../data/mockData';
import './BestSellers.css';

export default function BestSellers({ onSelectDestination }) {
  return (
    <section className="bestsellers-section">
      <div className="container">
        <div className="section-header">
          <div className="section-badge">
            <Compass size={14} />
            <span>Xu Hướng Du Lịch 2026</span>
          </div>
          <h2 className="section-title">Điểm Đến Thịnh Hành Nhất</h2>
          <p className="section-subtitle">
            Khám phá những vùng đất tuyệt mỹ được hành khách AERO lựa chọn nhiều nhất trong mùa này
          </p>
        </div>

        <div className="bestsellers-grid">
          {MOCK_BEST_SELLERS.map((item) => (
            <div 
              key={item.id} 
              className="destination-card"
              onClick={() => onSelectDestination && onSelectDestination(item)}
            >
              <div className="dest-image-wrap">
                <img src={item.image} alt={item.city} className="dest-img" loading="lazy" />
                <span className="dest-badge">{item.badge}</span>
              </div>

              <div className="dest-overlay-content">
                <div className="dest-meta-top">
                  <span className="dest-flight-count">{item.flightCount}</span>
                </div>
                <h3 className="dest-city-title">{item.city}</h3>
                <p className="dest-desc-text">{item.title}</p>
                <div className="dest-price-row">
                  <div>
                    <span className="dest-price-label">Vé một chiều từ</span>
                    <p className="dest-price-num">{item.fromPrice}</p>
                  </div>
                  <div className="dest-explore-btn">
                    <ArrowUpRight size={18} />
                  </div>
                </div>
              </div>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
