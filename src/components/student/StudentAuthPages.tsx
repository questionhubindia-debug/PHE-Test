import { useEffect, useState, type FormEvent } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  KeyRound,
  Mail,
  ShieldCheck,
  UserPlus,
} from 'lucide-react';
import { api, setAuthToken } from '../../lib/api.ts';
import { safeRedirectPath, studentApi } from '../../lib/studentApi.ts';
import type { Profile } from '../../types/database.ts';
import { AuthFormField, BrandLogo, PasswordField } from './StudentUiKit.tsx';

const TARGET_EXAM_OPTIONS = [
  'UGC NET Physical Education',
  'TGT / PGT Physical Education',
  'KVS / NVS / DSSSB PE',
  'B.P.Ed / M.P.Ed Entrance',
  'State PET / SET Physical Education',
];

function useGoogleOAuthPopup(
  onSuccess: (user: Profile, token: string) => void,
  onError: (msg: string) => void
) {
  const [googleReady, setGoogleReady] = useState(false);
  const [googleLoading, setGoogleLoading] = useState(false);

  useEffect(() => {
    api
      .getAuthProviders()
      .then((res) => setGoogleReady(res.googleOAuthReady))
      .catch(() => setGoogleReady(false));
  }, []);

  useEffect(() => {
    async function onMessage(event: MessageEvent) {
      if (event.origin !== window.location.origin) return;
      const data = event.data;
      if (!data || typeof data !== 'object') return;
      if (data.type === 'SUPABASE_OAUTH_SUCCESS' && typeof data.access_token === 'string') {
        setGoogleLoading(true);
        try {
          setAuthToken(data.access_token);
          const sessionRes = await api.createSession(data.access_token);
          setAuthToken(sessionRes.token);
          onSuccess(sessionRes.user, sessionRes.token);
        } catch (err) {
          setAuthToken(null);
          onError(err instanceof Error ? err.message : 'Google sign-in failed.');
        } finally {
          setGoogleLoading(false);
        }
      } else if (data.type === 'SUPABASE_OAUTH_ERROR') {
        setGoogleLoading(false);
        onError(typeof data.error === 'string' ? data.error : 'Google sign-in was cancelled.');
      }
    }
    window.addEventListener('message', onMessage);
    return () => window.removeEventListener('message', onMessage);
  }, [onSuccess, onError]);

  async function triggerGoogle() {
    setGoogleLoading(true);
    try {
      const { url } = await api.getGoogleOAuthUrl();
      const width = 520;
      const height = 640;
      const left = Math.max(0, Math.round(window.screenX + (window.outerWidth - width) / 2));
      const top = Math.max(0, Math.round(window.screenY + (window.outerHeight - height) / 2));
      const popup = window.open(
        url,
        'tpe_google_oauth',
        `width=${width},height=${height},left=${left},top=${top},resizable=yes,scrollbars=yes`
      );
      if (!popup) {
        window.location.assign(url);
      }
    } catch (err) {
      setGoogleLoading(false);
      onError(err instanceof Error ? err.message : 'Unable to start Google sign-in.');
    }
  }

  return { googleReady, googleLoading, triggerGoogle };
}

function AuthPageFrame({
  title,
  subtitle,
  onNavigate,
  children,
}: {
  title: string;
  subtitle: string;
  onNavigate: (path: string) => void;
  children: React.ReactNode;
}) {
  return (
    <div className="flex min-h-[calc(100vh-68px)] items-center justify-center bg-[#F8F9FA] px-4 py-10 sm:px-6">
      <div className="w-full max-w-[460px]">
        <div className="mb-6 flex justify-center">
          <BrandLogo onClick={() => onNavigate('/')} />
        </div>
        <div className="rounded-2xl border border-[#E5E7EB] bg-white p-7 sm:p-8">
          <h1 className="text-2xl font-medium tracking-[-0.03em] text-[#111318]">{title}</h1>
          <p className="mt-1.5 text-sm text-[#5F6368]">{subtitle}</p>
          <div className="mt-6">{children}</div>
        </div>
      </div>
    </div>
  );
}

/* ---- Login Page (/login) ---- */

export function LoginPage({
  nextPath,
  onAuthenticated,
  onNavigate,
}: {
  nextPath?: string | null;
  onAuthenticated: (user: Profile, token: string, redirectTo: string) => void;
  onNavigate: (path: string) => void;
}) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<{ email?: string; password?: string }>({});

  const targetRedirect = safeRedirectPath(nextPath, '/dashboard');

  const { googleReady, googleLoading, triggerGoogle } = useGoogleOAuthPopup(
    (user, token) => onAuthenticated(user, token, targetRedirect),
    (msg) => setError(msg)
  );

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    const nextErrors: { email?: string; password?: string } = {};
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      nextErrors.email = 'Enter a valid email address.';
    }
    if (!password) {
      nextErrors.password = 'Enter your password.';
    }
    setFieldErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0) return;

    setSubmitting(true);
    try {
      const res = await api.login({ email: email.trim(), password });
      onAuthenticated(res.user, res.token, targetRedirect);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Invalid credentials. Please verify your email and password.'
      );
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <AuthPageFrame
      title="Welcome back"
      subtitle="Sign in to your student account to continue your PE exam preparation."
      onNavigate={onNavigate}
    >
      {error && (
        <div className="mb-4 flex items-start gap-2.5 rounded-xl border border-[#fecaca] bg-[#fef2f2] p-3.5 text-xs font-medium text-[#b91c1c]">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {googleReady && (
        <>
          <button
            type="button"
            disabled={googleLoading || submitting}
            onClick={() => void triggerGoogle()}
            className="flex w-full items-center justify-center gap-2.5 rounded-full border border-[#E5E7EB] bg-white px-4 py-2.5 text-sm font-medium text-[#111318] transition hover:bg-[#F4F5F7]"
          >
            <ShieldCheck className="h-4 w-4 text-[#2563EB]" />
            {googleLoading ? 'Connecting to Google…' : 'Continue with Google'}
          </button>
          <div className="my-5 flex items-center gap-3 text-xs text-[#6B7280]">
            <div className="h-px flex-1 bg-[#EAECEF]" />
            <span>or sign in with email</span>
            <div className="h-px flex-1 bg-[#EAECEF]" />
          </div>
        </>
      )}

      <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4" noValidate>
        <AuthFormField id="login-email" label="Email Address" error={fieldErrors.email}>
          <input
            id="login-email"
            type="email"
            autoComplete="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="student@example.com"
            className="w-full rounded-xl border border-[#E5E7EB] bg-white px-3.5 py-2.5 text-sm text-[#111318] outline-none transition focus:border-[#2563EB] focus:ring-2 focus:ring-[#2563EB]/15"
          />
        </AuthFormField>

        <AuthFormField id="login-password" label="Password" error={fieldErrors.password}>
          <PasswordField
            id="login-password"
            value={password}
            onChange={setPassword}
            autoComplete="current-password"
          />
        </AuthFormField>

        <div className="flex items-center justify-end">
          <button
            type="button"
            onClick={() => onNavigate('/forgot-password')}
            className="text-xs font-medium text-[#2563EB] hover:text-[#1D4ED8]"
          >
            Forgot password?
          </button>
        </div>

        <button
          type="submit"
          disabled={submitting || googleLoading}
          className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-[#8A1C7C] px-4 py-3 text-sm font-semibold text-white transition hover:bg-[#6E1463]"
        >
          {submitting ? 'Signing in…' : 'Sign In'}
          <ArrowRight className="h-4 w-4" />
        </button>
      </form>

      <div className="mt-6 border-t border-[#EAECEF] pt-5 text-center text-xs text-[#5F6368]">
        New to The Physical Education?{' '}
        <button
          type="button"
          onClick={() =>
            onNavigate(nextPath ? `/register?next=${encodeURIComponent(targetRedirect)}` : '/register')
          }
          className="font-semibold text-[#8A1C7C] hover:text-[#6E1463]"
        >
          Create a free account
        </button>
      </div>
    </AuthPageFrame>
  );
}

/* ---- Register Page (/register) ---- */

export const PENDING_REFERRAL_STORAGE_KEY = 'tpe_pending_referral_code';

export function RegisterPage({
  nextPath,
  initialReferralCode,
  onAuthenticated,
  onNavigate,
}: {
  nextPath?: string | null;
  initialReferralCode?: string | null;
  onAuthenticated: (user: Profile, token: string, redirectTo: string) => void;
  onNavigate: (path: string) => void;
}) {
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [targetExam, setTargetExam] = useState(TARGET_EXAM_OPTIONS[0]);
  const [referralCode, setReferralCode] = useState(() =>
    (initialReferralCode || '').trim().toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 20)
  );
  const [referralStatus, setReferralStatus] = useState<{
    checking: boolean;
    valid?: boolean;
    referrerName?: string;
    welcomeBonus?: number;
    message?: string;
  }>({ checking: false });
  const [acceptedTerms, setAcceptedTerms] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});

  const targetRedirect = safeRedirectPath(nextPath, '/dashboard');

  // Sync URL ?ref= parameter if user navigates to /register?ref=CODE
  useEffect(() => {
    const cleaned = (initialReferralCode || '').trim().toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 20);
    if (cleaned) {
      setReferralCode(cleaned);
    }
  }, [initialReferralCode]);

  // Persist non-empty referral code in sessionStorage so Google OAuth signup can claim it automatically
  useEffect(() => {
    try {
      const cleaned = referralCode.trim().toUpperCase();
      if (cleaned.length >= 4) {
        window.sessionStorage.setItem(PENDING_REFERRAL_STORAGE_KEY, cleaned);
      } else {
        window.sessionStorage.removeItem(PENDING_REFERRAL_STORAGE_KEY);
      }
    } catch {
      // Ignore storage errors
    }
  }, [referralCode]);

  // Debounced live validation of entered referral code
  useEffect(() => {
    const cleaned = referralCode.trim().toUpperCase();
    if (!cleaned || cleaned.length < 4) {
      setReferralStatus({ checking: false });
      return;
    }
    let cancelled = false;
    setReferralStatus({ checking: true });
    const timer = window.setTimeout(() => {
      studentApi
        .validateReferralCode(cleaned)
        .then((res) => {
          if (cancelled) return;
          if (res.valid) {
            setReferralStatus({
              checking: false,
              valid: true,
              referrerName: res.referrer_name ?? undefined,
              welcomeBonus: res.welcome_bonus_coins,
            });
          } else {
            setReferralStatus({
              checking: false,
              valid: false,
              message: res.is_enabled
                ? 'Referral code not found.'
                : 'Referral program is currently paused.',
            });
          }
        })
        .catch(() => {
          if (!cancelled) setReferralStatus({ checking: false });
        });
    }, 350);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [referralCode]);

  const { googleReady, googleLoading, triggerGoogle } = useGoogleOAuthPopup(
    (user, token) => onAuthenticated(user, token, targetRedirect),
    (msg) => setError(msg)
  );

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    const errs: Record<string, string> = {};
    const trimmedName = fullName.trim();
    if (trimmedName.length < 2 || trimmedName.length > 80) {
      errs.fullName = 'Enter your full name (2–80 characters).';
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      errs.email = 'Enter a valid email address.';
    }
    if (password.length < 8) {
      errs.password = 'Password must be at least 8 characters long.';
    }
    if (confirmPassword !== password) {
      errs.confirmPassword = 'Passwords do not match.';
    }
    if (!acceptedTerms) {
      errs.terms = 'Please accept the terms and exam integrity guidelines to continue.';
    }
    setFieldErrors(errs);
    if (Object.keys(errs).length > 0) return;

    setSubmitting(true);
    try {
      const cleanedRef = referralCode.trim().toUpperCase();
      const res = await studentApi.registerWithTarget({
        full_name: trimmedName,
        email: email.trim(),
        password,
        target_exam: targetExam,
        referral_code: cleanedRef.length >= 4 ? cleanedRef : undefined,
      });
      try {
        window.sessionStorage.removeItem(PENDING_REFERRAL_STORAGE_KEY);
      } catch {
        // Ignore storage errors
      }
      onAuthenticated(res.user, res.token, targetRedirect);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to create account.';
      setError(
        msg.toLowerCase().includes('already')
          ? 'An account with this email already exists. Try signing in or resetting your password.'
          : msg
      );
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <AuthPageFrame
      title="Create your student account"
      subtitle="Start practicing Physical Education mock tests and tracking your exam progress."
      onNavigate={onNavigate}
    >
      {error && (
        <div className="mb-4 flex items-start gap-2.5 rounded-xl border border-[#fecaca] bg-[#fef2f2] p-3.5 text-xs font-medium text-[#b91c1c]">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {referralStatus.valid && (
        <div className="mb-4 flex items-start gap-2.5 rounded-xl border border-[#BBF7D0] bg-[#ECFDF5] p-3.5 text-xs text-[#15803D]">
          <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
          <div>
            <span className="font-semibold">
              Invited by {referralStatus.referrerName || 'a fellow aspirant'}
            </span>
            {typeof referralStatus.welcomeBonus === 'number' && referralStatus.welcomeBonus > 0 && (
              <span className="block mt-0.5 text-[#166534]">
                You’ll receive +{referralStatus.welcomeBonus} Welcome Coins (₹{referralStatus.welcomeBonus} value) on signup.
              </span>
            )}
          </div>
        </div>
      )}

      {googleReady && (
        <>
          <button
            type="button"
            disabled={googleLoading || submitting}
            onClick={() => void triggerGoogle()}
            className="flex w-full items-center justify-center gap-2.5 rounded-full border border-[#E5E7EB] bg-white px-4 py-2.5 text-sm font-medium text-[#111318] transition hover:bg-[#F4F5F7]"
          >
            <ShieldCheck className="h-4 w-4 text-[#2563EB]" />
            {googleLoading ? 'Connecting to Google…' : 'Sign up with Google'}
          </button>
          <div className="my-5 flex items-center gap-3 text-xs text-[#6B7280]">
            <div className="h-px flex-1 bg-[#EAECEF]" />
            <span>or register with email</span>
            <div className="h-px flex-1 bg-[#EAECEF]" />
          </div>
        </>
      )}

      <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4" noValidate>
        <AuthFormField id="reg-name" label="Full Name" error={fieldErrors.fullName}>
          <input
            id="reg-name"
            type="text"
            autoComplete="name"
            value={fullName}
            onChange={(e) => setFullName(e.target.value)}
            placeholder="e.g. Aarav Sharma"
            className="w-full rounded-xl border border-[#E5E7EB] bg-white px-3.5 py-2.5 text-sm text-[#111318] outline-none transition focus:border-[#2563EB] focus:ring-2 focus:ring-[#2563EB]/15"
          />
        </AuthFormField>

        <AuthFormField id="reg-email" label="Email Address" error={fieldErrors.email}>
          <input
            id="reg-email"
            type="email"
            autoComplete="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="student@example.com"
            className="w-full rounded-xl border border-[#E5E7EB] bg-white px-3.5 py-2.5 text-sm text-[#111318] outline-none transition focus:border-[#2563EB] focus:ring-2 focus:ring-[#2563EB]/15"
          />
        </AuthFormField>

        <AuthFormField id="reg-target" label="Target Exam Category">
          <select
            id="reg-target"
            value={targetExam}
            onChange={(e) => setTargetExam(e.target.value)}
            className="w-full rounded-xl border border-[#E5E7EB] bg-white px-3.5 py-2.5 text-sm text-[#111318] outline-none transition focus:border-[#2563EB] focus:ring-2 focus:ring-[#2563EB]/15"
          >
            {TARGET_EXAM_OPTIONS.map((opt) => (
              <option key={opt} value={opt}>
                {opt}
              </option>
            ))}
          </select>
        </AuthFormField>

        <AuthFormField
          id="reg-referral"
          label="Referral Code (Optional)"
          hint={
            referralStatus.checking
              ? 'Verifying referral code…'
              : referralStatus.valid
                ? `Valid code from ${referralStatus.referrerName || 'friend'} (+${referralStatus.welcomeBonus ?? 10} Welcome Coins)`
                : referralStatus.valid === false
                  ? undefined
                  : 'Have a friend’s invite code? Enter it to earn Welcome Coins.'
          }
          error={referralStatus.valid === false ? referralStatus.message : undefined}
        >
          <input
            id="reg-referral"
            type="text"
            value={referralCode}
            onChange={(e) =>
              setReferralCode(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 20))
            }
            placeholder="e.g. KHILESH7A2K"
            className="w-full rounded-xl border border-[#E5E7EB] bg-white px-3.5 py-2.5 font-mono text-sm uppercase tracking-wider text-[#111318] outline-none transition focus:border-[#8A1C7C] focus:ring-2 focus:ring-[#8A1C7C]/15"
          />
        </AuthFormField>

        <AuthFormField
          id="reg-password"
          label="Password"
          hint="Minimum 8 characters"
          error={fieldErrors.password}
        >
          <PasswordField
            id="reg-password"
            value={password}
            onChange={setPassword}
            autoComplete="new-password"
          />
        </AuthFormField>

        <AuthFormField
          id="reg-confirm"
          label="Confirm Password"
          error={fieldErrors.confirmPassword}
        >
          <PasswordField
            id="reg-confirm"
            value={confirmPassword}
            onChange={setConfirmPassword}
            autoComplete="new-password"
          />
        </AuthFormField>

        <div>
          <label className="flex cursor-pointer items-start gap-2.5 text-xs leading-relaxed text-[#4B5563]">
            <input
              type="checkbox"
              checked={acceptedTerms}
              onChange={(e) => setAcceptedTerms(e.target.checked)}
              className="mt-0.5 h-4 w-4 rounded accent-[#111318]"
            />
            <span>
              I agree to the{' '}
              <button
                type="button"
                onClick={() => onNavigate('/terms-and-conditions')}
                className="font-semibold text-[#2563EB] hover:underline"
              >
                Terms &amp; Conditions
              </button>
              ,{' '}
              <button
                type="button"
                onClick={() => onNavigate('/privacy-policy')}
                className="font-semibold text-[#2563EB] hover:underline"
              >
                Privacy Policy
              </button>
              , and fair CBT examination rules.
            </span>
          </label>
          {fieldErrors.terms && (
            <p className="mt-1 text-xs font-medium text-[#B91C1C]">{fieldErrors.terms}</p>
          )}
        </div>

        <button
          type="submit"
          disabled={submitting || googleLoading}
          className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-[#8A1C7C] px-4 py-3 text-sm font-semibold text-white transition hover:bg-[#6E1463]"
        >
          <UserPlus className="h-4 w-4" />
          {submitting ? 'Creating account…' : 'Create Free Account'}
        </button>
      </form>

      <div className="mt-6 border-t border-[#EAECEF] pt-5 text-center text-xs text-[#5F6368]">
        Already have an account?{' '}
        <button
          type="button"
          onClick={() => onNavigate('/login')}
          className="font-semibold text-[#8A1C7C] hover:text-[#6E1463]"
        >
          Sign in
        </button>
      </div>
    </AuthPageFrame>
  );
}

/* ---- Forgot Password Page (/forgot-password) ---- */

export function ForgotPasswordPage({ onNavigate }: { onNavigate: (path: string) => void }) {
  const [email, setEmail] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [confirmation, setConfirmation] = useState<string | null>(null);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      setError('Enter a valid email address.');
      return;
    }
    setSubmitting(true);
    try {
      const res = await studentApi.forgotPassword(email.trim());
      setConfirmation(res.message);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to send recovery email.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <AuthPageFrame
      title="Reset your password"
      subtitle="Enter the email address associated with your student account and we will send a recovery link."
      onNavigate={onNavigate}
    >
      {confirmation ? (
        <div className="space-y-5">
          <div className="rounded-xl border border-[#bbf7d0] bg-[#ecfdf3] p-4 text-sm text-[#15803d]">
            <div className="flex items-center gap-2 font-bold">
              <CheckCircle2 className="h-4 w-4" />
              Recovery email requested
            </div>
            <p className="mt-1.5 text-xs leading-relaxed text-[#166534]">{confirmation}</p>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('/login')}
            className="inline-flex w-full items-center justify-center gap-2 rounded-full bg-[#111318] px-4 py-3 text-sm font-medium text-white hover:bg-[#272A33]"
          >
            <ArrowLeft className="h-4 w-4" />
            Return to Sign In
          </button>
        </div>
      ) : (
        <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4" noValidate>
          {error && (
            <div className="flex items-start gap-2 rounded-xl border border-[#FECACA] bg-[#FEF2F2] p-3 text-xs font-medium text-[#B91C1C]">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          <AuthFormField id="forgot-email" label="Email Address">
            <input
              id="forgot-email"
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="student@example.com"
              className="w-full rounded-xl border border-[#E5E7EB] bg-white px-3.5 py-2.5 text-sm text-[#111318] outline-none focus:border-[#2563EB] focus:ring-2 focus:ring-[#2563EB]/15"
            />
          </AuthFormField>

          <button
            type="submit"
            disabled={submitting}
            className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-[#8A1C7C] px-4 py-3 text-sm font-semibold text-white hover:bg-[#6E1463]"
          >
            <Mail className="h-4 w-4" />
            {submitting ? 'Sending link…' : 'Send Recovery Link'}
          </button>

          <div className="pt-2 text-center">
            <button
              type="button"
              onClick={() => onNavigate('/login')}
              className="text-xs font-medium text-[#5F6368] hover:text-[#111318]"
            >
              ← Back to Sign In
            </button>
          </div>
        </form>
      )}
    </AuthPageFrame>
  );
}

/* ---- Reset Password Page (/reset-password) ---- */

export function ResetPasswordPage({ onNavigate }: { onNavigate: (path: string) => void }) {
  const [recoveryToken, setRecoveryToken] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  useEffect(() => {
    const hash = new URLSearchParams(window.location.hash.replace(/^#/, ''));
    const query = new URLSearchParams(window.location.search);
    const token = hash.get('access_token') || query.get('access_token') || '';
    if (token) {
      setRecoveryToken(token);
      // Clean sensitive token from URL bar
      window.history.replaceState({}, document.title, '/reset-password');
    }
  }, []);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    if (!recoveryToken.trim()) {
      setError('No active recovery session detected. Open the reset link from your email first.');
      return;
    }
    if (newPassword.length < 8) {
      setError('New password must be at least 8 characters long.');
      return;
    }
    if (newPassword !== confirmPassword) {
      setError('Passwords do not match.');
      return;
    }

    setSubmitting(true);
    try {
      const res = await studentApi.resetPassword({
        access_token: recoveryToken.trim(),
        new_password: newPassword,
      });
      setSuccessMsg(res.message);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to update password.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <AuthPageFrame
      title="Set a new password"
      subtitle="Choose a strong new password for your student account."
      onNavigate={onNavigate}
    >
      {successMsg ? (
        <div className="space-y-5">
          <div className="rounded-xl border border-[#bbf7d0] bg-[#ecfdf3] p-4 text-sm text-[#15803d]">
            <div className="flex items-center gap-2 font-bold">
              <CheckCircle2 className="h-4 w-4" />
              Password updated
            </div>
            <p className="mt-1.5 text-xs text-[#166534]">{successMsg}</p>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('/login')}
            className="inline-flex w-full items-center justify-center gap-2 rounded-full bg-[#111318] px-4 py-3 text-sm font-medium text-white hover:bg-[#272A33]"
          >
            Continue to Sign In
            <ArrowRight className="h-4 w-4" />
          </button>
        </div>
      ) : !recoveryToken ? (
        <div className="space-y-4">
          <div className="rounded-xl border border-[#FDE68A] bg-[#FFFBEB] p-4 text-xs leading-relaxed text-[#92400E]">
            Your password recovery link must be opened directly from the reset email sent to your inbox. If your link expired, request a new one below.
          </div>
          <button
            type="button"
            onClick={() => onNavigate('/forgot-password')}
            className="inline-flex w-full items-center justify-center gap-2 rounded-full bg-[#111318] px-4 py-3 text-sm font-medium text-white hover:bg-[#272A33]"
          >
            Request New Recovery Link
          </button>
        </div>
      ) : (
        <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4" noValidate>
          {error && (
            <div className="flex items-start gap-2 rounded-xl border border-[#FECACA] bg-[#FEF2F2] p-3 text-xs font-medium text-[#B91C1C]">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          <AuthFormField id="reset-pw" label="New Password" hint="Minimum 8 characters">
            <PasswordField
              id="reset-pw"
              value={newPassword}
              onChange={setNewPassword}
              autoComplete="new-password"
            />
          </AuthFormField>

          <AuthFormField id="reset-confirm" label="Confirm New Password">
            <PasswordField
              id="reset-confirm"
              value={confirmPassword}
              onChange={setConfirmPassword}
              autoComplete="new-password"
            />
          </AuthFormField>

          <button
            type="submit"
            disabled={submitting}
            className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-[#8A1C7C] px-4 py-3 text-sm font-semibold text-white hover:bg-[#6E1463]"
          >
            <KeyRound className="h-4 w-4" />
            {submitting ? 'Updating password…' : 'Update Password'}
          </button>
        </form>
      )}
    </AuthPageFrame>
  );
}
