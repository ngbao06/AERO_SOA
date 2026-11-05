import React from 'react';
import { RotateCcw, Info } from 'lucide-react';
import { navigate } from '../../utils/navigation';
import './PaymentRefundSection.css';

export default function PaymentRefundSection() {
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
      {/* 1. Header Card */}
      <div className="profile-section-card">
        <div className="profile-section-topbar">
          <div>
            <h1 className="profile-section-title">
              Thanh toán & Hoàn tiền
            </h1>
            <p className="profile-section-subtitle">
              Tra cứu tiến độ và yêu cầu hoàn trả giao dịch theo quy định bồi hoàn của hãng hàng không.
            </p>
          </div>
        </div>
      </div>

      {/* 2. Out-of-scope notice card */}
      <div className="profile-section-card" style={{ textAlign: 'center', padding: '48px 24px' }}>
        <RotateCcw size={44} style={{ color: 'var(--text-muted)', margin: '0 auto 14px', opacity: 0.5 }} />
        <h3 style={{ fontSize: '1.05rem', fontWeight: 700, color: 'var(--navy)', marginBottom: '8px' }}>
          Quy trình Hoàn tiền tự động (Saga Compensation) thuộc Sprint 4
        </h3>
        <p style={{ color: 'var(--text-muted)', fontSize: '0.85rem', maxWidth: '480px', margin: '0 auto 18px', lineHeight: 1.5 }}>
          Theo lộ trình phát triển của dự án AERO_SOA, luồng điều phối giao dịch phân tán và hoàn tiền tự động (Saga Choreography / Orchestration) sẽ được kích hoạt tại Sprint 4.
        </p>

        <div style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', background: '#FEF3C7', border: '1px solid #FDE68A', padding: '8px 14px', borderRadius: '8px', fontSize: '0.8rem', color: '#92400E', marginBottom: '20px' }}>
          <Info size={16} />
          <span>Hiện tại mọi yêu cầu hủy chuyến và giải phóng chỗ ngồi được thực hiện trong mục Vé đã đặt.</span>
        </div>

        <div>
          <button
            type="button"
            onClick={() => navigate('/mybooking')}
            className="btn btn-outline"
            style={{ fontSize: '0.85rem', padding: '10px 20px', margin: '0 auto' }}
          >
            Về danh sách vé đã đặt
          </button>
        </div>
      </div>
    </div>
  );
}
