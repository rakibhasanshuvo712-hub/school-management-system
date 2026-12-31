export function SchoolLogo({
  size = 40,
  className = '',
}: {
  size?: number;
  className?: string;
}) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 64 64"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      role="img"
      aria-label="সবুজপাতা বিদ্যাপীঠ লোগো"
    >
      {/* Classic circular academic seal */}
      <circle cx="32" cy="32" r="30.5" fill="#144535" />
      <circle cx="32" cy="32" r="27.2" stroke="#D4A24C" strokeWidth="1.25" />
      <circle cx="32" cy="32" r="24.2" fill="#FBF8F1" stroke="#144535" strokeWidth="0.6" />

      {/* Subtle architectural arc rule inside lower crest */}
      <path
        d="M15.5 40.5C20.2 47.2 25.8 50.2 32 50.2C38.2 50.2 43.8 47.2 48.5 40.5"
        stroke="#C68B2C"
        strokeWidth="1.2"
        strokeLinecap="round"
        opacity="0.7"
      />
      <circle cx="32" cy="50.2" r="1.6" fill="#C68B2C" />

      {/* Side brass accent dots (balanced crest geometry) */}
      <circle cx="13" cy="32" r="1.25" fill="#C68B2C" />
      <circle cx="51" cy="32" r="1.25" fill="#C68B2C" />

      {/* Paired green leaf emblem ("সবুজপাতা") — crisp sculpted organic curves */}
      {/* Main upright leaf */}
      <path
        d="M32 13C24.2 19.2 22.8 29.4 32 39.2C41.2 29.4 39.8 19.2 32 13Z"
        fill="#144535"
      />
      {/* Left companion sprouting leaf */}
      <path
        d="M18.2 27.6C23 26.2 28.4 29.1 31.6 38.4C24.1 38.1 19.1 33.8 18.2 27.6Z"
        fill="#1E6B50"
      />
      {/* Right companion sprouting leaf */}
      <path
        d="M45.8 27.6C41 26.2 35.6 29.1 32.4 38.4C39.9 38.1 44.9 33.8 45.8 27.6Z"
        fill="#1E6B50"
      />

      {/* Delicate ivory/gold midrib and veins */}
      <path
        d="M32 16.5V39.2"
        stroke="#FBF8F1"
        strokeWidth="1.15"
        strokeLinecap="round"
      />
      <path
        d="M32 23.5L27.8 27.2M32 23.5L36.2 27.2M32 29.5L27.2 33.2M32 29.5L36.8 33.2"
        stroke="#FBF8F1"
        strokeWidth="0.9"
        strokeLinecap="round"
        opacity="0.9"
      />

      {/* Open classical book base cradling the green leaves */}
      <path
        d="M16.8 38.8C22 37.3 27.2 37.8 32 40.4C36.8 37.8 42 37.3 47.2 38.8V42.4C42 41 36.8 41.5 32 44.1C27.2 41.5 22 41 16.8 42.4V38.8Z"
        fill="#144535"
      />
      <path
        d="M18.6 39.8C23 38.8 27.4 39.2 31.3 41.4V42.9C27.4 40.8 23 40.5 18.6 41.3V39.8Z"
        fill="#FBF8F1"
      />
      <path
        d="M45.4 39.8C41 38.8 36.6 39.2 32.7 41.4V42.9C36.6 40.8 41 40.5 45.4 41.3V39.8Z"
        fill="#FBF8F1"
      />

      {/* Subtle brass crown dot at leaf tip */}
      <circle cx="32" cy="11.2" r="1.4" fill="#D4A24C" />
    </svg>
  );
}
