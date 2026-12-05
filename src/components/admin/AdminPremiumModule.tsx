import { useCallback, useEffect, useState, type FormEvent } from 'react';
import {
  CheckCircle2,
  CreditCard,
  Plus,
  ShieldCheck,
  Sparkles,
  Tag,
  Trash2,
  UserPlus,
} from 'lucide-react';
import {
  adminApi,
  type AdminPremiumOverview,
  type AdminTestSeriesItem,
} from '../../lib/adminApi.ts';
import type { CouponDiscountType, CouponScope } from '../../types/admin.ts';

export function AdminPremiumModule({
  onCatalogChanged,
  onNotify,
}: {
  onCatalogChanged: () => void;
  onNotify: (msg: string) => void;
}) {
  const [overview, setOverview] = useState<AdminPremiumOverview | null>(null);
  const [tests, setTests] = useState<AdminTestSeriesItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [activeSubTab, setActiveSubTab] = useState<'coupons' | 'entitlements' | 'orders'>('coupons');

  // All-Access Pass state
  const [passName, setPassName] = useState('');
  const [passTagline, setPassTagline] = useState('');
  const [passPrice, setPassPrice] = useState(299);
  const [passMrp, setPassMrp] = useState(999);
  const [passValidityDays, setPassValidityDays] = useState('365');
  const [passActive, setPassActive] = useState(true);
  const [savingPass, setSavingPass] = useState(false);

  // Create Coupon form state
  const [couponCode, setCouponCode] = useState('');
  const [couponDesc, setCouponDesc] = useState('');
  const [discountType, setDiscountType] = useState<CouponDiscountType>('percent');
  const [discountValue, setDiscountValue] = useState(100);
  const [couponScope, setCouponScope] = useState<CouponScope>('any');
  const [maxUses, setMaxUses] = useState('500');
  const [perUserLimit, setPerUserLimit] = useState('1');
  const [expiresAt, setExpiresAt] = useState('');
  const [creatingCoupon, setCreatingCoupon] = useState(false);

  // Manual Grant form state
  const [grantEmail, setGrantEmail] = useState('');
  const [grantScope, setGrantScope] = useState<'single_test' | 'all_access'>('single_test');
  const [grantExamId, setGrantExamId] = useState('');
  const [granting, setGranting] = useState(false);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [ov, ts] = await Promise.all([
        adminApi.getPremiumOverview(),
        adminApi.listTestSeries(),
      ]);
      setOverview(ov);
      setTests(ts.tests);

      setPassName(ov.pass_config.name);
      setPassTagline(ov.pass_config.tagline);
      setPassPrice(ov.pass_config.price_inr);
      setPassMrp(ov.pass_config.mrp_inr);
      setPassValidityDays(
        ov.pass_config.validity_days !== null ? String(ov.pass_config.validity_days) : ''
      );
      setPassActive(ov.pass_config.is_active);

      const firstPaid = ts.tests.find((t) => t.meta.is_paid) ?? ts.tests[0];
      if (firstPaid && !grantExamId) {
        setGrantExamId(firstPaid.exam_id);
      }
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Unable to load monetization overview.');
    } finally {
      setLoading(false);
    }
  }, [grantExamId, onNotify]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  async function handleSavePassConfig(e: FormEvent) {
    e.preventDefault();
    setSavingPass(true);
    try {
      await adminApi.updatePassConfig({
        name: passName.trim(),
        tagline: passTagline.trim(),
        price_inr: Number(passPrice),
        mrp_inr: Number(passMrp),
        validity_days: passValidityDays.trim() ? Number(passValidityDays) : null,
        is_active: passActive,
      });
      onNotify('All-Access Pass pricing updated');
      onCatalogChanged();
      await loadData();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Unable to save pass pricing.');
    } finally {
      setSavingPass(false);
    }
  }

  async function handleCreateCoupon(e: FormEvent) {
    e.preventDefault();
    setCreatingCoupon(true);
    try {
      await adminApi.createCoupon({
        code: couponCode.trim().toUpperCase(),
        description: couponDesc.trim(),
        discount_type: discountType,
        discount_value: Number(discountValue),
        scope: couponScope,
        max_uses: maxUses.trim() ? Number(maxUses) : null,
        per_user_limit: Math.max(1, Number(perUserLimit) || 1),
        expires_at: expiresAt ? new Date(expiresAt).toISOString() : null,
        is_active: true,
      });
      setCouponCode('');
      setCouponDesc('');
      onNotify('Coupon code created');
      await loadData();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Unable to create coupon.');
    } finally {
      setCreatingCoupon(false);
    }
  }

  async function handleToggleCoupon(couponId: string, currentActive: boolean) {
    try {
      await adminApi.updateCoupon(couponId, { is_active: !currentActive });
      onNotify(!currentActive ? 'Coupon activated' : 'Coupon paused');
      await loadData();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Unable to update coupon.');
    }
  }

  async function handleDeleteCoupon(couponId: string, code: string) {
    try {
      await adminApi.deleteCoupon(couponId);
      onNotify(`Deleted coupon ${code}`);
      await loadData();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Unable to delete coupon.');
    }
  }

  async function handleGrantEntitlement(e: FormEvent) {
    e.preventDefault();
    setGranting(true);
    try {
      await adminApi.grantEntitlement({
        email: grantEmail.trim(),
        scope: grantScope,
        exam_id: grantScope === 'single_test' ? grantExamId : null,
      });
      setGrantEmail('');
      onNotify('Access granted to student');
      await loadData();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Unable to grant access.');
    } finally {
      setGranting(false);
    }
  }

  async function handleRevokeEntitlement(id: string) {
    try {
      await adminApi.revokeEntitlement(id);
      onNotify('Student access revoked');
      await loadData();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Unable to revoke access.');
    }
  }

  if (loading && !overview) {
    return (
      <div className="rounded-xl border border-[#E5E7EB] bg-white p-8 text-center text-xs text-[#5F6368]">
        Loading coupons, pricing, and payment gateway status…
      </div>
    );
  }

  if (!overview) {
    return (
      <div className="rounded-xl border border-[#FECACA] bg-white p-6 text-xs text-[#B91C1C]">
        Unable to load monetization controls.
      </div>
    );
  }

  const paidOrdersCount = overview.orders.filter((o) => o.status === 'paid').length;
  const totalRevenueInr = Math.round(
    overview.orders
      .filter((o) => o.status === 'paid')
      .reduce((sum, o) => sum + o.final_amount_paise, 0) / 100
  );
  const activeEntitlementsCount = overview.entitlements.filter((e) => !e.is_revoked).length;
  const paidTestsCount = tests.filter((t) => t.meta.is_paid).length;

  return (
    <div className="space-y-6">
      {/* Top Gateway & Revenue KPIs */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-xl border border-[#E5E7EB] bg-white p-5">
          <div className="flex items-center justify-between text-xs font-medium text-[#5F6368]">
            <span>Cashfree Gateway</span>
            <CreditCard className="h-4 w-4 text-[#8A1C7C]" />
          </div>
          <div className="mt-2 text-base font-bold text-[#1A1D3D]">
            {overview.payments_configured ? 'Live Ready' : 'Keys Pending'}
          </div>
          <div className="mt-1 text-xs text-[#5F6368]">
            {overview.payments_configured
              ? 'Server Cashfree API & webhook verification active'
              : 'Add CASHFREE_APP_ID & CASHFREE_SECRET_KEY in env'}
          </div>
        </div>

        <div className="rounded-xl border border-[#E5E7EB] bg-white p-5">
          <div className="flex items-center justify-between text-xs font-medium text-[#5F6368]">
            <span>Paid Mock Tests</span>
            <ShieldCheck className="h-4 w-4 text-[#8A1C7C]" />
          </div>
          <div className="mt-2 text-2xl font-bold text-[#1A1D3D] tabular-nums">{paidTestsCount}</div>
          <div className="mt-1 text-xs text-[#5F6368] tabular-nums">
            {tests.length - paidTestsCount} free mock(s) active
          </div>
        </div>

        <div className="rounded-xl border border-[#E5E7EB] bg-white p-5">
          <div className="flex items-center justify-between text-xs font-medium text-[#5F6368]">
            <span>Active Unlocks</span>
            <CheckCircle2 className="h-4 w-4 text-[#15803D]" />
          </div>
          <div className="mt-2 text-2xl font-bold text-[#1A1D3D] tabular-nums">
            {activeEntitlementsCount}
          </div>
          <div className="mt-1 text-xs text-[#5F6368] tabular-nums">
            {overview.redemptions.length} coupon redemptions
          </div>
        </div>

        <div className="rounded-xl border border-[#E5E7EB] bg-white p-5">
          <div className="flex items-center justify-between text-xs font-medium text-[#5F6368]">
            <span>Collected Revenue</span>
            <Sparkles className="h-4 w-4 text-[#8A1C7C]" />
          </div>
          <div className="mt-2 text-2xl font-bold text-[#1A1D3D] tabular-nums">
            ₹{totalRevenueInr}
          </div>
          <div className="mt-1 text-xs text-[#5F6368] tabular-nums">
            across {paidOrdersCount} completed order(s)
          </div>
        </div>
      </div>

      {/* All-Access Pass Pricing Card */}
      <form
        onSubmit={(e) => void handleSavePassConfig(e)}
        className="rounded-xl border border-[#E5E7EB] bg-white p-6 space-y-4"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-base font-semibold text-[#1A1D3D]">All-Access Pass Pricing</h2>
            <p className="text-xs text-[#5F6368]">
              Students can unlock all paid Physical Education mock tests together with one pass.
            </p>
          </div>
          <label className="inline-flex items-center gap-2 text-xs font-semibold text-[#1A1D3D] cursor-pointer">
            <input
              type="checkbox"
              checked={passActive}
              onChange={(e) => setPassActive(e.target.checked)}
            />
            Pass Enabled
          </label>
        </div>

        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
          <label className="block text-xs font-semibold text-slate-700 lg:col-span-2">
            Pass Name
            <input
              type="text"
              required
              value={passName}
              onChange={(e) => setPassName(e.target.value)}
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs"
            />
          </label>
          <label className="block text-xs font-semibold text-slate-700">
            Selling Price (₹)
            <input
              type="number"
              min={1}
              required
              value={passPrice}
              onChange={(e) => setPassPrice(Number(e.target.value))}
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs tabular-nums"
            />
          </label>
          <label className="block text-xs font-semibold text-slate-700">
            MRP (₹)
            <input
              type="number"
              min={1}
              required
              value={passMrp}
              onChange={(e) => setPassMrp(Number(e.target.value))}
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs tabular-nums"
            />
          </label>
          <label className="block text-xs font-semibold text-slate-700">
            Validity (Days)
            <input
              type="number"
              min={1}
              placeholder="Lifetime"
              value={passValidityDays}
              onChange={(e) => setPassValidityDays(e.target.value)}
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs tabular-nums"
            />
          </label>
        </div>

        <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
          <label className="block flex-1 text-xs font-semibold text-slate-700">
            Tagline Shown on Checkout Card
            <input
              type="text"
              value={passTagline}
              onChange={(e) => setPassTagline(e.target.value)}
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs"
            />
          </label>
          <button
            type="submit"
            disabled={savingPass}
            className="rounded-lg bg-[#8A1C7C] px-4 py-2 text-xs font-semibold text-white hover:bg-[#6E1463] disabled:opacity-50 whitespace-nowrap shrink-0 cursor-pointer"
          >
            {savingPass ? 'Saving…' : 'Save Pass Config'}
          </button>
        </div>
      </form>

      {/* Sub-tabs for Coupons / Entitlements / Orders */}
      <div className="inline-flex flex-wrap items-center gap-1 rounded-lg border border-[#E5E7EB] bg-white p-1">
        {(
          [
            { id: 'coupons', label: `Coupon Codes (${overview.coupons.length})` },
            { id: 'entitlements', label: `Student Unlocks (${activeEntitlementsCount})` },
            { id: 'orders', label: `Orders & Redemptions (${overview.orders.length})` },
          ] as const
        ).map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setActiveSubTab(tab.id)}
            className={`rounded-md px-3.5 py-1.5 text-xs font-semibold whitespace-nowrap shrink-0 transition cursor-pointer ${
              activeSubTab === tab.id
                ? 'bg-[#FDF2FA] text-[#8A1C7C]'
                : 'text-[#5F6368] hover:text-[#1A1D3D]'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* Sub-Tab 1: Coupons */}
      {activeSubTab === 'coupons' && (
        <div className="space-y-4">
          <form
            onSubmit={(e) => void handleCreateCoupon(e)}
            className="rounded-xl border border-[#E5E7EB] bg-white p-6 space-y-4"
          >
            <div className="flex items-center gap-2">
              <Tag className="h-4 w-4 text-[#8A1C7C]" />
              <h3 className="text-sm font-semibold text-[#1A1D3D]">Create New Coupon Code</h3>
            </div>

            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <label className="block text-xs font-semibold text-slate-700">
                Coupon Code
                <input
                  type="text"
                  required
                  value={couponCode}
                  onChange={(e) => setCouponCode(e.target.value.toUpperCase())}
                  placeholder="e.g. LAUNCH100"
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs font-semibold uppercase"
                />
              </label>
              <label className="block text-xs font-semibold text-slate-700">
                Discount Type
                <select
                  value={discountType}
                  onChange={(e) => setDiscountType(e.target.value as CouponDiscountType)}
                  className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs"
                >
                  <option value="percent">Percentage (%)</option>
                  <option value="flat">Flat INR (₹)</option>
                </select>
              </label>
              <label className="block text-xs font-semibold text-slate-700">
                Discount Value ({discountType === 'percent' ? '%' : '₹'})
                <input
                  type="number"
                  min={1}
                  max={discountType === 'percent' ? 100 : 100000}
                  required
                  value={discountValue}
                  onChange={(e) => setDiscountValue(Number(e.target.value))}
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs tabular-nums"
                />
              </label>
              <label className="block text-xs font-semibold text-slate-700">
                Applicable Scope
                <select
                  value={couponScope}
                  onChange={(e) => setCouponScope(e.target.value as CouponScope)}
                  className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs"
                >
                  <option value="any">Any (Single Test or Pass)</option>
                  <option value="single_test">Single Test Only</option>
                  <option value="all_access">All-Access Pass Only</option>
                </select>
              </label>
            </div>

            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <label className="block text-xs font-semibold text-slate-700">
                Description
                <input
                  type="text"
                  value={couponDesc}
                  onChange={(e) => setCouponDesc(e.target.value)}
                  placeholder="Optional promo description"
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs"
                />
              </label>
              <label className="block text-xs font-semibold text-slate-700">
                Max Global Uses
                <input
                  type="number"
                  min={1}
                  placeholder="Unlimited"
                  value={maxUses}
                  onChange={(e) => setMaxUses(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs tabular-nums"
                />
              </label>
              <label className="block text-xs font-semibold text-slate-700">
                Per-Student Limit
                <input
                  type="number"
                  min={1}
                  required
                  value={perUserLimit}
                  onChange={(e) => setPerUserLimit(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs tabular-nums"
                />
              </label>
              <label className="block text-xs font-semibold text-slate-700">
                Expiry Date (Optional)
                <input
                  type="date"
                  value={expiresAt}
                  onChange={(e) => setExpiresAt(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs"
                />
              </label>
            </div>

            <div className="flex justify-end">
              <button
                type="submit"
                disabled={creatingCoupon}
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#8A1C7C] px-4 py-2 text-xs font-semibold text-white hover:bg-[#6E1463] disabled:opacity-50 cursor-pointer"
              >
                <Plus className="h-3.5 w-3.5" />
                {creatingCoupon ? 'Creating…' : 'Create Coupon'}
              </button>
            </div>
          </form>

          <div className="panel recent-panel" style={{ marginBottom: 0 }}>
            <div className="table-wrap">
              <table className="pe-table">
                <thead>
                  <tr>
                    <th>CODE</th>
                    <th>DISCOUNT</th>
                    <th>SCOPE</th>
                    <th>USAGE</th>
                    <th>PER USER</th>
                    <th>STATUS</th>
                    <th>ACTIONS</th>
                  </tr>
                </thead>
                <tbody>
                  {overview.coupons.length === 0 ? (
                    <tr>
                      <td colSpan={7} style={{ textAlign: 'center', padding: 24 }}>
                        No coupons configured yet.
                      </td>
                    </tr>
                  ) : (
                    overview.coupons.map((c) => (
                      <tr key={c.coupon_id}>
                        <td>
                          <strong>{c.code}</strong>
                          <small>{c.description || 'Promotional coupon'}</small>
                        </td>
                        <td className="tabular-nums">
                          {c.discount_type === 'percent'
                            ? `${c.discount_value}% OFF`
                            : `₹${c.discount_value} OFF`}
                        </td>
                        <td>{c.scope.replace('_', ' ')}</td>
                        <td className="tabular-nums">
                          {c.used_count} / {c.max_uses ?? '∞'}
                        </td>
                        <td className="tabular-nums">{c.per_user_limit}</td>
                        <td>
                          <span className={`status ${c.is_active ? 'complete' : 'draft'}`}>
                            {c.is_active ? 'Active' : 'Paused'}
                          </span>
                        </td>
                        <td>
                          <div style={{ display: 'flex', gap: 6 }}>
                            <button
                              type="button"
                              className="small-outline"
                              onClick={() => void handleToggleCoupon(c.coupon_id, c.is_active)}
                            >
                              {c.is_active ? 'Pause' : 'Activate'}
                            </button>
                            <button
                              type="button"
                              className="small-outline"
                              style={{ color: '#b91c1c', borderColor: '#fecaca' }}
                              onClick={() => void handleDeleteCoupon(c.coupon_id, c.code)}
                              aria-label={`Delete ${c.code}`}
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* Sub-Tab 2: Manual Grant & Student Entitlements */}
      {activeSubTab === 'entitlements' && (
        <div className="space-y-4">
          <form
            onSubmit={(e) => void handleGrantEntitlement(e)}
            className="rounded-xl border border-[#E5E7EB] bg-white p-6 space-y-4"
          >
            <div className="flex items-center gap-2">
              <UserPlus className="h-4 w-4 text-[#8A1C7C]" />
              <h3 className="text-sm font-semibold text-[#1A1D3D]">
                Manually Grant Test or Pass Access
              </h3>
            </div>

            <div className="grid gap-3 sm:grid-cols-3">
              <label className="block text-xs font-semibold text-slate-700">
                Registered Student Email
                <input
                  type="email"
                  required
                  value={grantEmail}
                  onChange={(e) => setGrantEmail(e.target.value)}
                  placeholder="student@example.com"
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs"
                />
              </label>
              <label className="block text-xs font-semibold text-slate-700">
                Access Scope
                <select
                  value={grantScope}
                  onChange={(e) =>
                    setGrantScope(e.target.value === 'all_access' ? 'all_access' : 'single_test')
                  }
                  className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs"
                >
                  <option value="single_test">Single Paid Mock Test</option>
                  <option value="all_access">All-Access Pass (All Paid Tests)</option>
                </select>
              </label>
              {grantScope === 'single_test' && (
                <label className="block text-xs font-semibold text-slate-700">
                  Mock Test
                  <select
                    value={grantExamId}
                    onChange={(e) => setGrantExamId(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs"
                  >
                    {tests.map((t) => (
                      <option key={t.exam_id} value={t.exam_id}>
                        {t.exam_name}
                      </option>
                    ))}
                  </select>
                </label>
              )}
            </div>

            <div className="flex justify-end">
              <button
                type="submit"
                disabled={granting}
                className="rounded-lg bg-[#8A1C7C] px-4 py-2 text-xs font-semibold text-white hover:bg-[#6E1463] disabled:opacity-50 cursor-pointer"
              >
                {granting ? 'Granting…' : 'Grant Access'}
              </button>
            </div>
          </form>

          <div className="panel recent-panel" style={{ marginBottom: 0 }}>
            <div className="table-wrap">
              <table className="pe-table">
                <thead>
                  <tr>
                    <th>STUDENT</th>
                    <th>SCOPE / TEST</th>
                    <th>SOURCE</th>
                    <th>COUPON</th>
                    <th>GRANTED AT</th>
                    <th>STATUS</th>
                    <th>ACTION</th>
                  </tr>
                </thead>
                <tbody>
                  {overview.entitlements.length === 0 ? (
                    <tr>
                      <td colSpan={7} style={{ textAlign: 'center', padding: 24 }}>
                        No student entitlements recorded yet.
                      </td>
                    </tr>
                  ) : (
                    overview.entitlements.map((ent) => (
                      <tr key={ent.entitlement_id}>
                        <td>
                          <strong>{ent.user_name || 'Student'}</strong>
                          <small>{ent.user_email || ent.user_id}</small>
                        </td>
                        <td>
                          {ent.scope === 'all_access'
                            ? 'All-Access Pass'
                            : ent.exam_name || ent.exam_id || 'Single Mock'}
                        </td>
                        <td>{ent.source.replace('_', ' ')}</td>
                        <td>{ent.coupon_code || '—'}</td>
                        <td className="tabular-nums">
                          {new Date(ent.granted_at).toLocaleDateString()}
                        </td>
                        <td>
                          <span className={`status ${ent.is_revoked ? 'draft' : 'complete'}`}>
                            {ent.is_revoked ? 'Revoked' : 'Active'}
                          </span>
                        </td>
                        <td>
                          {!ent.is_revoked && (
                            <button
                              type="button"
                              className="small-outline"
                              style={{ color: '#b91c1c', borderColor: '#fecaca' }}
                              onClick={() => void handleRevokeEntitlement(ent.entitlement_id)}
                            >
                              Revoke
                            </button>
                          )}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* Sub-Tab 3: Payment Orders */}
      {activeSubTab === 'orders' && (
        <div className="panel recent-panel" style={{ marginBottom: 0 }}>
          <div className="table-wrap">
            <table className="pe-table">
              <thead>
                <tr>
                  <th>STUDENT</th>
                  <th>ITEM</th>
                  <th>GATEWAY</th>
                  <th>COUPON</th>
                  <th>FINAL (₹)</th>
                  <th>STATUS</th>
                  <th>DATE</th>
                </tr>
              </thead>
              <tbody>
                {overview.orders.length === 0 ? (
                  <tr>
                    <td colSpan={7} style={{ textAlign: 'center', padding: 24 }}>
                      No payment orders or coupon redemptions yet.
                    </td>
                  </tr>
                ) : (
                  overview.orders.map((ord) => (
                    <tr key={ord.order_id}>
                      <td>
                        <strong>{ord.user_name || 'Student'}</strong>
                        <small>{ord.user_email}</small>
                      </td>
                      <td>
                        {ord.scope === 'all_access'
                          ? 'All-Access Pass'
                          : ord.exam_name || ord.exam_id}
                      </td>
                      <td>{ord.gateway}</td>
                      <td>{ord.coupon_code || '—'}</td>
                      <td className="tabular-nums font-semibold">
                        ₹{Math.round(ord.final_amount_paise / 100)}
                      </td>
                      <td>
                        <span className={`status ${ord.status === 'paid' ? 'complete' : 'draft'}`}>
                          {ord.status}
                        </span>
                      </td>
                      <td className="tabular-nums">
                        {new Date(ord.created_at).toLocaleDateString()}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
