import type { StudentAvatarId } from '../utils/storage';

export interface StudentAvatarMeta {
  id: StudentAvatarId;
  name: string;
  title: string;
  bg: string;
  imageSrc: string;
}

export const STUDENT_AVATARS: readonly StudentAvatarMeta[] = [
  {
    id: 'arjun',
    name: 'Arjun',
    title: 'Pencil-behind-ear strategist',
    bg: '#f4ecdc',
    imageSrc: '/src/assets/images/avatar_arjun_1796892096709.jpg',
  },
  {
    id: 'pinky',
    name: 'Pinky',
    title: 'Desk queen of the last row',
    bg: '#eed2de',
    imageSrc: '/src/assets/images/avatar_pinky_1796892096610.jpg',
  },
  {
    id: 'kabir',
    name: 'Kabir',
    title: 'Ruler-flick champion',
    bg: '#dfd6c7',
    imageSrc: '/src/assets/images/avatar_kabir_1796892097740.jpg',
  },
  {
    id: 'tanya',
    name: 'Tanya',
    title: 'Class topper · sharp diagonals',
    bg: '#dce3ea',
    imageSrc: '/src/assets/images/avatar_tanya_1796892098405.jpg',
  },
  {
    id: 'raju',
    name: 'Raju',
    title: 'Doodles every corner square',
    bg: '#f3dfc1',
    imageSrc: '/src/assets/images/avatar_raju_1796892097737.jpg',
  },
  {
    id: 'vikram',
    name: 'Vikram',
    title: 'Monitor who never loses',
    bg: '#d2dbd6',
    imageSrc: '/src/assets/images/avatar_vikram_1796892099854.jpg',
  },
];

interface StudentAvatarProps {
  avatarId: StudentAvatarId;
  className?: string;
}

export function StudentAvatar({
  avatarId,
  className = 'w-12 h-12',
}: StudentAvatarProps) {
  const meta =
    STUDENT_AVATARS.find((a) => a.id === avatarId) ?? STUDENT_AVATARS[0];

  return (
    <img
      src={meta.imageSrc}
      alt={`${meta.name} student portrait`}
      referrerPolicy="no-referrer"
      loading="eager"
      decoding="async"
      style={{ backgroundColor: meta.bg }}
      className={`shrink-0 object-cover object-top select-none ${className}`}
    />
  );
}
