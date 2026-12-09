import { motion } from 'motion/react';
import { DESK_OBJECTS } from '../../shared';
import type { DeskObjectId } from '../../shared';
import { ObjectTurntableCanvas } from '../three/ObjectTurntableCanvas';

interface VersusScreenProps {
  p1Name: string;
  p2Name: string;
  p1Object: DeskObjectId;
  p2Object: DeskObjectId;
  reducedMotion: boolean;
}

export function VersusScreen({
  p1Name,
  p2Name,
  p1Object,
  p2Object,
  reducedMotion,
}: VersusScreenProps) {
  const p1Meta = DESK_OBJECTS.find((o) => o.id === p1Object) ?? DESK_OBJECTS[0];
  const p2Meta = DESK_OBJECTS.find((o) => o.id === p2Object) ?? DESK_OBJECTS[1];

  return (
    <motion.div
      initial={reducedMotion ? false : { opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={reducedMotion ? undefined : { opacity: 0, scale: 1.04 }}
      transition={{ duration: 0.25 }}
      className="fixed inset-0 z-40 flex flex-col items-center justify-center bg-[#0a1528]/35 px-4 py-6 overflow-hidden"
      data-testid="versus-screen"
    >
      <motion.p
        initial={reducedMotion ? false : { opacity: 0, y: -12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.35 }}
        className="text-xs font-semibold uppercase tracking-[0.28em] text-[#e5eef9] menu-item-shadow mb-6"
      >
        Match Starting
      </motion.p>

      <div className="w-full max-w-3xl grid grid-cols-1 sm:grid-cols-[1fr_auto_1fr] items-center gap-4">
        {/* P1 Card slides in from left */}
        <motion.div
          initial={reducedMotion ? false : { opacity: 0, x: -70, rotate: -2 }}
          animate={{ opacity: 1, x: 0, rotate: 0 }}
          transition={{ type: 'spring', stiffness: 280, damping: 24 }}
          className="rounded-2xl border border-[#fde68a]/45 bg-[#0d192e]/72 p-4 flex flex-col items-center shadow-2xl"
        >
          <span className="text-xs font-bold uppercase tracking-wider text-[#fde68a]">
            Player 1
          </span>
          <h2 className="font-display-marker text-xl text-[#faf6d8] title-text-shadow mt-0.5">
            {p1Name}
          </h2>
          <div className="w-40 h-36 my-2">
            <ObjectTurntableCanvas
              objectId={p1Object}
              owner="P1"
              reducedMotion={reducedMotion}
            />
          </div>
          <span className="text-sm font-semibold text-[#e5eef9]">
            {p1Meta.name}
          </span>
        </motion.div>

        {/* Central VS Clash Emblem */}
        <div className="relative flex items-center justify-center py-2">
          {!reducedMotion && (
            <motion.span
              initial={{ scale: 0.4, opacity: 0.9 }}
              animate={{ scale: 2.2, opacity: 0 }}
              transition={{ duration: 0.75, delay: 0.16, ease: 'easeOut' }}
              className="absolute w-14 h-14 rounded-full border-2 border-[#faf6d8]/75 pointer-events-none"
            />
          )}
          <motion.span
            initial={reducedMotion ? false : { scale: 2.3, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            transition={{
              type: 'spring',
              stiffness: 360,
              damping: 20,
              delay: reducedMotion ? 0 : 0.12,
            }}
            className="font-display-marker text-5xl sm:text-6xl italic tracking-tighter text-[#faf6d8] title-text-shadow px-3"
          >
            VS
          </motion.span>
        </div>

        {/* P2 Card slides in from right */}
        <motion.div
          initial={reducedMotion ? false : { opacity: 0, x: 70, rotate: 2 }}
          animate={{ opacity: 1, x: 0, rotate: 0 }}
          transition={{ type: 'spring', stiffness: 280, damping: 24 }}
          className="rounded-2xl border border-sky-300/45 bg-[#0d192e]/72 p-4 flex flex-col items-center shadow-2xl"
        >
          <span className="text-xs font-bold uppercase tracking-wider text-sky-300">
            Player 2
          </span>
          <h2 className="font-display-marker text-xl text-[#faf6d8] title-text-shadow mt-0.5">
            {p2Name}
          </h2>
          <div className="w-40 h-36 my-2">
            <ObjectTurntableCanvas
              objectId={p2Object}
              owner="P2"
              reducedMotion={reducedMotion}
            />
          </div>
          <span className="text-sm font-semibold text-[#e5eef9]">
            {p2Meta.name}
          </span>
        </motion.div>
      </div>
    </motion.div>
  );
}
