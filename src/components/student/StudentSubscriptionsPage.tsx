import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import {
  ArrowRight,
  CheckCircle2,
  CreditCard,
  Layers,
  Play,
  RefreshCw,
  Search,
  ShieldCheck,
  Sparkles,
  Tag,
  X,
  XCircle,
} from 'lucide-react';
import { studentApi } from '../../lib/studentApi.ts';
import type { Profile } from '../../types/database.ts';
import type {
  CouponValidationResult,
  StudentEntitlementsPayload,
  SubscribedTestItem,
} from '../../types/student.ts';
import { loadCashfreeCheckoutScript, type CashfreeWindow } from './PremiumUnlockPanel.tsx';
import {
  EmptyState,
  ErrorState,
  LoadingSkeleton,
  PageHeading,
} from './StudentUiKit.tsx';

type TestFilterScope = 'all' | 'single_test' | 'all_access_pass';

function formatShortDate(iso: string | null | undefined): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' });
}

function formatSourceLabel(source: string, couponCode?: string | null): string {
  if (source === 'all_access_pass') return 'All-Access Batch';
  if (source === 'coupon') return couponCode ? `Coupon (${couponCode})` : 'Coupon Unlock';
  if (source === 'admin_grant') return 'Institute Grant';
  if (source === 'purchased') return 'Direct Purchase';
  return source.replace(/_/g, ' ');
}

function formatGatewayLabel(gateway: string): string {
  if (gateway === 'cashfree') return 'Cashfree';
  if (gateway === 'coupon_free') return 'Coupon';
  if (gateway === 'admin_grant') return 'Admin Grant';
  if (gateway === 'razorpay') return 'Razorpay';
  return gateway;
}

export function StudentSubscriptionsPage({
  user,
  onNavigate,
  onNotify,
}: {
  user: Profile;
  onNavigate: (path: string) => void;
  onNotify: (msg: string) => void;
}) {
  const [data, setData] = useState<StudentEntitlementsPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [syncing, setSyncing] = useState(false);

  const [filterScope, setFilterScope] = useState<TestFilterScope>('all');
  const [searchQuery, setSearchQuery] = useState('');

  // Batch Pass purchase/coupon state when user does not own the All-Access Batch yet
  const [couponInput, setCouponInput] = useState('');
  const [appliedCoupon, setAppliedCoupon] = useState<CouponValidationResult | null>(null);
  const [validatingCoupon, setValidatingCoupon] = useState(false);
  const [processingUpgrade, setProcessingUpgrade] = useState(false);
  const [upgradeNotice, setUpgradeNotice] = useState<string | null>(null);
  const [upgradeError, setUpgradeError] = useState<string | null>(null);

  const pollTimerRef = useRef<number | null>(null);
  const completedRef = useRef(false);

  const stopPolling = () => {
    if (pollTimerRef.current !== null) {
      window.clearInterval(pollTimerRef.current);
      pollTimerRef.current = null;
    }
  };

  const loadSubscriptions = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await studentApi.getEntitlements();
      setData(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load your subscriptions.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadSubscriptions();
    return () => stopPolling();
  }, [loadSubscriptions]);

  const handleSyncPayments = useCallback(
    async (cfOrderId?: string, silent = false) => {
      if (!silent) {
        setSyncing(true);
        setUpgradeError(null);
      }
      try {
        const res = await studentApi.syncPayments(cfOrderId);
        const fresh = await studentApi.getEntitlements();
        setData(fresh);
        if (res.synced_count > 0 || (cfOrderId && res.has_all_access_pass)) {
          completedRef.current = true;
          stopPolling();
          setProcessingUpgrade(false);
          setUpgradeNotice('Subscription synced and updated on your account.');
          onNotify('Subscription updated');
          return true;
        }
        if (!silent) {
          onNotify('Checked latest payment records');
        }
        return false;
      } catch (err) {
        if (!silent) {
          onNotify(err instanceof Error ? err.message : 'Unable to sync payments.');
        }
        return false;
      } finally {
        if (!silent) setSyncing(false);
      }
    },
    [onNotify]
  );

  // Handle ?cf_order_id= redirect returns back onto /subscriptions
  useEffect(() => {
    try {
      const params = new URLSearchParams(window.location.search);
      const cfParam = params.get('cf_order_id');
      if (cfParam && /^[A-Za-z0-9_-]{4,64}$/.test(cfParam.trim())) {
        const cleanOrderId = cfParam.trim();
        params.delete('cf_order_id');
        const nextSearch = params.toString();
        window.history.replaceState(
          {},
          '',
          `${window.location.pathname}${nextSearch ? `?${nextSearch}` : ''}`
        );
        void handleSyncPayments(cleanOrderId, false);
      }
    } catch {
      // Ignore URL parse issues
    }
  }, [handleSyncPayments]);

  const activeBatchEntitlement = useMemo(() => {
    if (!data) return null;
    return data.entitlements.find((e) => e.scope === 'all_access') ?? null;
  }, [data]);

  const subscribedTests: SubscribedTestItem[] = useMemo(() => {
    if (!data) return [];
    const list = Array.isArray(data.subscribed_tests) ? data.subscribed_tests : [];
    const q = searchQuery.trim().toLowerCase();
    return list.filter((item) => {
      if (filterScope === 'all_access_pass' && item.access_source !== 'all_access_pass') {
        return false;
      }
      if (filterScope === 'single_test' && item.access_source === 'all_access_pass') {
        return false;
      }
      if (!q) return true;
      return (
        item.exam_name.toLowerCase().includes(q) ||
        item.category_name.toLowerCase().includes(q)
      );
    });
  }, [data, filterScope, searchQuery]);

  async function handleValidateBatchCoupon(e: FormEvent) {
    e.preventDefault();
    const code = couponInput.trim().toUpperCase();
    if (!code) {
      setUpgradeError('Enter a coupon code first.');
      return;
    }
    setValidatingCoupon(true);
    setUpgradeError(null);
    setUpgradeNotice(null);
    try {
      const result = await studentApi.validateCoupon({
        code,
        scope: 'all_access',
        exam_id: null,
      });
      setAppliedCoupon(result);
      setCouponInput(result.code);
      setUpgradeNotice(
        result.is_free_unlock
          ? `Coupon ${result.code} grants 100% free access to ${data?.pass_config.name ?? 'All-Access Pass'}.`
          : `Coupon ${result.code} applied! ₹${result.discount_inr} saved.`
      );
    } catch (err) {
      setAppliedCoupon(null);
      setUpgradeError(err instanceof Error ? err.message : 'Invalid coupon code.');
    } finally {
      setValidatingCoupon(false);
    }
  }

  async function handleRedeemBatchCoupon() {
    if (!appliedCoupon || processingUpgrade) return;
    setProcessingUpgrade(true);
    setUpgradeError(null);
    setUpgradeNotice(null);
    try {
      const res = await studentApi.redeemCoupon({
        code: appliedCoupon.code,
        scope: 'all_access',
        exam_id: null,
      });
      setAppliedCoupon(null);
      setCouponInput('');
      setUpgradeNotice(res.message);
      onNotify('All-Access Batch unlocked');
      await loadSubscriptions();
    } catch (err) {
      setUpgradeError(err instanceof Error ? err.message : 'Unable to redeem coupon.');
    } finally {
      setProcessingUpgrade(false);
    }
  }

  async function handleSubscribeBatchWithCashfree() {
    if (processingUpgrade || !data) return;
    completedRef.current = false;
    stopPolling();
    setProcessingUpgrade(true);
    setUpgradeError(null);
    setUpgradeNotice(null);

    try {
      const sdkLoaded = await loadCashfreeCheckoutScript();
      const CashfreeCtor = (window as CashfreeWindow).Cashfree;
      if (!sdkLoaded || !CashfreeCtor) {
        throw new Error('Unable to load Cashfree Checkout SDK. Please check your connection and retry.');
      }

      const order = await studentApi.createPaymentOrder({
        scope: 'all_access',
        exam_id: null,
        coupon_code: appliedCoupon?.code ?? null,
      });

      if (!order?.payment_session_id || !order?.cashfree_order_id) {
        throw new Error(
          'Cashfree payment session could not be initialized. Please refresh the page or ensure the latest backend is deployed.'
        );
      }

      let pollCount = 0;
      pollTimerRef.current = window.setInterval(() => {
        pollCount += 1;
        if (completedRef.current || pollCount > 120) {
          stopPolling();
          return;
        }
        void handleSyncPayments(order.cashfree_order_id, true);
      }, 3000);

      const cashfree = CashfreeCtor({ mode: order.cashfree_mode });
      const checkoutResult = await cashfree.checkout({
        paymentSessionId: order.payment_session_id,
        redirectTarget: '_modal',
      });

      if (completedRef.current) return;
      stopPolling();

      if (checkoutResult?.redirect) return;

      const confirmed = await handleSyncPayments(
        order.cashfree_order_id,
        !checkoutResult?.paymentDetails
      );
      if (!confirmed && checkoutResult?.error?.message) {
        setUpgradeError(checkoutResult.error.message);
      }
      setProcessingUpgrade(false);
    } catch (err) {
      stopPolling();
      setProcessingUpgrade(false);
      setUpgradeError(err instanceof Error ? err.message : 'Unable to start Cashfree checkout.');
    }
  }

  if (loading) {
    return (
      <div className="space-y-6">
        <div className="h-20 animate-pulse rounded-2xl border border-[#E5E7EB] bg-white" />
        <LoadingSkeleton cards={3} />
      </div>
    );
  }

  if (error || !data) {
    return (
      <ErrorState
        message={error || 'Unable to load subscriptions.'}
        onRetry={() => void loadSubscriptions()}
      />
    );
  }

  const totalSubscribedCount = data.subscribed_tests?.length ?? 0;
  const singleSubscriptionsCount = data.entitlements.filter((e) => e.scope === 'single_test').length;
  const batchPayableInr = appliedCoupon ? appliedCoupon.final_amount_inr : data.pass_config.price_inr;

  return (
    <div className="space-y-7">
      <PageHeading
        eyebrow="Account Access & Billing"
        title="Subscriptions"
        description={`All subscribed mock tests and batch passes stored for ${user.full_name}.`}
        action={
          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={() => void handleSyncPayments(undefined, false)}
              disabled={syncing}
              className="inline-flex items-center gap-2 rounded-lg border border-[#E5E7EB] bg-white px-4 py-2 text-xs font-semibold text-[#1A1D3D] transition hover:border-[#8A1C7C] hover:text-[#8A1C7C] whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-60"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${syncing ? 'animate-spin' : ''}`} />
              {syncing ? 'Syncing…' : 'Sync Payments'}
            </button>
            <button
              type="button"
              onClick={() => onNavigate('/mock-tests')}
              className="inline-flex items-center gap-2 rounded-lg bg-[#8A1C7C] px-4 py-2 text-xs font-semibold text-white transition hover:bg-[#6E1463] whitespace-nowrap shrink-0 cursor-pointer"
            >
              Browse Mock Tests
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </div>
        }
      />

      {/* Batch / All-Access Pass Section */}
      <section className="rounded-2xl border border-[#E5E7EB] bg-white p-6">
        {data.has_all_access_pass && activeBatchEntitlement ? (
          <div className="flex flex-col justify-between gap-5 lg:flex-row lg:items-center">
            <div className="space-y-2">
              <div className="flex items-center gap-2 text-xs font-semibold text-[#15803D]">
                <CheckCircle2 className="h-4 w-4 shrink-0" />
                <span>Active Batch Subscription</span>
              </div>
              <h2 className="text-xl font-bold tracking-[-0.02em] text-[#1A1D3D]">
                {data.pass_config.name}
              </h2>
              <p className="max-w-2xl text-xs leading-relaxed text-[#4B5563]">
                {data.pass_config.tagline}
              </p>
              <div className="flex flex-wrap items-center gap-2 pt-1 text-xs text-[#6B7280] tabular-nums">
                <span>
                  Source: {formatSourceLabel(activeBatchEntitlement.source, activeBatchEntitlement.coupon_code)}
                </span>
                <span aria-hidden="true">·</span>
                <span>Activated {formatShortDate(activeBatchEntitlement.granted_at)}</span>
                <span aria-hidden="true">·</span>
                <span>
                  {activeBatchEntitlement.expires_at
                    ? `Valid until ${formatShortDate(activeBatchEntitlement.expires_at)}`
                    : 'Lifetime Validity'}
                </span>
                <span aria-hidden="true">·</span>
                <span>{totalSubscribedCount} Tests Unlocked</span>
              </div>
            </div>

            <div className="flex shrink-0 items-center gap-3">
              <button
                type="button"
                onClick={() => onNavigate('/mock-tests')}
                className="inline-flex items-center gap-2 rounded-lg bg-[#8A1C7C] px-4 py-2.5 text-xs font-semibold text-white transition hover:bg-[#6E1463] whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Play className="h-3.5 w-3.5" />
                Start Practicing
              </button>
            </div>
          </div>
        ) : (
          <div className="grid gap-6 lg:grid-cols-12 lg:items-center">
            <div className="space-y-2 lg:col-span-7">
              <div className="flex items-center gap-2 text-xs font-semibold text-[#8A1C7C]">
                <Layers className="h-4 w-4 shrink-0" />
                <span>All-Access Batch Pass</span>
              </div>
              <h2 className="text-xl font-bold tracking-[-0.02em] text-[#1A1D3D]">
                {data.pass_config.name}
              </h2>
              <p className="text-xs leading-relaxed text-[#4B5563]">
                {data.pass_config.tagline}
              </p>
              <div className="flex flex-wrap items-center gap-2 pt-1 text-xs text-[#6B7280] tabular-nums">
                <span>
                  {data.pass_config.paid_tests_count ?? '20+'} Premium Mock Tests
                </span>
                <span aria-hidden="true">·</span>
                <span>
                  {data.pass_config.validity_days
                    ? `${data.pass_config.validity_days} Days Validity`
                    : 'Lifetime Validity'}
                </span>
                <span aria-hidden="true">·</span>
                <span>{singleSubscriptionsCount} Individual Tests Owned</span>
              </div>
            </div>

            <div className="space-y-3 border-t border-[#EAECEF] pt-4 lg:col-span-5 lg:border-t-0 lg:border-l lg:pt-0 lg:pl-6">
              <div className="flex items-baseline justify-between gap-2">
                <span className="text-xs font-medium text-[#4B5563]">Batch Subscription Price</span>
                <div className="text-right tabular-nums">
                  {data.pass_config.mrp_inr > batchPayableInr && (
                    <span className="mr-2 text-xs text-[#9CA3AF] line-through">
                      ₹{data.pass_config.mrp_inr}
                    </span>
                  )}
                  <span className="text-xl font-bold text-[#1A1D3D]">₹{batchPayableInr}</span>
                </div>
              </div>

              {data.pass_config.is_active && (
                <>
                  <form onSubmit={(e) => void handleValidateBatchCoupon(e)} className="flex gap-2">
                    <div className="relative flex-1">
                      <Tag className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#9CA3AF]" />
                      <input
                        type="text"
                        value={couponInput}
                        onChange={(e) => setCouponInput(e.target.value.toUpperCase())}
                        placeholder="COUPON CODE"
                        aria-label="Batch coupon code"
                        className="w-full rounded-lg border border-[#E5E7EB] bg-[#F8F9FA] py-2 pl-8 pr-8 text-xs font-semibold uppercase tracking-wide text-[#1A1D3D] outline-none focus:border-[#8A1C7C] focus:bg-white"
                      />
                      {appliedCoupon && (
                        <button
                          type="button"
                          onClick={() => {
                            setAppliedCoupon(null);
                            setCouponInput('');
                            setUpgradeNotice(null);
                          }}
                          aria-label="Remove coupon"
                          className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#6B7280] hover:text-[#111827]"
                        >
                          <X className="h-3.5 w-3.5" />
                        </button>
                      )}
                    </div>
                    <button
                      type="submit"
                      disabled={validatingCoupon || !couponInput.trim()}
                      className="rounded-lg border border-[#D1D5DB] bg-white px-3.5 py-2 text-xs font-semibold text-[#1A1D3D] hover:border-[#8A1C7C] hover:text-[#8A1C7C] disabled:opacity-50 whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      {validatingCoupon ? 'Checking…' : 'Apply'}
                    </button>
                  </form>

                  {upgradeError && (
                    <p className="rounded-lg border border-[#FECACA] bg-[#FEF2F2] px-3 py-2 text-xs text-[#B91C1C]">
                      {upgradeError}
                    </p>
                  )}
                  {upgradeNotice && (
                    <p className="rounded-lg border border-[#BBF7D0] bg-[#ECFDF5] px-3 py-2 text-xs text-[#15803D]">
                      {upgradeNotice}
                    </p>
                  )}

                  {appliedCoupon?.is_free_unlock ? (
                    <button
                      type="button"
                      disabled={processingUpgrade}
                      onClick={() => void handleRedeemBatchCoupon()}
                      className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-[#15803D] px-4 py-2.5 text-xs font-semibold text-white hover:bg-[#166534] cursor-pointer disabled:opacity-60"
                    >
                      <Sparkles className="h-4 w-4" />
                      {processingUpgrade ? 'Activating Batch…' : `Unlock Batch with ${appliedCoupon.code}`}
                    </button>
                  ) : (
                    <button
                      type="button"
                      disabled={processingUpgrade || !data.payments_configured}
                      onClick={() => void handleSubscribeBatchWithCashfree()}
                      className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-[#8A1C7C] px-4 py-2.5 text-xs font-semibold text-white hover:bg-[#6E1463] cursor-pointer disabled:opacity-50"
                    >
                      <CreditCard className="h-4 w-4" />
                      {processingUpgrade
                        ? 'Waiting for Cashfree Confirmation…'
                        : `Subscribe to Batch for ₹${batchPayableInr}`}
                    </button>
                  )}
                </>
              )}
            </div>
          </div>
        )}
      </section>

      {/* Subscribed Mock Tests List */}
      <section className="space-y-4">
        <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
          <div>
            <h2 className="text-lg font-bold tracking-[-0.02em] text-[#1A1D3D]">
              Subscribed Mock Tests
            </h2>
            <p className="text-xs text-[#5F6368] tabular-nums">
              {totalSubscribedCount} {totalSubscribedCount === 1 ? 'test' : 'tests'} stored on your account
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <div className="flex items-center gap-1 rounded-lg bg-[#EAECEF] p-1">
              {(
                [
                  { id: 'all', label: 'All' },
                  { id: 'single_test', label: 'Single Tests' },
                  { id: 'all_access_pass', label: 'Batch Included' },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setFilterScope(tab.id)}
                  className={`rounded-md px-3 py-1.5 text-xs font-medium transition whitespace-nowrap shrink-0 cursor-pointer ${
                    filterScope === tab.id
                      ? 'bg-white text-[#1A1D3D] shadow-xs'
                      : 'text-[#4B5563] hover:text-[#1A1D3D]'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            <div className="relative w-full sm:w-[220px]">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#6B7280]" />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Filter subscribed tests…"
                aria-label="Filter subscribed mock tests"
                className="w-full rounded-lg border border-[#E5E7EB] bg-white py-1.5 pl-8 pr-3 text-xs text-[#111827] outline-none focus:border-[#8A1C7C]"
              />
            </div>
          </div>
        </div>

        {subscribedTests.length === 0 ? (
          <EmptyState
            title={
              totalSubscribedCount === 0
                ? 'No subscribed mock tests yet'
                : 'No subscribed tests match this filter'
            }
            description={
              totalSubscribedCount === 0
                ? 'Unlock an individual premium mock test or subscribe to the All-Access Batch above to store tests here permanently.'
                : 'Try clearing the search box or switching back to All subscribed tests.'
            }
            action={
              totalSubscribedCount === 0 ? (
                <button
                  type="button"
                  onClick={() => onNavigate('/mock-tests')}
                  className="rounded-lg bg-[#8A1C7C] px-4 py-2 text-xs font-semibold text-white hover:bg-[#6E1463] cursor-pointer"
                >
                  Explore Paid Mock Tests
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => {
                    setFilterScope('all');
                    setSearchQuery('');
                  }}
                  className="rounded-lg border border-[#E5E7EB] bg-white px-4 py-2 text-xs font-semibold text-[#1A1D3D] hover:border-[#8A1C7C] cursor-pointer"
                >
                  Reset Filters
                </button>
              )
            }
          />
        ) : (
          <div className="divide-y divide-[#EAECEF] overflow-hidden rounded-2xl border border-[#E5E7EB] bg-white">
            {subscribedTests.map((item) => (
              <div
                key={item.exam_id}
                className="flex flex-col justify-between gap-4 px-5 py-4 transition hover:bg-[#FAFAFC] sm:flex-row sm:items-center"
              >
                <div className="min-w-0 space-y-1">
                  <div className="truncate text-sm font-semibold text-[#1A1D3D]">
                    {item.exam_name}
                  </div>
                  <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-[#5F6368] tabular-nums">
                    <span>{item.category_name}</span>
                    <span aria-hidden="true">·</span>
                    <span>{item.question_count} Questions</span>
                    <span aria-hidden="true">·</span>
                    <span>{item.duration_minutes} mins</span>
                    <span aria-hidden="true">·</span>
                    <span>{item.total_marks} Marks</span>
                    <span aria-hidden="true">·</span>
                    <span className="font-medium text-[#15803D]">
                      {formatSourceLabel(item.access_source, item.coupon_code)}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span>Unlocked {formatShortDate(item.granted_at)}</span>
                  </div>
                </div>

                <div className="flex shrink-0 items-center gap-2">
                  <button
                    type="button"
                    onClick={() => onNavigate(`/mock-tests/${encodeURIComponent(item.slug)}`)}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-[#8A1C7C] px-4 py-2 text-xs font-semibold text-white transition hover:bg-[#6E1463] whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <Play className="h-3.5 w-3.5" />
                    Open Test
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Billing & Order Ledger */}
      <section className="space-y-3">
        <div className="flex items-center justify-between gap-2">
          <div>
            <h2 className="text-lg font-bold tracking-[-0.02em] text-[#1A1D3D]">
              Order &amp; Receipt History
            </h2>
            <p className="text-xs text-[#5F6368]">
              Server-verified transactions and coupon redemptions linked to your account.
            </p>
          </div>
          <div className="flex items-center gap-1.5 text-xs text-[#5F6368]">
            <ShieldCheck className="h-4 w-4 text-[#15803D]" />
            <span>Verified records</span>
          </div>
        </div>

        {data.orders.length === 0 ? (
          <div className="rounded-2xl border border-[#E5E7EB] bg-white px-5 py-6 text-xs text-[#5F6368]">
            No payment orders or coupon receipts recorded yet.
          </div>
        ) : (
          <div className="overflow-x-auto rounded-2xl border border-[#E5E7EB] bg-white">
            <table className="w-full min-w-[640px] border-collapse text-left text-xs">
              <thead>
                <tr className="border-b border-[#EAECEF] bg-[#F8F9FA] text-[11px] font-semibold text-[#5F6368]">
                  <th className="px-4 py-3">Date</th>
                  <th className="px-4 py-3">Subscription Item</th>
                  <th className="px-4 py-3">Method</th>
                  <th className="px-4 py-3 text-right">Amount</th>
                  <th className="px-4 py-3">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EAECEF]">
                {data.orders.map((ord) => {
                  const isPaid = ord.status === 'paid';
                  const isFailed = ord.status === 'failed' || ord.status === 'refunded';
                  return (
                    <tr key={ord.order_id} className="hover:bg-[#FAFAFC]">
                      <td className="px-4 py-3 text-[#4B5563] tabular-nums whitespace-nowrap">
                        {formatShortDate(ord.paid_at || ord.created_at)}
                      </td>
                      <td className="px-4 py-3 font-medium text-[#1A1D3D]">
                        <div>
                          {ord.scope === 'all_access'
                            ? data.pass_config.name
                            : ord.exam_name || 'Mock Test Access'}
                        </div>
                        {ord.coupon_code && (
                          <div className="text-[11px] text-[#5F6368]">
                            Coupon: {ord.coupon_code}
                          </div>
                        )}
                      </td>
                      <td className="px-4 py-3 text-[#4B5563] whitespace-nowrap">
                        {formatGatewayLabel(ord.gateway)}
                      </td>
                      <td className="px-4 py-3 text-right font-semibold text-[#1A1D3D] tabular-nums whitespace-nowrap">
                        ₹{ord.final_amount_inr}
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap">
                        <span
                          className={`inline-flex items-center gap-1 font-medium ${
                            isPaid
                              ? 'text-[#15803D]'
                              : isFailed
                                ? 'text-[#B91C1C]'
                                : 'text-[#B45309]'
                          }`}
                        >
                          {isPaid ? (
                            <CheckCircle2 className="h-3.5 w-3.5" />
                          ) : isFailed ? (
                            <XCircle className="h-3.5 w-3.5" />
                          ) : (
                            <RefreshCw className="h-3.5 w-3.5" />
                          )}
                          {isPaid ? 'Active / Paid' : isFailed ? ord.status : 'Pending'}
                        </span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
