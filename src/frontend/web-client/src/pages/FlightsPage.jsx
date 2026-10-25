import React from 'react';
import { Plane, ArrowLeft, Clock } from 'lucide-react';
import { useCurrentRoute, navigate } from '../utils/navigation';
import './PlaceholderPage.css';

export default function FlightsPage() {
  const { query } = useCurrentRoute();

  const from = query.from || 'HAN';
  const to = query.to || 'SGN';
  const departureDate = query.departureDate || 'Chưa chọn ngày';
  const passengers = query.passengers || '1';
  const cabinClass = query.cabinClass === 'BUSINESS' ? 'Thương gia' : 'Phổ thông';

  return (
    <div className="placeholder-page animate-fade-in">
      {/* Top Banner */}
      <section className="placeholder-hero">
        <div className="container placeholder-hero-content">
          <div className="placeholder-badge">
            <Plane size={14} />
            <span>Kết Quả Tìm Kiếm Chuyến Bay</span>
          </div>
          <h1 className="placeholder-hero-title">
            Chặng bay: {from} ➔ {to}
          </h1>
          <p className="placeholder-hero-desc">
            Danh sách chuyến bay đang được kết nối trực tiếp với Flight Catalog Service.
          </p>
        </div>
      </section>

      {/* Main Content Box */}
      <div className="container">
        <div className="placeholder-card">
          <div className="placeholder-icon-wrap">
            <Clock size={32} />
          </div>

          <h2 className="placeholder-title">Tính Năng Đặt Vé & Chọn Chuyến Bay</h2>
          <p className="placeholder-desc">
            Trang danh sách chuyến bay, sơ đồ chọn ghế thời gian thực và luồng Saga thanh toán giữ chỗ 
            đang được chuẩn bị cho giai đoạn tiếp theo theo chuẩn SRS.md.
          </p>

          {/* Search Parameters Box */}
          <div className="placeholder-params-box">
            <h3 className="placeholder-params-title">Thông tin tìm kiếm đã nhận</h3>
            <div className="placeholder-params-grid">
              <div className="placeholder-param-item">
                <span className="placeholder-param-label">Điểm khởi hành</span>
                <span className="placeholder-param-val">{from}</span>
              </div>
              <div className="placeholder-param-item">
                <span className="placeholder-param-label">Điểm hạ cánh</span>
                <span className="placeholder-param-val">{to}</span>
              </div>
              <div className="placeholder-param-item">
                <span className="placeholder-param-label">Ngày khởi hành</span>
                <span className="placeholder-param-val">{departureDate}</span>
              </div>
              <div className="placeholder-param-item">
                <span className="placeholder-param-label">Số hành khách</span>
                <span className="placeholder-param-val">{passengers} người</span>
              </div>
              <div className="placeholder-param-item">
                <span className="placeholder-param-label">Hạng vé</span>
                <span className="placeholder-param-val">{cabinClass}</span>
              </div>
            </div>
          </div>

          <div className="placeholder-actions">
            <button
              type="button"
              className="btn btn-primary btn-back-home"
              onClick={() => navigate('/')}
            >
              <ArrowLeft size={16} />
              <span>Quay lại trang chủ tìm chuyến khác</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
