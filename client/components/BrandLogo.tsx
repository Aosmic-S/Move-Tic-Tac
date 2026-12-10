interface BrandLogoProps {
  compact?: boolean;
}

export function BrandLogo({ compact = false }: BrandLogoProps) {
  return (
    <div className="inline-flex flex-col items-start select-none">
      {/* Slanted athletic geometric 'M' emblem inspired by classroom sports marks */}
      <svg
        viewBox="0 0 92 64"
        className={compact ? 'w-12 h-8' : 'w-20 h-14 sm:w-24 sm:h-16'}
        aria-hidden="true"
      >
        <defs>
          <linearGradient id="bb-brand-grad" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#fbf2e1" />
            <stop offset="56%" stopColor="#fbf2e1" />
            <stop offset="100%" stopColor="#ff5a0a" />
          </linearGradient>
        </defs>
        <polygon points="8,58 24,8 40,8 24,58" fill="#fbf2e1" />
        <polygon points="24,8 40,8 48,36 37,43" fill="url(#bb-brand-grad)" />
        <polygon points="48,36 62,8 78,8 55,49" fill="#ff5a0a" />
        <polygon points="62,8 78,8 65,58 49,58" fill="#fbf2e1" />
      </svg>
      <div className="mt-1 flex items-baseline gap-2 leading-none">
        <span
          className={`font-display-condensed italic font-bold uppercase tracking-[0.14em] text-[#fbf2e1] title-text-shadow ${
            compact ? 'text-lg' : 'text-xl sm:text-2xl'
          }`}
        >
          MOVE TIC TAC
        </span>
      </div>
    </div>
  );
}
