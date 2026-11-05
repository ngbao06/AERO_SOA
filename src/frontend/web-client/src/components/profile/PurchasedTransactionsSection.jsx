import React from 'react';
import { Receipt, Info } from 'lucide-react';
import { navigate } from '../../utils/navigation';
import './PurchasedTransactionsSection.css';

export default function PurchasedTransactionsSection() {
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
      {/* 1. Header Card */}
      <div className="profile-section-card">
        <div className="profile-section-topbar">
          <div>
            <h1 className="profile-section-title">
              Danh sách giao dịch thanh toán
            </h1>
            <p className="profile-section-subtitle">
              Lịch sử các giao dịch thanh toán trực tuyến qua cổng VNPay / MoMo / Thẻ quốc tế.
            </p>
          </div>
        </div>
      </div>

      {/* 2. Notice Card for Sprint 3 scope */}
      <div className="profile-section-card" style={{ textAlign: 'center', padding: '48px 24px' }}>
        <Receipt size={44} style={{ color: 'var(--text-muted)', margin: '0 auto 14px', opacity: 0.5 }} />
        <h3 style={{ fontSize: '1.05rem', fontWeight: 700, color: 'var(--navy)', marginBottom: '8px' }}>
          Lịch sử giao dịch chi tiết chưa khả dụng trong Sprint 3
        </h3>
        <p style={{ color: 'var(--text-muted)', fontSize: '0.85rem', maxWidth: '480px', margin: '0 auto 18px', lineHeight: 1.5 }}>
          Trong phạm vi Sprint 3, hệ thống hỗ trợ tạo thanh toán tức thì (Mock Checkout / VNPay) gắn liền với từng đơn đặt vé.
          Bạn có thể kiểm tra trạng thái vé và mã PNR đã thanh toán tại mục <strong>Vé máy bay đã đặt</strong>.
        </p>

        <div style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', background: '#F0F9FF', border: '1px solid #BAE6FD', padding: '8px 14px', borderRadius: '8px', fontSize: '0.8rem', color: '#0369A1', marginBottom: '20px' }}>
          <Info size={16} />
          <span>Báo cáo đối soát giao dịch tổng hợp sẽ được mở trong đợt phát hành kế tiếp (Sprint 4).</span>
        </div>

        <div>
          <button
            type="button"
            onClick={() => navigate('/mybooking')}
            className="btn btn-primary"
            style={{ fontSize: '0.85rem', padding: '10px 20px', margin: '0 auto' }}
          >
            Xem vé máy bay đã đặt
          </button>
        </div>
      </div>
    </div>
  );
}
