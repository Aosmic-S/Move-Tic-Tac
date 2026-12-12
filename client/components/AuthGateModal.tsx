import { CloudCheck, Loader2, LogOut, UserCheck, WifiOff, X } from 'lucide-react';
import { BrandLogo } from './BrandLogo';
import { GoogleDirectSignInButton } from './GoogleDirectSignInButton';
import { useOnlineStatus } from '../utils/useOnlineStatus';

interface AuthGateModalProps {
  busy: boolean;
  error: string | null;
  authMode?: 'google' | 'guest' | null;
  googleEmail?: string | null;
  googleName?: string | null;
  canDismissToGuest?: boolean;
  showRedirectFallback?: boolean;
  showInlineGoogleFallback?: boolean;
  onGoogleLogin: () => void;
  onGoogleRedirectLogin?: () => void;
  onGoogleIdToken?: (idToken: string) => void;
  onGuestLogin: () => void;
  onSignOut?: () => void;
  onClose?: () => void;
}

export function AuthGateModal({
  busy,
  error,
  authMode = null,
  googleEmail = null,
  googleName = null,
  canDismissToGuest = false,
  showRedirectFallback = false,
  showInlineGoogleFallback = false,
  onGoogleLogin,
  onGoogleRedirectLogin,
  onGoogleIdToken,
  onGuestLogin,
  onSignOut,
  onClose,
}: AuthGateModalProps) {
  const isOnline = useOnlineStatus();
  const isGoogleSignedIn = authMode === 'google';

  return (
    <div
      className="fixed inset-0 z-40 flex items-center justify-center bg-[#0e0b09]/76 px-4 py-6"
      data-testid="auth-gate"
      role="dialog"
      aria-modal="true"
      aria-labelledby="auth-gate-title"
    >
      <div className="relative w-full max-w-md bb-panel border-t-2 border-t-[#ff5a0a] p-6 sm:p-7 shadow-2xl space-y-5">
        {(canDismissToGuest || isGoogleSignedIn) && onClose && (
          <button
            type="button"
            onClick={onClose}
            aria-label="Close account modal"
            className="absolute top-4 right-4 w-8 h-8 rounded-[2px] border border-[#fff4e4]/20 bg-[#090706] hover:border-[#ff5a0a] flex items-center justify-center text-[#fbf2e1]/75 hover:text-[#fbf2e1] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        )}

        <div className="flex flex-col items-start gap-1.5 pr-8">
          <BrandLogo />
          <p className="text-[11px] font-bold uppercase tracking-[0.22em] text-[#ff5a0a]">
            {isGoogleSignedIn ? 'Google Account Connected' : 'Choose Login Mode'}
          </p>
          <h2
            id="auth-gate-title"
            className="font-display-condensed font-extrabold text-3xl uppercase tracking-wide text-[#fbf2e1] leading-none pt-1"
          >
            {isGoogleSignedIn ? 'BENCH PASS ACTIVE' : 'PICK YOUR BENCH PASS'}
          </h2>
          <p className="text-xs text-[#fbf2e1]/75 leading-relaxed">
            {isGoogleSignedIn
              ? 'Your wins, desk theme, and unlocked pieces are synced to your Google account.'
              : 'Sign in with Google to save wins, bench rank, and desk pieces across devices, or jump straight onto the classroom desk as a Guest.'}
          </p>
        </div>

        {!isOnline && !isGoogleSignedIn && (
          <div className="px-3 py-2 rounded-[2px] bg-[#24170c] border border-[#ff5a0a]/45 text-xs text-[#ffd6c2] flex items-center gap-2">
            <WifiOff className="w-3.5 h-3.5 text-[#ff5a0a] shrink-0" aria-hidden="true" />
            <span>
              You are offline. Google Sign-In needs internet — Play as Guest works offline.
            </span>
          </div>
        )}

        {error && (
          <div
            role="alert"
            className="px-3 py-2.5 rounded-[2px] bg-[#2a120d] border border-[#ff5a0a]/65 text-xs text-[#ffd6c2] space-y-2"
          >
            <p className="leading-relaxed break-words">{error}</p>
            {showInlineGoogleFallback && onGoogleIdToken && isOnline && (
              <GoogleDirectSignInButton
                disabled={busy}
                onCredential={onGoogleIdToken}
              />
            )}
            {showRedirectFallback && onGoogleRedirectLogin && isOnline && (
              <button
                type="button"
                disabled={busy}
                onClick={onGoogleRedirectLogin}
                className="px-3 py-1.5 rounded-[2px] bg-[#ff5a0a] hover:bg-[#ff722e] disabled:opacity-60 text-[#120e0b] font-display-condensed font-bold text-xs uppercase tracking-wider cursor-pointer"
              >
                Use Full-Page Google Sign-In
              </button>
            )}
          </div>
        )}

        {isGoogleSignedIn ? (
          <div className="space-y-3">
            <div className="bb-panel p-3.5 flex items-center justify-between gap-3">
              <div className="min-w-0">
                <div className="text-xs font-bold text-[#fbf2e1] truncate">
                  {googleName || 'Google Player'}
                </div>
                <div className="text-[11px] text-[#fbf2e1]/65 truncate">
                  {googleEmail || 'Cloud sync enabled'}
                </div>
              </div>
              <span className="inline-flex items-center gap-1 px-2 py-1 rounded-[2px] bg-[#ff5a0a]/20 text-[#ff5a0a] text-[10px] font-bold uppercase tracking-wider shrink-0">
                <CloudCheck className="w-3.5 h-3.5" aria-hidden="true" />
                SYNCED
              </span>
            </div>

            <div className="flex items-center gap-2.5">
              {onClose && (
                <button
                  type="button"
                  onClick={onClose}
                  className="flex-1 px-4 py-3 rounded-[2px] bg-[#ff5a0a] hover:bg-[#ff722e] text-[#120e0b] font-display-condensed font-extrabold text-lg uppercase tracking-wider cursor-pointer"
                >
                  BACK TO DESK
                </button>
              )}
              {onSignOut && (
                <button
                  type="button"
                  disabled={busy}
                  onClick={onSignOut}
                  className="px-4 py-3 rounded-[2px] bg-[#1a1512] hover:bg-[#2a211c] border border-[#fff4e4]/25 text-xs font-bold uppercase tracking-wider text-[#fbf2e1] inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <LogOut className="w-3.5 h-3.5" aria-hidden="true" />
                  Sign Out
                </button>
              )}
            </div>
          </div>
        ) : (
          <div className="space-y-2.5">
            <button
              type="button"
              disabled={busy || !isOnline}
              onClick={onGoogleLogin}
              className="w-full px-4 py-3.5 rounded-[2px] bg-[#ff5a0a] hover:bg-[#ff722e] disabled:opacity-60 text-[#120e0b] flex items-center justify-between gap-3 transition-colors cursor-pointer active:scale-[0.99]"
            >
              <span className="flex items-center gap-3 min-w-0">
                {busy ? (
                  <Loader2 className="w-5 h-5 animate-spin shrink-0" aria-hidden="true" />
                ) : (
                  <span className="w-6 h-6 rounded-[2px] bg-[#fbf2e1] flex items-center justify-center shrink-0">
                    <svg viewBox="0 0 24 24" className="w-4 h-4" aria-hidden="true">
                      <path
                        fill="#EA4335"
                        d="M12 10.2v3.9h5.4c-.2 1.3-1.5 3.8-5.4 3.8-3.3 0-6-2.7-6-6s2.7-6 6-6c1.9 0 3.1.8 3.8 1.5l2.6-2.5C16.8 3.4 14.6 2.5 12 2.5 6.8 2.5 2.5 6.8 2.5 12s4.3 9.5 9.5 9.5c5.5 0 9.1-3.8 9.1-9.2 0-.6-.1-1.1-.2-1.6H12z"
                      />
                      <path
                        fill="#34A853"
                        d="M3.6 7.3l3.2 2.4C7.7 7.6 9.7 6 12 6c1.9 0 3.1.8 3.8 1.5l2.6-2.5C16.8 3.4 14.6 2.5 12 2.5 8.3 2.5 5.1 4.6 3.6 7.3z"
                      />
                      <path
                        fill="#FBBC05"
                        d="M12 21.5c2.6 0 4.8-.9 6.4-2.4l-3-2.5c-.8.6-1.9 1-3.4 1-3.8 0-5.1-2.5-5.4-3.8l-3.2 2.5c1.5 3.1 4.7 5.2 8.6 5.2z"
                      />
                      <path
                        fill="#4285F4"
                        d="M21.1 12.3c0-.6-.1-1.1-.2-1.6H12v3.9h5.4c-.3 1.4-1.1 2.4-2 3l3 2.5c1.8-1.7 2.7-4.2 2.7-7.8z"
                      />
                    </svg>
                  </span>
                )}
                <span className="text-left min-w-0">
                  <span className="block font-display-condensed font-extrabold text-xl uppercase tracking-wider leading-none">
                    {busy ? 'SIGNING IN...' : 'CONTINUE WITH GOOGLE'}
                  </span>
                  <span className="block text-[11px] font-semibold text-[#120e0b]/80 mt-0.5 truncate">
                    {isOnline ? 'Cloud save · Rank & unlocks synced' : 'Requires internet connection'}
                  </span>
                </span>
              </span>
              <span className="text-[11px] font-extrabold uppercase tracking-widest shrink-0">
                SYNC
              </span>
            </button>

            <button
              type="button"
              onClick={onGuestLogin}
              className="w-full px-4 py-3.5 bb-panel bb-panel-hover flex items-center justify-between gap-3 transition-colors cursor-pointer active:scale-[0.99]"
            >
              <span className="flex items-center gap-3 min-w-0">
                <span className="w-6 h-6 rounded-[2px] bg-[#241d18] border border-[#fff4e4]/20 flex items-center justify-center shrink-0">
                  <UserCheck className="w-3.5 h-3.5 text-[#fbf2e1]" aria-hidden="true" />
                </span>
                <span className="text-left min-w-0">
                  <span className="block font-display-condensed font-extrabold text-xl uppercase tracking-wider text-[#fbf2e1] leading-none">
                    {canDismissToGuest ? 'CONTINUE AS GUEST' : 'PLAY AS GUEST'}
                  </span>
                  <span className="block text-[11px] text-[#fbf2e1]/65 mt-0.5 truncate">
                    Instant play · Saved on this device
                  </span>
                </span>
              </span>
              <span className="text-[11px] font-bold uppercase tracking-widest text-[#fbf2e1]/60 shrink-0">
                LOCAL
              </span>
            </button>
          </div>
        )}

        <p className="text-[11px] text-[#fbf2e1]/50 text-center">
          You can switch between Guest and Google anytime inside your Profile.
        </p>
      </div>
    </div>
  );
}
