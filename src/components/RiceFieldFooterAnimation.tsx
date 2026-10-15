"use client";

import { useEffect, useRef, useState } from "react";

interface RiceStalk {
  x: number; // percentage 0 to 100
  height: number;
  baseWidth: number;
  headLength: number;
  grainsCount: number;
  naturalTilt: number;
  phase: number;
  swaySpeed: number;
  layer: number; // 0: background (darker/slower), 1: foreground (golden/faster)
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
  const [isInteracting, setIsInteracting] = useState(false);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    let animationFrameId: number;
    let width = 0;
    let height = 0;
    let scrollSpeed = 0;
    let lastScrollY = window.scrollY;
    let scrollTimeout: NodeJS.Timeout | null = null;
    let mouseX = -1000;
    let mouseY = -1000;

    // Handle high DPI (Retina displays) for razor-sharp visual fidelity
    const resize = () => {
      if (!canvas || !containerRef.current) return;
      const rect = containerRef.current.getBoundingClientRect();
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      width = rect.width;
      height = Math.max(220, Math.min(320, window.innerHeight * 0.35));
      canvas.width = width * dpr;
      canvas.height = height * dpr;
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;
      ctx.scale(dpr, dpr);
    };

    resize();
    window.addEventListener("resize", resize);

    // Track scroll velocity for dynamic wind surge
    const handleScroll = () => {
      const currentScrollY = window.scrollY;
      const delta = Math.abs(currentScrollY - lastScrollY);
      lastScrollY = currentScrollY;
      scrollSpeed = Math.min(delta * 0.15, 8); // boost wind up to 8x

      if (scrollTimeout) clearTimeout(scrollTimeout);
      scrollTimeout = setTimeout(() => {
        scrollSpeed = 0;
      }, 150);
    };
    window.addEventListener("scroll", handleScroll, { passive: true });

    // Track mouse interaction
    const handleMouseMove = (e: MouseEvent) => {
      const rect = canvas.getBoundingClientRect();
      mouseX = e.clientX - rect.left;
      mouseY = e.clientY - rect.top;
    };
    const handleMouseLeave = () => {
      mouseX = -1000;
      mouseY = -1000;
    };
    window.addEventListener("mousemove", handleMouseMove);
    canvas.addEventListener("mouseleave", handleMouseLeave);

    // Generate 65 rich rice stalks across 2 parallax depth layers
    const stalks: RiceStalk[] = [];
    const stalkCount = 65;
    for (let i = 0; i < stalkCount; i++) {
      const layer = Math.random() > 0.4 ? 1 : 0;
      stalks.push({
        x: (i / stalkCount) * 100 + (Math.random() * 2 - 1),
        height: layer === 1 ? 140 + Math.random() * 55 : 90 + Math.random() * 40,
        baseWidth: layer === 1 ? 2.5 + Math.random() * 1.5 : 1.8 + Math.random() * 0.8,
        headLength: layer === 1 ? 40 + Math.random() * 20 : 25 + Math.random() * 15,
        grainsCount: layer === 1 ? 12 + Math.floor(Math.random() * 6) : 8 + Math.floor(Math.random() * 4),
        naturalTilt: (Math.random() - 0.5) * 18,
        phase: Math.random() * Math.PI * 2,
        swaySpeed: 0.025 + Math.random() * 0.02,
        layer,
      });
    }

    // Generate floating golden chaff/firefly particles
    const particles: Particle[] = [];
    for (let i = 0; i < 40; i++) {
      particles.push({
        x: Math.random() * 1000,
        y: Math.random() * 300,
        vx: -(0.4 + Math.random() * 0.8),
        vy: -(0.2 + Math.random() * 0.6),
        size: 1 + Math.random() * 2.5,
        alpha: 0.2 + Math.random() * 0.7,
        phase: Math.random() * Math.PI * 2,
      });
    }

    // Flocks of migratory Caspian birds soaring in the sky
    const birds: Bird[] = [
      { x: 150, y: 55, speed: 1.2, wingPhase: 0, scale: 0.9 },
      { x: 190, y: 70, speed: 1.15, wingPhase: 0.8, scale: 0.75 },
      { x: 230, y: 62, speed: 1.18, wingPhase: 1.6, scale: 0.7 },
      { x: 650, y: 85, speed: 0.95, wingPhase: 2.2, scale: 0.6 },
      { x: 685, y: 95, speed: 0.92, wingPhase: 3.1, scale: 0.5 },
    ];

    let time = 0;

    // Render loop
    const render = () => {
      time += 0.03;
      ctx.clearRect(0, 0, width, height);

      // 1. Sky & Atmospheric Twilight Gradient
      const skyGrad = ctx.createLinearGradient(0, 0, 0, height);
      skyGrad.addColorStop(0, "#091910");
      skyGrad.addColorStop(0.55, "#143321");
      skyGrad.addColorStop(0.85, "#224b30");
      skyGrad.addColorStop(1, "#173b24");
      ctx.fillStyle = skyGrad;
      ctx.fillRect(0, 0, width, height);

      // Ambient golden horizon light glow
      const glowGrad = ctx.createRadialGradient(width * 0.5, height * 0.75, 20, width * 0.5, height * 0.75, width * 0.6);
      glowGrad.addColorStop(0, "rgba(217, 168, 79, 0.22)");
      glowGrad.addColorStop(0.5, "rgba(181, 130, 42, 0.08)");
      glowGrad.addColorStop(1, "rgba(0, 0, 0, 0)");
      ctx.fillStyle = glowGrad;
      ctx.fillRect(0, 0, width, height);

      // 2. Far Alborz Mountain Ridges (Layer 1)
      ctx.beginPath();
      ctx.moveTo(0, height * 0.65);
      ctx.bezierCurveTo(width * 0.2, height * 0.42, width * 0.35, height * 0.58, width * 0.55, height * 0.48);
      ctx.bezierCurveTo(width * 0.75, height * 0.38, width * 0.9, height * 0.55, width, height * 0.52);
      ctx.lineTo(width, height);
      ctx.lineTo(0, height);
      ctx.fillStyle = "rgba(15, 38, 25, 0.45)";
      ctx.fill();

      // Mid Alborz Mountain Ridges with rolling mist (Layer 2)
      ctx.beginPath();
      ctx.moveTo(0, height * 0.74);
      ctx.bezierCurveTo(width * 0.15, height * 0.62, width * 0.4, height * 0.76, width * 0.6, height * 0.64);
      ctx.bezierCurveTo(width * 0.8, height * 0.54, width * 0.92, height * 0.7, width, height * 0.68);
      ctx.lineTo(width, height);
      ctx.lineTo(0, height);
      ctx.fillStyle = "rgba(18, 48, 30, 0.65)";
      ctx.fill();

      // 3. Migratory Birds Flight Animation
      birds.forEach((bird) => {
        bird.x -= bird.speed * (1 + scrollSpeed * 0.4);
        bird.wingPhase += 0.12;
        if (bird.x < -60) bird.x = width + 60;

        const wingY = Math.sin(bird.wingPhase) * 6 * bird.scale;
        ctx.save();
        ctx.translate(bird.x, bird.y);
        ctx.scale(bird.scale, bird.scale);
        ctx.strokeStyle = "rgba(230, 220, 190, 0.75)";
        ctx.lineWidth = 1.8;
        ctx.lineCap = "round";
        ctx.beginPath();
        // Left wing
        ctx.moveTo(0, 0);
        ctx.quadraticCurveTo(-10, -8 + wingY, -20, wingY);
        // Right wing
        ctx.moveTo(0, 0);
        ctx.quadraticCurveTo(10, -8 + wingY, 20, wingY);
        ctx.stroke();
        ctx.restore();
      });

      // 4. Terraced Paddy Fields Base (شالیزار)
      ctx.beginPath();
      ctx.moveTo(0, height * 0.82);
      ctx.bezierCurveTo(width * 0.25, height * 0.79, width * 0.7, height * 0.85, width, height * 0.81);
      ctx.lineTo(width, height);
      ctx.lineTo(0, height);
      ctx.fillStyle = "rgba(28, 68, 42, 0.85)";
      ctx.fill();

      // Traditional Thatched Rice Pavilion (کوتام سنتی شالیزار) in Mid-Ground
      const hutX = width * 0.82;
      const hutY = height * 0.78;
      ctx.save();
      // Hut Stilts
      ctx.strokeStyle = "rgba(45, 30, 15, 0.8)";
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.moveTo(hutX - 18, hutY + 16);
      ctx.lineTo(hutX - 18, hutY - 6);
      ctx.moveTo(hutX + 18, hutY + 16);
      ctx.lineTo(hutX + 18, hutY - 6);
      ctx.moveTo(hutX, hutY + 16);
      ctx.lineTo(hutX, hutY - 6);
      ctx.stroke();
      // Floor
      ctx.fillStyle = "rgba(55, 38, 20, 0.9)";
      ctx.fillRect(hutX - 22, hutY - 8, 44, 4);
      // Thatched Roof
      ctx.fillStyle = "rgba(180, 140, 60, 0.9)";
      ctx.beginPath();
      ctx.moveTo(hutX, hutY - 32);
      ctx.lineTo(hutX - 28, hutY - 8);
      ctx.lineTo(hutX + 28, hutY - 8);
      ctx.closePath();
      ctx.fill();
      // Warm Amber Lantern Glow inside Kotam
      const lanternGlow = ctx.createRadialGradient(hutX, hutY - 14, 2, hutX, hutY - 14, 22);
      lanternGlow.addColorStop(0, "rgba(255, 200, 80, 0.95)");
      lanternGlow.addColorStop(0.5, "rgba(230, 150, 40, 0.35)");
      lanternGlow.addColorStop(1, "rgba(0, 0, 0, 0)");
      ctx.fillStyle = lanternGlow;
      ctx.beginPath();
      ctx.arc(hutX, hutY - 14, 22, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();

      // 5. Render 65 Golden Rice Stalks with Wind Wave Dynamics & Mouse Repel
      const windWave = Math.sin(time * 1.5) * 12 + Math.cos(time * 0.7) * 8 + scrollSpeed * 10;

      // Render background layer first, then foreground
      [0, 1].forEach((currentLayer) => {
        stalks
          .filter((s) => s.layer === currentLayer)
          .forEach((stalk) => {
            const baseX = (stalk.x / 100) * width;
            const baseY = height + 4;

            // Compute local sway with spatial wave delay
            const waveOffset = Math.sin(time * stalk.swaySpeed * 60 + stalk.phase + (stalk.x * 0.08)) * 14;
            let dynamicSway = stalk.naturalTilt + waveOffset + (windWave * (stalk.layer === 1 ? 1 : 0.6));

            // Mouse proximity repulsion: pushing stalks aside when cursor nears
            const dx = mouseX - baseX;
            const dy = mouseY - (baseY - stalk.height);
            const dist = Math.sqrt(dx * dx + dy * dy);
            if (dist < 140) {
              const pushStrength = (1 - dist / 140) * 36;
              dynamicSway += dx < 0 ? pushStrength : -pushStrength;
            }

            const tipX = baseX + dynamicSway;
            const tipY = baseY - stalk.height;
            const cpX = baseX + dynamicSway * 0.35;
            const cpY = baseY - stalk.height * 0.55;

            // Draw Stalk Stem
            ctx.save();
            ctx.beginPath();
            ctx.moveTo(baseX, baseY);
            ctx.quadraticCurveTo(cpX, cpY, tipX, tipY);
            ctx.strokeStyle = stalk.layer === 1 ? "#538a4d" : "#2e5730";
            ctx.lineWidth = stalk.baseWidth;
            ctx.lineCap = "round";
            ctx.stroke();

            // Draw Hanging Ripe Golden Rice Ears (خوشه‌های طلایی پربار برنج)
            const headAngle = Math.atan2(tipY - cpY, tipX - cpX);
            const earSway = dynamicSway * 1.25;

            for (let g = 0; g < stalk.grainsCount; g++) {
              const t = g / (stalk.grainsCount - 1);
              // Arching curve for hanging heavy ear of rice
              const earX = tipX + Math.sin(headAngle + Math.PI / 4) * (t * stalk.headLength) + (earSway * 0.2 * t);
              const earY = tipY + Math.cos(headAngle + Math.PI / 4) * (t * stalk.headLength * 0.8) + (t * t * 14);

              // Golden Grain Kernels
              ctx.beginPath();
              ctx.ellipse(
                earX,
                earY,
                stalk.layer === 1 ? 3.2 : 2.2,
                stalk.layer === 1 ? 6.5 : 4.5,
                headAngle + (g % 2 === 0 ? 0.45 : -0.45),
                0,
                Math.PI * 2
              );
              ctx.fillStyle = stalk.layer === 1 ? (g % 3 === 0 ? "#FFD54F" : "#D4A038") : "#8B7322";
              ctx.fill();
              ctx.strokeStyle = stalk.layer === 1 ? "#7F5A16" : "#4A3B10";
              ctx.lineWidth = 0.6;
              ctx.stroke();

              // Subtle awn/whisker (ریشک دانه برنج)
              if (stalk.layer === 1 && g % 2 === 0) {
                ctx.beginPath();
                ctx.moveTo(earX, earY);
                ctx.lineTo(earX + (g % 4 === 0 ? 5 : -5), earY - 7);
                ctx.strokeStyle = "rgba(255, 220, 120, 0.65)";
                ctx.lineWidth = 0.6;
                ctx.stroke();
              }
            }
            ctx.restore();
          });
      });

      // 6. Floating Golden Chaff Particles / Fireflies (رقص ذرات طلایی در باد)
      particles.forEach((p) => {
        p.x += p.vx * (1 + scrollSpeed * 0.5);
        p.y += p.vy + Math.sin(time + p.phase) * 0.4;
        p.alpha = 0.3 + Math.sin(time * 2 + p.phase) * 0.35;

        if (p.x < 0) p.x = width;
        if (p.y < 0) p.y = height;

        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
        ctx.fillStyle = `rgba(255, 215, 100, ${p.alpha})`;
        ctx.shadowColor = "#FFD54F";
        ctx.shadowBlur = 8;
        ctx.fill();
        ctx.shadowBlur = 0;
      });

      animationFrameId = requestAnimationFrame(render);
    };

    render();

    return () => {
      cancelAnimationFrame(animationFrameId);
      window.removeEventListener("resize", resize);
      window.removeEventListener("scroll", handleScroll);
      window.removeEventListener("mousemove", handleMouseMove);
      canvas.removeEventListener("mouseleave", handleMouseLeave);
      if (scrollTimeout) clearTimeout(scrollTimeout);
    };
  }, []);

  return (
    <div
      ref={containerRef}
      className="relative w-full overflow-hidden border-t border-line/70 select-none shadow-inner"
      style={{ minHeight: "220px" }}
      aria-label="شالیزار تعاملی از دست"
    >
      <canvas
        ref={canvasRef}
        className="block w-full cursor-pointer"
        style={{ display: "block" }}
      />

      {/* Elegant Atmospheric Overlay Title */}
      <div className="pointer-events-none absolute inset-x-0 bottom-4 z-10 flex flex-col items-center justify-center text-center">
        <div className="flex items-center gap-2 rounded-full bg-black/40 px-4 py-1 backdrop-blur-md border border-white/10 shadow-lg">
          <span className="h-2 w-2 rounded-full bg-accent animate-ping" />
          <span className="text-xs font-semibold text-white/90 tracking-wide">
            شالیزارهای اصیل شمال ایران · عرضه مستقیم و بدون واسطه
          </span>
        </div>
      </div>
    </div>
  );
}
