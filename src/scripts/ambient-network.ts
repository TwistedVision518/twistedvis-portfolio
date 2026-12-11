/* Site-wide field-manual canvas: clearly visible magnetic drafting vector grid,
   autonomous traveling telemetry wave, signal constellation, pointer reticle,
   and dual-ring click wavefronts on warm paper. */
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
  type P = { x: number; y: number; vx: number; vy: number; driftX: number; driftY: number; r: number; hollow: boolean };
  let particles: P[] = [];

  function scrollY0() { return window.scrollY || 0; }

  function resize() {
    w = innerWidth; h = innerHeight; dpr = Math.min(devicePixelRatio || 1, 1.5);
    canvas.width = Math.floor(w * dpr); canvas.height = Math.floor(h * dpr);
    const count = Math.round(Math.min(58, Math.max(24, (w * h) / 24000)));
    particles = Array.from({ length: count }, (_, i) => ({
      x: Math.random() * w,
      y: Math.random() * h,
      vx: 0,
      vy: 0,
      driftX: (Math.random() - .5) * .36,
      driftY: (Math.random() - .5) * .36,
      r: i % 3 === 0 ? 3.4 : 1.9 + Math.random() * 1.1,
      hollow: i % 3 === 0,
    }));
    if (reduce.matches) frame(performance.now(), true);
  }

  const rgba = (c: number[], a: number) => `rgba(${c[0] | 0},${c[1] | 0},${c[2] | 0},${a.toFixed(3)})`;
  const mix = (a: number[], b: number[], t: number): [number, number, number] => [
    a[0] + (b[0] - a[0]) * t,
    a[1] + (b[1] - a[1]) * t,
    a[2] + (b[2] - a[2]) * t,
  ];

  function drawVectorField(now: number, staticFrame: boolean) {
    const c = nctx!;
    const step = w < 640 ? 52 : 64;
    const cols = Math.ceil(w / step) + 1;
    const rows = Math.ceil(h / step) + 1;
    const offsetY = -(scrollY * .2) % step;
    const phase = now * .00055;
    const shear = Math.max(-.65, Math.min(.65, velocity * .022));

    // Autonomous diagonal scan wave sweeping across the drafting table.
    const diagSpan = w + h + 320;
    const wavePos = staticFrame ? -999 : ((now * .14) % diagSpan) - 160;

    c.lineWidth = 1.25;
    for (let row = -1; row < rows; row++) {
      const y = row * step + offsetY;
      for (let col = 0; col < cols; col++) {
        const x = col * step + (row % 2 === 0 ? 0 : step * .5);
        let angle = Math.sin(x * .0042 + phase) * .58 + Math.cos(y * .0046 - phase * .85) * .48 + shear;
        let len = 8.5;
        let emphasis = 0;

        // Autonomous telemetry scan wave
        if (!staticFrame) {
          const distWave = Math.abs((x + y * .65) - wavePos);
          if (distWave < 130) {
            const wPull = (1 - distWave / 130);
            angle += .75 * wPull;
            len += wPull * 5.5;
            emphasis = Math.max(emphasis, wPull * .55);
          }
        }

        // Pointer magnetic compass alignment
        if (pointer.active) {
          const dx = pointer.x - x, dy = pointer.y - y;
          const dist = Math.hypot(dx, dy);
          if (dist < 245) {
            const pull = 1 - dist / 245;
            const targetAngle = Math.atan2(dy, dx);
            const diff = Math.atan2(Math.sin(targetAngle - angle), Math.cos(targetAngle - angle));
            angle += diff * pull * .94;
            len += pull * 10.5;
            emphasis = Math.max(emphasis, pull);
          }
        }

        // Click wavefront deflection
        for (const b of bursts) {
          const bx = x - b.x, by = y - b.y;
          const dist = Math.hypot(bx, by);
          const front = 32 + b.age * 520;
          const band = Math.abs(dist - front);
          if (band < 56) {
            const wave = (1 - band / 56) * (1 - b.age);
            angle = Math.atan2(by, bx) + Math.PI * .5 * wave;
            len += wave * 9;
            emphasis = Math.max(emphasis, wave);
          }
        }

        const colRgb = emphasis > .04 ? mix(ink, tint, Math.min(1, emphasis * 1.15)) : ink;
        const alpha = .23 + emphasis * .52;
        const cos = Math.cos(angle) * len;
        const sin = Math.sin(angle) * len;

        c.strokeStyle = rgba(colRgb, alpha);
        c.beginPath();
        c.moveTo(x - cos * .5, y - sin * .5);
        c.lineTo(x + cos * .5, y + sin * .5);
        c.stroke();

        if (emphasis > .22) {
          c.fillStyle = rgba(tint, .25 + emphasis * .55);
          c.beginPath();
          c.arc(x + cos * .5, y + sin * .5, 1.65, 0, 7);
          c.fill();
        }
      }
    }
  }

  function drawPointerReticle() {
    if (!pointer.active) return;
    const c = nctx!;
    const { x, y } = pointer;
    const r = 16;
    const arm = 5;
    c.strokeStyle = rgba(tint, .48);
    c.lineWidth = 1.15;
    c.beginPath();
    // 4 drafting corner brackets around cursor
    c.moveTo(x - r, y - r + arm); c.lineTo(x - r, y - r); c.lineTo(x - r + arm, y - r);
    c.moveTo(x + r - arm, y - r); c.lineTo(x + r, y - r); c.lineTo(x + r, y - r + arm);
    c.moveTo(x + r, y + r - arm); c.lineTo(x + r, y + r); c.lineTo(x + r - arm, y + r);
    c.moveTo(x - r + arm, y + r); c.lineTo(x - r, y + r); c.lineTo(x - r, y + r - arm);
    c.stroke();
  }

  function drawBursts() {
    const c = nctx!;
    for (const b of bursts) {
      const r = 32 + b.age * 520;
      const alpha = Math.max(0, (1 - b.age) * .68);
      c.strokeStyle = rgba(tint, alpha);
      c.lineWidth = 1.35;
      c.setLineDash([5, 6]);
      c.beginPath();
      c.arc(b.x, b.y, r, 0, 7);
      c.stroke();
      c.setLineDash([]);

      // Trailing inner hairline ring
      if (r > 28) {
        c.strokeStyle = rgba(ink, alpha * .42);
        c.lineWidth = 1;
        c.beginPath();
        c.arc(b.x, b.y, r - 18, 0, 7);
        c.stroke();
      }

      // Four cardinal registration ticks
      const tick = 9 * (1 - b.age * .35);
      c.strokeStyle = rgba(tint, alpha);
      c.lineWidth = 1.3;
      c.beginPath();
      c.moveTo(b.x - r - tick, b.y); c.lineTo(b.x - r + tick, b.y);
      c.moveTo(b.x + r - tick, b.y); c.lineTo(b.x + r + tick, b.y);
      c.moveTo(b.x, b.y - r - tick); c.lineTo(b.x, b.y - r + tick);
      c.moveTo(b.x, b.y + r - tick); c.lineTo(b.x, b.y + r + tick);
      c.stroke();
    }
  }

  function network(dt: number, now: number, staticFrame: boolean) {
    const c = nctx!;
    c.setTransform(dpr, 0, 0, dpr, 0, 0);
    c.clearRect(0, 0, w, h);

    drawVectorField(now, staticFrame);
    drawBursts();
    drawPointerReticle();

    const link = 158;
    const push = Math.min(2.8, Math.abs(velocity) * .024);
    for (const p of particles) {
      if (!staticFrame) {
        const dx = p.x - pointer.x, dy = p.y - pointer.y;
        const d2 = dx * dx + dy * dy;
        if (pointer.active && d2 < 200 * 200) {
          const d = Math.sqrt(d2) || 1, f = (1 - d / 200) * .58;
          p.vx += (dx / d) * f * .15; p.vy += (dy / d) * f * .15;
        }
        for (const b of bursts) {
          const bx = p.x - b.x, by = p.y - b.y, bd = Math.hypot(bx, by) || 1;
          const front = 32 + b.age * 520;
          if (Math.abs(bd - front) < 46) { p.vx += (bx / bd) * .48; p.vy += (by / bd) * .48; }
        }
        p.vy -= Math.sign(velocity) * push * .026;
        p.vx *= .982; p.vy *= .982;
        p.x += (p.vx + p.driftX) * dt * .06;
        p.y += (p.vy + p.driftY) * dt * .06;
        if (p.x < -12) p.x = w + 12; else if (p.x > w + 12) p.x = -12;
        if (p.y < -12) p.y = h + 12; else if (p.y > h + 12) p.y = -12;
      }
    }

    c.lineWidth = 1.2;
    for (let i = 0; i < particles.length; i++) {
      const a = particles[i];
      for (let j = i + 1; j < particles.length; j++) {
        const b = particles[j];
        const dx = a.x - b.x, dy = a.y - b.y, d2 = dx * dx + dy * dy;
        if (d2 < link * link) {
          c.strokeStyle = rgba(ink, (1 - Math.sqrt(d2) / link) * .33);
          c.beginPath(); c.moveTo(a.x, a.y); c.lineTo(b.x, b.y); c.stroke();
        }
      }
      if (pointer.active) {
        const dx = a.x - pointer.x, dy = a.y - pointer.y, d2 = dx * dx + dy * dy;
        if (d2 < 225 * 225) {
          c.strokeStyle = rgba(tint, (1 - Math.sqrt(d2) / 225) * .6);
          c.beginPath(); c.moveTo(a.x, a.y); c.lineTo(pointer.x, pointer.y); c.stroke();
        }
      }
      if (a.hollow) {
        c.strokeStyle = rgba(tint, .76);
        c.lineWidth = 1.4;
        c.beginPath(); c.arc(a.x, a.y, a.r, 0, 7); c.stroke();
        c.lineWidth = 1.2;
      } else {
        c.fillStyle = rgba(ink, .62);
        c.beginPath(); c.arc(a.x, a.y, a.r, 0, 7); c.fill();
      }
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

    pointer.x += (pointer.tx - pointer.x) * .26; pointer.y += (pointer.ty - pointer.y) * .26;
    for (const b of bursts) b.age += dt / 1050;
    while (bursts.length && bursts[0].age >= 1) bursts.shift();

    network(dt, now, once);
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
    if (bursts.length > 5) bursts.shift();
  }, { passive: true });

  resize();
  start();
}
