export default function PeakLogo({ size = 40 }) {
  return (
    <svg
      className="peak-logo-svg"
      width={size}
      height={size}
      viewBox="0 0 48 48"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
    >
      <rect
        x="2"
        y="2"
        width="44"
        height="44"
        rx="12"
        fill="#111827"
        stroke="#22304a"
        strokeWidth="2"
      />
      <path
        d="M11 32L19.5 17L25.5 27L31.5 15L37 32"
        stroke="#10b981"
        strokeWidth="3.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}