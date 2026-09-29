import React from 'react';
import { Sparkles, Shield, Compass } from 'lucide-react';
import './HeroBanner.css';

export default function HeroBanner() {
  return (
    <section className="hero-banner-section">
      <div className="hero-bg-overlay"></div>
      <div className="container hero-container">
        <div className="hero-content">
          <div className="hero-badge animate-fade-in">
            <Sparkles size={16} />
            <span>Nền tảng Hàng không & Khách hàng thân thiết AERO</span>
          </div>
          <h1 className="hero-headline animate-fade-in">
            Vạn Dặm Bay <br /> Trọn Trải Nghiệm Cùng AERO
          </h1>
          <p className="hero-subheadline animate-fade-in">
            Khám phá hơn 50+ đường bay nội địa & quốc tế với giá vé cố định minh bạch,
            giữ chỗ thông minh trong 5 phút và hưởng đặc quyền nâng hạng Thương gia độc quyền.
          </p>

          <div className="hero-features-row">
            <div className="hero-feat-item">
              <Shield size={18} className="hero-feat-icon" />
              <span>Chống Overbooking & Giữ ghế tức thì</span>
            </div>
            <div className="hero-feat-item">
              <Compass size={18} className="hero-feat-icon" />
              <span>Tích lũy dặm bay mỗi chuyến đi</span>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
