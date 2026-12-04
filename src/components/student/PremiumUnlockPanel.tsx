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

interface RazorpaySuccessResponse {
  razorpay_payment_id: string;
  razorpay_order_id: string;
  razorpay_signature: string;
}

interface RazorpayInstance {
  open: () => void;
  close?: () => void;
  on: (event: string, cb: (res: { error?: { description?: string } }) => void) => void;
}

interface RazorpayWindow extends Window {
  Razorpay?: new (options: Record<string, unknown>) => RazorpayInstance;
}

interface PendingOrderState {
  order_id: string;
  razorpay_order_id: string;
  scope: 'single_test' | 'all_access';
  exam_id: string | null;
}

let razorpayScriptPromise: Promise<boolean> | null = null;

function loadRazorpayCheckoutScript(): Promise<boolean> {
  if (typeof window === 'undefined') return Promise.resolve(false);
  if ((window as RazorpayWindow).Razorpay) return Promise.resolve(true);
  if (razorpayScriptPromise) return razorpayScriptPromise;

  razorpayScriptPromise = new Promise<boolean>((resolve) => {
    const existing = document.querySelector<HTMLScriptElement>(
      'script[src="https://checkout.razorpay.com/v1/checkout.js"]'
    );
    if (existing) {
      existing.addEventListener('load', () => resolve(Boolean((window as RazorpayWindow).Razorpay)));
      existing.addEventListener('error', () => resolve(false));
      return;
    }
    const script = document.createElement('script');
    script.src = 'https://checkout.razorpay.com/v1/checkout.js';
    script.async = true;
    script.onload = () => resolve(Boolean((window as RazorpayWindow).Razorpay));
    script.onerror = () => {
      razorpayScriptPromise = null;
      resolve(false);
    };
    document.body.appendChild(script);
  });
  return razorpayScriptPromise;
}

function getPendingStorageKey(userId: string, examId: string): string {
  return `tpe_pending_rzp_${userId}_${examId}`;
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
  const rzpInstanceRef = useRef<RazorpayInstance | null>(null);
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

  useEffect(() => {
    if (!user) return;
    try {
      const raw = window.sessionStorage.getItem(getPendingStorageKey(user.user_id, test.exam_id));
      if (raw) {
        const parsed = JSON.parse(raw) as PendingOrderState;
        if (parsed?.razorpay_order_id) {
          setPendingOrder(parsed);
        }
      }
    } catch {
      // Ignore parse errors
    }
  }, [user, test.exam_id]);

  useEffect(() => {
    return () => {
      stopPolling();
    };
  }, []);

  // Re-clear applied coupon if user switches plan scope so server re-validates cleanly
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

  async function handleVerifyOrSyncPayment(explicitOrder?: PendingOrderState | null, silent = false) {
    if (!user || completedRef.current) return false;
    if (!silent) {
      setCheckingStatus(true);
      setErrorMsg(null);
    }

    try {
      const targetOrder = explicitOrder ?? pendingOrder;
      if (targetOrder?.razorpay_order_id) {
        const res = await studentApi.checkPaymentStatus({
          order_id: targetOrder.order_id,
          razorpay_order_id: targetOrder.razorpay_order_id,
        });
        if (res.paid) {
          completedRef.current = true;
          stopPolling();
          try {
            rzpInstanceRef.current?.close?.();
          } catch {
            // Modal may already be closed
          }
          clearPendingStorage();
          setProcessing(false);
          setSuccessMsg(res.message);
          onUnlocked();
          return true;
        }
      }

      if (!silent) {
        const syncRes = await studentApi.syncPayments();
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
          'Payment is not confirmed yet on Razorpay. If you just completed UPI payment, wait 5 seconds and click Verify Payment Status again.'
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

  async function handlePayWithRazorpay() {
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
      const sdkLoaded = await loadRazorpayCheckoutScript();
      const RazorpayCtor = (window as RazorpayWindow).Razorpay;
      if (!sdkLoaded || !RazorpayCtor) {
        throw new Error('Unable to load Razorpay Checkout. Please check your connection and retry.');
      }

      const order = await studentApi.createPaymentOrder({
        scope: selectedScope,
        exam_id: selectedScope === 'single_test' ? test.exam_id : null,
        coupon_code: appliedCoupon?.code ?? null,
      });

      const pending: PendingOrderState = {
        order_id: order.order_id,
        razorpay_order_id: order.razorpay_order_id,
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

      // Poll Razorpay order status from server every 3s while checkout modal is open
      // (catches desktop UPI QR scans promptly even if checkout.js QR popup lags)
      let pollCount = 0;
      pollTimerRef.current = window.setInterval(() => {
        pollCount += 1;
        if (completedRef.current || pollCount > 120) {
          stopPolling();
          return;
        }
        void handleVerifyOrSyncPayment(pending, true);
      }, 3000);

      const rzp = new RazorpayCtor({
        key: order.razorpay_key_id,
        amount: order.amount_paise,
        currency: order.currency,
        name: 'The Physical Education',
        description:
          order.scope === 'all_access'
            ? allAccessPass.name
            : `${test.exam_name} — CBT Mock Access`,
        order_id: order.razorpay_order_id,
        prefill: {
          name: order.prefill.name,
          email: order.prefill.email,
        },
        theme: {
          color: '#8A1C7C',
        },
        modal: {
          ondismiss: () => {
            stopPolling();
            setProcessing(false);
            // Run one final server-side check in case user scanned QR and then closed modal
            void handleVerifyOrSyncPayment(pending, true);
          },
        },
        handler: async (response: RazorpaySuccessResponse) => {
          if (completedRef.current) return;
          stopPolling();
          try {
            const verified = await studentApi.verifyPayment({
              order_id: order.order_id,
              razorpay_order_id: response.razorpay_order_id,
              razorpay_payment_id: response.razorpay_payment_id,
              razorpay_signature: response.razorpay_signature,
            });
            completedRef.current = true;
            clearPendingStorage();
            setSuccessMsg(verified.message);
            onUnlocked();
          } catch (verifyErr) {
            setErrorMsg(
              verifyErr instanceof Error
                ? verifyErr.message
                : 'Payment verification failed. Click Verify Payment Status below to sync.'
            );
          } finally {
            setProcessing(false);
          }
        },
      });

      rzpInstanceRef.current = rzp;

      rzp.on('payment.failed', (failure) => {
        stopPolling();
        setProcessing(false);
        setErrorMsg(failure?.error?.description || 'Payment was not completed. Please try again.');
      });

      rzp.open();
    } catch (err) {
      stopPolling();
      setProcessing(false);
      setErrorMsg(err instanceof Error ? err.message : 'Unable to start Razorpay checkout.');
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
            onClick={() => void handlePayWithRazorpay()}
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
                ? 'Checking Razorpay Status…'
                : pendingOrder
                  ? "I've Completed Payment — Verify Status"
                  : 'Already Paid? Verify Payment Status'}
            </button>
          )}

          {!paymentsConfigured && (
            <div className="space-y-2 rounded-xl border border-[#FDE68A] bg-[#FFFBEB] p-3 text-center">
              <p className="text-[11px] leading-relaxed text-[#92400E]">
                Razorpay keys are not active on this server URL yet (set <code className="font-semibold">RAZORPAY_KEY_ID</code> &amp; <code className="font-semibold">RAZORPAY_KEY_SECRET</code> on this deployment, or use a valid 100% coupon above).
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
          Pricing, coupon discounts, and payment confirmation are verified directly with Razorpay on the server before unlocking.
        </span>
      </div>
    </div>
  );
}
