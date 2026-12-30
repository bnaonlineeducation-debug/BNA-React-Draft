import { useEffect, useRef } from 'react';

const SPOTLIGHT_SELECTOR = [
  '.bna-qs-card',
  '.bna-offer-card',
  '.stat-box',
  '.bna-system-card',
  '.bna-review-card',
  '.bna-founder-card',
  '.bna-hero-frame',
  '.bna-pp-grade-card',
  '.bna-res-card',
  '.bna-res-cat-card',
  '.bna-bp-card',
  '.bna-bp-seo-guide',
  '.bna-crs-card',
  '.bna-blog-card',
  '.bna-blog-featured-card',
  '.bna-about-mission-card',
  '.bna-about-pillar-card',
  '.bna-about-step-card',
  '.bna-portal-card',
  '.bna-enr-prog-card',
  '.footer-cta',
  '.footer-contact > a',
].join(', ');

const INTERACTIVE_SELECTOR = [
  'a',
  'button',
  '[role="button"]',
  '[role="tab"]',
  '[role="menuitem"]',
  'summary',
  '.bna-pp-grade-card',
  '.bna-qs-card',
  '.bna-res-card',
  '.bna-bp-card',
  '.bna-crs-card',
  '.bna-blog-card',
].join(', ');

const TEXT_INPUT_SELECTOR = 'input, textarea, select, [contenteditable="true"]';

/**
 * GlassEnhancer
 * Provides subtle 2027 liquid-glass depth + signature interactive blue cursor:
 * 1. Drifting ambient light orbs that gently shift with pointer parallax.
 * 2. Smooth scroll-linked progress variable for the floating glass navbar.
 * 3. Cursor-reactive specular sheen (--mx / --my) on hovered glass cards.
 * 4. Liquid-smooth glowing blue cursor dot, velocity-reactive halo ring,
 *    soft blue aura glow, and tactile click ripples (desktop fine pointers only).
 */
export default function GlassEnhancer() {
  const auraRef = useRef(null);
  const ringRef = useRef(null);
  const dotRef = useRef(null);
  const rippleLayerRef = useRef(null);

  useEffect(() => {
    const root = document.documentElement;
    const reduceMotion = Boolean(
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
    );
    const canHover = Boolean(
      window.matchMedia?.('(hover: hover) and (pointer: fine)').matches
    );

    // 1. Scroll progress hairline (GPU transform scaleX via CSS var)
    let scrollRaf = 0;
    const updateScrollProgress = () => {
      scrollRaf = 0;
      const maxScroll = Math.max(1, root.scrollHeight - window.innerHeight);
      const ratio = Math.min(1, Math.max(0, window.scrollY / maxScroll));
      root.style.setProperty('--bna-scroll-progress', ratio.toFixed(4));
    };

    const onScroll = () => {
      if (!scrollRaf) {
        scrollRaf = window.requestAnimationFrame(updateScrollProgress);
      }
    };

    updateScrollProgress();
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onScroll, { passive: true });

    // 2. Interactive Blue Cursor + Orb Parallax + Card Specular Sheen
    const enableCursor = canHover && !reduceMotion;
    const cursorState = {
      tx: window.innerWidth * 0.5,
      ty: window.innerHeight * 0.4,
      rx: window.innerWidth * 0.5,
      ry: window.innerHeight * 0.4,
      ax: window.innerWidth * 0.5,
      ay: window.innerHeight * 0.4,
      visible: false,
      hoveringInteractive: false,
      hoveringText: false,
      pressed: false,
    };

    let cursorRaf = 0;
    let activeCard = null;

    const clearActiveCard = () => {
      if (activeCard) {
        activeCard.classList.remove('is-glass-hovered');
        activeCard = null;
      }
    };

    const setCursorClasses = () => {
      const ringEl = ringRef.current;
      const dotEl = dotRef.current;
      const auraEl = auraRef.current;
      if (!ringEl || !dotEl || !auraEl) return;

      const show = cursorState.visible && !cursorState.hoveringText;
      ringEl.classList.toggle('is-visible', show);
      dotEl.classList.toggle('is-visible', show);
      auraEl.classList.toggle('is-visible', cursorState.visible);
      ringEl.classList.toggle('is-interactive', cursorState.hoveringInteractive);
      dotEl.classList.toggle('is-interactive', cursorState.hoveringInteractive);
      ringEl.classList.toggle('is-pressed', cursorState.pressed);
      dotEl.classList.toggle('is-pressed', cursorState.pressed);
    };

    const animateCursor = () => {
      const ringEl = ringRef.current;
      const dotEl = dotRef.current;
      const auraEl = auraRef.current;
      if (!ringEl || !dotEl || !auraEl) {
        cursorRaf = 0;
        return;
      }

      // Smooth spring lag on halo ring and wide aura glow
      const dx = cursorState.tx - cursorState.rx;
      const dy = cursorState.ty - cursorState.ry;
      cursorState.rx += dx * 0.19;
      cursorState.ry += dy * 0.19;

      cursorState.ax += (cursorState.tx - cursorState.ax) * 0.08;
      cursorState.ay += (cursorState.ty - cursorState.ay) * 0.08;

      const baseScale = cursorState.pressed
        ? 0.92
        : cursorState.hoveringInteractive
          ? 1.28
          : 1;

      dotEl.style.transform = `translate3d(${cursorState.tx}px, ${cursorState.ty}px, 0) translate(-50%, -50%) scale(${cursorState.pressed ? 0.85 : cursorState.hoveringInteractive ? 1.15 : 1})`;
      ringEl.style.transform = `translate3d(${cursorState.rx}px, ${cursorState.ry}px, 0) translate(-50%, -50%) scale(${baseScale})`;
      auraEl.style.transform = `translate3d(${cursorState.ax}px, ${cursorState.ay}px, 0) translate(-50%, -50%)`;

      const settled =
        Math.hypot(cursorState.tx - cursorState.rx, cursorState.ty - cursorState.ry) < 0.12 &&
        Math.hypot(cursorState.tx - cursorState.ax, cursorState.ty - cursorState.ay) < 0.25;

      if (!settled) {
        cursorRaf = window.requestAnimationFrame(animateCursor);
      } else {
        cursorRaf = 0;
      }
    };

    const ensureCursorLoop = () => {
      if (!cursorRaf) {
        cursorRaf = window.requestAnimationFrame(animateCursor);
      }
    };

    const onPointerMove = (e) => {
      cursorState.tx = e.clientX;
      cursorState.ty = e.clientY;
      cursorState.visible = true;

      // Normalized parallax shift for background ambient orbs
      const px = (e.clientX / Math.max(1, window.innerWidth) - 0.5) * 2;
      const py = (e.clientY / Math.max(1, window.innerHeight) - 0.5) * 2;
      root.style.setProperty('--bna-px', px.toFixed(3));
      root.style.setProperty('--bna-py', py.toFixed(3));

      const target = e.target;
      const el = target instanceof Element ? target : null;
      cursorState.hoveringText = Boolean(el && el.closest(TEXT_INPUT_SELECTOR));
      cursorState.hoveringInteractive = Boolean(
        !cursorState.hoveringText && el && el.closest(INTERACTIVE_SELECTOR)
      );

      // Glass card specular spotlight
      const card = el ? el.closest(SPOTLIGHT_SELECTOR) : null;
      if (card) {
        if (activeCard && activeCard !== card) {
          activeCard.classList.remove('is-glass-hovered');
        }
        const rect = card.getBoundingClientRect();
        if (rect.width > 0 && rect.height > 0) {
          const x = ((e.clientX - rect.left) / rect.width) * 100;
          const y = ((e.clientY - rect.top) / rect.height) * 100;
          card.style.setProperty('--mx', `${x.toFixed(1)}%`);
          card.style.setProperty('--my', `${y.toFixed(1)}%`);
        }
        if (activeCard !== card) {
          card.classList.add('is-glass-hovered');
          activeCard = card;
        }
      } else {
        clearActiveCard();
      }

      setCursorClasses();
      ensureCursorLoop();
    };

    const onPointerLeave = () => {
      cursorState.visible = false;
      cursorState.pressed = false;
      root.style.setProperty('--bna-px', '0');
      root.style.setProperty('--bna-py', '0');
      clearActiveCard();
      setCursorClasses();
    };

    const onPointerDown = (e) => {
      cursorState.pressed = true;
      setCursorClasses();
      ensureCursorLoop();

      const layer = rippleLayerRef.current;
      if (layer) {
        const ring = document.createElement('span');
        ring.className = 'bna-cursor-click-ripple';
        ring.style.left = `${e.clientX}px`;
        ring.style.top = `${e.clientY}px`;
        layer.appendChild(ring);
        window.setTimeout(() => {
          ring.remove();
        }, 680);
      }
    };

    const onPointerUp = () => {
      cursorState.pressed = false;
      setCursorClasses();
      ensureCursorLoop();
    };

    if (enableCursor) {
      root.classList.add('bna-has-custom-cursor');
      window.addEventListener('pointermove', onPointerMove, { passive: true });
      window.addEventListener('pointerdown', onPointerDown, { passive: true });
      window.addEventListener('pointerup', onPointerUp, { passive: true });
      document.addEventListener('pointerleave', onPointerLeave);
    }

    return () => {
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('resize', onScroll);
      if (scrollRaf) window.cancelAnimationFrame(scrollRaf);
      if (cursorRaf) window.cancelAnimationFrame(cursorRaf);
      if (enableCursor) {
        root.classList.remove('bna-has-custom-cursor');
        window.removeEventListener('pointermove', onPointerMove);
        window.removeEventListener('pointerdown', onPointerDown);
        window.removeEventListener('pointerup', onPointerUp);
        document.removeEventListener('pointerleave', onPointerLeave);
      }
      clearActiveCard();
    };
  }, []);

  return (
    <>
      <div className="bna-ambient-aura" aria-hidden="true">
        <span className="bna-aura-orb is-one" />
        <span className="bna-aura-orb is-two" />
        <span className="bna-aura-orb is-three" />
        <span ref={auraRef} className="bna-cursor-aura" />
      </div>
      <div ref={rippleLayerRef} className="bna-cursor-ripple-layer" aria-hidden="true" />
      <div ref={ringRef} className="bna-cursor-ring" aria-hidden="true" />
      <div ref={dotRef} className="bna-cursor-dot" aria-hidden="true" />
    </>
  );
}
