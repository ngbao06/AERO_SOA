import React from 'react';
import { Lock, X } from 'lucide-react';
import './SeatMapLegend.css';

export default function SeatMapLegend() {
  return (
    <div className="seat-map-legend-box" aria-label="Chú giải trạng thái và loại ghế">
      <div className="legend-header-title">Chú thích các loại ghế & trạng thái</div>
      <div className="legend-items-container">
        {/* 1. Ghế tiêu chuẩn */}
        <div className="legend-item-entry">
          <div className="legend-seat-sample standard">14A</div>
          <span className="legend-label-text">Ghế tiêu chuẩn (0 ₫)</span>
        </div>

        {/* 2. Ghế để chân rộng */}
        <div className="legend-item-entry">
          <div className="legend-seat-sample extra-legroom">12A</div>
          <span className="legend-label-text">Chỗ để chân rộng (+150k)</span>
        </div>

        {/* 3. Ghế phía trước */}
        <div className="legend-item-entry">
          <div className="legend-seat-sample forward">11A</div>
          <span className="legend-label-text">Ghế phía trước (+80k)</span>
        </div>

        {/* 4. Khoang Thương gia */}
        <div className="legend-item-entry">
          <div className="legend-seat-sample business">1D</div>
          <span className="legend-label-text">Hạng Thương gia (+500k)</span>
        </div>

        {/* 5. Đang được bạn chọn */}
        <div className="legend-item-entry">
          <div className="legend-seat-sample selected">✓</div>
          <span className="legend-label-text">Đang được bạn chọn</span>
        </div>

        {/* 6. Đang được người khác giữ chỗ 5 phút */}
        <div className="legend-item-entry">
          <div className="legend-seat-sample locked">
            <Lock size={12} />
          </div>
          <span className="legend-label-text">Đang giữ chỗ 5 phút</span>
        </div>

        {/* 7. Đã bán / Không khả dụng */}
        <div className="legend-item-entry">
          <div className="legend-seat-sample occupied">
            <X size={12} strokeWidth={3} />
          </div>
          <span className="legend-label-text">Đã bán / Không khả dụng</span>
        </div>

        {/* 8. Cửa thoát hiểm */}
        <div className="legend-item-entry">
          <div className="legend-exit-sample">EXIT</div>
          <span className="legend-label-text">Cửa thoát hiểm</span>
        </div>
      </div>
    </div>
  );
}

