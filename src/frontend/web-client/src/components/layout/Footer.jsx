import React from 'react';
import { Mail, MapPin, Phone } from 'lucide-react';
import './Footer.css';

const AIRLINE_PARTNERS = [
  { name: 'VietJet Air', src: '/assets/logo/vj.svg' },
  { name: 'Bamboo Airways', src: '/assets/logo/bamboo.png' },
];

const PAYMENT_PARTNERS = [
  { name: 'VNPAY', src: '/assets/logo/vnpay.svg' },
  { name: 'MoMo', src: '/assets/logo/momo.svg' },
  { name: 'Visa', src: '/assets/logo/visa.png' },
  { name: 'NAPAS', src: '/assets/logo/napas.png' },
  { name: 'Vietcombank', src: '/assets/logo/vcb.webp' },
];

export default function Footer() {
  return (
    <footer className="footer-wrapper">
      <div className="container footer-vertical-split">
        <section className="footer-partner-column" aria-labelledby="partners-title">
          <h2 id="partners-title" className="footer-heading">Đối tác của AERO</h2>
          <div className="partner-group">
            <h3>Đối tác hàng không</h3>
            <div className="partner-logos">
              {AIRLINE_PARTNERS.map((partner) => (
                <span key={partner.name} className="partner-logo-card">
                  <img src={partner.src} alt={partner.name} loading="lazy" />
                </span>
              ))}
            </div>
          </div>
          <div className="partner-group">
            <h3>Thanh toán và ngân hàng liên kết</h3>
            <div className="partner-logos">
              {PAYMENT_PARTNERS.map((partner) => (
                <span key={partner.name} className="partner-logo-card payment-partner-logo">
                  <img src={partner.src} alt={partner.name} loading="lazy" />
                </span>
              ))}
            </div>
          </div>
        </section>

        <section className="footer-information-column" aria-labelledby="information-title">
          <h2 id="information-title" className="footer-heading">Chính sách và hỗ trợ</h2>
          <div className="footer-link-groups">
            <div>
              <h3>Thông tin</h3>
              <a href="/terms">Điều khoản dịch vụ</a>
              <a href="/privacy">Chính sách quyền riêng tư</a>
              <a href="/refund-policy">Chính sách đổi vé và hoàn tiền</a>
              <a href="/baggage-policy">Quy định hành lý</a>
            </div>
            <div>
              <h3>Hỗ trợ khách hàng</h3>
              <a href="/help">Trung tâm trợ giúp</a>
              <a href="/contactus">Liên hệ AERO</a>
              <span className="footer-contact"><Phone size={16} />1900 6868</span>
              <span className="footer-contact"><Mail size={16} />cskh@aero.vn</span>
              <span className="footer-contact"><MapPin size={16} />TP. Hồ Chí Minh, Việt Nam</span>
            </div>
          </div>
          <p className="copyright-text">© 2026 AERO. Hệ thống đặt vé máy bay và khách hàng thân thiết.</p>
        </section>
      </div>
    </footer>
  );
}
