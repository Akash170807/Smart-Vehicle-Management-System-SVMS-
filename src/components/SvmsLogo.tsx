interface SvmsLogoProps {
  className?: string;
  compact?: boolean;
  darkText?: boolean;
}

export function SvmsLogo({ className = '', compact = false, darkText = false }: SvmsLogoProps) {
  return (
    <div className={`inline-flex items-center gap-3 shrink-0 ${className}`}>
      <svg
        width="36"
        height="36"
        viewBox="0 0 36 36"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        aria-hidden="true"
        className="shrink-0"
      >
        <rect width="36" height="36" rx="9" fill="#0B162C" stroke="#1E3A5F" strokeWidth="1.2" />
        {/* Connected telemetry circuit lines */}
        <path
          d="M7 12.5H12.5L15 9.5H21L23.5 12.5H29"
          stroke="#22D3EE"
          strokeWidth="1.6"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <circle cx="18" cy="9.5" r="2" fill="#06B6D4" />
        {/* Sleek vehicle silhouette */}
        <path
          d="M8.5 22.5L10.8 16.5C11.2 15.5 12.1 14.8 13.2 14.8H22.8C23.9 14.8 24.8 15.5 25.2 16.5L27.5 22.5"
          stroke="#FFFFFF"
          strokeWidth="1.8"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <path
          d="M7 22.5H29V25.2C29 25.9 28.4 26.5 27.7 26.5H8.3C7.6 26.5 7 25.9 7 25.2V22.5Z"
          fill="#06B6D4"
          fillOpacity="0.18"
          stroke="#FFFFFF"
          strokeWidth="1.6"
          strokeLinejoin="round"
        />
        <circle cx="11.5" cy="26.5" r="2.1" fill="#0B162C" stroke="#22D3EE" strokeWidth="1.6" />
        <circle cx="24.5" cy="26.5" r="2.1" fill="#0B162C" stroke="#22D3EE" strokeWidth="1.6" />
      </svg>
      {!compact && (
        <span
          className={`font-display text-lg font-bold tracking-tight whitespace-nowrap ${
            darkText ? 'text-slate-900' : 'text-white'
          }`}
        >
          SVMS Fleet
        </span>
      )}
    </div>
  );
}
