import React, { useState, useEffect, useCallback, useMemo } from 'react';
import {
  RefreshCw,
  TrendingUp,
} from 'lucide-react';
import {
  Chart as ChartJS,
  CategoryScale,
  LinearScale,
  PointElement,
  LineElement,
  BarElement,
  ArcElement,
  Title,
  Tooltip,
  Filler,
  Legend,
} from 'chart.js';
import { Line, Bar, Doughnut } from 'react-chartjs-2';
import reportApi from '../api/reportApi';
import catalogApi from '../api/catalogApi';
import bookingApi from '../api/bookingApi';
import { useToastStore } from '../stores/useToastStore';
import { formatCurrency } from '../utils/formatters';
import { navigate } from '../utils/navigation';
import './CommonPage.css';

// Đăng ký các thành phần Chart.js
ChartJS.register(
  CategoryScale,
  LinearScale,
  PointElement,
  LineElement,
  BarElement,
  ArcElement,
  Title,
  Tooltip,
  Filler,
  Legend
);

function formatBillionVND(amount) {
  const num = Number(amount) || 0;
  if (num >= 1000000000) {
    const billion = num / 1000000000;
    return `${billion.toFixed(2).replace('.', ',')} tỷ ₫`;
  }
  return formatCurrency(num);
}

export default function DashboardPage() {
  const [timeRange, setTimeRange] = useState('DAY'); // DAY | WEEK | MONTH
  const [isLoading, setIsLoading] = useState(false);
  const [isRebuilding, setIsRebuilding] = useState(false);
  const [flights, setFlights] = useState([]);
  const [airports, setAirports] = useState([]);
  const [bookings, setBookings] = useState([]);
  const [dashboardMetrics, setDashboardMetrics] = useState(null);
  const [revenueByDay, setRevenueByDay] = useState([]);
  const [loadFactorReport, setLoadFactorReport] = useState(null);
  const [flightLoadMap, setFlightLoadMap] = useState({});
  const { showToast } = useToastStore();

  const loadData = useCallback(async () => {
    setIsLoading(true);
    try {
      const now = new Date();
      const from30d = new Date(now.getTime() - 30 * 86400000).toISOString();
      const toNow = now.toISOString();

      const [
        dashRes,
        revDayRes,
        lfRes,
        flightsRes,
        airportsRes,
        bookingsRes,
      ] = await Promise.allSettled([
        reportApi.getDashboard({ from: from30d, to: toNow }),
        reportApi.getRevenue({ from: from30d, to: toNow, groupBy: 'day' }),
        reportApi.getLoadFactor({ from: from30d, to: toNow }),
        catalogApi.getFlights({ page: 1, pageSize: 50 }),
        catalogApi.getAirports({ page: 1, pageSize: 100 }),
        bookingApi.getBookings({ page: 1, pageSize: 50 }),
      ]);

      if (dashRes.status === 'fulfilled' && dashRes.value) {
        setDashboardMetrics(dashRes.value.metrics || dashRes.value);
      }
      if (revDayRes.status === 'fulfilled' && Array.isArray(revDayRes.value?.items)) {
        setRevenueByDay(revDayRes.value.items);
      }
      if (lfRes.status === 'fulfilled' && lfRes.value) {
        setLoadFactorReport(lfRes.value);
      }

      let nextFlights = [];
      if (flightsRes.status === 'fulfilled' && flightsRes.value) {
        nextFlights = Array.isArray(flightsRes.value.items)
          ? flightsRes.value.items
          : Array.isArray(flightsRes.value)
          ? flightsRes.value
          : [];
        setFlights(nextFlights);
      }

      if (nextFlights.length > 0) {
        const topFlightIds = nextFlights.slice(0, 5).map((f) => f.id).filter(Boolean);
        const perFlightLf = await Promise.allSettled(
          topFlightIds.map((id) => reportApi.getLoadFactor({ flightId: id, from: from30d, to: toNow }))
        );
        const nextLoadMap = {};
        topFlightIds.forEach((id, idx) => {
          if (perFlightLf[idx]?.status === 'fulfilled' && perFlightLf[idx].value) {
            nextLoadMap[id] = perFlightLf[idx].value;
          }
        });
        setFlightLoadMap(nextLoadMap);
      } else {
        setFlightLoadMap({});
      }
      if (airportsRes.status === 'fulfilled' && airportsRes.value) {
        const apItems = Array.isArray(airportsRes.value.items)
          ? airportsRes.value.items
          : Array.isArray(airportsRes.value)
          ? airportsRes.value
          : [];
        setAirports(apItems);
      }
      if (bookingsRes.status === 'fulfilled' && bookingsRes.value) {
        const bkItems = Array.isArray(bookingsRes.value.items)
          ? bookingsRes.value.items
          : Array.isArray(bookingsRes.value)
          ? bookingsRes.value
          : [];
        setBookings(bkItems);
      }
    } catch (err) {
      showToast(err.message || 'Không thể tải dữ liệu tổng quan từ API Gateway.', 'error');
    } finally {
      setIsLoading(false);
    }
  }, [showToast]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleRebuildSnapshots = async () => {
    setIsRebuilding(true);
    try {
      const now = new Date();
      const from = new Date(now.getTime() - 7 * 86400000).toISOString();
      const to = now.toISOString();
      await reportApi.rebuildSnapshots({ snapshotType: 'DAILY', from, to });
      showToast('Đã đồng bộ lại Read Model Snapshots (MongoDB) thành công!', 'success');
      loadData();
    } catch (err) {
      showToast(err.message || 'Không thể đồng bộ Read Model Snapshots.', 'error');
    } finally {
      setIsRebuilding(false);
    }
  };

  // Tính toán chỉ số KPI từ dữ liệu API thực tế
  const kpi = useMemo(() => {
    const totalFl = flights.length;
    const delayedFl = flights.filter((f) => f.status === 'DELAYED').length;
    const cancelledFl = flights.filter((f) => f.status === 'CANCELLED').length;
    const onTimeFl = Math.max(0, totalFl - delayedFl - cancelledFl);
    const otp = totalFl > 0 ? ((onTimeFl / totalFl) * 100).toFixed(1).replace('.', ',') : '0,0';

    const confirmedBookingsList = bookings.filter((b) => b.status === 'CONFIRMED');
    const pendingBookingsCount = bookings.filter((b) => b.status === 'PENDING_PAYMENT').length;
    const cancelledBookingsCount = bookings.filter(
      (b) => b.status === 'CANCELLED' || b.status === 'EXPIRED'
    ).length;

    const netFromBookings = confirmedBookingsList.reduce(
      (sum, b) => sum + Number(b.totalAmount || 0),
      0
    );

    const hasDashMetrics = dashboardMetrics && typeof dashboardMetrics.totalRevenue === 'number';
    const netRevenue = hasDashMetrics ? Number(dashboardMetrics.totalRevenue || 0) : netFromBookings;
    const confirmedBookingsCount = hasDashMetrics
      ? Number(dashboardMetrics.successfulBookings || 0)
      : confirmedBookingsList.length;
    const totalBookingsCount = Math.max(
      bookings.length,
      confirmedBookingsCount + pendingBookingsCount + cancelledBookingsCount
    );

    const hasLfMetrics =
      Boolean(loadFactorReport && typeof loadFactorReport.totalSeats === 'number') ||
      Boolean(dashboardMetrics && typeof dashboardMetrics.totalSeats === 'number');
    const soldSeats = hasLfMetrics
      ? Number(loadFactorReport?.soldSeats ?? dashboardMetrics?.soldSeats ?? 0)
      : 0;
    const totalSeats = hasLfMetrics
      ? Number(loadFactorReport?.totalSeats ?? dashboardMetrics?.totalSeats ?? 0)
      : 0;
    const lfRatio =
      totalSeats > 0
        ? (soldSeats / totalSeats) * 100
        : Number(loadFactorReport?.loadFactor ?? dashboardMetrics?.loadFactor ?? 0) * 100;
    const lf = lfRatio.toFixed(1).replace('.', ',');

    return {
      netRevenue,
      confirmedBookingsRevenue: netFromBookings,
      totalBookings: totalBookingsCount,
      confirmedBookings: confirmedBookingsCount,
      pendingBookings: pendingBookingsCount,
      cancelledBookings: cancelledBookingsCount,
      totalOperatedFlights: totalFl,
      delayedFlights: delayedFl,
      onTimeFlights: onTimeFl,
      otpFormatted: `${otp}%`,
      soldSeats,
      totalSeats,
      lfFormatted: `${lf}%`,
    };
  }, [flights, bookings, dashboardMetrics, loadFactorReport]);

  // 1. Cấu hình Biểu đồ đường (Line Chart): Doanh thu thuần theo Ngày / Tuần / Tháng từ API
  const lineChartData = useMemo(() => {
    let labels = [];
    let netSeries = [];

    if (revenueByDay.length > 0) {
      const sorted = [...revenueByDay].sort((a, b) => String(a.key).localeCompare(String(b.key)));

      if (timeRange === 'DAY') {
        const sliced = sorted.slice(-14);
        labels = sliced.map((item) => {
          const parts = String(item.key).split('-');
          return parts.length === 3 ? `${parts[2]}/${parts[1]}` : item.key;
        });
        netSeries = sliced.map((item) => Number(((Number(item.revenue) || 0) / 1000000).toFixed(2)));
      } else if (timeRange === 'WEEK') {
        const weeklyBuckets = {};
        sorted.forEach((item) => {
          const dt = new Date(`${item.key}T00:00:00Z`);
          if (Number.isNaN(dt.getTime())) return;
          const dayOfWeek = (dt.getUTCDay() + 6) % 7; // Monday = 0
          const weekStart = new Date(dt.getTime() - dayOfWeek * 86400000);
          const weekKey = weekStart.toISOString().slice(0, 10);
          weeklyBuckets[weekKey] = (weeklyBuckets[weekKey] || 0) + (Number(item.revenue) || 0);
        });
        const weekKeys = Object.keys(weeklyBuckets).sort().slice(-8);
        labels = weekKeys.map((wk) => {
          const [, m, d] = wk.split('-');
          return `Tuần ${d}/${m}`;
        });
        netSeries = weekKeys.map((wk) => Number((weeklyBuckets[wk] / 1000000).toFixed(2)));
      } else {
        const monthlyBuckets = {};
        sorted.forEach((item) => {
          const monthKey = String(item.key).slice(0, 7);
          if (!monthKey) return;
          monthlyBuckets[monthKey] = (monthlyBuckets[monthKey] || 0) + (Number(item.revenue) || 0);
        });
        const monthKeys = Object.keys(monthlyBuckets).sort();
        labels = monthKeys.map((mk) => {
          const [y, m] = mk.split('-');
          return m && y ? `T${m}/${y}` : mk;
        });
        netSeries = monthKeys.map((mk) => Number((monthlyBuckets[mk] / 1000000).toFixed(2)));
      }
    }

    return {
      labels,
      datasets: [
        {
          label: 'Doanh thu thuần (Net Revenue)',
          data: netSeries,
          borderColor: '#0194F3',
          backgroundColor: 'rgba(1, 148, 243, 0.08)',
          borderWidth: 2.5,
          pointRadius: 3.5,
          pointHoverRadius: 5,
          pointBackgroundColor: '#0194F3',
          tension: 0.32,
          fill: true,
        },
      ],
    };
  }, [revenueByDay, bookings, timeRange]);

  const lineChartOptions = useMemo(
    () => ({
      responsive: true,
      maintainAspectRatio: false,
      interaction: {
        mode: 'index',
        intersect: false,
      },
      plugins: {
        legend: {
          display: false,
        },
        tooltip: {
          backgroundColor: '#0C2340',
          titleFont: { family: 'Plus Jakarta Sans', size: 12, weight: '700' },
          bodyFont: { family: 'Plus Jakarta Sans', size: 12 },
          padding: 10,
          cornerRadius: 8,
          callbacks: {
            label: (ctx) => `${ctx.dataset.label}: ${ctx.parsed.y.toLocaleString('vi-VN')} triệu ₫`,
          },
        },
      },
      scales: {
        x: {
          grid: { display: false },
          ticks: {
            color: '#475569',
            font: { size: 11.5, weight: '600' },
          },
        },
        y: {
          border: { display: false },
          grid: {
            color: '#F1F5F9',
          },
          ticks: {
            color: '#475569',
            font: { size: 11.5 },
            callback: (val) => `${val.toLocaleString('vi-VN')}M`,
          },
        },
      },
    }),
    []
  );

  // 2. Cấu hình Biểu đồ tròn (Doughnut Chart): Phân bổ trạng thái đơn đặt chỗ từ API
  const bookingBreakdown = useMemo(() => {
    const total = bookings.length || 1;
    const confirmedList = bookings.filter((b) => b.status === 'CONFIRMED');
    const pendingList = bookings.filter((b) => b.status === 'PENDING_PAYMENT');
    const cancelledList = bookings.filter(
      (b) => b.status === 'CANCELLED' || b.status === 'EXPIRED'
    );
    const confirmedRev = confirmedList.reduce((s, b) => s + Number(b.totalAmount || 0), 0);
    const pendingRev = pendingList.reduce((s, b) => s + Number(b.totalAmount || 0), 0);
    const cancelledRev = cancelledList.reduce((s, b) => s + Number(b.totalAmount || 0), 0);

    const confirmedPct = bookings.length > 0 ? Math.round((confirmedList.length / total) * 100) : 0;
    const pendingPct = bookings.length > 0 ? Math.round((pendingList.length / total) * 100) : 0;
    const cancelledPct =
      bookings.length > 0 ? Math.max(0, 100 - confirmedPct - pendingPct) : 0;

    return [
      {
        code: 'CONFIRMED',
        channel: 'Đã xác nhận (CONFIRMED)',
        percentage: confirmedPct,
        revenue: confirmedRev || kpi.netRevenue,
        color: '#0194F3',
      },
      {
        code: 'PENDING_PAYMENT',
        channel: 'Chờ thanh toán (PENDING)',
        percentage: pendingPct,
        revenue: pendingRev,
        color: '#0C2340',
      },
      {
        code: 'CANCELLED',
        channel: 'Đã hủy / Hết hạn',
        percentage: cancelledPct,
        revenue: cancelledRev,
        color: '#FF5E1F',
      },
    ];
  }, [bookings, kpi]);

  const doughnutData = useMemo(() => {
    return {
      labels: bookingBreakdown.map((c) => c.channel),
      datasets: [
        {
          data: bookingBreakdown.map((c) => c.percentage),
          backgroundColor: ['#0194F3', '#0C2340', '#FF5E1F'],
          borderColor: '#FFFFFF',
          borderWidth: 3,
          hoverOffset: 4,
          cutout: '68%',
        },
      ],
    };
  }, [bookingBreakdown]);

  const doughnutOptions = useMemo(
    () => ({
      responsive: true,
      maintainAspectRatio: false,
      plugins: {
        legend: { display: false },
        tooltip: {
          backgroundColor: '#0C2340',
          padding: 10,
          cornerRadius: 8,
          callbacks: {
            label: (ctx) => {
              const item = bookingBreakdown[ctx.dataIndex];
              return `${item.channel}: ${item.percentage}% (${formatCurrency(item.revenue)})`;
            },
          },
        },
      },
    }),
    [bookingBreakdown]
  );

  // 3. Cấu hình Biểu đồ cột ngang (Bar Chart): Phân bổ chuyến bay khai thác theo chặng từ Catalog Service
  const topRoutes = useMemo(() => {
    const airportMap = {};
    airports.forEach((ap) => {
      airportMap[ap.id] = ap.iataCode;
    });

    const routeMap = {};
    flights.forEach((fl) => {
      const dep = fl.departureAirport?.iataCode || airportMap[fl.departureAirportId] || fl.departureAirportId;
      const arr = fl.arrivalAirport?.iataCode || airportMap[fl.arrivalAirportId] || fl.arrivalAirportId;
      const key = `${dep} → ${arr}`;
      if (!routeMap[key]) {
        routeMap[key] = { route: key, bookings: 0, revenueMillion: 0 };
      }
      routeMap[key].bookings += 1;
      routeMap[key].revenueMillion += Math.round((Number(fl.basePriceEconomy) || 0) / 1000000);
    });

    return Object.values(routeMap).sort((a, b) => b.bookings - a.bookings).slice(0, 6);
  }, [flights, airports]);

  const barChartData = useMemo(() => {
    return {
      labels: topRoutes.map((r) => r.route),
      datasets: [
        {
          label: 'Số chuyến khai thác',
          data: topRoutes.map((r) => r.bookings),
          backgroundColor: ['#0194F3', '#0194F3', '#0194F3', '#0C2340', '#0C2340', '#FF5E1F'],
          borderRadius: 6,
          barThickness: 18,
        },
      ],
    };
  }, [topRoutes]);

  const barChartOptions = useMemo(
    () => ({
      indexAxis: 'y',
      responsive: true,
      maintainAspectRatio: false,
      plugins: {
        legend: { display: false },
        tooltip: {
          backgroundColor: '#0C2340',
          padding: 10,
          cornerRadius: 8,
          callbacks: {
            label: (ctx) => {
              const routeItem = topRoutes[ctx.dataIndex];
              if (!routeItem) return '';
              return `${routeItem.bookings} lượt · ${routeItem.revenueMillion.toLocaleString('vi-VN')} triệu ₫`;
            },
          },
        },
      },
      scales: {
        x: {
          border: { display: false },
          grid: { color: '#F1F5F9' },
          ticks: {
            color: '#475569',
            font: { size: 11.5 },
          },
        },
        y: {
          border: { display: false },
          grid: { display: false },
          ticks: {
            color: '#0C2340',
            font: { size: 12, weight: '700' },
          },
        },
      },
    }),
    [topRoutes]
  );

  // Danh sách chuyến bay cần chú ý cho Ô 5 (dữ liệu lấp đầy từ Analytics Load Factor Read Model)
  const highlightedFlights = useMemo(() => {
    const airportMap = {};
    airports.forEach((ap) => {
      airportMap[ap.id] = ap.iataCode;
    });

    return flights.slice(0, 5).map((f) => {
      const dep = f.departureAirport?.iataCode || airportMap[f.departureAirportId] || f.departureAirportId;
      const arr = f.arrivalAirport?.iataCode || airportMap[f.arrivalAirportId] || f.arrivalAirportId;
      const lfMetrics = flightLoadMap[f.id];
      const total = Number(lfMetrics?.totalSeats || f.plane?.maxSeats || f.totalSeats || 0);
      const sold = Number(lfMetrics?.soldSeats || 0);
      const pct = total > 0 ? Math.round((sold / total) * 100) : 0;
      return {
        ...f,
        routeText: `${dep} → ${arr}`,
        loadText:
          f.status === 'CANCELLED'
            ? total > 0
              ? `0/${total} (Hủy)`
              : 'Đã hủy'
            : lfMetrics && total > 0
            ? `${sold}/${total} (${pct}%)`
            : total > 0
            ? `—/${total}`
            : 'Chưa có dữ liệu',
      };
    });
  }, [flights, airports, flightLoadMap]);

  return (
    <div className="page-container">
      {/* HEADER */}
      <div className="page-header">
        <div className="page-header-text">
          <h2 className="page-main-title">Tổng quan Điều hành &amp; Doanh thu</h2>
          <p className="page-description">
            Theo dõi doanh thu thuần (sau hoàn tiền), tình trạng giữ chỗ Saga, hệ số lấp đầy ghế (Load Factor) và OTP
          </p>
        </div>
        <div className="page-actions">
          <button
            type="button"
            className="btn btn-secondary"
            onClick={loadData}
            disabled={isLoading}
            title="Làm mới dữ liệu"
          >
            <RefreshCw size={15} className={isLoading ? 'animate-spin' : ''} />
            <span>Làm mới</span>
          </button>

          <button
            type="button"
            className="btn btn-primary"
            onClick={handleRebuildSnapshots}
            disabled={isRebuilding}
            title="Tái đồng bộ Snapshot từ CQRS Read Model"
          >
            <TrendingUp size={15} />
            <span>{isRebuilding ? 'Đang đồng bộ...' : 'Đồng bộ Snapshot'}</span>
          </button>
        </div>
      </div>

      {/* ==================== Ô 1: DẢI 4 THẺ CHỈ SỐ NHANH (KPI STRIP) ==================== */}
      <div className="dash-kpi-strip">
        {/* KPI 1: Net Revenue */}
        <div className="dash-kpi-cell">
          <div className="dash-kpi-top">
            <span className="dash-kpi-label">Doanh thu thuần (Net)</span>
            <span className="dash-pill dash-pill-success">Live API</span>
          </div>
          <div className="dash-kpi-value">{formatBillionVND(kpi.netRevenue)}</div>
          <div className="dash-kpi-foot">
            Ghi nhận thực tế từ <strong style={{ color: 'var(--navy)' }}>{kpi.confirmedBookings}</strong> đơn hoàn tất (30 ngày)
          </div>
        </div>

        {/* KPI 2: Tổng lượt đặt vé thành công / đang giữ chỗ / đã hủy */}
        <div className="dash-kpi-cell">
          <div className="dash-kpi-top">
            <span className="dash-kpi-label">Tổng lượt đặt vé</span>
            <span className="dash-pill dash-pill-primary">{kpi.totalBookings} đơn</span>
          </div>
          <div className="dash-kpi-value">
            {kpi.confirmedBookings} <span style={{ fontSize: '12.5px', fontWeight: 500, color: '#475569' }}>thành công</span>
          </div>
          <div className="dash-kpi-foot">
            Đang giữ chỗ: <strong style={{ color: '#B45309' }}>{kpi.pendingBookings}</strong> · Đã hủy: <strong style={{ color: '#B91C1C' }}>{kpi.cancelledBookings}</strong>
          </div>
        </div>

        {/* KPI 3: Tỷ lệ lấp đầy ghế bình quân (Average Seat Load Factor - %) */}
        <div className="dash-kpi-cell">
          <div className="dash-kpi-top">
            <span className="dash-kpi-label">Lấp đầy ghế bình quân (LF)</span>
            <span className="dash-pill dash-pill-success">Read Model</span>
          </div>
          <div className="dash-kpi-value">{kpi.lfFormatted}</div>
          <div className="dash-kpi-foot">
            Đã lấp đầy <strong style={{ color: 'var(--navy)' }}>{kpi.soldSeats.toLocaleString('vi-VN')} / {kpi.totalSeats.toLocaleString('vi-VN')}</strong> ghế
          </div>
        </div>

        {/* KPI 4: Tỷ lệ chuyến bay đúng giờ (On-Time Performance - OTP) */}
        <div className="dash-kpi-cell">
          <div className="dash-kpi-top">
            <span className="dash-kpi-label">Chuyến bay đúng giờ (OTP)</span>
            <span className="dash-pill dash-pill-warning">{kpi.delayedFlights} chuyến trễ</span>
          </div>
          <div className="dash-kpi-value">{kpi.otpFormatted}</div>
          <div className="dash-kpi-foot">
            Đúng giờ <strong style={{ color: 'var(--navy)' }}>{kpi.onTimeFlights} / {kpi.totalOperatedFlights}</strong> chuyến khai thác
          </div>
        </div>
      </div>

      {/* ==================== HÀNG GIỮA: 2/3 LINE CHART DOANH THU + 1/3 DOUGHNUT KÊNH THANH TOÁN ==================== */}
      <div className="dash-grid-mid">
        {/* Ô 2: Biểu đồ đường Doanh thu theo thời gian */}
        <div className="dash-card">
          <div>
            <div className="dash-card-head">
              <div>
                <h3 className="dash-card-title">Doanh thu thuần theo Thời gian (Net Revenue)</h3>
                <span className="dash-card-subtitle">
                  Đơn vị: Triệu VNĐ · Dữ liệu thực tế từ Analytics &amp; Booking Service
                </span>
              </div>
              <div className="dash-period-tabs" role="tablist" aria-label="Chọn chu kỳ thời gian">
                <button
                  type="button"
                  className={`dash-period-btn ${timeRange === 'DAY' ? 'active' : ''}`}
                  onClick={() => setTimeRange('DAY')}
                >
                  Theo Ngày
                </button>
                <button
                  type="button"
                  className={`dash-period-btn ${timeRange === 'WEEK' ? 'active' : ''}`}
                  onClick={() => setTimeRange('WEEK')}
                >
                  Theo Tuần
                </button>
                <button
                  type="button"
                  className={`dash-period-btn ${timeRange === 'MONTH' ? 'active' : ''}`}
                  onClick={() => setTimeRange('MONTH')}
                >
                  Theo Tháng
                </button>
              </div>
            </div>

            {/* Chú giải trực tiếp trên biểu đồ */}
            <div style={{ display: 'flex', alignItems: 'center', gap: '20px', fontSize: '12.5px', marginBottom: '12px' }}>
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', fontWeight: 600, color: '#0C2340' }}>
                <span style={{ width: '12px', height: '3px', backgroundColor: '#0194F3', borderRadius: '2px', display: 'inline-block' }} />
                Doanh thu thuần sau hoàn tiền (Net Revenue)
              </span>
            </div>
          </div>

          <div style={{ height: '240px', width: '100%', position: 'relative' }}>
            <Line data={lineChartData} options={lineChartOptions} />
          </div>
        </div>

        {/* Ô 3: Tỷ trọng trạng thái giao dịch (Doughnut Chart) */}
        <div className="dash-card">
          <div className="dash-card-head" style={{ marginBottom: '8px' }}>
            <div>
              <h3 className="dash-card-title">Tỷ trọng Giao dịch Đặt chỗ</h3>
              <span className="dash-card-subtitle">Phân bổ theo trạng thái thanh toán thực tế</span>
            </div>
          </div>

          <div style={{ height: '165px', position: 'relative', display: 'flex', alignItems: 'center', justifyContent: 'center', margin: '4px 0' }}>
            <Doughnut data={doughnutData} options={doughnutOptions} />
            <div
              style={{
                position: 'absolute',
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                pointerEvents: 'none',
              }}
            >
              <span style={{ fontSize: '12px', color: '#475569', fontWeight: 500 }}>Đơn đặt chỗ</span>
              <strong style={{ fontSize: '17px', color: '#0C2340', fontVariantNumeric: 'tabular-nums' }}>
                {kpi.totalBookings}
              </strong>
            </div>
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', borderTop: '1px solid #EDEDED', paddingTop: '12px', fontSize: '12.5px' }}>
            {bookingBreakdown.map((ch) => (
              <div key={ch.code} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px' }}>
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: '8px', fontWeight: 600, color: '#0C2340' }}>
                  <span style={{ width: '10px', height: '10px', borderRadius: '3px', backgroundColor: ch.color, flexShrink: 0 }} />
                  {ch.channel}
                </span>
                <span style={{ fontVariantNumeric: 'tabular-nums', fontWeight: 700, color: '#334155', whiteSpace: 'nowrap' }}>
                  {ch.percentage}% · {formatBillionVND(ch.revenue)}
                </span>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* ==================== HÀNG DƯỚI: 1/2 TOP CHẶNG BAY + 1/2 GIÁM SÁT CHUYẾN BAY & SAGA ==================== */}
      <div className="dash-grid-bot">
        {/* Ô 4: Top chặng bay bận rộn (Bar Chart) */}
        <div className="dash-card">
          <div className="dash-card-head">
            <div>
              <h3 className="dash-card-title">Top Chặng bay Bận rộn (Catalog Schedule)</h3>
              <span className="dash-card-subtitle">Số chuyến khai thác &amp; tổng giá vé cơ sở tham chiếu theo chặng</span>
            </div>
            <span className="dash-pill dash-pill-info">Top {topRoutes.length} chặng</span>
          </div>

          <div style={{ height: '235px', width: '100%', position: 'relative' }}>
            <Bar data={barChartData} options={barChartOptions} />
          </div>
        </div>

        {/* Ô 5: Giám sát Chuyến bay & Saga Tức thời */}
        <div className="dash-card">
          <div>
            <div className="dash-card-head">
              <div>
                <h3 className="dash-card-title">Giám sát Chuyến bay &amp; Saga Tức thời</h3>
                <span className="dash-card-subtitle">
                  Cảnh báo chuyến trễ giờ (DELAYED) &amp; giữ chỗ Redis TTL ({kpi.pendingBookings} đơn đang giữ ghế)
                </span>
              </div>
              <button
                type="button"
                onClick={() => navigate('/flights')}
                style={{
                  minHeight: '32px',
                  padding: '0 10px',
                  borderRadius: '6px',
                  fontSize: '12.5px',
                  fontWeight: 700,
                  color: '#07509E',
                  backgroundColor: '#EBF7FF',
                  whiteSpace: 'nowrap',
                }}
              >
                Tất cả →
              </button>
            </div>

            <table className="dash-ops-table">
              <thead>
                <tr>
                  <th>Số hiệu</th>
                  <th>Chặng</th>
                  <th className="dash-hide-mobile">Khởi hành</th>
                  <th className="dash-hide-mobile" style={{ textAlign: 'right' }}>Lấp đầy</th>
                  <th style={{ textAlign: 'right' }}>Trạng thái</th>
                </tr>
              </thead>
              <tbody>
                {highlightedFlights.length === 0 ? (
                  <tr>
                    <td colSpan={5} style={{ textAlign: 'center', padding: '24px', color: 'var(--text-muted)' }}>
                      Chưa có dữ liệu chuyến bay từ máy chủ.
                    </td>
                  </tr>
                ) : (
                  highlightedFlights.map((fl) => {
                    const pillClass =
                      fl.status === 'BOARDING'
                        ? 'dash-pill-info'
                        : fl.status === 'DELAYED'
                        ? 'dash-pill-warning'
                        : fl.status === 'CANCELLED'
                        ? 'dash-pill-danger'
                        : 'dash-pill-success';
                    const statusLabel =
                      fl.status === 'DELAYED' && fl.delayMinutes
                        ? `DELAYED +${fl.delayMinutes}m`
                        : fl.status;

                    return (
                      <tr key={fl.id}>
                        <td style={{ fontWeight: 700, color: '#0C2340' }}>{fl.flightNumber}</td>
                        <td style={{ fontWeight: 600 }}>{fl.routeText}</td>
                        <td className="dash-hide-mobile" style={{ color: '#475569' }}>
                          {new Date(fl.departureTime).toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' })} ·{' '}
                          {new Date(fl.departureTime).toLocaleDateString('vi-VN', { day: '2-digit', month: '2-digit' })}
                        </td>
                        <td className="dash-hide-mobile" style={{ textAlign: 'right', fontWeight: 600 }}>
                          {fl.loadText}
                        </td>
                        <td style={{ textAlign: 'right' }}>
                          <span className={`dash-pill ${pillClass}`}>{statusLabel}</span>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  );
}
