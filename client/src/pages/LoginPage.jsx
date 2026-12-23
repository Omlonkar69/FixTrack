import { useId, useState } from 'react';
import { Navigate, useNavigate } from 'react-router-dom';
import { GoogleLogin } from '@react-oauth/google';
import { useAuth } from '../context/AuthContext';
import { getErrorMessage } from '../api/axios';
import { getHomeRouteForRole } from '../utils/formatters';
import { AlertTriangleIcon, EyeIcon, EyeOffIcon, WrenchIcon } from '../components/Icons';

const GOOGLE_CLIENT_ID = (import.meta.env.VITE_GOOGLE_CLIENT_ID || '').trim();

export default function LoginPage() {
  const { isAuthenticated, user, login, loginWithGoogle } = useAuth();
  const navigate = useNavigate();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  const emailId = useId();
  const passwordId = useId();
  const errorId = useId();

  if (isAuthenticated && user) {
    return <Navigate to={getHomeRouteForRole(user.role)} replace />;
  }

  const handleSubmit = async (event) => {
    event.preventDefault();
    setError('');

    if (!email.trim() || !password) {
      setError('Please enter both your email address and password.');
      document.getElementById(!email.trim() ? emailId : passwordId)?.focus();
      return;
    }

    setSubmitting(true);
    try {
      const signedInUser = await login(email.trim(), password);
      navigate(getHomeRouteForRole(signedInUser.role), { replace: true });
    } catch (err) {
      setError(getErrorMessage(err, 'Login failed. Please check your credentials.'));
    } finally {
      setSubmitting(false);
    }
  };

  const handleGoogleSuccess = async (credentialResponse) => {
    setError('');
    const credential = credentialResponse?.credential;
    if (!credential) {
      setError('Google Sign-In did not return a valid credential. Please try again.');
      return;
    }

    setSubmitting(true);
    try {
      const signedInUser = await loginWithGoogle(credential);
      navigate(getHomeRouteForRole(signedInUser.role), { replace: true });
    } catch (err) {
      setError(getErrorMessage(err, 'Google Sign-In failed.'));
    } finally {
      setSubmitting(false);
    }
  };

  const handleGoogleError = () => {
    setError('Google Sign-In popup was cancelled or failed. Please try again or use email login.');
  };

  const fillDemo = (demoEmail, demoPassword) => {
    setEmail(demoEmail);
    setPassword(demoPassword);
    setError('');
  };

  return (
    <main className="mx-auto flex min-h-[calc(100dvh-73px)] max-w-md flex-col justify-center px-4 py-10 sm:px-6">
      <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm dark:border-slate-800 dark:bg-slate-900 sm:p-8">
        <div className="text-center">
          <span className="mx-auto inline-flex h-12 w-12 items-center justify-center rounded-2xl bg-slate-900 text-teal-400 dark:bg-slate-800 dark:ring-1 dark:ring-slate-700">
            <WrenchIcon className="h-6 w-6" />
          </span>
          <h1 className="mt-4 text-2xl font-extrabold tracking-tight text-slate-900 dark:text-white">
            Staff &amp; Admin Sign In
          </h1>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            Authorized FixTrack team members only.
          </p>
        </div>

        {error && (
          <div
            id={errorId}
            role="alert"
            className="mt-5 flex items-start gap-2.5 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm font-medium text-rose-800 dark:border-rose-800 dark:bg-rose-950/50 dark:text-rose-300"
          >
            <AlertTriangleIcon className="mt-0.5 h-4 w-4 shrink-0 text-rose-600 dark:text-rose-400" />
            <span>{error}</span>
          </div>
        )}

        <form onSubmit={handleSubmit} noValidate className="mt-6 space-y-4">
          <div>
            <label htmlFor={emailId} className="block text-sm font-bold text-slate-800 dark:text-slate-200">
              Email Address <span className="text-rose-600 dark:text-rose-400" aria-hidden="true">*</span>
            </label>
            <input
              id={emailId}
              name="email"
              type="email"
              autoComplete="email"
              autoCorrect="off"
              autoCapitalize="none"
              spellCheck={false}
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="you@fixtrack.com"
              className="mt-1.5 min-h-12 w-full rounded-xl border border-slate-300 bg-slate-50 px-3.5 py-2.5 text-base text-slate-900 placeholder:text-slate-400 focus:bg-white dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 dark:placeholder:text-slate-500 dark:focus:bg-slate-900"
            />
          </div>

          <div>
            <label htmlFor={passwordId} className="block text-sm font-bold text-slate-800 dark:text-slate-200">
              Password <span className="text-rose-600 dark:text-rose-400" aria-hidden="true">*</span>
            </label>
            <div className="relative mt-1.5">
              <input
                id={passwordId}
                name="password"
                type={showPassword ? 'text' : 'password'}
                autoComplete="current-password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Enter your password"
                className="min-h-12 w-full rounded-xl border border-slate-300 bg-slate-50 py-2.5 pl-3.5 pr-12 text-base text-slate-900 placeholder:text-slate-400 focus:bg-white dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 dark:placeholder:text-slate-500 dark:focus:bg-slate-900"
              />
              <button
                type="button"
                aria-pressed={showPassword}
                aria-label={showPassword ? 'Hide password' : 'Show password'}
                onClick={() => setShowPassword((prev) => !prev)}
                className="absolute inset-y-0 right-1 inline-flex w-10 items-center justify-center rounded-lg text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-100"
              >
                {showPassword ? <EyeOffIcon className="h-5 w-5" /> : <EyeIcon className="h-5 w-5" />}
              </button>
            </div>
          </div>

          <button
            type="submit"
            disabled={submitting}
            className="inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-xl bg-slate-900 px-4 py-2.5 text-sm font-bold text-white transition-colors hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-60 dark:bg-slate-100 dark:text-slate-950 dark:hover:bg-white"
          >
            {submitting ? 'Signing in...' : 'Sign In'}
          </button>
        </form>

        <div className="my-6 flex items-center gap-3" aria-hidden="true">
          <div className="h-px flex-1 bg-slate-200 dark:bg-slate-700" />
          <span className="text-xs font-bold tracking-wider text-slate-400 dark:text-slate-500">OR</span>
          <div className="h-px flex-1 bg-slate-200 dark:bg-slate-700" />
        </div>

        <div className="flex flex-col items-center">
          {GOOGLE_CLIENT_ID ? (
            <div className="dark:rounded-lg dark:bg-white dark:p-1">
              <GoogleLogin
                onSuccess={handleGoogleSuccess}
                onError={handleGoogleError}
                width="312"
                theme="outline"
                size="large"
                text="continue_with"
                shape="rectangular"
              />
            </div>
          ) : (
            <p className="w-full rounded-xl border border-dashed border-slate-300 bg-slate-50 px-4 py-3 text-center text-xs text-slate-500 dark:border-slate-700 dark:bg-slate-800/70 dark:text-slate-400">
              Google Sign-In is disabled — set <code className="font-mono font-semibold text-slate-700 dark:text-slate-200">VITE_GOOGLE_CLIENT_ID</code> to enable.
            </p>
          )}
        </div>

        <div className="mt-6 rounded-xl border border-slate-200 bg-slate-50 p-4 dark:border-slate-800 dark:bg-slate-800/60">
          <p className="text-xs font-extrabold tracking-wide text-slate-700 uppercase dark:text-slate-200">
            Demo Credentials
          </p>
          <div className="mt-2.5 space-y-2 text-xs">
            <div className="flex items-center justify-between gap-2 rounded-lg bg-white px-3 py-2 ring-1 ring-slate-200 dark:bg-slate-900 dark:ring-slate-700">
              <div className="min-w-0">
                <span className="font-bold text-teal-800 dark:text-teal-300">Admin</span>
                <p className="truncate font-mono text-slate-700 dark:text-slate-300">
                  admin@fixtrack.com / Admin@123
                </p>
              </div>
              <button
                type="button"
                onClick={() => fillDemo('admin@fixtrack.com', 'Admin@123')}
                className="shrink-0 rounded-md bg-teal-50 px-2.5 py-1 font-bold text-teal-800 hover:bg-teal-100 dark:bg-teal-950/70 dark:text-teal-300 dark:hover:bg-teal-900/70"
              >
                Fill
              </button>
            </div>
            <div className="flex items-center justify-between gap-2 rounded-lg bg-white px-3 py-2 ring-1 ring-slate-200 dark:bg-slate-900 dark:ring-slate-700">
              <div className="min-w-0">
                <span className="font-bold text-amber-800 dark:text-amber-300">Staff</span>
                <p className="truncate font-mono text-slate-700 dark:text-slate-300">
                  staff@fixtrack.com / Staff@123
                </p>
              </div>
              <button
                type="button"
                onClick={() => fillDemo('staff@fixtrack.com', 'Staff@123')}
                className="shrink-0 rounded-md bg-amber-50 px-2.5 py-1 font-bold text-amber-800 hover:bg-amber-100 dark:bg-amber-950/60 dark:text-amber-300 dark:hover:bg-amber-900/60"
              >
                Fill
              </button>
            </div>
          </div>
          <p className="mt-3 text-[11px] leading-relaxed text-slate-500 dark:text-slate-400">
            Note: Google Sign-In is closed signup and restricted to pre-approved emails in the
            server allowlist (<code className="font-mono">ALLOWED_ADMIN_EMAILS</code> /{' '}
            <code className="font-mono">ALLOWED_STAFF_EMAILS</code>).
          </p>
        </div>
      </div>
    </main>
  );
}
