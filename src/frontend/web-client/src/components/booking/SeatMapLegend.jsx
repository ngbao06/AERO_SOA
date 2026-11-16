import React from 'react';
import { Lock, X } from 'lucide-react';
import './SeatMapLegend.css';

export default function SeatMapLegend() {
  return (
    <div className="seat-map-legend-box" aria-label="Chú giải trạng thái và loại ghế">
      <div className="legend-header-title">Chú thích các loại ghế & trạng thái</div>
      <div className="legend-items-container">
        <div className="legend-item-entry">
          <div className="legend-seat-sample standard">14A</div>
          <span className="legend-label-text">Ghế tiêu chuẩn (Phổ thông)</span>
        </div>

        <div className="legend-item-entry">
          <div className="legend-seat-sample extra-legroom">12A</div>
          <span className="legend-label-text">Chỗ để chân rộng (Exit / Hàng đầu)</span>
        </div>

        <div className="legend-item-entry">
          <div className="legend-seat-sample forward">11A</div>
          <span className="legend-label-text">Ghế phía trước</span>
        </div>

        <div className="legend-item-entry">
          <div className="legend-seat-sample business">1D</div>
          <span className="legend-label-text">Hạng Thương gia (Business)</span>
        </div>

        <div className="legend-item-entry">
          <div className="legend-seat-sample selected">✓</div>
          <span className="legend-label-text">Đang được bạn chọn</span>
        </div>

        <div className="legend-item-entry">
          <div className="legend-seat-sample locked">
            <Lock size={12} />
          </div>
          <span className="legend-label-text">Đang giữ chỗ 5 phút</span>
        </div>

        <div className="legend-item-entry">
          <div className="legend-seat-sample occupied">
            <X size={12} strokeWidth={3} />
          </div>
          <span className="legend-label-text">Đã bán / Không khả dụng</span>
        </div>

        <div className="legend-item-entry">
          <div className="legend-exit-sample">EXIT</div>
          <span className="legend-label-text">Cửa thoát hiểm</span>
        </div>
      </div>
    </div>
  );
}
