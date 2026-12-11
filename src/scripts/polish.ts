import { springValue } from 'motion';

const fine = matchMedia('(any-pointer: fine) and (prefers-reduced-motion: no-preference)');
const spring = { stiffness: 260, damping: 19, mass: .5 };

/* Magnetic controls: a spring pulls the control toward the pointer. Uses the
   independent `translate` property so hover and press transforms still apply. */
for (const control of document.querySelectorAll<HTMLElement>('[data-magnetic]')) {
  const x = springValue(0, spring);
  const y = springValue(0, spring);
  const apply = () => { control.style.translate = `${x.get().toFixed(2)}px ${y.get().toFixed(2)}px`; };
  x.on('change', apply);
  y.on('change', apply);

  control.addEventListener('pointermove', (event) => {
    if (event.pointerType !== 'mouse' || !fine.matches) return;
    const box = control.getBoundingClientRect();
    x.set((event.clientX - (box.left + box.width / 2)) * .22);
    y.set((event.clientY - (box.top + box.height / 2)) * .3);
  }, { passive: true });
  control.addEventListener('pointerleave', () => { x.set(0); y.set(0); });
  fine.addEventListener('change', () => { x.jump(0); y.jump(0); });
}
