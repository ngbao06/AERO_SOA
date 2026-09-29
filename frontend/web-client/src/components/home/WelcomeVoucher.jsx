import React, { useState } from 'react';
import { Gift, Copy, Check, Sparkles, Clock, ArrowRight } from 'lucide-react';
import { MOCK_WELCOME_VOUCHER } from '../../data/mockData';
import { useAuthStore } from '../../stores/useAuthStore';
import './WelcomeVoucher.css';

export default function WelcomeVoucher() {
  const [copied, setCopied] = useState(false);
  const { openAuthModal, isAuthenticated } = useAuthStore();

  const handleCopy = () => {
    if (navigator?.clipboard?.writeText) {
      navigator.clipboard.writeText(MOCK_WELCOME_VOUCHER.code);
    }
    setCopied(true);
    setTimeout(() => setCopied(false), 2500);
  };

  return (
    <section id="promotions-section" className="welcome-voucher-section" aria-label="Ưu đãi thành viên mới">
      <div className="container">
        <div className="voucher-banner-card">
          <div className="voucher-card-left">
            <div className="voucher-icon-badge-wrapper">
              <div className="voucher-icon-badge" aria-hidden="true">
                <Gift />
              </div>
              <span className="voucher-discount-pill">-{MOCK_WELCOME_VOUCHER.discountPercent}%</span>
            </div>

            <div className="voucher-text-content">
              <div className="voucher-tag-row">
                <span className="badge badge-accent">
                  <Sparkles data-icon="inline-start" />
                  Ưu Đãi Đặc Biệt
                </span>
                <span className="voucher-expiry">
                  <Clock data-icon="inline-start" />
                  Hạn dùng đến {MOCK_WELCOME_VOUCHER.expiry}
                </span>
              </div>

              <h3 className="voucher-card-title">{MOCK_WELCOME_VOUCHER.title}</h3>
              <p className="voucher-card-desc">{MOCK_WELCOME_VOUCHER.description}</p>

              <div className="voucher-perks-row">
                <span className="voucher-perk-chip">Tối đa 200.000₫</span>
                <span className="voucher-perk-chip">Mọi chặng bay nội địa & quốc tế</span>
                <span className="voucher-perk-chip">Thành viên mới</span>
              </div>
            </div>
          </div>

          <div className="voucher-ticket-divider" aria-hidden="true" />

          <div className="voucher-card-right">
            <button
              type="button"
              className="voucher-coupon-box"
              onClick={handleCopy}
              title="Nhấp để sao chép mã giảm giá"
            >
              <span className="coupon-sub-label">MÃ GIẢM GIÁ</span>
              <span className="coupon-code-text">{MOCK_WELCOME_VOUCHER.code}</span>
              <span className="coupon-hint">{copied ? 'Đã sao chép vào bộ nhớ!' : 'Chạm để sao chép'}</span>
            </button>

            <div className="voucher-actions-group">
              <button 
                type="button" 
                className={`btn btn-copy-coupon ${copied ? 'btn-copied' : ''}`}
                onClick={handleCopy}
                aria-live="polite"
              >
                {copied ? (
                  <>
                    <Check data-icon="inline-start" />
                    <span>Đã sao chép!</span>
                  </>
                ) : (
                  <>
                    <Copy data-icon="inline-start" />
                    <span>Sao chép mã</span>
                  </>
                )}
              </button>

              {!isAuthenticated && (
                <button 
                  type="button" 
                  className="btn btn-outline btn-claim-now"
                  onClick={() => openAuthModal('register')}
                >
                  <span>Đăng ký nhận</span>
                  <ArrowRight data-icon="inline-end" />
                </button>
              )}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}

