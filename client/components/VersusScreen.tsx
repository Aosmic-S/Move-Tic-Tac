import { motion } from 'motion/react';
import { DESK_OBJECTS } from '../../shared';
import type { DeskObjectId } from '../../shared';
import { ObjectTurntableCanvas } from '../three/ObjectTurntableCanvas';
import type { StudentAvatarId } from '../utils/storage';
import { StudentAvatar } from './StudentAvatar';

interface VersusScreenProps {
  p1Name: string;
  p2Name: string;
  p1Object: DeskObjectId;
  p2Object: DeskObjectId;
  p1AvatarId?: StudentAvatarId;
  p2AvatarId?: StudentAvatarId;
  reducedMotion: boolean;
}

export function VersusScreen({
  p1Name,
  p2Name,
  p1Object,
  p2Object,
  p1AvatarId = 'arjun',
  p2AvatarId = 'pinky',
  reducedMotion,
}: VersusScreenProps) {
  const p1Meta = DESK_OBJECTS.find((o) => o.id === p1Object) ?? DESK_OBJECTS[0];
  const p2Meta = DESK_OBJECTS.find((o) => o.id === p2Object) ?? DESK_OBJECTS[1];

  return (
    <motion.div
      initial={reducedMotion ? false : { opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={reducedMotion ? undefined : { opacity: 0, scale: 1.03 }}
      transition={{ duration: 0.22 }}
      className="fixed inset-0 z-40 flex flex-col items-center justify-center bg-[#0e0b09]/76 px-4 py-6 overflow-hidden"
      data-testid="versus-screen"
    >
      <motion.p
        initial={reducedMotion ? false : { opacity: 0, y: -10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.28 }}
        className="text-xs font-bold uppercase tracking-[0.26em] text-[#ff5a0a] menu-item-shadow mb-5"
      >
        Bench Face-Off
      </motion.p>

      <div className="w-full max-w-3xl grid grid-cols-1 sm:grid-cols-[1fr_auto_1fr] items-center gap-4">
        {/* P1 Card */}
        <motion.div
          initial={reducedMotion ? false : { opacity: 0, x: -56 }}
          animate={{ opacity: 1, x: 0 }}
          transition={{ type: 'spring', stiffness: 300, damping: 26 }}
          className="bb-panel border-t-2 border-t-[#fbf2e1] p-4 flex flex-col items-center shadow-2xl"
        >
          <div className="w-full flex items-center gap-2.5 pb-2 border-b border-[#fff4e4]/12">
            <StudentAvatar
              avatarId={p1AvatarId}
              className="w-9 h-9 rounded-[2px] border border-[#fff4e4]/20"
            />
            <div className="min-w-0">
              <div className="text-[10px] font-bold uppercase tracking-wider text-[#ff5a0a]">
                Player 1
              </div>
              <h2 className="font-display-condensed font-extrabold text-xl uppercase leading-none text-[#fbf2e1] truncate">
                {p1Name}
              </h2>
            </div>
          </div>

          <div className="w-44 h-36 my-2 rounded-[2px] overflow-hidden border border-[#fff4e4]/12">
            <ObjectTurntableCanvas
              objectId={p1Object}
              owner="P1"
              reducedMotion={reducedMotion}
            />
          </div>

          <span className="text-xs font-bold uppercase tracking-wider text-[#fbf2e1]/85">
            {p1Meta.name}
          </span>
        </motion.div>

        {/* Central VS Emblem */}
        <div className="relative flex items-center justify-center py-2">
          <motion.span
            initial={reducedMotion ? false : { scale: 2.1, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            transition={{
              type: 'spring',
              stiffness: 360,
              damping: 20,
              delay: reducedMotion ? 0 : 0.1,
            }}
            className="font-display-condensed font-extrabold text-5xl sm:text-6xl italic tracking-tighter text-[#ff5a0a] title-text-shadow px-3"
          >
            VS
          </motion.span>
        </div>

        {/* P2 Card */}
        <motion.div
          initial={reducedMotion ? false : { opacity: 0, x: 56 }}
          animate={{ opacity: 1, x: 0 }}
          transition={{ type: 'spring', stiffness: 300, damping: 26 }}
          className="bb-panel border-t-2 border-t-[#ff5a0a] p-4 flex flex-col items-center shadow-2xl"
        >
          <div className="w-full flex items-center gap-2.5 pb-2 border-b border-[#fff4e4]/12">
            <StudentAvatar
              avatarId={p2AvatarId}
              className="w-9 h-9 rounded-[2px] border border-[#fff4e4]/20"
            />
            <div className="min-w-0">
              <div className="text-[10px] font-bold uppercase tracking-wider text-sky-300">
                Player 2
              </div>
              <h2 className="font-display-condensed font-extrabold text-xl uppercase leading-none text-[#fbf2e1] truncate">
                {p2Name}
              </h2>
            </div>
          </div>

          <div className="w-44 h-36 my-2 rounded-[2px] overflow-hidden border border-[#fff4e4]/12">
            <ObjectTurntableCanvas
              objectId={p2Object}
              owner="P2"
              reducedMotion={reducedMotion}
            />
          </div>

          <span className="text-xs font-bold uppercase tracking-wider text-[#fbf2e1]/85">
            {p2Meta.name}
          </span>
        </motion.div>
      </div>
    </motion.div>
  );
}
