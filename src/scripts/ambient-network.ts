/* Site-wide field-manual background: high-FPS interactive topographic contour
   lines with warm elevation bands (so frosted glass visibly refracts in light
   mode), frame-rate-independent inertia, elastic cursor parting, and pulses. */
const reduce = matchMedia('(prefers-reduced-motion: reduce)');

const tones: Record<string, [number, number, number]> = {
  top: [162, 56, 24],     // burnt-orange (#a23818)
  work: [162, 56, 24],
  about: [134, 54, 28],   // terracotta
  skills: [39, 52, 43],   // dark forest (#27342b)
  contact: [148, 72, 26], // warm rust
};
const blueprintTone: [number, number, number] = [92, 225, 255];
const blueprintInk: [number, number, number] = [165, 216, 243];
const paperInk: [number, number, number] = [23, 26, 23];

const element = document.querySelector<HTMLCanvasElement>('[data-ambient-network]');
const nctx = element?.getContext('2d');

if (element && nctx) {
  const canvas = element;
  let w = 0, h = 0, cols = 0, stepX = 28;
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

  // Pre-allocated flat typed buffers (zero per-frame object allocation)
  let ys = new Float32Array(0);
  let prevYs = new Float32Array(0);
  let foci = new Float32Array(0);

  function scrollY0() { return window.scrollY || 0; }
  function lineCount() { return w < 640 ? 9 : 12; }

  function resize() {
    w = innerWidth;
    h = innerHeight;
    // Cap at 1x backing resolution for fast 60fps compositing behind frosted glass
    canvas.width = w;
    canvas.height = h;
    stepX = w < 640 ? 30 : 28;
    cols = Math.ceil(w / stepX) + 1;
    ys = new Float32Array(cols + 1);
    prevYs = new Float32Array(cols + 1);
    foci = new Float32Array(cols + 1);

    const total = lineCount();
    pulses = Array.from({ length: Math.min(7, Math.ceil(total * .55)) }, (_, i) => ({
      line: (i * 2) % total,
      u: (i / 7) % 1,
      speed: .038 + (i % 3) * .014,
      dir: i % 2 === 0 ? 1 : -1,
    }));
    if (reduce.matches) frame(performance.now(), true);
  }

  const rgba = (c: number[], a: number) => `rgba(${c[0] | 0},${c[1] | 0},${c[2] | 0},${a.toFixed(3)})`;
  const damp = (dt: number, tau: number) => 1 - Math.exp(-dt / tau);
  const easeOut = (x: number) => 1 - Math.pow(1 - x, 2.4);

  function samplePoint(x: number, baseY: number, lineIdx: number, t: number, scrollShift: number, vel: number, out: [number, number]) {
    const nx = x / Math.max(1, w);
    const primary = Math.sin(nx * 6.91 + t * .62 + lineIdx * .55 + scrollShift) * 20;
    const harmonic = Math.cos(nx * 13.82 - t * .42 + lineIdx * 1.05) * 7.5;
    const ridge = Math.sin(nx * 3.45 + t * .24 - lineIdx * .3) * 14;
    const shear = Math.max(-24, Math.min(24, vel * .5)) * Math.sin(nx * 3.1416 + lineIdx * .38);

    let y = baseY + primary + harmonic + ridge + shear;
    let focus = 0;

    if (pointer.strength > .003) {
      const dx = x - pointer.x;
      const dy = y - pointer.y;
      const d2 = dx * dx + dy * dy;
      if (d2 < 90000) {
        const u = Math.cos((Math.sqrt(d2) / 300) * 1.5708);
        const push = u * u * (3 - 2 * u) * pointer.strength;
        y += Math.tanh(dy / 48) * push * 64;
        focus = push;
      }
    }

    for (let bi = 0; bi < bursts.length; bi++) {
      const b = bursts[bi];
      const dx = x - b.x;
      const dy = y - b.y;
      const dist = Math.hypot(dx, dy);
      const front = 28 + easeOut(b.age) * 640;
      const band = Math.abs(dist - front);
      if (band < 90) {
        const u = Math.cos((band / 90) * 1.5708);
        const wave = u * u * Math.pow(1 - b.age, 1.35);
        y += Math.tanh(dy / 42) * wave * 36;
        if (wave * .95 > focus) focus = wave * .95;
      }
    }

    out[0] = y;
    out[1] = focus;
  }

  function traceLine(c: CanvasRenderingContext2D, arr: Float32Array, count: number) {
    c.moveTo(0, arr[0]);
    for (let k = 1; k < count - 1; k++) {
      const x = k * stepX;
      c.quadraticCurveTo(x, arr[k], x + stepX * .5, (arr[k] + arr[k + 1]) * .5);
    }
    c.lineTo((count - 1) * stepX, arr[count - 1]);
  }

  const tmp: [number, number] = [0, 0];

  function draw(dt: number, now: number, staticFrame: boolean) {
    const c = nctx!;
    c.clearRect(0, 0, w, h);

    const t = staticFrame ? 0 : now * .001;
    const scrollShift = scrollSmooth * .0015;
    const total = lineCount();
    const count = cols + 1;
    const padY = h * .06;
    const spanY = h - padY * 2;
    const isBlueprint = document.documentElement.getAttribute('data-theme') === 'blueprint';

    // Subtle architectural vertical meridians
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

    for (let i = 0; i < total; i++) {
      const baseY = padY + (spanY / Math.max(1, total - 1)) * i;
      const isAccentLine = i % 3 === 1;

      for (let col = 0; col < count; col++) {
        samplePoint(col * stepX, baseY, i, t, scrollShift, velocity, tmp);
        ys[col] = tmp[0];
        foci[col] = tmp[1];
      }

      // Soft topographic elevation bands between selected contour pairs so light-mode frosted glass visibly refracts
      if (i > 0 && i % 3 === 2) {
        c.beginPath();
        traceLine(c, prevYs, count);
        c.lineTo((count - 1) * stepX, ys[count - 1]);
        for (let k = count - 2; k >= 1; k--) {
          const x = k * stepX;
          c.quadraticCurveTo(x, ys[k], x - stepX * .5, (ys[k] + ys[k - 1]) * .5);
        }
        c.lineTo(0, ys[0]);
        c.closePath();
        c.fillStyle = isBlueprint ? rgba(tint, .065) : rgba(tint, .075);
        c.fill();
      }

      // Base contour curve
      c.beginPath();
      traceLine(c, ys, count);
      c.lineWidth = isAccentLine ? 1.75 : 1.2;
      c.strokeStyle = isAccentLine ? rgba(tint, .42) : rgba(ink, .22);
      c.stroke();

      // Highlighted active arc where cursor/click bends the contour
      if (pointer.strength > .02 || bursts.length > 0) {
        c.lineWidth = 2.2;
        c.strokeStyle = rgba(tint, .76);
        c.beginPath();
        let inRun = false;
        for (let k = 0; k < count; k++) {
          if (foci[k] > .12) {
            const x = k * stepX;
            if (!inRun) { c.moveTo(x, ys[k]); inRun = true; }
            else { c.lineTo(x, ys[k]); }
          } else {
            inRun = false;
          }
        }
        c.stroke();

        // Survey ticks along displaced arc
        c.lineWidth = 1.15;
        c.strokeStyle = rgba(tint, .55);
        c.beginPath();
        for (let k = 1; k < count - 1; k += 2) {
          if (foci[k] > .32) {
            const x = k * stepX;
            const tick = 3 + foci[k] * 4.8;
            c.moveTo(x, ys[k] - tick);
            c.lineTo(x, ys[k] + tick);
          }
        }
        c.stroke();
      }

      prevYs.set(ys);
    }

    // Traveling telemetry pulses gliding along the contours
    if (!staticFrame) {
      for (const p of pulses) {
        p.u += p.speed * p.dir * (dt / 1000);
        if (p.u > 1.05) p.u = -.05;
        if (p.u < -.05) p.u = 1.05;

        const baseY = padY + (spanY / Math.max(1, total - 1)) * p.line;
        const px = p.u * w;
        samplePoint(px, baseY, p.line, t, scrollShift, velocity, tmp);
        const headY = tmp[0];

        c.beginPath();
        c.moveTo(px, headY);
        for (let s = 1; s <= 6; s++) {
          const tx = px - p.dir * s * 13;
          samplePoint(tx, baseY, p.line, t, scrollShift, velocity, tmp);
          c.lineTo(tx, tmp[0]);
        }
        c.lineWidth = 2.2;
        c.strokeStyle = rgba(tint, .68);
        c.stroke();

        c.fillStyle = rgba(tint, .92);
        c.beginPath();
        c.arc(px, headY, 3, 0, 7);
        c.fill();

        c.strokeStyle = rgba(ink, .55);
        c.lineWidth = 1.1;
        c.beginPath();
        c.arc(px, headY, 6.2, 0, 7);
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
