import React from 'react';
import { Star, ShieldCheck, Plane, Check } from 'lucide-react';
import { MOCK_AIRLINES } from '../../data/mockData';
import './RecommendedAirlines.css';

export default function RecommendedAirlines() {
  return (
    <section className="airlines-section">
      <div className="container">
        <div className="section-header">
          <div className="section-badge">
            <Plane size={14} />
            <span>Đối Tác Hàng Không (Catalog Service)</span>
          </div>
          <h2 className="section-title">Hãng Bay Đề Xuất & Tin Cậy</h2>
          <p className="section-subtitle">
            Hợp tác chính thức cùng các hãng hàng không hàng đầu, đảm bảo dịch vụ bay chuẩn quốc tế
          </p>
        </div>

        <div className="airlines-grid">
          {MOCK_AIRLINES.map((airline) => (
            <div key={airline.id} className="airline-card">
              <div className="airline-card-top">
                <div className="airline-brand-badge" style={{ backgroundColor: airline.color }}>
                  <span>{airline.logoText}</span>
                </div>
                <div className="airline-rating-pill">
                  <Star size={14} className="star-icon" />
                  <span>{airline.rating}</span>
                </div>
              </div>

              <h3 className="airline-title">{airline.name}</h3>
              <p className="airline-tagline">{airline.tagline}</p>

              <div className="airline-features-list">
                {airline.features.map((feat, i) => (
                  <div key={i} className="airline-feat-row">
                    <Check size={14} className="feat-check" />
                    <span>{feat}</span>
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
