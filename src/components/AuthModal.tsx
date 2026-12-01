import React, { useEffect, useState } from 'react';
import { Lock, Mail, ShieldCheck, Truck, UserCheck, X } from 'lucide-react';
import { useAuth } from '../context/AuthContext';

export type AuthModalMode =
  | 'customer_login'
  | 'dealer_login'
  | 'admin_login'
  | 'claim_admin';

export const AuthModal: React.FC<{
  open: boolean;
  initialMode?: AuthModalMode;
  onClose: () => void;
  onAuthenticated: () => void;
}> = ({ open, initialMode = 'customer_login', onClose, onAuthenticated }) => {
  const {
    requiresBootstrap,
    loginWithPassword,
    claimSuperAdmin,
    loginWithGoogle,
  } = useAuth();

  const resolveInitialMode = (): AuthModalMode =>
    requiresBootstrap && initialMode === 'admin_login' ? 'claim_admin' : initialMode;

  const [mode, setMode] = useState<AuthModalMode>(resolveInitialMode);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  // Login / Admin Claim fields
  const [transportId, setTransportId] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [fullName, setFullName] = useState('');

  useEffect(() => {
    if (!open) return;
    setMode(requiresBootstrap && initialMode === 'admin_login' ? 'claim_admin' : initialMode);
    setError(null);
  }, [open, initialMode, requiresBootstrap]);

  if (!open) return null;

  const isCustomerLogin = mode === 'customer_login';
  const isDealerLogin = mode === 'dealer_login';
  const isAdminLogin = mode === 'admin_login';
  const isAdminPortalContext = initialMode === 'admin_login' || initialMode === 'claim_admin';

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setBusy(true);
    try {
      if (mode === 'customer_login') {
        await loginWithPassword(transportId.trim(), password, 'customer');
      } else if (mode === 'dealer_login') {
        await loginWithPassword(email.trim(), password, 'dealer');
      } else if (mode === 'admin_login') {
        await loginWithPassword(email.trim(), password, 'admin');
      } else {
        await claimSuperAdmin(fullName, email, password);
      }
      onAuthenticated();
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Authentication failed.');
    } finally {
      setBusy(false);
    }
  };

  const handleGoogleSignIn = async () => {
    setError(null);
    setBusy(true);
    try {
      const targetPortal = isDealerLogin ? 'dealer' : isAdminLogin ? 'admin' : undefined;
      await loginWithGoogle(targetPortal);
      onAuthenticated();
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Google Sign-In failed.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 p-4 overflow-y-auto">
      <div className="w-full max-w-lg rounded-2xl bg-white border border-slate-200 shadow-2xl overflow-hidden my-8">
        <div className="bg-[#0B1E3B] px-6 py-5 flex items-center justify-between">
          <div>
            <h2 className="text-lg font-bold text-white font-display">
              {isCustomerLogin
                ? 'Customer Sign In'
                : isDealerLogin
                ? 'Authorized Dealer Portal Login'
                : isAdminLogin
                ? 'Admin & Super Admin Portal Login'
                : 'DriveTrack Super Admin Setup'}
            </h2>
            <p className="text-xs text-emerald-300 mt-0.5">
              {isCustomerLogin
                ? 'Sign in with your Transport ID'
                : isDealerLogin
                ? 'Restricted to Authorized Dealer Accounts Only'
                : isAdminLogin
                ? 'Restricted to Super Admin & Operations Admin Only'
                : 'First-Run Super Admin Account Claim'}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg text-slate-300 hover:text-white hover:bg-white/10 cursor-pointer"
            aria-label="Close authentication modal"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Admin Setup Switcher (only shown on direct Admin portal when bootstrap is required) */}
        {isAdminPortalContext && requiresBootstrap && (
          <div className="px-6 pt-4">
            <div className="flex flex-wrap gap-1 p-1 bg-slate-100 rounded-lg">
              <button
                type="button"
                onClick={() => {
                  setMode('admin_login');
                  setError(null);
                }}
                className={`flex-1 px-3 py-2 text-xs font-semibold rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                  mode === 'admin_login'
                    ? 'bg-[#0B1E3B] text-white shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Admin / Super Admin
              </button>
              <button
                type="button"
                onClick={() => {
                  setMode('claim_admin');
                  setError(null);
                }}
                className={`flex-1 px-3 py-2 text-xs font-semibold rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                  mode === 'claim_admin'
                    ? 'bg-emerald-700 text-white shadow-sm'
                    : 'text-emerald-800 hover:bg-emerald-50'
                }`}
              >
                Setup Super Admin
              </button>
            </div>
          </div>
        )}

        <form onSubmit={handleSubmit} className="p-6 space-y-4">
          {mode === 'claim_admin' && (
            <div className="rounded-lg bg-emerald-50 border border-emerald-200 p-3.5 text-xs text-emerald-900">
              <div className="flex items-center gap-2 font-bold">
                <ShieldCheck className="w-4 h-4 text-emerald-700 shrink-0" />
                <span>First-Run Super Admin Setup</span>
              </div>
              <p className="mt-1 text-emerald-800">
                Create the primary Super Admin account to manage logos, GPS API providers, dealers, and fitment certificates.
              </p>
            </div>
          )}

          {error && (
            <div className="rounded-lg bg-red-50 border border-red-200 px-3.5 py-2.5 text-xs font-medium text-red-700">
              {error}
            </div>
          )}

          {mode === 'claim_admin' && (
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Full Name</label>
              <input
                type="text"
                required
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                placeholder="e.g. Akshay"
                className="w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-600"
              />
            </div>
          )}

          {isCustomerLogin ? (
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Transport ID
              </label>
              <div className="relative">
                <Truck className="w-4 h-4 text-slate-400 absolute left-3 top-3" />
                <input
                  type="text"
                  required
                  autoComplete="username"
                  value={transportId}
                  onChange={(e) => setTransportId(e.target.value)}
                  placeholder="Enter Transport ID"
                  className="w-full rounded-lg border border-slate-300 pl-9 pr-3.5 py-2.5 text-sm font-mono focus:outline-none focus:ring-2 focus:ring-emerald-600"
                />
              </div>
            </div>
          ) : (
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                {isDealerLogin
                  ? 'Dealer Email Address'
                  : 'Admin / Super Admin Email Address'}
              </label>
              <div className="relative">
                <Mail className="w-4 h-4 text-slate-400 absolute left-3 top-3" />
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder={isDealerLogin ? 'dealer@company.in' : 'admin@drivetrack.in'}
                  className="w-full rounded-lg border border-slate-300 pl-9 pr-3.5 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-600"
                />
              </div>
            </div>
          )}

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Password</label>
            <div className="relative">
              <Lock className="w-4 h-4 text-slate-400 absolute left-3 top-3" />
              <input
                type="password"
                required
                minLength={8}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Minimum 8 characters"
                className="w-full rounded-lg border border-slate-300 pl-9 pr-3.5 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-600"
              />
            </div>
          </div>

          <button
            type="submit"
            disabled={busy}
            className="w-full rounded-lg bg-[#0B1E3B] hover:bg-slate-800 text-white font-semibold py-2.5 text-sm transition-colors disabled:opacity-50 cursor-pointer"
          >
            {busy
              ? 'Verifying...'
              : mode === 'claim_admin'
              ? 'Claim Super Admin & Enter Dashboard'
              : mode === 'customer_login'
              ? 'Sign In'
              : mode === 'dealer_login'
              ? 'Open Dealer Portal'
              : 'Open Admin / Super Admin Portal'}
          </button>

          {!isCustomerLogin && (
            <>
              <div className="relative py-2">
                <div className="absolute inset-0 flex items-center">
                  <div className="w-full border-t border-slate-200" />
                </div>
                <div className="relative flex justify-center text-xs">
                  <span className="bg-white px-2.5 text-slate-500">or continue with SSO</span>
                </div>
              </div>

              <button
                type="button"
                disabled={busy}
                onClick={handleGoogleSignIn}
                className="w-full flex items-center justify-center gap-2 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 py-2.5 text-sm font-semibold text-slate-800 transition-colors cursor-pointer"
              >
                <UserCheck className="w-4 h-4 text-emerald-700" />
                <span>Sign in with Google</span>
              </button>
            </>
          )}
        </form>
      </div>
    </div>
  );
};
