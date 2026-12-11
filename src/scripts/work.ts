const workList = document.querySelector<HTMLElement>('#work-list');
const projectIndex = document.querySelector<HTMLOListElement>('.project-index ol');

if (workList && projectIndex) {
  const list = workList;
  const rail = projectIndex;
  const motion = matchMedia('(prefers-reduced-motion: no-preference)');
  const projects = [...list.querySelectorAll<HTMLElement>('[data-category]')];
  const diagrams = new Map(projects.map(card => [card, card.querySelector<HTMLElement>('[data-project-signal]')]));
  const links = new Map([...rail.querySelectorAll<HTMLAnchorElement>('[data-project-link]')].map(link => [link.hash.slice(1), link]));
  const header = document.querySelector<HTMLElement>('.site-header');
  const filters = document.querySelector<HTMLElement>('[data-filters]');
  const filterButtons = filters?.querySelectorAll<HTMLButtonElement>('[data-filter]');
  const status = document.querySelector<HTMLElement>('[data-filter-status]');

  let visible = projects;
  let current: HTMLElement | undefined;
  let frame = 0;

  const clamp = (value: number) => Math.max(0, Math.min(1, value));

  function select(card: HTMLElement) {
    if (current === card) return;
    if (current) {
      current.removeAttribute('data-current');
      links.get(current.id)?.removeAttribute('aria-current');
    }
    current = card;
    current.setAttribute('data-current', '');
    links.get(card.id)?.setAttribute('aria-current', 'location');
  }

  function update() {
    frame = 0;
    if (!visible.length) return;

    const height = innerHeight;
    const stack = list.getBoundingClientRect();
    if (stack.bottom < 0 || stack.top > height) return;

    const guide = Math.min(height - 16, Math.max((header?.offsetHeight ?? 0) + 24, height * .32));
    const boxes = visible.map(card => card.getBoundingClientRect());
    let active = 0;

    for (let index = 0; index < visible.length; index++) {
      if (boxes[index].top <= guide + 1) active = index;
    }

    const card = visible[active];
    const box = boxes[active];
    const next = boxes[active + 1];
    const read = clamp((guide - box.top) / Math.max(1, box.height));
    const travel = next ? clamp((guide - box.top) / Math.max(1, next.top - box.top)) : read;

    let start = 0;
    let end = 0;
    let fraction = 0;
    const railBox = rail.getBoundingClientRect();
    const entries = motion.matches ? visible.map((project, index) => {
      const top = diagrams.get(project)?.getBoundingClientRect().top ?? boxes[index].top;
      return clamp((height * .93 - top) / (height * .46));
    }) : [];
    if (motion.matches && visible.length > 1) {
      const dotCenter = (project: HTMLElement) => {
        const dot = links.get(project.id)?.querySelector('i')?.getBoundingClientRect();
        return dot ? dot.top + dot.height / 2 - railBox.top : 0;
      };
      start = dotCenter(visible[0]);
      end = dotCenter(visible[visible.length - 1]);
      const origin = dotCenter(card);
      const destination = visible[active + 1] ? dotCenter(visible[active + 1]) : origin;
      fraction = clamp((origin + (destination - origin) * travel - start) / Math.max(1, end - start));
    }

    select(card);

    if (motion.matches) {
      for (let index = 0; index < visible.length; index++) {
        visible[index].style.setProperty('--diagram-entry', entries[index].toFixed(3));
      }
      card.style.setProperty('--work-read', read.toFixed(3));
      rail.style.setProperty('--work-rail-progress', fraction.toFixed(4));
      rail.style.setProperty('--work-rail-start', `${start}px`);
      rail.style.setProperty('--work-rail-end', `${Math.max(0, railBox.height - end)}px`);
    }
  }

  function schedule() {
    if (!frame) frame = requestAnimationFrame(update);
  }

  if (visible[0]) select(visible[0]);
  addEventListener('scroll', schedule, { passive: true });
  addEventListener('resize', schedule, { passive: true });
  addEventListener('hashchange', schedule);
  motion.addEventListener('change', schedule);
  if ('ResizeObserver' in window) new ResizeObserver(schedule).observe(list);

  if (filters && filterButtons && status) {
    filters.hidden = false;
    for (const button of filterButtons) {
      button.addEventListener('click', () => {
        if (button.getAttribute('aria-pressed') === 'true') return;
        filterButtons.forEach(filter => filter.setAttribute('aria-pressed', String(filter === button)));
        const category = button.dataset.filter;
        visible = projects.filter(project => {
          project.hidden = category !== 'all' && category !== project.dataset.category;
          const item = links.get(project.id)?.closest('li');
          if (item) item.hidden = project.hidden;
          return !project.hidden;
        });
        status.textContent = `${visible.length} ${visible.length === 1 ? 'project' : 'projects'} shown.`;
        if (visible[0]) select(visible[0]);
        schedule();
      });
    }
  }

  schedule();
}
