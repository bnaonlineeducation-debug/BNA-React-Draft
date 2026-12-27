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
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return;

    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    let animationFrameId = 0;
    let resizeTimer = 0;
    let isVisible = !document.hidden;

    const isMobile = () => window.innerWidth < 768;

    const resizeCanvas = () => {
      canvas.width = window.innerWidth;
      canvas.height = window.innerHeight;
    };

    resizeCanvas();

    const particles = [];
    const buildParticles = () => {
      particles.length = 0;
      const cap = isMobile() ? 18 : 42;
      const raw = Math.floor((window.innerWidth * window.innerHeight) / (isMobile() ? 24000 : 30000));
      const particleCount = Math.max(10, Math.min(cap, raw));
      const speed = isMobile() ? 0.28 : 0.36;

      for (let i = 0; i < particleCount; i++) {
        particles.push({
          x: Math.random() * canvas.width,
          y: Math.random() * canvas.height,
          vx: (Math.random() - 0.5) * speed,
          vy: (Math.random() - 0.5) * speed,
          radius: Math.random() * 1.4 + 1.1,
        });
      }
    };

    buildParticles();

    const handleResize = () => {
      clearTimeout(resizeTimer);
      resizeTimer = setTimeout(() => {
        resizeCanvas();
        buildParticles();
      }, 180);
    };

    const maxDist = isMobile() ? 110 : 140;

    const render = () => {
      if (!isVisible) return;
      const isDark = document.documentElement.classList.contains('dark-theme');
      ctx.clearRect(0, 0, canvas.width, canvas.height);

      // Calm theme-aware particle & line colors
      const particleColor = isDark ? 'rgba(148, 179, 224, 0.26)' : 'rgba(15, 52, 120, 0.19)';
      const lineColor = isDark ? 'rgba(148, 179, 224, 0.065)' : 'rgba(15, 52, 120, 0.05)';

      for (let i = 0; i < particles.length; i++) {
        const p = particles[i];
        p.x += p.vx;
        p.y += p.vy;

        if (p.x < 0 || p.x > canvas.width) p.vx *= -1;
        if (p.y < 0 || p.y > canvas.height) p.vy *= -1;

        ctx.beginPath();
        ctx.arc(p.x, p.y, p.radius, 0, Math.PI * 2);
        ctx.fillStyle = particleColor;
        ctx.fill();

        for (let j = i + 1; j < particles.length; j++) {
          const p2 = particles[j];
          const dx = p.x - p2.x;
          const dy = p.y - p2.y;
          const distSq = dx * dx + dy * dy;

          if (distSq < maxDist * maxDist) {
            ctx.beginPath();
            ctx.moveTo(p.x, p.y);
            ctx.lineTo(p2.x, p2.y);
            ctx.strokeStyle = lineColor;
            ctx.lineWidth = 0.9;
            ctx.stroke();
          }
        }
      }

      animationFrameId = requestAnimationFrame(render);
    };

    const handleVisibility = () => {
      isVisible = !document.hidden;
      if (isVisible) {
        cancelAnimationFrame(animationFrameId);
        render();
      } else {
        cancelAnimationFrame(animationFrameId);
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