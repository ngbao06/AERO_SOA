import React from "react";
import { Mail, MapPin, Phone } from "lucide-react";
import { navigate } from "../../utils/navigation";
import "./Footer.css";

const AIRLINE_PARTNERS = [
  { name: "VietJet Air", src: "/assets/logo/vietjet.svg" },
  { name: "Bamboo Airways", src: "/assets/logo/bamboo.png" },
  { name: "Vietnam Airlines", src: "/assets/logo/vietnamairlines.png" },
  { name: "Vietravel Airlines", src: "/assets/logo/viettravelairlines.png" },
  { name: "Pacific Airlines", src: "/assets/logo/pacific.png" },
  { name: "VASCO (Vietnam Air Services)", src: "/assets/logo/vasco.png" },
  { name: "Singapore Airlines", src: "/assets/logo/singapore.png" },
  { name: "Korean Air", src: "/assets/logo/korean.png" },
];

const PAYMENT_PARTNERS = [
  { name: "MoMo", src: "/assets/logo/momo.svg" },
  { name: "Stripe", src: "/assets/logo/stripe.svg" },
];

const POLICY_LINKS = [
  { href: "/terms", label: "Điều khoản dịch vụ" },
  { href: "/privacy", label: "Chính sách quyền riêng tư" },
  { href: "/refund-policy", label: "Chính sách đổi vé và hoàn tiền" },
  { href: "/baggage-policy", label: "Quy định hành lý" },
];

const SUPPORT_LINKS = [
  { href: "/help", label: "Trung tâm trợ giúp" },
  { href: "/contactus", label: "Liên hệ AERO" },
];

export default function Footer() {
  const handleSpaNav = (path) => (event) => {
    event.preventDefault();
    navigate(path);
  };

  return (
    <footer className="footer-wrapper">
      <div className="container footer-vertical-split">
        <section
          className="footer-partner-column"
          aria-labelledby="partners-title"
        >
          <h2 id="partners-title" className="footer-heading">
            Đối tác của AERO
          </h2>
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
                <span
                  key={partner.name}
                  className="partner-logo-card payment-partner-logo"
                >
                  <img src={partner.src} alt={partner.name} loading="lazy" />
                </span>
              ))}
            </div>
          </div>
        </section>

        <section
          className="footer-information-column"
          aria-labelledby="information-title"
        >
          <h2 id="information-title" className="footer-heading">
            Chính sách và hỗ trợ
          </h2>
          <div className="footer-link-groups">
            <div>
              <h3>Thông tin</h3>
              {POLICY_LINKS.map((link) => (
                <a
                  key={link.href}
                  href={link.href}
                  onClick={handleSpaNav(link.href)}
                >
                  {link.label}
                </a>
              ))}
            </div>
            <div>
              <h3>Hỗ trợ khách hàng</h3>
              {SUPPORT_LINKS.map((link) => (
                <a
                  key={link.href}
                  href={link.href}
                  onClick={handleSpaNav(link.href)}
                >
                  {link.label}
                </a>
              ))}
              <span className="footer-contact">
                <Phone size={16} />
                1900 6868
              </span>
              <span className="footer-contact">
                <Mail size={16} />
                cskh@aero.vn
              </span>
              <span className="footer-contact">
                <MapPin size={16} />
                TP. Hồ Chí Minh, Việt Nam
              </span>
            </div>
          </div>
          <p className="copyright-text">
            © 2026 AERO. Hệ thống đặt vé máy bay và khách hàng thân thiết.
          </p>
        </section>
      </div>
    </footer>
  );
}
