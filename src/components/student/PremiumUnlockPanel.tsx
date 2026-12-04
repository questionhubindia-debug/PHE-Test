import { useEffect, useState, type FormEvent } from 'react';
import {
  CheckCircle2,
  CreditCard,
  Lock,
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
  on: (event: string, cb: (res: { error?: { description?: string } }) => void) => void;
}

interface RazorpayWindow extends Window {
  Razorpay?: new (options: Record<string, unknown>) => RazorpayInstance;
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
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const baseAmountInr =
    selectedScope === 'all_access'
      ? Math.max(1, Math.round(allAccessPass.price_inr))
      : Math.max(1, Math.round(test.price_inr));

  const finalAmountInr = appliedCoupon ? appliedCoupon.final_amount_inr : baseAmountInr;
  const isFreeWithCoupon = Boolean(appliedCoupon?.is_free_unlock && finalAmountInr === 0);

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
      setSuccessMsg(res.message);
      onUnlocked();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to unlock with coupon.');
    } finally {
      setProcessing(false);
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
            setProcessing(false);
          },
        },
        handler: async (response: RazorpaySuccessResponse) => {
          try {
            const verified = await studentApi.verifyPayment({
              order_id: order.order_id,
              razorpay_order_id: response.razorpay_order_id,
              razorpay_payment_id: response.razorpay_payment_id,
              razorpay_signature: response.razorpay_signature,
            });
            setSuccessMsg(verified.message);
            onUnlocked();
          } catch (verifyErr) {
            setErrorMsg(
              verifyErr instanceof Error
                ? verifyErr.message
                : 'Payment verification failed. Contact support with your payment ID.'
            );
          } finally {
            setProcessing(false);
          }
        },
      });

      rzp.on('payment.failed', (failure) => {
        setProcessing(false);
        setErrorMsg(failure?.error?.description || 'Payment was not completed. Please try again.');
      });

      rzp.open();
    } catch (err) {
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
        <div className="space-y-2">
          <button
            type="button"
            disabled={processing || !paymentsConfigured}
            onClick={() => void handlePayWithRazorpay()}
            className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-[#8A1C7C] px-4 py-3 text-sm font-semibold text-white transition hover:bg-[#6E1463] disabled:cursor-not-allowed disabled:opacity-50 cursor-pointer"
          >
            <CreditCard className="h-4 w-4" />
            {processing ? 'Opening Secure Checkout…' : `Pay ₹${finalAmountInr} Securely`}
          </button>

          {!paymentsConfigured && (
            <p className="text-center text-[11px] leading-relaxed text-[#6B7280]">
              Online Razorpay checkout activates once merchant keys are configured. Use a valid 100% coupon code above to unlock instantly.
            </p>
          )}
        </div>
      )}

      <div className="flex items-start gap-2 text-[11px] leading-relaxed text-[#6B7280]">
        <ShieldCheck className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#15803D]" />
        <span>
          Pricing, coupon discounts, and payment signatures are verified strictly on the server before unlocking.
        </span>
      </div>
    </div>
  );
}
