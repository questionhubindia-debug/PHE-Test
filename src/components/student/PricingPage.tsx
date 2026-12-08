import { useEffect, useRef, useState, type FormEvent } from 'react';
import {
  ArrowDown,
  ArrowRight,
  Award,
  Check,
  CheckCircle2,
  Coins,
  CreditCard,
  Flame,
  Gift,
  Lock,
  Minus,
  RefreshCw,
  ShieldCheck,
  Tag,
  Trophy,
  X,
} from 'lucide-react';
import { studentApi } from '../../lib/studentApi.ts';
import type { Profile } from '../../types/database.ts';
import type {
  CouponValidationResult,
  PricingPlanId,
  PricingPlanSummary,
  StudentPricingPayload,
} from '../../types/student.ts';
import {
  loadCashfreeCheckoutScript,
  type CashfreeWindow,
} from './PremiumUnlockPanel.tsx';

interface PendingPricingOrder {
  order_id: string;
  cashfree_order_id: string;
  plan_id: 'up_tgt_pass' | 'all_exam_pass';
}

function getPendingPricingKey(userId: string): string {
  return `tpe_pending_pricing_${userId}`;
}

interface ComparisonRow {
  feature: string;
  detail?: string;
  free: string | boolean;
  upTgt: string | boolean;
  allExam: string | boolean;
  highlight?: boolean;
}

function renderCellValue(val: string | boolean, emphasized = false, tone: 'plum' | 'navy' | 'neutral' = 'plum') {
  if (val === true) {
    return (
      <span className="inline-flex items-center justify-center text-[#15803D]" aria-label="Included">
        <Check className="h-4 w-4 stroke-[2.5]" />
      </span>
    );
  }
  if (val === false) {
    return (
      <span className="inline-flex items-center justify-center text-[#9CA3AF]" aria-label="Not included">
        <Minus className="h-4 w-4" />
      </span>
    );
  }
  const colorClass = emphasized
    ? tone === 'navy'
      ? 'font-bold text-[#1A1D3D]'
      : 'font-bold text-[#8A1C7C]'
    : 'font-medium text-[#1A1D3D]';

  return <span className={`text-xs sm:text-[13px] tabular-nums ${colorClass}`}>{val}</span>;
}

export function PricingPage({
  user,
  embeddedInWorkspace = false,
  onNavigate,
  onNotify,
}: {
  user: Profile | null;
  embeddedInWorkspace?: boolean;
  onNavigate: (path: string) => void;
  onNotify?: (msg: string) => void;
}) {
  const [data, setData] = useState<StudentPricingPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [selectedPlanId, setSelectedPlanId] = useState<'up_tgt_pass' | 'all_exam_pass'>('up_tgt_pass');
  const [couponInput, setCouponInput] = useState('');
  const [appliedCoupon, setAppliedCoupon] = useState<CouponValidationResult | null>(null);
  const [validatingCoupon, setValidatingCoupon] = useState(false);
  const [useCoins, setUseCoins] = useState(false);
  const [processing, setProcessing] = useState(false);
  const [checkingStatus, setCheckingStatus] = useState(false);
  const [pendingOrder, setPendingOrder] = useState<PendingPricingOrder | null>(null);
  const [checkoutError, setCheckoutError] = useState<string | null>(null);
  const [checkoutSuccess, setCheckoutSuccess] = useState<string | null>(null);

  const plansSectionRef = useRef<HTMLElement | null>(null);
  const checkoutSectionRef = useRef<HTMLDivElement | null>(null);
  const pollTimerRef = useRef<number | null>(null);
  const completedRef = useRef(false);

  const fetchPricing = async (forceRefresh = false) => {
    setLoadError(null);
    try {
      const payload = await studentApi.getPricing(forceRefresh);
      setData(payload);
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : 'Unable to load pricing plans.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void fetchPricing(false);
  }, [user?.user_id]);

  function stopPolling() {
    if (pollTimerRef.current !== null) {
      window.clearInterval(pollTimerRef.current);
      pollTimerRef.current = null;
    }
  }

  function clearPendingStorage() {
    setPendingOrder(null);
    if (!user) return;
    try {
      window.sessionStorage.removeItem(getPendingPricingKey(user.user_id));
    } catch {
      // Ignore storage failures
    }
  }

  async function handleVerifyOrSync(explicitOrder?: PendingPricingOrder | null, silent = false) {
    if (!user || completedRef.current) return false;
    if (!silent) {
      setCheckingStatus(true);
      setCheckoutError(null);
    }
    try {
      const target = explicitOrder ?? pendingOrder;
      if (target?.cashfree_order_id) {
        const res = await studentApi.checkPaymentStatus({
          order_id: target.order_id,
          cashfree_order_id: target.cashfree_order_id,
        });
        if (res.paid) {
          completedRef.current = true;
          stopPolling();
          clearPendingStorage();
          setProcessing(false);
          setCheckoutSuccess(res.message);
          onNotify?.(res.message);
          await fetchPricing(true);
          return true;
        }
      }

      if (!silent) {
        const syncRes = await studentApi.syncPayments(target?.cashfree_order_id);
        if (syncRes.has_all_access_pass || syncRes.synced_count > 0) {
          completedRef.current = true;
          stopPolling();
          clearPendingStorage();
          setProcessing(false);
          const msg = 'Payment confirmed! Your Pass is now active.';
          setCheckoutSuccess(msg);
          onNotify?.(msg);
          await fetchPricing(true);
          return true;
        }
        setCheckoutError(
          'Payment is not confirmed yet on Cashfree. If you just paid, wait 5 seconds and click Verify Payment Status again.'
        );
      }
      return false;
    } catch (err) {
      if (!silent) {
        setCheckoutError(err instanceof Error ? err.message : 'Unable to check payment status.');
      }
      return false;
    } finally {
      if (!silent) setCheckingStatus(false);
    }
  }

  useEffect(() => {
    if (!user) return;
    let returnedOrderId: string | null = null;
    try {
      const params = new URLSearchParams(window.location.search);
      const cfParam = params.get('cf_order_id');
      if (cfParam && /^[A-Za-z0-9_-]{4,64}$/.test(cfParam.trim())) {
        returnedOrderId = cfParam.trim();
        params.delete('cf_order_id');
        const nextSearch = params.toString();
        window.history.replaceState({}, '', `${window.location.pathname}${nextSearch ? `?${nextSearch}` : ''}`);
      }
    } catch {
      // Ignore URL parse errors
    }

    if (returnedOrderId) {
      const returnedPending: PendingPricingOrder = {
        order_id: '',
        cashfree_order_id: returnedOrderId,
        plan_id: selectedPlanId,
      };
      setPendingOrder(returnedPending);
      void handleVerifyOrSync(returnedPending, false);
      return;
    }

    try {
      const raw = window.sessionStorage.getItem(getPendingPricingKey(user.user_id));
      if (raw) {
        const parsed = JSON.parse(raw) as PendingPricingOrder;
        if (parsed?.cashfree_order_id) setPendingOrder(parsed);
      }
    } catch {
      // Ignore parse errors
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user?.user_id]);

  useEffect(() => {
    return () => stopPolling();
  }, []);

  useEffect(() => {
    setAppliedCoupon(null);
    setUseCoins(false);
    setCheckoutError(null);
    setCheckoutSuccess(null);
  }, [selectedPlanId]);

  const plans = data?.plans ?? [];
  const upTgtPlan = plans.find((p) => p.plan_id === 'up_tgt_pass') ?? null;
  const allExamPlan = plans.find((p) => p.plan_id === 'all_exam_pass') ?? null;
  const selectedPlan: PricingPlanSummary | null =
    plans.find((p) => p.plan_id === selectedPlanId) ?? upTgtPlan ?? null;

  const userSub = data?.user_subscription;
  const activePlanId: PricingPlanId = userSub?.active_plan_id ?? 'free';
  const coinBalance = Math.max(0, Math.floor(userSub?.coin_balance ?? 0));
  const allowPartialCoinDiscount = userSub?.allow_partial_coin_discount !== false;

  const isSelectedPlanAlreadyOwned =
    Boolean(userSub?.is_signed_in) &&
    ((selectedPlanId === 'up_tgt_pass' &&
      (activePlanId === 'up_tgt_pass' || activePlanId === 'all_exam_pass')) ||
      (selectedPlanId === 'all_exam_pass' && activePlanId === 'all_exam_pass'));

  const baseAmountInr = selectedPlan ? Math.max(1, Math.round(selectedPlan.price_inr)) : 279;
  const afterCouponInr = appliedCoupon ? appliedCoupon.final_amount_inr : baseAmountInr;
  const isFreeWithCoupon = Boolean(appliedCoupon?.is_free_unlock && afterCouponInr === 0);
  const canUnlockFreeWithCoins = Boolean(
    user && !isSelectedPlanAlreadyOwned && !isFreeWithCoupon && !appliedCoupon && coinBalance >= baseAmountInr
  );
  const maxPartialCoinsUsable =
    allowPartialCoinDiscount && afterCouponInr > 1
      ? Math.min(coinBalance, afterCouponInr - 1)
      : 0;
  const coinsDiscountInr =
    !isSelectedPlanAlreadyOwned && !isFreeWithCoupon && !canUnlockFreeWithCoins && useCoins
      ? maxPartialCoinsUsable
      : 0;
  const finalAmountInr = canUnlockFreeWithCoins
    ? 0
    : Math.max(0, afterCouponInr - coinsDiscountInr);

  function scrollToPlans() {
    plansSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  function selectPaidPlanAndScroll(planId: 'up_tgt_pass' | 'all_exam_pass') {
    setSelectedPlanId(planId);
    setCheckoutError(null);
    setCheckoutSuccess(null);
    window.setTimeout(() => {
      checkoutSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }, 60);
  }

  async function handleValidateCoupon(e: FormEvent) {
    e.preventDefault();
    setCheckoutError(null);
    setCheckoutSuccess(null);
    const code = couponInput.trim().toUpperCase();
    if (!code) {
      setCheckoutError('Enter a coupon code first.');
      return;
    }
    if (!user) {
      onNavigate(`/login?next=${encodeURIComponent('/pricing')}`);
      return;
    }
    setValidatingCoupon(true);
    try {
      const result = await studentApi.validateCoupon({
        code,
        scope: 'all_access',
        plan_id: selectedPlanId,
      });
      setAppliedCoupon(result);
      setCouponInput(result.code);
    } catch (err) {
      setAppliedCoupon(null);
      setCheckoutError(err instanceof Error ? err.message : 'Unable to apply coupon code.');
    } finally {
      setValidatingCoupon(false);
    }
  }

  async function handleUnlockWithCoupon() {
    if (!appliedCoupon || !isFreeWithCoupon || processing) return;
    if (!user) {
      onNavigate(`/login?next=${encodeURIComponent('/pricing')}`);
      return;
    }
    setProcessing(true);
    setCheckoutError(null);
    setCheckoutSuccess(null);
    try {
      const res = await studentApi.redeemCoupon({
        code: appliedCoupon.code,
        scope: 'all_access',
        plan_id: selectedPlanId,
      });
      clearPendingStorage();
      setAppliedCoupon(null);
      setCouponInput('');
      setCheckoutSuccess(res.message);
      onNotify?.(res.message);
      await fetchPricing(true);
    } catch (err) {
      setCheckoutError(err instanceof Error ? err.message : 'Unable to unlock with coupon.');
    } finally {
      setProcessing(false);
    }
  }

  async function handleUnlockWithCoins() {
    if (!canUnlockFreeWithCoins || processing) return;
    if (!user) {
      onNavigate(`/login?next=${encodeURIComponent('/pricing')}`);
      return;
    }
    setProcessing(true);
    setCheckoutError(null);
    setCheckoutSuccess(null);
    try {
      const res = await studentApi.redeemPassWithCoins(selectedPlanId);
      clearPendingStorage();
      setUseCoins(false);
      setCheckoutSuccess(res.message);
      onNotify?.(res.message);
      await fetchPricing(true);
    } catch (err) {
      setCheckoutError(err instanceof Error ? err.message : 'Unable to redeem pass with coins.');
    } finally {
      setProcessing(false);
    }
  }

  async function handlePayWithCashfree() {
    if (processing || isSelectedPlanAlreadyOwned) return;
    if (!user) {
      onNavigate(`/login?next=${encodeURIComponent('/pricing')}`);
      return;
    }

    completedRef.current = false;
    stopPolling();
    setProcessing(true);
    setCheckoutError(null);
    setCheckoutSuccess(null);

    try {
      const sdkLoaded = await loadCashfreeCheckoutScript();
      const CashfreeCtor = (window as CashfreeWindow).Cashfree;
      if (!sdkLoaded || !CashfreeCtor) {
        throw new Error('Unable to load Cashfree Checkout SDK. Please check your connection and retry.');
      }

      const order = await studentApi.createPaymentOrder({
        scope: 'all_access',
        plan_id: selectedPlanId,
        coupon_code: appliedCoupon?.code ?? null,
        use_coins: useCoins && coinsDiscountInr > 0,
      });

      if (!order?.payment_session_id || !order?.cashfree_order_id) {
        throw new Error('Cashfree payment session could not be initialized. Please retry.');
      }

      const pending: PendingPricingOrder = {
        order_id: order.order_id,
        cashfree_order_id: order.cashfree_order_id,
        plan_id: selectedPlanId,
      };
      setPendingOrder(pending);
      try {
        window.sessionStorage.setItem(getPendingPricingKey(user.user_id), JSON.stringify(pending));
      } catch {
        // Ignore storage failures
      }

      let pollCount = 0;
      pollTimerRef.current = window.setInterval(() => {
        pollCount += 1;
        if (completedRef.current || pollCount > 120) {
          stopPolling();
          return;
        }
        void handleVerifyOrSync(pending, true);
      }, 3000);

      const cashfree = CashfreeCtor({ mode: order.cashfree_mode });
      const checkoutResult = await cashfree.checkout({
        paymentSessionId: order.payment_session_id,
        redirectTarget: '_modal',
      });

      if (completedRef.current) return;
      stopPolling();

      if (checkoutResult?.redirect) return;

      const confirmed = await handleVerifyOrSync(pending, !checkoutResult?.paymentDetails);
      if (!confirmed && checkoutResult?.error?.message) {
        setCheckoutError(checkoutResult.error.message);
      }
      setProcessing(false);
    } catch (err) {
      stopPolling();
      setProcessing(false);
      setCheckoutError(err instanceof Error ? err.message : 'Unable to start Cashfree checkout.');
    }
  }

  const stats = data?.catalog_stats;
  const upTgtPrice = upTgtPlan?.price_inr ?? 279;
  const upTgtMrp = upTgtPlan?.mrp_inr ?? 999;
  const allExamPrice = allExamPlan?.price_inr ?? 499;
  const maxDiscountPct = Math.max(
    upTgtMrp > upTgtPrice ? Math.round(((upTgtMrp - upTgtPrice) / upTgtMrp) * 100) : 72,
    allExamPlan && allExamPlan.mrp_inr > allExamPlan.price_inr
      ? Math.round(((allExamPlan.mrp_inr - allExamPlan.price_inr) / allExamPlan.mrp_inr) * 100)
      : 75
  );

  const comparisonRows: ComparisonRow[] = [
    {
      feature: 'UP TGT Topic Wise Tests',
      detail: `${stats?.topic_subfolders ?? 8} subject subfolders (${stats?.topic_wise_tests ?? 17} tests)`,
      free: 'Sample Tests Only',
      upTgt: 'All Unlocked',
      allExam: 'All Unlocked',
    },
    {
      feature: 'UP TGT Full Mock Tests',
      detail: `${stats?.full_mock_tests ?? 14} timed multi-section CBT papers`,
      free: 'Sample Only',
      upTgt: 'All Unlocked',
      allExam: 'All Unlocked',
    },
    {
      feature: 'UP TGT Practice Sets',
      detail: `${stats?.practice_set_tests ?? 8} exam-pattern sets (+3 / -1)`,
      free: 'Sample Only',
      upTgt: 'All Unlocked',
      allExam: 'All Unlocked',
    },
    {
      feature: 'All-India PE Exams Access',
      detail: 'UP PGT, LT Grade, UGC NET Paper 2, KVS, NVS, DSSSB, EMRS & B.P.Ed.',
      free: false,
      upTgt: false,
      allExam: 'Included as Added',
      highlight: true,
    },
    {
      feature: 'Daily Questions Challenge',
      detail: 'Curated bilingual MCQs refreshed daily at 12:00 AM IST',
      free: '10 Questions / day',
      upTgt: '20 Questions / day',
      allExam: '20 Questions / day',
      highlight: true,
    },
    {
      feature: 'Weekly Leaderboard & Streaks',
      detail: 'Mon–Sun IST national ranking & accuracy tracking',
      free: 'Standard (10 Qs/day)',
      upTgt: 'Pro Tier (2x Daily Pts)',
      allExam: 'Pro Tier (2x Daily Pts)',
      highlight: true,
    },
    {
      feature: 'Bilingual CBT Interface',
      detail: 'Instant English & हिन्दी toggle during live exams',
      free: true,
      upTgt: true,
      allExam: true,
    },
    {
      feature: 'Detailed Explanations & Review',
      detail: 'Server-verified answer keys unlocked after submission',
      free: 'On Free Tests',
      upTgt: 'All UP TGT Tests',
      allExam: 'All Exam Series',
    },
    {
      feature: 'Negative Marking (+3 / -1) Analytics',
      detail: 'Section accuracy, speed & deduction breakdown',
      free: true,
      upTgt: true,
      allExam: true,
    },
    {
      feature: 'Single-Test Purchase Option',
      detail: 'Buy individual papers without a pass',
      free: `₹${data?.single_test_price_inr ?? 21} / test`,
      upTgt: 'All UP TGT Included',
      allExam: 'All Exams Included',
    },
    {
      feature: 'Plan Validity',
      free: 'Forever',
      upTgt: '365 Days',
      allExam: '365 Days',
    },
  ];

  const heroContent = (
    <div className="relative overflow-hidden bg-gradient-to-br from-[#141736] via-[#2F154D] to-[#7A186F] text-white">
      {/* Subtle architectural grid & radial atmospheric lighting */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 opacity-[0.14]"
        style={{
          backgroundImage:
            'linear-gradient(to right, rgba(255,255,255,0.22) 1px, transparent 1px), linear-gradient(to bottom, rgba(255,255,255,0.22) 1px, transparent 1px)',
          backgroundSize: '44px 44px',
        }}
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -top-28 right-0 h-80 w-80 rounded-full bg-[#FACC15]/15 blur-3xl"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -bottom-32 left-10 h-72 w-72 rounded-full bg-[#C026D3]/25 blur-3xl"
      />

      <div
        className={`relative mx-auto max-w-6xl ${
          embeddedInWorkspace
            ? 'px-6 py-8 sm:px-9 sm:py-10'
            : 'px-4 py-12 sm:px-6 sm:py-16 lg:px-8 lg:py-18'
        }`}
      >
        <div className="grid grid-cols-1 items-stretch gap-8 lg:grid-cols-12 lg:gap-10">
          {/* Left 7 Columns: Editorial Headline & Primary Actions */}
          <div className="flex flex-col justify-between lg:col-span-7">
            <div>
              <p className="text-xs font-semibold tracking-wide text-[#FACC15]">
                The Physical Education · Exam Passes &amp; Plans
              </p>
              <h1 className="mt-3 text-3xl font-extrabold leading-[1.12] tracking-[-0.025em] text-white sm:text-[40px] [text-wrap:balance]">
                Crack UP TGT &amp; All-India Physical Education Exams with One Pass
              </h1>
              <p className="mt-4 max-w-xl text-sm leading-relaxed text-white/80 sm:text-[15.5px]">
                Unlock every timed bilingual CBT mock test, topic-wise series, and practice set for 365 days. Every paid pass also doubles your Daily Challenge from 10 to 20 questions/day for the Weekly Leaderboard.
              </p>

              {/* Action Row */}
              <div className="mt-6 flex flex-wrap items-center gap-3">
                <button
                  type="button"
                  onClick={scrollToPlans}
                  className="inline-flex items-center gap-2 rounded-xl bg-white px-5 py-3 text-sm font-bold text-[#1A1D3D] shadow-sm transition hover:bg-[#F7F8FC] whitespace-nowrap shrink-0 cursor-pointer"
                >
                  Explore Plans
                  <ArrowDown className="h-4 w-4 text-[#8A1C7C]" />
                </button>
                <button
                  type="button"
                  onClick={() => onNavigate('/daily-challenge')}
                  className="inline-flex items-center gap-2 rounded-xl border border-white/25 bg-white/10 px-5 py-3 text-sm font-semibold text-white backdrop-blur-sm transition hover:bg-white/15 whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <Flame className="h-4 w-4 text-[#FACC15]" />
                  Try Daily Challenge
                </button>
              </div>
            </div>

            {/* Clean unboxed trust strip */}
            <div className="mt-7 flex flex-wrap items-center gap-x-4 gap-y-1.5 border-t border-white/15 pt-4 text-xs font-medium text-white/80">
              <span>365-Day Validity</span>
              <span aria-hidden="true" className="text-white/35">·</span>
              <span>Instant Cashfree UPI &amp; Card Activation</span>
              <span aria-hidden="true" className="text-white/35">·</span>
              <span>English &amp; हिन्दी Real CBT</span>
              <span aria-hidden="true" className="text-white/35">·</span>
              <span>No Auto-Renewal</span>
            </div>
          </div>

          {/* Right 5 Columns: Live Platform Snapshot & Account Status Panel */}
          <div className="flex flex-col justify-between rounded-2xl border border-white/15 bg-white/[0.08] p-5 backdrop-blur-md sm:p-6 lg:col-span-5">
            {/* Top Status / Entry Value Anchor */}
            <div className="border-b border-white/15 pb-4">
              {userSub?.is_signed_in ? (
                <div>
                  <div className="flex items-center justify-between gap-2 text-xs text-white/75">
                    <span>Your Active Membership</span>
                    <button
                      type="button"
                      onClick={() => onNavigate('/subscriptions')}
                      className="font-semibold text-[#FACC15] hover:underline whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      My Subscriptions →
                    </button>
                  </div>
                  <div className="mt-1.5 flex flex-wrap items-baseline justify-between gap-2">
                    <span className="text-xl font-extrabold tracking-tight text-white">
                      {userSub.active_plan_name}
                    </span>
                    <span className="text-xs font-semibold text-[#FACC15] tabular-nums">
                      {userSub.daily_challenge_quota} Daily Qs / day
                    </span>
                  </div>
                  <p className="mt-1 text-xs text-white/75">
                    {userSub.expires_at
                      ? `Valid until ${new Date(userSub.expires_at).toLocaleDateString('en-IN', {
                          day: 'numeric',
                          month: 'short',
                          year: 'numeric',
                        })}`
                      : `Upgrade anytime to unlock all ${stats?.paid_tests ?? 35} paid CBT tests and 20 daily questions.`}
                  </p>
                </div>
              ) : (
                <div>
                  <div className="flex items-center justify-between gap-2 text-xs text-white/75">
                    <span>Launch Pass Pricing</span>
                    <span className="font-semibold text-[#FACC15] tabular-nums">
                      Save up to {maxDiscountPct}%
                    </span>
                  </div>
                  <div className="mt-1.5 flex items-baseline gap-2.5 tabular-nums">
                    <span className="text-3xl font-extrabold tracking-tight text-white">
                      ₹{upTgtPrice}
                    </span>
                    <span className="text-sm font-medium text-white/50 line-through">
                      ₹{upTgtMrp}
                    </span>
                    <span className="text-xs font-medium text-white/80">/ 365 days</span>
                  </div>
                  <p className="mt-1 text-xs text-white/75 tabular-nums">
                    Under ₹{(upTgtPrice / 365).toFixed(2)}/day for full UP TGT series · All Exams ₹{allExamPrice}/year
                  </p>
                </div>
              )}
            </div>

            {/* 2x2 Crisp Tabular Live Catalog Stats */}
            <div className="grid grid-cols-2 gap-x-5 gap-y-4 py-5 tabular-nums">
              <div>
                <div className="text-2xl font-extrabold tracking-tight text-white">
                  {stats?.published_tests ?? 39}
                </div>
                <div className="mt-0.5 text-xs text-white/75">Published CBT Tests</div>
              </div>
              <div>
                <div className="text-2xl font-extrabold tracking-tight text-white">
                  {(stats?.total_questions ?? 2269).toLocaleString('en-IN')}+
                </div>
                <div className="mt-0.5 text-xs text-white/75">Bilingual MCQs</div>
              </div>
              <div>
                <div className="text-2xl font-extrabold tracking-tight text-[#FACC15]">
                  20 Qs
                </div>
                <div className="mt-0.5 text-xs text-white/75">Paid Daily Challenge (vs 10)</div>
              </div>
              <div>
                <div className="text-2xl font-extrabold tracking-tight text-white">
                  Weekly
                </div>
                <div className="mt-0.5 text-xs text-white/75">All-India Leaderboard</div>
              </div>
            </div>

            {/* Bottom Quick CTA Strip */}
            <div className="border-t border-white/15 pt-4">
              {activePlanId === 'all_exam_pass' ? (
                <button
                  type="button"
                  onClick={() => onNavigate('/mock-tests')}
                  className="flex w-full items-center justify-between text-xs font-semibold text-[#FACC15] hover:text-white transition cursor-pointer"
                >
                  <span>Full All-Exam access active — Open Mock Tests</span>
                  <ArrowRight className="h-4 w-4 shrink-0" />
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() =>
                    selectPaidPlanAndScroll(
                      activePlanId === 'up_tgt_pass' ? 'all_exam_pass' : 'up_tgt_pass'
                    )
                  }
                  className="flex w-full items-center justify-between text-xs font-semibold text-[#FACC15] hover:text-white transition cursor-pointer"
                >
                  <span>
                    {activePlanId === 'up_tgt_pass'
                      ? `Upgrade to All Exam Pass (₹${allExamPrice})`
                      : `Fast checkout: Unlock UP TGT Pass (₹${upTgtPrice})`}
                  </span>
                  <ArrowRight className="h-4 w-4 shrink-0" />
                </button>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );

  return (
    <div className={embeddedInWorkspace ? 'space-y-10 sm:space-y-12' : 'bg-[#F7F8FC]'}>
      {/* Signature Hero Header — Rounded Card inside Workspace, Full-Bleed Banner when Public */}
      {embeddedInWorkspace ? (
        <section className="overflow-hidden rounded-3xl shadow-[0_20px_50px_-24px_rgba(26,29,61,0.45)]">
          {heroContent}
        </section>
      ) : (
        <section>{heroContent}</section>
      )}

      <div
        className={
          embeddedInWorkspace
            ? 'space-y-12'
            : 'mx-auto max-w-6xl space-y-14 px-4 py-10 sm:px-6 sm:py-14 lg:px-8'
        }
      >
        {loadError && (
          <div className="rounded-xl border border-[#FECACA] bg-[#FEF2F2] p-4 text-sm text-[#991B1B]">
            {loadError}
          </div>
        )}

        {/* Section 1 & 2: Plans Grid (Free + 1. UP TGT Pass + 2. All Exam Test Pass) */}
        <section ref={plansSectionRef} aria-labelledby="plans-heading" className="scroll-mt-20">
          <div className="mb-7 flex flex-wrap items-end justify-between gap-4">
            <div>
              <p className="text-xs font-semibold text-[#8A1C7C]">
                01. Exam Passes &amp; Plans
              </p>
              <h2
                id="plans-heading"
                className="mt-1 text-2xl font-extrabold tracking-[-0.02em] text-[#1A1D3D] sm:text-[28px]"
              >
                Choose Your Preparation Plan
              </h2>
              <p className="mt-1 text-xs text-[#6B7280] sm:text-sm">
                One-time payment for 365 days — no auto-renewal, instant activation via UPI, Card, or Coupon.
              </p>
            </div>
            <div className="text-xs font-medium text-[#4B5563]">
              Need just one paper? Single tests start at{' '}
              <strong className="font-bold text-[#1A1D3D] tabular-nums">
                ₹{data?.single_test_price_inr ?? 21}
              </strong>
            </div>
          </div>

          {loading ? (
            <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
              {[0, 1, 2].map((i) => (
                <div
                  key={i}
                  className="h-[520px] animate-pulse rounded-2xl border border-[#E5E7EB] bg-white p-6"
                />
              ))}
            </div>
          ) : (
            <div className="grid grid-cols-1 items-stretch gap-6 lg:grid-cols-3">
              {plans.map((plan) => {
                const isFree = plan.plan_id === 'free';
                const isUpTgt = plan.plan_id === 'up_tgt_pass';
                const isAllExam = plan.plan_id === 'all_exam_pass';
                const isSelected = plan.plan_id === selectedPlanId;
                const isOwned =
                  Boolean(userSub?.is_signed_in) &&
                  ((isFree && activePlanId === 'free') ||
                    (isUpTgt &&
                      (activePlanId === 'up_tgt_pass' || activePlanId === 'all_exam_pass')) ||
                    (isAllExam && activePlanId === 'all_exam_pass'));
                const discountPct =
                  plan.mrp_inr > plan.price_inr && plan.price_inr > 0
                    ? Math.round(((plan.mrp_inr - plan.price_inr) / plan.mrp_inr) * 100)
                    : 0;
                const perDayLabel =
                  plan.price_inr > 0 ? `₹${(plan.price_inr / 365).toFixed(2)} / day` : 'Always free';

                return (
                  <article
                    key={plan.plan_id}
                    className={`flex flex-col overflow-hidden rounded-2xl bg-white transition ${
                      isUpTgt
                        ? 'border-2 border-[#8A1C7C] shadow-[0_18px_40px_-20px_rgba(138,28,124,0.35)]'
                        : isSelected
                          ? 'border-2 border-[#1A1D3D]'
                          : 'border border-[#E5E7EB]'
                    }`}
                  >
                    {/* Distinctive Tier Header Band */}
                    <div
                      className={`px-6 py-5 ${
                        isUpTgt
                          ? 'bg-gradient-to-r from-[#8A1C7C] to-[#6E1463] text-white'
                          : isAllExam
                            ? 'bg-gradient-to-r from-[#1A1D3D] to-[#2B2252] text-white'
                            : 'border-b border-[#EAECEF] bg-[#F8FAFC] text-[#1A1D3D]'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2 text-xs font-semibold">
                        <span className={isFree ? 'text-[#6B7280]' : 'text-white/80'}>
                          {isFree
                            ? 'Starter Tier'
                            : isUpTgt
                              ? 'Plan 01 · Most Popular'
                              : 'Plan 02 · All-India Value'}
                        </span>
                        {discountPct > 0 && (
                          <span className="font-bold text-[#FACC15] tabular-nums">
                            Save {discountPct}%
                          </span>
                        )}
                      </div>
                      <h3 className="mt-1.5 text-xl font-extrabold tracking-[-0.02em]">
                        {plan.short_name}
                      </h3>
                      <p
                        className={`mt-1.5 min-h-[40px] text-xs leading-relaxed ${
                          isFree ? 'text-[#4B5563]' : 'text-white/80'
                        }`}
                      >
                        {plan.tagline}
                      </p>
                    </div>

                    {/* Card Body */}
                    <div className="flex flex-1 flex-col p-6">
                      {/* Price Block */}
                      <div className="border-b border-[#F3F4F6] pb-5">
                        <div className="flex items-baseline gap-2.5 tabular-nums">
                          <span className="text-4xl font-extrabold tracking-tight text-[#1A1D3D]">
                            {plan.price_inr === 0 ? '₹0' : `₹${plan.price_inr}`}
                          </span>
                          {plan.mrp_inr > plan.price_inr && (
                            <span className="text-sm font-medium text-[#9CA3AF] line-through">
                              ₹{plan.mrp_inr}
                            </span>
                          )}
                          <span className="text-xs font-medium text-[#6B7280]">
                            / {plan.validity_label}
                          </span>
                        </div>
                        <div className="mt-2 flex flex-wrap items-center gap-x-2 text-xs text-[#4B5563] tabular-nums">
                          <span>{perDayLabel}</span>
                          <span aria-hidden="true" className="text-[#D1D5DB]">·</span>
                          <span
                            className={`font-semibold ${
                              isFree ? 'text-[#4B5563]' : 'text-[#8A1C7C]'
                            }`}
                          >
                            {plan.daily_challenge_quota} Daily Questions / day
                          </span>
                        </div>
                      </div>

                      {/* Scope Line */}
                      <p className="mt-4 text-xs font-bold text-[#1A1D3D]">
                        {plan.exam_scope_label}
                      </p>

                      {/* Highlights List */}
                      <ul className="mt-3.5 flex-1 space-y-2.5 text-xs leading-relaxed text-[#374151]">
                        {plan.highlights.map((item) => (
                          <li key={item} className="flex items-start gap-2.5">
                            <Check
                              className={`mt-0.5 h-4 w-4 shrink-0 ${
                                isAllExam ? 'text-[#1A1D3D]' : 'text-[#8A1C7C]'
                              }`}
                            />
                            <span>{item}</span>
                          </li>
                        ))}
                      </ul>

                      {/* Plan Action Button */}
                      <div className="mt-6 pt-2">
                        {isFree ? (
                          <button
                            type="button"
                            onClick={() => onNavigate(user ? '/daily-challenge' : '/register')}
                            className="inline-flex w-full items-center justify-center gap-2 rounded-xl border border-[#D1D5DB] bg-white px-4 py-3 text-sm font-semibold text-[#1A1D3D] transition hover:border-[#8A1C7C] hover:text-[#8A1C7C] whitespace-nowrap cursor-pointer"
                          >
                            {user ? 'Try Daily 10 Questions' : 'Create Free Account'}
                            <ArrowRight className="h-4 w-4" />
                          </button>
                        ) : isOwned ? (
                          <button
                            type="button"
                            onClick={() => onNavigate('/mock-tests')}
                            className="inline-flex w-full items-center justify-center gap-2 rounded-xl border border-[#BBF7D0] bg-[#ECFDF5] px-4 py-3 text-sm font-semibold text-[#15803D] whitespace-nowrap cursor-pointer"
                          >
                            <CheckCircle2 className="h-4 w-4" />
                            Active Pass — Open Mock Tests
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={() =>
                              selectPaidPlanAndScroll(
                                isAllExam ? 'all_exam_pass' : 'up_tgt_pass'
                              )
                            }
                            className={`inline-flex w-full items-center justify-center gap-2 rounded-xl px-4 py-3 text-sm font-bold text-white transition whitespace-nowrap cursor-pointer ${
                              isUpTgt
                                ? 'bg-[#8A1C7C] hover:bg-[#6E1463]'
                                : 'bg-[#1A1D3D] hover:bg-[#11132A]'
                            }`}
                          >
                            {activePlanId === 'up_tgt_pass' && isAllExam
                              ? `Upgrade to All Exam Pass · ₹${plan.price_inr}`
                              : `Get ${plan.short_name} · ₹${plan.price_inr}`}
                            <ArrowRight className="h-4 w-4" />
                          </button>
                        )}
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </section>

        {/* Live Instant Checkout & Coupon Panel */}
        {!loading && selectedPlan && (
          <section
            ref={checkoutSectionRef}
            aria-labelledby="checkout-heading"
            className="overflow-hidden rounded-2xl border border-[#E5E7EB] bg-white"
          >
            <div className="grid grid-cols-1 lg:grid-cols-12">
              {/* Left 7 Cols: Plan Switcher & Coupon */}
              <div className="p-6 sm:p-8 lg:col-span-7">
                <p className="text-xs font-semibold text-[#8A1C7C]">
                  02. Instant Pass Activation
                </p>
                <h2 id="checkout-heading" className="mt-1 text-xl font-extrabold tracking-[-0.02em] text-[#1A1D3D] sm:text-2xl">
                  Checkout &amp; Coupon Redemption
                </h2>
                <p className="mt-1.5 text-xs leading-relaxed text-[#4B5563] sm:text-sm">
                  Select UP TGT Pass or All Exam Test Pass below, apply any launch coupon code, and unlock immediately via Cashfree UPI, Cards, or NetBanking.
                </p>

                {/* Interactive Plan Toggle */}
                <div className="mt-5 grid grid-cols-1 gap-3 sm:grid-cols-2">
                  {(['up_tgt_pass', 'all_exam_pass'] as const).map((pid) => {
                    const p = plans.find((x) => x.plan_id === pid);
                    if (!p) return null;
                    const active = selectedPlanId === pid;
                    return (
                      <button
                        key={pid}
                        type="button"
                        onClick={() => setSelectedPlanId(pid)}
                        className={`rounded-xl border p-4 text-left transition cursor-pointer ${
                          active
                            ? 'border-2 border-[#8A1C7C] bg-[#FDF2FA]'
                            : 'border-[#E5E7EB] bg-white hover:border-[#D6A6CF]'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-sm font-bold text-[#1A1D3D]">{p.short_name}</span>
                          <span className="text-sm font-extrabold text-[#8A1C7C] tabular-nums">
                            ₹{p.price_inr}
                          </span>
                        </div>
                        <p className="mt-1 text-xs text-[#4B5563] tabular-nums">
                          {p.validity_label} · {p.daily_challenge_quota} Daily Qs
                        </p>
                      </button>
                    );
                  })}
                </div>

                {/* Coupon Form */}
                <form onSubmit={(e) => void handleValidateCoupon(e)} className="mt-6">
                  <label
                    htmlFor="pricing-coupon-input"
                    className="flex items-center gap-1.5 text-xs font-semibold text-[#1A1D3D]"
                  >
                    <Tag className="h-3.5 w-3.5 text-[#8A1C7C]" />
                    Have a Coupon Code?
                  </label>
                  <div className="mt-2 flex gap-2.5">
                    <input
                      id="pricing-coupon-input"
                      type="text"
                      value={couponInput}
                      onChange={(e) => setCouponInput(e.target.value.toUpperCase())}
                      placeholder="Enter coupon (e.g. PE50)"
                      disabled={validatingCoupon || processing || isSelectedPlanAlreadyOwned}
                      className="min-w-0 flex-1 rounded-xl border border-[#D1D5DB] bg-white px-3.5 py-2.5 text-xs font-semibold tracking-wide text-[#111318] outline-none focus:border-[#8A1C7C]"
                    />
                    <button
                      type="submit"
                      disabled={
                        validatingCoupon ||
                        processing ||
                        isSelectedPlanAlreadyOwned ||
                        !couponInput.trim()
                      }
                      className="rounded-xl border border-[#8A1C7C] bg-white px-5 py-2.5 text-xs font-bold text-[#8A1C7C] transition hover:bg-[#FDF2FA] disabled:opacity-50 whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      {validatingCoupon ? 'Checking…' : 'Apply'}
                    </button>
                  </div>
                </form>

                {appliedCoupon && (
                  <div className="mt-3 flex items-center justify-between gap-2 rounded-xl border border-[#BBF7D0] bg-[#ECFDF5] px-3.5 py-2.5 text-xs text-[#15803D]">
                    <div className="flex items-center gap-2">
                      <CheckCircle2 className="h-4 w-4 shrink-0" />
                      <span>
                        <strong>{appliedCoupon.code}</strong> applied — saves ₹{appliedCoupon.discount_inr}
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setAppliedCoupon(null);
                        setCouponInput('');
                      }}
                      aria-label="Remove coupon"
                      className="text-[#15803D] hover:text-[#14532D] cursor-pointer"
                    >
                      <X className="h-4 w-4" />
                    </button>
                  </div>
                )}

                {/* Referral Coins Wallet Strip */}
                <div className="mt-5 rounded-xl border border-[#E5E7EB] bg-[#F8FAFC] p-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <Coins className="h-4 w-4 text-[#8A1C7C]" />
                      <span className="text-xs font-bold text-[#1A1D3D]">
                        Referral Coins Wallet
                      </span>
                      {user && (
                        <span className="text-xs font-extrabold text-[#8A1C7C] tabular-nums">
                          · {coinBalance} Coins (₹{coinBalance})
                        </span>
                      )}
                    </div>
                    <button
                      type="button"
                      onClick={() => onNavigate('/refer')}
                      className="inline-flex items-center gap-1 text-xs font-semibold text-[#8A1C7C] hover:text-[#6E1463] cursor-pointer whitespace-nowrap"
                    >
                      <Gift className="h-3.5 w-3.5" />
                      Earn Free Coins
                    </button>
                  </div>

                  {!user ? (
                    <p className="mt-1.5 text-xs text-[#4B5563]">
                      Invite classmates via Refer &amp; Earn (1 Coin = ₹1) to discount or unlock any Pass 100% free.
                    </p>
                  ) : isSelectedPlanAlreadyOwned ? (
                    <p className="mt-1.5 text-xs text-[#4B5563]">
                      You already own this pass. Keep earning coins on{' '}
                      <button
                        type="button"
                        onClick={() => onNavigate('/refer')}
                        className="font-semibold text-[#8A1C7C] underline cursor-pointer"
                      >
                        Refer &amp; Earn
                      </button>{' '}
                      for future upgrades.
                    </p>
                  ) : canUnlockFreeWithCoins ? (
                    <p className="mt-1.5 text-xs font-medium text-[#15803D] tabular-nums">
                      You have enough coins ({coinBalance} available) to unlock {selectedPlan.short_name} completely free for {baseAmountInr} Coins!
                    </p>
                  ) : coinBalance > 0 && allowPartialCoinDiscount && maxPartialCoinsUsable > 0 && !isFreeWithCoupon ? (
                    <label className="mt-2.5 flex cursor-pointer items-center justify-between gap-3 rounded-lg border border-[#E5E7EB] bg-white px-3 py-2.5 text-xs">
                      <span className="flex items-center gap-2 font-medium text-[#1A1D3D]">
                        <input
                          type="checkbox"
                          checked={useCoins}
                          disabled={processing}
                          onChange={(e) => setUseCoins(e.target.checked)}
                          className="h-4 w-4 rounded accent-[#8A1C7C]"
                        />
                        <span>
                          Apply <strong className="tabular-nums">{maxPartialCoinsUsable} Coins</strong> for instant{' '}
                          <strong className="text-[#15803D] tabular-nums">₹{maxPartialCoinsUsable} OFF</strong>
                        </span>
                      </span>
                      <span className="text-[11px] text-[#6B7280] tabular-nums">
                        {baseAmountInr - coinBalance > 0
                          ? `${baseAmountInr - coinBalance} more for free pass`
                          : 'Max applied'}
                      </span>
                    </label>
                  ) : (
                    <p className="mt-1.5 text-xs text-[#4B5563] tabular-nums">
                      {coinBalance === 0
                        ? `You have 0 Coins right now. Share your invite link to earn +10 Coins on friend signups & up to +125 Coins when friends subscribe.`
                        : `Need ${Math.max(0, baseAmountInr - coinBalance)} more Coins to unlock ${selectedPlan.short_name} free.`}
                    </p>
                  )}
                </div>
              </div>

              {/* Right 5 Cols: Tinted Order Summary with Comfortable Spacing */}
              <div className="flex flex-col justify-between gap-6 border-t border-[#EAECEF] bg-[#FAF8FC] p-6 sm:p-8 lg:col-span-5 lg:border-t-0 lg:border-l">
                <div>
                  <div className="text-xs font-bold text-[#6B7280]">Order Summary</div>
                  <div className="mt-4 space-y-2.5 text-xs text-[#4B5563] tabular-nums sm:text-sm">
                    <div className="flex justify-between gap-2">
                      <span className="font-semibold text-[#1A1D3D]">{selectedPlan.short_name}</span>
                      <span className="font-semibold text-[#1A1D3D]">₹{baseAmountInr}</span>
                    </div>
                    <div className="flex justify-between gap-2 text-xs text-[#6B7280]">
                      <span>Daily Challenge Bonus</span>
                      <span className="font-semibold text-[#15803D]">20 Qs / day</span>
                    </div>
                    <div className="flex justify-between gap-2 text-xs text-[#6B7280]">
                      <span>Access Validity</span>
                      <span className="font-medium text-[#1A1D3D]">{selectedPlan.validity_label}</span>
                    </div>
                    {appliedCoupon && appliedCoupon.discount_inr > 0 && (
                      <div className="flex justify-between gap-2 font-medium text-[#15803D]">
                        <span>Coupon ({appliedCoupon.code})</span>
                        <span>-₹{appliedCoupon.discount_inr}</span>
                      </div>
                    )}
                    {canUnlockFreeWithCoins && (
                      <div className="flex justify-between gap-2 font-medium text-[#15803D]">
                        <span>Referral Coins Redemption</span>
                        <span>-{baseAmountInr} Coins</span>
                      </div>
                    )}
                    {coinsDiscountInr > 0 && (
                      <div className="flex justify-between gap-2 font-medium text-[#15803D]">
                        <span>Referral Coins Applied</span>
                        <span>-₹{coinsDiscountInr}</span>
                      </div>
                    )}
                    <div className="flex justify-between border-t border-[#E5E7EB] pt-3.5 text-base font-extrabold text-[#1A1D3D]">
                      <span>Total Payable</span>
                      <span>₹{finalAmountInr}</span>
                    </div>
                  </div>

                  {checkoutError && (
                    <div className="mt-4 rounded-xl border border-[#FECACA] bg-[#FEF2F2] p-3 text-xs font-medium text-[#991B1B]">
                      {checkoutError}
                    </div>
                  )}

                  {checkoutSuccess && (
                    <div className="mt-4 rounded-xl border border-[#BBF7D0] bg-[#ECFDF5] p-3 text-xs font-medium text-[#15803D]">
                      {checkoutSuccess}
                    </div>
                  )}
                </div>

                <div className="space-y-3">
                  {!user ? (
                    <button
                      type="button"
                      onClick={() => onNavigate(`/login?next=${encodeURIComponent('/pricing')}`)}
                      className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-[#8A1C7C] px-4 py-3 text-sm font-bold text-white transition hover:bg-[#6E1463] cursor-pointer"
                    >
                      <Lock className="h-4 w-4" />
                      Sign In to Activate {selectedPlan.short_name}
                    </button>
                  ) : isSelectedPlanAlreadyOwned ? (
                    <button
                      type="button"
                      onClick={() => onNavigate('/mock-tests')}
                      className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-[#15803D] px-4 py-3 text-sm font-bold text-white transition hover:bg-[#166534] cursor-pointer"
                    >
                      <CheckCircle2 className="h-4 w-4" />
                      Already Active — Start Attempting Tests
                    </button>
                  ) : isFreeWithCoupon ? (
                    <button
                      type="button"
                      disabled={processing}
                      onClick={() => void handleUnlockWithCoupon()}
                      className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-[#15803D] px-4 py-3 text-sm font-bold text-white transition hover:bg-[#166534] disabled:opacity-50 cursor-pointer"
                    >
                      <CheckCircle2 className="h-4 w-4" />
                      {processing ? 'Activating Pass…' : `Unlock ${selectedPlan.short_name} (₹0)`}
                    </button>
                  ) : canUnlockFreeWithCoins ? (
                    <button
                      type="button"
                      disabled={processing}
                      onClick={() => void handleUnlockWithCoins()}
                      className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-[#15803D] px-4 py-3 text-sm font-bold text-white transition hover:bg-[#166534] disabled:opacity-50 cursor-pointer"
                    >
                      <Coins className="h-4 w-4" />
                      {processing
                        ? 'Unlocking with Coins…'
                        : `Unlock Free with ${baseAmountInr} Coins`}
                    </button>
                  ) : (
                    <>
                      <button
                        type="button"
                        disabled={processing || !data?.payments_configured}
                        onClick={() => void handlePayWithCashfree()}
                        className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-[#8A1C7C] px-4 py-3 text-sm font-bold text-white transition hover:bg-[#6E1463] disabled:cursor-not-allowed disabled:opacity-50 cursor-pointer"
                      >
                        <CreditCard className="h-4 w-4" />
                        {processing
                          ? 'Waiting for Payment Confirmation…'
                          : `Pay ₹${finalAmountInr} Securely`}
                      </button>

                      {data?.payments_configured && (
                        <button
                          type="button"
                          disabled={checkingStatus}
                          onClick={() => void handleVerifyOrSync(pendingOrder, false)}
                          className="inline-flex w-full items-center justify-center gap-1.5 rounded-xl border border-[#D1D5DB] bg-white px-3.5 py-2.5 text-xs font-semibold text-[#1A1D3D] transition hover:border-[#8A1C7C] hover:text-[#8A1C7C] disabled:opacity-50 cursor-pointer"
                        >
                          <RefreshCw className={`h-3.5 w-3.5 ${checkingStatus ? 'animate-spin' : ''}`} />
                          {checkingStatus
                            ? 'Checking Payment Status…'
                            : pendingOrder
                              ? "I've Completed Payment — Verify Status"
                              : 'Already Paid? Verify Payment Status'}
                        </button>
                      )}

                      {!data?.payments_configured && (
                        <p className="rounded-xl border border-[#FDE68A] bg-[#FFFBEB] p-3 text-[11px] leading-relaxed text-[#92400E]">
                          Online Cashfree gateway keys are not active on this preview server yet — apply a valid 100% coupon above to test instant pass activation.
                        </p>
                      )}
                    </>
                  )}

                  <div className="flex items-start gap-2 pt-1 text-[11px] leading-relaxed text-[#6B7280]">
                    <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-[#15803D]" />
                    <span>
                      Server-verified Cashfree payments &amp; coupon discounts. Instant unlock across desktop and mobile.
                    </span>
                  </div>
                </div>
              </div>
            </div>
          </section>
        )}

        {/* Section 3: Detailed Feature Comparison Table */}
        <section aria-labelledby="compare-heading">
          <div className="mb-6">
            <p className="text-xs font-semibold text-[#8A1C7C]">
              03. Side-by-Side Feature Matrix
            </p>
            <h2
              id="compare-heading"
              className="mt-1 text-2xl font-extrabold tracking-[-0.02em] text-[#1A1D3D] sm:text-[26px]"
            >
              Feature Comparison: What Every Subscriber Gets
            </h2>
            <p className="mt-1 text-xs text-[#6B7280] sm:text-sm">
              Compare Free Starter, UP TGT Complete Pass, and All Exam Test Pass across tests, daily questions, and leaderboard perks.
            </p>
          </div>

          <div className="overflow-hidden rounded-2xl border border-[#E5E7EB] bg-white">
            <div className="overflow-x-auto">
              <table className="w-full min-w-[680px] border-collapse text-left">
                <thead>
                  <tr className="border-b border-[#EAECEF]">
                    <th className="w-[40%] bg-[#F8FAFC] px-5 py-4 text-xs font-bold text-[#4B5563]">
                      Feature &amp; Benefit
                    </th>
                    <th className="w-[20%] bg-[#F8FAFC] px-4 py-4 text-center">
                      <div className="text-xs font-bold text-[#1A1D3D]">Free Starter</div>
                      <div className="mt-0.5 text-[11px] font-semibold text-[#6B7280] tabular-nums">
                        ₹0 · Forever
                      </div>
                    </th>
                    <th className="w-[20%] border-t-2 border-t-[#8A1C7C] bg-[#FDF2FA] px-4 py-4 text-center">
                      <div className="text-xs font-extrabold text-[#8A1C7C]">1. UP TGT Pass</div>
                      <div className="mt-0.5 text-[11px] font-bold text-[#1A1D3D] tabular-nums">
                        ₹{upTgtPrice} · 365 Days
                      </div>
                    </th>
                    <th className="w-[20%] border-t-2 border-t-[#1A1D3D] bg-[#F1F3FA] px-4 py-4 text-center">
                      <div className="text-xs font-extrabold text-[#1A1D3D]">2. All Exam Pass</div>
                      <div className="mt-0.5 text-[11px] font-bold text-[#1A1D3D] tabular-nums">
                        ₹{allExamPrice} · 365 Days
                      </div>
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#F3F4F6]">
                  {comparisonRows.map((row) => (
                    <tr
                      key={row.feature}
                      className={`transition hover:bg-[#FAFAFC] ${row.highlight ? 'bg-[#FFFDF7]' : ''}`}
                    >
                      <td className="px-5 py-4">
                        <div className="text-xs font-semibold text-[#1A1D3D] sm:text-[13.5px]">
                          {row.feature}
                        </div>
                        {row.detail && (
                          <div className="mt-0.5 text-[11px] text-[#6B7280]">{row.detail}</div>
                        )}
                      </td>
                      <td className="px-4 py-4 text-center">
                        {renderCellValue(row.free)}
                      </td>
                      <td className="bg-[#FDF2FA]/45 px-4 py-4 text-center">
                        {renderCellValue(row.upTgt, Boolean(row.highlight), 'plum')}
                      </td>
                      <td className="bg-[#F1F3FA]/35 px-4 py-4 text-center">
                        {renderCellValue(row.allExam, Boolean(row.highlight), 'navy')}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </section>

        {/* Daily Challenge (10 Free / 20 Paid) + Weekly Leaderboard Signature Cards */}
        <section className="grid grid-cols-1 gap-6 md:grid-cols-2">
          <div className="flex flex-col justify-between rounded-2xl bg-gradient-to-br from-[#6E1463] via-[#8A1C7C] to-[#4A1254] p-6 text-white sm:p-7">
            <div>
              <div className="inline-flex items-center gap-2 text-xs font-semibold text-[#FACC15]">
                <Flame className="h-4 w-4" />
                Daily Questions Challenge
              </div>
              <h3 className="mt-2.5 text-xl font-extrabold tracking-[-0.02em] text-white [text-wrap:balance]">
                10 Free Questions/Day · Paid Members Get 20
              </h3>
              <p className="mt-2 text-xs leading-relaxed text-white/80 sm:text-sm">
                A fresh balanced bilingual quiz unlocks every midnight IST from our {(stats?.total_questions ?? 2269).toLocaleString('en-IN')}+ verified Physical Education MCQs. Paid Pass holders unlock all 20 questions for double revision and 2× leaderboard points.
              </p>

              <div className="mt-5 flex items-center gap-6 border-t border-white/15 pt-4 tabular-nums">
                <div>
                  <div className="text-lg font-extrabold text-white">10 Qs</div>
                  <div className="text-[11px] text-white/75">Free Account / day</div>
                </div>
                <div className="h-7 w-px bg-white/20" aria-hidden="true" />
                <div>
                  <div className="text-lg font-extrabold text-[#FACC15]">20 Qs</div>
                  <div className="text-[11px] text-white/75">UP TGT &amp; All Exam Pass</div>
                </div>
              </div>
            </div>

            <div className="mt-6">
              <button
                type="button"
                onClick={() => onNavigate('/daily-challenge')}
                className="inline-flex items-center gap-2 rounded-xl bg-white px-4 py-2.5 text-xs font-bold text-[#1A1D3D] transition hover:bg-[#F7F8FC] whitespace-nowrap cursor-pointer sm:text-sm"
              >
                Start Today&apos;s Challenge
                <ArrowRight className="h-4 w-4 text-[#8A1C7C]" />
              </button>
            </div>
          </div>

          <div className="flex flex-col justify-between rounded-2xl bg-gradient-to-br from-[#141736] via-[#1E214A] to-[#2C1A52] p-6 text-white sm:p-7">
            <div>
              <div className="inline-flex items-center gap-2 text-xs font-semibold text-[#FACC15]">
                <Trophy className="h-4 w-4" />
                Weekly Leaderboard
              </div>
              <h3 className="mt-2.5 text-xl font-extrabold tracking-[-0.02em] text-white [text-wrap:balance]">
                Compete Nationwide Every Monday–Sunday
              </h3>
              <p className="mt-2 text-xs leading-relaxed text-white/80 sm:text-sm">
                Earn +10 points per correct Daily Challenge answer plus consecutive-day streak bonuses (up to +25 pts/day). Track your accuracy, streak, and All-India standing live every week.
              </p>

              <div className="mt-5 flex items-center gap-6 border-t border-white/15 pt-4 tabular-nums">
                <div>
                  <div className="text-lg font-extrabold text-white">+10 pts</div>
                  <div className="text-[11px] text-white/75">Per correct answer</div>
                </div>
                <div className="h-7 w-px bg-white/20" aria-hidden="true" />
                <div>
                  <div className="text-lg font-extrabold text-[#FACC15]">+25 pts</div>
                  <div className="text-[11px] text-white/75">Max daily streak bonus</div>
                </div>
              </div>
            </div>

            <div className="mt-6">
              <button
                type="button"
                onClick={() => onNavigate('/leaderboard')}
                className="inline-flex items-center gap-2 rounded-xl border border-white/25 bg-white/10 px-4 py-2.5 text-xs font-bold text-white backdrop-blur-sm transition hover:bg-white/15 whitespace-nowrap cursor-pointer sm:text-sm"
              >
                <Award className="h-4 w-4 text-[#FACC15]" />
                View Weekly Leaderboard
              </button>
            </div>
          </div>
        </section>

        {/* Concise Pricing FAQ */}
        <section className="rounded-2xl border border-[#E5E7EB] bg-white p-6 sm:p-8">
          <h2 className="text-lg font-extrabold tracking-[-0.015em] text-[#1A1D3D] sm:text-xl">
            Frequently Asked Pricing Questions
          </h2>
          <div className="mt-5 grid grid-cols-1 gap-6 md:grid-cols-2">
            <div>
              <h3 className="text-sm font-bold text-[#1A1D3D]">
                What is the difference between UP TGT Pass and All Exam Test Pass?
              </h3>
              <p className="mt-1.5 text-xs leading-relaxed text-[#4B5563]">
                The UP TGT Pass (₹{upTgtPrice}) unlocks every UP TGT Topic Wise Test, Full Mock Test, and Practice Set plus 20 Daily Questions. The All Exam Test Pass (₹{allExamPrice}) includes all of UP TGT plus automatic access to upcoming UP PGT, LT Grade, UGC NET Paper 2, KVS/NVS/DSSSB/EMRS, and B.P.Ed./M.P.Ed. series.
              </p>
            </div>
            <div>
              <h3 className="text-sm font-bold text-[#1A1D3D]">
                How does the Daily 10 vs 20 Questions Challenge work?
              </h3>
              <p className="mt-1.5 text-xs leading-relaxed text-[#4B5563]">
                Every day at 12:00 AM IST, a new 20-question bilingual set is generated across Physical Education topics. Free accounts attempt the first 10 questions; any Paid Pass holder unlocks all 20 questions automatically.
              </p>
            </div>
            <div>
              <h3 className="text-sm font-bold text-[#1A1D3D]">
                Can I upgrade from UP TGT Pass to All Exam Test Pass later?
              </h3>
              <p className="mt-1.5 text-xs leading-relaxed text-[#4B5563]">
                Yes. You can activate the All Exam Test Pass anytime from this page using Cashfree or a coupon code without losing your attempt history, streaks, or saved results.
              </p>
            </div>
            <div>
              <h3 className="text-sm font-bold text-[#1A1D3D]">
                Are there any recurring auto-debit charges?
              </h3>
              <p className="mt-1.5 text-xs leading-relaxed text-[#4B5563]">
                No. All passes are one-time payments valid for 365 days. We never store your card/UPI mandate for automatic renewals.
              </p>
            </div>
          </div>
        </section>
      </div>
    </div>
  );
}
