import React, { useState } from 'react';
import { Award, Sparkles, Tag, Gift, Copy, Check, CheckCircle2 } from 'lucide-react';
import { MOCK_LOYALTY_DATA } from '../../data/accountMockData';
import { useToastStore } from '../../stores/useToastStore';
import { navigate } from '../../utils/navigation';
import './LoyaltySection.css';

export default function LoyaltySection({ subTab = 'points' }) {
  const { showToast } = useToastStore();
  const [activeTab, setActiveTab] = useState(subTab === 'vouchers' ? 'vouchers' : 'points');
  const [voucherSubTab, setVoucherSubTab] = useState('my-vouchers'); // my-vouchers | redeem | used
  const [copiedCode, setCopiedCode] = useState(null);

  // Dynamic state for points & user vouchers so user can redeem interactively
  const [currentPoints, setCurrentPoints] = useState(MOCK_LOYALTY_DATA.points);
  const [myVouchers, setMyVouchers] = useState(MOCK_LOYALTY_DATA.vouchers);
  const [usedVouchers] = useState(MOCK_LOYALTY_DATA.usedVouchers);

  const handleTabChange = (tab) => {
    setActiveTab(tab);
    navigate(`/loyalty/${tab}`);
  };

  const handleCopyCode = (code) => {
    navigator.clipboard.writeText(code);
    setCopiedCode(code);
    showToast(`Đã sao chép mã voucher: ${code}`, 'success', 2500);
    setTimeout(() => setCopiedCode(null), 2000);
  };

  const handleRedeemVoucher = (catalogItem) => {
    if (currentPoints < catalogItem.pointsCost) {
      showToast(`Bạn không đủ dặm thưởng (Cần ${catalogItem.pointsCost.toLocaleString('vi-VN')} dặm).`, 'error', 3000);
      return;
    }

    const newPoints = currentPoints - catalogItem.pointsCost;
    setCurrentPoints(newPoints);

    const newVoucher = {
      id: `vch-custom-${Date.now()}`,
      code: `${catalogItem.code}-${Math.floor(100 + Math.random() * 900)}`,
      title: catalogItem.title,
      discountAmount: catalogItem.discountAmount,
      minSpend: catalogItem.minSpend,
      expiryDate: '31/12/2026',
      status: 'ACTIVE',
      terms: catalogItem.desc,
      isNew: true,
    };

    setMyVouchers([newVoucher, ...myVouchers]);
    showToast(`Đổi voucher thành công! Bạn nhận được mã ${newVoucher.code} (Trừ ${catalogItem.pointsCost.toLocaleString('vi-VN')} dặm).`, 'success', 4000);
    setVoucherSubTab('my-vouchers');
  };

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
              Tích lũy dặm bay trên mỗi chuyến bay, thăng hạng thẻ và đổi dặm lấy hàng ngàn voucher giảm giá vé máy bay.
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
            <span>Kho Vouchers ({myVouchers.length})</span>
          </button>
        </div>
      </div>

      {/* 2. SUBTAB: POINTS & TIER */}
      {activeTab === 'points' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
          {/* Gold Tier Card Banner */}
          <div className="loyalty-banner-gold">
            <div className="loyalty-banner-header">
              <div>
                <span style={{ fontSize: '0.72rem', fontFamily: 'monospace', letterSpacing: '1px', textTransform: 'uppercase', color: '#FEF3C7', fontWeight: 800 }}>
                  Thẻ Hội Viên AERO Miles
                </span>
                <h2 className="loyalty-tier-title">
                  {MOCK_LOYALTY_DATA.tierName}
                </h2>
                <p style={{ fontSize: '0.82rem', color: '#FEF3C7', marginTop: '4px' }}>
                  Dặm tích lũy: <b style={{ color: '#ffffff', fontSize: '0.95rem' }}>{currentPoints.toLocaleString('vi-VN')} dặm khả dụng</b>
                </p>
              </div>

              <div className="loyalty-expiring-card">
                <span style={{ fontSize: '0.72rem', color: '#FEF3C7', display: 'block' }}>Dặm sắp hết hạn (31/12/2026):</span>
                <span style={{ fontFamily: 'monospace', fontWeight: 800, fontSize: '0.95rem', color: '#ffffff' }}>
                  {MOCK_LOYALTY_DATA.expiringPoints.toLocaleString('vi-VN')} dặm
                </span>
              </div>
            </div>

            {/* Progress bar to Diamond */}
            <div className="loyalty-progress-box">
              <div className="loyalty-progress-meta">
                <span>Tiến độ thăng hạng {MOCK_LOYALTY_DATA.nextTier}</span>
                <span>Còn thiếu {MOCK_LOYALTY_DATA.pointsToNextTier.toLocaleString('vi-VN')} dặm</span>
              </div>
              <div className="loyalty-progress-track">
                <div
                  className="loyalty-progress-fill"
                  style={{ width: `${MOCK_LOYALTY_DATA.progressPercent}%` }}
                />
              </div>
            </div>
          </div>

          {/* Tier Benefits */}
          <div className="profile-section-card">
            <h3 style={{ fontSize: '0.92rem', fontWeight: 800, color: 'var(--navy)', display: 'flex', alignItems: 'center', gap: '8px' }}>
              <Award size={18} style={{ color: 'var(--gold)' }} />
              Đặc quyền hội viên GOLD của bạn
            </h3>
            <div className="loyalty-benefits-grid">
              {MOCK_LOYALTY_DATA.benefits.map((benefit, i) => (
                <div key={i} className="benefit-card-item">
                  <CheckCircle2 size={16} style={{ color: '#059669', flexShrink: 0, marginTop: '2px' }} />
                  <span>{benefit}</span>
                </div>
              ))}
            </div>
          </div>

          {/* Points History Timeline / Table */}
          <div className="txn-table-card">
            <div style={{ padding: '18px 20px', borderBottom: '1px solid var(--border)' }}>
              <h3 style={{ fontSize: '0.92rem', fontWeight: 800, color: 'var(--navy)' }}>Lịch sử cộng & đổi dặm bay</h3>
              <p style={{ fontSize: '0.78rem', color: 'var(--text-muted)', marginTop: '2px' }}>Chi tiết các lần biến động dặm thưởng trong tài khoản</p>
            </div>

            <div className="txn-table-wrap">
              <table className="txn-table">
                <thead>
                  <tr>
                    <th>Loại giao dịch</th>
                    <th>Nội dung</th>
                    <th>Thời gian</th>
                    <th style={{ textAlign: 'right' }}>Biến động dặm</th>
                  </tr>
                </thead>
                <tbody>
                  {MOCK_LOYALTY_DATA.pointsHistory.map((pts) => {
                    const isPositive = pts.points > 0;
                    return (
                      <tr key={pts.id}>
                        <td>
                          <span
                            style={{
                              display: 'inline-block',
                              padding: '2px 8px',
                              borderRadius: '6px',
                              fontSize: '0.72rem',
                              fontWeight: 700,
                              backgroundColor: pts.type === 'EARN' ? '#EBF7FF' : pts.type === 'REDEEM' ? '#FEF3C7' : '#F3E8FF',
                              color: pts.type === 'EARN' ? '#0284C7' : pts.type === 'REDEEM' ? '#D97706' : '#7E22CE',
                            }}
                          >
                            {pts.typeLabel}
                          </span>
                        </td>
                        <td style={{ color: 'var(--navy)', fontWeight: 600 }}>
                          <div>{pts.description}</div>
                          {pts.pnr && <div style={{ fontSize: '0.72rem', color: 'var(--text-light)', fontFamily: 'monospace' }}>Mã PNR: {pts.pnr}</div>}
                        </td>
                        <td style={{ color: 'var(--text-muted)' }}>{pts.date}</td>
                        <td style={{ textAlign: 'right', fontFamily: 'monospace', fontWeight: 800, whiteSpace: 'nowrap' }}>
                          <span style={{ fontSize: '0.9rem', color: isPositive ? '#059669' : '#DC2626' }}>
                            {isPositive ? `+${pts.points.toLocaleString('vi-VN')}` : pts.points.toLocaleString('vi-VN')} dặm
                          </span>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* 3. SUBTAB: VOUCHERS */}
      {activeTab === 'vouchers' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
          {/* Secondary Nav: My Vouchers vs Redeem Catalog vs Used History */}
          <div className="profile-tab-pills">
            <button
              type="button"
              onClick={() => setVoucherSubTab('my-vouchers')}
              className={`profile-tab-pill ${voucherSubTab === 'my-vouchers' ? 'active' : ''}`}
            >
              Vouchers hiện có ({myVouchers.length})
            </button>
            <button
              type="button"
              onClick={() => setVoucherSubTab('redeem')}
              className={`profile-tab-pill ${voucherSubTab === 'redeem' ? 'active' : ''}`}
            >
              Đổi điểm lấy Voucher
            </button>
            <button
              type="button"
              onClick={() => setVoucherSubTab('used')}
              className={`profile-tab-pill ${voucherSubTab === 'used' ? 'active' : ''}`}
            >
              Lịch sử sử dụng ({usedVouchers.length})
            </button>
          </div>

          {/* Tab 1: Vouchers của tôi */}
          {voucherSubTab === 'my-vouchers' && (
            <div className="voucher-grid">
              {myVouchers.map((vch) => (
                <div key={vch.id} className="voucher-card-item">
                  <div>
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '8px' }}>
                      <span className="voucher-code-pill">
                        {vch.code}
                      </span>
                      <span className="status-badge success">
                        HSD: {vch.expiryDate}
                      </span>
                    </div>
                    <h4 className="voucher-title">
                      {vch.title}
                    </h4>
                    <p className="voucher-desc">
                      {vch.terms}
                    </p>
                  </div>

                  <div className="voucher-footer">
                    <span style={{ fontSize: '0.8rem', fontWeight: 800, color: 'var(--navy)' }}>
                      Giảm: <span style={{ color: 'var(--primary)' }}>{vch.discountAmount.toLocaleString('vi-VN')} đ</span>
                    </span>
                    <button
                      type="button"
                      onClick={() => handleCopyCode(vch.code)}
                      className="btn btn-primary"
                      style={{ padding: '6px 14px', fontSize: '0.78rem' }}
                    >
                      {copiedCode === vch.code ? (
                        <>
                          <Check size={14} style={{ color: '#ffffff' }} />
                          <span>Đã sao chép</span>
                        </>
                      ) : (
                        <>
                          <Copy size={14} />
                          <span>Sao chép mã</span>
                        </>
                      )}
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}

          {/* Tab 2: Đổi điểm lấy Voucher */}
          {voucherSubTab === 'redeem' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
              <div style={{ padding: '14px 18px', background: '#FEF3C7', border: '1px solid #FDE68A', borderRadius: '12px', fontSize: '0.82rem', color: '#92400E', display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '8px' }}>
                <div>
                  Dặm thưởng khả dụng của bạn: <b style={{ fontSize: '0.95rem', fontFamily: 'monospace' }}>{currentPoints.toLocaleString('vi-VN')} dặm</b>
                </div>
                <span style={{ fontSize: '0.75rem', fontWeight: 600 }}>Đổi mã voucher dùng ngay khi đặt vé</span>
              </div>

              <div className="redeem-catalog-grid">
                {MOCK_LOYALTY_DATA.redeemCatalog.map((cat) => (
                  <div key={cat.id} className="redeem-card-item">
                    <div>
                      <div style={{ width: '40px', height: '40px', borderRadius: '10px', background: '#EBF7FF', color: 'var(--primary)', display: 'flex', alignItems: 'center', justifyContent: 'center', marginBottom: '12px' }}>
                        <Gift size={20} />
                      </div>
                      <h4 style={{ fontSize: '0.92rem', fontWeight: 800, color: 'var(--navy)' }}>{cat.title}</h4>
                      <p style={{ fontSize: '0.78rem', color: 'var(--text-muted)', marginTop: '4px', lineHeight: 1.45 }}>{cat.desc}</p>
                      <div style={{ marginTop: '12px', fontSize: '0.8rem', color: 'var(--navy)' }}>
                        Chi phí: <b style={{ color: 'var(--gold)', fontFamily: 'monospace', fontWeight: 900, fontSize: '0.92rem' }}>{cat.pointsCost.toLocaleString('vi-VN')} dặm</b>
                      </div>
                    </div>

                    <div style={{ marginTop: '18px', paddingTop: '12px', borderTop: '1px solid var(--border)' }}>
                      <button
                        type="button"
                        onClick={() => handleRedeemVoucher(cat)}
                        disabled={currentPoints < cat.pointsCost}
                        className={currentPoints >= cat.pointsCost ? 'btn btn-primary' : 'btn btn-outline'}
                        style={{ width: '100%', padding: '8px', fontSize: '0.8rem' }}
                      >
                        {currentPoints >= cat.pointsCost ? 'Đổi voucher ngay' : 'Không đủ dặm'}
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Tab 3: Lịch sử sử dụng Vouchers */}
          {voucherSubTab === 'used' && (
            <div className="txn-table-card">
              <div className="txn-table-wrap">
                <table className="txn-table">
                  <thead>
                    <tr>
                      <th>Mã Voucher</th>
                      <th>Tên chương trình</th>
                      <th>Giá trị giảm</th>
                      <th>Ngày sử dụng</th>
                      <th>Mã đặt chỗ (PNR)</th>
                      <th>Trạng thái</th>
                    </tr>
                  </thead>
                  <tbody>
                    {usedVouchers.map((uv) => (
                      <tr key={uv.id}>
                        <td style={{ fontFamily: 'monospace', fontWeight: 800, color: 'var(--navy)' }}>{uv.code}</td>
                        <td style={{ fontWeight: 600, color: 'var(--text-main)' }}>{uv.title}</td>
                        <td style={{ fontWeight: 800, color: '#059669' }}>
                          -{uv.discountAmount.toLocaleString('vi-VN')} đ
                        </td>
                        <td style={{ color: 'var(--text-muted)' }}>{uv.usedDate}</td>
                        <td style={{ fontFamily: 'monospace', color: 'var(--primary)', fontWeight: 700 }}>{uv.pnr}</td>
                        <td>
                          <span className="status-badge" style={{ backgroundColor: '#F1F5F9', color: 'var(--text-muted)' }}>
                            Đã sử dụng
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
