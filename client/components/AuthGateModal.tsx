import { Loader2, UserCheck } from 'lucide-react';
import { BrandLogo } from './BrandLogo';

interface AuthGateModalProps {
  busy: boolean;
  error: string | null;
  canDismissToGuest?: boolean;
  onGoogleLogin: () => void;
  onGuestLogin: () => void;
}

export function AuthGateModal({
  busy,
  error,
  onGoogleLogin,
  onGuestLogin,
}: AuthGateModalProps) {
  return (
    <div
      className="fixed inset-0 z-40 flex items-center justify-center bg-[#0e0b09]/76 px-4 py-6"
      data-testid="auth-gate"
      role="dialog"
      aria-modal="true"
      aria-labelledby="auth-gate-title"
    >
      <div className="w-full max-w-md bb-panel border-t-2 border-t-[#ff5a0a] p-6 sm:p-7 shadow-2xl space-y-5">
        <div className="flex flex-col items-start gap-1.5">
          <BrandLogo />
          <p className="text-[11px] font-bold uppercase tracking-[0.22em] text-[#ff5a0a]">
            Choose Login Mode
          </p>
          <h2
            id="auth-gate-title"
            className="font-display-condensed font-extrabold text-3xl uppercase tracking-wide text-[#fbf2e1] leading-none pt-1"
          >
            PICK YOUR BENCH PASS
          </h2>
          <p className="text-xs text-[#fbf2e1]/75 leading-relaxed">
            Sign in with Google to save wins, bench rank, and desk pieces across
            devices, or jump straight onto the classroom desk as a Guest.
          </p>
        </div>

        {error && (
          <div
            role="alert"
            className="px-3 py-2.5 rounded-[2px] bg-[#2a120d] border border-[#ff5a0a]/65 text-xs text-[#ffd6c2]"
          >
            {error}
          </div>
        )}

        <div className="space-y-2.5">
          <button
            type="button"
            disabled={busy}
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
                  Cloud save · Rank &amp; unlocks synced
                </span>
              </span>
            </span>
            <span className="text-[11px] font-extrabold uppercase tracking-widest shrink-0">
              SYNC
            </span>
          </button>

          <button
            type="button"
            disabled={busy}
            onClick={onGuestLogin}
            className="w-full px-4 py-3.5 bb-panel bb-panel-hover disabled:opacity-60 flex items-center justify-between gap-3 transition-colors cursor-pointer active:scale-[0.99]"
          >
            <span className="flex items-center gap-3 min-w-0">
              <span className="w-6 h-6 rounded-[2px] bg-[#241d18] border border-[#fff4e4]/20 flex items-center justify-center shrink-0">
                <UserCheck className="w-3.5 h-3.5 text-[#fbf2e1]" aria-hidden="true" />
              </span>
              <span className="text-left min-w-0">
                <span className="block font-display-condensed font-extrabold text-xl uppercase tracking-wider text-[#fbf2e1] leading-none">
                  PLAY AS GUEST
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

        <p className="text-[11px] text-[#fbf2e1]/50 text-center">
          You can switch between Guest and Google anytime inside your Profile.
        </p>
      </div>
    </div>
  );
}
