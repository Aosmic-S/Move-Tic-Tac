import React, { useState } from 'react';
import { Download, Share, Smartphone, X } from 'lucide-react';
import { usePWAInstall } from '../utils/usePWAInstall';

interface PWAInstallButtonProps {
  className?: string;
  variant?: 'compact' | 'full' | 'tile';
}

export const PWAInstallButton: React.FC<PWAInstallButtonProps> = ({
  className = '',
  variant = 'compact',
}) => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showIOSModal, setShowIOSModal] = useState(false);

  // If already running as an installed PWA on device, hide button
  if (isInstalled) {
    return null;
  }

  // Chromium / Android / Desktop Chrome PWA prompt flow
  if (isInstallable) {
    if (variant === 'tile') {
      return (
        <button
          type="button"
          onClick={install}
          aria-label="Install Move Tic Tac app"
          className={`bb-panel bb-panel-hover p-2.5 text-left flex flex-col justify-between transition-colors cursor-pointer ${className}`}
        >
          <div className="flex items-center justify-between text-[11px] font-bold text-[#ff5a0a] uppercase tracking-wider">
            <span>OFFLINE APP</span>
            <Download className="w-3.5 h-3.5" />
          </div>
          <div className="font-display-condensed font-bold text-base uppercase tracking-wider text-[#fbf2e1] leading-none mt-1">
            INSTALL APP
          </div>
        </button>
      );
    }

    if (variant === 'full') {
      return (
        <button
          type="button"
          onClick={install}
          className={`w-full py-2.5 px-3 rounded-[2px] bg-[#ff5a0a] hover:bg-[#ff722e] text-[#120e0b] font-display-condensed font-bold text-sm uppercase tracking-wider flex items-center justify-center gap-2 cursor-pointer transition-colors ${className}`}
        >
          <Download className="w-4 h-4" />
          <span>Install Web App (Offline Play)</span>
        </button>
      );
    }

    return (
      <button
        type="button"
        onClick={install}
        aria-label="Install Move Tic Tac web app"
        className={`px-2.5 py-1 rounded-[2px] text-[10px] sm:text-xs font-bold uppercase tracking-wider bg-[#ff5a0a] hover:bg-[#ff722e] text-[#120e0b] inline-flex items-center gap-1.5 cursor-pointer transition-colors ${className}`}
      >
        <Download className="w-3 h-3 sm:w-3.5 sm:h-3.5" />
        <span>Install App</span>
      </button>
    );
  }

  // iOS Safari flow (beforeinstallprompt is not supported by WebKit, guide user)
  if (isIOS) {
    return (
      <>
        {variant === 'full' ? (
          <button
            type="button"
            onClick={() => setShowIOSModal(true)}
            className={`w-full py-2 px-3 rounded-[2px] bg-[#1a1410] hover:bg-[#251d17] border border-[#fff4e4]/18 text-xs font-semibold text-[#fbf2e1] flex items-center justify-center gap-2 cursor-pointer ${className}`}
          >
            <Smartphone className="w-4 h-4 text-[#ff5a0a]" />
            <span>Install on iPhone / iPad</span>
          </button>
        ) : (
          <button
            type="button"
            onClick={() => setShowIOSModal(true)}
            aria-label="Install instructions for iOS Safari"
            className={`px-2 py-1 rounded-[2px] text-[10px] font-bold uppercase tracking-wider border border-[#fff4e4]/20 bg-[#090706] text-[#fbf2e1]/85 hover:text-[#fbf2e1] inline-flex items-center gap-1 cursor-pointer ${className}`}
          >
            <Smartphone className="w-3 h-3 text-[#ff5a0a]" />
            <span>Install</span>
          </button>
        )}

        {showIOSModal && (
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Install on iPhone / iPad"
            className="fixed inset-0 z-50 flex items-center justify-center bg-[#090706]/75 p-4"
          >
            <div className="w-full max-w-xs rounded-[2px] bg-[#120e0b] border border-[#fff4e4]/25 p-5 shadow-2xl text-left space-y-3">
              <div className="flex items-center justify-between">
                <span className="font-display-condensed font-bold text-lg uppercase tracking-wide text-[#fbf2e1]">
                  Install on iPhone / iPad
                </span>
                <button
                  type="button"
                  onClick={() => setShowIOSModal(false)}
                  className="p-1 text-[#fbf2e1]/60 hover:text-[#fbf2e1] cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <p className="text-xs text-[#fbf2e1]/75 leading-relaxed">
                To download Move Tic Tac for offline play:
              </p>
              <ol className="text-xs text-[#fbf2e1]/90 space-y-2 list-decimal list-inside bg-[#090706] p-3 rounded-[2px] border border-[#fff4e4]/12">
                <li>
                  Tap the <Share className="w-3.5 h-3.5 inline mx-1 text-[#ff5a0a]" />{' '}
                  <strong>Share</strong> button in Safari.
                </li>
                <li>
                  Scroll down and tap <strong>Add to Home Screen</strong>.
                </li>
              </ol>
              <button
                type="button"
                onClick={() => setShowIOSModal(false)}
                className="w-full py-2 rounded-[2px] bg-[#ff5a0a] text-[#120e0b] font-display-condensed font-bold text-xs uppercase tracking-wider cursor-pointer"
              >
                GOT IT
              </button>
            </div>
          </div>
        )}
      </>
    );
  }

  return null;
};
