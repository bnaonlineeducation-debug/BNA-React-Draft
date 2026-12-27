import { useEffect, useRef } from 'react';

/**
 * ConstellationBg Component
 * Renders a fixed, full-viewport particle network background with connecting lines
 * that drift smoothly across the screen, matching your reference image.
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
    let animationFrameId = 0;
    let resizeTimer = 0;
    let isVisible = !document.hidden;

    const isMobile = () => window.innerWidth < 768;
    let maxDist = isMobile() ? 120 : 155;

    const resizeCanvas = () => {
      canvas.width = window.innerWidth;
      canvas.height = window.innerHeight;
      maxDist = isMobile() ? 120 : 155;
    };

    resizeCanvas();

    const particles = [];
    const buildParticles = () => {
      particles.length = 0;
      const cap = isMobile() ? 24 : 58;
      const raw = Math.floor(
        (window.innerWidth * window.innerHeight) / (isMobile() ? 18000 : 22000)
      );
      const particleCount = Math.max(14, Math.min(cap, raw));
      const speed = isMobile() ? 0.34 : 0.44;

      for (let i = 0; i < particleCount; i++) {
        particles.push({
          x: Math.random() * canvas.width,
          y: Math.random() * canvas.height,
          vx: (Math.random() - 0.5) * speed,
          vy: (Math.random() - 0.5) * speed,
          radius: Math.random() * 1.6 + 1.2,
        });
      }
    };

    buildParticles();

    const drawFrame = (advance) => {
      const root = document.documentElement;
      const isDark =
        root.classList.contains('dark-theme') ||
        root.getAttribute('data-theme') === 'dark';

      ctx.clearRect(0, 0, canvas.width, canvas.height);

      const particleColor = isDark
        ? 'rgba(148, 186, 240, 0.42)'
        : 'rgba(15, 52, 120, 0.32)';
      const lineRgb = isDark ? '148, 186, 240' : '15, 52, 120';
      const maxLineAlpha = isDark ? 0.18 : 0.14;
      const maxDistSq = maxDist * maxDist;

      for (let i = 0; i < particles.length; i++) {
        const p = particles[i];
        if (advance) {
          p.x += p.vx;
          p.y += p.vy;

          if (p.x < 0 || p.x > canvas.width) p.vx *= -1;
          if (p.y < 0 || p.y > canvas.height) p.vy *= -1;
        }

        ctx.beginPath();
        ctx.arc(p.x, p.y, p.radius, 0, Math.PI * 2);
        ctx.fillStyle = particleColor;
        ctx.fill();

        for (let j = i + 1; j < particles.length; j++) {
          const p2 = particles[j];
          const dx = p.x - p2.x;
          const dy = p.y - p2.y;
          const distSq = dx * dx + dy * dy;

          if (distSq < maxDistSq) {
            const alpha = (1 - distSq / maxDistSq) * maxLineAlpha;
            ctx.beginPath();
            ctx.moveTo(p.x, p.y);
            ctx.lineTo(p2.x, p2.y);
            ctx.strokeStyle = `rgba(${lineRgb}, ${alpha.toFixed(3)})`;
            ctx.lineWidth = 0.9;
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
    render();

    return () => {
      cancelAnimationFrame(animationFrameId);
      clearTimeout(resizeTimer);
      window.removeEventListener('resize', handleResize);
      document.removeEventListener('visibilitychange', handleVisibility);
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