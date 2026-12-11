/* Scroll choreography: per-section progress, scroll velocity and staggered reveals,
   all exposed as CSS variables / attributes so the styling stays declarative. */
const reduce = matchMedia('(prefers-reduced-motion: reduce)');
const root = document.documentElement;
const sections = [...document.querySelectorAll<HTMLElement>('main > section')];
const reveals = [...document.querySelectorAll<HTMLElement>('[data-reveal]')];

const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));

/* Reveals: stagger index is the element's position among its revealed siblings. */
const groups = new Map<Element | null, HTMLElement[]>();
for (const element of reveals) {
  const siblings = groups.get(element.parentElement) ?? [];
  element.style.setProperty('--reveal-index', String(siblings.length));
  siblings.push(element);
  groups.set(element.parentElement, siblings);
}

function show(element: Element) { element.setAttribute('data-revealed', ''); }

if (reduce.matches || !('IntersectionObserver' in window)) {
  reveals.forEach(show);
} else {
  const fold = innerHeight;
  const pending = reveals.filter((element) => {
    if (element.getBoundingClientRect().top < fold * .94) { show(element); return false; }
    return true;
  });
  const observer = new IntersectionObserver((entries) => {
    for (const entry of entries) {
      if (!entry.isIntersecting) continue;
      show(entry.target);
      if (!reduce.matches) entry.target.setAttribute('data-entered', '');
      observer.unobserve(entry.target);
    }
  }, { rootMargin: '0px 0px -16px 0px' });
  pending.forEach((element) => observer.observe(element));
}

/* Section progress: 0 as a section enters the bottom edge, 1 as it leaves the top. */
function updateSections() {
  const vh = innerHeight;
  for (const section of sections) {
    const { top, height } = section.getBoundingClientRect();
    if (top > vh || top + height < 0) continue;
    section.style.setProperty('--section-progress', clamp((vh - top) / (vh + height), 0, 1).toFixed(4));
  }
}

/* Scroll velocity: signed, normalized, eased back to rest. Skipped for reduced motion. */
let lastY = scrollY;
let lastT = 0;
let velocity = 0;
let ticking = false;

function tick(now: number) {
  const dt = lastT === 0 ? 16 : clamp(now - lastT, 1, 180);
  const instant = clamp((scrollY - lastY) / dt, -2.5, 2.5);
  lastY = scrollY; lastT = now;
  const rate = Math.abs(instant) > Math.abs(velocity) ? 60 : 220;
  velocity += (instant - velocity) * (1 - Math.exp(-dt / rate));
  if (Math.abs(velocity) < .004 && instant === 0) velocity = 0;
  root.style.setProperty('--scroll-velocity', velocity.toFixed(3));
  updateSections();
  if (velocity !== 0) requestAnimationFrame(tick); else ticking = false;
}

function onScroll() {
  if (reduce.matches) { updateSections(); return; }
  if (ticking) return;
  ticking = true;
  lastT = 0;
  requestAnimationFrame(tick);
}

addEventListener('scroll', onScroll, { passive: true });
addEventListener('resize', updateSections, { passive: true });
root.style.setProperty('--scroll-velocity', '0');
updateSections();
