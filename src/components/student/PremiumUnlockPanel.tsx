import { useEffect, useRef, useState, type FormEvent } from 'react';
import {
  CheckCircle2,
  CreditCard,
  Lock,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  Tag,
  X,
} from 'lucide-react';
import { studentApi } from '../../lib/studentApi.ts';
import type { Profile } from '../../types/database.ts';
import type {
  AllAccessPassSummary,
  CouponValidationResult,
  StudentTestDetailPayload,
} from '../../types/student.ts';

interface CashfreeCheckoutResult {
  error?: { message?: string };
  redirect?: boolean;
  paymentDetails?: { paymentMessage?: string };
}

interface CashfreeInstance {
  checkout: (options: {
    paymentSessionId: string;
    redirectTarget?: '_self' | '_blank' | '_modal';
  }) => Promise<CashfreeCheckoutResult>;
}

export interface CashfreeWindow extends Window {
  Cashfree?: (config: { mode: 'sandbox' | 'production' }) => CashfreeInstance;
}

interface PendingOrderState {
  order_id: string;
  cashfree_order_id: string;
  scope: 'single_test' | 'all_access';
  exam_id: string | null;
}

let cashfreeScriptPromise: Promise<boolean> | null = null;

export function loadCashfreeCheckoutScript(): Promise<boolean> {
  if (typeof window === 'undefined') return Promise.resolve(false);
  if ((window as CashfreeWindow).Cashfree) return Promise.resolve(true);
  if (cashfreeScriptPromise) return cashfreeScriptPromise;

  cashfreeScriptPromise = new Promise<boolean>((resolve) => {
    const existing = document.querySelector<HTMLScriptElement>(
      'script[src="https://sdk.cashfree.com/js/v3/cashfree.js"]'
    );
    if (existing) {
      existing.addEventListener('load', () => resolve(Boolean((window as CashfreeWindow).Cashfree)));
      existing.addEventListener('error', () => resolve(false));
      return;
    }
    const script = document.createElement('script');
    script.src = 'https://sdk.cashfree.com/js/v3/cashfree.js';
    script.async = true;
    script.onload = () => resolve(Boolean((window as CashfreeWindow).Cashfree));
    script.onerror = () => {
      cashfreeScriptPromise = null;
      resolve(false);
    };
    document.body.appendChild(script);
  });
  return cashfreeScriptPromise;
}

function getPendingStorageKey(userId: string, examId: string): string {
  return `tpe_pending_cf_${userId}_${examId}`;
}

export function PremiumUnlockPanel({
  test,
  allAccessPass,
  paymentsConfigured,
  user,
  onNavigate,
  onUnlocked,
}: {
  test: StudentTestDetailPayload['test'];
  allAccessPass: AllAccessPassSummary;
  paymentsConfigured: boolean;
  user: Profile | null;
  onNavigate: (path: string) => void;
  onUnlocked: () => void;
}) {
  const passAvailable = Boolean(allAccessPass?.is_active) && test.included_in_pass !== false;
  const [selectedScope, setSelectedScope] = useState<'single_test' | 'all_access'>('single_test');
  const [couponInput, setCouponInput] = useState('');
  const [appliedCoupon, setAppliedCoupon] = useState<CouponValidationResult | null>(null);
  const [validatingCoupon, setValidatingCoupon] = useState(false);
  const [processing, setProcessing] = useState(false);
  const [checkingStatus, setCheckingStatus] = useState(false);
  const [pendingOrder, setPendingOrder] = useState<PendingOrderState | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const pollTimerRef = useRef<number | null>(null);
  const completedRef = useRef(false);

  const baseAmountInr =
    selectedScope === 'all_access'
      ? Math.max(1, Math.round(allAccessPass.price_inr))
      : Math.max(1, Math.round(test.price_inr));

  const finalAmountInr = appliedCoupon ? appliedCoupon.final_amount_inr : baseAmountInr;
  const isFreeWithCoupon = Boolean(appliedCoupon?.is_free_unlock && finalAmountInr === 0);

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
      window.sessionStorage.removeItem(getPendingStorageKey(user.user_id, test.exam_id));
    } catch {
      // Ignore storage failures
    }
  }

  async function handleVerifyOrSyncPayment(explicitOrder?: PendingOrderState | null, silent = false) {
    if (!user || completedRef.current) return false;
    if (!silent) {
      setCheckingStatus(true);
      setErrorMsg(null);
    }

    try {
      const targetOrder = explicitOrder ?? pendingOrder;
      if (targetOrder?.cashfree_order_id) {
        const res = await studentApi.checkPaymentStatus({
          order_id: targetOrder.order_id,
          cashfree_order_id: targetOrder.cashfree_order_id,
        });
        if (res.paid) {
          completedRef.current = true;
          stopPolling();
          clearPendingStorage();
          setProcessing(false);
          setSuccessMsg(res.message);
          onUnlocked();
          return true;
        }
      }

      if (!silent) {
        const syncRes = await studentApi.syncPayments(targetOrder?.cashfree_order_id);
        if (
          syncRes.has_all_access_pass ||
          syncRes.unlocked_exam_ids.includes(test.exam_id) ||
          syncRes.synced_count > 0
        ) {
          completedRef.current = true;
          stopPolling();
          clearPendingStorage();
          setProcessing(false);
          setSuccessMsg('Payment confirmed! Mock test unlocked.');
          onUnlocked();
          return true;
        }
        setErrorMsg(
          'Payment is not confirmed yet on Cashfree. If you just completed payment, wait 5 seconds and click Verify Payment Status again.'
        );
      }
      return false;
    } catch (err) {
      if (!silent) {
        setErrorMsg(err instanceof Error ? err.message : 'Unable to check payment status.');
      }
      return false;
    } finally {
      if (!silent) {
        setCheckingStatus(false);
      }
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
        const cleanUrl = `${window.location.pathname}${nextSearch ? `?${nextSearch}` : ''}`;
        window.history.replaceState({}, '', cleanUrl);
      }
    } catch {
      // Ignore URL parsing issues
    }

    if (returnedOrderId) {
      const returnPending: PendingOrderState = {
        order_id: '',
        cashfree_order_id: returnedOrderId,
        scope: 'single_test',
        exam_id: test.exam_id,
      };
      setPendingOrder(returnPending);
      void handleVerifyOrSyncPayment(returnPending, false);
      return;
    }

    try {
      const raw = window.sessionStorage.getItem(getPendingStorageKey(user.user_id, test.exam_id));
      if (raw) {
        const parsed = JSON.parse(raw) as PendingOrderState;
        if (parsed?.cashfree_order_id) {
          setPendingOrder(parsed);
        }
      }
    } catch {
      // Ignore parse errors
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user?.user_id, test.exam_id]);

  useEffect(() => {
    return () => {
      stopPolling();
    };
  }, []);

  useEffect(() => {
    setAppliedCoupon(null);
    setErrorMsg(null);
  }, [selectedScope]);

  async function handleValidateCoupon(e: FormEvent) {
    e.preventDefault();
    setErrorMsg(null);
    setSuccessMsg(null);

    const code = couponInput.trim().toUpperCase();
    if (!code) {
      setErrorMsg('Enter a coupon code first.');
      return;
    }

    if (!user) {
      onNavigate(
        `/login?next=${encodeURIComponent(`/mock-tests/${test.slug || test.exam_id}`)}`
      );
      return;
    }

    setValidatingCoupon(true);
    try {
      const result = await studentApi.validateCoupon({
        code,
        scope: selectedScope,
        exam_id: selectedScope === 'single_test' ? test.exam_id : null,
      });
      setAppliedCoupon(result);
      setCouponInput(result.code);
    } catch (err) {
      setAppliedCoupon(null);
      setErrorMsg(err instanceof Error ? err.message : 'Unable to apply coupon code.');
    } finally {
      setValidatingCoupon(false);
    }
  }

  async function handleUnlockWithCoupon() {
    if (!appliedCoupon || !isFreeWithCoupon || processing) return;
    setProcessing(true);
    setErrorMsg(null);
    setSuccessMsg(null);
    try {
      const res = await studentApi.redeemCoupon({
        code: appliedCoupon.code,
        scope: selectedScope,
        exam_id: selectedScope === 'single_test' ? test.exam_id : null,
      });
      clearPendingStorage();
      setSuccessMsg(res.message);
      onUnlocked();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to unlock with coupon.');
    } finally {
      setProcessing(false);
    }
  }

  async function handlePayWithCashfree() {
    if (processing) return;
    if (!user) {
      onNavigate(
        `/login?next=${encodeURIComponent(`/mock-tests/${test.slug || test.exam_id}`)}`
      );
      return;
    }

    completedRef.current = false;
    stopPolling();
    setProcessing(true);
    setErrorMsg(null);
    setSuccessMsg(null);

    try {
      const sdkLoaded = await loadCashfreeCheckoutScript();
      const CashfreeCtor = (window as CashfreeWindow).Cashfree;
      if (!sdkLoaded || !CashfreeCtor) {
        throw new Error('Unable to load Cashfree Checkout SDK. Please check your connection and retry.');
      }

      const order = await studentApi.createPaymentOrder({
        scope: selectedScope,
        exam_id: selectedScope === 'single_test' ? test.exam_id : null,
        coupon_code: appliedCoupon?.code ?? null,
      });

      if (!order?.payment_session_id || !order?.cashfree_order_id) {
        const legacyGateway =
          order && typeof order === 'object' && 'razorpay_order_id' in (order as Record<string, unknown>);
        throw new Error(
          legacyGateway
            ? 'The deployed backend is still returning an older Razorpay response instead of Cashfree. Push/redeploy the latest code to your live host (Vercel) or test on the AI Studio Dev preview.'
            : 'Cashfree payment session could not be initialized. Please refresh the page or ensure the latest backend is deployed.'
        );
      }

      const pending: PendingOrderState = {
        order_id: order.order_id,
        cashfree_order_id: order.cashfree_order_id,
        scope: order.scope,
        exam_id: order.exam_id,
      };
      setPendingOrder(pending);
      try {
        window.sessionStorage.setItem(
          getPendingStorageKey(user.user_id, test.exam_id),
          JSON.stringify(pending)
        );
      } catch {
        // Ignore storage errors
      }

      // Poll Cashfree order status from server every 3s while modal is open
      let pollCount = 0;
      pollTimerRef.current = window.setInterval(() => {
        pollCount += 1;
        if (completedRef.current || pollCount > 120) {
          stopPolling();
          return;
        }
        void handleVerifyOrSyncPayment(pending, true);
      }, 3000);

      const cashfree = CashfreeCtor({ mode: order.cashfree_mode });
      const checkoutResult = await cashfree.checkout({
        paymentSessionId: order.payment_session_id,
        redirectTarget: '_modal',
      });

      if (completedRef.current) {
        return;
      }

      stopPolling();

      if (checkoutResult?.redirect) {
        // Redirecting externally; return_url handler will verify on return
        return;
      }

      // Verify directly with Cashfree backend whether modal finished or was closed after UPI QR
      const confirmed = await handleVerifyOrSyncPayment(pending, !checkoutResult?.paymentDetails);
      if (!confirmed && checkoutResult?.error?.message) {
        setErrorMsg(checkoutResult.error.message);
      }
      setProcessing(false);
    } catch (err) {
      stopPolling();
      setProcessing(false);
      setErrorMsg(err instanceof Error ? err.message : 'Unable to start Cashfree checkout.');
    }
  }

  return (
    <div className="space-y-4">
      {/* Plan Selection */}
      <div className="space-y-2.5">
        <div className="text-[11px] font-bold uppercase tracking-[0.08em] text-[#8A1C7C]">
          Choose Unlock Option
        </div>

        <button
          type="button"
          onClick={() => setSelectedScope('single_test')}
          className={`w-full rounded-xl border p-3.5 text-left transition cursor-pointer ${
            selectedScope === 'single_test'
              ? 'border-[#8A1C7C] bg-[#FDF2FA]'
              : 'border-[#E5E7EB] bg-white hover:border-[#D6A6CF]'
          }`}
        >
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-bold text-[#1A1D3D]">Unlock This Mock Test</span>
            <span className="text-sm font-bold text-[#8A1C7C] tabular-nums">
              {test.mrp_inr > test.price_inr && (
                <span className="mr-1.5 text-xs font-normal text-[#9CA3AF] line-through">
                  ₹{test.mrp_inr}
                </span>
              )}
              ₹{test.price_inr}
            </span>
          </div>
          <p className="mt-1 text-[11px] text-[#4B5563]">
            Lifetime CBT access + bilingual explanations for this paper.
          </p>
        </button>

        {passAvailable && (
          <button
            type="button"
            onClick={() => setSelectedScope('all_access')}
            className={`w-full rounded-xl border p-3.5 text-left transition cursor-pointer ${
              selectedScope === 'all_access'
                ? 'border-[#8A1C7C] bg-[#FDF2FA]'
                : 'border-[#E5E7EB] bg-white hover:border-[#D6A6CF]'
            }`}
          >
            <div className="flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 text-xs font-bold text-[#1A1D3D]">
                <Sparkles className="h-3.5 w-3.5 text-[#8A1C7C]" />
                {allAccessPass.name}
              </span>
              <span className="text-sm font-bold text-[#8A1C7C] tabular-nums">
                {allAccessPass.mrp_inr > allAccessPass.price_inr && (
                  <span className="mr-1.5 text-xs font-normal text-[#9CA3AF] line-through">
                    ₹{allAccessPass.mrp_inr}
                  </span>
                )}
                ₹{allAccessPass.price_inr}
              </span>
            </div>
            <p className="mt-1 text-[11px] text-[#4B5563]">
              {allAccessPass.tagline}
              {allAccessPass.paid_tests_count ? ` (${allAccessPass.paid_tests_count} premium mocks)` : ''}
            </p>
          </button>
        )}
      </div>

      {/* Coupon Code Form */}
      <div className="rounded-xl border border-[#E5E7EB] bg-[#F8F9FA] p-3.5">
        <div className="flex items-center gap-1.5 text-xs font-semibold text-[#1A1D3D]">
          <Tag className="h-3.5 w-3.5 text-[#8A1C7C]" />
          Have a Coupon Code?
        </div>

        <form onSubmit={(e) => void handleValidateCoupon(e)} className="mt-2.5 flex gap-2">
          <input
            type="text"
            value={couponInput}
            onChange={(e) => setCouponInput(e.target.value.toUpperCase())}
            placeholder="Enter code (e.g. TPEFREE100)"
            aria-label="Coupon code"
            disabled={validatingCoupon || processing}
            className="min-w-0 flex-1 rounded-lg border border-[#D1D5DB] bg-white px-3 py-2 text-xs font-semibold uppercase tracking-wide text-[#111318] outline-none focus:border-[#8A1C7C]"
          />
          <button
            type="submit"
            disabled={validatingCoupon || processing || !couponInput.trim()}
            className="rounded-lg border border-[#8A1C7C] bg-white px-3.5 py-2 text-xs font-semibold text-[#8A1C7C] transition hover:bg-[#FDF2FA] disabled:opacity-50 whitespace-nowrap shrink-0 cursor-pointer"
          >
            {validatingCoupon ? 'Checking…' : 'Apply'}
          </button>
        </form>

        {appliedCoupon && (
          <div className="mt-2.5 flex items-center justify-between gap-2 rounded-lg border border-[#BBF7D0] bg-[#ECFDF5] px-3 py-2 text-[11px] text-[#15803D]">
            <div className="flex items-center gap-1.5">
              <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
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
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        )}
      </div>

      {/* Price Summary */}
      <div className="space-y-1.5 border-t border-[#EAECEF] pt-3 text-xs text-[#4B5563] tabular-nums">
        <div className="flex justify-between">
          <span>{selectedScope === 'all_access' ? allAccessPass.name : 'Single Mock Access'}</span>
          <span>₹{baseAmountInr}</span>
        </div>
        {appliedCoupon && appliedCoupon.discount_inr > 0 && (
          <div className="flex justify-between font-medium text-[#15803D]">
            <span>Coupon ({appliedCoupon.code})</span>
            <span>-₹{appliedCoupon.discount_inr}</span>
          </div>
        )}
        <div className="flex justify-between border-t border-[#F3F4F6] pt-2 text-sm font-bold text-[#1A1D3D]">
          <span>Total Payable</span>
          <span>₹{finalAmountInr}</span>
        </div>
      </div>

      {errorMsg && (
        <div className="rounded-xl border border-[#FECACA] bg-[#FEF2F2] p-3 text-xs font-medium text-[#991B1B]">
          {errorMsg}
        </div>
      )}

      {successMsg && (
        <div className="rounded-xl border border-[#BBF7D0] bg-[#ECFDF5] p-3 text-xs font-medium text-[#15803D]">
          {successMsg}
        </div>
      )}

      {/* Action Buttons */}
      {!user ? (
        <button
          type="button"
          onClick={() =>
            onNavigate(
              `/login?next=${encodeURIComponent(`/mock-tests/${test.slug || test.exam_id}`)}`
            )
          }
          className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-[#8A1C7C] px-4 py-3 text-sm font-semibold text-white transition hover:bg-[#6E1463] cursor-pointer"
        >
          <Lock className="h-4 w-4" />
          Sign In to Unlock &amp; Attempt
        </button>
      ) : isFreeWithCoupon ? (
        <button
          type="button"
          disabled={processing}
          onClick={() => void handleUnlockWithCoupon()}
          className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-[#15803D] px-4 py-3 text-sm font-semibold text-white transition hover:bg-[#166534] disabled:opacity-50 cursor-pointer"
        >
          <CheckCircle2 className="h-4 w-4" />
          {processing ? 'Unlocking Access…' : 'Unlock Now with Coupon (₹0)'}
        </button>
      ) : (
        <div className="space-y-2.5">
          <button
            type="button"
            disabled={processing || !paymentsConfigured}
            onClick={() => void handlePayWithCashfree()}
            className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-[#8A1C7C] px-4 py-3 text-sm font-semibold text-white transition hover:bg-[#6E1463] disabled:cursor-not-allowed disabled:opacity-50 cursor-pointer"
          >
            <CreditCard className="h-4 w-4" />
            {processing ? 'Waiting for Payment Confirmation…' : `Pay ₹${finalAmountInr} Securely`}
          </button>

          {paymentsConfigured && (
            <button
              type="button"
              disabled={checkingStatus}
              onClick={() => void handleVerifyOrSyncPayment(pendingOrder, false)}
              className="inline-flex w-full items-center justify-center gap-1.5 rounded-lg border border-[#E5E7EB] bg-white px-3.5 py-2 text-xs font-semibold text-[#1A1D3D] transition hover:border-[#8A1C7C] hover:text-[#8A1C7C] disabled:opacity-50 cursor-pointer"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${checkingStatus ? 'animate-spin' : ''}`} />
              {checkingStatus
                ? 'Checking Cashfree Status…'
                : pendingOrder
                  ? "I've Completed Payment — Verify Status"
                  : 'Already Paid? Verify Payment Status'}
            </button>
          )}

          {!paymentsConfigured && (
            <div className="space-y-2 rounded-xl border border-[#FDE68A] bg-[#FFFBEB] p-3 text-center">
              <p className="text-[11px] leading-relaxed text-[#92400E]">
                Cashfree keys are not active on this server URL yet (set{' '}
                <code className="font-semibold">CASHFREE_APP_ID</code> &amp;{' '}
                <code className="font-semibold">CASHFREE_SECRET_KEY</code> on this deployment, or use a valid 100% coupon above).
              </p>
              <button
                type="button"
                onClick={() => onUnlocked()}
                className="inline-flex w-full items-center justify-center gap-1.5 rounded-lg border border-[#F59E0B] bg-white px-3 py-1.5 text-xs font-semibold text-[#92400E] transition hover:bg-[#FEF3C7] cursor-pointer"
              >
                <RefreshCw className="h-3.5 w-3.5" />
                Refresh Payment Gateway Status
              </button>
            </div>
          )}
        </div>
      )}

      <div className="flex items-start gap-2 text-[11px] leading-relaxed text-[#6B7280]">
        <ShieldCheck className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#15803D]" />
        <span>
          Pricing, coupon discounts, and payment confirmation are verified directly with Cashfree on the server before unlocking.
        </span>
      </div>
    </div>
  );
}
