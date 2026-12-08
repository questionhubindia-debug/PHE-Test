import { useEffect, useState, type FormEvent } from 'react';
import {
  ArrowRight,
  Check,
  CheckCircle2,
  Coins,
  Copy,
  Gift,
  Lock,
  Share2,
  ShieldCheck,
  UserPlus,
  Users,
  Wallet,
} from 'lucide-react';
import { studentApi } from '../../lib/studentApi.ts';
import type { Profile } from '../../types/database.ts';
import type { StudentReferralPayload } from '../../types/student.ts';

function formatShortDate(iso: string | null): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
}

export function ReferAndEarnPage({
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
  const [data, setData] = useState<StudentReferralPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [copiedKey, setCopiedKey] = useState<'link' | 'code' | null>(null);
  const [redeemingPlan, setRedeemingPlan] = useState<'up_tgt_pass' | 'all_exam_pass' | null>(null);
  const [actionMessage, setActionMessage] = useState<{ kind: 'success' | 'error'; text: string } | null>(
    null
  );

  const [claimCodeInput, setClaimCodeInput] = useState('');
  const [claimingCode, setClaimingCode] = useState(false);

  const loadReferrals = async (forceRefresh = false) => {
    setLoadError(null);
    try {
      const payload = await studentApi.getReferrals(forceRefresh);
      setData(payload);
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : 'Unable to load Refer & Earn wallet.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadReferrals(false);
  }, [user?.user_id]);

  async function copyText(text: string, key: 'link' | 'code') {
    if (!text) return;
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      onNotify?.(key === 'link' ? 'Referral link copied!' : 'Referral code copied!');
      window.setTimeout(() => setCopiedKey(null), 2200);
    } catch {
      onNotify?.('Copy failed — please select and copy manually.');
    }
  }

  async function handleRedeemPass(planId: 'up_tgt_pass' | 'all_exam_pass') {
    if (!user) {
      onNavigate(`/login?next=${encodeURIComponent('/refer')}`);
      return;
    }
    if (redeemingPlan) return;
    setRedeemingPlan(planId);
    setActionMessage(null);
    try {
      const res = await studentApi.redeemPassWithCoins(planId);
      setActionMessage({ kind: 'success', text: res.message });
      onNotify?.(res.message);
      await loadReferrals(true);
    } catch (err) {
      setActionMessage({
        kind: 'error',
        text: err instanceof Error ? err.message : 'Unable to redeem coins right now.',
      });
    } finally {
      setRedeemingPlan(null);
    }
  }

  async function handleClaimCode(e: FormEvent) {
    e.preventDefault();
    const cleaned = claimCodeInput.trim().toUpperCase();
    if (!cleaned || claimingCode) return;
    setClaimingCode(true);
    setActionMessage(null);
    try {
      const res = await studentApi.claimReferralCode(cleaned);
      setClaimCodeInput('');
      setActionMessage({ kind: 'success', text: res.message });
      onNotify?.(res.message);
      await loadReferrals(true);
    } catch (err) {
      setActionMessage({
        kind: 'error',
        text: err instanceof Error ? err.message : 'Unable to apply referral code.',
      });
    } finally {
      setClaimingCode(false);
    }
  }

  const cfg = data?.config;
  const wallet = data?.wallet;
  const balance = wallet?.balance ?? 0;
  const shareUrl = wallet?.share_url || 'https://thephysicaleducation.in/register';
  const shareCode = wallet?.referral_code || '';

  const whatsappMessage = shareCode
    ? `Join me on The Physical Education for UP TGT & Physical Education bilingual CBT mock tests! Sign up with my referral code ${shareCode} to get ${cfg?.welcome_bonus_coins ?? 10} Welcome Coins: ${shareUrl}`
    : `Practice UP TGT & Physical Education bilingual CBT mock tests on The Physical Education: ${shareUrl}`;
  const whatsappHref = `https://wa.me/?text=${encodeURIComponent(whatsappMessage)}`;

  const heroContent = (
    <div className="relative overflow-hidden bg-gradient-to-br from-[#141736] via-[#2F154D] to-[#7A186F] text-white">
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
            : 'px-4 py-12 sm:px-6 sm:py-16 lg:px-8'
        }`}
      >
        <div className="grid grid-cols-1 items-stretch gap-8 lg:grid-cols-12 lg:gap-10">
          {/* Left 7 Columns */}
          <div className="flex flex-col justify-between lg:col-span-7">
            <div>
              <p className="text-xs font-semibold tracking-wide text-[#FACC15]">
                The Physical Education · Refer &amp; Earn Coins
              </p>
              <h1 className="mt-3 text-3xl font-extrabold leading-[1.12] tracking-[-0.025em] text-white sm:text-[40px] [text-wrap:balance]">
                Refer Friends, Earn Coins, Unlock Exam Passes Free
              </h1>
              <p className="mt-4 max-w-xl text-sm leading-relaxed text-white/80 sm:text-[15.5px]">
                Earn{' '}
                <strong className="font-bold text-white tabular-nums">
                  +{cfg?.signup_reward_coins ?? 10} Coins
                </strong>{' '}
                every time a friend signs up and logs in via your link — plus{' '}
                <strong className="font-bold text-[#FACC15] tabular-nums">
                  +{cfg?.up_tgt_purchase_bonus_coins ?? 80} to +{cfg?.all_exam_purchase_bonus_coins ?? 125} Bonus Coins
                </strong>{' '}
                whenever they subscribe to any Pass. Every 1 Coin equals ₹1 toward free subscriptions or instant checkout discounts.
              </p>

              <div className="mt-6 flex flex-wrap items-center gap-3">
                {user && shareCode ? (
                  <>
                    <button
                      type="button"
                      onClick={() => void copyText(shareUrl, 'link')}
                      className="inline-flex items-center gap-2 rounded-xl bg-white px-5 py-3 text-sm font-bold text-[#1A1D3D] shadow-sm transition hover:bg-[#F7F8FC] whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      {copiedKey === 'link' ? (
                        <>
                          <Check className="h-4 w-4 text-[#15803D]" />
                          Referral Link Copied
                        </>
                      ) : (
                        <>
                          <Copy className="h-4 w-4 text-[#8A1C7C]" />
                          Copy Referral Link
                        </>
                      )}
                    </button>
                    <a
                      href={whatsappHref}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-2 rounded-xl border border-white/25 bg-white/10 px-5 py-3 text-sm font-semibold text-white backdrop-blur-sm transition hover:bg-white/15 whitespace-nowrap shrink-0"
                    >
                      <Share2 className="h-4 w-4 text-[#FACC15]" />
                      Share on WhatsApp
                    </a>
                  </>
                ) : (
                  <>
                    <button
                      type="button"
                      onClick={() => onNavigate(`/login?next=${encodeURIComponent('/refer')}`)}
                      className="inline-flex items-center gap-2 rounded-xl bg-white px-5 py-3 text-sm font-bold text-[#1A1D3D] shadow-sm transition hover:bg-[#F7F8FC] whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      <Lock className="h-4 w-4 text-[#8A1C7C]" />
                      Sign In to Get Your Referral Link
                    </button>
                    <button
                      type="button"
                      onClick={() => onNavigate('/register')}
                      className="inline-flex items-center gap-2 rounded-xl border border-white/25 bg-white/10 px-5 py-3 text-sm font-semibold text-white backdrop-blur-sm transition hover:bg-white/15 whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      Create Free Account
                      <ArrowRight className="h-4 w-4 text-[#FACC15]" />
                    </button>
                  </>
                )}
              </div>
            </div>

            <div className="mt-7 flex flex-wrap items-center gap-x-4 gap-y-1.5 border-t border-white/15 pt-4 text-xs font-medium text-white/80 tabular-nums">
              <span>1 Coin = ₹1 Value</span>
              <span aria-hidden="true" className="text-white/35">·</span>
              <span>Friend Gets +{cfg?.welcome_bonus_coins ?? 10} Welcome Coins</span>
              <span aria-hidden="true" className="text-white/35">·</span>
              <span>No Expiry on Earned Coins</span>
              <span aria-hidden="true" className="text-white/35">·</span>
              <span>Instant Pass Redemption</span>
            </div>
          </div>

          {/* Right 5 Columns: Live Coin Wallet & Referral Code Card */}
          <div className="flex flex-col justify-between rounded-2xl border border-white/15 bg-white/[0.08] p-5 backdrop-blur-md sm:p-6 lg:col-span-5">
            <div className="border-b border-white/15 pb-4">
              <div className="flex items-center justify-between gap-2 text-xs text-white/75">
                <span className="inline-flex items-center gap-1.5 font-medium">
                  <Wallet className="h-3.5 w-3.5 text-[#FACC15]" />
                  {user ? 'Your Coin Wallet Balance' : 'Sample Coin Reward Math'}
                </span>
                <span className="font-semibold text-[#FACC15] tabular-nums">1 Coin = ₹1</span>
              </div>

              {user ? (
                <div className="mt-2 flex items-baseline gap-2.5 tabular-nums">
                  <span className="text-4xl font-extrabold tracking-tight text-white">
                    {balance}
                  </span>
                  <span className="text-sm font-semibold text-[#FACC15]">Coins</span>
                  <span className="text-xs text-white/70">(Worth ₹{balance})</span>
                </div>
              ) : (
                <div className="mt-2 flex items-baseline gap-2.5 tabular-nums">
                  <span className="text-3xl font-extrabold tracking-tight text-white">
                    +{cfg?.up_tgt_purchase_bonus_coins ?? 80}–{cfg?.all_exam_purchase_bonus_coins ?? 125}
                  </span>
                  <span className="text-xs font-semibold text-[#FACC15]">Coins / paid referral</span>
                </div>
              )}

              {user && shareCode && (
                <div className="mt-3.5 flex items-center justify-between gap-2 rounded-xl border border-white/15 bg-black/20 px-3.5 py-2.5">
                  <div className="min-w-0">
                    <div className="text-[11px] text-white/65">Your Referral Code</div>
                    <div className="font-mono text-base font-bold tracking-wider text-white">
                      {shareCode}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => void copyText(shareCode, 'code')}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-white/15 px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-white/25 whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    {copiedKey === 'code' ? (
                      <>
                        <Check className="h-3.5 w-3.5 text-[#FACC15]" />
                        Copied
                      </>
                    ) : (
                      <>
                        <Copy className="h-3.5 w-3.5" />
                        Copy Code
                      </>
                    )}
                  </button>
                </div>
              )}
            </div>

            {/* Wallet Stats Grid */}
            <div className="grid grid-cols-3 gap-3 py-4 tabular-nums">
              <div>
                <div className="text-xl font-extrabold text-white">
                  {user ? data?.stats.total_referred ?? 0 : `+${cfg?.signup_reward_coins ?? 10}`}
                </div>
                <div className="mt-0.5 text-[11px] text-white/70">
                  {user ? 'Friends Joined' : 'Per New Login'}
                </div>
              </div>
              <div>
                <div className="text-xl font-extrabold text-[#FACC15]">
                  {user
                    ? data?.stats.subscribed_referred ?? 0
                    : `+${cfg?.up_tgt_purchase_bonus_coins ?? 80}`}
                </div>
                <div className="mt-0.5 text-[11px] text-white/70">
                  {user ? 'Subscribed' : 'UP TGT Bonus'}
                </div>
              </div>
              <div>
                <div className="text-xl font-extrabold text-white">
                  {user
                    ? wallet?.lifetime_earned ?? 0
                    : `+${cfg?.all_exam_purchase_bonus_coins ?? 125}`}
                </div>
                <div className="mt-0.5 text-[11px] text-white/70">
                  {user ? 'Coins Earned' : 'All Exam Bonus'}
                </div>
              </div>
            </div>

            <div className="border-t border-white/15 pt-3.5">
              <button
                type="button"
                onClick={() => onNavigate('/pricing')}
                className="flex w-full items-center justify-between text-xs font-semibold text-[#FACC15] hover:text-white transition cursor-pointer"
              >
                <span>
                  {user && balance > 0
                    ? `Use your ${balance} Coins at Pricing Checkout`
                    : 'View UP TGT & All Exam Pass Pricing'}
                </span>
                <ArrowRight className="h-4 w-4 shrink-0" />
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );

  return (
    <div className={embeddedInWorkspace ? 'space-y-10 sm:space-y-12' : 'bg-[#F7F8FC]'}>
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
            ? 'space-y-10'
            : 'mx-auto max-w-6xl space-y-12 px-4 py-10 sm:px-6 sm:py-14 lg:px-8'
        }
      >
        {loadError && (
          <div className="rounded-xl border border-[#FECACA] bg-[#FEF2F2] p-4 text-sm text-[#991B1B]">
            {loadError}
          </div>
        )}

        {actionMessage && (
          <div
            className={`flex items-start gap-2.5 rounded-xl border p-4 text-sm font-medium ${
              actionMessage.kind === 'success'
                ? 'border-[#BBF7D0] bg-[#ECFDF5] text-[#15803D]'
                : 'border-[#FECACA] bg-[#FEF2F2] text-[#991B1B]'
            }`}
          >
            <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
            <span>{actionMessage.text}</span>
          </div>
        )}

        {/* Section 1: Two-Stage Earning Wireframe (Small Login Reward -> Big Subscription Reward) */}
        <section aria-labelledby="how-it-works-heading">
          <div className="mb-6">
            <p className="text-xs font-semibold text-[#8A1C7C]">01. Two-Stage Coin Rewards</p>
            <h2
              id="how-it-works-heading"
              className="mt-1 text-2xl font-extrabold tracking-[-0.02em] text-[#1A1D3D] sm:text-[26px]"
            >
              How You Earn Coins From Every Referral
            </h2>
            <p className="mt-1 text-xs text-[#6B7280] sm:text-sm">
              Earn immediately when friends join, and earn a much bigger coin bonus when they subscribe to a Pass.
            </p>
          </div>

          <div className="grid grid-cols-1 gap-5 md:grid-cols-3">
            <div className="rounded-2xl border border-[#E5E7EB] bg-white p-6">
              <div className="flex items-center justify-between text-xs font-semibold text-[#6B7280]">
                <span>Step 01</span>
                <Share2 className="h-4 w-4 text-[#8A1C7C]" />
              </div>
              <h3 className="mt-3 text-base font-bold text-[#1A1D3D]">Share Your Unique Link</h3>
              <p className="mt-2 text-xs leading-relaxed text-[#4B5563]">
                Send your personal link or referral code to classmates, B.P.Ed./M.P.Ed. peers, or UP TGT study groups on WhatsApp and Telegram.
              </p>
            </div>

            <div className="rounded-2xl border border-[#E5E7EB] bg-white p-6">
              <div className="flex items-center justify-between text-xs font-semibold text-[#8A1C7C] tabular-nums">
                <span>Step 02 · New Login</span>
                <span className="font-extrabold">+{cfg?.signup_reward_coins ?? 10} Coins</span>
              </div>
              <h3 className="mt-3 text-base font-bold text-[#1A1D3D]">
                Friend Signs Up &amp; Logs In
              </h3>
              <p className="mt-2 text-xs leading-relaxed text-[#4B5563]">
                You get <strong className="text-[#1A1D3D]">+{cfg?.signup_reward_coins ?? 10} Coins</strong> instantly on every genuine new signup (up to {cfg?.max_signup_coins_cap ?? 100} free-signup coins), and your friend receives <strong className="text-[#1A1D3D]">+{cfg?.welcome_bonus_coins ?? 10} Welcome Coins</strong>.
              </p>
            </div>

            <div className="rounded-2xl border-2 border-[#8A1C7C] bg-[#FDF2FA]/45 p-6">
              <div className="flex items-center justify-between text-xs font-bold text-[#8A1C7C] tabular-nums">
                <span>Step 03 · Subscription Bonus</span>
                <span className="font-extrabold">
                  +{cfg?.up_tgt_purchase_bonus_coins ?? 80} / +{cfg?.all_exam_purchase_bonus_coins ?? 125} Coins
                </span>
              </div>
              <h3 className="mt-3 text-base font-bold text-[#1A1D3D]">
                Friend Buys Any Subscription
              </h3>
              <p className="mt-2 text-xs leading-relaxed text-[#374151]">
                When your referred friend purchases UP TGT Pass you earn{' '}
                <strong className="text-[#8A1C7C]">+{cfg?.up_tgt_purchase_bonus_coins ?? 80} Coins</strong>; when they buy All Exam Test Pass you earn{' '}
                <strong className="text-[#8A1C7C]">+{cfg?.all_exam_purchase_bonus_coins ?? 125} Coins</strong> — with no upper cap.
              </p>
            </div>
          </div>
        </section>

        {/* Section 2: Redeem Coins for 100% Free Subscriptions */}
        <section aria-labelledby="redeem-heading">
          <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
            <div>
              <p className="text-xs font-semibold text-[#8A1C7C]">02. Unlock Subscriptions With Coins</p>
              <h2
                id="redeem-heading"
                className="mt-1 text-2xl font-extrabold tracking-[-0.02em] text-[#1A1D3D] sm:text-[26px]"
              >
                Redeem Your Coins for Free Passes
              </h2>
              <p className="mt-1 text-xs text-[#6B7280] sm:text-sm">
                Hit the target coin goal for a 100% free 365-day Pass, or apply partial coins on the Pricing page for an instant rupee discount.
              </p>
            </div>
            {user && (
              <div className="text-xs font-semibold text-[#1A1D3D] tabular-nums">
                Available Balance: <span className="text-[#8A1C7C]">{balance} Coins (₹{balance})</span>
              </div>
            )}
          </div>

          {loading ? (
            <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
              <div className="h-60 animate-pulse rounded-2xl border border-[#E5E7EB] bg-white" />
              <div className="h-60 animate-pulse rounded-2xl border border-[#E5E7EB] bg-white" />
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
              {(data?.redeem_targets ?? []).map((target) => {
                const pct = Math.min(100, Math.round((balance / Math.max(1, target.coins_required)) * 100));
                const remaining = Math.max(0, target.coins_required - balance);
                const canRedeemFree = Boolean(user && !target.already_owned && balance >= target.coins_required);
                const isUpTgt = target.plan_id === 'up_tgt_pass';

                return (
                  <article
                    key={target.plan_id}
                    className="flex flex-col justify-between overflow-hidden rounded-2xl border border-[#E5E7EB] bg-white"
                  >
                    <div
                      className={`px-6 py-4 text-white ${
                        isUpTgt
                          ? 'bg-gradient-to-r from-[#8A1C7C] to-[#6E1463]'
                          : 'bg-gradient-to-r from-[#1A1D3D] to-[#2B2252]'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2 text-xs text-white/80 tabular-nums">
                        <span>{isUpTgt ? 'Plan 01 · UP TGT' : 'Plan 02 · All Exams'}</span>
                        <span className="font-bold text-[#FACC15]">{target.validity_label}</span>
                      </div>
                      <div className="mt-1 flex items-baseline justify-between gap-3">
                        <h3 className="text-lg font-extrabold tracking-tight">{target.short_name}</h3>
                        <span className="text-base font-extrabold tabular-nums">
                          {target.coins_required} Coins
                        </span>
                      </div>
                    </div>

                    <div className="flex flex-1 flex-col justify-between p-6">
                      <div>
                        <p className="text-xs leading-relaxed text-[#4B5563]">
                          {isUpTgt
                            ? 'Unlocks every UP TGT Topic Wise Test, Full Mock Test, Practice Set, and 20 Daily Challenge questions/day.'
                            : 'Unlocks UP TGT plus all upcoming UP PGT, LT Grade, UGC NET Paper 2, KVS, NVS, DSSSB & EMRS series + 20 Daily Qs.'}
                        </p>

                        {/* Progress bar */}
                        <div className="mt-5">
                          <div className="flex items-center justify-between text-xs font-semibold tabular-nums">
                            <span className="text-[#1A1D3D]">
                              {balance} / {target.coins_required} Coins
                            </span>
                            <span className={remaining === 0 ? 'text-[#15803D]' : 'text-[#6B7280]'}>
                              {target.already_owned
                                ? 'Already Active'
                                : remaining === 0
                                  ? 'Ready to unlock free'
                                  : `${remaining} more Coins needed`}
                            </span>
                          </div>
                          <div className="mt-2 h-2.5 w-full overflow-hidden rounded-full bg-[#F3F4F6]">
                            <div
                              className={`h-full rounded-full transition-all duration-300 ${
                                isUpTgt ? 'bg-[#8A1C7C]' : 'bg-[#1A1D3D]'
                              }`}
                              style={{ width: `${target.already_owned ? 100 : pct}%` }}
                            />
                          </div>
                        </div>
                      </div>

                      <div className="mt-6 flex flex-wrap items-center gap-3">
                        {target.already_owned ? (
                          <button
                            type="button"
                            onClick={() => onNavigate('/mock-tests')}
                            className="inline-flex w-full items-center justify-center gap-2 rounded-xl border border-[#BBF7D0] bg-[#ECFDF5] px-4 py-2.5 text-sm font-semibold text-[#15803D] cursor-pointer"
                          >
                            <CheckCircle2 className="h-4 w-4" />
                            Already Active — Open Mock Tests
                          </button>
                        ) : canRedeemFree ? (
                          <button
                            type="button"
                            disabled={redeemingPlan !== null}
                            onClick={() => void handleRedeemPass(target.plan_id)}
                            className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-[#15803D] px-4 py-3 text-sm font-bold text-white transition hover:bg-[#166534] disabled:opacity-50 cursor-pointer"
                          >
                            <Gift className="h-4 w-4" />
                            {redeemingPlan === target.plan_id
                              ? 'Unlocking Pass…'
                              : `Unlock ${target.short_name} Free (${target.coins_required} Coins)`}
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={() =>
                              onNavigate(
                                user ? '/pricing' : `/login?next=${encodeURIComponent('/refer')}`
                              )
                            }
                            className={`inline-flex w-full items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-sm font-semibold transition cursor-pointer ${
                              user && balance > 0 && cfg?.allow_partial_coin_discount
                                ? 'bg-[#8A1C7C] text-white hover:bg-[#6E1463]'
                                : 'border border-[#D1D5DB] bg-white text-[#1A1D3D] hover:border-[#8A1C7C] hover:text-[#8A1C7C]'
                            }`}
                          >
                            <Coins className="h-4 w-4" />
                            {user && balance > 0 && cfg?.allow_partial_coin_discount
                              ? `Use ${balance} Coins & Pay ₹${Math.max(1, target.price_inr - balance)} on Pricing`
                              : user
                                ? 'Keep Referring or Buy on Pricing Page'
                                : 'Sign In to Start Earning Coins'}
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

        {/* Optional Post-Signup Referral Claim Card (for fresh accounts without a referrer yet, e.g., Google OAuth) */}
        {user && wallet && !wallet.referred_by_code && cfg?.is_enabled && (
          <section className="rounded-2xl border border-[#E5E7EB] bg-white p-6">
            <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
              <div>
                <h3 className="flex items-center gap-2 text-sm font-bold text-[#1A1D3D]">
                  <UserPlus className="h-4 w-4 text-[#8A1C7C]" />
                  Were you invited by a friend?
                </h3>
                <p className="mt-1 text-xs text-[#6B7280]">
                  New accounts (within 24 hours of signup) can enter a friend&apos;s referral code once to claim +{cfg.welcome_bonus_coins} Welcome Coins.
                </p>
              </div>
              <form onSubmit={(e) => void handleClaimCode(e)} className="flex w-full gap-2 sm:w-auto">
                <input
                  type="text"
                  value={claimCodeInput}
                  onChange={(e) => setClaimCodeInput(e.target.value.toUpperCase())}
                  placeholder="Enter code (e.g. NITESH4F9A)"
                  className="min-w-0 flex-1 rounded-xl border border-[#D1D5DB] bg-white px-3.5 py-2 text-xs font-semibold tracking-wide text-[#111318] outline-none focus:border-[#8A1C7C] sm:w-52"
                />
                <button
                  type="submit"
                  disabled={claimingCode || !claimCodeInput.trim()}
                  className="rounded-xl bg-[#1A1D3D] px-4 py-2 text-xs font-bold text-white transition hover:bg-[#11132A] disabled:opacity-50 whitespace-nowrap shrink-0 cursor-pointer"
                >
                  {claimingCode ? 'Applying…' : 'Apply Code'}
                </button>
              </form>
            </div>
          </section>
        )}

        {/* Section 3: Referred Friends Tracker & Coin Ledger */}
        {user && (
          <section className="grid grid-cols-1 gap-6 lg:grid-cols-12">
            {/* Referred Friends Table */}
            <div className="rounded-2xl border border-[#E5E7EB] bg-white p-6 lg:col-span-7">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <h3 className="flex items-center gap-2 text-base font-bold text-[#1A1D3D]">
                    <Users className="h-4 w-4 text-[#8A1C7C]" />
                    Referred Friends ({data?.stats.total_referred ?? 0})
                  </h3>
                  <p className="mt-0.5 text-xs text-[#6B7280]">
                    Track who joined with your link and who upgraded to a Pass.
                  </p>
                </div>
                <span className="text-xs font-semibold text-[#15803D] tabular-nums">
                  {data?.stats.subscribed_referred ?? 0} Subscribed
                </span>
              </div>

              {(data?.referred_friends ?? []).length === 0 ? (
                <div className="mt-6 rounded-xl border border-dashed border-[#D1D5DB] bg-[#F8FAFC] p-6 text-center">
                  <p className="text-sm font-semibold text-[#1A1D3D]">No referrals tracked yet</p>
                  <p className="mt-1 text-xs text-[#6B7280]">
                    Copy your referral link above and share it with your Physical Education batchmates to start earning coins.
                  </p>
                </div>
              ) : (
                <div className="mt-4 overflow-x-auto">
                  <table className="w-full min-w-[460px] border-collapse text-left text-xs">
                    <thead>
                      <tr className="border-b border-[#EAECEF] text-[#6B7280]">
                        <th className="py-2.5 pr-3 font-semibold">Friend</th>
                        <th className="py-2.5 px-3 font-semibold">Stage</th>
                        <th className="py-2.5 px-3 text-right font-semibold">Coins Earned</th>
                        <th className="py-2.5 pl-3 text-right font-semibold">Joined</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#F3F4F6]">
                      {(data?.referred_friends ?? []).map((f) => (
                        <tr key={f.referral_id}>
                          <td className="py-3 pr-3">
                            <div className="font-semibold text-[#1A1D3D]">{f.friend_name}</div>
                            <div className="text-[11px] text-[#6B7280]">{f.friend_email_masked}</div>
                          </td>
                          <td className="py-3 px-3">
                            {f.status === 'subscribed' ? (
                              <div>
                                <span className="font-bold text-[#15803D]">Subscribed</span>
                                {f.subscribed_plan_name && (
                                  <div className="text-[11px] text-[#6B7280] truncate max-w-[160px]">
                                    {f.subscribed_plan_name}
                                  </div>
                                )}
                              </div>
                            ) : (
                              <span className="font-medium text-[#4B5563]">Signed Up · Logged In</span>
                            )}
                          </td>
                          <td className="py-3 px-3 text-right font-bold text-[#8A1C7C] tabular-nums">
                            +{f.total_coins_earned} Coins
                          </td>
                          <td className="py-3 pl-3 text-right text-[#6B7280] tabular-nums">
                            {formatShortDate(f.joined_at)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>

            {/* Coin Ledger History */}
            <div className="rounded-2xl border border-[#E5E7EB] bg-white p-6 lg:col-span-5">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <h3 className="flex items-center gap-2 text-base font-bold text-[#1A1D3D]">
                    <Coins className="h-4 w-4 text-[#8A1C7C]" />
                    Coin Activity Ledger
                  </h3>
                  <p className="mt-0.5 text-xs text-[#6B7280]">
                    Server-verified credits and pass redemptions.
                  </p>
                </div>
              </div>

              {(data?.transactions ?? []).length === 0 ? (
                <div className="mt-6 rounded-xl border border-dashed border-[#D1D5DB] bg-[#F8FAFC] p-6 text-center">
                  <p className="text-sm font-semibold text-[#1A1D3D]">No coin transactions yet</p>
                  <p className="mt-1 text-xs text-[#6B7280]">
                    Your signup rewards, subscription bonuses, and pass redemptions will appear here automatically.
                  </p>
                </div>
              ) : (
                <ul className="mt-4 divide-y divide-[#F3F4F6]">
                  {(data?.transactions ?? []).slice(0, 12).map((tx) => (
                    <li key={tx.tx_id} className="flex items-start justify-between gap-3 py-3">
                      <div className="min-w-0">
                        <p className="text-xs font-semibold text-[#1A1D3D] leading-snug">
                          {tx.description}
                        </p>
                        <p className="mt-0.5 text-[11px] text-[#6B7280] tabular-nums">
                          {formatShortDate(tx.created_at)} · Balance: {tx.balance_after} Coins
                        </p>
                      </div>
                      <span
                        className={`shrink-0 text-xs font-extrabold tabular-nums ${
                          tx.delta >= 0 ? 'text-[#15803D]' : 'text-[#8A1C7C]'
                        }`}
                      >
                        {tx.delta >= 0 ? `+${tx.delta}` : tx.delta}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </section>
        )}

        {/* Fair-Use & Safeguards Note */}
        <section className="rounded-2xl border border-[#E5E7EB] bg-white p-6">
          <div className="flex items-start gap-3">
            <ShieldCheck className="mt-0.5 h-5 w-5 shrink-0 text-[#15803D]" />
            <div>
              <h3 className="text-sm font-bold text-[#1A1D3D]">
                Fair-Use Program Rules
              </h3>
              <p className="mt-1 text-xs leading-relaxed text-[#4B5563]">
                Self-referrals and duplicate accounts on the same device/network are automatically filtered out. Free-signup rewards are capped at{' '}
                <strong className="text-[#1A1D3D] tabular-nums">{cfg?.max_signup_coins_cap ?? 100} Coins</strong> per referrer, while subscription purchase bonuses (+{cfg?.up_tgt_purchase_bonus_coins ?? 80} Coins on UP TGT Pass, +{cfg?.all_exam_purchase_bonus_coins ?? 125} Coins on All Exam Pass) have no earning cap and credit automatically once your friend&apos;s Cashfree payment is confirmed.
              </p>
            </div>
          </div>
        </section>
      </div>
    </div>
  );
}
