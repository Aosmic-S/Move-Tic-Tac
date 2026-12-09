import { motion } from 'motion/react';
import { Lock, Check, Clock, ArrowLeft } from 'lucide-react';
import { DESK_OBJECTS } from '../../shared';
import type { DeskObjectId, PlayerId } from '../../shared';
import { ObjectTurntableCanvas } from '../three/ObjectTurntableCanvas';

interface ObjectSelectScreenProps {
  activeSlot: PlayerId;
  activePlayerName: string;
  opponentName: string;
  selectedObject: DeskObjectId;
  isLocked: boolean;
  opponentHovered: DeskObjectId | null;
  opponentLocked: DeskObjectId | null;
  unlockedIds: DeskObjectId[];
  secondsLeft: number;
  reducedMotion: boolean;
  onSelectPreview: (objectId: DeskObjectId) => void;
  onLockIn: () => void;
  onCancel: () => void;
}

export function ObjectSelectScreen({
  activeSlot,
  activePlayerName,
  opponentName,
  selectedObject,
  isLocked,
  opponentHovered,
  opponentLocked,
  unlockedIds,
  secondsLeft,
  reducedMotion,
  onSelectPreview,
  onLockIn,
  onCancel,
}: ObjectSelectScreenProps) {
  const activeMeta =
    DESK_OBJECTS.find((o) => o.id === selectedObject) ?? DESK_OBJECTS[0];
  const oppMeta = opponentHovered
    ? DESK_OBJECTS.find((o) => o.id === opponentHovered)
    : null;
  const oppLockedMeta = opponentLocked
    ? DESK_OBJECTS.find((o) => o.id === opponentLocked)
    : null;

  const canLock =
    !isLocked &&
    unlockedIds.includes(selectedObject) &&
    opponentLocked !== selectedObject;

  return (
    <motion.div
      initial={reducedMotion ? false : { opacity: 0, y: 16 }}
      animate={{ opacity: 1, y: 0 }}
      exit={reducedMotion ? undefined : { opacity: 0, scale: 0.98 }}
      transition={{ duration: 0.28, ease: [0.16, 1, 0.3, 1] }}
      className="fixed inset-0 z-30 flex flex-col bg-[#0e0e0f] text-zinc-100 overflow-y-auto"
      data-testid="object-select-screen"
    >
      {/* Top bar */}
      <header className="flex items-center justify-between px-4 sm:px-6 py-3 border-b border-zinc-800/80">
        <button
          type="button"
          onClick={onCancel}
          className="inline-flex items-center gap-1.5 text-sm text-zinc-300 hover:text-white px-2.5 py-1.5 rounded-lg border border-zinc-800 bg-[#151518] transition-transform active:scale-95"
        >
          <ArrowLeft className="w-4 h-4" />
          Back
        </button>

        <motion.div
          animate={
            secondsLeft <= 5 && !reducedMotion
              ? { scale: [1, 1.09, 1] }
              : { scale: 1 }
          }
          transition={{ repeat: secondsLeft <= 5 ? Infinity : 0, duration: 0.7 }}
          className="flex items-center gap-2"
        >
          <Clock
            className={`w-4 h-4 ${
              secondsLeft <= 5 ? 'text-red-400' : 'text-amber-400'
            }`}
          />
          <span
            className={`text-xl font-black tabular-nums ${
              secondsLeft <= 5 ? 'text-red-400' : 'text-zinc-100'
            }`}
            aria-label={`${secondsLeft} seconds remaining`}
          >
            {secondsLeft}s
          </span>
        </motion.div>

        <div className="text-right">
          <div className="text-xs text-zinc-400">{opponentName}</div>
          <div className="text-xs font-semibold text-zinc-200">
            {oppLockedMeta
              ? `Locked: ${oppLockedMeta.name}`
              : oppMeta
                ? `Hovering: ${oppMeta.name}`
                : 'Choosing...'}
          </div>
        </div>
      </header>

      {/* Main split */}
      <div className="flex-1 max-w-5xl w-full mx-auto px-4 sm:px-6 py-4 grid grid-cols-1 lg:grid-cols-[1.05fr_1fr] gap-5 items-center">
        {/* 3D Turntable Preview */}
        <motion.section
          initial={reducedMotion ? false : { opacity: 0, x: -20 }}
          animate={{ opacity: 1, x: 0 }}
          transition={{ duration: 0.34, ease: [0.16, 1, 0.3, 1] }}
          className="rounded-2xl border border-zinc-800 bg-[#141417] p-4 flex flex-col items-center"
        >
          <div className="w-full flex items-center justify-between text-xs uppercase tracking-wider">
            <span
              className={
                activeSlot === 'P1'
                  ? 'text-amber-400 font-bold'
                  : 'text-blue-400 font-bold'
              }
            >
              {activePlayerName} ({activeSlot})
            </span>
            <span className="text-zinc-400">
              Motion: {activeMeta.motionStyle}
            </span>
          </div>

          <div className="w-full h-56 sm:h-72 my-1">
            <ObjectTurntableCanvas
              objectId={selectedObject}
              owner={activeSlot}
              reducedMotion={reducedMotion}
            />
          </div>

          <motion.div
            key={activeMeta.id}
            initial={reducedMotion ? false : { opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.2 }}
            className="w-full text-center"
          >
            <h1 className="text-xl sm:text-2xl font-black tracking-tight text-zinc-100">
              {activeMeta.name}
            </h1>
            <p className="text-sm text-zinc-400 mt-1">{activeMeta.tagline}</p>
          </motion.div>
        </motion.section>

        {/* Valorant-style Object Grid + Lock In */}
        <section className="flex flex-col gap-4">
          <div>
            <h2 className="text-xs font-bold uppercase tracking-[0.2em] text-zinc-400 mb-2.5">
              Select Desk Object
            </h2>
            <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-2 gap-2.5">
              {DESK_OBJECTS.map((obj, idx) => {
                const unlocked = unlockedIds.includes(obj.id);
                const takenByOpp = opponentLocked === obj.id;
                const isSelected = selectedObject === obj.id;
                const disabled = !unlocked || takenByOpp || isLocked;

                return (
                  <motion.button
                    key={obj.id}
                    type="button"
                    disabled={disabled}
                    initial={reducedMotion ? false : { opacity: 0, y: 12 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{
                      duration: 0.28,
                      delay: reducedMotion ? 0 : idx * 0.035,
                    }}
                    whileHover={
                      disabled || reducedMotion ? undefined : { y: -2, scale: 1.015 }
                    }
                    whileTap={
                      disabled || reducedMotion ? undefined : { scale: 0.97 }
                    }
                    onClick={() => onSelectPreview(obj.id)}
                    onMouseEnter={() => {
                      if (!disabled) onSelectPreview(obj.id);
                    }}
                    aria-label={`${obj.name}${
                      !unlocked
                        ? ` locked, win ${obj.unlockWinsRequired} matches to unlock`
                        : takenByOpp
                          ? ' taken by opponent'
                          : ''
                    }`}
                    className={`relative text-left p-3 rounded-xl border transition-colors min-h-[76px] flex flex-col justify-between ${
                      takenByOpp
                        ? 'border-zinc-800 bg-zinc-900/40 opacity-40 cursor-not-allowed'
                        : !unlocked
                          ? 'border-zinc-800/70 bg-zinc-950/60 opacity-55 cursor-not-allowed'
                          : isSelected
                            ? activeSlot === 'P1'
                              ? 'border-amber-400 bg-amber-500/12'
                              : 'border-blue-400 bg-blue-500/12'
                            : 'border-zinc-800 bg-[#151518] hover:border-zinc-600 cursor-pointer'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-1">
                      <span
                        className="w-2.5 h-2.5 rounded-full shrink-0"
                        style={{ backgroundColor: obj.accentColor }}
                      />
                      {!unlocked && (
                        <span className="inline-flex items-center gap-1 text-[10px] text-zinc-400">
                          <Lock className="w-3 h-3" />
                          {obj.unlockWinsRequired}W
                        </span>
                      )}
                      {takenByOpp && (
                        <span className="text-[10px] uppercase font-bold text-zinc-400">
                          Taken
                        </span>
                      )}
                      {isSelected && isLocked && (
                        <Check className="w-4 h-4 text-emerald-400" />
                      )}
                    </div>
                    <div className="mt-1.5">
                      <div className="text-sm font-bold text-zinc-100 leading-tight">
                        {obj.name}
                      </div>
                      <div className="text-[11px] text-zinc-400 capitalize">
                        {obj.motionStyle}
                      </div>
                    </div>
                  </motion.button>
                );
              })}
            </div>
          </div>

          <motion.button
            type="button"
            disabled={!canLock}
            whileHover={canLock && !reducedMotion ? { scale: 1.01 } : undefined}
            whileTap={canLock && !reducedMotion ? { scale: 0.97 } : undefined}
            onClick={onLockIn}
            data-testid="lock-in-button"
            className={`w-full py-3.5 px-5 rounded-xl font-black text-base uppercase tracking-wider transition-colors ${
              isLocked
                ? 'bg-emerald-600/25 border border-emerald-500/50 text-emerald-300 cursor-default'
                : canLock
                  ? 'bg-amber-400 hover:bg-amber-300 text-zinc-950 cursor-pointer'
                  : 'bg-zinc-800 text-zinc-500 cursor-not-allowed'
            }`}
          >
            {isLocked ? 'Locked In · Waiting for Opponent' : 'Lock In'}
          </motion.button>
        </section>
      </div>
    </motion.div>
  );
}
