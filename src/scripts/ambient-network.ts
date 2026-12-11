/* Site-wide field-manual canvas: interactive magnetic drafting vector grid,
   drifting signal nodes, and crisp concentric click wavefronts on warm paper. */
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
    const count = Math.round(Math.min(54, Math.max(20, (w * h) / 28000)));
    particles = Array.from({ length: count }, (_, i) => ({
      x: Math.random() * w,
      y: Math.random() * h,
      vx: 0,
      vy: 0,
      driftX: (Math.random() - .5) * .32,
      driftY: (Math.random() - .5) * .32,
      r: i % 4 === 0 ? 2.8 : 1.5 + Math.random() * 1.1,
      hollow: i % 4 === 0,
    }));
    if (reduce.matches) frame(performance.now(), true);
  }

  const rgba = (c: number[], a: number) => `rgba(${c[0] | 0},${c[1] | 0},${c[2] | 0},${a.toFixed(3)})`;
  const mix = (a: number[], b: number[], t: number): [number, number, number] => [
    a[0] + (b[0] - a[0]) * t,
    a[1] + (b[1] - a[1]) * t,
    a[2] + (b[2] - a[2]) * t,
  ];

  function drawVectorField(now: number) {
    const c = nctx!;
    const step = w < 640 ? 56 : 68;
    const cols = Math.ceil(w / step) + 1;
    const rows = Math.ceil(h / step) + 1;
    const offsetY = -(scrollY * .18) % step;
    const phase = now * .00045;
    const shear = Math.max(-.55, Math.min(.55, velocity * .018));

    c.lineWidth = 1;
    for (let row = -1; row < rows; row++) {
      const y = row * step + offsetY;
      for (let col = 0; col < cols; col++) {
        const x = col * step + (row % 2 === 0 ? 0 : step * .5);
        let angle = Math.sin(x * .0038 + phase) * .55 + Math.cos(y * .0042 - phase * .8) * .45 + shear;
        let len = 5.5;
        let emphasis = 0;

        if (pointer.active) {
          const dx = pointer.x - x, dy = pointer.y - y;
          const dist = Math.hypot(dx, dy);
          if (dist < 220) {
            const pull = 1 - dist / 220;
            const targetAngle = Math.atan2(dy, dx);
            const diff = Math.atan2(Math.sin(targetAngle - angle), Math.cos(targetAngle - angle));
            angle += diff * pull * .92;
            len += pull * 8.5;
            emphasis = Math.max(emphasis, pull);
          }
        }

        for (const b of bursts) {
          const bx = x - b.x, by = y - b.y;
          const dist = Math.hypot(bx, by);
          const front = 32 + b.age * 480;
          const band = Math.abs(dist - front);
          if (band < 48) {
            const wave = (1 - band / 48) * (1 - b.age);
            angle = Math.atan2(by, bx) + Math.PI * .5 * wave;
            len += wave * 7;
            emphasis = Math.max(emphasis, wave);
          }
        }

        const colRgb = emphasis > .05 ? mix(ink, tint, Math.min(1, emphasis * 1.15)) : ink;
        const alpha = .13 + emphasis * .46;
        const cos = Math.cos(angle) * len;
        const sin = Math.sin(angle) * len;

        c.strokeStyle = rgba(colRgb, alpha);
        c.beginPath();
        c.moveTo(x - cos * .5, y - sin * .5);
        c.lineTo(x + cos * .5, y + sin * .5);
        c.stroke();

        if (emphasis > .35) {
          c.fillStyle = rgba(tint, emphasis * .55);
          c.beginPath();
          c.arc(x + cos * .5, y + sin * .5, 1.35, 0, 7);
          c.fill();
        }
      }
    }
  }

  function drawBursts() {
    const c = nctx!;
    for (const b of bursts) {
      const r = 32 + b.age * 480;
      const alpha = Math.max(0, (1 - b.age) * .45);
      c.strokeStyle = rgba(tint, alpha);
      c.lineWidth = 1.1;
      c.setLineDash([4, 6]);
      c.beginPath();
      c.arc(b.x, b.y, r, 0, 7);
      c.stroke();
      c.setLineDash([]);

      // Four cardinal registration ticks on the expanding drafting ring.
      const tick = 7 * (1 - b.age * .4);
      c.beginPath();
      c.moveTo(b.x - r - tick, b.y); c.lineTo(b.x - r + tick, b.y);
      c.moveTo(b.x + r - tick, b.y); c.lineTo(b.x + r + tick, b.y);
      c.moveTo(b.x, b.y - r - tick); c.lineTo(b.x, b.y - r + tick);
      c.moveTo(b.x, b.y + r - tick); c.lineTo(b.x, b.y + r + tick);
      c.stroke();
    }
  }

  function network(dt: number, now: number) {
    const c = nctx!;
    c.setTransform(dpr, 0, 0, dpr, 0, 0);
    c.clearRect(0, 0, w, h);

    drawVectorField(now);
    drawBursts();

    const link = 148;
    const push = Math.min(2.6, Math.abs(velocity) * .022);
    for (const p of particles) {
      const dx = p.x - pointer.x, dy = p.y - pointer.y;
      const d2 = dx * dx + dy * dy;
      if (pointer.active && d2 < 185 * 185) {
        const d = Math.sqrt(d2) || 1, f = (1 - d / 185) * .55;
        p.vx += (dx / d) * f * .14; p.vy += (dy / d) * f * .14;
      }
      for (const b of bursts) {
        const bx = p.x - b.x, by = p.y - b.y, bd = Math.hypot(bx, by) || 1;
        const front = 32 + b.age * 480;
        if (Math.abs(bd - front) < 42) { p.vx += (bx / bd) * .42; p.vy += (by / bd) * .42; }
      }
      p.vy -= Math.sign(velocity) * push * .024;
      p.vx *= .982; p.vy *= .982;
      p.x += (p.vx + p.driftX) * dt * .06;
      p.y += (p.vy + p.driftY) * dt * .06;
      if (p.x < -12) p.x = w + 12; else if (p.x > w + 12) p.x = -12;
      if (p.y < -12) p.y = h + 12; else if (p.y > h + 12) p.y = -12;
    }

    c.lineWidth = 1.05;
    for (let i = 0; i < particles.length; i++) {
      const a = particles[i];
      for (let j = i + 1; j < particles.length; j++) {
        const b = particles[j];
        const dx = a.x - b.x, dy = a.y - b.y, d2 = dx * dx + dy * dy;
        if (d2 < link * link) {
          c.strokeStyle = rgba(ink, (1 - Math.sqrt(d2) / link) * .24);
          c.beginPath(); c.moveTo(a.x, a.y); c.lineTo(b.x, b.y); c.stroke();
        }
      }
      if (pointer.active) {
        const dx = a.x - pointer.x, dy = a.y - pointer.y, d2 = dx * dx + dy * dy;
        if (d2 < 210 * 210) {
          c.strokeStyle = rgba(tint, (1 - Math.sqrt(d2) / 210) * .48);
          c.beginPath(); c.moveTo(a.x, a.y); c.lineTo(pointer.x, pointer.y); c.stroke();
        }
      }
      if (a.hollow) {
        c.strokeStyle = rgba(tint, .62);
        c.lineWidth = 1.2;
        c.beginPath(); c.arc(a.x, a.y, a.r, 0, 7); c.stroke();
        c.lineWidth = 1.05;
      } else {
        c.fillStyle = rgba(ink, .5);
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
    for (let i = 0; i < 3; i++) tint[i] += (target[i] - tint[i]) * .045;

    pointer.x += (pointer.tx - pointer.x) * .24; pointer.y += (pointer.ty - pointer.y) * .24;
    for (const b of bursts) b.age += dt / 1050;
    while (bursts.length && bursts[0].age >= 1) bursts.shift();

    network(dt, now);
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
