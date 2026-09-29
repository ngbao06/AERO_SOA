import React, { useState } from 'react';
import { Plane, Award, HelpCircle, Phone, Globe, LogOut, Ticket, ChevronDown, Sparkles } from 'lucide-react';
import { useAuthStore } from '../../stores/useAuthStore';
import logoImg from '../../assets/logo.jpg';
import './Navbar.css';

export default function Navbar({ onOpenPnrModal }) {
  const { user, loyalty, isAuthenticated, openAuthModal, logout } = useAuthStore();
  const [isUserMenuOpen, setIsUserMenuOpen] = useState(false);
  const [activeNav, setActiveNav] = useState('search-section');

  // Cuộn mượt lên đầu trang khi click vào Logo (không redirect)
  const handleLogoClick = (e) => {
    e.preventDefault();
    setActiveNav('');
    window.scrollTo({
      top: 0,
      behavior: 'smooth'
    });
  };

  // Cuộn mượt đến các section tương ứng khi click các nút menu
  const handleNavClick = (e, targetId) => {
    e.preventDefault();
    setActiveNav(targetId);
    const targetElement = document.getElementById(targetId);
    if (targetElement) {
      const navbar = document.querySelector('.navbar-header');
      const navbarHeight = navbar ? navbar.offsetHeight : 96; // 6rem ~ 96px
      const elementTop = targetElement.getBoundingClientRect().top + window.pageYOffset;
      const targetPosition = Math.max(0, elementTop - navbarHeight - 20);

      window.scrollTo({
        top: targetPosition,
        behavior: 'smooth'
      });
    }
  };

  return (
    <header className="navbar-header">
      <div className="container navbar-container">
        {/* Logo Brand: Click cuộn lên đầu trang không redirect */}
        <div className="navbar-brand">
          <a 
            href="#top" 
            className="logo-link" 
            onClick={handleLogoClick}
            title="Về đầu trang AERO"
          >
            <img src={logoImg} alt="AERO Logo" className="navbar-logo-img" />
          </a>
        </div>

        {/* Navigation Menu với kích cỡ rõ ràng và cuộn mượt */}
        <nav className="navbar-menu">
          <a 
            href="#search-section" 
            className={`nav-item ${activeNav === 'search-section' ? 'active' : ''}`}
            onClick={(e) => handleNavClick(e, 'search-section')}
          >
            <Plane size={20} />
            <span>Vé máy bay</span>
          </a>
          <a 
            href="#promotions-section" 
            className={`nav-item ${activeNav === 'promotions-section' ? 'active' : ''}`}
            onClick={(e) => handleNavClick(e, 'promotions-section')}
          >
            <Sparkles size={20} />
            <span>Khuyến mãi</span>
          </a>
          <a 
            href="#loyalty-section" 
            className={`nav-item ${activeNav === 'loyalty-section' ? 'active' : ''}`}
            onClick={(e) => handleNavClick(e, 'loyalty-section')}
          >
            <Award size={20} />
            <span>AERO Loyalty</span>
          </a>
          <button 
            type="button" 
            className="nav-item nav-button-link"
            onClick={onOpenPnrModal}
          >
            <Ticket size={20} />
            <span>Tra cứu PNR</span>
          </button>
        </nav>

        {/* Secondary Actions: Hotline & Auth */}
        <div className="navbar-actions">
          {/* Hotline / Support */}
          <div className="support-info">
            <Phone size={18} className="support-icon" />
            <div className="support-text">
              <span className="support-label">Hotline 24/7</span>
              <span className="support-number">1900 6868</span>
            </div>
          </div>

          {/* User Authentication Status */}
          {isAuthenticated && user ? (
            <div className="user-profile-menu">
              <button 
                className="user-badge-btn" 
                onClick={() => setIsUserMenuOpen(!isUserMenuOpen)}
              >
                <div className="user-avatar">
                  {user.fullName ? user.fullName[0].toUpperCase() : 'U'}
                </div>
                <div className="user-meta">
                  <span className="user-name">{user.fullName || user.email}</span>
                  <div className="user-loyalty-pill">
                    <span className={`badge badge-${loyalty?.tier?.toLowerCase() || 'gold'}`}>
                      {loyalty?.tier || 'GOLD'}
                    </span>
                    <span className="user-miles">{loyalty?.points?.toLocaleString() || '5,200'} dặm</span>
                  </div>
                </div>
                <ChevronDown size={16} />
              </button>

              {isUserMenuOpen && (
                <div className="user-dropdown-menu animate-fade-in">
                  <div className="dropdown-header">
                    <p className="dh-email">{user.email}</p>
                    <p className="dh-role">Hạng thẻ {loyalty?.tier || 'GOLD'} • Thành viên AERO</p>
                  </div>
                  <a 
                    href="#loyalty-section" 
                    className="dropdown-item" 
                    onClick={(e) => {
                      handleNavClick(e, 'loyalty-section');
                      setIsUserMenuOpen(false);
                    }}
                  >
                    <Award size={18} />
                    <span>Đặc quyền thành viên</span>
                  </a>
                  <button 
                    className="dropdown-item logout-item" 
                    onClick={() => {
                      logout();
                      setIsUserMenuOpen(false);
                    }}
                  >
                    <LogOut size={18} />
                    <span>Đăng xuất</span>
                  </button>
                </div>
              )}
            </div>
          ) : (
            <div className="auth-buttons">
              <button 
                className="btn btn-outline auth-btn-login"
                onClick={() => openAuthModal('login')}
              >
                <span>Đăng nhập</span>
              </button>
              <button 
                className="btn btn-primary auth-btn-register"
                onClick={() => openAuthModal('register')}
              >
                <span>Đăng ký</span>
              </button>
            </div>
          )}
        </div>
      </div>
    </header>
  );
}
