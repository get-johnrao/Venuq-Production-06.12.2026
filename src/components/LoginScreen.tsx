import React, { useState } from 'react';
import { useBEMS } from '../context/BEMSContext';
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  Building2,
  Eye,
  EyeOff,
  Lock,
  ShieldCheck,
  User,
} from 'lucide-react';

interface LoginScreenProps {
  onBackToWebsite?: () => void;
}

export const LoginScreen: React.FC<LoginScreenProps> = ({ onBackToWebsite }) => {
  const {
    currentUser,
    loginWithUsernamePassword,
    closeLoginScreen,
    authError,
  } = useBEMS();

  const [isLoading, setIsLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');

  // Primary Local Authentication (Property / Unit Code + Username + Password)
  const [propertyCode, setPropertyCode] = useState('');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);

  const handleCredentialSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage('');

    const cleanPropertyCode = propertyCode.trim().toUpperCase();
    const cleanUsername = username.trim();

    if (!cleanPropertyCode) {
      setErrorMessage('Please enter your Property / Unit Code.');
      return;
    }
    if (!cleanUsername) {
      setErrorMessage('Please enter your username.');
      return;
    }
    if (!password) {
      setErrorMessage('Please enter your password.');
      return;
    }

    setIsLoading(true);
    try {
      const res = await loginWithUsernamePassword(cleanUsername, password, cleanPropertyCode);
      if (!res.success && res.error) {
        setErrorMessage(res.error);
      }
    } catch (err: unknown) {
      const message = err instanceof Error && err.message ? err.message : 'Invalid Credentials';
      setErrorMessage(message);
    } finally {
      setIsLoading(false);
    }
  };

  const displayError = errorMessage || authError;

  return (
    <div
      id="login-container"
      className="min-h-screen flex items-center justify-center bg-slate-50 px-4 py-10 text-slate-950 antialiased"
    >
      <div className="w-full max-w-md space-y-6 rounded-2xl border border-sky-200 bg-white p-6 shadow-sm sm:p-8">
        {currentUser ? (
          <button
            type="button"
            onClick={closeLoginScreen}
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-600 hover:text-teal-800 transition-colors cursor-pointer"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Back to VenuQ Dashboard</span>
          </button>
        ) : onBackToWebsite ? (
          <button
            type="button"
            onClick={onBackToWebsite}
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-600 hover:text-teal-800 transition-colors cursor-pointer"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Back to VenuQ.in Website</span>
          </button>
        ) : null}

        {/* Branding */}
        <div className="text-center space-y-2">
          <div className="w-12 h-12 mx-auto overflow-hidden rounded-xl flex items-center justify-center">
            <div className="w-full h-full bg-slate-950 rounded-[14px] flex items-center justify-center text-teal-400 font-extrabold text-xl tracking-tighter">
              VQ
            </div>
          </div>
          <div>
            <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-slate-950">
              VenuQ
            </h1>
            <p className="text-xs sm:text-sm font-semibold text-teal-800 tracking-wide">
              Smart Venue Management (Powered by HotQube)
            </p>
          </div>
        </div>

        {/* Inline Error Message */}
        {displayError && (
          <div
            id="login-error-banner"
            className="p-3.5 rounded-xl bg-rose-50 border border-rose-200 flex items-start gap-2.5 text-rose-800 text-xs sm:text-sm"
          >
            <AlertCircle className="w-4 h-4 text-rose-700 shrink-0 mt-0.5" />
            <span className="font-medium leading-snug">{displayError}</span>
          </div>
        )}

        {/* Local Username & Password Authentication with Enforced Property Code */}
        <div className="space-y-4">
          <div className="p-3 rounded-xl bg-sky-50 border border-sky-100 text-center">
            <p className="text-sm font-semibold text-slate-950">
              Staff &amp; Property Sign In
            </p>
            <p className="text-xs text-slate-600 mt-0.5">
              Enter your Property Unit Code, Username, and Password
            </p>
          </div>

          <form onSubmit={handleCredentialSubmit} className="space-y-3.5">
            {/* Mandatory Property Unit Code Field */}
            <div className="space-y-1">
              <label
                htmlFor="login-property-code"
                className="text-xs font-semibold text-slate-800 flex items-center gap-1"
              >
                <Building2 className="w-3 h-3 text-teal-700" />
                <span>Property / Unit Code *</span>
              </label>
              <input
                id="login-property-code"
                type="text"
                maxLength={8}
                value={propertyCode}
                onChange={(e) => setPropertyCode(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ''))}
                placeholder="Enter Property Unit Code"
                required
                disabled={isLoading}
                className="w-full px-3.5 py-2.5 bg-white border border-slate-300 rounded-xl text-slate-950 font-mono font-bold uppercase placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-teal-700 text-xs sm:text-sm tracking-wider"
              />
            </div>

            <div className="space-y-1">
              <label
                htmlFor="login-username"
                className="text-xs font-semibold text-slate-800 flex items-center gap-1"
              >
                <User className="w-3 h-3 text-teal-700" />
                <span>Username *</span>
              </label>
              <input
                id="login-username"
                type="text"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                placeholder="Enter username"
                autoComplete="username"
                required
                disabled={isLoading}
                className="w-full px-3.5 py-2.5 bg-white border border-slate-300 rounded-xl text-slate-950 placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-teal-700 text-xs sm:text-sm font-medium"
              />
            </div>

            <div className="space-y-1">
              <label
                htmlFor="login-password"
                className="text-xs font-semibold text-slate-800 flex items-center gap-1"
              >
                <Lock className="w-3 h-3 text-teal-700" />
                <span>Password *</span>
              </label>
              <div className="relative">
                <input
                  id="login-password"
                  type={showPassword ? 'text' : 'password'}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                  autoComplete="current-password"
                  required
                  disabled={isLoading}
                  className="w-full pl-3.5 pr-10 py-2.5 bg-white border border-slate-300 rounded-xl text-slate-950 placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-teal-700 text-xs sm:text-sm"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-slate-600 hover:text-teal-800 cursor-pointer"
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                >
                  {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            <button
              id="credential-signin-btn"
              type="submit"
              disabled={isLoading}
              className="w-full py-3 px-4 bg-teal-700 hover:bg-teal-800 disabled:opacity-60 text-white font-bold rounded-xl flex items-center justify-center gap-2 transition-all cursor-pointer text-sm"
            >
              {isLoading ? (
                <div className="w-5 h-5 border-2 border-white border-t-transparent rounded-full animate-spin" />
              ) : (
                <>
                  <ShieldCheck className="w-4 h-4" />
                  <span>Sign In to VenuQ</span>
                  <ArrowRight className="w-4 h-4" />
                </>
              )}
            </button>
          </form>

          <p className="text-[10px] text-center text-slate-500 pt-2">
            Emergency Helpline :- 8249770898
          </p>
        </div>
      </div>
    </div>
  );
};
