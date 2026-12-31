export function SchoolLogo({
  size = 36,
  className = '',
}: {
  size?: number;
  className?: string;
}) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 40 40"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-hidden="true"
    >
      <rect width="40" height="40" rx="8" fill="#144535" />
      <rect x="3" y="3" width="34" height="34" rx="6" stroke="#B4690E" strokeWidth="1" strokeOpacity="0.65" />
      {/* Open school ledger / book */}
      <path
        d="M9 13.5C12.5 12.2 16.2 12.5 20 14.5C23.8 12.5 27.5 12.2 31 13.5V27.5C27.5 26.2 23.8 26.5 20 28.5C16.2 26.5 12.5 26.2 9 27.5V13.5Z"
        stroke="#FFFFFF"
        strokeWidth="1.6"
        strokeLinejoin="round"
      />
      <path d="M20 14.5V28.5" stroke="#FEF3C7" strokeWidth="1.4" />
      {/* Subtle leaf nib above spine */}
      <path
        d="M20 8.5C22.2 9.2 23 11 20 13C17 11 17.8 9.2 20 8.5Z"
        fill="#B4690E"
      />
    </svg>
  );
}
