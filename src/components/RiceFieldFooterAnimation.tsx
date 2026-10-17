"use client";

import { useEffect, useRef } from "react";

interface RiceStalk {
  x: number; // percentage 0 to 100
  height: number;
  baseWidth: number;
  headLength: number;
  grainsCount: number;
  naturalTilt: number;
  phase: number;
  swaySpeed: number;
  layer: number; // 0: background (sage/mist), 1: foreground (golden-amber)
}

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  alpha: number;
  phase: number;
}

interface Bird {
  x: number;
  y: number;
  speed: number;
  wingPhase: number;
  scale: number;
}

export function RiceFieldFooterAnimation() {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    let animationFrameId = 0;
    let isVisible = false;
    let prefersReducedMotion =
      typeof window !== "undefined" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    let width = 0;
    let height = 0;
    let scrollSpeed = 0;
    let lastScrollY = window.scrollY;
    let scrollTimeout: NodeJS.Timeout | null = null;
    let mouseX = -1000;
    let mouseY = -1000;


    // Track scroll velocity for gentle dynamic wind
    const handleScroll = () => {
      const currentScrollY = window.scrollY;
      const delta = Math.abs(currentScrollY - lastScrollY);
      lastScrollY = currentScrollY;
      scrollSpeed = Math.min(delta * 0.1, 4);

      if (scrollTimeout) clearTimeout(scrollTimeout);
      scrollTimeout = setTimeout(() => {
        scrollSpeed = 0;
      }, 150);
    };
    window.addEventListener("scroll", handleScroll, { passive: true });

    // Track mouse interaction locally within the footer container
    const container = containerRef.current;
    const handleMouseMove = (e: MouseEvent) => {
      if (!isVisible || !container) return;
      const rect = container.getBoundingClientRect();
      mouseX = e.clientX - rect.left;
      mouseY = e.clientY - rect.top;
    };
    const handleMouseLeave = () => {
      mouseX = -1000;
      mouseY = -1000;
    };
    if (container) {
      container.addEventListener("mousemove", handleMouseMove);
      container.addEventListener("mouseleave", handleMouseLeave);
    }

    // Generate 55 delicate rice stalks
    const stalks: RiceStalk[] = [];
    const stalkCount = 55;
    for (let i = 0; i < stalkCount; i++) {
      const layer = Math.random() > 0.45 ? 1 : 0;
      stalks.push({
        x: (i / stalkCount) * 100 + (Math.random() * 2 - 1),
        height: layer === 1 ? 120 + Math.random() * 45 : 80 + Math.random() * 35,
        baseWidth: layer === 1 ? 2.2 + Math.random() * 0.8 : 1.5 + Math.random() * 0.5,
        headLength: layer === 1 ? 32 + Math.random() * 16 : 22 + Math.random() * 12,
        grainsCount: layer === 1 ? 10 + Math.floor(Math.random() * 5) : 7 + Math.floor(Math.random() * 4),
        naturalTilt: (Math.random() - 0.5) * 14,
        phase: Math.random() * Math.PI * 2,
        swaySpeed: 0.02 + Math.random() * 0.015,
        layer,
      });
    }

    // Generate floating golden chaff/pollen motes
    const particles: Particle[] = [];
    for (let i = 0; i < 28; i++) {
      particles.push({
        x: Math.random() * 1000,
        y: Math.random() * 250,
        vx: -(0.25 + Math.random() * 0.5),
        vy: -(0.15 + Math.random() * 0.35),
        size: 1 + Math.random() * 2,
        alpha: 0.2 + Math.random() * 0.5,
        phase: Math.random() * Math.PI * 2,
      });
    }

    // Flocks of Caspian wetland herons soaring in morning mist
    const birds: Bird[] = [
      { x: 180, y: 45, speed: 0.9, wingPhase: 0, scale: 0.8 },
      { x: 220, y: 58, speed: 0.85, wingPhase: 0.9, scale: 0.65 },
      { x: 260, y: 50, speed: 0.88, wingPhase: 1.7, scale: 0.6 },
      { x: 620, y: 70, speed: 0.75, wingPhase: 2.1, scale: 0.55 },
      { x: 655, y: 80, speed: 0.72, wingPhase: 2.9, scale: 0.45 },
    ];

    let time = 0;

    // Render single frame
    const render = () => {
      if (width === 0 || height === 0) return;
      time += 0.025;
      ctx.clearRect(0, 0, width, height);

      // Detect dark mode dynamically to adapt atmospheric palette
      const isDark =
        typeof document !== "undefined" &&
        (document.documentElement.dataset.theme === "dark" ||
          (!document.documentElement.dataset.theme &&
            window.matchMedia("(prefers-color-scheme: dark)").matches));

      // 1. Sky Gradient (Seamlessly blending from page background into footer)
      const skyGrad = ctx.createLinearGradient(0, 0, 0, height);
      if (isDark) {
        skyGrad.addColorStop(0, "rgba(20, 19, 15, 0)"); // 100% transparent top blending from #14130f
        skyGrad.addColorStop(0.45, "rgba(24, 23, 19, 0.45)");
        skyGrad.addColorStop(0.8, "rgba(30, 28, 22, 0.75)");
        skyGrad.addColorStop(1, "rgba(36, 33, 26, 0.95)"); // seamlessly joins #24211a
      } else {
        skyGrad.addColorStop(0, "rgba(252, 251, 248, 0)"); // 100% transparent top blending from #fcfbf8
        skyGrad.addColorStop(0.45, "rgba(248, 245, 238, 0.4)");
        skyGrad.addColorStop(0.8, "rgba(243, 239, 229, 0.75)");
        skyGrad.addColorStop(1, "rgba(245, 242, 234, 0.95)");
      }
      ctx.fillStyle = skyGrad;
      ctx.fillRect(0, 0, width, height);

      // Warm Golden Dawn/Dusk Reflection
      const glowGrad = ctx.createRadialGradient(
        width * 0.5,
        height * 0.7,
        10,
        width * 0.5,
        height * 0.7,
        width * 0.5,
      );
      if (isDark) {
        glowGrad.addColorStop(0, "rgba(217, 168, 79, 0.14)");
        glowGrad.addColorStop(0.6, "rgba(184, 130, 38, 0.03)");
        glowGrad.addColorStop(1, "rgba(20, 19, 15, 0)");
      } else {
        glowGrad.addColorStop(0, "rgba(215, 175, 95, 0.12)");
        glowGrad.addColorStop(0.6, "rgba(185, 140, 50, 0.03)");
        glowGrad.addColorStop(1, "rgba(252, 251, 248, 0)");
      }
      ctx.fillStyle = glowGrad;
      ctx.fillRect(0, 0, width, height);

      // 2. Far Misty Alborz Mountain Ridges (Layer 1)
      ctx.beginPath();
      ctx.moveTo(0, height * 0.62);
      ctx.bezierCurveTo(width * 0.2, height * 0.44, width * 0.35, height * 0.56, width * 0.55, height * 0.48);
      ctx.bezierCurveTo(width * 0.75, height * 0.4, width * 0.9, height * 0.54, width, height * 0.5);
      ctx.lineTo(width, height);
      ctx.lineTo(0, height);
      ctx.fillStyle = isDark ? "rgba(123, 168, 116, 0.12)" : "rgba(45, 75, 55, 0.08)";
      ctx.fill();

      // Mid Alborz Mountain Ridges (Layer 2)
      ctx.beginPath();
      ctx.moveTo(0, height * 0.72);
      ctx.bezierCurveTo(width * 0.15, height * 0.62, width * 0.4, height * 0.72, width * 0.6, height * 0.63);
      ctx.bezierCurveTo(width * 0.8, height * 0.55, width * 0.92, height * 0.68, width, height * 0.65);
      ctx.lineTo(width, height);
      ctx.lineTo(0, height);
      ctx.fillStyle = isDark ? "rgba(80, 125, 90, 0.2)" : "rgba(35, 65, 45, 0.14)";
      ctx.fill();

      // 3. Migratory Caspian Birds Flight
      birds.forEach((bird) => {
        bird.x -= bird.speed * (1 + scrollSpeed * 0.3);
        bird.wingPhase += 0.1;
        if (bird.x < -40) bird.x = width + 40;

        const wingY = Math.sin(bird.wingPhase) * 5 * bird.scale;
        ctx.save();
        ctx.translate(bird.x, bird.y);
        ctx.scale(bird.scale, bird.scale);
        ctx.strokeStyle = isDark ? "rgba(156, 194, 148, 0.6)" : "rgba(45, 60, 48, 0.55)";
        ctx.lineWidth = 1.4;
        ctx.lineCap = "round";
        ctx.beginPath();
        // Left wing
        ctx.moveTo(0, 0);
        ctx.quadraticCurveTo(-8, -6 + wingY, -16, wingY);
        // Right wing
        ctx.moveTo(0, 0);
        ctx.quadraticCurveTo(8, -6 + wingY, 16, wingY);
        ctx.stroke();
        ctx.restore();
      });

      // 4. Terraced Paddy Water Line (شالیزار)
      ctx.beginPath();
      ctx.moveTo(0, height * 0.82);
      ctx.bezierCurveTo(width * 0.25, height * 0.8, width * 0.7, height * 0.84, width, height * 0.81);
      ctx.lineTo(width, height);
      ctx.lineTo(0, height);
      ctx.fillStyle = isDark ? "rgba(32, 30, 24, 0.9)" : "rgba(235, 229, 216, 0.85)";
      ctx.fill();

      // Traditional Northern Kotam Pavilion (کتام شالیزار)
      const hutX = width * 0.84;
      const hutY = height * 0.78;
      ctx.save();
      // Stilts
      ctx.strokeStyle = isDark ? "rgba(140, 115, 85, 0.65)" : "rgba(85, 65, 45, 0.55)";
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.moveTo(hutX - 15, hutY + 14);
      ctx.lineTo(hutX - 15, hutY - 4);
      ctx.moveTo(hutX + 15, hutY + 14);
      ctx.lineTo(hutX + 15, hutY - 4);
      ctx.moveTo(hutX, hutY + 14);
      ctx.lineTo(hutX, hutY - 4);
      ctx.stroke();
      // Floor
      ctx.fillStyle = isDark ? "rgba(120, 95, 70, 0.75)" : "rgba(90, 70, 50, 0.65)";
      ctx.fillRect(hutX - 18, hutY - 6, 36, 3);
      // Thatched Roof
      ctx.fillStyle = isDark ? "rgba(195, 155, 80, 0.8)" : "rgba(165, 128, 65, 0.75)";
      ctx.beginPath();
      ctx.moveTo(hutX, hutY - 26);
      ctx.lineTo(hutX - 22, hutY - 6);
      ctx.lineTo(hutX + 22, hutY - 6);
      ctx.closePath();
      ctx.fill();
      // Warm Amber Lantern Light
      const lanternGlow = ctx.createRadialGradient(hutX, hutY - 11, 1, hutX, hutY - 11, 18);
      lanternGlow.addColorStop(0, isDark ? "rgba(245, 190, 70, 0.85)" : "rgba(225, 165, 55, 0.7)");
      lanternGlow.addColorStop(0.6, isDark ? "rgba(217, 168, 79, 0.3)" : "rgba(200, 135, 35, 0.18)");
      lanternGlow.addColorStop(1, "rgba(0, 0, 0, 0)");
      ctx.fillStyle = lanternGlow;
      ctx.beginPath();
      ctx.arc(hutX, hutY - 11, 18, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();

      // 5. Swaying Golden Rice Stalks with Wind Physics
      const windWave = Math.sin(time * 1.2) * 8 + Math.cos(time * 0.6) * 5 + scrollSpeed * 8;

      [0, 1].forEach((currentLayer) => {
        stalks
          .filter((s) => s.layer === currentLayer)
          .forEach((stalk) => {
            const stalkBaseX = (stalk.x / 100) * width;
            const stalkBaseY = height + 4;

            // Distance to mouse for subtle breeze reaction
            const dx = mouseX - stalkBaseX;
            const dy = mouseY - (stalkBaseY - stalk.height);
            const dist = Math.sqrt(dx * dx + dy * dy);
            let mouseInfluence = 0;
            if (dist < 120) {
              mouseInfluence = ((120 - dist) / 120) * (dx < 0 ? 16 : -16);
            }

            // Stalk sway angle
            const sway =
              Math.sin(time * 1.5 + stalk.phase) * (4 + stalk.swaySpeed * 60) +
              windWave * (stalk.layer === 1 ? 1.1 : 0.65) +
              stalk.naturalTilt +
              mouseInfluence;

            const stalkTipX = stalkBaseX + sway;
            const stalkTipY = stalkBaseY - stalk.height;
            const ctrlX = stalkBaseX + sway * 0.35;
            const ctrlY = stalkBaseY - stalk.height * 0.55;

            // Draw stem
            ctx.beginPath();
            ctx.moveTo(stalkBaseX, stalkBaseY);
            ctx.quadraticCurveTo(ctrlX, ctrlY, stalkTipX, stalkTipY);
            ctx.strokeStyle = isDark
              ? (stalk.layer === 1 ? "rgba(123, 168, 116, 0.75)" : "rgba(90, 130, 100, 0.45)")
              : (stalk.layer === 1 ? "rgba(45, 80, 52, 0.7)" : "rgba(85, 115, 90, 0.4)");
            ctx.lineWidth = stalk.baseWidth;
            ctx.lineCap = "round";
            ctx.stroke();

            // Draw drooping ear of golden rice
            const earAngle = Math.atan2(stalkTipY - ctrlY, stalkTipX - ctrlX);
            const droopAngle = earAngle + (sway > 0 ? 0.35 : -0.35);

            for (let g = 0; g < stalk.grainsCount; g++) {
              const grainT = g / stalk.grainsCount;
              const grainX = stalkTipX + Math.cos(droopAngle) * (grainT * stalk.headLength);
              const grainY = stalkTipY + Math.sin(droopAngle) * (grainT * stalk.headLength) + grainT * 8;

              const grainAngle = droopAngle + (g % 2 === 0 ? 0.55 : -0.55);
              const gx = grainX + Math.cos(grainAngle) * 4;
              const gy = grainY + Math.sin(grainAngle) * 4;

              ctx.beginPath();
              ctx.ellipse(gx, gy, 3.2, 1.6, grainAngle, 0, Math.PI * 2);
              ctx.fillStyle = isDark
                ? (stalk.layer === 1 ? "rgba(217, 168, 79, 0.9)" : "rgba(185, 140, 60, 0.6)")
                : (stalk.layer === 1 ? "rgba(195, 145, 45, 0.85)" : "rgba(165, 125, 55, 0.55)");
              ctx.fill();
            }
          });
      });

      // 6. Floating Golden Chaff / Pollen Motes
      particles.forEach((p) => {
        p.x += p.vx - scrollSpeed * 0.3;
        p.y += p.vy + Math.sin(time + p.phase) * 0.3;

        if (p.x < 0) p.x = width;
        if (p.y < 0) p.y = height;

        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
        ctx.fillStyle = isDark
          ? `rgba(217, 168, 79, ${p.alpha * 0.7})`
          : `rgba(195, 145, 40, ${p.alpha * 0.6})`;
        ctx.fill();
      });
    };

    // Handle high DPI (Retina displays) for razor-sharp visual fidelity
    const resize = () => {
      if (!canvas || !containerRef.current) return;
      const rect = containerRef.current.getBoundingClientRect();
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      width = rect.width;
      height = Math.max(180, Math.min(260, window.innerHeight * 0.28));
      canvas.width = width * dpr;
      canvas.height = height * dpr;
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;
      ctx.scale(dpr, dpr);

      // Render static frame on resize if animation is idle
      if (!isVisible || prefersReducedMotion) {
        render();
      }
    };

    resize();
    window.addEventListener("resize", resize);

    // Animation loop guarded by IntersectionObserver and prefers-reduced-motion
    const loop = () => {
      if (!isVisible || prefersReducedMotion) {
        animationFrameId = 0;
        return;
      }
      render();
      animationFrameId = requestAnimationFrame(loop);
    };

    const startLoop = () => {
      if (prefersReducedMotion) {
        render();
        return;
      }
      if (isVisible && !animationFrameId) {
        animationFrameId = requestAnimationFrame(loop);
      }
    };

    const stopLoop = () => {
      if (animationFrameId) {
        cancelAnimationFrame(animationFrameId);
        animationFrameId = 0;
      }
    };

    // IntersectionObserver to preserve battery and CPU when footer is offscreen
    let observer: IntersectionObserver | null = null;
    if (typeof IntersectionObserver !== "undefined" && containerRef.current) {
      observer = new IntersectionObserver(
        (entries) => {
          const [entry] = entries;
          isVisible = entry?.isIntersecting ?? false;
          if (isVisible) {
            startLoop();
          } else {
            stopLoop();
          }
        },
        { rootMargin: "100px", threshold: 0.05 },
      );
      observer.observe(containerRef.current);
    } else {
      isVisible = true;
      startLoop();
    }

    // Media query listener for prefers-reduced-motion
    const motionQuery = window.matchMedia("(prefers-reduced-motion: reduce)");
    const handleMotionChange = (e: MediaQueryListEvent) => {
      prefersReducedMotion = e.matches;
      if (prefersReducedMotion) {
        stopLoop();
        render();
      } else if (isVisible) {
        startLoop();
      }
    };
    motionQuery.addEventListener("change", handleMotionChange);

    // Media query listener for prefers-color-scheme to update dark/light palette immediately
    const colorSchemeQuery = window.matchMedia("(prefers-color-scheme: dark)");
    const handleColorSchemeChange = () => {
      render();
    };
    colorSchemeQuery.addEventListener("change", handleColorSchemeChange);

    // MutationObserver to detect dataset.theme changes on documentElement
    let themeObserver: MutationObserver | null = null;
    if (typeof MutationObserver !== "undefined") {
      themeObserver = new MutationObserver(() => {
        render();
      });
      themeObserver.observe(document.documentElement, {
        attributes: true,
        attributeFilter: ["data-theme"],
      });
    }

    return () => {
      stopLoop();
      observer?.disconnect();
      themeObserver?.disconnect();
      motionQuery.removeEventListener("change", handleMotionChange);
      colorSchemeQuery.removeEventListener("change", handleColorSchemeChange);
      window.removeEventListener("resize", resize);
      window.removeEventListener("scroll", handleScroll);
      if (container) {
        container.removeEventListener("mousemove", handleMouseMove);
        container.removeEventListener("mouseleave", handleMouseLeave);
      }
      if (scrollTimeout) clearTimeout(scrollTimeout);
    };
  }, []);

  return (
    <div
      ref={containerRef}
      className="relative w-full overflow-hidden select-none"
      style={{ minHeight: "180px" }}
      aria-hidden="true"
    >
      <canvas
        ref={canvasRef}
        className="block w-full pointer-events-none"
        style={{ display: "block" }}
      />

      {/* Lightweight Provenance Storytelling Overlay Pins (No heavy stalk-event attachments) */}
      <div className="pointer-events-auto absolute inset-0 mx-auto flex max-w-6xl items-end justify-between px-4 pb-3">
        <div className="flex flex-wrap items-center gap-2">
          <span className="inline-flex items-center gap-1.5 rounded-full border border-line/60 bg-surface/85 px-3 py-1 text-[11px] font-semibold text-ink shadow-xs backdrop-blur-xs transition hover:bg-surface">
            <span className="h-1.5 w-1.5 rounded-full bg-brand animate-pulse" />
            <span>شالیزارهای فریدونکنار و آستانه اشرفیه</span>
          </span>
          <span className="hidden sm:inline-flex items-center gap-1.5 rounded-full border border-line/60 bg-surface/85 px-3 py-1 text-[11px] font-medium text-muted shadow-xs backdrop-blur-xs">
            <span>دامنه مه‌آلود البرز و شالیکوبی سنتی</span>
          </span>
        </div>

        <div className="flex items-center gap-2">
          <span className="inline-flex items-center gap-1.5 rounded-full border border-accent/40 bg-surface/85 px-3 py-1 text-[11px] font-semibold text-accent shadow-xs backdrop-blur-xs transition hover:bg-surface">
            <span>🌾 پیوند بی‌واسطه شالیزار تا سفره</span>
          </span>
        </div>
      </div>
    </div>
  );
}
