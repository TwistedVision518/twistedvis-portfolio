/* Site-wide field-manual background: continuous interactive topographic /
   oscilloscope contour lines that flow smoothly, bend around the cursor,
   carry traveling telemetry pulses, and ripple on click. Matte ink on paper. */
const reduce = matchMedia('(prefers-reduced-motion: reduce)');

const tones: Record<string, [number, number, number]> = {
  top: [162, 56, 24],     // burnt-orange (#a23818)
  work: [162, 56, 24],
  about: [134, 54, 28],   // terracotta
  skills: [39, 52, 43],   // dark forest (#27342b)
  contact: [148, 72, 26], // warm rust
};
const ink: [number, number, number] = [23, 26, 23]; // charcoal (#171a17)

const element = document.querySelector<HTMLCanvasElement>('[data-ambient-network]');
const nctx = element?.getContext('2d');

if (element && nctx) {
  const canvas = element;
  let w = 0, h = 0, dpr = 1;
  const pointer = { x: -999, y: -999, tx: -999, ty: -999, active: false };
  const tint = [...tones.top] as [number, number, number];
  let scrollY = scrollY0();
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
      speed: .045 + (i % 3) * .018,
      dir: i % 2 === 0 ? 1 : -1,
    }));
    if (reduce.matches) frame(performance.now(), true);
  }

  const rgba = (c: number[], a: number) => `rgba(${c[0] | 0},${c[1] | 0},${c[2] | 0},${a.toFixed(3)})`;

  function sampleY(x: number, baseY: number, lineIdx: number, t: number, scrollShift: number, vel: number) {
    const nx = x / Math.max(1, w);
    const primary = Math.sin(nx * Math.PI * 2.4 + t * .75 + lineIdx * .58 + scrollShift) * 20;
    const harmonic = Math.cos(nx * Math.PI * 5.1 - t * .52 + lineIdx * 1.15) * 8.5;
    const ridge = Math.sin(nx * Math.PI * 1.2 + t * .28 - lineIdx * .32) * 14;
    const shear = Math.max(-22, Math.min(22, vel * .45)) * Math.sin(nx * Math.PI + lineIdx * .4);

    let y = baseY + primary + harmonic + ridge + shear;
    let focus = 0;

    // Magnetic cursor displacement: smoothly parts contour lines around pointer.
    if (pointer.active) {
      const dx = x - pointer.x;
      const dy = y - pointer.y;
      const dist = Math.hypot(dx, dy);
      const radius = 270;
      if (dist < radius) {
        const pull = Math.cos((dist / radius) * Math.PI * .5);
        const push = pull * pull;
        y += Math.tanh(dy / 38) * push * 62;
        focus = Math.max(focus, push);
      }
    }

    // Radial click wavefront physically ripples through every contour line.
    for (const b of bursts) {
      const dx = x - b.x;
      const dy = y - b.y;
      const dist = Math.hypot(dx, dy);
      const front = 28 + b.age * 620;
      const band = Math.abs(dist - front);
      if (band < 75) {
        const wave = Math.cos((band / 75) * Math.PI * .5) * (1 - b.age);
        y += Math.tanh(dy / 34) * wave * 34;
        focus = Math.max(focus, wave * .95);
      }
    }

    return { y, focus };
  }

  function draw(dt: number, now: number, staticFrame: boolean) {
    const c = nctx!;
    c.setTransform(dpr, 0, 0, dpr, 0, 0);
    c.clearRect(0, 0, w, h);

    const t = staticFrame ? 0 : now * .001;
    const scrollShift = scrollY * .0016;
    const total = lineCount();
    const stepX = w < 640 ? 22 : 26;
    const cols = Math.ceil(w / stepX) + 1;
    const padY = h * .07;
    const spanY = h - padY * 2;

    // Subtle vertical drafting meridian lines (architectural reference grid)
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

    // Draw continuous flowing topographic contour lines
    for (let i = 0; i < total; i++) {
      const baseY = padY + (spanY / Math.max(1, total - 1)) * i;
      const isAccentLine = i % 3 === 1;
      const pts: { x: number; y: number; focus: number }[] = [];

      for (let col = 0; col <= cols; col++) {
        const x = col * stepX;
        const { y, focus } = sampleY(x, baseY, i, t, scrollShift, velocity);
        pts.push({ x, y, focus });
      }

      // Base continuous contour curve
      c.beginPath();
      c.moveTo(pts[0].x, pts[0].y);
      for (let k = 1; k < pts.length - 1; k++) {
        const midX = (pts[k].x + pts[k + 1].x) * .5;
        const midY = (pts[k].y + pts[k + 1].y) * .5;
        c.quadraticCurveTo(pts[k].x, pts[k].y, midX, midY);
      }
      const lastPt = pts[pts.length - 1];
      c.lineTo(lastPt.x, lastPt.y);

      c.lineWidth = isAccentLine ? 1.45 : 1.15;
      c.strokeStyle = isAccentLine ? rgba(tint, .34) : rgba(ink, .2);
      c.stroke();

      // Highlighted active arc where cursor or click wavefront bends the contour
      let drawingHot = false;
      c.lineWidth = 2.05;
      c.strokeStyle = rgba(tint, .72);
      c.beginPath();
      for (let k = 0; k < pts.length; k++) {
        const pt = pts[k];
        if (pt.focus > .14) {
          if (!drawingHot) { c.moveTo(pt.x, pt.y); drawingHot = true; }
          else { c.lineTo(pt.x, pt.y); }
        } else {
          drawingHot = false;
        }
      }
      c.stroke();

      // Survey tick marks along displaced segments
      c.lineWidth = 1.15;
      c.strokeStyle = rgba(tint, .55);
      c.beginPath();
      for (let k = 1; k < pts.length - 1; k += 2) {
        const pt = pts[k];
        if (pt.focus > .32) {
          const tick = 3.5 + pt.focus * 5;
          c.moveTo(pt.x, pt.y - tick);
          c.lineTo(pt.x, pt.y + tick);
        }
      }
      c.stroke();
    }

    // Traveling telemetry signal pulses riding along the contour lines
    if (!staticFrame) {
      for (const p of pulses) {
        p.u += p.speed * p.dir * (dt / 1000);
        if (p.u > 1.04) p.u = -.04;
        if (p.u < -.04) p.u = 1.04;

        const baseY = padY + (spanY / Math.max(1, total - 1)) * p.line;
        const px = p.u * w;
        const head = sampleY(px, baseY, p.line, t, scrollShift, velocity);

        // Tapered ink tail following the contour curve
        c.beginPath();
        c.moveTo(px, head.y);
        for (let s = 1; s <= 6; s++) {
          const tx = px - p.dir * s * 14;
          const tp = sampleY(tx, baseY, p.line, t, scrollShift, velocity);
          c.lineTo(tx, tp.y);
        }
        c.lineWidth = 2.2;
        c.strokeStyle = rgba(tint, .65);
        c.stroke();

        // Crisp square/circle signal node
        c.fillStyle = rgba(tint, .9);
        c.beginPath();
        c.arc(px, head.y, 2.8, 0, 7);
        c.fill();

        c.strokeStyle = rgba(ink, .55);
        c.lineWidth = 1.1;
        c.beginPath();
        c.arc(px, head.y, 6, 0, 7);
        c.stroke();
      }
    }

    // Click drafting rings
    for (const b of bursts) {
      const r = 28 + b.age * 620;
      const alpha = Math.max(0, (1 - b.age) * .65);
      c.strokeStyle = rgba(tint, alpha);
      c.lineWidth = 1.4;
      c.setLineDash([6, 6]);
      c.beginPath();
      c.arc(b.x, b.y, r, 0, 7);
      c.stroke();
      c.setLineDash([]);
    }

    // Pointer drafting crosshair reticle
    if (pointer.active && !staticFrame) {
      const { x, y } = pointer;
      const r = 14;
      const arm = 5;
      c.strokeStyle = rgba(tint, .62);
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
    const dt = Math.min(48, now - last); last = now;
    const sy = scrollY0();
    velocity += ((sy - scrollY) / Math.max(dt, 1) * 16 - velocity) * .18;
    scrollY = sy;

    const section = document.body.dataset.activeSection || 'top';
    const target = tones[section] || tones.top;
    for (let i = 0; i < 3; i++) tint[i] += (target[i] - tint[i]) * .05;

    pointer.x += (pointer.tx - pointer.x) * .22;
    pointer.y += (pointer.ty - pointer.y) * .22;
    for (const b of bursts) b.age += dt / 1100;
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
    if (!pointer.active) { pointer.x = e.clientX; pointer.y = e.clientY; }
    pointer.tx = e.clientX; pointer.ty = e.clientY; pointer.active = true;
  }, { passive: true });
  document.documentElement.addEventListener('pointerleave', () => { pointer.active = false; });
  addEventListener('pointerdown', (e) => {
    if (reduce.matches) return;
    bursts.push({ x: e.clientX, y: e.clientY, age: 0 });
    if (bursts.length > 4) bursts.shift();
  }, { passive: true });

  resize();
  start();
}
