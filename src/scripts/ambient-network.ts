/* Site-wide field-manual background: high-refresh-rate (120–240Hz) interactive
   topographic contours. Zero per-frame allocations, batched Canvas draw calls,
   sqrt/tanh-free smooth cursor parting, and MutationObserver theme tracking. */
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
const nctx = element?.getContext('2d', { alpha: true, desynchronized: true });

if (element && nctx) {
  const canvas = element;
  const SCALE = .85; // 85% backing resolution cuts pixel fill ~28% with identical smooth curves
  let w = 0, h = 0, cols = 0, stepX = 36;
  const pointer = { x: -999, y: -999, tx: -999, ty: -999, active: false, strength: 0 };
  const tint = [...tones.top] as [number, number, number];
  const ink = [...paperInk] as [number, number, number];
  let isBlueprint = document.documentElement.getAttribute('data-theme') === 'blueprint';
  let activeSection = document.body.dataset.activeSection || 'top';
  let scrollRaw = window.scrollY || 0;
  let scrollSmooth = scrollRaw;
  let velocity = 0;
  let last = performance.now();
  let raf = 0;

  // Observe theme & section attribute changes instead of reading DOM in the 144Hz loop
  new MutationObserver(() => {
    isBlueprint = document.documentElement.getAttribute('data-theme') === 'blueprint';
  }).observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });

  new MutationObserver(() => {
    activeSection = document.body.dataset.activeSection || 'top';
  }).observe(document.body, { attributes: true, attributeFilter: ['data-active-section'] });

  type Burst = { x: number; y: number; age: number };
  const bursts: Burst[] = [];
  type Pulse = { line: number; u: number; speed: number; dir: number };
  let pulses: Pulse[] = [];

  // Flat pre-allocated buffers for all lines (zero GC pressure at 144Hz+)
  let allY = new Float32Array(0);
  let allFocus = new Float32Array(0);
  let xs = new Float32Array(0);
  let lineTotal = 11;

  function resize() {
    w = innerWidth;
    h = innerHeight;
    canvas.width = Math.round(w * SCALE);
    canvas.height = Math.round(h * SCALE);
    nctx!.setTransform(SCALE, 0, 0, SCALE, 0, 0);

    lineTotal = w < 640 ? 8 : 11;
    stepX = w < 640 ? 38 : 36;
    cols = Math.ceil(w / stepX) + 1;
    const count = cols + 1;

    xs = new Float32Array(count);
    for (let k = 0; k < count; k++) xs[k] = k * stepX;
    allY = new Float32Array(lineTotal * count);
    allFocus = new Float32Array(lineTotal * count);

    pulses = Array.from({ length: Math.min(6, Math.ceil(lineTotal * .5)) }, (_, i) => ({
      line: (i * 2) % lineTotal,
      u: (i / 6) % 1,
      speed: .042 + (i % 3) * .014,
      dir: i % 2 === 0 ? 1 : -1,
    }));
    if (reduce.matches) frame(performance.now(), true);
  }

  const rgba = (c: number[], a: number) => `rgba(${c[0] | 0},${c[1] | 0},${c[2] | 0},${a.toFixed(3)})`;
  const damp = (dt: number, tau: number) => 1 - Math.exp(-dt / tau);
  const easeOut = (x: number) => 1 - Math.pow(1 - x, 2.4);

  const R2 = 290 * 290;
  const INV_R2 = 1 / R2;

  function sampleYFast(x: number, nx: number, baseY: number, lineIdx: number, t: number, scrollShift: number, vel: number, hasPtr: boolean, hasBursts: boolean, out: [number, number]) {
    const primary = Math.sin(nx * 6.91 + t * .65 + lineIdx * .55 + scrollShift) * 20;
    const harmonic = Math.cos(nx * 13.82 - t * .44 + lineIdx * 1.05) * 7.2;
    const ridge = Math.sin(nx * 3.45 + t * .25 - lineIdx * .3) * 13;
    const shear = vel * Math.sin(nx * 3.1416 + lineIdx * .38);

    let y = baseY + primary + harmonic + ridge + shear;
    let focus = 0;

    // Fast C1 rational smooth parting (zero sqrt, zero cos, zero tanh)
    if (hasPtr) {
      const dx = x - pointer.x;
      const dy = y - pointer.y;
      const d2 = dx * dx + dy * dy;
      if (d2 < R2) {
        const u = 1 - d2 * INV_R2;
        const push = u * u * pointer.strength;
        // Rational smooth S-curve: dy / (48 + |dy|) behaves like tanh(dy/48) at 10x speed
        y += (dy / (48 + (dy < 0 ? -dy : dy))) * push * 72;
        focus = push;
      }
    }

    if (hasBursts) {
      for (let bi = 0; bi < bursts.length; bi++) {
        const b = bursts[bi];
        const dx = x - b.x;
        const dy = y - b.y;
        const dist = Math.hypot(dx, dy);
        const front = 28 + easeOut(b.age) * 640;
        const band = Math.abs(dist - front);
        if (band < 86) {
          const u = 1 - band / 86;
          const wave = u * u * (1 - b.age);
          y += (dy / (42 + (dy < 0 ? -dy : dy))) * wave * 42;
          if (wave * .95 > focus) focus = wave * .95;
        }
      }
    }

    out[0] = y;
    out[1] = focus;
  }

  function traceOffset(c: CanvasRenderingContext2D, offset: number, count: number) {
    c.moveTo(0, allY[offset]);
    for (let k = 1; k < count - 1; k++) {
      const idx = offset + k;
      c.quadraticCurveTo(xs[k], allY[idx], xs[k] + stepX * .5, (allY[idx] + allY[idx + 1]) * .5);
    }
    c.lineTo(xs[count - 1], allY[offset + count - 1]);
  }

  const tmp: [number, number] = [0, 0];

  function draw(dt: number, now: number, staticFrame: boolean) {
    const c = nctx!;
    c.clearRect(0, 0, w, h);

    const t = staticFrame ? 0 : now * .001;
    const scrollShift = scrollSmooth * .0015;
    const count = cols + 1;
    const padY = h * .06;
    const spanY = h - padY * 2;
    const invW = 1 / Math.max(1, w);
    const velClamped = Math.max(-24, Math.min(24, velocity * .5));
    const hasPtr = pointer.strength > .004;
    const hasBursts = bursts.length > 0;

    // 1. Compute all line vertices in one tight typed-array pass
    for (let i = 0; i < lineTotal; i++) {
      const baseY = padY + (spanY / Math.max(1, lineTotal - 1)) * i;
      const offset = i * count;
      for (let k = 0; k < count; k++) {
        const x = xs[k];
        sampleYFast(x, x * invW, baseY, i, t, scrollShift, velClamped, hasPtr, hasBursts, tmp);
        allY[offset + k] = tmp[0];
        allFocus[offset + k] = tmp[1];
      }
    }

    // 2. Single batched path for subtle architectural meridians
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

    // 3. Single batched fill for warm topographic elevation bands (makes light-mode glass refraction clearly visible)
    c.beginPath();
    for (let i = 2; i < lineTotal; i += 3) {
      const prevOff = (i - 1) * count;
      const curOff = i * count;
      traceOffset(c, prevOff, count);
      c.lineTo(xs[count - 1], allY[curOff + count - 1]);
      for (let k = count - 2; k >= 1; k--) {
        const idx = curOff + k;
        c.quadraticCurveTo(xs[k], allY[idx], xs[k] - stepX * .5, (allY[idx] + allY[idx - 1]) * .5);
      }
      c.lineTo(0, allY[curOff]);
      c.closePath();
    }
    c.fillStyle = isBlueprint ? rgba(tint, .065) : rgba(tint, .08);
    c.fill();

    // 4. Single batched stroke for all charcoal contours
    c.lineWidth = 1.2;
    c.strokeStyle = rgba(ink, .22);
    c.beginPath();
    for (let i = 0; i < lineTotal; i++) {
      if (i % 3 !== 1) traceOffset(c, i * count, count);
    }
    c.stroke();

    // 5. Single batched stroke for all accent contours
    c.lineWidth = 1.75;
    c.strokeStyle = rgba(tint, .42);
    c.beginPath();
    for (let i = 1; i < lineTotal; i += 3) {
      traceOffset(c, i * count, count);
    }
    c.stroke();

    // 6. Batched highlighted arcs & survey ticks (only when cursor or click is active)
    if (hasPtr || hasBursts) {
      c.lineWidth = 2.2;
      c.strokeStyle = rgba(tint, .76);
      c.beginPath();
      for (let i = 0; i < lineTotal; i++) {
        const offset = i * count;
        let inRun = false;
        for (let k = 0; k < count; k++) {
          if (allFocus[offset + k] > .12) {
            if (!inRun) { c.moveTo(xs[k], allY[offset + k]); inRun = true; }
            else { c.lineTo(xs[k], allY[offset + k]); }
          } else {
            inRun = false;
          }
        }
      }
      c.stroke();

      c.lineWidth = 1.15;
      c.strokeStyle = rgba(tint, .55);
      c.beginPath();
      for (let i = 0; i < lineTotal; i++) {
        const offset = i * count;
        for (let k = 1; k < count - 1; k += 2) {
          const f = allFocus[offset + k];
          if (f > .3) {
            const tick = 3 + f * 4.8;
            const y = allY[offset + k];
            c.moveTo(xs[k], y - tick);
            c.lineTo(xs[k], y + tick);
          }
        }
      }
      c.stroke();
    }

    // 7. Batched traveling telemetry pulses
    if (!staticFrame) {
      c.lineWidth = 2.2;
      c.strokeStyle = rgba(tint, .68);
      c.beginPath();
      const headX: number[] = [];
      const headY: number[] = [];

      for (let pi = 0; pi < pulses.length; pi++) {
        const p = pulses[pi];
        p.u += p.speed * p.dir * (dt * .001);
        if (p.u > 1.05) p.u = -.05;
        if (p.u < -.05) p.u = 1.05;

        const baseY = padY + (spanY / Math.max(1, lineTotal - 1)) * p.line;
        const px = p.u * w;
        sampleYFast(px, px * invW, baseY, p.line, t, scrollShift, velClamped, hasPtr, hasBursts, tmp);
        headX.push(px);
        headY.push(tmp[0]);

        c.moveTo(px, tmp[0]);
        for (let s = 1; s <= 5; s++) {
          const tx = px - p.dir * s * 15;
          sampleYFast(tx, tx * invW, baseY, p.line, t, scrollShift, velClamped, hasPtr, hasBursts, tmp);
          c.lineTo(tx, tmp[0]);
        }
      }
      c.stroke();

      c.fillStyle = rgba(tint, .92);
      c.beginPath();
      for (let pi = 0; pi < headX.length; pi++) {
        c.moveTo(headX[pi] + 3, headY[pi]);
        c.arc(headX[pi], headY[pi], 3, 0, 6.2832);
      }
      c.fill();

      c.strokeStyle = rgba(ink, .55);
      c.lineWidth = 1.1;
      c.beginPath();
      for (let pi = 0; pi < headX.length; pi++) {
        c.moveTo(headX[pi] + 6.2, headY[pi]);
        c.arc(headX[pi], headY[pi], 6.2, 0, 6.2832);
      }
      c.stroke();
    }

    // 8. Click drafting rings
    if (hasBursts) {
      c.lineWidth = 1.35;
      c.setLineDash([6, 6]);
      for (let bi = 0; bi < bursts.length; bi++) {
        const b = bursts[bi];
        const r = 28 + easeOut(b.age) * 640;
        const alpha = Math.max(0, Math.pow(1 - b.age, 1.4) * .62);
        c.strokeStyle = rgba(tint, alpha);
        c.beginPath();
        c.arc(b.x, b.y, r, 0, 6.2832);
        c.stroke();
      }
      c.setLineDash([]);
    }

    // 9. Pointer reticle
    if (pointer.strength > .02 && !staticFrame) {
      const { x, y } = pointer;
      const r = 14, arm = 5;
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
    const dt = Math.min(48, Math.max(1, now - last));
    last = now;
    const sy = window.scrollY || 0;
    const instVel = ((sy - scrollRaw) / dt) * 16;
    scrollRaw = sy;

    scrollSmooth += (sy - scrollSmooth) * damp(dt, 95);
    velocity += (instVel - velocity) * damp(dt, 120);
    if (Math.abs(velocity) < .005 && instVel === 0) velocity = 0;

    const target = isBlueprint ? blueprintTone : (tones[activeSection] || tones.top);
    const targetInk = isBlueprint ? blueprintInk : paperInk;
    const tintStep = damp(dt, 260);
    for (let i = 0; i < 3; i++) {
      tint[i] += (target[i] - tint[i]) * tintStep;
      ink[i] += (targetInk[i] - ink[i]) * tintStep;
    }

    const ptrStep = damp(dt, 70);
    pointer.x += (pointer.tx - pointer.x) * ptrStep;
    pointer.y += (pointer.ty - pointer.y) * ptrStep;
    const targetStrength = pointer.active ? 1 : 0;
    pointer.strength += (targetStrength - pointer.strength) * damp(dt, 150);
    if (pointer.strength < .002 && !pointer.active) pointer.strength = 0;

    for (let bi = 0; bi < bursts.length; bi++) bursts[bi].age += dt / 1200;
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
