import React from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import './FlightPagination.css';

/**
 * Thuật toán sinh danh sách trang:
 * Luôn hiển thị trang đầu (1) và trang cuối (totalPages),
 * nếu nhiều trang thì chèn dấu '...' ở giữa (VD: 1, ... 50, ..., n)
 */
export function generatePaginationRange(currentPage, totalPages) {
  if (totalPages <= 1) return [1];

  if (totalPages <= 7) {
    return Array.from({ length: totalPages }, (_, i) => i + 1);
  }

  // Trường hợp đang ở các trang đầu
  if (currentPage <= 4) {
    return [1, 2, 3, 4, 5, '...', totalPages];
  }

  // Trường hợp đang ở các trang cuối
  if (currentPage >= totalPages - 3) {
    return [
      1,
      '...',
      totalPages - 4,
      totalPages - 3,
      totalPages - 2,
      totalPages - 1,
      totalPages
    ];
  }

  // Trường hợp đang ở khoảng giữa (VD: 1 ... 50 ... n)
  return [1, '...', currentPage - 1, currentPage, currentPage + 1, '...', totalPages];
}

export default function FlightPagination({
  currentPage = 1,
  totalPages = 1,
  totalItems = 0,
  onPageChange
}) {
  if (totalPages <= 1) return null;

  const pages = generatePaginationRange(currentPage, totalPages);

  const handlePrev = () => {
    if (currentPage > 1) {
      onPageChange(currentPage - 1);
    }
  };

  const handleNext = () => {
    if (currentPage < totalPages) {
      onPageChange(currentPage + 1);
    }
  };

  return (
    <div className="pagination-container">
      {/* Nút lùi về trang trước */}
      <button
        type="button"
        className="pagination-item-btn"
        onClick={handlePrev}
        disabled={currentPage <= 1}
        title="Trang trước"
      >
        <ChevronLeft size={18} />
      </button>

      {/* Danh sách các nút trang */}
      {pages.map((p, idx) => {
        if (p === '...') {
          return (
            <span key={`ellipsis-${idx}`} className="pagination-ellipsis">
              ...
            </span>
          );
        }

        const pageNum = Number(p);
        const isActive = pageNum === currentPage;

        return (
          <button
            key={`page-${pageNum}`}
            type="button"
            className={`pagination-item-btn ${isActive ? 'active' : ''}`}
            onClick={() => onPageChange(pageNum)}
          >
            {pageNum}
          </button>
        );
      })}

      {/* Nút sang trang sau */}
      <button
        type="button"
        className="pagination-item-btn"
        onClick={handleNext}
        disabled={currentPage >= totalPages}
        title="Trang tiếp theo"
      >
        <ChevronRight size={18} />
      </button>

      {totalItems > 0 && (
        <div className="pagination-info-text">
          Hiển thị trang <strong>{currentPage}</strong> trên tổng số <strong>{totalPages}</strong> trang ({totalItems} chuyến bay)
        </div>
      )}
    </div>
  );
}
