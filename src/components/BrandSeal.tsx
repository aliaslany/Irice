import type { SVGProps } from "react";

export function BrandSeal({ className = "h-11 w-11", ...props }: SVGProps<SVGSVGElement>) {
  return (
    <svg
      viewBox="0 0 100 100"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-hidden="true"
      {...props}
    >
      <defs>
        {/* Luxury Gold Metallic Gradient */}
        <linearGradient id="goldSheen" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#DFB35A" />
          <stop offset="25%" stopColor="#F9E2A8" />
          <stop offset="50%" stopColor="#C9943B" />
          <stop offset="75%" stopColor="#E8C377" />
          <stop offset="100%" stopColor="#9C6B1F" />
        </linearGradient>

        {/* Deep Emerald Gradient */}
        <radialGradient id="emeraldCore" cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor="#255835" />
          <stop offset="70%" stopColor="#143920" />
          <stop offset="100%" stopColor="#0B2414" />
        </radialGradient>

        {/* Subtle Inner Glow */}
        <filter id="softGlow" x="-20%" y="-20%" width="140%" height="140%">
          <feGaussianBlur stdDeviation="1.5" result="blur" />
          <feComposite in="SourceGraphic" in2="blur" operator="over" />
        </filter>
      </defs>

      {/* Outer 12-pointed Persian Sunburst Seal Ring */}
      <circle cx="50" cy="50" r="47" stroke="url(#goldSheen)" strokeWidth="1.5" strokeDasharray="3 1.5" opacity="0.85" />
      <circle cx="50" cy="50" r="43.5" stroke="url(#goldSheen)" strokeWidth="0.8" opacity="0.6" />

      {/* Emerald Core Badge */}
      <circle cx="50" cy="50" r="41" fill="url(#emeraldCore)" />

      {/* Decorative Persian Border Rim */}
      <circle cx="50" cy="50" r="39.5" stroke="url(#goldSheen)" strokeWidth="1" strokeDasharray="6 3" />

      {/* Traditional Persian Stylized Rice Sheaves (Golden Ears) */}
      <g stroke="url(#goldSheen)" strokeWidth="1.2" strokeLinecap="round" strokeLinejoin="round" fill="none">
        {/* Central Stem */}
        <path d="M50 78 C50 62 50 42 50 25" />

        {/* Left Rice Grains */}
        <path d="M50 68 C45 64 42 57 44 52 C47 55 49 61 50 68 Z" fill="url(#goldSheen)" fillOpacity="0.85" />
        <path d="M50 56 C44 51 40 44 43 39 C46 42 49 48 50 56 Z" fill="url(#goldSheen)" fillOpacity="0.85" />
        <path d="M50 44 C45 39 42 32 45 28 C48 31 49 37 50 44 Z" fill="url(#goldSheen)" fillOpacity="0.85" />

        {/* Right Rice Grains */}
        <path d="M50 68 C55 64 58 57 56 52 C53 55 51 61 50 68 Z" fill="url(#goldSheen)" fillOpacity="0.85" />
        <path d="M50 56 C56 51 60 44 57 39 C54 42 51 48 50 56 Z" fill="url(#goldSheen)" fillOpacity="0.85" />
        <path d="M50 44 C55 39 58 32 55 28 C52 31 51 37 50 44 Z" fill="url(#goldSheen)" fillOpacity="0.85" />

        {/* Top Whisker / Awn */}
        <path d="M50 25 C50 20 48 16 46 14" />
        <path d="M50 25 C50 19 52 16 54 14" />
      </g>

      {/* Small Star of Authenticity at Base */}
      <polygon
        points="50,78 51.5,82 55.5,82 52.5,84.5 53.5,88.5 50,86 46.5,88.5 47.5,84.5 44.5,82 48.5,82"
        fill="url(#goldSheen)"
      />
    </svg>
  );
}
