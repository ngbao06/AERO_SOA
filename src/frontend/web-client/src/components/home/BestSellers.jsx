import {
  AlertCircle,
  ArrowUpRight,
  Compass,
  MapPin,
  RefreshCw,
} from "lucide-react";
import "./BestSellers.css";

export default function BestSellers() {
  return (
    <section className="bestsellers-section">
      <div className="container">
        <div className="section-header">
          <h2 className="section-title">Điểm Đến HOT</h2>
          <p className="section-subtitle">
            Những địa điểm được săn đón nhiều nhất trong thời gian sắp tới. Hãy
            nhanh tay đặt vé để không bỏ lỡ cơ hội bay với giá tốt!
          </p>
        </div>

        <div class="bestsellers-grid">
          <button type="button" class="destination-card">
            <div class="dest-image-wrap">
              <img
                src="/assets/danang_best_seller.jpg"
                alt="Đà Nẵng"
                class="dest-img"
                loading="lazy"
              />
              <span class="dest-badge">DAD · Vietnam</span>
            </div>
            <div class="dest-overlay-content">
              <div class="dest-meta-top">
                <span class="dest-flight-count">15 chuyến sắp khởi hành</span>
              </div>
              <h3 class="dest-city-title">Đà Nẵng</h3>
              <p class="dest-desc-text">Sân bay Quốc tế Đà Nẵng</p>
              <div class="dest-price-row">
                <div>
                  <span class="dest-price-label">Giá vé tham khảo từ</span>
                  <p class="dest-price-num">890.000 ₫</p>
                </div>
                <span class="dest-explore-btn" aria-hidden="true">
                  <svg
                    xmlns="http://www.w3.org/2000/svg"
                    width="18"
                    height="18"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    stroke-width="2"
                    stroke-linecap="round"
                    stroke-linejoin="round"
                    class="lucide lucide-arrow-up-right"
                  >
                    <path d="M7 7h10v10"></path>
                    <path d="M7 17 17 7"></path>
                  </svg>
                </span>
              </div>
            </div>
          </button>

          <button type="button" class="destination-card">
            <div class="dest-image-wrap">
              <img
                src="/assets/phuquoc_bestseller.jpg"
                alt="Kiên Giang"
                class="dest-img"
                loading="lazy"
              />
              <span class="dest-badge">PQC · Vietnam</span>
            </div>
            <div class="dest-overlay-content">
              <div class="dest-meta-top">
                <span class="dest-flight-count">15 chuyến sắp khởi hành</span>
              </div>
              <h3 class="dest-city-title">Kiên Giang</h3>
              <p class="dest-desc-text">Sân bay Quốc tế Phú Quốc</p>
              <div class="dest-price-row">
                <div>
                  <span class="dest-price-label">Giá vé tham khảo từ</span>
                  <p class="dest-price-num">1.250.000 ₫</p>
                </div>
                <span class="dest-explore-btn" aria-hidden="true">
                  <svg
                    xmlns="http://www.w3.org/2000/svg"
                    width="18"
                    height="18"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    stroke-width="2"
                    stroke-linecap="round"
                    stroke-linejoin="round"
                    class="lucide lucide-arrow-up-right"
                  >
                    <path d="M7 7h10v10"></path>
                    <path d="M7 17 17 7"></path>
                  </svg>
                </span>
              </div>
            </div>
          </button>

          <button type="button" class="destination-card">
            <div class="dest-image-wrap">
              <img
                src="/assets/nhatrang_best_seller.jpg"
                alt="Khánh Hòa"
                class="dest-img"
                loading="lazy"
              />
              <span class="dest-badge">CXR · Vietnam</span>
            </div>
            <div class="dest-overlay-content">
              <div class="dest-meta-top">
                <span class="dest-flight-count">15 chuyến sắp khởi hành</span>
              </div>
              <h3 class="dest-city-title">Khánh Hòa</h3>
              <p class="dest-desc-text">Sân bay Quốc tế Cam Ranh</p>
              <div class="dest-price-row">
                <div>
                  <span class="dest-price-label">Giá vé tham khảo từ</span>
                  <p class="dest-price-num">1.160.000 ₫</p>
                </div>
                <span class="dest-explore-btn" aria-hidden="true">
                  <svg
                    xmlns="http://www.w3.org/2000/svg"
                    width="18"
                    height="18"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    stroke-width="2"
                    stroke-linecap="round"
                    stroke-linejoin="round"
                    class="lucide lucide-arrow-up-right"
                  >
                    <path d="M7 7h10v10"></path>
                    <path d="M7 17 17 7"></path>
                  </svg>
                </span>
              </div>
            </div>
          </button>

          <button type="button" class="destination-card">
            <div class="dest-image-wrap">
              <img
                src="/assets/bmt_best_seller.jpg"
                alt="Đắk Lắk"
                class="dest-img"
                loading="lazy"
              />
              <span class="dest-badge">BMV · Vietnam</span>
            </div>
            <div class="dest-overlay-content">
              <div class="dest-meta-top">
                <span class="dest-flight-count">15 chuyến sắp khởi hành</span>
              </div>
              <h3 class="dest-city-title">Đắk Lắk</h3>
              <p class="dest-desc-text">Sân bay Buôn Ma Thuột</p>
              <div class="dest-price-row">
                <div>
                  <span class="dest-price-label">Giá vé tham khảo từ</span>
                  <p class="dest-price-num">1.070.000 ₫</p>
                </div>
                <span class="dest-explore-btn" aria-hidden="true">
                  <svg
                    xmlns="http://www.w3.org/2000/svg"
                    width="18"
                    height="18"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    stroke-width="2"
                    stroke-linecap="round"
                    stroke-linejoin="round"
                    class="lucide lucide-arrow-up-right"
                  >
                    <path d="M7 7h10v10"></path>
                    <path d="M7 17 17 7"></path>
                  </svg>
                </span>
              </div>
            </div>
          </button>
        </div>
      </div>
    </section>
  );
}
