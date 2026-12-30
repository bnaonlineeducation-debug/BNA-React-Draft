import { useEffect, useRef } from 'react';

/**
 * ConstellationBg Component
 * Fixed full-viewport particle network that calmly drifts AND responds
 * organically to cursor motion and clicks: particles part gently with a
 * fluid tangential wake, brighten near the pointer with delicate connecting
 * filaments, and ripple outward when clicking anywhere on the page.
 */
export default function ConstellationBg() {
  const canvasRef = useRef(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const reduceMotion = Boolean(
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
    );
    const canHover = Boolean(
      window.matchMedia?.('(hover: hover) and (pointer: fine)').matches
    );

    let animationFrameId = 0;
    let resizeTimer = 0;
    let isVisible = !document.hidden;

    const isMobile = () => window.innerWidth < 768;
    let maxDist = isMobile() ? 120 : 162;

    const pointer = {
      x: -9999,
      y: -9999,
      prevX: -9999,
      prevY: -9999,
      vx: 0,
      vy: 0,
      active: false,
      radius: 195,
    };

    const ripples = [];

    const resizeCanvas = () => {
      canvas.width = window.innerWidth;
      canvas.height = window.innerHeight;
      maxDist = isMobile() ? 120 : 162;
    };

    resizeCanvas();

    const particles = [];
    const buildParticles = () => {
      particles.length = 0;
      const cap = isMobile() ? 24 : 68;
      const raw = Math.floor(
        (window.innerWidth * window.innerHeight) / (isMobile() ? 18000 : 19500)
      );
      const particleCount = Math.max(16, Math.min(cap, raw));
      const speed = isMobile() ? 0.34 : 0.42;

      for (let i = 0; i < particleCount; i++) {
        const vx = (Math.random() - 0.5) * speed;
        const vy = (Math.random() - 0.5) * speed;
        particles.push({
          x: Math.random() * canvas.width,
          y: Math.random() * canvas.height,
          vx,
          vy,
          baseVx: vx,
          baseVy: vy,
          radius: Math.random() * 1.65 + 1.25,
          energy: 0, // 0..1 proximity glow when disturbed by cursor/ripple
        });
      }
    };

    buildParticles();

    const handlePointerMove = (e) => {
      if (!canHover) return;
      if (pointer.active) {
        pointer.vx = Math.max(-28, Math.min(28, e.clientX - pointer.x));
        pointer.vy = Math.max(-28, Math.min(28, e.clientY - pointer.y));
      } else {
        pointer.vx = 0;
        pointer.vy = 0;
      }
      pointer.prevX = pointer.x;
      pointer.prevY = pointer.y;
      pointer.x = e.clientX;
      pointer.y = e.clientY;
      pointer.active = true;
    };

    const handlePointerLeave = () => {
      pointer.active = false;
      pointer.vx = 0;
      pointer.vy = 0;
    };

    const handlePointerDown = (e) => {
      if (reduceMotion) return;
      ripples.push({
        x: e.clientX,
        y: e.clientY,
        radius: 6,
        maxRadius: Math.min(340, Math.max(220, window.innerWidth * 0.24)),
        speed: 5.8,
        alpha: 0.45,
      });
      if (ripples.length > 4) ripples.shift();
    };

    const drawFrame = (advance) => {
      const root = document.documentElement;
      const isDark =
        root.classList.contains('dark-theme') ||
        root.getAttribute('data-theme') === 'dark';

      ctx.clearRect(0, 0, canvas.width, canvas.height);

      const baseNodeRgb = isDark ? '240, 214, 138' : '15, 52, 120';
      const activeNodeRgb = isDark ? '125, 185, 255' : '15, 95, 215';
      const lineRgb = isDark ? '240, 214, 138' : '15, 52, 120';
      const cursorLineRgb = isDark ? '130, 190, 255' : '22, 108, 240';
      const maxLineAlpha = isDark ? 0.16 : 0.14;
      const maxDistSq = maxDist * maxDist;
      const pointerRadiusSq = pointer.radius * pointer.radius;
      const pSpeed = Math.hypot(pointer.vx, pointer.vy);

      // Update & draw expanding click disturbance ripples
      for (let r = ripples.length - 1; r >= 0; r--) {
        const rip = ripples[r];
        if (advance) {
          rip.radius += rip.speed;
          rip.speed *= 0.985;
          rip.alpha = Math.max(0, 0.42 * (1 - rip.radius / rip.maxRadius));
        }
        if (rip.radius >= rip.maxRadius || rip.alpha <= 0.01) {
          ripples.splice(r, 1);
          continue;
        }
        ctx.beginPath();
        ctx.arc(rip.x, rip.y, rip.radius, 0, Math.PI * 2);
        ctx.strokeStyle = `rgba(${cursorLineRgb}, ${rip.alpha.toFixed(3)})`;
        ctx.lineWidth = 1.25;
        ctx.stroke();
      }

      // Gently decay pointer momentum
      pointer.vx *= 0.88;
      pointer.vy *= 0.88;

      for (let i = 0; i < particles.length; i++) {
        const p = particles[i];
        if (advance) {
          // 1. Calm fluid disturbance from cursor motion
          if (pointer.active) {
            const dx = p.x - pointer.x;
            const dy = p.y - pointer.y;
            const distSq = dx * dx + dy * dy;

            if (distSq < pointerRadiusSq && distSq > 1) {
              const dist = Math.sqrt(distSq);
              const influence = 1 - dist / pointer.radius;
              const smooth = influence * influence;
              const nx = dx / dist;
              const ny = dy / dist;

              // Soft radial parting wave
              const pushForce = smooth * 0.46;
              p.vx += nx * pushForce;
              p.vy += ny * pushForce;

              // Subtle fluid drag/swirl wake following pointer velocity
              if (pSpeed > 0.4) {
                const wake = smooth * 0.065;
                p.vx += pointer.vx * wake;
                p.vy += pointer.vy * wake;
              } else {
                // Whisper-quiet orbital swirl even while resting
                p.vx += -ny * smooth * 0.045;
                p.vy += nx * smooth * 0.045;
              }

              p.energy = Math.min(1, Math.max(p.energy, smooth * 1.35));
            }
          }

          // 2. Ripple wave impulse from clicks
          for (let r = 0; r < ripples.length; r++) {
            const rip = ripples[r];
            const dx = p.x - rip.x;
            const dy = p.y - rip.y;
            const dist = Math.hypot(dx, dy);
            const band = 34;
            if (dist > 1 && Math.abs(dist - rip.radius) < band) {
              const waveStrength = (1 - Math.abs(dist - rip.radius) / band) * (rip.alpha * 1.45);
              p.vx += (dx / dist) * waveStrength * 0.65;
              p.vy += (dy / dist) * waveStrength * 0.65;
              p.energy = Math.min(1, Math.max(p.energy, waveStrength * 1.4));
            }
          }

          // 3. Relax velocity smoothly back toward calm baseline drift
          p.vx += (p.baseVx - p.vx) * 0.025;
          p.vy += (p.baseVy - p.vy) * 0.025;
          p.energy *= 0.94;

          p.x += p.vx;
          p.y += p.vy;

          // Gentle soft bounce at edges
          if (p.x < 0) {
            p.x = 0;
            p.vx = Math.abs(p.vx);
            p.baseVx = Math.abs(p.baseVx);
          } else if (p.x > canvas.width) {
            p.x = canvas.width;
            p.vx = -Math.abs(p.vx);
            p.baseVx = -Math.abs(p.baseVx);
          }
          if (p.y < 0) {
            p.y = 0;
            p.vy = Math.abs(p.vy);
            p.baseVy = Math.abs(p.baseVy);
          } else if (p.y > canvas.height) {
            p.y = canvas.height;
            p.vy = -Math.abs(p.vy);
            p.baseVy = -Math.abs(p.baseVy);
          }
        }

        // Draw subtle luminous halo for disturbed particles
        if (p.energy > 0.06) {
          ctx.beginPath();
          ctx.arc(p.x, p.y, p.radius + p.energy * 3.8, 0, Math.PI * 2);
          ctx.fillStyle = `rgba(${activeNodeRgb}, ${(p.energy * (isDark ? 0.22 : 0.16)).toFixed(3)})`;
          ctx.fill();
        }

        // Draw particle core
        const drawRadius = p.radius + p.energy * 1.1;
        const coreAlpha = (isDark ? 0.42 : 0.34) + p.energy * 0.48;
        ctx.beginPath();
        ctx.arc(p.x, p.y, drawRadius, 0, Math.PI * 2);
        ctx.fillStyle =
          p.energy > 0.22
            ? `rgba(${activeNodeRgb}, ${coreAlpha.toFixed(3)})`
            : `rgba(${baseNodeRgb}, ${coreAlpha.toFixed(3)})`;
        ctx.fill();

        // Subtle connecting filament to cursor when nearby
        if (pointer.active && canHover) {
          const dx = p.x - pointer.x;
          const dy = p.y - pointer.y;
          const distSq = dx * dx + dy * dy;
          if (distSq < pointerRadiusSq) {
            const alpha = (1 - distSq / pointerRadiusSq) * (isDark ? 0.32 : 0.26);
            ctx.beginPath();
            ctx.moveTo(pointer.x, pointer.y);
            ctx.lineTo(p.x, p.y);
            ctx.strokeStyle = `rgba(${cursorLineRgb}, ${alpha.toFixed(3)})`;
            ctx.lineWidth = 1.05;
            ctx.stroke();
          }
        }

        // Particle-to-particle links
        for (let j = i + 1; j < particles.length; j++) {
          const p2 = particles[j];
          const dx = p.x - p2.x;
          const dy = p.y - p2.y;
          const distSq = dx * dx + dy * dy;

          if (distSq < maxDistSq) {
            const boost = Math.max(p.energy, p2.energy);
            const alpha = (1 - distSq / maxDistSq) * (maxLineAlpha + boost * 0.16);
            ctx.beginPath();
            ctx.moveTo(p.x, p.y);
            ctx.lineTo(p2.x, p2.y);
            ctx.strokeStyle =
              boost > 0.32
                ? `rgba(${cursorLineRgb}, ${alpha.toFixed(3)})`
                : `rgba(${lineRgb}, ${alpha.toFixed(3)})`;
            ctx.lineWidth = 0.85 + boost * 0.45;
            ctx.stroke();
          }
        }
      }
    };

    const render = () => {
      if (!isVisible) return;
      drawFrame(!reduceMotion);
      if (!reduceMotion) {
        animationFrameId = requestAnimationFrame(render);
      }
    };

    const handleResize = () => {
      clearTimeout(resizeTimer);
      resizeTimer = setTimeout(() => {
        resizeCanvas();
        buildParticles();
        if (reduceMotion) {
          drawFrame(false);
        }
      }, 180);
    };

    const handleVisibility = () => {
      isVisible = !document.hidden;
      cancelAnimationFrame(animationFrameId);
      if (isVisible) {
        render();
      }
    };

    window.addEventListener('resize', handleResize, { passive: true });
    document.addEventListener('visibilitychange', handleVisibility);
    if (canHover && !reduceMotion) {
      window.addEventListener('pointermove', handlePointerMove, { passive: true });
      document.addEventListener('pointerleave', handlePointerLeave);
    }
    window.addEventListener('pointerdown', handlePointerDown, { passive: true });
    render();

    return () => {
      cancelAnimationFrame(animationFrameId);
      clearTimeout(resizeTimer);
      window.removeEventListener('resize', handleResize);
      document.removeEventListener('visibilitychange', handleVisibility);
      if (canHover && !reduceMotion) {
        window.removeEventListener('pointermove', handlePointerMove);
        document.removeEventListener('pointerleave', handlePointerLeave);
      }
      window.removeEventListener('pointerdown', handlePointerDown);
    };
  }, []);

  return (
    <canvas
      ref={canvasRef}
      className="bna-constellation-canvas"
      aria-hidden="true"
    />
  );
}