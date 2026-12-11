/* Site-wide field-manual background: silk-smooth interactive topographic /
   oscilloscope contour lines with frame-rate-independent inertia, smooth
   elastic cursor parting, traveling telemetry pulses, and eased click ripples. */
const reduce = matchMedia('(prefers-reduced-motion: reduce)');

const tones: Record<string, [number, number, number]> = {
  top: [162, 56, 24],     // burnt-orange (#a23818)
  work: [162, 56, 24],
  about: [134, 54, 28],   // terracotta
  skills: [39, 52, 43],   // dark forest (#27342b)
  contact: [148, 72, 26], // warm rust
};
const blueprintTone: [number, number, number] = [108, 229, 255]; // cyan (#6ce5ff)
const blueprintInk: [number, number, number] = [165, 216, 243];  // light drafting blue
const paperInk: [number, number, number] = [23, 26, 23];         // charcoal (#171a17)

const element = document.querySelector<HTMLCanvasElement>('[data-ambient-network]');
const nctx = element?.getContext('2d');

if (element && nctx) {
  const canvas = element;
  let w = 0, h = 0, dpr = 1;
  const pointer = { x: -999, y: -999, tx: -999, ty: -999, active: false, strength: 0 };
  const tint = [...tones.top] as [number, number, number];
  const ink = [...paperInk] as [number, number, number];
  let scrollRaw = scrollY0();
  let scrollSmooth = scrollRaw;
  let velocity = 0;
  let last = performance.now();
  let raf = 0;

  type Burst = { x: number; y: number; age: number };
  const bursts: Burst[] = [];

  type Pulse = { line: number; u: number; speed: number; dir: number };
  let pulses: Pulse[] = [];

  function scrollY0() { return window.scrollY || 0; }
  function lineCount() { return w < 640 ? 9 : 13; }

  function resize() {
    w = innerWidth; h = innerHeight; dpr = Math.min(devicePixelRatio || 1, 1.5);
    canvas.width = Math.floor(w * dpr); canvas.height = Math.floor(h * dpr);
    const total = lineCount();
    pulses = Array.from({ length: Math.min(8, Math.ceil(total * .6)) }, (_, i) => ({
      line: (i * 2) % total,
      u: (i / 8) % 1,
      speed: .038 + (i % 3) * .014,
      dir: i % 2 === 0 ? 1 : -1,
    }));
    if (reduce.matches) frame(performance.now(), true);
  }

  const rgba = (c: number[], a: number) => `rgba(${c[0] | 0},${c[1] | 0},${c[2] | 0},${a.toFixed(3)})`;
  const damp = (dt: number, tau: number) => 1 - Math.exp(-dt / tau);
  const easeOut = (x: number) => 1 - Math.pow(1 - x, 2.4);

  function sampleY(x: number, baseY: number, lineIdx: number, t: number, scrollShift: number, vel: number) {
    const nx = x / Math.max(1, w);
    const primary = Math.sin(nx * Math.PI * 2.2 + t * .62 + lineIdx * .55 + scrollShift) * 20;
    const harmonic = Math.cos(nx * Math.PI * 4.4 - t * .42 + lineIdx * 1.05) * 7.5;
    const ridge = Math.sin(nx * Math.PI * 1.1 + t * .24 - lineIdx * .3) * 14;
    const shear = Math.max(-24, Math.min(24, vel * .5)) * Math.sin(nx * Math.PI + lineIdx * .38);

    let y = baseY + primary + harmonic + ridge + shear;
    let focus = 0;

    // Smooth elastic cursor parting with eased entry/exit strength.
    if (pointer.strength > .003) {
      const dx = x - pointer.x;
      const dy = y - pointer.y;
      const dist = Math.hypot(dx, dy);
      const radius = 300;
      if (dist < radius) {
        const u = Math.cos((dist / radius) * Math.PI * .5);
        const smoothFalloff = u * u * (3 - 2 * u); // smoothstep-like C1 curve
        const push = smoothFalloff * pointer.strength;
        y += Math.tanh(dy / 48) * push * 64;
        focus = Math.max(focus, push);
      }
    }

    // Eased radial click wavefront rippling smoothly through every contour line.
    for (const b of bursts) {
      const dx = x - b.x;
      const dy = y - b.y;
      const dist = Math.hypot(dx, dy);
      const front = 28 + easeOut(b.age) * 640;
      const band = Math.abs(dist - front);
      if (band < 90) {
        const u = Math.cos((band / 90) * Math.PI * .5);
        const fade = Math.pow(1 - b.age, 1.35);
        const wave = u * u * fade;
        y += Math.tanh(dy / 42) * wave * 36;
        focus = Math.max(focus, wave * .95);
      }
    }

    return { y, focus };
  }

  function strokeSmoothRun(c: CanvasRenderingContext2D, pts: { x: number; y: number }[]) {
    if (pts.length < 2) return;
    c.moveTo(pts[0].x, pts[0].y);
    for (let k = 1; k < pts.length - 1; k++) {
      const midX = (pts[k].x + pts[k + 1].x) * .5;
      const midY = (pts[k].y + pts[k + 1].y) * .5;
      c.quadraticCurveTo(pts[k].x, pts[k].y, midX, midY);
    }
    const lastPt = pts[pts.length - 1];
    c.lineTo(lastPt.x, lastPt.y);
  }

  function draw(dt: number, now: number, staticFrame: boolean) {
    const c = nctx!;
    c.setTransform(dpr, 0, 0, dpr, 0, 0);
    c.clearRect(0, 0, w, h);

    const t = staticFrame ? 0 : now * .001;
    const scrollShift = scrollSmooth * .0015;
    const total = lineCount();
    const stepX = w < 640 ? 18 : 16;
    const cols = Math.ceil(w / stepX) + 1;
    const padY = h * .07;
    const spanY = h - padY * 2;

    // Subtle vertical architectural meridians
    const meridians = w < 640 ? 4 : 7;
    c.lineWidth = 1;
    c.strokeStyle = rgba(ink, .065);
    c.beginPath();
    for (let m = 1; m < meridians; m++) {
      const mx = Math.round((w / meridians) * m) + .5;
      c.moveTo(mx, 0);
      c.lineTo(mx, h);
    }
    c.stroke();

    c.lineCap = 'round';
    c.lineJoin = 'round';

    // Continuous smooth topographic contour curves
    for (let i = 0; i < total; i++) {
      const baseY = padY + (spanY / Math.max(1, total - 1)) * i;
      const isAccentLine = i % 3 === 1;
      const pts: { x: number; y: number; focus: number }[] = [];

      for (let col = 0; col <= cols; col++) {
        const x = col * stepX;
        const { y, focus } = sampleY(x, baseY, i, t, scrollShift, velocity);
        pts.push({ x, y, focus });
      }

      // Base contour spline
      c.beginPath();
      strokeSmoothRun(c, pts);
      c.lineWidth = isAccentLine ? 1.45 : 1.15;
      c.strokeStyle = isAccentLine ? rgba(tint, .34) : rgba(ink, .2);
      c.stroke();

      // Smoothly splined active highlight segments
      c.lineWidth = 2.0;
      c.strokeStyle = rgba(tint, .72);
      c.beginPath();
      let run: { x: number; y: number }[] = [];
      for (let k = 0; k < pts.length; k++) {
        const pt = pts[k];
        if (pt.focus > .12) {
          run.push(pt);
        } else if (run.length) {
          strokeSmoothRun(c, run);
          run = [];
        }
      }
      if (run.length) strokeSmoothRun(c, run);
      c.stroke();

      // Survey ticks along displaced arc
      c.lineWidth = 1.1;
      c.strokeStyle = rgba(tint, .5);
      c.beginPath();
      for (let k = 1; k < pts.length - 1; k += 3) {
        const pt = pts[k];
        if (pt.focus > .32) {
          const tick = 3 + pt.focus * 4.8;
          c.moveTo(pt.x, pt.y - tick);
          c.lineTo(pt.x, pt.y + tick);
        }
      }
      c.stroke();
    }

    // Traveling telemetry pulses gliding smoothly along the contours
    if (!staticFrame) {
      for (const p of pulses) {
        p.u += p.speed * p.dir * (dt / 1000);
        if (p.u > 1.05) p.u = -.05;
        if (p.u < -.05) p.u = 1.05;

        const baseY = padY + (spanY / Math.max(1, total - 1)) * p.line;
        const px = p.u * w;
        const tailPts: { x: number; y: number }[] = [];
        for (let s = 0; s <= 8; s++) {
          const tx = px - p.dir * s * 10;
          const tp = sampleY(tx, baseY, p.line, t, scrollShift, velocity);
          tailPts.push({ x: tx, y: tp.y });
        }

        c.beginPath();
        strokeSmoothRun(c, tailPts);
        c.lineWidth = 2.1;
        c.strokeStyle = rgba(tint, .65);
        c.stroke();

        const head = tailPts[0];
        c.fillStyle = rgba(tint, .9);
        c.beginPath();
        c.arc(head.x, head.y, 2.8, 0, 7);
        c.fill();

        c.strokeStyle = rgba(ink, .52);
        c.lineWidth = 1.1;
        c.beginPath();
        c.arc(head.x, head.y, 6, 0, 7);
        c.stroke();
      }
    }

    // Eased click drafting rings
    for (const b of bursts) {
      const r = 28 + easeOut(b.age) * 640;
      const alpha = Math.max(0, Math.pow(1 - b.age, 1.4) * .62);
      c.strokeStyle = rgba(tint, alpha);
      c.lineWidth = 1.35;
      c.setLineDash([6, 6]);
      c.beginPath();
      c.arc(b.x, b.y, r, 0, 7);
      c.stroke();
      c.setLineDash([]);
    }

    // Softly fading pointer drafting reticle
    if (pointer.strength > .02 && !staticFrame) {
      const { x, y } = pointer;
      const r = 14;
      const arm = 5;
      c.strokeStyle = rgba(tint, .6 * pointer.strength);
      c.lineWidth = 1.25;
      c.beginPath();
      c.moveTo(x - r, y - r + arm); c.lineTo(x - r, y - r); c.lineTo(x - r + arm, y - r);
      c.moveTo(x + r - arm, y - r); c.lineTo(x + r, y - r); c.lineTo(x + r, y - r + arm);
      c.moveTo(x + r, y + r - arm); c.lineTo(x + r, y + r); c.lineTo(x + r - arm, y + r);
      c.moveTo(x - r + arm, y + r); c.lineTo(x - r, y + r); c.lineTo(x - r, y + r - arm);
      c.stroke();
    }
  }

  function frame(now: number, once = false) {
    const dt = Math.min(48, Math.max(1, now - last)); last = now;
    const sy = scrollY0();
    const instVel = ((sy - scrollRaw) / dt) * 16;
    scrollRaw = sy;

    // Frame-rate-independent exponential damping for liquid-smooth motion.
    scrollSmooth += (sy - scrollSmooth) * damp(dt, 110);
    velocity += (instVel - velocity) * damp(dt, 140);
    if (Math.abs(velocity) < .005 && Math.abs(instVel) === 0) velocity = 0;

    const isBlueprint = document.documentElement.getAttribute('data-theme') === 'blueprint';
    const section = document.body.dataset.activeSection || 'top';
    const target = isBlueprint ? blueprintTone : (tones[section] || tones.top);
    const targetInk = isBlueprint ? blueprintInk : paperInk;
    const tintStep = damp(dt, 280);
    for (let i = 0; i < 3; i++) {
      tint[i] += (target[i] - tint[i]) * tintStep;
      ink[i] += (targetInk[i] - ink[i]) * tintStep;
    }

    const ptrStep = damp(dt, 85);
    pointer.x += (pointer.tx - pointer.x) * ptrStep;
    pointer.y += (pointer.ty - pointer.y) * ptrStep;
    const targetStrength = pointer.active ? 1 : 0;
    pointer.strength += (targetStrength - pointer.strength) * damp(dt, 180);
    if (pointer.strength < .002 && !pointer.active) pointer.strength = 0;

    for (const b of bursts) b.age += dt / 1250;
    while (bursts.length && bursts[0].age >= 1) bursts.shift();

    draw(dt, now, once);
    if (!once && !reduce.matches && !document.hidden) raf = requestAnimationFrame(frame);
  }

  function start() {
    cancelAnimationFrame(raf);
    if (reduce.matches) { frame(performance.now(), true); return; }
    last = performance.now();
    raf = requestAnimationFrame(frame);
  }

  addEventListener('resize', resize, { passive: true });
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) cancelAnimationFrame(raf);
    else start();
  });
  reduce.addEventListener('change', start);
  addEventListener('pointermove', (e) => {
    if (e.pointerType !== 'mouse') return;
    if (!pointer.active && pointer.strength < .05) { pointer.x = e.clientX; pointer.y = e.clientY; }
    pointer.tx = e.clientX; pointer.ty = e.clientY; pointer.active = true;
  }, { passive: true });
  document.documentElement.addEventListener('pointerleave', () => { pointer.active = false; });
  addEventListener('pointerdown', (e) => {
    if (reduce.matches) return;
    bursts.push({ x: e.clientX, y: e.clientY, age: 0 });
    if (bursts.length > 4) bursts.shift();
  }, { passive: true });
  addEventListener('twistedvis:wave-storm', () => {
    if (reduce.matches) return;
    const spots: [number, number][] = [
      [w * .5, h * .5],
      [w * .22, h * .3],
      [w * .78, h * .35],
      [w * .3, h * .72],
      [w * .72, h * .7],
    ];
    spots.forEach(([bx, by], idx) => {
      window.setTimeout(() => {
        bursts.push({ x: bx, y: by, age: 0 });
        if (bursts.length > 6) bursts.shift();
      }, idx * 140);
    });
  });

  resize();
  start();
}
