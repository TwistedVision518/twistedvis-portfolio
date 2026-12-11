const reduce = matchMedia('(prefers-reduced-motion: reduce)');

const tones: Record<string, [number, number, number]> = {
  top: [129, 232, 255],
  work: [129, 232, 255],
  about: [198, 182, 255],
  skills: [147, 234, 197],
  contact: [255, 199, 143],
};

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
  type P = { x: number; y: number; vx: number; vy: number; driftX: number; driftY: number; r: number };
  let particles: P[] = [];

  function scrollY0() { return window.scrollY || 0; }

  function resize() {
    w = innerWidth; h = innerHeight; dpr = Math.min(devicePixelRatio || 1, 1.5);
    canvas.width = Math.floor(w * dpr); canvas.height = Math.floor(h * dpr);
    const count = Math.round(Math.min(60, Math.max(22, (w * h) / 28000)));
    particles = Array.from({ length: count }, () => ({
      x: Math.random() * w, y: Math.random() * h,
      vx: 0, vy: 0, driftX: (Math.random() - .5) * .35, driftY: (Math.random() - .5) * .35, r: .7 + Math.random() * 1.2,
    }));
    if (reduce.matches) frame(performance.now(), true);
  }

  const rgba = (c: number[], a: number) => `rgba(${c[0] | 0},${c[1] | 0},${c[2] | 0},${a})`;

  function network(dt: number) {
    const c = nctx!;
    c.setTransform(dpr, 0, 0, dpr, 0, 0);
    c.clearRect(0, 0, w, h);
    const link = 128;
    const push = Math.min(2.4, Math.abs(velocity) * .02);
    for (const p of particles) {
      const dx = p.x - pointer.x, dy = p.y - pointer.y;
      const d2 = dx * dx + dy * dy;
      if (pointer.active && d2 < 160 * 160) {
        const d = Math.sqrt(d2) || 1, f = (1 - d / 160) * .5;
        p.vx += (dx / d) * f * .12; p.vy += (dy / d) * f * .12;
      }
      for (const b of bursts) {
        const bx = p.x - b.x, by = p.y - b.y, bd = Math.hypot(bx, by) || 1;
        const front = 40 + b.age * 520;
        if (Math.abs(bd - front) < 36) { p.vx += (bx / bd) * .35; p.vy += (by / bd) * .35; }
      }
      p.vy -= Math.sign(velocity) * push * .02;
      p.vx *= .985; p.vy *= .985;
      p.x += (p.vx + p.driftX) * dt * .06;
      p.y += (p.vy + p.driftY) * dt * .06;
      if (p.x < -10) p.x = w + 10; else if (p.x > w + 10) p.x = -10;
      if (p.y < -10) p.y = h + 10; else if (p.y > h + 10) p.y = -10;
    }
    c.lineWidth = 1;
    for (let i = 0; i < particles.length; i++) {
      const a = particles[i];
      for (let j = i + 1; j < particles.length; j++) {
        const b = particles[j];
        const dx = a.x - b.x, dy = a.y - b.y, d2 = dx * dx + dy * dy;
        if (d2 < link * link) {
          c.strokeStyle = rgba(tint, (1 - Math.sqrt(d2) / link) * .19);
          c.beginPath(); c.moveTo(a.x, a.y); c.lineTo(b.x, b.y); c.stroke();
        }
      }
      if (pointer.active) {
        const dx = a.x - pointer.x, dy = a.y - pointer.y, d2 = dx * dx + dy * dy;
        if (d2 < 190 * 190) {
          c.strokeStyle = rgba(tint, (1 - Math.sqrt(d2) / 190) * .28);
          c.beginPath(); c.moveTo(a.x, a.y); c.lineTo(pointer.x, pointer.y); c.stroke();
        }
      }
      c.fillStyle = rgba(tint, .43);
      c.beginPath(); c.arc(a.x, a.y, a.r, 0, 7); c.fill();
    }
  }

  function frame(now: number, once = false) {
    const dt = Math.min(48, now - last); last = now;
    const sy = scrollY0();
    velocity += ((sy - scrollY) / Math.max(dt, 1) * 16 - velocity) * .18;
    scrollY = sy;

    const section = document.body.dataset.activeSection || 'top';
    const target = tones[section] || tones.top;
    for (let i = 0; i < 3; i++) tint[i] += (target[i] - tint[i]) * .035;

    pointer.x += (pointer.tx - pointer.x) * .22; pointer.y += (pointer.ty - pointer.y) * .22;
    for (const b of bursts) b.age += dt / 1100;
    while (bursts.length && bursts[0].age >= 1) bursts.shift();

    network(dt);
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
