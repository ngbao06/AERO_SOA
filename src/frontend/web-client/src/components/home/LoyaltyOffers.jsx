import React from 'react';
import { Award, Shield, Crown, Check, ArrowRight, Sparkles } from 'lucide-react';
import { useAuthStore } from '../../stores/useAuthStore';
import './LoyaltyOffers.css';

// Các hạng hội viên chính thức theo đặc tả nghiệp vụ SRS.md và loyalty_db
const LOYALTY_TIERS = [
  {
    tier: 'SILVER',
    name: 'Hội Viên Bạc (Silver)',
    minPoints: 0,
    color: '#94a3b8',
    icon: 'Shield',
    benefits: [
      'Tích lũy dặm bay sau mỗi hành trình',
      'Đổi dặm lấy voucher giảm giá và quà tặng',
      'Ưu tiên chọn chỗ ngồi tiêu chuẩn miễn phí',
      'Nhận tin khuyến mãi sớm nhất 24 giờ',
    ],
  },
  {
    tier: 'GOLD',
    name: 'Hội Viên Vàng (Gold)',
    minPoints: 10000,
    color: '#eab308',
    icon: 'Award',
    isPopular: true,
    benefits: [
      'Đặc quyền nâng hạng Thương gia tại Gate (Gate Upgrade)',
      'Thêm 1 kiện hành lý ký gửi 23kg miễn phí',
      'Ưu tiên làm thủ tục tại quầy SkyPriority',
      'Tặng 1.000 dặm thưởng vào ngày sinh nhật',
    ],
  },
  {
    tier: 'DIAMOND',
    name: 'Hội Viên Kim Cương (Diamond)',
    minPoints: 50000,
    color: '#0ea5e9',
    icon: 'Crown',
    benefits: [
      'Sử dụng phòng chờ Thương gia (Lotus Lounge) cao cấp',
      'Ưu tiên Gate Upgrade cao nhất khi còn ghế trống',
      'Lối đi an ninh và lên máy bay riêng biệt',
      'Hỗ trợ đường dây nóng 24/7 chuyên biệt',
    ],
  },
];

export default function LoyaltyOffers() {
  const { openAuthModal, isAuthenticated } = useAuthStore();

  const getTierIcon = (iconName) => {
    switch (iconName) {
      case 'Crown': return <Crown size={22} />;
      case 'Award': return <Award size={22} />;
      default: return <Shield size={22} />;
    }
  };

  return (
    <section id="loyalty-section" className="loyalty-offers-section">
      <div className="container">
        {/* Section Header */}
        <div className="section-header text-center">
          <div className="section-badge badge-gold">
            <Crown size={14} />
            <span>AERO Loyalty Club</span>
          </div>
          <h2 className="section-title">Đặc Quyền Khách Hàng Thân Thiết</h2>
          <p className="section-subtitle max-w-700">
            Tích lũy dặm bay sau mỗi chuyến bay hoàn thành và trải nghiệm đặc quyền nâng hạng ghế Thương gia miễn phí tại quầy Gate Agent.
          </p>
        </div>

        {/* 3 Tier Cards */}
        <div className="loyalty-cards-grid">
          {LOYALTY_TIERS.map((tier) => (
            <div 
              key={tier.tier} 
              className={`tier-card ${tier.isPopular ? 'popular-tier' : ''}`}
            >
              {tier.isPopular && (
                <div className="popular-badge">
                  <Sparkles size={13} />
                  <span>Khuyên Dùng • Có Quyền Lợi Gate Upgrade</span>
                </div>
              )}

              <div className="tier-card-header">
                <div className="tier-icon-wrap" style={{ color: tier.color, background: `${tier.color}15` }}>
                  {getTierIcon(tier.icon)}
                </div>
                <div>
                  <h3 className="tier-name">{tier.name}</h3>
                  <span className="tier-threshold">
                    {tier.minPoints === 0 ? 'Mặc định khi đăng ký' : `Từ ${tier.minPoints.toLocaleString()} dặm`}
                  </span>
                </div>
              </div>

              {/* Benefit list */}
              <ul className="tier-benefits-list">
                {tier.benefits.map((b, idx) => (
                  <li key={idx} className="tier-benefit-item">
                    <Check size={16} className="benefit-check-icon" />
                    <span>{b}</span>
                  </li>
                ))}
              </ul>

              {/* CTA per Tier */}
              <div className="tier-card-footer">
                {!isAuthenticated ? (
                  <button 
                    type="button" 
                    className={`btn ${tier.isPopular ? 'btn-primary' : 'btn-outline'} btn-full`}
                    onClick={() => openAuthModal('register')}
                  >
                    <span>Gia nhập hạng {tier.tier}</span>
                    <ArrowRight size={16} />
                  </button>
                ) : (
                  <div className="tier-current-note">
                    <span>Đã tham gia chương trình tích dặm</span>
                  </div>
                )}
              </div>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
