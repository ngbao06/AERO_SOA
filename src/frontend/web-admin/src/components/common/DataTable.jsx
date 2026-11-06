import React, { useState, useMemo } from 'react';
import { ChevronLeft, ChevronRight, Loader2, Inbox, ArrowUpDown, ArrowUp, ArrowDown } from 'lucide-react';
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
  sortConfig: externalSortConfig,
  onSort: externalOnSort,
  defaultSortKey = null,
  defaultSortDirection = null,
}) {
  const [internalSort, setInternalSort] = useState({
    key: defaultSortKey,
    direction: defaultSortDirection, // 'asc' | 'desc' | null
    columnIndex: null,
  });

  const sortConfig = externalSortConfig || internalSort;

  // Resolve sort key for a column
  const resolveSortKey = (col, idx) => {
    if (col.sortKey) return col.sortKey;
    if (col.accessor) return col.accessor;
    if (typeof col.sortValue === 'function') return `custom_${idx}`;
    return String(idx);
  };

  // Determine if column is sortable
  const checkIsSortable = (col) => {
    if (col.sortable === false) return false;
    const headerStr = String(col.header || '').toLowerCase().trim();
    if (headerStr === 'thao tác' || headerStr === 'hành động' || headerStr === 'actions') {
      return false;
    }
    return true;
  };

  const handleHeaderClick = (col, idx) => {
    if (!checkIsSortable(col)) return;

    const columnKey = resolveSortKey(col, idx);
    let nextDir = 'asc';

    if (sortConfig.key === columnKey) {
      if (sortConfig.direction === 'asc') {
        nextDir = 'desc';
      } else if (sortConfig.direction === 'desc') {
        nextDir = null; // Reset to default
      } else {
        nextDir = 'asc';
      }
    }

    const nextSort = {
      key: nextDir ? columnKey : null,
      direction: nextDir,
      columnIndex: nextDir ? idx : null,
    };

    if (externalOnSort) {
      externalOnSort(nextSort);
    } else {
      setInternalSort(nextSort);
    }
  };

  // Extract sortable value from row
  const extractRowValue = (row, col, idx) => {
    if (!row) return null;
    if (typeof col.sortValue === 'function') {
      return col.sortValue(row);
    }
    if (col.sortKey && row[col.sortKey] !== undefined) {
      return row[col.sortKey];
    }
    if (col.accessor && row[col.accessor] !== undefined) {
      return row[col.accessor];
    }
    // Fallbacks based on common header names
    const h = String(col.header || '').toLowerCase();
    if (h.includes('mã iata') || h.includes('mã voucher')) return row.code || row.iataCode;
    if (h.includes('tên') || h.includes('họ tên')) return row.name || row.fullName;
    if (h.includes('số hiệu')) return row.flightNumber || row.registrationCode || row.model;
    if (h.includes('booking')) return row.id || row.bookingId;
    if (h.includes('trạng thái')) return row.status;
    if (h.includes('ngày') || h.includes('hạn') || h.includes('thời điểm')) return row.createdAt || row.expiresAt || row.departureTime || row.periodStart;
    if (h.includes('giá') || h.includes('tiền') || h.includes('doanh thu')) return row.totalAmount || row.revenue || row.basePriceEconomy || row.discountValue;

    return null;
  };

  // Calculate authoritative total pages based on totalItems and pageSize to prevent mismatches
  const effectiveTotalPages = useMemo(() => {
    if (totalItems > 0 && pageSize > 0) {
      return Math.max(1, Math.ceil(totalItems / pageSize));
    }
    return Math.max(1, Number(totalPages) || 1);
  }, [totalItems, pageSize, totalPages]);

  // Memoized sorted data for client-side sorting
  const sortedData = useMemo(() => {
    if (!Array.isArray(data) || data.length <= 1) return data;
    if (externalOnSort || !sortConfig.direction || sortConfig.key === null) {
      return data;
    }

    const targetIndex = columns.findIndex((c, idx) => resolveSortKey(c, idx) === sortConfig.key);
    if (targetIndex === -1) return data;

    const targetCol = columns[targetIndex];
    const dir = sortConfig.direction === 'asc' ? 1 : -1;

    return [...data].sort((a, b) => {
      const valA = extractRowValue(a, targetCol, targetIndex);
      const valB = extractRowValue(b, targetCol, targetIndex);

      if (valA === null || valA === undefined || valA === '') return 1;
      if (valB === null || valB === undefined || valB === '') return -1;

      // Numeric comparison
      const numA = typeof valA === 'number' ? valA : !isNaN(Number(valA)) ? Number(valA) : null;
      const numB = typeof valB === 'number' ? valB : !isNaN(Number(valB)) ? Number(valB) : null;
      if (numA !== null && numB !== null) {
        return (numA - numB) * dir;
      }

      // Date comparison
      const isDateA = typeof valA === 'string' && valA.length >= 10 && !isNaN(Date.parse(valA));
      const isDateB = typeof valB === 'string' && valB.length >= 10 && !isNaN(Date.parse(valB));
      if (isDateA && isDateB) {
        return (Date.parse(valA) - Date.parse(valB)) * dir;
      }

      // String locale comparison
      return String(valA).localeCompare(String(valB), 'vi', { numeric: true, sensitivity: 'base' }) * dir;
    });
  }, [data, sortConfig, columns, externalOnSort]);

  return (
    <div className="data-table-wrapper">
      <div className="table-responsive">
        <table className="data-table">
          <thead>
            <tr>
              {columns.map((col, idx) => {
                const isSortable = checkIsSortable(col);
                const colKey = resolveSortKey(col, idx);
                const isCurrentActive = isSortable && sortConfig.key === colKey && sortConfig.direction !== null;
                const currentDirection = isCurrentActive ? sortConfig.direction : null;

                const sortTooltip = !isSortable
                  ? undefined
                  : isCurrentActive
                  ? currentDirection === 'asc'
                    ? 'Đang sắp xếp tăng dần (Nhấn để xếp giảm dần)'
                    : 'Đang sắp xếp giảm dần (Nhấn để hủy sắp xếp)'
                  : 'Nhấn để sắp xếp tăng dần';

                return (
                  <th
                    key={idx}
                    style={{
                      width: col.width || 'auto',
                      textAlign: col.align || 'left',
                    }}
                    className={isSortable ? 'th-sortable' : ''}
                    onClick={() => handleHeaderClick(col, idx)}
                    title={sortTooltip}
                  >
                    <div
                      className="th-content"
                      style={{
                        justifyContent:
                          col.align === 'right'
                            ? 'flex-end'
                            : col.align === 'center'
                            ? 'center'
                            : 'flex-start',
                      }}
                    >
                      <span className="th-title">{col.header}</span>
                      {isSortable && (
                        <span
                          className={`sort-trigger-btn ${isCurrentActive ? 'active' : ''}`}
                          aria-label={sortTooltip}
                        >
                          {currentDirection === 'asc' ? (
                            <ArrowUp size={13} className="sort-icon-active" />
                          ) : currentDirection === 'desc' ? (
                            <ArrowDown size={13} className="sort-icon-active" />
                          ) : (
                            <ArrowUpDown size={12} className="sort-icon-neutral" />
                          )}
                        </span>
                      )}
                    </div>
                  </th>
                );
              })}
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
            ) : sortedData.length === 0 ? (
              <tr>
                <td colSpan={columns.length}>
                  <div className="table-empty-state">
                    <Inbox size={32} style={{ opacity: 0.4 }} />
                    <span>{emptyMessage}</span>
                  </div>
                </td>
              </tr>
            ) : (
              sortedData.map((row, rowIdx) => (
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

      {totalItems > 0 && onPageChange && sortedData.length > 0 && (
        <div className="table-pagination">
          <span>
            Hiển thị <strong>{Math.min((page - 1) * pageSize + 1, totalItems)}</strong> - <strong>{Math.min((page - 1) * pageSize + sortedData.length, totalItems)}</strong> trong tổng số <strong>{totalItems}</strong> mục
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
              {page} / {effectiveTotalPages}
            </span>
            <button
              type="button"
              className="pagination-btn"
              disabled={page >= effectiveTotalPages || isLoading}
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
