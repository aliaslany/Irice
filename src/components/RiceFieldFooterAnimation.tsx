"use client";

import { useEffect, useRef, useState } from "react";

export function RiceFieldFooterAnimation() {
  const containerRef = useRef<HTMLDivElement>(null);
  const [scrollFactor, setScrollFactor] = useState(0);
  const [mousePos, setMousePos] = useState<{ x: number; y: number } | null>(null);

  useEffect(() => {
    let ticking = false;

    const handleScroll = () => {
      if (!ticking) {
        window.requestAnimationFrame(() => {
          if (containerRef.current) {
            const rect = containerRef.current.getBoundingClientRect();
            const windowHeight = window.innerHeight;
            // Calculate how far the footer is into the viewport: 0 when just entering, 1 when fully visible
            const progress = Math.max(0, Math.min(1, (windowHeight - rect.top) / rect.height));
            setScrollFactor(progress);
          }
          ticking = false;
        });
        ticking = true;
      }
    };

    window.addEventListener("scroll", handleScroll, { passive: true });
    handleScroll();
    return () => window.removeEventListener("scroll", handleScroll);
  }, []);

  const handleMouseMove = (e: React.MouseEvent<HTMLDivElement>) => {
    if (containerRef.current) {
      const rect = containerRef.current.getBoundingClientRect();
      const x = (e.clientX - rect.left) / rect.width;
      const y = (e.clientY - rect.top) / rect.height;
      setMousePos({ x, y });
    }
  };

  const handleMouseLeave = () => {
    setMousePos(null);
  };

  // 12 authentic swaying rice stalks positioned along the bottom of the illustration
  const stalks = [
    { x: 5, height: 110, curve: -8, delay: 0 },
    { x: 12, height: 130, curve: 10, delay: 0.2 },
    { x: 20, height: 120, curve: -6, delay: 0.4 },
    { x: 28, height: 140, curve: 12, delay: 0.1 },
    { x: 36, height: 115, curve: -10, delay: 0.5 },
    { x: 44, height: 135, curve: 8, delay: 0.3 },
    { x: 52, height: 145, curve: -12, delay: 0.15 },
    { x: 60, height: 125, curve: 10, delay: 0.45 },
    { x: 68, height: 130, curve: -8, delay: 0.25 },
    { x: 76, height: 140, curve: 12, delay: 0.35 },
    { x: 84, height: 120, curve: -6, delay: 0.1 },
    { x: 92, height: 135, curve: 9, delay: 0.5 },
  ];

  return (
    <div
      ref={containerRef}
      onMouseMove={handleMouseMove}
      onMouseLeave={handleMouseLeave}
      className="relative w-full overflow-hidden border-b border-line bg-gradient-to-b from-transparent via-brand/5 to-brand/10 pt-10 select-none cursor-crosshair"
      aria-hidden="true"
    >
      <div className="mx-auto max-w-5xl px-4 text-center">
        <p className="text-xs font-semibold uppercase tracking-widest text-brand/80">
          اصالت شالیزارهای شمال ایران
        </p>
        <p className="mt-1 text-sm text-muted">
          کشت مستقیم، پلمپ کارخانه و ردیابی هر کیسه تا شالیکوبی
        </p>
      </div>

      {/* SVG Canvas with Interactive Rice Terraces & Stalks */}
      <svg
        viewBox="0 0 1000 240"
        className="mt-2 h-44 w-full sm:h-56 md:h-64 overflow-visible"
        preserveAspectRatio="none"
      >
        <defs>
          <linearGradient id="skyGrad" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="var(--color-brand)" stopOpacity="0.0" />
            <stop offset="100%" stopColor="var(--color-brand)" stopOpacity="0.08" />
          </linearGradient>
          <linearGradient id="mountainGrad" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="var(--color-brand)" stopOpacity="0.12" />
            <stop offset="100%" stopColor="var(--color-brand)" stopOpacity="0.25" />
          </linearGradient>
          <linearGradient id="paddyGrad" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="var(--color-brand)" stopOpacity="0.3" />
            <stop offset="100%" stopColor="var(--color-brand-strong)" stopOpacity="0.5" />
          </linearGradient>
          <linearGradient id="goldenGrainGrad" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="var(--color-accent)" stopOpacity="0.9" />
            <stop offset="100%" stopColor="var(--color-brand-strong)" stopOpacity="0.8" />
          </linearGradient>
        </defs>

        {/* Distant Alborz Mountains Layer - Parallax shift on scroll */}
        <path
          d={`M0,170 Q150,${130 - scrollFactor * 10} 300,165 T600,${140 - scrollFactor * 8} T1000,160 L1000,240 L0,240 Z`}
          fill="url(#mountainGrad)"
          className="transition-all duration-300 ease-out"
        />

        {/* Mid-ground Paddy Terraces Layer */}
        <path
          d={`M0,195 Q200,${180 + scrollFactor * 5} 450,190 T900,${185 - scrollFactor * 5} T1000,190 L1000,240 L0,240 Z`}
          fill="url(#paddyGrad)"
          className="transition-all duration-300 ease-out"
        />

        {/* Foreground Rice Stalks (ساقه‌های طلایی شالی) */}
        {stalks.map((stalk, i) => {
          // Calculate wind sway from scrollFactor
          const windSway = Math.sin(scrollFactor * Math.PI * 2 + stalk.delay * 5) * 14;

          // Calculate interactive sway from mouse distance
          let mouseSway = 0;
          if (mousePos) {
            const stalkNormalizedX = stalk.x / 100;
            const dist = mousePos.x - stalkNormalizedX;
            if (Math.abs(dist) < 0.25) {
              // Push stalk away from mouse cursor gently
              mouseSway = (dist > 0 ? -1 : 1) * (1 - Math.abs(dist) / 0.25) * 22;
            }
          }

          const totalSway = stalk.curve + windSway + mouseSway;
          const baseY = 240;
          const topX = (stalk.x / 100) * 1000 + totalSway;
          const topY = baseY - stalk.height;
          const startX = (stalk.x / 100) * 1000;
          const ctrlX = startX + totalSway * 0.5;
          const ctrlY = baseY - stalk.height * 0.6;

          return (
            <g key={i} className="transition-transform duration-150 ease-out">
              {/* Rice Stalk Stem */}
              <path
                d={`M${startX},${baseY} Q${ctrlX},${ctrlY} ${topX},${topY}`}
                fill="none"
                stroke="var(--color-brand)"
                strokeWidth="2.5"
                strokeLinecap="round"
                opacity="0.85"
              />

              {/* Ripe Golden Rice Grains Clustering at the Top (خوشه‌های شالی) */}
              {[0, 1, 2, 3, 4].map((gIdx) => {
                const grainRatio = gIdx / 4;
                const gx = ctrlX + (topX - ctrlX) * grainRatio + (gIdx % 2 === 0 ? 5 : -5);
                const gy = ctrlY + (topY - ctrlY) * grainRatio + (gIdx * 3);
                return (
                  <ellipse
                    key={gIdx}
                    cx={gx}
                    cy={gy}
                    rx="3.5"
                    ry="6"
                    transform={`rotate(${totalSway * 1.5 + (gIdx % 2 === 0 ? 25 : -25)}, ${gx}, ${gy})`}
                    fill="url(#goldenGrainGrad)"
                    stroke="var(--color-brand-strong)"
                    strokeWidth="0.8"
                    className="transition-all duration-200"
                  />
                );
              })}
            </g>
          );
        })}
      </svg>
    </div>
  );
}
