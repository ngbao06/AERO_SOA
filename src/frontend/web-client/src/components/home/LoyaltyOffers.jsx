import React, { useCallback, useEffect, useState } from 'react';
import { AlertCircle, ArrowRight, Award, Check, Crown, LogIn, RefreshCw, Shield, Sparkles } from 'lucide-react';
import { loyaltyApi } from '../../api/loyaltyApi';
import { useAuthStore } from '../../stores/useAuthStore';
import { useToastStore } from '../../stores/useToastStore';
import { navigate } from '../../utils/navigation';
import './LoyaltyOffers.css';

const TIER_VISUALS = {
  SILVER: {
    name: 'Hạng Silver',
    color: '#64748b',
    icon: Shield,
    summary: 'Hạng tiêu chuẩn dành cho thành viên tích lũy điểm thưởng trên mỗi hành trình.',
  },
  GOLD: {
    name: 'Hạng Gold',
    color: '#ca8a04',
    icon: Award,
    summary: 'Đủ điều kiện nâng hạng ghế Thương gia tại cửa khởi hành theo chính sách Gate Upgrade.',
  },
  DIAMOND: {
    name: 'Hạng Diamond',
    color: '#0284c7',
    icon: Crown,
    summary: 'Hạng cao cấp nhất với ưu tiên nâng hạng ghế tại cửa khởi hành và đặc quyền hội viên.',
  },
};

export default function LoyaltyOffers() {
  const [rules, setRules] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const openAuthModal = useAuthStore((state) => state.openAuthModal);
  const isAuthenticated = useAuthStore((state) => state.isAuthenticated);
  const showToast = useToastStore((state) => state.showToast);

  const loadTierRules = useCallback(async ({ notifyOnError = false } = {}) => {
    setLoading(true);
    setError(null);
    try {
      const res = await loyaltyApi.getTierRules();
      const rawItems = Array.isArray(res) ? res : res?.items || [];
      const activeItems = rawItems.filter((r) => !r.status || r.status === 'ACTIVE');
      const list = (activeItems.length > 0 ? activeItems : rawItems).sort(
        (a, b) => Number(a.minimumPoints || 0) - Number(b.minimumPoints || 0)
      );
      setRules(list);
    } catch (err) {
      setRules([]);
      setError({
        status: err?.status ?? null,
        message: err?.message || 'Không thể tải quy tắc hạng thành viên.',
      });
      if (notifyOnError && err?.status !== 401) {
        showToast(err?.message || 'Không thể tải quy tắc hạng thành viên.', 'error', 3000);
      }
    } finally {
      setLoading(false);
    }
  }, [showToast]);

  useEffect(() => {
    loadTierRules();
  }, [loadTierRules, isAuthenticated]);

  return (
    <section id="loyalty-section" className="loyalty-offers-section">
      <div className="container">
        <div className="section-header text-center">
          <div className="section-badge badge-gold">
            <Crown size={14} />
            <span>AERO Loyalty Club</span>
          </div>
          <h2 className="section-title">Chính Sách Hạng Thành Viên</h2>
          <p className="section-subtitle max-w-700">
            Ngưỡng điểm và dặm bay thăng hạng được đồng bộ trực tiếp từ Loyalty &amp; Voucher Service.
          </p>
        </div>

        {loading && (
          <div className="loyalty-cards-grid" aria-busy="true">
            {[1, 2, 3].map((idx) => (
              <div key={idx} className="tier-card tier-card-skeleton" />
            ))}
          </div>
        )}

        {!loading && error && (
          <div className="loyalty-state-box" role="alert">
            {error.status === 401 || !isAuthenticated ? (
              <>
                <Crown size={26} className="loyalty-state-icon" />
                <h3>Đăng nhập để xem bảng quy tắc hạng thành viên</h3>
                <p>
                  Hệ thống yêu cầu xác thực để truy cập thông tin hạng thành viên và tích lũy dặm bay của bạn.
                </p>
                <div className="loyalty-state-actions">
                  <button
                    type="button"
                    className="btn btn-primary"
                    onClick={() => openAuthModal('login')}
                  >
                    <LogIn size={16} />
                    <span>Đăng nhập</span>
                  </button>
                  <button
                    type="button"
                    className="btn btn-outline"
                    onClick={() => loadTierRules({ notifyOnError: true })}
                  >
                    <RefreshCw size={16} />
                    <span>Thử lại</span>
                  </button>
                </div>
              </>
            ) : (
              <>
                <AlertCircle size={26} className="loyalty-state-icon error" />
                <h3>Không thể tải chính sách hạng thành viên</h3>
                <p>{error.message}</p>
                <button
                  type="button"
                  className="btn btn-primary"
                  onClick={() => loadTierRules({ notifyOnError: true })}
                >
                  <RefreshCw size={16} />
                  <span>Thử lại</span>
                </button>
              </>
            )}
          </div>
        )}

        {!loading && !error && rules.length === 0 && (
          <div className="loyalty-state-box">
            <Shield size={26} className="loyalty-state-icon" />
            <h3>Chưa có quy tắc hạng thành viên đang áp dụng</h3>
            <p>Quản trị viên chưa kích hoạt quy tắc nâng hạng nào trên hệ thống.</p>
            <button
              type="button"
              className="btn btn-outline"
              onClick={() => loadTierRules({ notifyOnError: true })}
            >
              <RefreshCw size={16} />
              <span>Làm mới</span>
            </button>
          </div>
        )}

        {!loading && !error && rules.length > 0 && (
          <div className="loyalty-cards-grid">
            {rules.map((rule) => {
              const tierKey = String(rule.tier || 'SILVER').toUpperCase();
              const visual = TIER_VISUALS[tierKey] || {
                name: `Hạng ${tierKey}`,
                color: '#0284c7',
                icon: Shield,
                summary: 'Chính sách thành viên AERO Loyalty Club.',
              };
              const TierIcon = visual.icon;
              const isGold = tierKey === 'GOLD';
              const minPoints = Number(rule.minimumPoints || 0);
              const minMiles = Number(rule.minimumFlightMiles || 0);

              return (
                <div
                  key={rule.id || tierKey}
                  className={`tier-card ${isGold ? 'popular-tier' : ''}`}
                >
                  {isGold && (
                    <div className="popular-badge">
                      <Sparkles size={13} />
                      <span>Mức Phổ Biến • Gate Upgrade</span>
                    </div>
                  )}

                  <div className="tier-card-header">
                    <div
                      className="tier-icon-wrap"
                      style={{ color: visual.color, background: `${visual.color}15` }}
                    >
                      <TierIcon size={22} />
                    </div>
                    <div>
                      <h3 className="tier-name">{visual.name}</h3>
                      <span className="tier-threshold">
                        Tối thiểu {minPoints.toLocaleString('vi-VN')} điểm · Trạng thái {rule.status}
                      </span>
                    </div>
                  </div>

                  <ul className="tier-benefits-list">
                    <li className="tier-benefit-item">
                      <Check size={16} className="benefit-check-icon" />
                      <span>
                        Ngưỡng điểm tích lũy: <strong>{minPoints.toLocaleString('vi-VN')} điểm</strong>
                      </span>
                    </li>
                    <li className="tier-benefit-item">
                      <Check size={16} className="benefit-check-icon" />
                      <span>
                        Ngưỡng dặm bay: <strong>{minMiles.toLocaleString('vi-VN')} dặm</strong>
                      </span>
                    </li>
                    <li className="tier-benefit-item">
                      <Check size={16} className="benefit-check-icon" />
                      <span>{visual.summary}</span>
                    </li>
                  </ul>

                  <div className="tier-card-footer">
                    {!isAuthenticated ? (
                      <button
                        type="button"
                        className={`btn ${isGold ? 'btn-primary' : 'btn-outline'} btn-full`}
                        onClick={() => openAuthModal('register')}
                      >
                        <span>Đăng ký tích điểm ({tierKey})</span>
                        <ArrowRight size={16} />
                      </button>
                    ) : (
                      <button
                        type="button"
                        className={`btn ${isGold ? 'btn-primary' : 'btn-outline'} btn-full`}
                        onClick={() => navigate('/loyalty/points')}
                      >
                        <span>Xem hồ sơ Loyalty của tôi</span>
                        <ArrowRight size={16} />
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </section>
  );
}
