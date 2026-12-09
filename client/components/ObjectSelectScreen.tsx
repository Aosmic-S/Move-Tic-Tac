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
      className="fixed inset-0 z-30 flex flex-col bg-[#0a1528]/35 text-[#faf6d8] overflow-y-auto"
      data-testid="object-select-screen"
    >
      {/* Floating Top Bar matching Homescreen Header */}
      <header className="flex items-center justify-between px-5 sm:px-10 py-4">
        <button
          type="button"
          onClick={onCancel}
          className="inline-flex items-center gap-1.5 font-display-marker text-base sm:text-lg tracking-wider text-[#faf6d8] hover:text-[#fde68a] menu-item-shadow px-2 py-1 rounded-md transition-transform active:scale-95 cursor-pointer"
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
          className="flex items-center gap-2 menu-item-shadow"
        >
          <Clock
            className={`w-4 h-4 ${
              secondsLeft <= 5 ? 'text-red-300' : 'text-[#fde68a]'
            }`}
          />
          <span
            className={`font-display-marker text-2xl sm:text-3xl tabular-nums ${
              secondsLeft <= 5 ? 'text-red-300' : 'text-[#faf6d8]'
            }`}
            aria-label={`${secondsLeft} seconds remaining`}
          >
            {secondsLeft}s
          </span>
        </motion.div>

        <div className="text-right menu-item-shadow">
          <div className="text-xs uppercase tracking-widest text-[#cbd9ed]">
            {opponentName}
          </div>
          <div className="text-xs sm:text-sm font-semibold text-[#faf6d8]">
            {oppLockedMeta
              ? `Locked: ${oppLockedMeta.name}`
              : oppMeta
                ? `Hovering: ${oppMeta.name}`
                : 'Choosing...'}
          </div>
        </div>
      </header>

      {/* Main Split */}
      <div className="flex-1 max-w-5xl w-full mx-auto px-4 sm:px-8 pb-6 pt-2 grid grid-cols-1 lg:grid-cols-[1.05fr_1fr] gap-6 items-center">
        {/* 3D Turntable Preview */}
        <motion.section
          initial={reducedMotion ? false : { opacity: 0, x: -20 }}
          animate={{ opacity: 1, x: 0 }}
          transition={{ duration: 0.34, ease: [0.16, 1, 0.3, 1] }}
          className="rounded-2xl border border-[#faf6d8]/22 bg-[#0d192e]/65 p-5 flex flex-col items-center shadow-2xl"
        >
          <div className="w-full flex items-center justify-between text-xs uppercase tracking-wider">
            <span
              className={
                activeSlot === 'P1'
                  ? 'text-[#fde68a] font-bold'
                  : 'text-sky-300 font-bold'
              }
            >
              {activePlayerName} ({activeSlot})
            </span>
            <span className="text-[#cbd9ed]">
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
            <h1 className="font-display-marker text-2xl sm:text-3xl tracking-wide text-[#faf6d8] title-text-shadow">
              {activeMeta.name}
            </h1>
            <p className="text-sm text-[#e5eef9] mt-1">{activeMeta.tagline}</p>
          </motion.div>
        </motion.section>

        {/* Valorant-style Object Grid + Lock In */}
        <section className="flex flex-col gap-4">
          <div>
            <h2 className="font-display-marker text-base uppercase tracking-[0.2em] text-[#faf6d8] menu-item-shadow mb-3">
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
                    className={`relative text-left p-3 rounded-xl border transition-colors min-h-[76px] flex flex-col justify-between shadow-lg ${
                      takenByOpp
                        ? 'border-white/10 bg-[#081223]/45 opacity-45 cursor-not-allowed'
                        : !unlocked
                          ? 'border-white/10 bg-[#081223]/55 opacity-60 cursor-not-allowed'
                          : isSelected
                            ? activeSlot === 'P1'
                              ? 'border-[#faf6d8] bg-[#faf6d8]/18'
                              : 'border-sky-300 bg-sky-400/20'
                            : 'border-[#faf6d8]/18 bg-[#0d192e]/65 hover:border-[#faf6d8]/55 cursor-pointer'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-1">
                      <span
                        className="w-2.5 h-2.5 rounded-full shrink-0"
                        style={{ backgroundColor: obj.accentColor }}
                      />
                      {!unlocked && (
                        <span className="inline-flex items-center gap-1 text-[10px] text-[#cbd9ed]">
                          <Lock className="w-3 h-3" />
                          {obj.unlockWinsRequired}W
                        </span>
                      )}
                      {takenByOpp && (
                        <span className="text-[10px] uppercase font-bold text-[#cbd9ed]">
                          Taken
                        </span>
                      )}
                      {isSelected && isLocked && (
                        <Check className="w-4 h-4 text-emerald-300" />
                      )}
                    </div>
                    <div className="mt-1.5">
                      <div className="text-sm font-bold text-[#faf6d8] leading-tight">
                        {obj.name}
                      </div>
                      <div className="text-[11px] text-[#cbd9ed] capitalize">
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
            className={`w-full py-3.5 px-5 rounded-xl font-display-marker text-lg uppercase tracking-wider transition-colors shadow-xl ${
              isLocked
                ? 'bg-emerald-500/25 border border-emerald-400/50 text-emerald-200 cursor-default'
                : canLock
                  ? 'bg-[#faf6d8] hover:bg-[#fde68a] text-[#0d192e] cursor-pointer'
                  : 'bg-[#13223b]/70 text-zinc-400 cursor-not-allowed'
            }`}
          >
            {isLocked ? 'Locked In · Waiting for Opponent' : 'Lock In'}
          </motion.button>
        </section>
      </div>
    </motion.div>
  );
}
