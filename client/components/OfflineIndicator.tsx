import React from 'react';
import { WifiOff } from 'lucide-react';
import { useOnlineStatus } from '../utils/useOnlineStatus';

export const OfflineIndicator: React.FC = () => {
  const isOnline = useOnlineStatus();

  if (isOnline) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      className="pointer-events-auto fixed bottom-3 left-3 z-50 flex items-center gap-2 px-3 py-1.5 rounded-[2px] bg-[#2a170b] border border-[#ff5a0a] text-xs font-semibold text-[#fbf2e1] shadow-2xl animate-fade-in"
    >
      <WifiOff className="w-3.5 h-3.5 text-[#ff5a0a] shrink-0" />
      <span>
        Offline Mode · <strong>Pass &amp; Play</strong> &amp; <strong>Computer AI</strong> ready
      </span>
    </div>
  );
};
