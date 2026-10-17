import React from 'react';
import { BadgeCheck, Clock3, Sparkles } from 'lucide-react';
import './HeroBanner.css';

export default function HeroBanner({ children }) {
  return (
    <section className="hero-banner-section">
      <div className="hero-bg-overlay" />
      <div className="container hero-container">
        <div className="hero-content">
          <div className="hero-badge animate-fade-in">
            <Sparkles size={16} />
            <span>Đặt vé nhanh · Giá minh bạch</span>
          </div>
          <h1 className="hero-headline animate-fade-in">
            Mỗi hành trình bắt đầu thật nhẹ nhàng
          </h1>
          <p className="hero-subheadline animate-fade-in">
            Tìm chuyến bay phù hợp, giữ ghế an toàn trong 5 phút và tích dặm AERO trên mỗi hành trình.
          </p>

          <div className="hero-features-row">
            <div className="hero-feat-item">
              <Clock3 size={18} className="hero-feat-icon" />
              <span>Giữ ghế tức thì</span>
            </div>
            <div className="hero-feat-item">
              <BadgeCheck size={18} className="hero-feat-icon" />
              <span>Tích dặm mỗi chuyến</span>
            </div>
          </div>
        </div>
      </div>
      {children && (
        <div id="search-section" className="hero-search-slot">
          {children}
        </div>
      )}
    </section>
  );
}
