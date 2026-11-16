import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  Award,
  Check,
  CheckCircle2,
  Copy,
  Gift,
  RefreshCw,
  Sparkles,
  Tag,
} from 'lucide-react';
import { loyaltyApi } from '../../api/loyaltyApi';
import { useAuthStore } from '../../stores/useAuthStore';
import { useToastStore } from '../../stores/useToastStore';
import { navigate } from '../../utils/navigation';
import './LoyaltySection.css';

const formatDate = (iso) => {
  if (!iso) return '—';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return String(iso);
  return new Intl.DateTimeFormat('vi-VN', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  }).format(date);
};

const formatDateTime = (iso) => {
  if (!iso) return '—';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return String(iso);
  return new Intl.DateTimeFormat('vi-VN', {
    dateStyle: 'short',
    timeStyle: 'short',
  }).format(date);
};

const formatVoucherValue = (v) => {
  const val = Number(v.discountValue) || 0;
  if (v.discountType === 'PERCENT' || v.discountType === 'PERCENTAGE') {
    return `Giảm ${val}% giá vé`;
  }
  return `Giảm ${val.toLocaleString('vi-VN')} ₫`;
};

const HISTORY_TYPE_META = {
  EARN: { label: 'Cộng điểm', bg: '#EBF7FF', color: '#0284C7' },
  REDEEM: { label: 'Sử dụng điểm', bg: '#FEF3C7', color: '#D97706' },
  REDEEM_VOUCHER: { label: 'Đổi Voucher', bg: '#FEF3C7', color: '#D97706' },
  REFUND: { label: 'Hoàn điểm', bg: '#ECFDF5', color: '#059669' },
};

export default function LoyaltySection({ subTab = 'points' }) {
  const showToast = useToastStore((state) => state.showToast);
  const user = useAuthStore((state) => state.user);
  const initAuth = useAuthStore((state) => state.initAuth);

  const [activeTab, setActiveTab] = useState(subTab === 'vouchers' ? 'vouchers' : 'points');
  const [voucherSubTab, setVoucherSubTab] = useState('my-vouchers'); // my-vouchers | redeem | used
  const [copiedCode, setCopiedCode] = useState(null);
  const copyTimerRef = useRef(null);

  const [profile, setProfile] = useState(null);
  const [history, setHistory] = useState([]);
  const [vouchers, setVouchers] = useState([]);
  const [tierRules, setTierRules] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const [redeemPointsByVoucher, setRedeemPointsByVoucher] = useState({});
  const [redeemingId, setRedeemingId] = useState(null);

  useEffect(() => {
    setActiveTab(subTab === 'vouchers' ? 'vouchers' : 'points');
  }, [subTab]);

  useEffect(() => () => {
    if (copyTimerRef.current) {
      clearTimeout(copyTimerRef.current);
    }
  }, []);

  const loadLoyaltyData = useCallback(async ({ notifyOnError = false } = {}) => {
    setLoading(true);
    setError(null);
    try {
      const [profileRes, historyRes, vouchersRes, tierRulesRes] = await Promise.all([
        loyaltyApi.getMyLoyaltyProfile(),
        loyaltyApi.getMyLoyaltyHistory({ page: 1, pageSize: 50 }),
        loyaltyApi.getVouchers({ page: 1, pageSize: 50 }),
        loyaltyApi.getTierRules(),
      ]);

      const historyItems = Array.isArray(historyRes) ? historyRes : historyRes?.items || [];
      const voucherItems = Array.isArray(vouchersRes) ? vouchersRes : vouchersRes?.items || [];
      const rulesItems = Array.isArray(tierRulesRes) ? tierRulesRes : tierRulesRes?.items || [];

      const activeRules = rulesItems
        .filter((r) => !r.status || r.status === 'ACTIVE')
        .sort((a, b) => Number(a.minimumPoints || 0) - Number(b.minimumPoints || 0));

      setProfile(profileRes);
      setHistory(historyItems);
      setVouchers(voucherItems);
      setTierRules(activeRules.length > 0 ? activeRules : rulesItems);

      if (profileRes) {
        useAuthStore.setState({
          loyalty: {
            ...profileRes,
            points: profileRes.points ?? profileRes.pointsBalance ?? 0,
          },
        });
      }
    } catch (err) {
      const msg = err?.message || 'Không thể tải dữ liệu khách hàng thân thiết.';
      setError(msg);
      if (notifyOnError) {
        showToast(msg, 'error', 3500);
      }
    } finally {
      setLoading(false);
    }
  }, [showToast]);

  useEffect(() => {
    loadLoyaltyData();
  }, [loadLoyaltyData]);

  const pointsBalance = Number(profile?.pointsBalance ?? profile?.points ?? 0);
  const currentTier = String(profile?.tier || 'SILVER').toUpperCase();

  const tierProgress = useMemo(() => {
    if (tierRules.length === 0) {
      return {
        currentRule: null,
        nextRule: null,
        pointsToNextTier: 0,
        progressPercent: 0,
      };
    }

    const sorted = [...tierRules].sort(
      (a, b) => Number(a.minimumPoints || 0) - Number(b.minimumPoints || 0)
    );
    const currentIndex = sorted.findIndex((r) => String(r.tier).toUpperCase() === currentTier);
    const currentRule = currentIndex >= 0 ? sorted[currentIndex] : sorted[0];
    const nextRule =
      currentIndex >= 0 && currentIndex + 1 < sorted.length
        ? sorted[currentIndex + 1]
        : sorted.find((r) => Number(r.minimumPoints || 0) > pointsBalance) || null;

    if (!nextRule) {
      return {
        currentRule,
        nextRule: null,
        pointsToNextTier: 0,
        progressPercent: 100,
      };
    }

    const floorPoints = Number(currentRule?.minimumPoints || 0);
    const targetPoints = Number(nextRule.minimumPoints || 0);
    const pointsToNextTier = Math.max(0, targetPoints - pointsBalance);
    const span = Math.max(1, targetPoints - floorPoints);
    const rawPct =
      pointsBalance <= floorPoints
        ? (pointsBalance / Math.max(1, targetPoints)) * 100
        : ((pointsBalance - floorPoints) / span) * 100;
    const progressPercent = Math.min(100, Math.max(0, Math.round(rawPct)));

    return {
      currentRule,
      nextRule,
      pointsToNextTier,
      progressPercent,
    };
  }, [tierRules, currentTier, pointsBalance]);

  const availableVouchers = useMemo(() => {
    const now = Date.now();
    return vouchers.filter((v) => {
      if (v.status !== 'AVAILABLE') return false;
      if (!v.expiresAt) return true;
      return new Date(v.expiresAt).getTime() > now;
    });
  }, [vouchers]);

  const redeemablePublicVouchers = useMemo(
    () => availableVouchers.filter((v) => !v.ownerUserId),
    [availableVouchers]
  );

  const usedOrExpiredVouchers = useMemo(
    () => vouchers.filter((v) => v.status === 'USED' || v.status === 'EXPIRED' || v.status === 'CANCELLED'),
    [vouchers]
  );

  const handleTabChange = (tab) => {
    setActiveTab(tab);
    navigate(`/loyalty/${tab}`);
  };

  const handleCopyCode = async (code) => {
    try {
      if (navigator?.clipboard?.writeText) {
        await navigator.clipboard.writeText(code);
      }
      setCopiedCode(code);
      showToast(`Đã sao chép mã voucher: ${code}`, 'success', 2500);
      if (copyTimerRef.current) clearTimeout(copyTimerRef.current);
      copyTimerRef.current = setTimeout(() => setCopiedCode(null), 2000);
    } catch {
      showToast('Không thể sao chép mã voucher.', 'error', 2500);
    }
  };

  const handleRedeemVoucher = async (voucher) => {
    const rawInput = redeemPointsByVoucher[voucher.id];
    const pointsCost = Number(rawInput !== undefined ? rawInput : 100);

    if (!Number.isInteger(pointsCost) || pointsCost < 1) {
      showToast('Số điểm đổi voucher phải là số nguyên lớn hơn 0.', 'error', 3000);
      return;
    }

    if (pointsBalance < pointsCost) {
      showToast(
        `Bạn không đủ điểm (Hiện có ${pointsBalance.toLocaleString('vi-VN')} điểm, cần ${pointsCost.toLocaleString('vi-VN')} điểm).`,
        'error',
        3500
      );
      return;
    }

    setRedeemingId(voucher.id);
    try {
      const res = await loyaltyApi.redeemVoucher(voucher.id, pointsCost);
      showToast(
        `Đổi thành công voucher ${res?.code || voucher.code}! Còn lại ${Number(res?.remainingPoints ?? 0).toLocaleString('vi-VN')} điểm.`,
        'success',
        4000
      );
      await loadLoyaltyData();
      await initAuth();
      setVoucherSubTab('my-vouchers');
    } catch (err) {
      showToast(err?.message || 'Không thể đổi voucher lúc này.', 'error', 3500);
    } finally {
      setRedeemingId(null);
    }
  };

  return (
    <div className="loyalty-sec-stack">
      <div className="profile-section-card">
        <div className="profile-section-topbar">
          <div>
            <h1 className="profile-section-title">Khách hàng thân thiết AERO Loyalty</h1>
            <p className="profile-section-subtitle">
              Theo dõi điểm tích lũy, hạng thẻ thành viên, lịch sử giao dịch điểm và kho voucher thực tế.
            </p>
          </div>
          <button
            type="button"
            className="btn btn-outline loyalty-refresh-btn"
            onClick={() => loadLoyaltyData({ notifyOnError: true })}
            disabled={loading}
          >
            <RefreshCw size={15} />
            <span>Làm mới</span>
          </button>
        </div>

        <div className="profile-tab-pills">
          <button
            type="button"
            onClick={() => handleTabChange('points')}
            className={`profile-tab-pill ${activeTab === 'points' ? 'active' : ''}`}
          >
            <Sparkles size={15} />
            <span>Điểm thưởng &amp; Hạng thẻ</span>
          </button>
          <button
            type="button"
            onClick={() => handleTabChange('vouchers')}
            className={`profile-tab-pill ${activeTab === 'vouchers' ? 'active' : ''}`}
          >
            <Tag size={15} />
            <span>Kho Vouchers ({availableVouchers.length})</span>
          </button>
        </div>
      </div>

      {loading && (
        <div className="loyalty-sec-state" aria-busy="true">
          <p>Đang tải thông tin hội viên và kho voucher...</p>
        </div>
      )}

      {!loading && error && (
        <div className="loyalty-sec-state error" role="alert">
          <AlertCircle size={24} />
          <p>{error}</p>
          <button
            type="button"
            className="btn btn-primary"
            onClick={() => loadLoyaltyData({ notifyOnError: true })}
          >
            <RefreshCw size={15} />
            <span>Thử lại</span>
          </button>
        </div>
      )}

      {/* SUBTAB 1: POINTS & TIER */}
      {!loading && !error && activeTab === 'points' && (
        <div className="loyalty-sec-stack">
          <div className="loyalty-banner-gold">
            <div className="loyalty-banner-header">
              <div>
                <span className="loyalty-eyebrow">Thẻ Hội Viên AERO Loyalty</span>
                <h2 className="loyalty-tier-title">Hạng {currentTier}</h2>
                <p className="loyalty-points-line">
                  Số dư điểm hiện tại:{' '}
                  <strong>{pointsBalance.toLocaleString('vi-VN')} điểm</strong>
                </p>
              </div>

              <div className="loyalty-expiring-card">
                <span className="loyalty-updated-label">Cập nhật gần nhất</span>
                <span className="loyalty-updated-val">{formatDateTime(profile?.updatedAt)}</span>
              </div>
            </div>

            <div className="loyalty-progress-box">
              <div className="loyalty-progress-meta">
                <span>
                  {tierProgress.nextRule
                    ? `Tiến độ tới hạng ${tierProgress.nextRule.tier} (Mốc ${Number(tierProgress.nextRule.minimumPoints).toLocaleString('vi-VN')} điểm)`
                    : 'Bạn đang ở hạng thành viên cao nhất'}
                </span>
                <span>
                  {tierProgress.nextRule
                    ? `Còn thiếu ${tierProgress.pointsToNextTier.toLocaleString('vi-VN')} điểm`
                    : '100%'}
                </span>
              </div>
              <div className="loyalty-progress-track">
                <div
                  className="loyalty-progress-fill"
                  style={{ width: `${tierProgress.progressPercent}%` }}
                />
              </div>
            </div>
          </div>

          {/* Tier Rules Matrix from API */}
          <div className="profile-section-card">
            <h3 className="loyalty-card-heading">
              <Award size={18} className="loyalty-gold-icon" />
              <span>Quy tắc hạng thành viên hiện hành</span>
            </h3>
            {tierRules.length === 0 ? (
              <p className="profile-subdesc">Chưa có quy tắc hạng thành viên nào được cấu hình.</p>
            ) : (
              <div className="loyalty-benefits-grid">
                {tierRules.map((rule) => {
                  const isCurrent = String(rule.tier).toUpperCase() === currentTier;
                  return (
                    <div
                      key={rule.id || rule.tier}
                      className={`benefit-card-item ${isCurrent ? 'current-rule' : ''}`}
                    >
                      <CheckCircle2
                        size={16}
                        className="loyalty-rule-check"
                      />
                      <div>
                        <strong>
                          Hạng {rule.tier} {isCurrent ? '(Hạng hiện tại)' : ''}
                        </strong>
                        <div className="loyalty-rule-detail">
                          Điểm tối thiểu: {Number(rule.minimumPoints || 0).toLocaleString('vi-VN')} · Dặm bay:{' '}
                          {Number(rule.minimumFlightMiles || 0).toLocaleString('vi-VN')}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Points Ledger History */}
          <div className="txn-table-card">
            <div className="loyalty-table-head">
              <h3>Lịch sử biến động điểm thưởng</h3>
              <p>Sổ cái bất biến (Append-only Ledger) từ Loyalty Service</p>
            </div>

            {history.length === 0 ? (
              <div className="loyalty-empty-table">
                Chưa có giao dịch tích lũy hoặc đổi điểm nào.
              </div>
            ) : (
              <div className="txn-table-wrap">
                <table className="txn-table">
                  <thead>
                    <tr>
                      <th>Loại</th>
                      <th>Mã Booking tham chiếu</th>
                      <th>Thời gian</th>
                      <th className="loyalty-align-right">Biến động</th>
                      <th className="loyalty-align-right">Số dư sau GD</th>
                    </tr>
                  </thead>
                  <tbody>
                    {history.map((item, idx) => {
                      const typeMeta = HISTORY_TYPE_META[item.type] || {
                        label: item.type || 'KHÁC',
                        bg: '#F1F5F9',
                        color: '#475569',
                      };
                      const pts = Number(item.points || 0);
                      const isPositive = pts > 0;
                      return (
                        <tr key={`${item.timestamp || idx}-${idx}`}>
                          <td>
                            <span
                              className="loyalty-history-pill"
                              style={{ backgroundColor: typeMeta.bg, color: typeMeta.color }}
                            >
                              {typeMeta.label}
                            </span>
                          </td>
                          <td className="loyalty-mono-cell">
                            {item.referenceBookingId || '—'}
                          </td>
                          <td className="loyalty-muted-cell">{formatDateTime(item.timestamp)}</td>
                          <td className="loyalty-align-right loyalty-mono-cell">
                            <span className={isPositive ? 'pts-plus' : 'pts-minus'}>
                              {isPositive ? `+${pts.toLocaleString('vi-VN')}` : pts.toLocaleString('vi-VN')} điểm
                            </span>
                          </td>
                          <td className="loyalty-align-right loyalty-mono-cell">
                            {Number(item.balanceAfter ?? 0).toLocaleString('vi-VN')}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}

      {/* SUBTAB 2: VOUCHERS */}
      {!loading && !error && activeTab === 'vouchers' && (
        <div className="loyalty-sec-stack">
          <div className="profile-tab-pills">
            <button
              type="button"
              onClick={() => setVoucherSubTab('my-vouchers')}
              className={`profile-tab-pill ${voucherSubTab === 'my-vouchers' ? 'active' : ''}`}
            >
              Vouchers khả dụng ({availableVouchers.length})
            </button>
            <button
              type="button"
              onClick={() => setVoucherSubTab('redeem')}
              className={`profile-tab-pill ${voucherSubTab === 'redeem' ? 'active' : ''}`}
            >
              Đổi điểm lấy Voucher ({redeemablePublicVouchers.length})
            </button>
            <button
              type="button"
              onClick={() => setVoucherSubTab('used')}
              className={`profile-tab-pill ${voucherSubTab === 'used' ? 'active' : ''}`}
            >
              Đã dùng / Hết hạn ({usedOrExpiredVouchers.length})
            </button>
          </div>

          {voucherSubTab === 'my-vouchers' && (
            <>
              {availableVouchers.length === 0 ? (
                <div className="loyalty-sec-state">
                  <Tag size={24} />
                  <p>Hiện chưa có voucher khả dụng nào trong tài khoản của bạn.</p>
                </div>
              ) : (
                <div className="voucher-grid">
                  {availableVouchers.map((vch) => {
                    const isOwned = vch.ownerUserId && user?.id && vch.ownerUserId === user.id;
                    return (
                      <div key={vch.id} className="voucher-card-item">
                        <div>
                          <div className="voucher-card-toprow">
                            <span className="voucher-code-pill">{vch.code}</span>
                            <span className="status-badge success">
                              HSD: {formatDate(vch.expiresAt)}
                            </span>
                          </div>
                          <h4 className="voucher-title">{formatVoucherValue(vch)}</h4>
                          <p className="voucher-desc">
                            {isOwned ? 'Voucher thuộc sở hữu tài khoản của bạn.' : 'Voucher công khai trên hệ thống.'}
                          </p>
                        </div>

                        <div className="voucher-footer">
                          <span className="voucher-status-tag">Trạng thái: {vch.status}</span>
                          <button
                            type="button"
                            onClick={() => handleCopyCode(vch.code)}
                            className="btn btn-primary voucher-copy-btn"
                          >
                            {copiedCode === vch.code ? (
                              <>
                                <Check size={14} />
                                <span>Đã sao chép</span>
                              </>
                            ) : (
                              <>
                                <Copy size={14} />
                                <span>Sao chép mã</span>
                              </>
                            )}
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </>
          )}

          {voucherSubTab === 'redeem' && (
            <div className="loyalty-sec-stack">
              <div className="loyalty-redeem-banner">
                <div>
                  Điểm khả dụng của bạn:{' '}
                  <strong>{pointsBalance.toLocaleString('vi-VN')} điểm</strong>
                </div>
                <span>Chọn voucher công khai để đổi điểm và gắn về sở hữu riêng</span>
              </div>

              {redeemablePublicVouchers.length === 0 ? (
                <div className="loyalty-sec-state">
                  <Gift size={24} />
                  <p>Hiện không có voucher công khai nào khả dụng để đổi điểm.</p>
                </div>
              ) : (
                <div className="redeem-catalog-grid">
                  {redeemablePublicVouchers.map((vch) => {
                    const inputPoints =
                      redeemPointsByVoucher[vch.id] !== undefined
                        ? redeemPointsByVoucher[vch.id]
                        : 100;
                    const numericPoints = Number(inputPoints);
                    const canRedeem =
                      Number.isInteger(numericPoints) &&
                      numericPoints >= 1 &&
                      pointsBalance >= numericPoints;

                    return (
                      <div key={vch.id} className="redeem-card-item">
                        <div>
                          <div className="redeem-card-icon">
                            <Gift size={20} />
                          </div>
                          <div className="voucher-code-pill redeem-code-inline">{vch.code}</div>
                          <h4 className="redeem-card-title">{formatVoucherValue(vch)}</h4>
                          <p className="redeem-card-exp">Hạn dùng: {formatDate(vch.expiresAt)}</p>

                          <div className="redeem-points-field">
                            <label htmlFor={`redeem-pts-${vch.id}`}>Số điểm sử dụng để đổi:</label>
                            <input
                              id={`redeem-pts-${vch.id}`}
                              type="number"
                              min={1}
                              step={1}
                              value={inputPoints}
                              onChange={(e) =>
                                setRedeemPointsByVoucher((prev) => ({
                                  ...prev,
                                  [vch.id]: e.target.value,
                                }))
                              }
                              className="profile-input redeem-points-input"
                            />
                          </div>
                        </div>

                        <div className="redeem-card-footer">
                          <button
                            type="button"
                            onClick={() => handleRedeemVoucher(vch)}
                            disabled={!canRedeem || redeemingId === vch.id}
                            className={`btn ${canRedeem ? 'btn-primary' : 'btn-outline'} redeem-submit-btn`}
                          >
                            {redeemingId === vch.id
                              ? 'Đang đổi...'
                              : pointsBalance < numericPoints
                                ? 'Không đủ điểm'
                                : 'Đổi điểm sở hữu voucher'}
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {voucherSubTab === 'used' && (
            <div className="txn-table-card">
              {usedOrExpiredVouchers.length === 0 ? (
                <div className="loyalty-empty-table">
                  Chưa có voucher đã sử dụng hoặc hết hạn trong danh sách trả về.
                </div>
              ) : (
                <div className="txn-table-wrap">
                  <table className="txn-table">
                    <thead>
                      <tr>
                        <th>Mã Voucher</th>
                        <th>Giá trị ưu đãi</th>
                        <th>Ngày dùng / Hết hạn</th>
                        <th>Booking ID</th>
                        <th>Trạng thái</th>
                      </tr>
                    </thead>
                    <tbody>
                      {usedOrExpiredVouchers.map((uv) => (
                        <tr key={uv.id}>
                          <td className="loyalty-mono-cell">{uv.code}</td>
                          <td>{formatVoucherValue(uv)}</td>
                          <td className="loyalty-muted-cell">
                            {uv.usedAt ? formatDateTime(uv.usedAt) : formatDate(uv.expiresAt)}
                          </td>
                          <td className="loyalty-mono-cell">{uv.usedByBookingId || '—'}</td>
                          <td>
                            <span className="status-badge neutral">{uv.status}</span>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
