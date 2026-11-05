import React, { useState, useEffect } from 'react';
import { Award, Sparkles, Tag, Copy, Check, CheckCircle2, Loader2 } from 'lucide-react';
import { loyaltyApi } from '../../api/loyaltyApi';
import { useToastStore } from '../../stores/useToastStore';
import { navigate } from '../../utils/navigation';
import './LoyaltySection.css';

export default function LoyaltySection({ subTab = 'points' }) {
  const { showToast } = useToastStore();
  const [activeTab, setActiveTab] = useState(subTab === 'vouchers' ? 'vouchers' : 'points');
  const [copiedCode, setCopiedCode] = useState(null);
  const [isLoading, setIsLoading] = useState(true);
  const [profile, setProfile] = useState({ tier: 'SILVER', points: 0 });
  const [vouchers, setVouchers] = useState([]);
  const [tierRules, setTierRules] = useState([]);

  useEffect(() => {
    let isMounted = true;
    const fetchLoyaltyData = async () => {
      setIsLoading(true);
      try {
        const [profRes, vchRes, tierRes] = await Promise.allSettled([
          loyaltyApi.getMyLoyaltyProfile(),
          loyaltyApi.getVouchers(),
          loyaltyApi.getTierRules(),
        ]);

        if (isMounted) {
          if (profRes.status === 'fulfilled' && profRes.value) {
            setProfile({
              tier: profRes.value.tier || profRes.value.currentTier || 'SILVER',
              points: Number(profRes.value.points || profRes.value.points_balance || profRes.value.pointsBalance || 0),
            });
          }
          if (vchRes.status === 'fulfilled') {
            const vList = Array.isArray(vchRes.value) ? vchRes.value : [];
            setVouchers(vList);
          }
          if (tierRes.status === 'fulfilled') {
            const tList = Array.isArray(tierRes.value) ? tierRes.value : [];
            setTierRules(tList);
          }
        }
      } catch (err) {
        showToast(err.message || 'Không thể tải thông tin khách hàng thân thiết.', 'error');
      } finally {
        if (isMounted) {
          setIsLoading(false);
        }
      }
    };

    fetchLoyaltyData();
    return () => {
      isMounted = false;
    };
  }, [showToast]);

  const handleTabChange = (tab) => {
    setActiveTab(tab);
    navigate(`/loyalty/${tab}`);
  };

  const handleCopyCode = (code) => {
    if (!code) return;
    navigator.clipboard.writeText(code);
    setCopiedCode(code);
    showToast(`Đã sao chép mã voucher: ${code}`, 'success', 2500);
    setTimeout(() => setCopiedCode(null), 2000);
  };

  const tierName = profile.tier || 'SILVER';
  const tierColor = tierName === 'DIAMOND' ? '#7E22CE' : tierName === 'GOLD' ? '#D97706' : '#64748B';

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
      {/* 1. Header Card */}
      <div className="profile-section-card">
        <div className="profile-section-topbar">
          <div>
            <h1 className="profile-section-title">
              Khách hàng thân thiết AERO Miles
            </h1>
            <p className="profile-section-subtitle">
              Tích lũy dặm thưởng trên mỗi chuyến bay, thăng hạng thẻ và áp dụng mã ưu đãi vé máy bay trực tiếp từ Gateway.
            </p>
          </div>
        </div>

        {/* Navigation Tabs */}
        <div className="profile-tab-pills">
          <button
            type="button"
            onClick={() => handleTabChange('points')}
            className={`profile-tab-pill ${activeTab === 'points' ? 'active' : ''}`}
          >
            <Sparkles size={15} />
            <span>Điểm thưởng & Hạng thẻ</span>
          </button>
          <button
            type="button"
            onClick={() => handleTabChange('vouchers')}
            className={`profile-tab-pill ${activeTab === 'vouchers' ? 'active' : ''}`}
          >
            <Tag size={15} />
            <span>Kho Vouchers ({vouchers.length})</span>
          </button>
        </div>
      </div>

      {isLoading ? (
        <div className="profile-section-card" style={{ textAlign: 'center', padding: '40px' }}>
          <Loader2 size={32} className="animate-spin" style={{ color: 'var(--primary)', margin: '0 auto 12px' }} />
          <p style={{ color: 'var(--text-muted)', fontSize: '0.9rem' }}>Đang nạp thông tin dặm thưởng...</p>
        </div>
      ) : activeTab === 'points' ? (
        /* 2. SUBTAB: POINTS & TIER */
        <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
          {/* Tier Card Banner */}
          <div className="loyalty-banner-gold" style={{ background: `linear-gradient(135deg, ${tierColor} 0%, #0C2340 100%)` }}>
            <div className="loyalty-banner-header">
              <div>
                <span style={{ fontSize: '0.72rem', fontFamily: 'monospace', letterSpacing: '1px', textTransform: 'uppercase', color: '#FEF3C7', fontWeight: 800 }}>
                  Thẻ Hội Viên AERO Miles
                </span>
                <h2 className="loyalty-tier-title" style={{ color: '#ffffff' }}>
                  Hạng {tierName}
                </h2>
                <p style={{ fontSize: '0.82rem', color: '#FEF3C7', marginTop: '4px' }}>
                  Dặm khả dụng: <b style={{ color: '#ffffff', fontSize: '1.05rem' }}>{profile.points.toLocaleString('vi-VN')} dặm</b>
                </p>
              </div>

              <div className="loyalty-expiring-card">
                <span style={{ fontSize: '0.72rem', color: '#FEF3C7', display: 'block' }}>Trạng thái tài khoản:</span>
                <span style={{ fontFamily: 'monospace', fontWeight: 800, fontSize: '0.95rem', color: '#ffffff' }}>
                  ACTIVE
                </span>
              </div>
            </div>
          </div>

          {/* Tier Rules from Gateway */}
          <div className="profile-section-card">
            <h3 style={{ fontSize: '0.92rem', fontWeight: 800, color: 'var(--navy)', display: 'flex', alignItems: 'center', gap: '8px' }}>
              <Award size={18} style={{ color: 'var(--gold)' }} />
              Quy tắc phân hạng thành viên
            </h3>
            <div className="loyalty-benefits-grid" style={{ marginTop: '12px' }}>
              {tierRules.length > 0 ? (
                tierRules.map((rule) => (
                  <div key={rule.id || rule.tier} className="benefit-card-item">
                    <CheckCircle2 size={16} style={{ color: '#059669', flexShrink: 0, marginTop: '2px' }} />
                    <span>
                      <strong>Hạng {rule.tier}:</strong> Yêu cầu tối thiểu {Number(rule.minPoints || rule.minimumPoints || 0).toLocaleString('vi-VN')} điểm (Hệ số nhân {rule.multiplier || 1.0}x)
                    </span>
                  </div>
                ))
              ) : (
                <div className="benefit-card-item">
                  <CheckCircle2 size={16} style={{ color: '#059669', flexShrink: 0 }} />
                  <span>Quy tắc chuẩn: SILVER (0 dặm), GOLD (5.000 dặm), DIAMOND (15.000 dặm).</span>
                </div>
              )}
            </div>
          </div>
        </div>
      ) : (
        /* 3. SUBTAB: VOUCHERS */
        <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
          {vouchers.length === 0 ? (
            <div className="profile-section-card" style={{ textAlign: 'center', padding: '40px 20px' }}>
              <Tag size={40} style={{ color: 'var(--text-muted)', margin: '0 auto 12px', opacity: 0.5 }} />
              <h3 style={{ fontSize: '1rem', fontWeight: 700, color: 'var(--navy)', marginBottom: '4px' }}>
                Chưa có mã ưu đãi nào
              </h3>
              <p style={{ color: 'var(--text-muted)', fontSize: '0.82rem' }}>
                Hiện không có voucher nào đang khả dụng. Hãy quay lại sau khi hệ thống phát hành chương trình mới!
              </p>
            </div>
          ) : (
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(280px, 1fr))', gap: '16px' }}>
              {vouchers.map((vch) => {
                const code = vch.code || vch.voucherCode;
                const discount = vch.discountPercent ? `${vch.discountPercent}%` : `${Number(vch.discountAmount || 0).toLocaleString('vi-VN')} ₫`;
                return (
                  <div key={vch.id || vch.voucherId || code} className="profile-section-card" style={{ border: '1px solid var(--border)', borderRadius: '12px', padding: '16px' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: '10px' }}>
                      <span className="status-badge success" style={{ fontSize: '0.75rem', fontWeight: 800 }}>
                        {vch.status || 'ACTIVE'}
                      </span>
                      <span style={{ fontSize: '0.8rem', fontWeight: 800, color: 'var(--primary)' }}>
                        Giảm {discount}
                      </span>
                    </div>

                    <div style={{ fontFamily: 'monospace', fontWeight: 800, fontSize: '1.15rem', color: 'var(--navy)', letterSpacing: '0.5px', marginBottom: '6px' }}>
                      {code}
                    </div>

                    <p style={{ fontSize: '0.78rem', color: 'var(--text-muted)', marginBottom: '12px' }}>
                      Đơn tối thiểu: {Number(vch.minSpend || vch.minimumSpend || 0).toLocaleString('vi-VN')} ₫
                    </p>

                    <button
                      type="button"
                      onClick={() => handleCopyCode(code)}
                      className="btn btn-outline"
                      style={{ width: '100%', fontSize: '0.78rem', padding: '8px' }}
                    >
                      {copiedCode === code ? <Check size={14} style={{ color: '#059669' }} /> : <Copy size={14} />}
                      <span>{copiedCode === code ? 'Đã chép mã' : 'Sao chép mã'}</span>
                    </button>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
