import { animate } from 'motion/mini';
import './work';

const motion = matchMedia('(prefers-reduced-motion: no-preference)');
const revealElements = document.querySelectorAll<HTMLElement>('[data-reveal]');

motion.addEventListener('change', () => {
  if (motion.matches) return;
  revealElements.forEach((element) => element.getAnimations().forEach((animation) => animation.cancel()));
  document.querySelector('.contact-orbit-center')?.getAnimations().forEach((animation) => animation.cancel());
});

if ('IntersectionObserver' in window) {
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
