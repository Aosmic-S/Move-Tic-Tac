interface BrandLogoProps {
  compact?: boolean;
}

export function BrandLogo({ compact = false }: BrandLogoProps) {
  return (
    <div className="inline-flex items-center gap-3 select-none">
      <svg
        viewBox="0 0 44 44"
        className={compact ? 'w-8 h-8' : 'w-11 h-11'}
        aria-hidden="true"
      >
        <rect
          x="2"
          y="2"
          width="40"
          height="40"
          rx="9"
          fill="#17171a"
          stroke="#2e2e36"
          strokeWidth="2"
        />
        {/* 3x3 minimal grid lines */}
        <line x1="16" y1="8" x2="16" y2="36" stroke="#3f3f46" strokeWidth="2" strokeLinecap="round" />
        <line x1="28" y1="8" x2="28" y2="36" stroke="#3f3f46" strokeWidth="2" strokeLinecap="round" />
        <line x1="8" y1="16" x2="36" y2="16" stroke="#3f3f46" strokeWidth="2" strokeLinecap="round" />
        <line x1="8" y1="28" x2="36" y2="28" stroke="#3f3f46" strokeWidth="2" strokeLinecap="round" />
        {/* P1 piece & sliding arrow */}
        <circle cx="12" cy="12" r="3.4" fill="#f59e0b" />
        <path
          d="M17 12 H24 M22 9.5 L25 12 L22 14.5"
          stroke="#f59e0b"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
          fill="none"
        />
        {/* P2 piece */}
        <rect x="29" y="29" width="6" height="6" rx="1.5" fill="#3b82f6" />
      </svg>
      <div className="flex flex-col leading-none">
        <span
          className={`font-black tracking-tight text-zinc-100 ${
            compact ? 'text-base' : 'text-2xl sm:text-3xl'
          }`}
        >
          MOVE <span className="text-amber-400">TIC TAC</span>
        </span>
        {!compact && (
          <span className="text-[11px] uppercase tracking-[0.22em] text-zinc-400 mt-1">
            Desk Marks In Motion
          </span>
        )}
      </div>
    </div>
  );
}
