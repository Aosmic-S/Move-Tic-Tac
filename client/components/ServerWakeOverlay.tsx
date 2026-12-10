import { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { LOADING_QUIPS } from '../../shared';
import { BrandLogo } from './BrandLogo';

interface ServerWakeOverlayProps {
  visible: boolean;
  onCancel?: () => void;
}

export function ServerWakeOverlay({
  visible,
  onCancel,
}: ServerWakeOverlayProps) {
  const [quipIndex, setQuipIndex] = useState(0);

  useEffect(() => {
    if (!visible) return;
    const id = window.setInterval(() => {
      setQuipIndex((prev) => (prev + 1) % LOADING_QUIPS.length);
    }, 1800);
    return () => window.clearInterval(id);
  }, [visible]);

  return (
    <AnimatePresence>
      {visible && (
        <motion.div
          role="status"
          aria-live="polite"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.22 }}
          className="fixed inset-0 z-50 flex flex-col items-center justify-center bg-[#0e0b09]/85 px-6 text-center"
        >
          <BrandLogo />
          <div className="mt-8 w-9 h-9 rounded-full border-2 border-[#fff4e4]/20 border-t-[#ff5a0a] animate-spin" />
          <p className="mt-5 font-display-condensed font-bold text-2xl uppercase tracking-wide text-[#fbf2e1]">
            Waking the server...
          </p>
          <p className="mt-1.5 text-sm text-[#fbf2e1]/75">
            {LOADING_QUIPS[quipIndex]}
          </p>
          {onCancel && (
            <button
              type="button"
              onClick={onCancel}
              className="mt-6 px-5 py-2.5 bb-panel bb-panel-hover text-xs font-bold uppercase tracking-wider text-[#fbf2e1] cursor-pointer"
            >
              Cancel
            </button>
          )}
        </motion.div>
      )}
    </AnimatePresence>
  );
}
