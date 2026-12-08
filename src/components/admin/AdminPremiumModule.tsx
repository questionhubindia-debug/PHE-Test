import { useCallback, useEffect, useState, type FormEvent } from 'react';
import {
  Check,
  CheckCircle2,
  Coins,
  Copy,
  CreditCard,
  Database,
  Gift,
  IndianRupee,
  Plus,
  RefreshCw,
  RotateCcw,
  Save,
  Search,
  ShieldCheck,
  Sparkles,
  Tag,
  Trash2,
  UserPlus,
} from 'lucide-react';
import {
  adminApi,
  type AdminCategoryItem,
  type AdminPremiumOverview,
  type AdminReferralOverviewPayload,
  type AdminTestSeriesItem,
} from '../../lib/adminApi.ts';
import type {
  AdminStudentRecord,
  CouponDiscountType,
  CouponScope,
  UserEntitlementRecord,
} from '../../types/admin.ts';

interface RowPriceDraft {
  is_paid: boolean;
  price_inr: number;
  mrp_inr: number;
  included_in_pass: boolean;
}

export function AdminPremiumModule({
  onCatalogChanged,
  onNotify,
  initialSubTab = 'subscriptions',
}: {
  onCatalogChanged: () => void;
  onNotify: (msg: string) => void;
  initialSubTab?: 'subscriptions' | 'pricing' | 'coupons' | 'orders' | 'referrals';
}) {
  const [overview, setOverview] = useState<AdminPremiumOverview | null>(null);
  const [tests, setTests] = useState<AdminTestSeriesItem[]>([]);
  const [students, setStudents] = useState<AdminStudentRecord[]>([]);
  const [categories, setCategories] = useState<AdminCategoryItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [activeSubTab, setActiveSubTab] = useState<
    'subscriptions' | 'pricing' | 'coupons' | 'orders' | 'referrals'
  >(initialSubTab);

  useEffect(() => {
    setActiveSubTab(initialSubTab);
  }, [initialSubTab]);

  // Refer & Earn Coins Admin state
  const [referralOverview, setReferralOverview] = useState<AdminReferralOverviewPayload | null>(null);
  const [refEnabled, setRefEnabled] = useState(true);
  const [refSignupReward, setRefSignupReward] = useState(10);
  const [refWelcomeBonus, setRefWelcomeBonus] = useState(10);
  const [refUpTgtBonus, setRefUpTgtBonus] = useState(80);
  const [refAllExamBonus, setRefAllExamBonus] = useState(125);
  const [refSingleTestBonus, setRefSingleTestBonus] = useState(5);
  const [refMaxSignupCap, setRefMaxSignupCap] = useState(100);
  const [refAllowPartial, setRefAllowPartial] = useState(true);
  const [savingRefConfig, setSavingRefConfig] = useState(false);

  const [adjustStudentId, setAdjustStudentId] = useState('');
  const [adjustDelta, setAdjustDelta] = useState('50');
  const [adjustReason, setAdjustReason] = useState('');
  const [adjustingCoins, setAdjustingCoins] = useState(false);
  const [walletSearchQuery, setWalletSearchQuery] = useState('');
  const [syncingWallets, setSyncingWallets] = useState(false);
  const [copiedWalletCode, setCopiedWalletCode] = useState<string | null>(null);

  // All-Access Pass state
  const [passName, setPassName] = useState('');
  const [passTagline, setPassTagline] = useState('');
  const [passPrice, setPassPrice] = useState(279);
  const [passMrp, setPassMrp] = useState(999);
  const [passValidityDays, setPassValidityDays] = useState('365');
  const [passActive, setPassActive] = useState(true);
  const [savingPass, setSavingPass] = useState(false);

  // Bulk & Per-Test Pricing state
  const [bulkScope, setBulkScope] = useState<'all_paid' | 'all_tests' | 'category'>('all_paid');
  const [bulkCategoryId, setBulkCategoryId] = useState('');
  const [bulkMode, setBulkMode] = useState<'paid' | 'free'>('paid');
  const [bulkPrice, setBulkPrice] = useState(21);
  const [bulkMrp, setBulkMrp] = useState(149);
  const [bulkIncludedInPass, setBulkIncludedInPass] = useState(true);
  const [applyingBulkPrice, setApplyingBulkPrice] = useState(false);

  const [pricingSearch, setPricingSearch] = useState('');
  const [pricingCategoryFilter, setPricingCategoryFilter] = useState('all');
  const [rowDrafts, setRowDrafts] = useState<Record<string, RowPriceDraft>>({});
  const [savingRowId, setSavingRowId] = useState<string | null>(null);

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

  // User Subscriptions Grant & Filter state
  const [selectedStudentId, setSelectedStudentId] = useState('');
  const [grantEmail, setGrantEmail] = useState('');
  const [grantScope, setGrantScope] = useState<'all_access' | 'single_test'>('all_access');
  const [selectedGrantExamIds, setSelectedGrantExamIds] = useState<Set<string>>(new Set());
  const [grantExamSearch, setGrantExamSearch] = useState('');
  const [grantValidityPreset, setGrantValidityPreset] = useState<'lifetime' | '30' | '90' | '180' | '365' | 'custom'>('365');
  const [grantCustomDays, setGrantCustomDays] = useState('60');
  const [granting, setGranting] = useState(false);

  const [subSearch, setSubSearch] = useState('');
  const [subStatusFilter, setSubStatusFilter] = useState<'all' | 'active' | 'revoked'>('all');
  const [subScopeFilter, setSubScopeFilter] = useState<'all' | 'all_access' | 'single_test'>('all');
  const [updatingEntId, setUpdatingEntId] = useState<string | null>(null);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [ov, ts, st, cats, refOv] = await Promise.all([
        adminApi.getPremiumOverview(),
        adminApi.listTestSeries(),
        adminApi.listStudents(),
        adminApi.listCategories(),
        adminApi.getReferralOverview().catch(() => null),
      ]);
      setOverview(ov);
      setTests(ts.tests);
      setStudents(st.students.filter((s) => s.role === 'student'));
      setCategories(cats.categories);
      if (refOv) {
        setReferralOverview(refOv);
        setRefEnabled(refOv.config.is_enabled);
        setRefSignupReward(refOv.config.signup_reward_coins);
        setRefWelcomeBonus(refOv.config.welcome_bonus_coins);
        setRefUpTgtBonus(refOv.config.up_tgt_purchase_bonus_coins);
        setRefAllExamBonus(refOv.config.all_exam_purchase_bonus_coins);
        setRefSingleTestBonus(refOv.config.single_test_purchase_bonus_coins);
        setRefMaxSignupCap(refOv.config.max_signup_coins_cap);
        setRefAllowPartial(refOv.config.allow_partial_coin_discount);
      }
      if (!bulkCategoryId && cats.categories[0]) {
        setBulkCategoryId(cats.categories[0].category_id);
      }

      const drafts: Record<string, RowPriceDraft> = {};
      for (const t of ts.tests) {
        drafts[t.exam_id] = {
          is_paid: Boolean(t.meta.is_paid),
          price_inr: Number(t.meta.price_inr ?? 1) || 1,
          mrp_inr: Number(t.meta.mrp_inr ?? 99) || 99,
          included_in_pass: t.meta.included_in_pass !== false,
        };
      }
      setRowDrafts(drafts);

      setPassName(ov.pass_config.name);
      setPassTagline(ov.pass_config.tagline);
      setPassPrice(ov.pass_config.price_inr);
      setPassMrp(ov.pass_config.mrp_inr);
      setPassValidityDays(
        ov.pass_config.validity_days !== null ? String(ov.pass_config.validity_days) : ''
      );
      setPassActive(ov.pass_config.is_active);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Unable to load subscriptions & pricing.');
    } finally {
      setLoading(false);
    }
  }, [bulkCategoryId, onNotify]);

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
      onNotify('All-Access Course / Batch Pass pricing updated');
      onCatalogChanged();
      await loadData();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Unable to save pass pricing.');
    } finally {
      setSavingPass(false);
    }
  }

  async function handleBulkPricingApply(e: FormEvent) {
    e.preventDefault();
    const targetExams = tests.filter((t) => {
      if (bulkScope === 'all_paid') return Boolean(t.meta.is_paid);
      if (bulkScope === 'category') return t.category_id === bulkCategoryId;
      return true;
    });
    if (targetExams.length === 0) {
      onNotify('No mock tests match the selected bulk pricing target.');
      return;
    }
    setApplyingBulkPrice(true);
    try {
      const res = await adminApi.bulkUpdateTestSeries({
        exam_ids: targetExams.map((t) => t.exam_id),
        is_paid: bulkMode === 'paid',
        price_inr: bulkMode === 'paid' ? Math.max(1, Math.round(Number(bulkPrice))) : 0,
        mrp_inr: bulkMode === 'paid' ? Math.max(1, Math.round(Number(bulkMrp))) : 0,
        included_in_pass: bulkMode === 'paid' ? bulkIncludedInPass : false,
      });
      onNotify(
        bulkMode === 'paid'
          ? `Updated ${res.updated_count} test(s) to ₹${bulkPrice} (MRP ₹${bulkMrp})`
          : `Set ${res.updated_count} test(s) to Free`
      );
      onCatalogChanged();
      await loadData();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Bulk pricing update failed.');
    } finally {
      setApplyingBulkPrice(false);
    }
  }

  async function handleSaveRowPrice(test: AdminTestSeriesItem) {
    const draft = rowDrafts[test.exam_id];
    if (!draft) return;
    setSavingRowId(test.exam_id);
    try {
      await adminApi.updateTestSeries(test.exam_id, {
        is_paid: draft.is_paid,
        is_free_mock: !draft.is_paid,
        price_inr: draft.is_paid ? Math.max(1, Math.round(Number(draft.price_inr))) : 0,
        mrp_inr: draft.is_paid ? Math.max(1, Math.round(Number(draft.mrp_inr))) : 0,
        included_in_pass: draft.included_in_pass,
      });
      onNotify(`Saved pricing for "${test.exam_name}"`);
      onCatalogChanged();
      await loadData();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Unable to save test price.');
    } finally {
      setSavingRowId(null);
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
    const chosenStudent = students.find((s) => s.user_id === selectedStudentId);
    const emailToUse = (grantEmail.trim() || chosenStudent?.email || '').trim();
    if (!chosenStudent && !emailToUse) {
      onNotify('Select a registered student or enter their email address.');
      return;
    }
    if (grantScope === 'single_test' && selectedGrantExamIds.size === 0) {
      onNotify('Select at least one mock test to grant.');
      return;
    }

    let validityDays: number | null = null;
    if (grantValidityPreset === 'lifetime') {
      validityDays = null;
    } else if (grantValidityPreset === 'custom') {
      const parsed = Math.round(Number(grantCustomDays));
      if (!Number.isFinite(parsed) || parsed < 1) {
        onNotify('Enter a valid number of days.');
        return;
      }
      validityDays = parsed;
    } else {
      validityDays = Number(grantValidityPreset);
    }

    setGranting(true);
    try {
      const res = await adminApi.grantEntitlement({
        user_id: chosenStudent?.user_id,
        email: emailToUse || undefined,
        scope: grantScope,
        exam_ids: grantScope === 'single_test' ? Array.from(selectedGrantExamIds) : undefined,
        validity_days: validityDays,
      });
      const count = res.entitlements?.length ?? 1;
      setGrantEmail('');
      setSelectedStudentId('');
      setSelectedGrantExamIds(new Set());
      onNotify(
        grantScope === 'all_access'
          ? 'All-Access Batch Pass granted to student'
          : `Granted ${count} mock test subscription(s)`
      );
      await loadData();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Unable to grant subscription.');
    } finally {
      setGranting(false);
    }
  }

  async function handleUpdateSubscription(
    ent: UserEntitlementRecord,
    patch: { validity_days?: number | null; is_revoked?: boolean },
    label: string
  ) {
    setUpdatingEntId(ent.entitlement_id);
    try {
      await adminApi.updateEntitlement(ent.entitlement_id, patch);
      onNotify(label);
      await loadData();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Unable to update subscription.');
    } finally {
      setUpdatingEntId(null);
    }
  }

  async function handleSaveReferralConfig(e: FormEvent) {
    e.preventDefault();
    setSavingRefConfig(true);
    try {
      await adminApi.updateReferralConfig({
        is_enabled: refEnabled,
        signup_reward_coins: Math.max(0, Math.round(Number(refSignupReward) || 0)),
        welcome_bonus_coins: Math.max(0, Math.round(Number(refWelcomeBonus) || 0)),
        up_tgt_purchase_bonus_coins: Math.max(0, Math.round(Number(refUpTgtBonus) || 0)),
        all_exam_purchase_bonus_coins: Math.max(0, Math.round(Number(refAllExamBonus) || 0)),
        single_test_purchase_bonus_coins: Math.max(0, Math.round(Number(refSingleTestBonus) || 0)),
        max_signup_coins_cap: Math.max(0, Math.round(Number(refMaxSignupCap) || 0)),
        allow_partial_coin_discount: refAllowPartial,
      });
      onNotify('Refer & Earn Coins settings updated');
      await loadData();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Unable to save Refer & Earn settings.');
    } finally {
      setSavingRefConfig(false);
    }
  }

  async function handleAdjustStudentCoins(e: FormEvent) {
    e.preventDefault();
    const target = students.find((s) => s.user_id === adjustStudentId);
    if (!target) {
      onNotify('Select a registered student first.');
      return;
    }
    const delta = Math.round(Number(adjustDelta));
    if (!Number.isFinite(delta) || delta === 0) {
      onNotify('Enter a non-zero coin adjustment (positive to credit, negative to deduct).');
      return;
    }
    setAdjustingCoins(true);
    try {
      const res = await adminApi.adjustStudentCoins({
        user_id: target.user_id,
        email: target.email,
        delta,
        reason: adjustReason.trim() || 'Admin manual adjustment',
      });
      setAdjustReason('');
      onNotify(
        `${delta > 0 ? 'Credited' : 'Deducted'} ${Math.abs(delta)} Coins for ${target.full_name} (New balance: ${res.wallet.balance})`
      );
      await loadData();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Unable to adjust student coins.');
    } finally {
      setAdjustingCoins(false);
    }
  }

  async function handleSyncAllWallets() {
    setSyncingWallets(true);
    try {
      const res = await adminApi.syncAllReferralWallets();
      onNotify(
        `Synced ${res.total_wallets} Referral ID wallets (${res.newly_provisioned} newly assigned)`
      );
      await loadData();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Unable to sync referral IDs.');
    } finally {
      setSyncingWallets(false);
    }
  }

  function handleCopyAdminCode(code: string) {
    void navigator.clipboard?.writeText(code);
    setCopiedWalletCode(code);
    onNotify(`Copied Referral ID ${code}`);
    window.setTimeout(() => setCopiedWalletCode(null), 2000);
  }

  if (loading && !overview) {
    return (
      <div className="rounded-xl border border-[#E5E7EB] bg-white p-8 text-center text-xs text-[#5F6368]">
        Loading user subscriptions, pricing, and payment gateway status…
      </div>
    );
  }

  if (!overview) {
    return (
      <div className="rounded-xl border border-[#FECACA] bg-white p-6 text-xs text-[#B91C1C]">
        Unable to load subscription and pricing controls.
      </div>
    );
  }

  const nowMs = Date.now();
  const isEntExpired = (e: UserEntitlementRecord) =>
    Boolean(e.expires_at && !Number.isNaN(Date.parse(e.expires_at)) && Date.parse(e.expires_at) < nowMs);
  const activeEntitlementsCount = overview.entitlements.filter(
    (e) => !e.is_revoked && !isEntExpired(e)
  ).length;
  const paidOrdersCount = overview.orders.filter((o) => o.status === 'paid').length;
  const totalRevenueInr = Math.round(
    overview.orders
      .filter((o) => o.status === 'paid')
      .reduce((sum, o) => sum + o.final_amount_paise, 0) / 100
  );
  const paidTestsCount = tests.filter((t) => t.meta.is_paid).length;

  const filteredEntitlements = overview.entitlements.filter((ent) => {
    if (subStatusFilter === 'active' && (ent.is_revoked || isEntExpired(ent))) return false;
    if (subStatusFilter === 'revoked' && !ent.is_revoked) return false;
    if (subScopeFilter !== 'all' && ent.scope !== subScopeFilter) return false;
    if (subSearch.trim()) {
      const q = subSearch.trim().toLowerCase();
      return (
        (ent.user_name || '').toLowerCase().includes(q) ||
        (ent.user_email || '').toLowerCase().includes(q) ||
        (ent.exam_name || '').toLowerCase().includes(q) ||
        (ent.coupon_code || '').toLowerCase().includes(q)
      );
    }
    return true;
  });

  const filteredPricingTests = tests.filter((t) => {
    if (pricingCategoryFilter !== 'all' && t.category_id !== pricingCategoryFilter) return false;
    if (pricingSearch.trim()) {
      const q = pricingSearch.trim().toLowerCase();
      return (
        t.exam_name.toLowerCase().includes(q) ||
        t.category_name.toLowerCase().includes(q)
      );
    }
    return true;
  });

  const grantableTests = tests.filter((t) => {
    if (!grantExamSearch.trim()) return true;
    const q = grantExamSearch.trim().toLowerCase();
    return t.exam_name.toLowerCase().includes(q) || t.category_name.toLowerCase().includes(q);
  });

  return (
    <div className="min-w-0 space-y-4 sm:space-y-6">
      {/* Top 4 KPI Cards */}
      <div className="grid grid-cols-2 gap-2.5 sm:gap-4 lg:grid-cols-4">
        <div className="min-w-0 rounded-xl border border-[#E5E7EB] bg-white p-3.5 sm:p-5">
          <div className="flex items-center justify-between gap-1.5 text-xs font-medium text-[#5F6368]">
            <span className="truncate">Active Subscriptions</span>
            <CheckCircle2 className="h-4 w-4 shrink-0 text-[#15803D]" />
          </div>
          <div className="mt-2 text-xl sm:text-2xl font-bold text-[#1A1D3D] tabular-nums">
            {activeEntitlementsCount}
          </div>
          <div className="mt-1 text-[11px] sm:text-xs text-[#5F6368] tabular-nums">
            {overview.entitlements.length} total records across users
          </div>
        </div>

        <div className="min-w-0 rounded-xl border border-[#E5E7EB] bg-white p-3.5 sm:p-5">
          <div className="flex items-center justify-between gap-1.5 text-xs font-medium text-[#5F6368]">
            <span className="truncate">All-Access Pass Price</span>
            <IndianRupee className="h-4 w-4 shrink-0 text-[#8A1C7C]" />
          </div>
          <div className="mt-2 text-xl sm:text-2xl font-bold text-[#1A1D3D] tabular-nums">
            ₹{overview.pass_config.price_inr}
          </div>
          <div className="mt-1 text-[11px] sm:text-xs text-[#5F6368] tabular-nums">
            MRP ₹{overview.pass_config.mrp_inr} · {overview.pass_config.is_active ? 'Active' : 'Disabled'}
          </div>
        </div>

        <div className="min-w-0 rounded-xl border border-[#E5E7EB] bg-white p-3.5 sm:p-5">
          <div className="flex items-center justify-between gap-1.5 text-xs font-medium text-[#5F6368]">
            <span className="truncate">Paid Mock Tests</span>
            <ShieldCheck className="h-4 w-4 shrink-0 text-[#8A1C7C]" />
          </div>
          <div className="mt-2 text-xl sm:text-2xl font-bold text-[#1A1D3D] tabular-nums">{paidTestsCount}</div>
          <div className="mt-1 text-[11px] sm:text-xs text-[#5F6368] tabular-nums">
            {tests.length - paidTestsCount} free mock(s) active
          </div>
        </div>

        <div className="min-w-0 rounded-xl border border-[#E5E7EB] bg-white p-3.5 sm:p-5">
          <div className="flex items-center justify-between gap-1.5 text-xs font-medium text-[#5F6368]">
            <span className="truncate">Collected Revenue</span>
            <Sparkles className="h-4 w-4 shrink-0 text-[#8A1C7C]" />
          </div>
          <div className="mt-2 text-xl sm:text-2xl font-bold text-[#1A1D3D] tabular-nums">
            ₹{totalRevenueInr}
          </div>
          <div className="mt-1 text-[11px] sm:text-xs text-[#5F6368] tabular-nums">
            {paidOrdersCount} paid · Cashfree {overview.payments_configured ? 'Live' : 'Pending'}
          </div>
        </div>
      </div>

      {/* 5 Sub-tabs */}
      <div className="flex w-full items-center gap-1 overflow-x-auto no-scrollbar rounded-lg border border-[#E5E7EB] bg-white p-1 sm:inline-flex sm:w-auto sm:flex-wrap">
        {(
          [
            { id: 'subscriptions', label: `User Subscriptions (${activeEntitlementsCount})` },
            { id: 'pricing', label: `Course & Test Pricing (${tests.length})` },
            { id: 'coupons', label: `Coupon Codes (${overview.coupons.length})` },
            { id: 'orders', label: `Orders & Revenue (${overview.orders.length})` },
            {
              id: 'referrals',
              label: `Refer & Earn (${referralOverview?.summary.total_referrals ?? 0})`,
            },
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

      {/* Sub-Tab 1: User Subscriptions Management */}
      {activeSubTab === 'subscriptions' && (
        <div className="space-y-4 sm:space-y-5">
          <form
            onSubmit={(e) => void handleGrantEntitlement(e)}
            className="rounded-xl border border-[#E5E7EB] bg-white p-4 sm:p-6 space-y-4"
          >
            <div className="flex items-start gap-2.5">
              <UserPlus className="mt-0.5 h-4 w-4 shrink-0 text-[#8A1C7C]" />
              <div className="min-w-0">
                <h3 className="text-sm font-semibold text-[#1A1D3D]">
                  Grant or Assign User Subscription
                </h3>
                <p className="text-xs text-[#5F6368]">
                  Unlock the All-Access Batch Pass or specific mock tests for any registered student with custom validity.
                </p>
              </div>
            </div>

            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <label className="block min-w-0 text-xs font-semibold text-[#374151]">
                Pick Registered Student
                <select
                  value={selectedStudentId}
                  onChange={(e) => {
                    setSelectedStudentId(e.target.value);
                    const found = students.find((s) => s.user_id === e.target.value);
                    if (found) setGrantEmail(found.email);
                  }}
                  className="mt-1 w-full min-w-0 rounded-lg border border-[#D1D5DB] bg-white px-3 py-2 text-xs"
                >
                  <option value="">— Select student ({students.length}) —</option>
                  {students.map((s) => (
                    <option key={s.user_id} value={s.user_id}>
                      {s.full_name} ({s.email})
                    </option>
                  ))}
                </select>
              </label>

              <label className="block min-w-0 text-xs font-semibold text-[#374151]">
                Or Enter Student Email
                <input
                  type="email"
                  value={grantEmail}
                  onChange={(e) => {
                    setGrantEmail(e.target.value);
                    if (selectedStudentId) setSelectedStudentId('');
                  }}
                  placeholder="student@example.com"
                  className="mt-1 w-full min-w-0 rounded-lg border border-[#D1D5DB] px-3 py-2 text-xs"
                />
              </label>

              <label className="block min-w-0 text-xs font-semibold text-[#374151]">
                Subscription Plan
                <select
                  value={grantScope}
                  onChange={(e) =>
                    setGrantScope(e.target.value === 'all_access' ? 'all_access' : 'single_test')
                  }
                  className="mt-1 w-full min-w-0 rounded-lg border border-[#D1D5DB] bg-white px-3 py-2 text-xs"
                >
                  <option value="all_access">All-Access Batch Pass (All Paid Tests)</option>
                  <option value="single_test">Specific Mock Test(s)</option>
                </select>
              </label>

              <label className="block min-w-0 text-xs font-semibold text-[#374151]">
                Validity Duration
                <div className="mt-1 flex gap-1.5">
                  <select
                    value={grantValidityPreset}
                    onChange={(e) =>
                      setGrantValidityPreset(
                        e.target.value as 'lifetime' | '30' | '90' | '180' | '365' | 'custom'
                      )
                    }
                    className="flex-1 min-w-0 rounded-lg border border-[#D1D5DB] bg-white px-2.5 py-2 text-xs"
                  >
                    <option value="365">1 Year (365d)</option>
                    <option value="180">6 Months (180d)</option>
                    <option value="90">3 Months (90d)</option>
                    <option value="30">30 Days</option>
                    <option value="lifetime">Lifetime</option>
                    <option value="custom">Custom Days…</option>
                  </select>
                  {grantValidityPreset === 'custom' && (
                    <input
                      type="number"
                      min={1}
                      max={3650}
                      value={grantCustomDays}
                      onChange={(e) => setGrantCustomDays(e.target.value)}
                      className="w-20 shrink-0 rounded-lg border border-[#D1D5DB] px-2 py-2 text-xs tabular-nums"
                      placeholder="Days"
                    />
                  )}
                </div>
              </label>
            </div>

            {grantScope === 'single_test' && (
              <div className="rounded-lg border border-[#E5E7EB] bg-[#F7F8FC] p-3 sm:p-3.5 space-y-2.5">
                <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between">
                  <span className="text-xs font-semibold text-[#1A1D3D] tabular-nums">
                    Select Mock Tests to Grant ({selectedGrantExamIds.size} selected)
                  </span>
                  <div className="flex flex-wrap items-center gap-2">
                    <input
                      type="text"
                      value={grantExamSearch}
                      onChange={(e) => setGrantExamSearch(e.target.value)}
                      placeholder="Filter tests…"
                      className="w-full sm:w-44 rounded-md border border-[#D1D5DB] bg-white px-2.5 py-1.5 text-xs"
                    />
                    <button
                      type="button"
                      onClick={() =>
                        setSelectedGrantExamIds(new Set(grantableTests.map((t) => t.exam_id)))
                      }
                      className="text-[11px] font-semibold text-[#8A1C7C] hover:underline cursor-pointer"
                    >
                      Select all
                    </button>
                    {selectedGrantExamIds.size > 0 && (
                      <button
                        type="button"
                        onClick={() => setSelectedGrantExamIds(new Set())}
                        className="text-[11px] font-semibold text-[#5F6368] hover:underline cursor-pointer"
                      >
                        Clear
                      </button>
                    )}
                  </div>
                </div>
                <div className="grid max-h-48 gap-1.5 overflow-y-auto sm:grid-cols-2 pr-1">
                  {grantableTests.map((t) => {
                    const checked = selectedGrantExamIds.has(t.exam_id);
                    return (
                      <label
                        key={t.exam_id}
                        className="flex min-w-0 items-center gap-2 rounded-md border border-[#E5E7EB] bg-white px-2.5 py-1.5 text-xs cursor-pointer hover:border-[#8A1C7C]"
                      >
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => {
                            setSelectedGrantExamIds((prev) => {
                              const next = new Set(prev);
                              if (next.has(t.exam_id)) next.delete(t.exam_id);
                              else next.add(t.exam_id);
                              return next;
                            });
                          }}
                        />
                        <span className="truncate text-[#1A1D3D] font-medium">{t.exam_name}</span>
                        <span className="ml-auto shrink-0 text-[11px] text-[#5F6368] tabular-nums">
                          {t.meta.is_paid ? `₹${t.meta.price_inr ?? 1}` : 'Free'}
                        </span>
                      </label>
                    );
                  })}
                </div>
              </div>
            )}

            <div className="flex justify-end">
              <button
                type="submit"
                disabled={granting}
                className="inline-flex w-full justify-center sm:w-auto items-center gap-1.5 rounded-lg bg-[#8A1C7C] px-4 py-2 text-xs font-semibold text-white hover:bg-[#6E1463] disabled:opacity-50 cursor-pointer"
              >
                <UserPlus className="h-3.5 w-3.5" />
                {granting ? 'Granting…' : 'Grant Subscription'}
              </button>
            </div>
          </form>

          {/* Subscriptions Ledger */}
          <div className="rounded-xl border border-[#E5E7EB] bg-white overflow-hidden">
            <div className="flex flex-col gap-3 border-b border-[#EAECEF] px-4 py-3.5 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between sm:px-5 sm:py-4">
              <div className="flex flex-wrap items-center gap-1.5">
                {(['all', 'active', 'revoked'] as const).map((st) => (
                  <button
                    key={st}
                    type="button"
                    onClick={() => setSubStatusFilter(st)}
                    className={`rounded-md px-2.5 py-1 text-xs font-semibold cursor-pointer ${
                      subStatusFilter === st
                        ? 'bg-[#FDF2FA] text-[#8A1C7C]'
                        : 'text-[#5F6368] hover:text-[#1A1D3D]'
                    }`}
                  >
                    {st === 'all' ? 'All' : st[0].toUpperCase() + st.slice(1)}
                  </button>
                ))}
                <span className="hidden sm:inline mx-1 text-[#D1D5DB]">|</span>
                {(
                  [
                    { id: 'all', label: 'All Scopes' },
                    { id: 'all_access', label: 'Batch Pass' },
                    { id: 'single_test', label: 'Single Tests' },
                  ] as const
                ).map((sc) => (
                  <button
                    key={sc.id}
                    type="button"
                    onClick={() => setSubScopeFilter(sc.id)}
                    className={`rounded-md px-2.5 py-1 text-xs font-semibold cursor-pointer ${
                      subScopeFilter === sc.id
                        ? 'bg-[#FDF2FA] text-[#8A1C7C]'
                        : 'text-[#5F6368] hover:text-[#1A1D3D]'
                    }`}
                  >
                    {sc.label}
                  </button>
                ))}
              </div>
              <div className="relative w-full sm:w-56">
                <Search className="pointer-events-none absolute left-2.5 top-2 h-3.5 w-3.5 text-[#5F6368]" />
                <input
                  type="text"
                  value={subSearch}
                  onChange={(e) => setSubSearch(e.target.value)}
                  placeholder="Search student or test…"
                  className="w-full rounded-lg border border-[#D1D5DB] pl-8 pr-3 py-1.5 text-xs outline-none focus:border-[#8A1C7C]"
                />
              </div>
            </div>

            {/* Mobile Card List */}
            <div className="divide-y divide-[#EAECEF] sm:hidden">
              {filteredEntitlements.length === 0 ? (
                <div className="px-4 py-8 text-center text-xs text-[#5F6368]">
                  No matching user subscriptions found.
                </div>
              ) : (
                filteredEntitlements.map((ent) => {
                  const expired = isEntExpired(ent);
                  const busy = updatingEntId === ent.entitlement_id;
                  return (
                    <div key={ent.entitlement_id} className="p-4 space-y-2.5">
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="text-xs font-semibold text-[#1A1D3D]">
                            {ent.user_name || 'Student'}
                          </div>
                          <div className="text-[11px] text-[#5F6368] [overflow-wrap:anywhere]">
                            {ent.user_email || ent.user_id}
                          </div>
                        </div>
                        <span
                          className={`shrink-0 rounded-full px-2 py-0.5 text-[10px] font-bold ${
                            ent.is_revoked
                              ? 'bg-[#FEF2F2] text-[#B91C1C]'
                              : expired
                                ? 'bg-[#FFFBEB] text-[#B45309]'
                                : 'bg-[#ECFDF5] text-[#15803D]'
                          }`}
                        >
                          {ent.is_revoked ? 'Revoked' : expired ? 'Expired' : 'Active'}
                        </span>
                      </div>
                      <div className="text-xs font-medium text-[#1A1D3D]">
                        {ent.scope === 'all_access'
                          ? ent.exam_name || 'All-Access Batch Pass'
                          : ent.exam_name || ent.exam_id || 'Single Mock'}
                      </div>
                      <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-[#5F6368] tabular-nums">
                        <span className="capitalize">{ent.source.replace('_', ' ')}</span>
                        <span>·</span>
                        <span>
                          Expires: {ent.expires_at ? new Date(ent.expires_at).toLocaleDateString() : 'Lifetime'}
                        </span>
                        {ent.coupon_code && (
                          <>
                            <span>·</span>
                            <span>Coupon {ent.coupon_code}</span>
                          </>
                        )}
                      </div>
                      <div className="flex flex-wrap items-center gap-1.5 pt-1">
                        {!ent.is_revoked ? (
                          <>
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() =>
                                void handleUpdateSubscription(
                                  ent,
                                  { validity_days: 30 },
                                  'Validity set to 30 days from today'
                                )
                              }
                              className="rounded-md border border-[#E5E7EB] bg-white px-2.5 py-1 text-[11px] font-semibold text-[#1A1D3D] hover:border-[#8A1C7C] cursor-pointer"
                            >
                              30d
                            </button>
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() =>
                                void handleUpdateSubscription(
                                  ent,
                                  { validity_days: 365 },
                                  'Validity set to 1 year from today'
                                )
                              }
                              className="rounded-md border border-[#E5E7EB] bg-white px-2.5 py-1 text-[11px] font-semibold text-[#1A1D3D] hover:border-[#8A1C7C] cursor-pointer"
                            >
                              1 Yr
                            </button>
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() =>
                                void handleUpdateSubscription(
                                  ent,
                                  { validity_days: null },
                                  'Updated to Lifetime access'
                                )
                              }
                              className="rounded-md border border-[#E5E7EB] bg-white px-2.5 py-1 text-[11px] font-semibold text-[#1A1D3D] hover:border-[#8A1C7C] cursor-pointer"
                            >
                              Lifetime
                            </button>
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() =>
                                void handleUpdateSubscription(
                                  ent,
                                  { is_revoked: true },
                                  'Student subscription revoked'
                                )
                              }
                              className="rounded-md border border-[#FECACA] bg-white px-2.5 py-1 text-[11px] font-semibold text-[#B91C1C] hover:bg-[#FEF2F2] cursor-pointer"
                            >
                              Revoke
                            </button>
                          </>
                        ) : (
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() =>
                              void handleUpdateSubscription(
                                ent,
                                { is_revoked: false },
                                'Student subscription restored'
                              )
                            }
                            className="inline-flex items-center gap-1 rounded-md border border-[#BBF7D0] bg-[#ECFDF5] px-2.5 py-1 text-[11px] font-semibold text-[#15803D] hover:bg-[#DCFCE7] cursor-pointer"
                          >
                            <RotateCcw className="h-3 w-3" />
                            Restore
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })
              )}
            </div>

            <div className="hidden sm:block overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-[#E5E7EB] bg-[#F7F8FC] text-[11px] font-semibold uppercase tracking-wide text-[#5F6368]">
                  <tr>
                    <th className="px-4 py-3">Student</th>
                    <th className="px-4 py-3">Plan / Mock Test</th>
                    <th className="px-4 py-3">Source</th>
                    <th className="px-4 py-3">Expires</th>
                    <th className="px-4 py-3">Status</th>
                    <th className="px-4 py-3 text-right">Manage Subscription</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#EAECEF]">
                  {filteredEntitlements.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="px-4 py-8 text-center text-[#5F6368]">
                        No matching user subscriptions found.
                      </td>
                    </tr>
                  ) : (
                    filteredEntitlements.map((ent) => {
                      const expired = isEntExpired(ent);
                      const busy = updatingEntId === ent.entitlement_id;
                      return (
                        <tr key={ent.entitlement_id} className="hover:bg-[#FAFAFC]">
                          <td className="px-4 py-3">
                            <div className="font-semibold text-[#1A1D3D]">
                              {ent.user_name || 'Student'}
                            </div>
                            <div className="text-[11px] text-[#5F6368]">
                              {ent.user_email || ent.user_id}
                            </div>
                          </td>
                          <td className="px-4 py-3">
                            <div className="font-medium text-[#1A1D3D]">
                              {ent.scope === 'all_access'
                                ? ent.exam_name || 'All-Access Batch Pass'
                                : ent.exam_name || ent.exam_id || 'Single Mock'}
                            </div>
                            <div className="text-[11px] text-[#5F6368]">
                              Granted {new Date(ent.granted_at).toLocaleDateString()}
                              {ent.coupon_code ? ` · Coupon ${ent.coupon_code}` : ''}
                            </div>
                          </td>
                          <td className="px-4 py-3 text-[#4B5563] capitalize">
                            {ent.source.replace('_', ' ')}
                          </td>
                          <td className="px-4 py-3 tabular-nums text-[#4B5563]">
                            {ent.expires_at
                              ? new Date(ent.expires_at).toLocaleDateString()
                              : 'Lifetime'}
                          </td>
                          <td className="px-4 py-3">
                            <span
                              className={`text-xs font-semibold ${
                                ent.is_revoked
                                  ? 'text-[#B91C1C]'
                                  : expired
                                    ? 'text-[#B45309]'
                                    : 'text-[#15803D]'
                              }`}
                            >
                              {ent.is_revoked ? 'Revoked' : expired ? 'Expired' : 'Active'}
                            </span>
                          </td>
                          <td className="px-4 py-3 text-right">
                            <div className="inline-flex flex-wrap items-center justify-end gap-1.5">
                              {!ent.is_revoked ? (
                                <>
                                  <button
                                    type="button"
                                    disabled={busy}
                                    onClick={() =>
                                      void handleUpdateSubscription(
                                        ent,
                                        { validity_days: 30 },
                                        'Validity set to 30 days from today'
                                      )
                                    }
                                    className="rounded-md border border-[#E5E7EB] bg-white px-2 py-1 text-[11px] font-semibold text-[#1A1D3D] hover:border-[#8A1C7C] cursor-pointer"
                                  >
                                    30d
                                  </button>
                                  <button
                                    type="button"
                                    disabled={busy}
                                    onClick={() =>
                                      void handleUpdateSubscription(
                                        ent,
                                        { validity_days: 365 },
                                        'Validity set to 1 year from today'
                                      )
                                    }
                                    className="rounded-md border border-[#E5E7EB] bg-white px-2 py-1 text-[11px] font-semibold text-[#1A1D3D] hover:border-[#8A1C7C] cursor-pointer"
                                  >
                                    1 Yr
                                  </button>
                                  <button
                                    type="button"
                                    disabled={busy}
                                    onClick={() =>
                                      void handleUpdateSubscription(
                                        ent,
                                        { validity_days: null },
                                        'Updated to Lifetime access'
                                      )
                                    }
                                    className="rounded-md border border-[#E5E7EB] bg-white px-2 py-1 text-[11px] font-semibold text-[#1A1D3D] hover:border-[#8A1C7C] cursor-pointer"
                                  >
                                    Lifetime
                                  </button>
                                  <button
                                    type="button"
                                    disabled={busy}
                                    onClick={() =>
                                      void handleUpdateSubscription(
                                        ent,
                                        { is_revoked: true },
                                        'Student subscription revoked'
                                      )
                                    }
                                    className="rounded-md border border-[#FECACA] bg-white px-2.5 py-1 text-[11px] font-semibold text-[#B91C1C] hover:bg-[#FEF2F2] cursor-pointer"
                                  >
                                    Revoke
                                  </button>
                                </>
                              ) : (
                                <button
                                  type="button"
                                  disabled={busy}
                                  onClick={() =>
                                    void handleUpdateSubscription(
                                      ent,
                                      { is_revoked: false },
                                      'Student subscription restored'
                                    )
                                  }
                                  className="inline-flex items-center gap-1 rounded-md border border-[#BBF7D0] bg-[#ECFDF5] px-2.5 py-1 text-[11px] font-semibold text-[#15803D] hover:bg-[#DCFCE7] cursor-pointer"
                                >
                                  <RotateCcw className="h-3 w-3" />
                                  Restore
                                </button>
                              )}
                            </div>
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
      )}

      {/* Sub-Tab 2: Course / Batch Pass & Per-Test Pricing */}
      {activeSubTab === 'pricing' && (
        <div className="space-y-4 sm:space-y-6">
          {/* All-Access Course / Batch Pass Config */}
          <form
            onSubmit={(e) => void handleSavePassConfig(e)}
            className="rounded-xl border border-[#E5E7EB] bg-white p-4 sm:p-6 space-y-4"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="min-w-0">
                <h2 className="text-base font-semibold text-[#1A1D3D]">
                  All-Access Course / Batch Pass Pricing
                </h2>
                <p className="text-xs text-[#5F6368]">
                  Set the master course pass name, selling price, MRP, and validity shown to students at checkout.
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

            <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">
              <label className="col-span-2 block min-w-0 text-xs font-semibold text-[#374151]">
                Course / Pass Name
                <input
                  type="text"
                  required
                  value={passName}
                  onChange={(e) => setPassName(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-[#D1D5DB] px-3 py-2 text-xs"
                />
              </label>
              <label className="block min-w-0 text-xs font-semibold text-[#374151]">
                Selling Price (₹)
                <input
                  type="number"
                  min={1}
                  required
                  value={passPrice}
                  onChange={(e) => setPassPrice(Number(e.target.value))}
                  className="mt-1 w-full rounded-lg border border-[#D1D5DB] px-3 py-2 text-xs tabular-nums"
                />
              </label>
              <label className="block min-w-0 text-xs font-semibold text-[#374151]">
                MRP (₹)
                <input
                  type="number"
                  min={1}
                  required
                  value={passMrp}
                  onChange={(e) => setPassMrp(Number(e.target.value))}
                  className="mt-1 w-full rounded-lg border border-[#D1D5DB] px-3 py-2 text-xs tabular-nums"
                />
              </label>
              <label className="col-span-2 lg:col-span-1 block min-w-0 text-xs font-semibold text-[#374151]">
                Validity (Days)
                <input
                  type="number"
                  min={1}
                  placeholder="Lifetime"
                  value={passValidityDays}
                  onChange={(e) => setPassValidityDays(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-[#D1D5DB] px-3 py-2 text-xs tabular-nums"
                />
              </label>
            </div>

            <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
              <label className="block flex-1 min-w-0 text-xs font-semibold text-[#374151]">
                Tagline Shown on Checkout Card
                <input
                  type="text"
                  value={passTagline}
                  onChange={(e) => setPassTagline(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-[#D1D5DB] px-3 py-2 text-xs"
                />
              </label>
              <button
                type="submit"
                disabled={savingPass}
                className="w-full sm:w-auto rounded-lg bg-[#8A1C7C] px-4 py-2 text-xs font-semibold text-white hover:bg-[#6E1463] disabled:opacity-50 whitespace-nowrap shrink-0 cursor-pointer"
              >
                {savingPass ? 'Saving…' : 'Save Course Pass'}
              </button>
            </div>
          </form>

          {/* Bulk Pricing Tool */}
          <form
            onSubmit={(e) => void handleBulkPricingApply(e)}
            className="rounded-xl border border-[#F3D1EC] bg-[#FDF2FA]/50 p-4 sm:p-5 space-y-3"
          >
            <div>
              <h3 className="text-sm font-semibold text-[#8A1C7C]">
                Bulk Course &amp; Mock Test Price Setter
              </h3>
              <p className="text-xs text-[#5F6368]">
                Update the selling price, MRP, or Free/Paid status across multiple mock tests in one step.
              </p>
            </div>
            <div className="grid grid-cols-2 gap-3 lg:grid-cols-6 items-end">
              <label className="col-span-2 sm:col-span-1 block min-w-0 text-xs font-semibold text-[#374151]">
                Apply To
                <select
                  value={bulkScope}
                  onChange={(e) =>
                    setBulkScope(e.target.value as 'all_paid' | 'all_tests' | 'category')
                  }
                  className="mt-1 w-full rounded-lg border border-[#D1D5DB] bg-white px-2.5 py-2 text-xs"
                >
                  <option value="all_paid">All Paid Tests ({paidTestsCount})</option>
                  <option value="all_tests">Every Mock Test ({tests.length})</option>
                  <option value="category">Specific Category…</option>
                </select>
              </label>

              {bulkScope === 'category' && (
                <label className="col-span-2 sm:col-span-1 block min-w-0 text-xs font-semibold text-[#374151]">
                  Category
                  <select
                    value={bulkCategoryId}
                    onChange={(e) => setBulkCategoryId(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-[#D1D5DB] bg-white px-2.5 py-2 text-xs"
                  >
                    {categories.map((c) => (
                      <option key={c.category_id} value={c.category_id}>
                        {c.category_name} ({c.exam_count})
                      </option>
                    ))}
                  </select>
                </label>
              )}

              <label className="col-span-2 sm:col-span-1 block min-w-0 text-xs font-semibold text-[#374151]">
                Access Type
                <select
                  value={bulkMode}
                  onChange={(e) => setBulkMode(e.target.value === 'free' ? 'free' : 'paid')}
                  className="mt-1 w-full rounded-lg border border-[#D1D5DB] bg-white px-2.5 py-2 text-xs"
                >
                  <option value="paid">Paid</option>
                  <option value="free">Free</option>
                </select>
              </label>

              {bulkMode === 'paid' && (
                <>
                  <label className="block min-w-0 text-xs font-semibold text-[#374151]">
                    Selling Price (₹)
                    <input
                      type="number"
                      min={1}
                      max={100000}
                      value={bulkPrice}
                      onChange={(e) => setBulkPrice(Number(e.target.value))}
                      className="mt-1 w-full rounded-lg border border-[#D1D5DB] bg-white px-2.5 py-2 text-xs tabular-nums"
                    />
                  </label>
                  <label className="block min-w-0 text-xs font-semibold text-[#374151]">
                    MRP (₹)
                    <input
                      type="number"
                      min={1}
                      max={200000}
                      value={bulkMrp}
                      onChange={(e) => setBulkMrp(Number(e.target.value))}
                      className="mt-1 w-full rounded-lg border border-[#D1D5DB] bg-white px-2.5 py-2 text-xs tabular-nums"
                    />
                  </label>
                </>
              )}

              <div className="col-span-2 lg:col-span-1 flex flex-col gap-2">
                {bulkMode === 'paid' && (
                  <label className="inline-flex items-center gap-1.5 text-[11px] font-medium text-[#374151] cursor-pointer">
                    <input
                      type="checkbox"
                      checked={bulkIncludedInPass}
                      onChange={(e) => setBulkIncludedInPass(e.target.checked)}
                    />
                    Include in Batch Pass
                  </label>
                )}
                <button
                  type="submit"
                  disabled={applyingBulkPrice}
                  className="w-full lg:w-auto rounded-lg bg-[#8A1C7C] px-4 py-2 text-xs font-semibold text-white hover:bg-[#6E1463] disabled:opacity-50 whitespace-nowrap cursor-pointer"
                >
                  {applyingBulkPrice ? 'Applying…' : 'Apply Bulk Price'}
                </button>
              </div>
            </div>
          </form>

          {/* Per-Test Pricing Table */}
          <div className="rounded-xl border border-[#E5E7EB] bg-white overflow-hidden">
            <div className="flex flex-col gap-3 border-b border-[#EAECEF] px-4 py-3.5 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between sm:px-5 sm:py-4">
              <div className="min-w-0">
                <h3 className="text-sm font-semibold text-[#1A1D3D]">
                  Individual Mock Test Pricing ({filteredPricingTests.length})
                </h3>
                <p className="text-xs text-[#5F6368]">
                  Edit Free/Paid status, selling price, MRP, or Batch Pass inclusion for any test.
                </p>
              </div>
              <div className="flex w-full flex-col gap-2 sm:w-auto sm:flex-row sm:items-center">
                <select
                  value={pricingCategoryFilter}
                  onChange={(e) => setPricingCategoryFilter(e.target.value)}
                  className="w-full sm:w-auto rounded-lg border border-[#D1D5DB] bg-white px-2.5 py-1.5 text-xs"
                >
                  <option value="all">All Categories</option>
                  {categories.map((c) => (
                    <option key={c.category_id} value={c.category_id}>
                      {c.category_name}
                    </option>
                  ))}
                </select>
                <input
                  type="text"
                  value={pricingSearch}
                  onChange={(e) => setPricingSearch(e.target.value)}
                  placeholder="Search test title…"
                  className="w-full sm:w-48 rounded-lg border border-[#D1D5DB] px-3 py-1.5 text-xs outline-none focus:border-[#8A1C7C]"
                />
              </div>
            </div>

            {/* Mobile Card List */}
            <div className="divide-y divide-[#EAECEF] sm:hidden">
              {filteredPricingTests.length === 0 ? (
                <div className="px-4 py-8 text-center text-xs text-[#5F6368]">
                  No mock tests match this filter.
                </div>
              ) : (
                filteredPricingTests.map((t) => {
                  const draft = rowDrafts[t.exam_id] ?? {
                    is_paid: Boolean(t.meta.is_paid),
                    price_inr: Number(t.meta.price_inr ?? 1) || 1,
                    mrp_inr: Number(t.meta.mrp_inr ?? 99) || 99,
                    included_in_pass: t.meta.included_in_pass !== false,
                  };
                  const isDirty =
                    draft.is_paid !== Boolean(t.meta.is_paid) ||
                    (draft.is_paid &&
                      (draft.price_inr !== Number(t.meta.price_inr ?? 1) ||
                        draft.mrp_inr !== Number(t.meta.mrp_inr ?? 99))) ||
                    draft.included_in_pass !== (t.meta.included_in_pass !== false);

                  return (
                    <div key={t.exam_id} className="p-4 space-y-2.5">
                      <div>
                        <div className="text-xs font-semibold text-[#1A1D3D]">{t.exam_name}</div>
                        <div className="text-[11px] text-[#5F6368]">
                          {t.category_name} · {t.question_count} Qs
                        </div>
                      </div>
                      <div className="grid grid-cols-3 gap-2">
                        <label className="text-[11px] font-semibold text-[#374151]">
                          Access
                          <select
                            value={draft.is_paid ? 'paid' : 'free'}
                            onChange={(e) => {
                              const nextPaid = e.target.value === 'paid';
                              setRowDrafts((prev) => ({
                                ...prev,
                                [t.exam_id]: {
                                  ...draft,
                                  is_paid: nextPaid,
                                  price_inr: nextPaid ? Math.max(1, draft.price_inr || 1) : 0,
                                  mrp_inr: nextPaid ? Math.max(draft.price_inr || 1, draft.mrp_inr || 99) : 0,
                                },
                              }));
                            }}
                            className="mt-1 w-full rounded-md border border-[#D1D5DB] bg-white px-2 py-1.5 text-xs font-medium"
                          >
                            <option value="free">Free</option>
                            <option value="paid">Paid</option>
                          </select>
                        </label>
                        <label className="text-[11px] font-semibold text-[#374151]">
                          Price (₹)
                          <input
                            type="number"
                            min={1}
                            max={100000}
                            disabled={!draft.is_paid}
                            value={draft.is_paid ? draft.price_inr : 0}
                            onChange={(e) =>
                              setRowDrafts((prev) => ({
                                ...prev,
                                [t.exam_id]: { ...draft, price_inr: Number(e.target.value) },
                              }))
                            }
                            className="mt-1 w-full rounded-md border border-[#D1D5DB] bg-white px-2 py-1.5 text-xs tabular-nums disabled:bg-[#F3F4F6] disabled:text-[#9CA3AF]"
                          />
                        </label>
                        <label className="text-[11px] font-semibold text-[#374151]">
                          MRP (₹)
                          <input
                            type="number"
                            min={1}
                            max={200000}
                            disabled={!draft.is_paid}
                            value={draft.is_paid ? draft.mrp_inr : 0}
                            onChange={(e) =>
                              setRowDrafts((prev) => ({
                                ...prev,
                                [t.exam_id]: { ...draft, mrp_inr: Number(e.target.value) },
                              }))
                            }
                            className="mt-1 w-full rounded-md border border-[#D1D5DB] bg-white px-2 py-1.5 text-xs tabular-nums disabled:bg-[#F3F4F6] disabled:text-[#9CA3AF]"
                          />
                        </label>
                      </div>
                      <div className="flex items-center justify-between gap-2 pt-0.5">
                        <label className="inline-flex items-center gap-1.5 text-[11px] font-medium text-[#374151] cursor-pointer">
                          <input
                            type="checkbox"
                            disabled={!draft.is_paid}
                            checked={draft.is_paid && draft.included_in_pass}
                            onChange={(e) =>
                              setRowDrafts((prev) => ({
                                ...prev,
                                [t.exam_id]: { ...draft, included_in_pass: e.target.checked },
                              }))
                            }
                          />
                          In Batch Pass
                        </label>
                        <button
                          type="button"
                          disabled={savingRowId === t.exam_id || !isDirty}
                          onClick={() => void handleSaveRowPrice(t)}
                          className={`inline-flex items-center gap-1 rounded-md px-3 py-1.5 text-[11px] font-semibold transition cursor-pointer ${
                            isDirty
                              ? 'bg-[#8A1C7C] text-white hover:bg-[#6E1463]'
                              : 'border border-[#E5E7EB] bg-[#F7F8FC] text-[#9CA3AF] cursor-default'
                          }`}
                        >
                          <Save className="h-3 w-3" />
                          {savingRowId === t.exam_id ? 'Saving…' : 'Save'}
                        </button>
                      </div>
                    </div>
                  );
                })
              )}
            </div>

            <div className="hidden sm:block overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-[#E5E7EB] bg-[#F7F8FC] text-[11px] font-semibold uppercase tracking-wide text-[#5F6368]">
                  <tr>
                    <th className="px-4 py-3">Mock Test</th>
                    <th className="px-4 py-3">Access</th>
                    <th className="px-4 py-3">Price (₹)</th>
                    <th className="px-4 py-3">MRP (₹)</th>
                    <th className="px-4 py-3">In Batch Pass</th>
                    <th className="px-4 py-3 text-right">Save</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#EAECEF]">
                  {filteredPricingTests.map((t) => {
                    const draft = rowDrafts[t.exam_id] ?? {
                      is_paid: Boolean(t.meta.is_paid),
                      price_inr: Number(t.meta.price_inr ?? 1) || 1,
                      mrp_inr: Number(t.meta.mrp_inr ?? 99) || 99,
                      included_in_pass: t.meta.included_in_pass !== false,
                    };
                    const isDirty =
                      draft.is_paid !== Boolean(t.meta.is_paid) ||
                      (draft.is_paid &&
                        (draft.price_inr !== Number(t.meta.price_inr ?? 1) ||
                          draft.mrp_inr !== Number(t.meta.mrp_inr ?? 99))) ||
                      draft.included_in_pass !== (t.meta.included_in_pass !== false);

                    return (
                      <tr key={t.exam_id} className="hover:bg-[#FAFAFC]">
                        <td className="px-4 py-2.5">
                          <div className="font-semibold text-[#1A1D3D]">{t.exam_name}</div>
                          <div className="text-[11px] text-[#5F6368]">
                            {t.category_name} · {t.question_count} Qs
                          </div>
                        </td>
                        <td className="px-4 py-2.5">
                          <select
                            value={draft.is_paid ? 'paid' : 'free'}
                            onChange={(e) => {
                              const nextPaid = e.target.value === 'paid';
                              setRowDrafts((prev) => ({
                                ...prev,
                                [t.exam_id]: {
                                  ...draft,
                                  is_paid: nextPaid,
                                  price_inr: nextPaid ? Math.max(1, draft.price_inr || 1) : 0,
                                  mrp_inr: nextPaid ? Math.max(draft.price_inr || 1, draft.mrp_inr || 99) : 0,
                                },
                              }));
                            }}
                            className="rounded-md border border-[#D1D5DB] bg-white px-2 py-1 text-xs font-medium"
                          >
                            <option value="free">Free</option>
                            <option value="paid">Paid</option>
                          </select>
                        </td>
                        <td className="px-4 py-2.5">
                          <input
                            type="number"
                            min={1}
                            max={100000}
                            disabled={!draft.is_paid}
                            value={draft.is_paid ? draft.price_inr : 0}
                            onChange={(e) =>
                              setRowDrafts((prev) => ({
                                ...prev,
                                [t.exam_id]: { ...draft, price_inr: Number(e.target.value) },
                              }))
                            }
                            className="w-20 rounded-md border border-[#D1D5DB] bg-white px-2 py-1 text-xs tabular-nums disabled:bg-[#F3F4F6] disabled:text-[#9CA3AF]"
                          />
                        </td>
                        <td className="px-4 py-2.5">
                          <input
                            type="number"
                            min={1}
                            max={200000}
                            disabled={!draft.is_paid}
                            value={draft.is_paid ? draft.mrp_inr : 0}
                            onChange={(e) =>
                              setRowDrafts((prev) => ({
                                ...prev,
                                [t.exam_id]: { ...draft, mrp_inr: Number(e.target.value) },
                              }))
                            }
                            className="w-20 rounded-md border border-[#D1D5DB] bg-white px-2 py-1 text-xs tabular-nums disabled:bg-[#F3F4F6] disabled:text-[#9CA3AF]"
                          />
                        </td>
                        <td className="px-4 py-2.5">
                          <input
                            type="checkbox"
                            disabled={!draft.is_paid}
                            checked={draft.is_paid && draft.included_in_pass}
                            onChange={(e) =>
                              setRowDrafts((prev) => ({
                                ...prev,
                                [t.exam_id]: { ...draft, included_in_pass: e.target.checked },
                              }))
                            }
                          />
                        </td>
                        <td className="px-4 py-2.5 text-right">
                          <button
                            type="button"
                            disabled={savingRowId === t.exam_id || !isDirty}
                            onClick={() => void handleSaveRowPrice(t)}
                            className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1 text-[11px] font-semibold transition cursor-pointer ${
                              isDirty
                                ? 'bg-[#8A1C7C] text-white hover:bg-[#6E1463]'
                                : 'border border-[#E5E7EB] bg-[#F7F8FC] text-[#9CA3AF] cursor-default'
                            }`}
                          >
                            <Save className="h-3 w-3" />
                            {savingRowId === t.exam_id ? 'Saving…' : 'Save'}
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* Sub-Tab 3: Coupons */}
      {activeSubTab === 'coupons' && (
        <div className="space-y-4">
          <form
            onSubmit={(e) => void handleCreateCoupon(e)}
            className="rounded-xl border border-[#E5E7EB] bg-white p-4 sm:p-6 space-y-4"
          >
            <div className="flex items-center gap-2">
              <Tag className="h-4 w-4 shrink-0 text-[#8A1C7C]" />
              <h3 className="text-sm font-semibold text-[#1A1D3D]">Create New Coupon Code</h3>
            </div>

            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <label className="block min-w-0 text-xs font-semibold text-[#374151]">
                Coupon Code
                <input
                  type="text"
                  required
                  value={couponCode}
                  onChange={(e) => setCouponCode(e.target.value.toUpperCase())}
                  placeholder="e.g. LAUNCH100"
                  className="mt-1 w-full rounded-lg border border-[#D1D5DB] px-3 py-2 text-xs font-semibold uppercase"
                />
              </label>
              <label className="block min-w-0 text-xs font-semibold text-[#374151]">
                Discount Type
                <select
                  value={discountType}
                  onChange={(e) => setDiscountType(e.target.value as CouponDiscountType)}
                  className="mt-1 w-full rounded-lg border border-[#D1D5DB] bg-white px-3 py-2 text-xs"
                >
                  <option value="percent">Percentage (%)</option>
                  <option value="flat">Flat INR (₹)</option>
                </select>
              </label>
              <label className="block min-w-0 text-xs font-semibold text-[#374151]">
                Discount Value ({discountType === 'percent' ? '%' : '₹'})
                <input
                  type="number"
                  min={1}
                  max={discountType === 'percent' ? 100 : 100000}
                  required
                  value={discountValue}
                  onChange={(e) => setDiscountValue(Number(e.target.value))}
                  className="mt-1 w-full rounded-lg border border-[#D1D5DB] px-3 py-2 text-xs tabular-nums"
                />
              </label>
              <label className="block min-w-0 text-xs font-semibold text-[#374151]">
                Applicable Scope
                <select
                  value={couponScope}
                  onChange={(e) => setCouponScope(e.target.value as CouponScope)}
                  className="mt-1 w-full rounded-lg border border-[#D1D5DB] bg-white px-3 py-2 text-xs"
                >
                  <option value="any">Any (Single Test or Pass)</option>
                  <option value="single_test">Single Test Only</option>
                  <option value="all_access">All-Access Pass Only</option>
                </select>
              </label>
            </div>

            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <label className="block min-w-0 text-xs font-semibold text-[#374151]">
                Description
                <input
                  type="text"
                  value={couponDesc}
                  onChange={(e) => setCouponDesc(e.target.value)}
                  placeholder="Optional promo description"
                  className="mt-1 w-full rounded-lg border border-[#D1D5DB] px-3 py-2 text-xs"
                />
              </label>
              <label className="block min-w-0 text-xs font-semibold text-[#374151]">
                Max Global Uses
                <input
                  type="number"
                  min={1}
                  placeholder="Unlimited"
                  value={maxUses}
                  onChange={(e) => setMaxUses(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-[#D1D5DB] px-3 py-2 text-xs tabular-nums"
                />
              </label>
              <label className="block min-w-0 text-xs font-semibold text-[#374151]">
                Per-Student Limit
                <input
                  type="number"
                  min={1}
                  required
                  value={perUserLimit}
                  onChange={(e) => setPerUserLimit(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-[#D1D5DB] px-3 py-2 text-xs tabular-nums"
                />
              </label>
              <label className="block min-w-0 text-xs font-semibold text-[#374151]">
                Expiry Date (Optional)
                <input
                  type="date"
                  value={expiresAt}
                  onChange={(e) => setExpiresAt(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-[#D1D5DB] px-3 py-2 text-xs"
                />
              </label>
            </div>

            <div className="flex justify-end">
              <button
                type="submit"
                disabled={creatingCoupon}
                className="inline-flex w-full justify-center sm:w-auto items-center gap-1.5 rounded-lg bg-[#8A1C7C] px-4 py-2 text-xs font-semibold text-white hover:bg-[#6E1463] disabled:opacity-50 cursor-pointer"
              >
                <Plus className="h-3.5 w-3.5" />
                {creatingCoupon ? 'Creating…' : 'Create Coupon'}
              </button>
            </div>
          </form>

          <div className="rounded-xl border border-[#E5E7EB] bg-white overflow-hidden">
            {/* Mobile Card List */}
            <div className="divide-y divide-[#EAECEF] sm:hidden">
              {overview.coupons.length === 0 ? (
                <div className="px-4 py-8 text-center text-xs text-[#5F6368]">
                  No coupons configured yet.
                </div>
              ) : (
                overview.coupons.map((c) => (
                  <div key={c.coupon_id} className="p-4 space-y-2">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="text-xs font-bold text-[#1A1D3D]">{c.code}</div>
                        <div className="text-[11px] text-[#5F6368]">
                          {c.description || 'Promotional coupon'}
                        </div>
                      </div>
                      <span
                        className={`shrink-0 rounded-full px-2 py-0.5 text-[10px] font-bold ${
                          c.is_active
                            ? 'bg-[#ECFDF5] text-[#15803D]'
                            : 'bg-[#F3F4F6] text-[#5F6368]'
                        }`}
                      >
                        {c.is_active ? 'Active' : 'Paused'}
                      </span>
                    </div>
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-[#4B5563] tabular-nums">
                      <span className="font-semibold text-[#1A1D3D]">
                        {c.discount_type === 'percent'
                          ? `${c.discount_value}% OFF`
                          : `₹${c.discount_value} OFF`}
                      </span>
                      <span>·</span>
                      <span className="capitalize">{c.scope.replace('_', ' ')}</span>
                      <span>·</span>
                      <span>
                        Used {c.used_count}/{c.max_uses ?? '∞'} (limit {c.per_user_limit}/user)
                      </span>
                    </div>
                    <div className="flex items-center gap-2 pt-1">
                      <button
                        type="button"
                        onClick={() => void handleToggleCoupon(c.coupon_id, c.is_active)}
                        className="rounded-md border border-[#E5E7EB] bg-white px-2.5 py-1 text-[11px] font-semibold text-[#1A1D3D] hover:border-[#8A1C7C] cursor-pointer"
                      >
                        {c.is_active ? 'Pause' : 'Activate'}
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleDeleteCoupon(c.coupon_id, c.code)}
                        aria-label={`Delete ${c.code}`}
                        className="inline-flex items-center gap-1 rounded-md border border-[#FECACA] bg-white px-2.5 py-1 text-[11px] font-semibold text-[#B91C1C] hover:bg-[#FEF2F2] cursor-pointer"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                        Delete
                      </button>
                    </div>
                  </div>
                ))
              )}
            </div>

            <div className="hidden sm:block overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-[#E5E7EB] bg-[#F7F8FC] text-[11px] font-semibold uppercase tracking-wide text-[#5F6368]">
                  <tr>
                    <th className="px-4 py-3">Code</th>
                    <th className="px-4 py-3">Discount</th>
                    <th className="px-4 py-3">Scope</th>
                    <th className="px-4 py-3">Usage</th>
                    <th className="px-4 py-3">Per User</th>
                    <th className="px-4 py-3">Status</th>
                    <th className="px-4 py-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#EAECEF]">
                  {overview.coupons.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="px-4 py-8 text-center text-[#5F6368]">
                        No coupons configured yet.
                      </td>
                    </tr>
                  ) : (
                    overview.coupons.map((c) => (
                      <tr key={c.coupon_id} className="hover:bg-[#FAFAFC]">
                        <td className="px-4 py-3">
                          <div className="font-semibold text-[#1A1D3D]">{c.code}</div>
                          <div className="text-[11px] text-[#5F6368]">
                            {c.description || 'Promotional coupon'}
                          </div>
                        </td>
                        <td className="px-4 py-3 font-semibold tabular-nums text-[#1A1D3D]">
                          {c.discount_type === 'percent'
                            ? `${c.discount_value}% OFF`
                            : `₹${c.discount_value} OFF`}
                        </td>
                        <td className="px-4 py-3 text-[#4B5563] capitalize">
                          {c.scope.replace('_', ' ')}
                        </td>
                        <td className="px-4 py-3 tabular-nums text-[#4B5563]">
                          {c.used_count} / {c.max_uses ?? '∞'}
                        </td>
                        <td className="px-4 py-3 tabular-nums text-[#4B5563]">
                          {c.per_user_limit}
                        </td>
                        <td className="px-4 py-3">
                          <span
                            className={`font-semibold ${c.is_active ? 'text-[#15803D]' : 'text-[#5F6368]'}`}
                          >
                            {c.is_active ? 'Active' : 'Paused'}
                          </span>
                        </td>
                        <td className="px-4 py-3 text-right">
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => void handleToggleCoupon(c.coupon_id, c.is_active)}
                              className="rounded-md border border-[#E5E7EB] bg-white px-2.5 py-1 text-[11px] font-semibold text-[#1A1D3D] hover:border-[#8A1C7C] cursor-pointer"
                            >
                              {c.is_active ? 'Pause' : 'Activate'}
                            </button>
                            <button
                              type="button"
                              onClick={() => void handleDeleteCoupon(c.coupon_id, c.code)}
                              aria-label={`Delete ${c.code}`}
                              className="rounded-md border border-[#FECACA] bg-white p-1.5 text-[#B91C1C] hover:bg-[#FEF2F2] cursor-pointer"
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

      {/* Sub-Tab 4: Payment Orders */}
      {activeSubTab === 'orders' && (
        <div className="rounded-xl border border-[#E5E7EB] bg-white overflow-hidden">
          <div className="flex flex-col gap-1.5 border-b border-[#EAECEF] px-4 py-3.5 sm:flex-row sm:items-center sm:justify-between sm:px-5 sm:py-4">
            <div className="flex items-center gap-2 min-w-0">
              <CreditCard className="h-4 w-4 shrink-0 text-[#8A1C7C]" />
              <h3 className="text-sm font-semibold text-[#1A1D3D]">
                Orders &amp; Coupon Redemptions ({overview.orders.length})
              </h3>
            </div>
            <span className="text-xs text-[#5F6368]">
              Gateway: {overview.payments_configured ? 'Cashfree PG Production' : 'Keys Pending'}
            </span>
          </div>

          {/* Mobile Card List */}
          <div className="divide-y divide-[#EAECEF] sm:hidden">
            {overview.orders.length === 0 ? (
              <div className="px-4 py-8 text-center text-xs text-[#5F6368]">
                No payment orders or coupon redemptions yet.
              </div>
            ) : (
              overview.orders.map((ord) => (
                <div key={ord.order_id} className="p-4 space-y-1.5">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="text-xs font-semibold text-[#1A1D3D]">
                        {ord.user_name || 'Student'}
                      </div>
                      <div className="text-[11px] text-[#5F6368] [overflow-wrap:anywhere]">
                        {ord.user_email}
                      </div>
                    </div>
                    <div className="shrink-0 text-right">
                      <div className="text-xs font-bold tabular-nums text-[#1A1D3D]">
                        ₹{Math.round(ord.final_amount_paise / 100)}
                      </div>
                      <div
                        className={`text-[11px] font-semibold capitalize ${
                          ord.status === 'paid' ? 'text-[#15803D]' : 'text-[#5F6368]'
                        }`}
                      >
                        {ord.status}
                      </div>
                    </div>
                  </div>
                  <div className="text-xs font-medium text-[#1A1D3D]">
                    {ord.scope === 'all_access'
                      ? 'All-Access Batch Pass'
                      : ord.exam_name || ord.exam_id}
                  </div>
                  <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-[#5F6368] tabular-nums">
                    <span>{ord.gateway}</span>
                    {ord.coupon_code && (
                      <>
                        <span>·</span>
                        <span>Coupon {ord.coupon_code}</span>
                      </>
                    )}
                    <span>·</span>
                    <span>{new Date(ord.created_at).toLocaleDateString()}</span>
                  </div>
                </div>
              ))
            )}
          </div>

          <div className="hidden sm:block overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-[#E5E7EB] bg-[#F7F8FC] text-[11px] font-semibold uppercase tracking-wide text-[#5F6368]">
                <tr>
                  <th className="px-4 py-3">Student</th>
                  <th className="px-4 py-3">Item</th>
                  <th className="px-4 py-3">Gateway</th>
                  <th className="px-4 py-3">Coupon</th>
                  <th className="px-4 py-3 text-right">Final (₹)</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3 text-right">Date</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EAECEF]">
                {overview.orders.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="px-4 py-8 text-center text-[#5F6368]">
                      No payment orders or coupon redemptions yet.
                    </td>
                  </tr>
                ) : (
                  overview.orders.map((ord) => (
                    <tr key={ord.order_id} className="hover:bg-[#FAFAFC]">
                      <td className="px-4 py-3">
                        <div className="font-semibold text-[#1A1D3D]">
                          {ord.user_name || 'Student'}
                        </div>
                        <div className="text-[11px] text-[#5F6368]">{ord.user_email}</div>
                      </td>
                      <td className="px-4 py-3 text-[#1A1D3D]">
                        {ord.scope === 'all_access'
                          ? 'All-Access Batch Pass'
                          : ord.exam_name || ord.exam_id}
                      </td>
                      <td className="px-4 py-3 text-[#4B5563]">{ord.gateway}</td>
                      <td className="px-4 py-3 text-[#4B5563]">{ord.coupon_code || '—'}</td>
                      <td className="px-4 py-3 text-right tabular-nums font-semibold text-[#1A1D3D]">
                        ₹{Math.round(ord.final_amount_paise / 100)}
                      </td>
                      <td className="px-4 py-3">
                        <span
                          className={`font-semibold capitalize ${
                            ord.status === 'paid' ? 'text-[#15803D]' : 'text-[#5F6368]'
                          }`}
                        >
                          {ord.status}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-right tabular-nums text-[#5F6368]">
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

      {/* Sub-Tab 5: Refer & Earn Coins Management */}
      {activeSubTab === 'referrals' && (
        <div className="space-y-4 sm:space-y-6">
          {/* Summary KPI Row */}
          <div className="grid grid-cols-2 gap-2.5 sm:gap-4 lg:grid-cols-4">
            <div className="rounded-xl border border-[#E5E7EB] bg-white p-4">
              <div className="flex items-center justify-between text-xs font-medium text-[#5F6368]">
                <span>Total Referrals</span>
                <Gift className="h-4 w-4 text-[#8A1C7C]" />
              </div>
              <div className="mt-2 text-2xl font-bold text-[#1A1D3D] tabular-nums">
                {referralOverview?.summary.total_referrals ?? 0}
              </div>
              <div className="mt-1 text-[11px] text-[#5F6368] tabular-nums">
                {referralOverview?.summary.converted_referrals ?? 0} converted to paid
              </div>
            </div>
            <div className="rounded-xl border border-[#E5E7EB] bg-white p-4">
              <div className="flex items-center justify-between text-xs font-medium text-[#5F6368]">
                <span>Active Coins Issued</span>
                <Coins className="h-4 w-4 text-[#8A1C7C]" />
              </div>
              <div className="mt-2 text-2xl font-bold text-[#1A1D3D] tabular-nums">
                {referralOverview?.summary.total_coins_circulating ?? 0}
              </div>
              <div className="mt-1 text-[11px] text-[#5F6368] tabular-nums">
                ₹{referralOverview?.summary.total_coins_circulating ?? 0} circulating balance
              </div>
            </div>
            <div className="rounded-xl border border-[#E5E7EB] bg-white p-4">
              <div className="flex items-center justify-between text-xs font-medium text-[#5F6368]">
                <span>Coins Redeemed</span>
                <CheckCircle2 className="h-4 w-4 text-[#15803D]" />
              </div>
              <div className="mt-2 text-2xl font-bold text-[#1A1D3D] tabular-nums">
                {referralOverview?.summary.total_coins_redeemed ?? 0}
              </div>
              <div className="mt-1 text-[11px] text-[#5F6368] tabular-nums">
                {referralOverview?.summary.total_coins_issued ?? 0} lifetime issued
              </div>
            </div>
            <div className="rounded-xl border border-[#E5E7EB] bg-white p-4">
              <div className="flex items-center justify-between text-xs font-medium text-[#5F6368]">
                <span>Active Wallets</span>
                <ShieldCheck className="h-4 w-4 text-[#15803D]" />
              </div>
              <div className="mt-2 text-2xl font-bold text-[#1A1D3D] tabular-nums">
                {referralOverview?.summary.total_wallets ?? 0}
              </div>
              <div className="mt-1 text-[11px] text-[#5F6368]">
                Program: {refEnabled ? 'Active' : 'Paused'}
              </div>
            </div>
          </div>

          {/* Reward Rates & Anti-Abuse Config Form */}
          <form
            onSubmit={(e) => void handleSaveReferralConfig(e)}
            className="rounded-xl border border-[#E5E7EB] bg-white p-4 sm:p-6 space-y-4"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="text-sm font-semibold text-[#1A1D3D]">
                  Refer &amp; Earn Coin Rewards &amp; Anti-Abuse Limits
                </h3>
                <p className="text-xs text-[#5F6368]">
                  Configure Stage 1 (signup &amp; login) and Stage 2 (paid subscription purchase) coin payouts. 1 Coin = ₹1.
                </p>
              </div>
              <label className="inline-flex items-center gap-2 text-xs font-semibold text-[#1A1D3D] cursor-pointer">
                <input
                  type="checkbox"
                  checked={refEnabled}
                  onChange={(e) => setRefEnabled(e.target.checked)}
                />
                Program Enabled
              </label>
            </div>

            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              <label className="block text-xs font-semibold text-[#374151]">
                Stage 1: Referrer Signup Reward (Coins)
                <input
                  type="number"
                  min={0}
                  max={500}
                  value={refSignupReward}
                  onChange={(e) => setRefSignupReward(Number(e.target.value))}
                  className="mt-1 w-full rounded-lg border border-[#D1D5DB] px-3 py-2 text-xs tabular-nums"
                />
              </label>
              <label className="block text-xs font-semibold text-[#374151]">
                Stage 1: New Friend Welcome Bonus (Coins)
                <input
                  type="number"
                  min={0}
                  max={500}
                  value={refWelcomeBonus}
                  onChange={(e) => setRefWelcomeBonus(Number(e.target.value))}
                  className="mt-1 w-full rounded-lg border border-[#D1D5DB] px-3 py-2 text-xs tabular-nums"
                />
              </label>
              <label className="block text-xs font-semibold text-[#374151]">
                Max Unpaid Signup Coins Cap (per user)
                <input
                  type="number"
                  min={0}
                  max={2000}
                  value={refMaxSignupCap}
                  onChange={(e) => setRefMaxSignupCap(Number(e.target.value))}
                  className="mt-1 w-full rounded-lg border border-[#D1D5DB] px-3 py-2 text-xs tabular-nums"
                />
              </label>
              <label className="block text-xs font-semibold text-[#374151]">
                Stage 2: UP TGT Pass Purchase Bonus (Coins)
                <input
                  type="number"
                  min={0}
                  max={1000}
                  value={refUpTgtBonus}
                  onChange={(e) => setRefUpTgtBonus(Number(e.target.value))}
                  className="mt-1 w-full rounded-lg border border-[#D1D5DB] px-3 py-2 text-xs tabular-nums"
                />
              </label>
              <label className="block text-xs font-semibold text-[#374151]">
                Stage 2: All Exam Pass Purchase Bonus (Coins)
                <input
                  type="number"
                  min={0}
                  max={2000}
                  value={refAllExamBonus}
                  onChange={(e) => setRefAllExamBonus(Number(e.target.value))}
                  className="mt-1 w-full rounded-lg border border-[#D1D5DB] px-3 py-2 text-xs tabular-nums"
                />
              </label>
              <label className="block text-xs font-semibold text-[#374151]">
                Stage 2: Single Test Purchase Bonus (Coins)
                <input
                  type="number"
                  min={0}
                  max={200}
                  value={refSingleTestBonus}
                  onChange={(e) => setRefSingleTestBonus(Number(e.target.value))}
                  className="mt-1 w-full rounded-lg border border-[#D1D5DB] px-3 py-2 text-xs tabular-nums"
                />
              </label>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
              <label className="inline-flex items-center gap-2 text-xs font-medium text-[#374151] cursor-pointer">
                <input
                  type="checkbox"
                  checked={refAllowPartial}
                  onChange={(e) => setRefAllowPartial(e.target.checked)}
                />
                Allow students to apply coins for partial discounts at Cashfree checkout
              </label>
              <button
                type="submit"
                disabled={savingRefConfig}
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#8A1C7C] px-4 py-2 text-xs font-semibold text-white hover:bg-[#6E1463] disabled:opacity-50 cursor-pointer"
              >
                <Save className="h-3.5 w-3.5" />
                {savingRefConfig ? 'Saving…' : 'Save Referral Rules'}
              </button>
            </div>
          </form>

          {/* Manual Coin Adjustment Form */}
          <form
            onSubmit={(e) => void handleAdjustStudentCoins(e)}
            className="rounded-xl border border-[#E5E7EB] bg-white p-4 sm:p-6 space-y-4"
          >
            <div>
              <h3 className="text-sm font-semibold text-[#1A1D3D]">
                Manual Student Coin Adjustment
              </h3>
              <p className="text-xs text-[#5F6368]">
                Credit bonus coins (e.g. +50) or reverse fraudulent coins (e.g. -20) for any registered student.
              </p>
            </div>
            <div className="grid gap-3 sm:grid-cols-3">
              <label className="block text-xs font-semibold text-[#374151]">
                Registered Student
                <select
                  value={adjustStudentId}
                  onChange={(e) => setAdjustStudentId(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-[#D1D5DB] bg-white px-3 py-2 text-xs"
                >
                  <option value="">— Select student ({students.length}) —</option>
                  {students.map((s) => (
                    <option key={s.user_id} value={s.user_id}>
                      {s.full_name} ({s.email})
                    </option>
                  ))}
                </select>
              </label>
              <label className="block text-xs font-semibold text-[#374151]">
                Coin Delta (+credit / -deduct)
                <input
                  type="number"
                  value={adjustDelta}
                  onChange={(e) => setAdjustDelta(e.target.value)}
                  placeholder="e.g. 50 or -20"
                  className="mt-1 w-full rounded-lg border border-[#D1D5DB] px-3 py-2 text-xs tabular-nums"
                />
              </label>
              <label className="block text-xs font-semibold text-[#374151]">
                Reason / Audit Note
                <input
                  type="text"
                  value={adjustReason}
                  onChange={(e) => setAdjustReason(e.target.value)}
                  placeholder="e.g. Campus ambassador bonus"
                  className="mt-1 w-full rounded-lg border border-[#D1D5DB] px-3 py-2 text-xs"
                />
              </label>
            </div>
            <div className="flex justify-end">
              <button
                type="submit"
                disabled={adjustingCoins}
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#1A1D3D] px-4 py-2 text-xs font-semibold text-white hover:bg-[#11132A] disabled:opacity-50 cursor-pointer"
              >
                <Coins className="h-3.5 w-3.5" />
                {adjustingCoins ? 'Applying…' : 'Apply Coin Adjustment'}
              </button>
            </div>
          </form>

          {/* Database Tables Status & Sync Manager */}
          <div className="rounded-xl border border-[#E5E7EB] bg-white p-4 sm:p-6 space-y-4">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="flex items-start gap-2.5">
                <Database className="mt-0.5 h-4 w-4 shrink-0 text-[#8A1C7C]" />
                <div>
                  <h3 className="text-sm font-semibold text-[#1A1D3D]">
                    Referral Database Tables &amp; ID Backfill Status
                  </h3>
                  <p className="text-xs text-[#5F6368]">
                    Dedicated tables in <code className="font-mono text-[#1A1D3D]">{referralOverview?.database_status?.migration_file ?? 'supabase/migrations/004_referral_system.sql'}</code> · Storage mode:{' '}
                    <strong className="text-[#1A1D3D]">
                      {referralOverview?.database_status?.storage_mode === 'supabase_sql_tables'
                        ? 'Supabase PostgreSQL Tables (Live)'
                        : referralOverview?.database_status?.storage_mode === 'supabase_config_blob'
                          ? 'Supabase Config Fallback (Run SQL migration for dedicated tables)'
                          : 'Local JSON Store (Automatic SQL sync active when Supabase env is connected)'}
                    </strong>
                  </p>
                </div>
              </div>
              <button
                type="button"
                disabled={syncingWallets}
                onClick={() => void handleSyncAllWallets()}
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#8A1C7C] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#6E1463] disabled:opacity-50 whitespace-nowrap shrink-0 cursor-pointer"
              >
                <RefreshCw className={`h-3.5 w-3.5 ${syncingWallets ? 'animate-spin' : ''}`} />
                {syncingWallets ? 'Syncing IDs…' : "Sync All Users' Referral IDs"}
              </button>
            </div>

            {referralOverview?.database_status?.tables && (
              <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
                {referralOverview.database_status.tables.map((tbl) => (
                  <div
                    key={tbl.table}
                    className="rounded-lg border border-[#EAECEF] bg-[#F8F9FA] px-3.5 py-2.5 text-xs"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono font-semibold text-[#1A1D3D]">{tbl.table}</span>
                      <span
                        className={`font-semibold ${
                          tbl.exists ? 'text-[#15803D]' : 'text-[#6B7280]'
                        }`}
                      >
                        {tbl.exists ? 'SQL Ready' : 'Standby'}
                      </span>
                    </div>
                    <div className="mt-1 text-[11px] text-[#5F6368] tabular-nums">
                      {tbl.row_count !== null ? `${tbl.row_count} SQL rows` : 'Managed via store fallback'}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* All Registered Users & Permanent Referral IDs Directory */}
          {(() => {
            const directoryRows = referralOverview?.all_wallets ?? referralOverview?.top_referrers ?? [];
            const q = walletSearchQuery.trim().toLowerCase();
            const filteredDirectory = q
              ? directoryRows.filter(
                  (w) =>
                    w.user_name.toLowerCase().includes(q) ||
                    w.user_email.toLowerCase().includes(q) ||
                    w.referral_code.toLowerCase().includes(q) ||
                    (w.referred_by_code || '').toLowerCase().includes(q)
                )
              : directoryRows;

            return (
              <div className="rounded-xl border border-[#E5E7EB] bg-white overflow-hidden">
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#EAECEF] px-4 py-3.5">
                  <div>
                    <h3 className="text-sm font-semibold text-[#1A1D3D]">
                      All Users &amp; Permanent Referral IDs ({directoryRows.length})
                    </h3>
                    <p className="text-[11.5px] text-[#5F6368]">
                      Every registered user automatically gets a unique Referral ID for tracking invites and coin balances.
                    </p>
                  </div>
                  <div className="relative w-full sm:w-64">
                    <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#6B7280]" />
                    <input
                      type="search"
                      value={walletSearchQuery}
                      onChange={(e) => setWalletSearchQuery(e.target.value)}
                      placeholder="Search name, email, or Referral ID..."
                      className="w-full rounded-lg border border-[#D1D5DB] bg-[#F8F9FA] py-1.5 pl-8 pr-3 text-xs text-[#1A1D3D] outline-none focus:border-[#8A1C7C] focus:bg-white"
                    />
                  </div>
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full min-w-[760px] text-left text-xs">
                    <thead className="border-b border-[#E5E7EB] bg-[#F7F8FC] text-[11px] font-semibold uppercase text-[#5F6368]">
                      <tr>
                        <th className="px-4 py-2.5">User</th>
                        <th className="px-4 py-2.5">Permanent Referral ID</th>
                        <th className="px-4 py-2.5">Referred By</th>
                        <th className="px-4 py-2.5 text-right">Referrals</th>
                        <th className="px-4 py-2.5 text-right">Coin Balance</th>
                        <th className="px-4 py-2.5 text-right">Lifetime Earned</th>
                        <th className="px-4 py-2.5 text-right">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#EAECEF]">
                      {filteredDirectory.length === 0 ? (
                        <tr>
                          <td colSpan={7} className="px-4 py-6 text-center text-[#5F6368]">
                            No users match that search query.
                          </td>
                        </tr>
                      ) : (
                        filteredDirectory.map((w) => (
                          <tr key={w.user_id} className="hover:bg-[#FAFAFC]">
                            <td className="px-4 py-2.5">
                              <div className="font-semibold text-[#1A1D3D]">{w.user_name}</div>
                              <div className="text-[11px] text-[#5F6368]">{w.user_email}</div>
                            </td>
                            <td className="px-4 py-2.5">
                              <code className="rounded border border-[#F3D1EC] bg-[#FDF2FA] px-2 py-0.5 font-mono text-[11px] font-bold text-[#8A1C7C]">
                                {w.referral_code}
                              </code>
                            </td>
                            <td className="px-4 py-2.5 font-mono text-[11px] text-[#4B5563]">
                              {w.referred_by_code || '—'}
                            </td>
                            <td className="px-4 py-2.5 text-right tabular-nums text-[#4B5563]">
                              {w.referred_count} ({w.converted_count} paid)
                            </td>
                            <td className="px-4 py-2.5 text-right tabular-nums font-bold text-[#1A1D3D]">
                              {w.balance} Coins
                            </td>
                            <td className="px-4 py-2.5 text-right tabular-nums text-[#15803D]">
                              {w.lifetime_earned}
                            </td>
                            <td className="px-4 py-2.5 text-right">
                              <div className="inline-flex items-center gap-1.5">
                                <button
                                  type="button"
                                  onClick={() => handleCopyAdminCode(w.referral_code)}
                                  className="inline-flex items-center gap-1 rounded border border-[#E5E7EB] bg-white px-2 py-1 text-[11px] font-medium text-[#374151] hover:border-[#8A1C7C] hover:text-[#8A1C7C] cursor-pointer"
                                >
                                  {copiedWalletCode === w.referral_code ? (
                                    <Check className="h-3 w-3 text-[#15803D]" />
                                  ) : (
                                    <Copy className="h-3 w-3" />
                                  )}
                                  Copy ID
                                </button>
                                <button
                                  type="button"
                                  onClick={() => {
                                    setAdjustStudentId(w.user_id);
                                    onNotify(`Selected ${w.user_name} in Manual Coin Adjustment form`);
                                  }}
                                  className="rounded border border-[#F3D1EC] bg-[#FDF2FA] px-2 py-1 text-[11px] font-semibold text-[#8A1C7C] hover:bg-[#8A1C7C] hover:text-white cursor-pointer"
                                >
                                  Adjust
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
            );
          })()}

          {/* Top Referrers & Recent Referrals Grid */}
          <div className="grid gap-4 lg:grid-cols-2">
            <div className="rounded-xl border border-[#E5E7EB] bg-white overflow-hidden">
              <div className="border-b border-[#EAECEF] px-4 py-3.5">
                <h3 className="text-sm font-semibold text-[#1A1D3D]">Top Referrers &amp; Wallets</h3>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-[#E5E7EB] bg-[#F7F8FC] text-[11px] font-semibold uppercase text-[#5F6368]">
                    <tr>
                      <th className="px-4 py-2.5">Student</th>
                      <th className="px-4 py-2.5">Code</th>
                      <th className="px-4 py-2.5 text-right">Refs</th>
                      <th className="px-4 py-2.5 text-right">Balance</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#EAECEF]">
                    {(referralOverview?.top_referrers ?? []).length === 0 ? (
                      <tr>
                        <td colSpan={4} className="px-4 py-6 text-center text-[#5F6368]">
                          No referral wallets created yet.
                        </td>
                      </tr>
                    ) : (
                      (referralOverview?.top_referrers ?? []).map((w) => (
                        <tr key={w.user_id} className="hover:bg-[#FAFAFC]">
                          <td className="px-4 py-2.5">
                            <div className="font-semibold text-[#1A1D3D]">{w.user_name}</div>
                            <div className="text-[11px] text-[#5F6368]">{w.user_email}</div>
                          </td>
                          <td className="px-4 py-2.5 font-mono text-[11px] font-bold text-[#8A1C7C]">
                            {w.referral_code}
                          </td>
                          <td className="px-4 py-2.5 text-right tabular-nums text-[#4B5563]">
                            {w.referred_count} ({w.converted_count} paid)
                          </td>
                          <td className="px-4 py-2.5 text-right tabular-nums font-bold text-[#1A1D3D]">
                            {w.balance}
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>

            <div className="rounded-xl border border-[#E5E7EB] bg-white overflow-hidden">
              <div className="border-b border-[#EAECEF] px-4 py-3.5">
                <h3 className="text-sm font-semibold text-[#1A1D3D]">Recent Referral Conversions</h3>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-[#E5E7EB] bg-[#F7F8FC] text-[11px] font-semibold uppercase text-[#5F6368]">
                    <tr>
                      <th className="px-4 py-2.5">Friend Joined</th>
                      <th className="px-4 py-2.5">Referrer Code</th>
                      <th className="px-4 py-2.5">Stage</th>
                      <th className="px-4 py-2.5 text-right">Coins</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#EAECEF]">
                    {(referralOverview?.recent_referrals ?? []).length === 0 ? (
                      <tr>
                        <td colSpan={4} className="px-4 py-6 text-center text-[#5F6368]">
                          No referrals recorded yet.
                        </td>
                      </tr>
                    ) : (
                      (referralOverview?.recent_referrals ?? []).map((r) => (
                        <tr key={r.referral_id} className="hover:bg-[#FAFAFC]">
                          <td className="px-4 py-2.5">
                            <div className="font-semibold text-[#1A1D3D]">{r.referred_name}</div>
                            <div className="text-[11px] text-[#5F6368]">{r.referred_email}</div>
                          </td>
                          <td className="px-4 py-2.5">
                            <div className="font-mono text-[11px] font-bold text-[#8A1C7C]">
                              {r.referrer_code}
                            </div>
                            {r.subscribed_plan_name && (
                              <div className="text-[10.5px] text-[#5F6368]">
                                {r.subscribed_plan_name}
                              </div>
                            )}
                          </td>
                          <td className="px-4 py-2.5">
                            <span
                              className={`font-semibold ${
                                r.status === 'subscribed'
                                  ? 'text-[#15803D]'
                                  : 'text-[#6B7280]'
                              }`}
                            >
                              {r.status === 'subscribed' ? 'Paid' : 'Signed Up'}
                            </span>
                          </td>
                          <td className="px-4 py-2.5 text-right tabular-nums font-bold text-[#15803D]">
                            +{r.signup_coins_awarded + r.purchase_coins_awarded}
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
