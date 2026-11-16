import React, { useMemo, useState } from 'react';
import {
  Briefcase,
  ChevronDown,
  CircleHelp,
  Clock,
  FileText,
  Headphones,
  Lock,
  Mail,
  MapPin,
  Phone,
  Plane,
  RefreshCw,
  ShieldCheck,
} from 'lucide-react';
import { navigate, useCurrentRoute } from '../utils/navigation';
import './PolicyPage.css';

const POLICY_TABS = [
  {
    path: '/terms',
    label: 'Điều khoản dịch vụ',
    shortLabel: 'Điều khoản',
    icon: FileText,
    subtitle: 'Quy định sử dụng nền tảng đặt vé và chương trình thành viên AERO.',
  },
  {
    path: '/privacy',
    label: 'Chính sách quyền riêng tư',
    shortLabel: 'Quyền riêng tư',
    icon: Lock,
    subtitle: 'Cam kết bảo vệ dữ liệu định danh hành khách, giao dịch và mã hóa thông tin nhạy cảm.',
  },
  {
    path: '/refund-policy',
    label: 'Đổi vé & Hoàn tiền',
    shortLabel: 'Đổi vé & Hoàn tiền',
    icon: RefreshCw,
    subtitle: 'Quy trình hủy đặt chỗ, bồi hoàn Saga tự động và hoàn tiền về phương thức gốc.',
  },
  {
    path: '/baggage-policy',
    label: 'Quy định hành lý',
    shortLabel: 'Hành lý',
    icon: Briefcase,
    subtitle: 'Tiêu chuẩn hành lý xách tay, hành lý ký gửi và vật phẩm hạn chế theo từng hạng vé.',
  },
  {
    path: '/help',
    label: 'Trung tâm trợ giúp',
    shortLabel: 'Trợ giúp (FAQ)',
    icon: CircleHelp,
    subtitle: 'Giải đáp nhanh về giữ ghế 5 phút, mã PNR, thanh toán và tích lũy điểm thưởng.',
  },
  {
    path: '/contactus',
    label: 'Liên hệ AERO',
    shortLabel: 'Liên hệ',
    icon: Headphones,
    subtitle: 'Kết nối trực tiếp với bộ phận Chăm sóc khách hàng AERO 24/7.',
  },
];

const POLICY_SECTIONS = {
  '/terms': [
    {
      title: '1. Phạm vi áp dụng và tài khoản thành viên',
      items: [
        'Khi tạo tài khoản hoặc đặt vé trên AERO, hành khách xác nhận thông tin định danh (Họ tên, ngày sinh, CCCD/Hộ chiếu) trùng khớp với giấy tờ tùy thân hợp lệ khi làm thủ tục tại sân bay.',
        'Mỗi tài khoản chịu trách nhiệm bảo mật thông tin đăng nhập, mã OTP đổi email và phiên làm việc JWT trên thiết bị cá nhân.',
      ],
    },
    {
      title: '2. Quy tắc giữ ghế và thanh toán theo thời gian thực',
      items: [
        'Khi hành khách chọn ghế và khởi tạo đặt chỗ, hệ thống giữ ghế độc quyền trong tối đa 5 phút (300 giây) qua khóa phân tán.',
        'Đơn đặt chỗ chỉ chuyển sang trạng thái CONFIRMED và phát hành mã PNR / vé điện tử hợp lệ sau khi Payment Service xác nhận giao dịch COMPLETED.',
      ],
    },
    {
      title: '3. Khóa thay đổi sau khi chuyến bay khởi hành',
      items: [
        'Khi trạng thái chuyến bay chuyển sang DEPARTED, toàn bộ thao tác đặt mới, hủy vé hoặc nâng hạng tại quầy cho chuyến bay đó sẽ tự động bị khóa theo quy định vận hành.',
      ],
    },
  ],
  '/privacy': [
    {
      title: '1. Thu thập và mã hóa dữ liệu nhạy cảm',
      items: [
        'Số giấy tờ tùy thân (CCCD / Hộ chiếu) của hành khách được mã hóa tại tầng lưu trữ (Encryption at rest) và không hiển thị lại dạng văn bản thô trên các API hồ sơ.',
        'Mật khẩu tài khoản được băm một chiều bằng thuật toán Argon2 trước khi lưu trữ.',
      ],
    },
    {
      title: '2. Phân quyền và chia sẻ dữ liệu theo ranh giới dịch vụ',
      items: [
        'Hành khách chỉ có quyền truy xuất đơn đặt chỗ, vé điện tử, giao dịch và thông báo thuộc sở hữu của chính mình qua xác thực JWT.',
        'Thông tin thanh toán được xử lý trực tiếp bởi cổng thanh toán liên kết (VNPay, MoMo, Chuyển khoản ngân hàng); AERO không lưu trữ dữ liệu thẻ nhạy cảm.',
      ],
    },
    {
      title: '3. Yêu cầu xóa hoặc vô hiệu hóa tài khoản',
      items: [
        'Vì yêu cầu đối soát vé điện tử và chứng từ tài chính, thao tác vô hiệu hóa hoặc xóa tài khoản do Quản trị viên (Admin) thực hiện sau khi xác minh với chủ tài khoản qua kênh CSKH.',
      ],
    },
  ],
  '/refund-policy': [
    {
      title: '1. Hủy đặt chỗ trước khi thanh toán (PENDING_PAYMENT)',
      items: [
        'Hành khách có thể chủ động hủy đặt chỗ trong mục "Vé đã đặt" hoặc "Thanh toán & Hoàn tiền". Hệ thống sẽ giải phóng ngay khóa ghế và hoàn trả voucher đã áp dụng (nếu còn hạn sử dụng).',
      ],
    },
    {
      title: '2. Hủy vé đã xác nhận trước giờ khởi hành (CONFIRMED)',
      items: [
        'Khi hủy vé CONFIRMED trước khi chuyến bay chuyển trạng thái DEPARTED, Booking Saga Orchestrator tự động vô hiệu hóa vé (VOIDED), trả ghế về AVAILABLE, hoàn voucher và phát lệnh hoàn tiền qua Payment Service.',
        'Tiền hoàn được chuyển về đúng phương thức thanh toán ban đầu theo chu kỳ xử lý của cổng thanh toán / ngân hàng phát hành.',
      ],
    },
    {
      title: '3. Bồi hoàn tự động khi giao dịch thất bại hoặc hết hạn 5 phút',
      items: [
        'Nếu giao dịch thanh toán thất bại hoặc quá thời hạn 5 phút giữ chỗ, hệ thống tự động chuyển booking sang PAYMENT_FAILED / EXPIRED, hoàn lại voucher và giải phóng ghế.',
      ],
    },
  ],
  '/baggage-policy': [
    {
      title: '1. Hành lý xách tay tiêu chuẩn',
      items: [
        'Hạng Phổ thông (ECONOMY): 01 kiện hành lý xách tay tiêu chuẩn cùng 01 túi cá nhân nhỏ gọn đặt vừa dưới ghế hoặc khoang hành lý phía trên.',
        'Hạng Thương gia (BUSINESS): Được mang theo định mức hành lý xách tay mở rộng theo quy định của hãng khai thác chuyến bay.',
      ],
    },
    {
      title: '2. Hành lý ký gửi và vật phẩm hạn chế',
      items: [
        'Định mức hành lý ký gửi phụ thuộc vào hãng hàng không khai thác (Vietnam Airlines, VietJet Air, Bamboo Airways) và hạng vé đã chọn.',
        'Pin dự phòng, thiết bị chứa pin lithium và giấy tờ tùy thân phải để trong hành lý xách tay, tuyệt đối không ký gửi.',
      ],
    },
  ],
};

const FAQ_ITEMS = [
  {
    q: 'Thời gian giữ ghế tối đa khi đặt vé trên AERO là bao lâu?',
    a: 'Hệ thống giữ ghế tạm thời trong đúng 5 phút (300 giây) kể từ khi khởi tạo phiên giữ ghế/đặt chỗ. Nếu quá 5 phút chưa hoàn tất thanh toán, khóa ghế sẽ tự động giải phóng và đơn đặt chỗ chuyển sang trạng thái EXPIRED.',
  },
  {
    q: 'Tại sao voucher của tôi vẫn bị đánh dấu đã sử dụng khi thanh toán lỗi?',
    a: 'Theo cơ chế Saga Compensation, ngay khi nhận sự kiện thanh toán lỗi (PAYMENT_FAILED) hoặc hết hạn giữ chỗ (EXPIRED), hệ thống sẽ tự động gửi lệnh RestoreVoucher để khôi phục voucher về trạng thái AVAILABLE nếu voucher vẫn còn hạn sử dụng.',
  },
  {
    q: 'Tôi có thể xem lại vé điện tử, mã PNR và hủy vé ở đâu?',
    a: 'Sau khi đăng nhập, bạn truy cập mục "Vé đã đặt" (/mybooking) để xem danh sách đặt chỗ, sao chép mã PNR hoặc thực hiện hủy vé trước giờ bay.',
  },
  {
    q: 'Điểm Loyalty và hạng thẻ được cập nhật khi nào?',
    a: 'Điểm thưởng Loyalty được tự động cộng sau khi chuyến bay hoàn thành (sự kiện FlightCompleted) và đồng bộ ngay vào trang Khách hàng thân thiết (/loyalty/points).',
  },
];

export default function PolicyPage() {
  const { pathname } = useCurrentRoute();
  const [openFaqIndex, setOpenFaqIndex] = useState(0);

  const activeTab = useMemo(() => {
    return POLICY_TABS.find((tab) => pathname === tab.path) || POLICY_TABS[0];
  }, [pathname]);

  const sections = POLICY_SECTIONS[activeTab.path] || [];

  return (
    <div className="policy-page-wrapper">
      <section className="policy-hero">
        <div className="container">
          <div className="policy-hero-badge">
            <ShieldCheck size={15} />
            <span>Trung tâm thông tin &amp; hỗ trợ AERO</span>
          </div>
          <h1 className="policy-hero-title">{activeTab.label}</h1>
          <p className="policy-hero-subtitle">{activeTab.subtitle}</p>
        </div>
      </section>

      <div className="container policy-main-container">
        <div className="policy-layout-grid">
          <aside className="policy-sidebar" aria-label="Danh mục chính sách và hỗ trợ">
            <div className="policy-nav-card">
              <div className="policy-nav-heading">Danh mục tài liệu</div>
              <nav className="policy-nav-list">
                {POLICY_TABS.map((tab) => {
                  const Icon = tab.icon;
                  const isActive = tab.path === activeTab.path;
                  return (
                    <button
                      key={tab.path}
                      type="button"
                      className={`policy-nav-item ${isActive ? 'active' : ''}`}
                      onClick={() => navigate(tab.path)}
                    >
                      <Icon size={17} />
                      <span>{tab.shortLabel}</span>
                    </button>
                  );
                })}
              </nav>
            </div>
          </aside>

          <main className="policy-content-col">
            {sections.length > 0 && (
              <div className="policy-cards-stack">
                {sections.map((section) => (
                  <article key={section.title} className="policy-card">
                    <h2 className="policy-card-title">{section.title}</h2>
                    <ul className="policy-bullet-list">
                      {section.items.map((text, idx) => (
                        <li key={idx}>{text}</li>
                      ))}
                    </ul>
                  </article>
                ))}
              </div>
            )}

            {activeTab.path === '/help' && (
              <div className="policy-cards-stack">
                <div className="policy-card">
                  <h2 className="policy-card-title">Câu hỏi thường gặp (FAQ)</h2>
                  <div className="faq-list">
                    {FAQ_ITEMS.map((item, idx) => {
                      const isOpen = openFaqIndex === idx;
                      return (
                        <div key={item.q} className={`faq-item ${isOpen ? 'open' : ''}`}>
                          <button
                            type="button"
                            className="faq-question-btn"
                            aria-expanded={isOpen}
                            onClick={() => setOpenFaqIndex(isOpen ? -1 : idx)}
                          >
                            <span>{item.q}</span>
                            <ChevronDown size={18} className="faq-chevron" />
                          </button>
                          {isOpen && <p className="faq-answer">{item.a}</p>}
                        </div>
                      );
                    })}
                  </div>
                </div>

                <div className="policy-card policy-quick-actions-card">
                  <h2 className="policy-card-title">Lối tắt tự phục vụ</h2>
                  <div className="policy-quick-actions">
                    <button
                      type="button"
                      className="btn btn-primary"
                      onClick={() => navigate('/mybooking')}
                    >
                      <Plane size={16} />
                      <span>Quản lý vé đã đặt</span>
                    </button>
                    <button
                      type="button"
                      className="btn btn-outline"
                      onClick={() => navigate('/payment/refund')}
                    >
                      <RefreshCw size={16} />
                      <span>Theo dõi hoàn tiền</span>
                    </button>
                    <button
                      type="button"
                      className="btn btn-outline"
                      onClick={() => navigate('/promotions')}
                    >
                      <span>Xem ưu đãi &amp; voucher</span>
                    </button>
                  </div>
                </div>
              </div>
            )}

            {activeTab.path === '/contactus' && (
              <div className="policy-cards-stack">
                <div className="contact-channels-grid">
                  <div className="contact-channel-card">
                    <div className="contact-channel-icon">
                      <Phone size={20} />
                    </div>
                    <h3>Tổng đài hỗ trợ 24/7</h3>
                    <p className="contact-highlight">1900 6868</p>
                    <p className="contact-desc">Hỗ trợ tra cứu mã PNR, đổi giờ bay và xử lý sự cố thanh toán.</p>
                  </div>

                  <div className="contact-channel-card">
                    <div className="contact-channel-icon">
                      <Mail size={20} />
                    </div>
                    <h3>Email Chăm sóc khách hàng</h3>
                    <p className="contact-highlight">cskh@aero.vn</p>
                    <p className="contact-desc">Tiếp nhận yêu cầu hóa đơn, khiếu nại giao dịch và hỗ trợ tài khoản.</p>
                  </div>

                  <div className="contact-channel-card">
                    <div className="contact-channel-icon">
                      <MapPin size={20} />
                    </div>
                    <h3>Văn phòng điều hành</h3>
                    <p className="contact-highlight">TP. Hồ Chí Minh, Việt Nam</p>
                    <p className="contact-desc">Phục vụ hành khách nội địa và quốc tế tại các cảng hàng không đối tác.</p>
                  </div>

                  <div className="contact-channel-card">
                    <div className="contact-channel-icon">
                      <Clock size={20} />
                    </div>
                    <h3>Thời gian phản hồi</h3>
                    <p className="contact-highlight">Trực tuyến 24/7</p>
                    <p className="contact-desc">Ưu tiên xử lý ngay đối với các chuyến bay khởi hành trong vòng 24 giờ.</p>
                  </div>
                </div>
              </div>
            )}
          </main>
        </div>
      </div>
    </div>
  );
}
