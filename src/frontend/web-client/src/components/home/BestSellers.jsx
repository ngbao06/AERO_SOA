import React from 'react';
import { Compass, ArrowUpRight } from 'lucide-react';
import './BestSellers.css';

// Danh sách các điểm đến phổ biến kết nối trực tiếp với mạng bay nội địa AERO
const POPULAR_DESTINATIONS = [
  {
    id: 'HAN',
    city: 'Hà Nội',
    title: 'Thủ đô nghìn năm văn hiến với phố cổ rêu phong và ẩm thực tinh hoa',
    fromPrice: '1.250.000 ₫',
    image: 'https://images.unsplash.com/photo-1509042239860-f550ce710b93?auto=format&fit=crop&w=800&q=80',
    badge: 'Văn hóa & Lịch sử',
    flightCount: '24+ chuyến / ngày',
  },
  {
    id: 'DAD',
    city: 'Đà Nẵng',
    title: 'Thành phố đáng sống bên bờ biển Mỹ Khê và cầu Rồng biểu tượng',
    fromPrice: '980.000 ₫',
    image: 'https://images.unsplash.com/photo-1559592413-7cec4d0cae2b?auto=format&fit=crop&w=800&q=80',
    badge: 'Nghỉ dưỡng biển',
    flightCount: '18+ chuyến / ngày',
  },
  {
    id: 'CXR',
    city: 'Khánh Hòa',
    title: 'Vịnh biển Cam Ranh cát trắng mịn cùng những khu resort đẳng cấp',
    fromPrice: '980.000 ₫',
    image: 'https://images.unsplash.com/photo-1507525428034-b723cf961d3e?auto=format&fit=crop&w=800&q=80',
    badge: 'Biển xanh ngọc',
    flightCount: '12+ chuyến / ngày',
  },
  {
    id: 'PQC',
    city: 'Kiên Giang',
    title: 'Đảo ngọc Phú Quốc ngắm hoàng hôn rực rỡ và lặn ngắm san hô tự nhiên',
    fromPrice: '950.000 ₫',
    image: 'https://images.unsplash.com/photo-1540555700478-4be289fbecef?auto=format&fit=crop&w=800&q=80',
    badge: 'Thiên đường đảo',
    flightCount: '14+ chuyến / ngày',
  },
];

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
          {POPULAR_DESTINATIONS.map((item) => (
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
