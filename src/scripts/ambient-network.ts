/* Site-wide field-manual background: pure-GPU WebGL topographic contour shader
   with physics-driven contour dots that physically recoil, surge, reverse,
   stretch their tails, and flare when hit by tap/click wavefronts or cursor. */
const reduce = matchMedia('(prefers-reduced-motion: reduce)');

const tones: Record<string, [number, number, number]> = {
  top: [162 / 255, 56 / 255, 24 / 255],     // burnt-orange (#a23818)
  work: [162 / 255, 56 / 255, 24 / 255],
  about: [134 / 255, 54 / 255, 28 / 255],   // terracotta
  skills: [39 / 255, 52 / 255, 43 / 255],   // dark forest (#27342b)
  contact: [148 / 255, 72 / 255, 26 / 255], // warm rust
};
const blueprintTone: [number, number, number] = [92 / 255, 225 / 255, 255 / 255];
const blueprintInk: [number, number, number] = [165 / 255, 216 / 255, 243 / 255];
const paperInk: [number, number, number] = [23 / 255, 26 / 255, 23 / 255];

const canvas = document.querySelector<HTMLCanvasElement>('[data-ambient-network]');

const VERT = `
attribute vec2 a_pos;
void main() {
  gl_Position = vec4(a_pos, 0.0, 1.0);
}
`;

const FRAG = `
#extension GL_OES_standard_derivatives : enable
precision highp float;

uniform vec2 u_res;
uniform float u_time;
uniform float u_scroll;
uniform float u_vel;
uniform vec2 u_ptr;
uniform vec2 u_ptr_raw;
uniform float u_ptr_s;
uniform vec3 u_tint;
uniform vec3 u_ink;
uniform float u_lines;
uniform vec4 u_bursts[4]; // xy = px pos, z = age (0..1), w = active (0/1)
uniform vec4 u_dots[8];   // x = u (0..1), y = lineIdx, z = energy (0..1.5), w = signed speed

float easeOut(float x) {
  float inv = 1.0 - clamp(x, 0.0, 1.0);
  return 1.0 - inv * inv * sqrt(inv);
}

void main() {
  vec2 p = vec2(gl_FragCoord.x, u_res.y - gl_FragCoord.y);
  float nx = p.x / max(1.0, u_res.x);

  // Subtle architectural vertical meridians
  float meridians = u_res.x < 640.0 ? 4.0 : 7.0;
  float mx = fract(nx * meridians);
  float mDist = min(mx, 1.0 - mx) * (u_res.x / meridians);
  float meridianAlpha = (1.0 - smoothstep(0.0, 1.1, mDist)) * 0.065;
  vec3 outCol = u_ink * meridianAlpha;
  float outA = meridianAlpha;

  // Elastic cursor & click displacement of the topographic field coordinate
  float dyShift = 0.0;
  float focus = 0.0;

  if (u_ptr_s > 0.004) {
    vec2 d = p - u_ptr;
    float d2 = dot(d, d);
    float r2 = 290.0 * 290.0;
    if (d2 < r2) {
      float u = 1.0 - d2 / r2;
      float push = u * u * u_ptr_s;
      dyShift -= (d.y / (48.0 + abs(d.y))) * push * 68.0;
      focus = max(focus, push);
    }
  }

  float ringAlpha = 0.0;
  for (int i = 0; i < 4; i++) {
    vec4 b = u_bursts[i];
    if (b.w > 0.5) {
      vec2 d = p - b.xy;
      float dist = length(d);
      float front = 24.0 + easeOut(b.z) * 880.0;
      float band = abs(dist - front);
      float invAge = 1.0 - b.z;
      if (band < 110.0) {
        float u = 1.0 - band / 110.0;
        float wave = u * u * invAge;
        dyShift -= (d.y / (42.0 + abs(d.y))) * wave * 56.0;
        focus = max(focus, wave);
        // Primary dashed expanding drafting ring (only compute atan near the ring!)
        if (band < 3.0) {
          float ang = atan(d.y, d.x);
          float dash = step(0.42, fract(ang * (front * 0.06)));
          float rLine = (1.0 - smoothstep(0.0, 1.8, band)) * dash * (invAge * sqrt(invAge)) * 0.78;
          ringAlpha = max(ringAlpha, rLine);
        }
      }
      // Trailing inner harmonic hairline ring
      float innerBand = abs(dist - max(0.0, front - 26.0));
      if (innerBand < 2.5) {
        float innerLine = (1.0 - smoothstep(0.0, 1.15, innerBand)) * (invAge * invAge) * 0.38;
        ringAlpha = max(ringAlpha, innerLine);
      }
      // Instant tap impact diamond + core flash at origin
      if (b.z < 0.35 && dist < 110.0) {
        float tFlash = 1.0 - b.z / 0.35;
        float diamond = abs(d.x) + abs(d.y);
        float dRing = (1.0 - smoothstep(0.0, 1.8, abs(diamond - (10.0 + b.z * 90.0)))) * tFlash * 0.85;
        float coreDot = (1.0 - smoothstep(0.0, 5.0 * tFlash + 1.5, dist)) * tFlash * 0.9;
        ringAlpha = max(ringAlpha, max(dRing, coreDot));
      }
    }
  }

  // Flowing multi-harmonic topographic field
  float py = p.y + dyShift;
  float baseIdx = (py / max(1.0, u_res.y)) * u_lines;
  float wave1 = sin(nx * 6.91 + u_time * 0.68 + baseIdx * 0.55 + u_scroll) * 20.0;
  float wave2 = cos(nx * 13.82 - u_time * 0.46 + baseIdx * 1.05) * 7.2;
  float wave3 = sin(nx * 3.45 + u_time * 0.26 - baseIdx * 0.30) * 13.0;
  float shear = u_vel * sin(nx * 3.14159 + baseIdx * 0.38);

  float field = ((py - (wave1 + wave2 + wave3 + shear)) / max(1.0, u_res.y)) * u_lines;
  float fw = max(fwidth(field), 0.001);

  // Warm elevation bands between every 3rd contour pair
  float bandPhase = mod(floor(field), 3.0);
  float bandMask = smoothstep(0.0, fw * 1.5, fract(field)) * (1.0 - smoothstep(1.0 - fw * 1.5, 1.0, fract(field)));
  float elevAlpha = (bandPhase > 0.5 && bandPhase < 1.5) ? 0.085 * bandMask : 0.0;

  // Contour line distance in pixels
  float fFrac = fract(field);
  float distToLine = min(fFrac, 1.0 - fFrac) / fw;
  float lineId = floor(field + 0.5);
  float isAccent = step(0.5, mod(lineId, 3.0)) * (1.0 - step(1.5, mod(lineId, 3.0)));

  float halfW = mix(0.65, 0.95, isAccent) + focus * 0.55;
  float lineMask = 1.0 - smoothstep(halfW - 0.5, halfW + 0.65, distToLine);

  // Survey tick marks along displaced contour arcs
  float tickX = abs(fract(p.x / 34.0) - 0.5) * 34.0;
  float tickMask = step(0.28, focus) * (1.0 - smoothstep(0.0, 1.1, tickX)) * (1.0 - smoothstep(0.0, 4.5 + focus * 5.0, distToLine));

  // Physics-driven contour dots: recoil, surge, stretch tails, and emit shock halos on tap!
  float pulseAlpha = 0.0;
  for (int i = 0; i < 8; i++) {
    vec4 dotInfo = u_dots[i];
    if (abs(lineId - dotInfo.y) < 0.45) {
      float dir = dotInfo.w >= 0.0 ? 1.0 : -1.0;
      float dxP = (nx - dotInfo.x) * dir;
      if (dxP > 0.5) dxP -= 1.0;
      if (dxP < -0.5) dxP += 1.0;

      // Fast spatial reject before tail & halo math
      if (dxP > -0.24 && dxP < 0.08) {
        float energy = dotInfo.z;
        float tailLen = 0.065 + min(0.16, abs(dotInfo.w) * 0.35 + energy * 0.08);
        float tail = smoothstep(-tailLen, 0.0, dxP) * (1.0 - smoothstep(0.0, 0.004, dxP));
        float tailLine = (1.0 - smoothstep(0.0, 1.8 + energy * 0.8, distToLine)) * tail * (0.7 + energy * 0.28);

        vec2 hVec = vec2(dxP * u_res.x, distToLine);
        float hDist = length(hVec);
        float beadR = 3.0 + energy * 2.8;
        float bead = (1.0 - smoothstep(beadR - 0.8, beadR + 0.7, hDist)) * 0.96;
        float ringR = 6.4 + energy * 5.5;
        float ring = (1.0 - smoothstep(0.0, 1.35, abs(hDist - ringR))) * (0.62 + energy * 0.35);
        float haloR = 11.0 + (1.0 - clamp(energy, 0.0, 1.0)) * 26.0;
        float halo = step(0.05, energy) * (1.0 - smoothstep(0.0, 1.4, abs(hDist - haloR))) * energy * 0.75;

        pulseAlpha = max(pulseAlpha, max(max(tailLine, bead), max(ring, halo)));
      }
    }
  }

  // Zero-latency pointer drafting reticle locked 1:1 to live cursor
  float reticleAlpha = 0.0;
  if (u_ptr_s > 0.02) {
    vec2 ad = abs(p - u_ptr_raw);
    if (ad.x < 18.0 && ad.y < 18.0) {
      float box = abs(max(ad.x, ad.y) - 14.0);
      float corner = step(8.5, min(ad.x, ad.y));
      reticleAlpha = (1.0 - smoothstep(0.0, 1.2, box)) * corner * 0.62 * u_ptr_s;
    }
  }

  vec3 cElev = u_tint;
  outCol = mix(outCol, cElev, elevAlpha);
  outA = max(outA, elevAlpha);

  vec3 lineCol = mix(u_ink, u_tint, clamp(isAccent + focus * 1.15, 0.0, 1.0));
  float baseLineA = mix(0.22, 0.42, isAccent);
  float finalLineA = mix(baseLineA, 0.78, clamp(focus * 1.2, 0.0, 1.0)) * lineMask;

  float accentOverlay = max(max(tickMask * 0.55, pulseAlpha), max(ringAlpha, reticleAlpha));
  float totalA = clamp(max(max(outA, finalLineA), accentOverlay), 0.0, 1.0);
  vec3 finalCol = lineCol;
  if (accentOverlay > finalLineA && accentOverlay > outA) finalCol = u_tint;
  else if (outA > finalLineA) finalCol = u_tint;

  gl_FragColor = vec4(finalCol * totalA, totalA);
}
`;

if (canvas) {
  const gl = canvas.getContext('webgl', {
    alpha: true,
    antialias: false,
    depth: false,
    stencil: false,
    premultipliedAlpha: true,
    preserveDrawingBuffer: false,
    powerPreference: 'high-performance',
  });
  if (gl) {
    gl.getExtension('OES_standard_derivatives');

    const compile = (type: number, src: string) => {
      const sh = gl.createShader(type)!;
      gl.shaderSource(sh, src);
      gl.compileShader(sh);
      return sh;
    };

    const prog = gl.createProgram()!;
    gl.attachShader(prog, compile(gl.VERTEX_SHADER, VERT));
    gl.attachShader(prog, compile(gl.FRAGMENT_SHADER, FRAG));
    gl.linkProgram(prog);
    gl.useProgram(prog);

    const buf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
    const posLoc = gl.getAttribLocation(prog, 'a_pos');
    gl.enableVertexAttribArray(posLoc);
    gl.vertexAttribPointer(posLoc, 2, gl.FLOAT, false, 0, 0);

    const uRes = gl.getUniformLocation(prog, 'u_res');
    const uTime = gl.getUniformLocation(prog, 'u_time');
    const uScroll = gl.getUniformLocation(prog, 'u_scroll');
    const uVel = gl.getUniformLocation(prog, 'u_vel');
    const uPtr = gl.getUniformLocation(prog, 'u_ptr');
    const uPtrRaw = gl.getUniformLocation(prog, 'u_ptr_raw');
    const uPtrS = gl.getUniformLocation(prog, 'u_ptr_s');
    const uTint = gl.getUniformLocation(prog, 'u_tint');
    const uInk = gl.getUniformLocation(prog, 'u_ink');
    const uLines = gl.getUniformLocation(prog, 'u_lines');
    const uBursts = gl.getUniformLocation(prog, 'u_bursts');
    const uDots = gl.getUniformLocation(prog, 'u_dots');

    let w = 0, h = 0, dpr = 1, lineCount = 11;
    const pointer = { x: -999, y: -999, tx: -999, ty: -999, active: false, strength: 0 };
    const tint = [...tones.top] as [number, number, number];
    const ink = [...paperInk] as [number, number, number];
    let isBlueprint = document.documentElement.getAttribute('data-theme') === 'blueprint';
    let activeSection = document.body.dataset.activeSection || 'top';
    let scrollRaw = window.scrollY || 0;
    let scrollSmooth = scrollRaw;
    let velocity = 0;
    let last = 0;
    let raf = 0;

    type Burst = { x: number; y: number; age: number; hitDots: number };
    const bursts: Burst[] = [];
    const burstData = new Float32Array(16);

    // 8 physics-driven contour dots riding along the topographic lines
    type Dot = { u: number; line: number; baseSpeed: number; speed: number; energy: number };
    const dots: Dot[] = [];
    const dotData = new Float32Array(32);

    function initDots() {
      dots.length = 0;
      const lines = [1, 4, 7, 10, 2, 5, 8, 3];
      for (let i = 0; i < 8; i++) {
        const dir = i % 2 === 0 ? 1 : -1;
        const base = (0.042 + (i % 3) * 0.014) * dir;
        dots.push({
          u: (i * 0.137 + 0.08) % 1,
          line: lines[i] % lineCount,
          baseSpeed: base,
          speed: base,
          energy: 0,
        });
      }
    }

    new MutationObserver(() => {
      isBlueprint = document.documentElement.getAttribute('data-theme') === 'blueprint';
    }).observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });

    new MutationObserver(() => {
      activeSection = document.body.dataset.activeSection || 'top';
    }).observe(document.body, { attributes: true, attributeFilter: ['data-active-section'] });

    const damp = (dt: number, tau: number) => 1 - Math.exp(-dt / tau);
    const easeOut = (x: number) => 1 - Math.pow(1 - Math.max(0, Math.min(1, x)), 2.5);

    function resize() {
      w = innerWidth;
      h = innerHeight;
      dpr = 1;
      lineCount = w < 640 ? 8 : 11;
      canvas!.width = Math.round(w * dpr);
      canvas!.height = Math.round(h * dpr);
      gl!.viewport(0, 0, canvas!.width, canvas!.height);
      initDots();
      if (reduce.matches) frame(performance.now(), true);
    }

    function frame(now: number, once = false) {
      if (!last) last = now;
      const dt = Math.min(34, Math.max(0.5, now - last));
      const dtSec = dt * .001;
      last = now;

      const sy = window.scrollY || 0;
      const instVel = ((sy - scrollRaw) / dt) * 16;
      scrollRaw = sy;

      scrollSmooth += (sy - scrollSmooth) * damp(dt, 70);
      velocity += (instVel - velocity) * damp(dt, 90);
      if (Math.abs(velocity) < .005 && instVel === 0) velocity = 0;

      const target = isBlueprint ? blueprintTone : (tones[activeSection] || tones.top);
      const targetInk = isBlueprint ? blueprintInk : paperInk;
      const tStep = damp(dt, 220);
      for (let i = 0; i < 3; i++) {
        tint[i] += (target[i] - tint[i]) * tStep;
        ink[i] += (targetInk[i] - ink[i]) * tStep;
      }

      // Ultra-responsive elastic field follow (16ms tau) + instant raw cursor reticle
      const pStep = damp(dt, 16);
      pointer.x += (pointer.tx - pointer.x) * pStep;
      pointer.y += (pointer.ty - pointer.y) * pStep;
      pointer.strength += ((pointer.active ? 1 : 0) - pointer.strength) * damp(dt, pointer.active ? 35 : 95);
      if (pointer.strength < .002 && !pointer.active) pointer.strength = 0;

      for (let i = 0; i < bursts.length; i++) bursts[i].age += dt / 1200;
      while (bursts.length && bursts[0].age >= 1) bursts.shift();
      burstData.fill(0);
      for (let i = 0; i < Math.min(4, bursts.length); i++) {
        burstData[i * 4] = bursts[i].x * dpr;
        burstData[i * 4 + 1] = bursts[i].y * dpr;
        burstData[i * 4 + 2] = bursts[i].age;
        burstData[i * 4 + 3] = 1;
      }

      // Update physics for all 8 background contour dots
      const speedDecay = damp(dt, 420);
      const energyDecay = damp(dt, 380);
      for (let i = 0; i < dots.length; i++) {
        const d = dots[i];
        const dotX = d.u * w;
        const dotY = (d.line / lineCount) * h;

        if (!once) {
          // React to expanding tap/click wavefronts: recoil/surge + flare when wavefront hits the dot!
          for (let bi = 0; bi < bursts.length; bi++) {
            const b = bursts[bi];
            const bit = 1 << i;
            if ((b.hitDots & bit) !== 0) continue;
            const front = 24 + easeOut(b.age) * 880;
            const dx = dotX - b.x;
            const dy = dotY - b.y;
            const dist = Math.hypot(dx, dy);
            if (dist <= front + 28) {
              b.hitDots |= bit;
              const pushDir = Math.abs(dx) < 24 ? -Math.sign(d.speed || 1) : Math.sign(dx);
              const strength = Math.max(0.35, 1 - dist / 880);
              // Direct tap near dot reverses & launches it; wavefront hit kicks it strongly along its line
              d.speed = pushDir * (0.28 + strength * 0.42);
              d.baseSpeed = Math.abs(d.baseSpeed) * pushDir;
              d.energy = Math.min(1.4, Math.max(d.energy, 0.75 + strength * 0.65));
            }
          }

          // Subtle cursor magnetic herding when hovering near a dot
          if (pointer.strength > 0.08) {
            const dx = dotX - pointer.x;
            const dy = dotY - pointer.y;
            const dist = Math.hypot(dx, dy);
            if (dist < 150) {
              const pull = (1 - dist / 150) * pointer.strength;
              d.speed += (dx >= 0 ? 1 : -1) * pull * 0.9 * dtSec;
              d.energy = Math.max(d.energy, pull * 0.65);
            }
          }

          d.speed += (d.baseSpeed - d.speed) * speedDecay;
          d.energy += (0 - d.energy) * energyDecay;
          if (d.energy < 0.005) d.energy = 0;

          d.u = (d.u + d.speed * dtSec) % 1;
          if (d.u < 0) d.u += 1;
        }

        dotData[i * 4] = d.u;
        dotData[i * 4 + 1] = d.line;
        dotData[i * 4 + 2] = d.energy;
        dotData[i * 4 + 3] = d.speed;
      }

      gl!.uniform2f(uRes, canvas!.width, canvas!.height);
      gl!.uniform1f(uTime, once ? 0 : now * .001);
      gl!.uniform1f(uScroll, scrollSmooth * .0015);
      gl!.uniform1f(uVel, Math.max(-24, Math.min(24, velocity * .5)) * dpr);
      gl!.uniform2f(uPtr, pointer.x * dpr, pointer.y * dpr);
      gl!.uniform2f(uPtrRaw, pointer.tx * dpr, pointer.ty * dpr);
      gl!.uniform1f(uPtrS, pointer.strength);
      gl!.uniform3f(uTint, tint[0], tint[1], tint[2]);
      gl!.uniform3f(uInk, ink[0], ink[1], ink[2]);
      gl!.uniform1f(uLines, lineCount);
      gl!.uniform4fv(uBursts, burstData);
      gl!.uniform4fv(uDots, dotData);

      gl!.drawArrays(gl!.TRIANGLE_STRIP, 0, 4);

      if (!once && !reduce.matches && !document.hidden) raf = requestAnimationFrame(frame);
    }

    function start() {
      cancelAnimationFrame(raf);
      if (reduce.matches) { frame(performance.now(), true); return; }
      last = 0;
      raf = requestAnimationFrame(frame);
    }

    const railDots = [...document.querySelectorAll<HTMLElement>('[data-rail-stop]')];
    let touchRelease = 0;

    function pingRailFrom(cx: number, cy: number) {
      if (reduce.matches || !railDots.length) return;
      for (const dot of railDots) {
        const box = dot.getBoundingClientRect();
        if (!box.width) continue;
        const dx = (box.left + box.width * .5) - cx;
        const dy = (box.top + box.height * .5) - cy;
        const dist = Math.hypot(dx, dy);
        const norm = Math.max(0, Math.min(.98, (dist - 24) / 880));
        const age = 1 - Math.pow(1 - norm, 0.4);
        const delay = Math.max(0, Math.round(age * 1200));
        window.setTimeout(() => {
          dot.removeAttribute('data-ping');
          void dot.offsetWidth;
          dot.setAttribute('data-ping', '');
          window.setTimeout(() => dot.removeAttribute('data-ping'), 660);
        }, delay);
      }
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
      bursts.push({ x: e.clientX, y: e.clientY, age: 0, hitDots: 0 });
      if (bursts.length > 4) bursts.shift();
      pingRailFrom(e.clientX, e.clientY);

      if (e.pointerType !== 'mouse') {
        pointer.x = e.clientX;
        pointer.y = e.clientY;
        pointer.tx = e.clientX;
        pointer.ty = e.clientY;
        pointer.active = true;
        window.clearTimeout(touchRelease);
        touchRelease = window.setTimeout(() => { pointer.active = false; }, 520);
      }
    }, { passive: true });
    addEventListener('twistedvis:wave-storm', () => {
      if (reduce.matches) return;
      const spots: [number, number][] = [
        [w * .5, h * .5],
        [w * .22, h * .3],
        [w * .78, h * .35],
        [w * .3, h * .72],
      ];
      spots.forEach(([bx, by], idx) => {
        window.setTimeout(() => {
          bursts.push({ x: bx, y: by, age: 0, hitDots: 0 });
          if (bursts.length > 4) bursts.shift();
        }, idx * 140);
      });
    });

    resize();
    start();
  }
}
