export default function PeakLogo({ size = 36 }) {
  return (
    <div className="brand-lockup">
      <svg
        width={size}
        height={size}
        viewBox="0 0 48 48"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        aria-hidden="true"
        className="peak-logo-svg"
      >
        <defs>
          <linearGradient id="peakGrad" x1="6" y1="40" x2="42" y2="8" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#0284c7" />
            <stop offset="60%" stopColor="#38bdf8" />
            <stop offset="100%" stopColor="#22d3ee" />
          </linearGradient>
        </defs>
        <rect x="2" y="2" width="44" height="44" rx="13" fill="#0f172a" stroke="#38bdf8" strokeOpacity="0.45" strokeWidth="2" />
        <path
          d="M8 35L18.5 18L25.5 28.5L32 14L40 35"
          stroke="url(#peakGrad)"
          strokeWidth="3.6"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <circle cx="32" cy="14" r="3" fill="#38bdf8" />
      </svg>
      <div className="brand-text">
        <span className="brand-name">PeakCoach</span>
        <span className="brand-tag">TRENING • ISHRANA • FOKUS</span>
      </div>
    </div>
  );
}