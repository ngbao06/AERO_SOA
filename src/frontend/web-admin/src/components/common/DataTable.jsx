import React from 'react';
import { ChevronLeft, ChevronRight, Loader2, Inbox } from 'lucide-react';
import './DataTable.css';

export default function DataTable({
  columns = [],
  data = [],
  isLoading = false,
  page = 1,
  pageSize = 20,
  totalItems = 0,
  totalPages = 1,
  onPageChange,
  emptyMessage = 'Không có dữ liệu hiển thị',
}) {
  return (
    <div className="data-table-wrapper">
      <div className="table-responsive">
        <table className="data-table">
          <thead>
            <tr>
              {columns.map((col, idx) => (
                <th key={idx} style={{ width: col.width || 'auto', textAlign: col.align || 'left' }}>
                  {col.header}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {isLoading ? (
              <tr>
                <td colSpan={columns.length}>
                  <div className="table-loading-state">
                    <Loader2 size={24} className="animate-spin text-primary" style={{ animation: 'spin 1s linear infinite' }} />
                    <span>Đang tải dữ liệu...</span>
                  </div>
                </td>
              </tr>
            ) : data.length === 0 ? (
              <tr>
                <td colSpan={columns.length}>
                  <div className="table-empty-state">
                    <Inbox size={32} style={{ opacity: 0.4 }} />
                    <span>{emptyMessage}</span>
                  </div>
                </td>
              </tr>
            ) : (
              data.map((row, rowIdx) => (
                <tr key={row.id || rowIdx}>
                  {columns.map((col, colIdx) => (
                    <td key={colIdx} style={{ textAlign: col.align || 'left' }}>
                      {col.render ? col.render(row, rowIdx) : row[col.accessor]}
                    </td>
                  ))}
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {totalItems > 0 && onPageChange && (
        <div className="table-pagination">
          <span>
            Hiển thị <strong>{Math.min((page - 1) * pageSize + 1, totalItems)}</strong> - <strong>{Math.min(page * pageSize, totalItems)}</strong> trong tổng số <strong>{totalItems}</strong> mục
          </span>
          <div className="pagination-controls">
            <button
              type="button"
              className="pagination-btn"
              disabled={page <= 1 || isLoading}
              onClick={() => onPageChange(page - 1)}
              title="Trang trước"
            >
              <ChevronLeft size={16} />
            </button>
            <span style={{ padding: '0 8px', fontWeight: 600 }}>
              {page} / {totalPages || 1}
            </span>
            <button
              type="button"
              className="pagination-btn"
              disabled={page >= totalPages || isLoading}
              onClick={() => onPageChange(page + 1)}
              title="Trang sau"
            >
              <ChevronRight size={16} />
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

