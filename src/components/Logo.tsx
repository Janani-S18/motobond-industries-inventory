export default function Logo({ compact = false, onClick, light = false }: { compact?: boolean; onClick?: () => void; light?: boolean }) {
  return (
    <button className={`logo ${light ? "logo-light" : ""}`} onClick={onClick} aria-label="Motobond Industries home">
      <svg width="34" height="34" viewBox="0 0 34 34" aria-hidden="true">
        <defs>
          <linearGradient id="mbg" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0" stopColor="#B69AE8" />
            <stop offset="1" stopColor="#7952B3" />
          </linearGradient>
        </defs>
        <rect width="34" height="34" rx="10" fill="url(#mbg)" />
        <circle cx="17" cy="17" r="9" fill="none" stroke="#fff" strokeWidth="3.2" />
        <circle cx="17" cy="17" r="3.4" fill="#fff" />
        <path d="M24.5 21.5 L31 28" stroke="#fff" strokeWidth="3" strokeLinecap="round" />
      </svg>
      {!compact && (
        <span className="logo-text">
          <b>MOTOBOND</b>
          <small>INDUSTRIES</small>
        </span>
      )}
    </button>
  );
}
