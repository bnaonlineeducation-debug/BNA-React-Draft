/**
 * BNA NEXUS — Animated 3D-projected mascot rendered onto Canvas 2D.
 * Zero extra npm packages, images, WebGL shaders, or external requests.
 * Features continuous calm 3D rotation & flight levitation at idle,
 * and joyful fast orbit, bounce, wide glowing eyes & warm aura on hover/active.
 */
import { useEffect, useRef, useState } from 'react';

function mountNexusCanvas(canvas, getExcitement, onReady) {
  if (!canvas) {
    onReady?.(false);
    return () => {};
  }
  const ctx = canvas.getContext('2d', { alpha: true });
  if (!ctx) {
    onReady?.(false);
    return () => {};
  }

  let width = 1;
  let height = 1;
  let raf = 0;
  let observer = null;
  let resizeListener = null;
  let stopped = false;

  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)');
  const TAU = Math.PI * 2;

  const size = () => {
    const rect = canvas.getBoundingClientRect();
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    width = Math.max(1, Math.min(512, Math.round(rect.width * dpr)));
    height = Math.max(1, Math.min(512, Math.round(rect.height * dpr)));
    canvas.width = width;
    canvas.height = height;
  };

  size();
  if ('ResizeObserver' in window) {
    observer = new ResizeObserver(size);
    observer.observe(canvas);
  } else {
    resizeListener = size;
    window.addEventListener('resize', resizeListener);
  }

  // 3D rotation matrices
  const rx = (p, a) => [
    p[0],
    p[1] * Math.cos(a) - p[2] * Math.sin(a),
    p[1] * Math.sin(a) + p[2] * Math.cos(a),
  ];
  const ry = (p, a) => [
    p[0] * Math.cos(a) + p[2] * Math.sin(a),
    p[1],
    -p[0] * Math.sin(a) + p[2] * Math.cos(a),
  ];
  const rz = (p, a) => [
    p[0] * Math.cos(a) - p[1] * Math.sin(a),
    p[0] * Math.sin(a) + p[1] * Math.cos(a),
    p[2],
  ];

  let time = 0;
  let energy = 0;
  let orbit = 2.0;
  let spin = 0;
  let last = performance.now();
  let lastDraw = 0;
  let hoverStarted = false;
  let excitement = 0;
  let ready = false;

  const smooth = (a, b, x) => {
    const v = Math.min(1, Math.max(0, (x - a) / (b - a)));
    return v * v * (3 - 2 * v);
  };

  function draw(now) {
    if (stopped) return;
    raf = requestAnimationFrame(draw);
    if (document.hidden) {
      last = now;
      return;
    }
    if (now - lastDraw < 1000 / 36) return;
    lastDraw = now;

    const dt = Math.min(0.1, Math.max(0, (now - last) / 1000));
    last = now;

    const still = reduced.matches;
    const isExcited = Boolean(getExcitement());
    if (isExcited && !hoverStarted) excitement = 1;
    hoverStarted = isExcited;
    excitement = Math.max(0, excitement - dt * 1.45);
    energy += (Number(isExcited) - energy) * (still ? 1 : Math.min(1, dt * 8.5));

    if (!still) {
      time += dt;
      // Normal continuous smooth ring rotation & faster joyful spin on hover
      orbit += dt * (0.95 + energy * 3.1);
      spin += dt * (0.42 + energy * 1.35);
    }

    const t = still ? 0 : time;
    const yaw = still ? 0 : Math.sin(t * 1.05) * 0.42 + energy * Math.sin(t * 4.2) * 0.18;
    const roll = still ? 0 : Math.sin(t * 0.88) * 0.068 + energy * Math.sin(t * 5.0) * 0.09;
    const bob = still
      ? 0
      : 0.065 * Math.sin(t * 2.15) +
        energy * 0.11 * Math.sin(t * 7.2) +
        excitement * 0.18 * Math.sin(excitement * Math.PI);

    const scl = Math.min(width, height) / 3.58;
    const cx = width * 0.5;
    const cy = height * 0.5 - bob * scl;
    const transform = (p) => rz(ry(p, yaw), roll);
    const project = (p) => {
      const n = transform(p);
      return [cx + n[0] * scl, cy - n[1] * scl, n[2]];
    };
    const ringPoint = (r, phi, h, tilt, bank) =>
      rz(rx([r * Math.cos(phi), r * Math.sin(phi), h], tilt), bank);

    const poly = (points, fill, stroke = 0.45) => {
      ctx.beginPath();
      ctx.moveTo(points[0][0], points[0][1]);
      for (let j = 1; j < points.length; j += 1) {
        ctx.lineTo(points[j][0], points[j][1]);
      }
      ctx.closePath();
      ctx.fillStyle = fill;
      ctx.fill();
      if (stroke) {
        ctx.strokeStyle = fill;
        ctx.lineWidth = stroke;
        ctx.stroke();
      }
    };

    ctx.clearRect(0, 0, width, height);

    // Subtle warm golden aura (always faint, brightens joyfully when excited)
    const auraAlpha = 0.06 + 0.18 * energy;
    const glow = ctx.createRadialGradient(cx, cy, scl * 0.72, cx, cy, scl * (1.58 + energy * 0.14));
    glow.addColorStop(0, 'rgba(240,200,90,0)');
    glow.addColorStop(0.45, `rgba(240,192,78,${auraAlpha})`);
    glow.addColorStop(1, 'rgba(240,192,78,0)');
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, width, height);

    // Extruded brushed-gold annular ring mesh in 3D space
    const gold = ctx.createLinearGradient(cx - scl * 1.4, cy - scl * 0.9, cx + scl * 1.4, cy + scl * 0.96);
    gold.addColorStop(0, '#fff2c2');
    gold.addColorStop(0.2, '#e8bc68');
    gold.addColorStop(0.47, '#996426');
    gold.addColorStop(0.72, '#d8a952');
    gold.addColorStop(1, '#775018');

    const goldTop = ctx.createLinearGradient(cx - scl * 0.98, cy - scl, cx + scl * 0.7, cy + scl * 0.97);
    goldTop.addColorStop(0, '#fff6d6');
    goldTop.addColorStop(0.22, '#f0cc84');
    goldTop.addColorStop(0.5, '#b07428');
    goldTop.addColorStop(0.75, '#f5cb72');
    goldTop.addColorStop(1, '#986323');

    const goldInner = ctx.createLinearGradient(cx - scl, cy - scl * 0.8, cx + scl, cy + scl * 0.8);
    goldInner.addColorStop(0, '#c49442');
    goldInner.addColorStop(0.46, '#5c3710');
    goldInner.addColorStop(0.77, '#c69748');
    goldInner.addColorStop(1, '#7c4b17');

    const faces = [];
    const segments = 76;
    const radii = [1.09, 1.41];
    const thickness = 0.074;
    const ringSpin = still ? 0 : spin;
    for (let i = 0; i < segments; i += 1) {
      const a = (i * TAU) / segments + ringSpin;
      const b = ((i + 1) * TAU) / segments + 0.001 + ringSpin;
      const v = (r, ang, h) => project(ringPoint(r, ang, h, -1.03, -0.4));
      const it0 = v(radii[0], a, thickness);
      const ot0 = v(radii[1], a, thickness);
      const it1 = v(radii[0], b, thickness);
      const ot1 = v(radii[1], b, thickness);
      const ib0 = v(radii[0], a, -thickness);
      const ob0 = v(radii[1], a, -thickness);
      const ib1 = v(radii[0], b, -thickness);
      const ob1 = v(radii[1], b, -thickness);
      for (const [pts, color] of [
        [[it0, ot0, ot1, it1], goldTop],
        [[ib0, ib1, ob1, ob0], gold],
        [[ot0, ob0, ob1, ot1], gold],
        [[it0, it1, ib1, ib0], goldInner],
      ]) {
        faces.push({ pts, color, z: pts.reduce((s, p) => s + p[2], 0) / 4 });
      }
    }
    faces.sort((a, b) => a.z - b.z);
    const drawMesh = (front) => {
      for (const f of faces) {
        if ((f.z >= 0) === front) poly(f.pts, f.color, 0.45);
      }
    };

    // Tilted 3D orbital ellipse with two glowing revolving gold beads
    const OP = (a) => project(ringPoint(1.53, a, 0, -0.63, -0.43));
    const orbitLine = ctx.createLinearGradient(cx - scl, cy - scl, cx + scl, cy + scl);
    orbitLine.addColorStop(0, '#fff2ba');
    orbitLine.addColorStop(0.48, '#b58030');
    orbitLine.addColorStop(1, '#ecc274');

    function drawBead(pos, r) {
      const radius = r * scl;
      const halo = ctx.createRadialGradient(pos[0], pos[1], radius * 0.3, pos[0], pos[1], radius * 2.5);
      halo.addColorStop(0, `rgba(255,214,110,${0.62 + 0.25 * energy})`);
      halo.addColorStop(1, 'rgba(255,190,70,0)');
      ctx.beginPath();
      ctx.arc(pos[0], pos[1], radius * 2.5, 0, TAU);
      ctx.fillStyle = halo;
      ctx.fill();

      const ball = ctx.createRadialGradient(
        pos[0] - radius * 0.4,
        pos[1] - radius * 0.45,
        radius * 0.08,
        pos[0],
        pos[1],
        radius
      );
      ball.addColorStop(0, '#fffbe0');
      ball.addColorStop(0.52, '#ffe092');
      ball.addColorStop(1, '#c08732');
      ctx.beginPath();
      ctx.arc(pos[0], pos[1], radius, 0, TAU);
      ctx.fillStyle = ball;
      ctx.fill();
    }

    function drawOrbit(front) {
      ctx.lineWidth = Math.max(0.7, scl * 0.022);
      ctx.strokeStyle = orbitLine;
      ctx.lineCap = 'round';
      ctx.beginPath();
      for (let j = 0; j < 112; j += 1) {
        const a = OP((j * TAU) / 112);
        const b = OP(((j + 1) * TAU) / 112);
        if ((a[2] + b[2] >= 0) === front) {
          ctx.moveTo(a[0], a[1]);
          ctx.lineTo(b[0], b[1]);
        }
      }
      ctx.stroke();

      for (const [ang, r] of [
        [still ? 2 : orbit, 0.086],
        [still ? 2 + Math.PI : orbit + Math.PI, 0.068],
      ]) {
        const p = OP(ang);
        if ((p[2] >= 0) === front) drawBead(p, r * (1 + energy * 0.16));
      }
    }

    drawOrbit(false);
    drawMesh(false);

    // Smooth glossy obsidian oblate face
    const bx = scl * Math.hypot(1.03 * Math.cos(yaw), 0.81 * Math.sin(yaw));
    const by = scl * 0.82;
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(-roll);
    ctx.beginPath();
    ctx.ellipse(0, 0, bx, by, 0, 0, TAU);

    const rim = ctx.createLinearGradient(-bx, -by, bx, by);
    rim.addColorStop(0, '#725c3d');
    rim.addColorStop(0.3, '#221d16');
    rim.addColorStop(0.63, '#5d472d');
    rim.addColorStop(1, '#c89b52');
    ctx.lineWidth = Math.max(0.55, scl * 0.029);
    ctx.strokeStyle = rim;

    const glass = ctx.createRadialGradient(-bx * 0.31, -by * 0.5, 0, bx * 0.1, by * 0.12, bx * 1.19);
    glass.addColorStop(0, '#3e382e');
    glass.addColorStop(0.33, '#1b1a16');
    glass.addColorStop(0.68, '#090908');
    glass.addColorStop(0.9, '#1b1811');
    glass.addColorStop(1, '#49351d');
    ctx.fillStyle = glass;
    ctx.fill();
    ctx.stroke();
    ctx.clip();

    // Soft glass reflection curve
    ctx.beginPath();
    ctx.moveTo(-bx * 0.58, -by * 0.6);
    ctx.bezierCurveTo(-bx * 0.33, -by * 0.91, bx * 0.17, -by * 0.92, bx * 0.48, -by * 0.61);
    ctx.bezierCurveTo(bx * 0.28, -by * 0.55, bx * 0.2, -by * 0.46, -bx * 0.04, -by * 0.56);
    ctx.bezierCurveTo(-bx * 0.18, -by * 0.61, -bx * 0.36, -by * 0.69, -bx * 0.58, -by * 0.6);
    const spec = ctx.createLinearGradient(0, -by * 0.93, 0, -by * 0.45);
    spec.addColorStop(0, 'rgba(252,246,226,0.36)');
    spec.addColorStop(1, 'rgba(252,246,226,0.02)');
    ctx.fillStyle = spec;
    ctx.fill();
    ctx.restore();

    // Joyful glowing eye curves mounted to the 3D ellipsoid with natural blink
    const phase = (t + 1.08) % 4.5;
    let blink = still ? 0 : 1 - smooth(0, 0.14, Math.abs(phase - 0.18));
    if (!still && Math.floor((t + 1.08) / 4.5) % 3 === 2) {
      blink = Math.max(blink, (1 - smooth(0, 0.11, Math.abs(phase - 0.58))) * 0.85);
    }
    const eyeSmileLift = 0.108 + 0.068 * energy;
    for (const center of [-0.34, 0.34]) {
      ctx.beginPath();
      for (let j = 0; j <= 20; j += 1) {
        const u = j / 20;
        const x = center + (u - 0.5) * (0.37 + 0.035 * energy);
        const y = 0.098 + eyeSmileLift * (1 - blink) * Math.sin(Math.PI * u);
        const z = 0.81 * Math.sqrt(Math.max(0.02, 1 - (x * x) / (1.03 * 1.03) - (y * y) / (0.82 * 0.82))) + 0.015;
        const p = project([x, y, z]);
        if (j === 0) ctx.moveTo(p[0], p[1]);
        else ctx.lineTo(p[0], p[1]);
      }
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.shadowColor = `rgba(255,180,55,${0.65 + 0.35 * energy})`;
      ctx.shadowBlur = scl * (0.11 + 0.11 * energy);
      ctx.strokeStyle = '#ffdb85';
      ctx.lineWidth = Math.max(1.3, scl * (0.072 - 0.041 * blink + 0.014 * energy));
      ctx.stroke();
      ctx.shadowBlur = 0;
      ctx.strokeStyle = '#fff0bc';
      ctx.lineWidth = Math.max(0.55, scl * (0.036 - 0.016 * blink));
      ctx.stroke();
    }

    drawMesh(true);
    drawOrbit(true);

    if (!ready) {
      ready = true;
      onReady?.(true);
    }
  }

  raf = requestAnimationFrame(draw);
  return () => {
    stopped = true;
    cancelAnimationFrame(raf);
    observer?.disconnect();
    if (resizeListener) window.removeEventListener('resize', resizeListener);
  };
}

function NexusFallback() {
  return (
    <svg viewBox="0 0 100 100" aria-hidden="true">
      <defs>
        <radialGradient id="bna-nexus-black" cx=".35" cy=".2">
          <stop stopColor="#3b3730" />
          <stop offset=".48" stopColor="#0d0d0c" />
          <stop offset="1" stopColor="#282116" />
        </radialGradient>
        <linearGradient id="bna-nexus-gold" x1="0" y1="0" x2="1" y2="1">
          <stop stopColor="#fff1ba" />
          <stop offset=".36" stopColor="#d7a352" />
          <stop offset="1" stopColor="#7b4b12" />
        </linearGradient>
      </defs>
      <g transform="rotate(-23 50 50)">
        <ellipse cx="50" cy="50" rx="43" ry="26" fill="none" stroke="#d5a64c" strokeWidth="1.3" />
        <ellipse cx="50" cy="50" rx="33" ry="38" fill="none" stroke="url(#bna-nexus-gold)" strokeWidth="10" />
        <ellipse cx="50" cy="50" rx="31" ry="27" fill="url(#bna-nexus-black)" stroke="#a67a3b" />
        <path
          d="M15 60 Q23 83 50 85 Q78 83 85 60"
          fill="none"
          stroke="url(#bna-nexus-gold)"
          strokeWidth="9"
          strokeLinecap="round"
        />
        <circle cx="9" cy="44" r="3" fill="#ffe7a2" />
        <circle cx="91" cy="56" r="2.5" fill="#ffe7a2" />
      </g>
      <path
        d="M31 50 Q39 38 46 50 M54 50 Q61 38 69 50"
        fill="none"
        stroke="#ffd77f"
        strokeWidth="5"
        strokeLinecap="round"
      />
    </svg>
  );
}

export function NexusAvatar({
  excitement,
  isExcited = false,
  className = '',
  size = 64,
}) {
  const canvasRef = useRef(null);
  const excitedRef = useRef(isExcited);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    excitedRef.current = isExcited;
  }, [isExcited]);

  useEffect(() => {
    const clean = mountNexusCanvas(
      canvasRef.current,
      () => Boolean(excitement?.current || excitedRef.current),
      setReady
    );
    return clean;
  }, [excitement]);

  return (
    <span
      className={`bna-nexus-mascot ${className}`}
      style={{ width: size, height: size }}
      aria-hidden="true"
    >
      {!ready && <NexusFallback />}
      <canvas ref={canvasRef} style={{ opacity: ready ? 1 : 0 }} />
    </span>
  );
}

export default function BnaNexusLauncher({
  onClick,
  isOpen = false,
  subtitle = 'Ask BNA',
  controlsId,
}) {
  const excitement = useRef(false);
  const [hovered, setHovered] = useState(false);

  const excite = () => {
    excitement.current = true;
    setHovered(true);
  };
  const relax = () => {
    excitement.current = false;
    setHovered(false);
  };

  return (
    <button
      type="button"
      className={`bna-nexus-launcher ${isOpen ? 'is-open' : ''} ${hovered ? 'is-excited' : ''}`}
      onClick={onClick}
      onPointerEnter={excite}
      onPointerLeave={relax}
      onFocus={excite}
      onBlur={relax}
      aria-expanded={isOpen}
      aria-haspopup="dialog"
      aria-controls={controlsId}
      aria-label={isOpen ? 'Close BNA AI' : 'Open BNA AI'}
    >
      <span className="bna-nexus-launcher-glow" aria-hidden="true" />
      <span className="bna-nexus-fly-wrap" aria-hidden="true">
        <NexusAvatar excitement={excitement} isExcited={isOpen} size={62} />
      </span>
      <span className="bna-nexus-divider" aria-hidden="true" />
      <span className="bna-nexus-copy">
        <span className="bna-nexus-title">BNA AI</span>
        <span className="bna-nexus-subtitle" title={subtitle}>{subtitle}</span>
      </span>
    </button>
  );
}
