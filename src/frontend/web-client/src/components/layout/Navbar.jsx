import React, { useEffect, useRef, useState } from "react";
import {
  Award,
  ChevronDown,
  CircleHelp,
  Contact,
  LogOut,
  Menu,
  Plane,
  Receipt,
  RotateCcw,
  Ticket,
  User,
  X,
} from "lucide-react";
import { useAuthStore } from "../../stores/useAuthStore";
import { navigate, useCurrentRoute } from "../../utils/navigation";
import logoImg from "../../assets/logo.png";
import "./Navbar.css";

export default function Navbar({ onOpenPnrModal }) {
  const { user, loyalty, isAuthenticated, openAuthModal, logout } =
    useAuthStore();
  const { pathname } = useCurrentRoute();
  const [isScrolled, setIsScrolled] = useState(false);
  const [isSupportOpen, setIsSupportOpen] = useState(false);
  const [isUserMenuOpen, setIsUserMenuOpen] = useState(false);
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);
  const navRef = useRef(null);

  const isHome = pathname === "/";
  const isLoyaltyActive = pathname.startsWith("/loyalty");
  const loyaltyPoints = loyalty?.pointsBalance ?? loyalty?.points ?? 0;

  useEffect(() => {
    const updateNavbar = () => setIsScrolled(window.scrollY > 12);
    updateNavbar();
    window.addEventListener("scroll", updateNavbar, { passive: true });
    return () => window.removeEventListener("scroll", updateNavbar);
  }, []);

  useEffect(() => {
    const closeOnEscape = (event) => {
      if (event.key !== "Escape") return;
      setIsSupportOpen(false);
      setIsUserMenuOpen(false);
      setIsMobileMenuOpen(false);
    };
    const closeOnOutsideClick = (event) => {
      if (navRef.current && !navRef.current.contains(event.target)) {
        setIsSupportOpen(false);
        setIsUserMenuOpen(false);
        setIsMobileMenuOpen(false);
      }
    };

    document.addEventListener("keydown", closeOnEscape);
    document.addEventListener("mousedown", closeOnOutsideClick);
    return () => {
      document.removeEventListener("keydown", closeOnEscape);
      document.removeEventListener("mousedown", closeOnOutsideClick);
    };
  }, []);

  const closeMenus = () => {
    setIsSupportOpen(false);
    setIsUserMenuOpen(false);
    setIsMobileMenuOpen(false);
  };

  const handleSpaNav = (to) => (event) => {
    event.preventDefault();
    closeMenus();
    navigate(to);
  };

  const handlePnrClick = () => {
    closeMenus();
    onOpenPnrModal();
  };

  const headerClassName = [
    "navbar-header",
    isHome
      ? isScrolled
        ? "navbar-scrolled"
        : "navbar-at-top"
      : "navbar-solid",
    isMobileMenuOpen ? "navbar-mobile-open" : "",
  ]
    .filter(Boolean)
    .join(" ");

  return (
    <header className={headerClassName} ref={navRef}>
      <div className="container navbar-container">
        <a
          href="/"
          className="logo-link"
          onClick={handleSpaNav("/")}
          aria-label="Về đầu trang AERO"
        >
          <img src={logoImg} alt="AERO" className="navbar-logo-img" />
        </a>

        <nav className="navbar-menu" aria-label="Điều hướng chính">
          <a
            href="/loyalty"
            className={`nav-item ${isLoyaltyActive ? "active" : ""}`}
            onClick={handleSpaNav("/loyalty")}
          >
            AERO Loyalty
          </a>
          <div className="support-menu">
            <button
              type="button"
              className={`nav-item nav-button-link ${isSupportOpen ? "active" : ""}`}
              aria-haspopup="menu"
              aria-expanded={isSupportOpen}
              onClick={() => setIsSupportOpen((open) => !open)}
            >
              <span>Hỗ trợ</span>
              <ChevronDown
                size={16}
                className={isSupportOpen ? "chevron-open" : ""}
              />
            </button>
            {isSupportOpen && (
              <div className="support-popover" role="menu">
                <a
                  href="/help"
                  className="support-popover-item"
                  role="menuitem"
                  onClick={handleSpaNav("/help")}
                >
                  <CircleHelp size={18} />
                  <span>
                    <strong>Trợ giúp</strong>
                    <small>Câu hỏi thường gặp và hướng dẫn</small>
                  </span>
                </a>
                <a
                  href="/contactus"
                  className="support-popover-item"
                  role="menuitem"
                  onClick={handleSpaNav("/contactus")}
                >
                  <Contact size={18} />
                  <span>
                    <strong>Liên hệ</strong>
                    <small>Kết nối với đội ngũ AERO</small>
                  </span>
                </a>
              </div>
            )}
          </div>
          <button
            type="button"
            className="nav-item nav-button-link"
            onClick={handlePnrClick}
          >
            <span>Tra cứu PNR</span>
          </button>
        </nav>

        <div className="navbar-actions">
          {isAuthenticated && user ? (
            <div className="user-profile-menu">
              <button
                type="button"
                className="user-badge-btn"
                aria-haspopup="menu"
                aria-expanded={isUserMenuOpen}
                onClick={() => setIsUserMenuOpen((open) => !open)}
              >
                <span className="user-avatar" aria-hidden="true">
                  {user.fullName ? user.fullName[0].toUpperCase() : "U"}
                </span>
                <span className="user-meta">
                  <span className="user-name">
                    {user.fullName || user.email}
                  </span>
                  <span className="user-miles">
                    {loyaltyPoints
                      ? `${Number(loyaltyPoints).toLocaleString("vi-VN")} điểm`
                      : "Quản lý tài khoản"}
                  </span>
                </span>
                <ChevronDown
                  size={16}
                  className={isUserMenuOpen ? "chevron-open" : ""}
                />
              </button>
              {isUserMenuOpen && (
                <div className="user-dropdown-menu" role="menu">
                  <div className="dropdown-header">
                    <p className="dh-email">{user.email}</p>
                    <p className="dh-role">
                      Hạng {loyalty?.tier || "SILVER"} ·{" "}
                      {Number(loyaltyPoints).toLocaleString("vi-VN")} điểm
                    </p>
                  </div>
                  <a
                    href="/me?menu=account"
                    className="dropdown-item"
                    role="menuitem"
                    onClick={handleSpaNav("/me?menu=account")}
                  >
                    <User size={17} />
                    <span>Quản lý tài khoản</span>
                  </a>
                  <a
                    href="/purchased"
                    className="dropdown-item"
                    role="menuitem"
                    onClick={handleSpaNav("/purchased")}
                  >
                    <Receipt size={17} />
                    <span>Danh sách giao dịch</span>
                  </a>
                  <a
                    href="/mybooking"
                    className="dropdown-item"
                    role="menuitem"
                    onClick={handleSpaNav("/mybooking")}
                  >
                    <Plane size={17} />
                    <span>Vé đã đặt</span>
                  </a>
                  <a
                    href="/loyalty/points"
                    className="dropdown-item"
                    role="menuitem"
                    onClick={handleSpaNav("/loyalty/points")}
                  >
                    <Award size={17} />
                    <span>Khách hàng thân thiết</span>
                  </a>
                  <a
                    href="/payment/refund"
                    className="dropdown-item"
                    role="menuitem"
                    onClick={handleSpaNav("/payment/refund")}
                  >
                    <RotateCcw size={17} />
                    <span>Thanh toán &amp; Hoàn tiền</span>
                  </a>
                  <button
                    type="button"
                    className="dropdown-item logout-item"
                    role="menuitem"
                    onClick={() => {
                      logout();
                      setIsUserMenuOpen(false);
                    }}
                  >
                    <LogOut size={17} />
                    <span>Đăng xuất</span>
                  </button>
                </div>
              )}
            </div>
          ) : (
            <button
              type="button"
              className="navbar-auth-button"
              onClick={() => openAuthModal("login")}
            >
              Đăng nhập
            </button>
          )}
          <button
            type="button"
            className="mobile-menu-toggle"
            aria-label={isMobileMenuOpen ? "Đóng menu" : "Mở menu"}
            aria-expanded={isMobileMenuOpen}
            onClick={() => setIsMobileMenuOpen((open) => !open)}
          >
            {isMobileMenuOpen ? <X size={21} /> : <Menu size={21} />}
          </button>
        </div>
      </div>

      {isMobileMenuOpen && (
        <nav className="mobile-nav-panel" aria-label="Điều hướng di động">
          <a href="/loyalty" onClick={handleSpaNav("/loyalty")}>
            AERO Loyalty
          </a>
          <a href="/help" onClick={handleSpaNav("/help")}>
            Trợ giúp
          </a>
          <a href="/contactus" onClick={handleSpaNav("/contactus")}>
            Liên hệ
          </a>
          <button type="button" onClick={handlePnrClick}>
            Tra cứu PNR
          </button>
          {isAuthenticated && user ? (
            <>
              <a href="/me" onClick={handleSpaNav("/me")}>
                Quản lý tài khoản ({user.fullName || user.email})
              </a>
              <button
                type="button"
                className="logout-item"
                onClick={() => {
                  closeMenus();
                  logout();
                }}
              >
                Đăng xuất
              </button>
            </>
          ) : (
            <button
              type="button"
              onClick={() => {
                closeMenus();
                openAuthModal("login");
              }}
            >
              Đăng nhập
            </button>
          )}
        </nav>
      )}
    </header>
  );
}
