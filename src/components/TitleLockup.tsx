export function TitleLockup() {
  return (
    <div className="flex flex-col items-center gap-3 select-none">
      <svg
        width="108"
        height="72"
        viewBox="0 0 108 72"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        aria-hidden="true"
      >
        <ellipse
          cx="54"
          cy="36"
          rx="46"
          ry="17"
          transform="rotate(-14 54 36)"
          stroke="rgba(255,255,255,0.42)"
          strokeWidth="1.8"
          strokeDasharray="6 6"
        />
        <ellipse
          cx="54"
          cy="36"
          rx="32"
          ry="11"
          transform="rotate(18 54 36)"
          stroke="rgba(79,209,197,0.72)"
          strokeWidth="1.6"
        />
        <circle cx="54" cy="36" r="16" fill="url(#orbitPlanetGrad)" />
        <path
          d="M42 29C46 25 53 23 60 25"
          stroke="rgba(255,255,255,0.45)"
          strokeWidth="2.2"
          strokeLinecap="round"
        />
        <circle cx="94" cy="26" r="5" fill="#ffe066" />
        <circle cx="94" cy="26" r="8.5" stroke="rgba(255,224,102,0.45)" strokeWidth="1.2" />
        <defs>
          <radialGradient id="orbitPlanetGrad" cx="0" cy="0" r="1" gradientUnits="userSpaceOnUse" gradientTransform="translate(47 29) rotate(48) scale(28)">
            <stop stopColor="#ffc3a0" />
            <stop offset="0.52" stopColor="#ff8a65" />
            <stop offset="1" stopColor="#8a3248" />
          </radialGradient>
        </defs>
      </svg>

      <h1
        className="font-display text-5xl sm:text-6xl font-bold tracking-tight text-[#f7f5ff] leading-none"
        style={{ textWrap: 'balance' }}
      >
        Orbit <span className="text-[#ffe066]">Hop</span>
      </h1>
    </div>
  );
}
