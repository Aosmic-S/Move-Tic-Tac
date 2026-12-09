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
          className="fixed inset-0 z-50 flex flex-col items-center justify-center bg-[#0e0e0f] px-6 text-center"
        >
          <motion.div
            initial={{ scale: 0.92, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            transition={{ type: 'spring', stiffness: 300, damping: 24 }}
          >
            <BrandLogo />
          </motion.div>
          <div className="mt-8 w-10 h-10 rounded-full border-2 border-zinc-700 border-t-amber-400 animate-spin" />
          <p className="mt-5 text-lg font-semibold text-zinc-100">
            Waking the server...
          </p>
          <AnimatePresence mode="wait">
            <motion.p
              key={quipIndex}
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              transition={{ duration: 0.2 }}
              className="mt-1.5 text-sm text-zinc-400"
            >
              {LOADING_QUIPS[quipIndex]}
            </motion.p>
          </AnimatePresence>
          {onCancel && (
            <button
              type="button"
              onClick={onCancel}
              className="mt-6 px-4 py-2 rounded-lg border border-zinc-700 bg-zinc-900 text-sm text-zinc-200 hover:bg-zinc-800 transition-transform active:scale-95"
            >
              Cancel
            </button>
          )}
        </motion.div>
      )}
    </AnimatePresence>
  );
}
