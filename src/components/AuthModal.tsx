import { useEffect, useState, type FormEvent } from 'react';
import { Lock, UserCheck, X } from 'lucide-react';
import { api, setAuthToken, type AdminAuthStatus, type AuthProvidersStatus } from '../lib/api.ts';
import type { Profile } from '../types/database.ts';

interface AuthModalProps {
  isOpen: boolean;
  initialTab?: 'student_login' | 'student_register' | 'admin';
  onClose: () => void;
  onAuthenticated: (user: Profile, token: string) => void;
}

export function AuthModal({ isOpen, initialTab = 'student_login', onClose, onAuthenticated }: AuthModalProps) {
  const [tab, setTab] = useState<'student_login' | 'student_register' | 'admin'>(initialTab);
  const [adminStatus, setAdminStatus] = useState<AdminAuthStatus | null>(null);
  const [providers, setProviders] = useState<AuthProvidersStatus>({
    supabaseActive: false,
    googleOAuthReady: false,
  });
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [passcode, setPasscode] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    setTab(initialTab);
    setError(null);
    setPassword('');
    setPasscode('');
    api
      .getAdminStatus()
      .then(setAdminStatus)
      .catch(() => setAdminStatus(null));
    api
      .getAuthProviders()
      .then(setProviders)
      .catch(() => setProviders({ supabaseActive: false, googleOAuthReady: false }));
  }, [isOpen, initialTab]);

  // Listen for iframe-safe postMessage from Supabase Google OAuth popup (/auth/callback)
  useEffect(() => {
    if (!isOpen) return;

    async function handleMessage(event: MessageEvent) {
      if (event.origin !== window.location.origin) return;
      const data = event.data as { type?: string; access_token?: string; error?: string } | null;
      if (!data || typeof data !== 'object') return;

      if (data.type === 'SUPABASE_OAUTH_ERROR') {
        setError(data.error || 'Google sign-in was cancelled or failed.');
        setSubmitting(false);
        return;
      }

      if (data.type === 'SUPABASE_OAUTH_SUCCESS' && typeof data.access_token === 'string') {
        setSubmitting(true);
        setError(null);
        try {
          setAuthToken(data.access_token);
          const me = await api.getMe();
          if (!me.user) {
            setAuthToken(null);
            throw new Error('Could not verify your Supabase profile after Google sign-in.');
          }
          onAuthenticated(me.user, data.access_token);
          onClose();
        } catch (err) {
          setAuthToken(null);
          setError(err instanceof Error ? err.message : 'Google sign-in verification failed.');
        } finally {
          setSubmitting(false);
        }
      }
    }

    window.addEventListener('message', handleMessage);
    return () => window.removeEventListener('message', handleMessage);
  }, [isOpen, onAuthenticated, onClose]);

  if (!isOpen) return null;

  async function handleGoogleSignIn() {
    setError(null);
    setSubmitting(true);
    try {
      const { url } = await api.getGoogleOAuthUrl();
      const popup = window.open(url, 'supabase_google_oauth', 'width=520,height=660');
      if (!popup) {
        setError('Popup blocked by browser. Please allow popups for this site and click Continue with Google again.');
        setSubmitting(false);
        return;
      }
      // Reset spinner if user manually closes popup without finishing
      const poll = window.setInterval(() => {
        if (popup.closed) {
          window.clearInterval(poll);
          setSubmitting(false);
        }
      }, 600);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Google sign-in is not configured yet.');
      setSubmitting(false);
    }
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      if (tab === 'student_register') {
        const res = await api.registerStudent({ full_name: fullName, email, password });
        onAuthenticated(res.user, res.token);
        onClose();
      } else if (tab === 'student_login') {
        const res = await api.login({ email, password });
        onAuthenticated(res.user, res.token);
        onClose();
      } else if (tab === 'admin') {
        if (adminStatus?.mode === 'env_passcode') {
          const res = await api.loginAdminPasscode(passcode);
          onAuthenticated(res.user, res.token);
          onClose();
        } else if (adminStatus?.mode === 'claim_required') {
          const res = await api.claimAdmin({ full_name: fullName, email, password });
          onAuthenticated(res.user, res.token);
          onClose();
        } else {
          const res = await api.login({ email, password });
          if (res.user.role !== 'admin') {
            throw new Error('This account does not have administrator privileges.');
          }
          onAuthenticated(res.user, res.token);
          onClose();
        }
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Authentication failed.');
    } finally {
      setSubmitting(false);
    }
  }

  async function handleDemoStudent() {
    setError(null);
    setSubmitting(true);
    try {
      const res = await api.loginDemoStudent();
      onAuthenticated(res.user, res.token);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to start student session.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 backdrop-blur-xs p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="auth-modal-title"
    >
      <div className="w-full max-w-md bg-white border border-slate-200 rounded-xl shadow-xl overflow-hidden">
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200">
          <h2 id="auth-modal-title" className="text-lg font-semibold text-slate-900">
            Account Access
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="p-2 text-slate-500 hover:text-slate-900 rounded-lg transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-6 space-y-5">
          {/* Interactive segmented tab selector */}
          <div className="grid grid-cols-3 gap-1 p-1 bg-slate-100 rounded-lg">
            <button
              type="button"
              onClick={() => {
                setTab('student_login');
                setError(null);
              }}
              className={`px-3 py-2 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                tab === 'student_login' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Student Sign In
            </button>
            <button
              type="button"
              onClick={() => {
                setTab('student_register');
                setError(null);
              }}
              className={`px-3 py-2 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                tab === 'student_register' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Register
            </button>
            <button
              type="button"
              onClick={() => {
                setTab('admin');
                setError(null);
              }}
              className={`px-3 py-2 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                tab === 'admin' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Admin Access
            </button>
          </div>

          {error && (
            <div className="p-3 text-sm text-red-700 bg-red-50 border border-red-200 rounded-lg" role="alert">
              {error}
            </div>
          )}

          {/* Continue with Google (Supabase OAuth popup flow) */}
          {tab !== 'admin' && (
            <div className="space-y-3">
              <button
                type="button"
                disabled={submitting}
                onClick={() => void handleGoogleSignIn()}
                className="w-full py-2.5 px-4 text-sm font-medium text-slate-800 bg-white hover:bg-slate-50 border border-slate-300 rounded-lg transition-colors flex items-center justify-center gap-2.5 cursor-pointer disabled:opacity-60"
              >
                <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
                  <path
                    fill="#4285F4"
                    d="M23.745 12.27c0-.79-.07-1.54-.19-2.27h-11.3v4.51h6.47c-.29 1.48-1.14 2.73-2.4 3.58v3h3.86c2.26-2.09 3.56-5.17 3.56-8.82z"
                  />
                  <path
                    fill="#34A853"
                    d="M12.255 24c3.24 0 5.95-1.08 7.93-2.91l-3.86-3c-1.08.72-2.45 1.16-4.07 1.16-3.13 0-5.78-2.11-6.73-4.96h-3.98v3.09C3.515 21.3 7.565 24 12.255 24z"
                  />
                  <path
                    fill="#FBBC05"
                    d="M5.525 14.29c-.25-.72-.38-1.49-.38-2.29s.14-1.57.38-2.29V6.62h-3.98a11.86 11.86 0 0 0 0 10.76l3.98-3.09z"
                  />
                  <path
                    fill="#EA4335"
                    d="M12.255 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C18.205 1.19 15.495 0 12.255 0c-4.69 0-8.74 2.7-10.71 6.62l3.98 3.09c.95-2.85 3.6-4.96 6.73-4.96z"
                  />
                </svg>
                Continue with Google
              </button>

              <div className="relative flex items-center">
                <div className="flex-1 border-t border-slate-200" />
                <span className="px-3 text-xs text-slate-400">or with email</span>
                <div className="flex-1 border-t border-slate-200" />
              </div>
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            {(tab === 'student_register' || (tab === 'admin' && adminStatus?.mode === 'claim_required')) && (
              <div>
                <label htmlFor="auth-fullname" className="block text-sm font-medium text-slate-700 mb-1.5">
                  Full Name
                </label>
                <input
                  id="auth-fullname"
                  type="text"
                  required
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  placeholder={tab === 'admin' ? 'Dr. Ananya Rao' : 'Rahul Sharma'}
                  className="w-full px-3.5 py-2.5 text-sm text-slate-900 bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-blue-700 focus:ring-2 focus:ring-blue-100"
                />
              </div>
            )}

            {!(tab === 'admin' && adminStatus?.mode === 'env_passcode') && (
              <div>
                <label htmlFor="auth-email" className="block text-sm font-medium text-slate-700 mb-1.5">
                  Email Address
                </label>
                <input
                  id="auth-email"
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder={tab === 'admin' ? 'admin@pecbt.edu' : 'student@university.edu'}
                  className="w-full px-3.5 py-2.5 text-sm text-slate-900 bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-blue-700 focus:ring-2 focus:ring-blue-100"
                />
              </div>
            )}

            {tab === 'admin' && adminStatus?.mode === 'env_passcode' ? (
              <div>
                <label htmlFor="auth-passcode" className="block text-sm font-medium text-slate-700 mb-1.5">
                  Server Admin Passcode
                </label>
                <input
                  id="auth-passcode"
                  type="password"
                  required
                  value={passcode}
                  onChange={(e) => setPasscode(e.target.value)}
                  placeholder="Enter configured ADMIN_PASSCODE"
                  className="w-full px-3.5 py-2.5 text-sm text-slate-900 bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-blue-700 focus:ring-2 focus:ring-blue-100"
                />
              </div>
            ) : (
              <div>
                <label htmlFor="auth-password" className="block text-sm font-medium text-slate-700 mb-1.5">
                  {tab === 'admin' && adminStatus?.mode === 'claim_required'
                    ? 'Create Admin Password (min. 8 characters)'
                    : 'Password'}
                </label>
                <input
                  id="auth-password"
                  type="password"
                  required
                  minLength={tab === 'admin' && adminStatus?.mode === 'claim_required' ? 8 : 6}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                  className="w-full px-3.5 py-2.5 text-sm text-slate-900 bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-blue-700 focus:ring-2 focus:ring-blue-100"
                />
              </div>
            )}

            {tab === 'admin' && adminStatus?.mode === 'claim_required' && (
              <p className="text-xs text-slate-600 leading-relaxed bg-slate-50 border border-slate-200 rounded-lg p-3">
                <Lock className="w-3.5 h-3.5 inline mr-1.5 text-slate-700" />
                First-run setup: claim the administrator account once. Your password is stored securely on the server,
                and this setup form locks automatically afterward.
              </p>
            )}

            <button
              type="submit"
              disabled={submitting}
              className="w-full py-2.5 px-4 text-sm font-semibold text-white bg-[#6d28d9] hover:bg-[#5b21b6] disabled:opacity-60 rounded-lg transition-colors cursor-pointer"
            >
              {submitting
                ? 'Please wait...'
                : tab === 'student_register'
                  ? 'Create Student Account'
                  : tab === 'admin' && adminStatus?.mode === 'claim_required'
                    ? 'Claim Admin Account'
                    : tab === 'admin'
                      ? 'Sign In to Admin Panel'
                      : 'Sign In'}
            </button>
          </form>

          {tab !== 'admin' && !providers.supabaseActive && (
            <div className="pt-4 border-t border-slate-200 space-y-2.5">
              <p className="text-xs text-slate-500">
                Running in local preview mode before Supabase secrets are configured:
              </p>
              <button
                type="button"
                disabled={submitting}
                onClick={() => void handleDemoStudent()}
                className="w-full py-2.5 px-4 text-sm font-medium text-slate-800 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors flex items-center justify-center gap-2 cursor-pointer"
              >
                <UserCheck className="w-4 h-4 text-blue-700" />
                Continue as Student (Rahul Sharma)
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
