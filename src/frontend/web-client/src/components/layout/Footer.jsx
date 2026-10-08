import React from 'react';
import { ShieldCheck, Phone, Mail, MapPin, Facebook, Youtube, Instagram, Linkedin, ExternalLink } from 'lucide-react';
import { MOCK_AIRLINES } from '../../data/mockData';
import './Footer.css';

export default function Footer() {
  return (
    <footer className="footer-wrapper">
      {/* 1. Airline Partners & Payment Partners */}
      <div className="footer-partners-band">
        <div className="container">
          <div className="partners-grid">
            {/* Airline Partners */}
            <div className="partner-group">
              <h4 className="partner-heading">Đối tác Hàng không Uy tín</h4>
              <div className="partner-logos">
                {MOCK_AIRLINES.map((airline) => (
                  <div key={airline.id} className="airline-partner-badge" style={{ borderColor: airline.color }}>
                    <span className="airline-partner-dot" style={{ backgroundColor: airline.color }}></span>
                    <span className="airline-partner-name">{airline.name}</span>
                  </div>
                ))}
              </div>
            </div>

            {/* Payment Partners */}
            <div className="partner-group">
              <h4 className="partner-heading">Đối tác Thanh toán Bảo mật</h4>
              <div className="partner-logos">
                <div className="payment-badge vnpay">VNPAY-QR</div>
                <div className="payment-badge momo">MoMo</div>
                <div className="payment-badge visa">VISA</div>
                <div className="payment-badge mastercard">Mastercard</div>
                <div className="payment-badge napas">NAPAS</div>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* 2. Main Footer Links */}
      <div className="footer-main">
        <div className="container footer-grid">
          {/* Col 1: About AERO */}
          <div className="footer-col">
            <h5 className="col-title">Về AERO_SOA</h5>
            <ul className="footer-link-list">
              <li><a href="#about">Cách đặt chỗ chuyến bay</a></li>
              <li><a href="#about">Mạng lưới đường bay</a></li>
              <li><a href="#about">Liên hệ truyền thông</a></li>
              <li><a href="#about">Cơ hội nghề nghiệp</a></li>
              <li><a href="#about">AERO Corporate (Doanh nghiệp)</a></li>
            </ul>
          </div>

          {/* Col 2: Help Center */}
          <div className="footer-col">
            <h5 className="col-title">Trung Tâm Trợ Giúp</h5>
            <ul className="footer-link-list">
              <li><a href="#help">Câu hỏi thường gặp (FAQ)</a></li>
              <li><a href="#help">Hướng dẫn thủ tục sân bay</a></li>
              <li><a href="#help">Quy định hành lý xách tay & ký gửi</a></li>
              <li><a href="#help">Chính sách đổi vé & Hoàn tiền</a></li>
              <li><a href="#help">Tra cứu tình trạng chuyến bay</a></li>
            </ul>
          </div>

          {/* Col 3: Legal & Policies */}
          <div className="footer-col">
            <h5 className="col-title">Chính Sách & Điều Khoản</h5>
            <ul className="footer-link-list">
              <li><a href="#policy">Điều khoản dịch vụ</a></li>
              <li><a href="#policy">Chính sách quyền riêng tư</a></li>
              <li><a href="#policy">Quy chế hoạt động sàn</a></li>
              <li><a href="#policy">Bảo vệ dữ liệu hành khách</a></li>
              <li><a href="#policy">Cam kết cố định giá (Fixed Price)</a></li>
            </ul>
          </div>

          {/* Col 4: Contact & Social */}
          <div className="footer-col contact-col">
            <h5 className="col-title">Liên Hệ Với Chúng Tôi</h5>
            <div className="contact-item">
              <Phone size={18} className="contact-icon" />
              <div>
                <p className="contact-main">1900 6868 (24/7)</p>
                <p className="contact-sub">Cước phí 1.000đ/phút</p>
              </div>
            </div>
            <div className="contact-item">
              <Mail size={18} className="contact-icon" />
              <div>
                <p className="contact-main">cskh@aero.vn</p>
                <p className="contact-sub">Phản hồi trong 15 phút</p>
              </div>
            </div>
            <div className="contact-item">
              <MapPin size={18} className="contact-icon" />
              <div>
                <p className="contact-main">Tòa nhà AERO Innovation</p>
                <p className="contact-sub">Khu Công nghệ cao, TP. Hồ Chí Minh</p>
              </div>
            </div>

            {/* Social Links */}
            <div className="social-links">
              <a href="#fb" className="social-btn fb" title="Facebook"><Facebook size={18} /></a>
              <a href="#yt" className="social-btn yt" title="YouTube"><Youtube size={18} /></a>
              <a href="#ig" className="social-btn ig" title="Instagram"><Instagram size={18} /></a>
              <a href="#in" className="social-btn in" title="LinkedIn"><Linkedin size={18} /></a>
            </div>
          </div>
        </div>
      </div>

      {/* 3. Bottom Copyright & Security Badges */}
      <div className="footer-bottom">
        <div className="container footer-bottom-flex">

          <p className="copyright-text">
            © 2026 AERO Hệ thống Đặt vé máy bay & Khách hàng thân thiết. Bản quyền đã được bảo lưu.
          </p>
        </div>
      </div>
    </footer>
  );
}
