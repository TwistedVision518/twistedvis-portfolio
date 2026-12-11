import { springValue } from 'motion';
import { animate } from 'motion/mini';

const motion = matchMedia('(prefers-reduced-motion: no-preference)');
const revealElements = document.querySelectorAll<HTMLElement>('[data-reveal]');

const filters = document.querySelector<HTMLElement>('[data-filters]');
const projects = [...document.querySelectorAll<HTMLElement>('[data-category]')];
const filterStatus = document.querySelector<HTMLElement>('[data-filter-status]');
const projectLinks = new Map(
  [...document.querySelectorAll<HTMLAnchorElement>('[data-project-link]')].map((link) => [link.hash.slice(1), link])
);
let currentProject: HTMLElement | undefined;

function playProjectSignal(project: HTMLElement) {
  if (!motion.matches || project.hidden) return;
  const art = project.querySelector<HTMLElement>('[data-project-signal]');
  const assembly = art?.querySelector<HTMLElement>('[data-signal-assembly]');
  const scan = art?.querySelector<HTMLElement>('[data-signal-scan]');
  if (!assembly || !scan) return;

  art?.getAnimations({ subtree: true }).forEach((animation) => animation.cancel());
  animate(assembly, {
    opacity: [.8, 1],
    transform: ['translateY(4px)', 'translateY(0px)'],
  }, { duration: .34, ease: [.22, 1, .36, 1] });
  animate(scan, {
    opacity: [0, .55, 0],
    transform: ['translateX(-88%)', 'translateX(88%)'],
  }, { duration: .5, ease: [.22, 1, .36, 1] });
}

function markProject(project: HTMLElement | undefined) {
  if (project === currentProject) return;
  if (currentProject) {
    currentProject.removeAttribute('data-current');
    projectLinks.get(currentProject.id)?.removeAttribute('aria-current');
  }
  currentProject = project;
  if (project) {
    project.setAttribute('data-current', '');
    projectLinks.get(project.id)?.setAttribute('aria-current', 'location');
  }
}

for (const project of projects) {
  projectLinks.get(project.id)?.addEventListener('click', () => markProject(project));
}
markProject(projects[0]);

motion.addEventListener('change', () => {
  if (motion.matches) return;
  for (const project of projects) {
    project.getAnimations({ subtree: true }).forEach((animation) => animation.cancel());
  }
  revealElements.forEach((element) => element.getAnimations().forEach((animation) => animation.cancel()));
  document.querySelector('.contact-orbit-center')?.getAnimations().forEach((animation) => animation.cancel());
});

if (filters && filterStatus) {
  const filterButtons = [...filters.querySelectorAll<HTMLButtonElement>('[data-filter]')];
  filters.hidden = false;

  for (const button of filterButtons) {
    button.addEventListener('click', () => {
      if (button.getAttribute('aria-pressed') === 'true') return;

      for (const filter of filterButtons) {
        filter.setAttribute('aria-pressed', String(filter === button));
      }

      const category = button.dataset.filter;
      const visible = projects.filter((project) => {
        project.getAnimations().forEach((animation) => animation.cancel());
        project.hidden = category !== 'all' && category !== project.dataset.category;
        const item = projectLinks.get(project.id)?.closest('li');
        if (item) item.hidden = project.hidden;
        return !project.hidden;
      });
      markProject(visible[0]);

      filterStatus.textContent = `${visible.length} ${visible.length === 1 ? 'project' : 'projects'} shown.`;

      if (motion.matches) {
        const onScreen = visible.filter((project) => {
          const { top, bottom } = project.getBoundingClientRect();
          return top < innerHeight && bottom > 0 && !project.matches(':focus-within, :target');
        });
        onScreen.forEach((project, index) => {
          if (project.getAnimations().some((animation) => animation.playState === 'running')) return;
          animate(project, {
            opacity: [.82, 1],
            transform: ['translateY(6px)', 'translateY(0)'],
          }, { duration: .28, delay: .03 * index, ease: [.22, 1, .36, 1] });
        });
      }
    });
  }
}

if ('IntersectionObserver' in window) {
  let projectObserver: IntersectionObserver | undefined;
  function observeProjects() {
    projectObserver?.disconnect();
    const guide = Math.round(window.innerHeight * .25);
    const insetBottom = Math.max(0, window.innerHeight - guide - 50);
    projectObserver = new IntersectionObserver((entries) => {
      const project = entries.find((entry) => entry.isIntersecting && !(entry.target as HTMLElement).hidden);
      if (project) {
        const card = project.target as HTMLElement;
        markProject(card);
        playProjectSignal(card);
      }
    }, { rootMargin: `-${guide}px 0px -${insetBottom}px 0px` });
    projects.forEach((project) => projectObserver?.observe(project));
  }
  observeProjects();
  window.addEventListener('resize', observeProjects, { passive: true });

  const sections = document.querySelectorAll<HTMLElement>('main > section');
  const navLinks = document.querySelectorAll<HTMLAnchorElement>('.site-header nav a');
  const railStops = document.querySelectorAll<HTMLElement>('[data-rail-stop]');
  let activeSection: IntersectionObserver | undefined;

  function observeSections() {
    activeSection?.disconnect();
    const guide = Math.round(window.innerHeight * .28);
    const insetBottom = Math.max(0, window.innerHeight - guide - 28);
    activeSection = new IntersectionObserver((entries) => {
      const current = entries.find((entry) => entry.isIntersecting);
      if (!current) return;

      const id = current.target.id || 'top';
      document.body.dataset.activeSection = id;
      navLinks.forEach((link) => {
        if (link.hash === `#${id}`) link.setAttribute('aria-current', 'location');
        else link.removeAttribute('aria-current');
      });
      railStops.forEach((stop) => stop.toggleAttribute('data-current', stop.dataset.railStop === id));
    }, { rootMargin: `-${guide}px 0px -${insetBottom}px 0px` });

    sections.forEach((section) => activeSection?.observe(section));
  }

  observeSections();
  window.addEventListener('resize', observeSections, { passive: true });
}

const copyEmail = document.querySelector<HTMLButtonElement>('[data-copy-email]');
const copyStatus = document.querySelector<HTMLElement>('[data-copy-status]');
const email = copyEmail?.dataset.copyEmail;

if (copyEmail && copyStatus && email && navigator.clipboard) {
  copyEmail.hidden = false;
  copyEmail.addEventListener('click', async () => {
    copyEmail.disabled = true;
    copyStatus.textContent = '';

    try {
      await navigator.clipboard.writeText(email);
      copyStatus.textContent = 'Email address copied.';

      const center = document.querySelector('.contact-orbit-center');
      if (motion.matches && center) {
        center.getAnimations().forEach((animation) => animation.cancel());
        animate(center, { transform: ['scale(1)', 'scale(1.36)', 'scale(1)'] }, { duration: .5, ease: [.2, .75, .25, 1] });
      }
    } catch {
      copyStatus.textContent = 'Select the email address to copy it.';
    } finally {
      copyEmail.disabled = false;
    }
  });
}

const hero = document.querySelector<HTMLElement>('.hero');
if (hero) {
  let pendingFrame = 0;
  const pointerMotion = matchMedia('(any-pointer: fine) and (prefers-reduced-motion: no-preference)');
  const pointerSpring = { stiffness: 180, damping: 22, mass: .65 };
  const orbitX = springValue(0, pointerSpring);
  const orbitY = springValue(0, pointerSpring);
  orbitX.on('change', (value) => hero.style.setProperty('--orbit-pan-x', `${value}px`));
  orbitY.on('change', (value) => hero.style.setProperty('--orbit-pan-y', `${value}px`));

  hero.addEventListener('pointermove', (event) => {
    if (event.pointerType !== 'mouse' || !pointerMotion.matches) return;
    cancelAnimationFrame(pendingFrame);
    pendingFrame = requestAnimationFrame(() => {
      const { left, top, width, height } = hero.getBoundingClientRect();
      orbitX.set(((event.clientX - left) / width - .5) * 56);
      orbitY.set(((event.clientY - top) / height - .5) * 38);
    });
  }, { passive: true });
  hero.addEventListener('pointerleave', () => {
    cancelAnimationFrame(pendingFrame);
    orbitX.set(0);
    orbitY.set(0);
  });
  pointerMotion.addEventListener('change', () => {
    cancelAnimationFrame(pendingFrame);
    orbitX.jump(0);
    orbitY.jump(0);
  });
}
