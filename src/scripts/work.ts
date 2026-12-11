const workList = document.querySelector<HTMLElement>('#work-list');
const projectIndex = document.querySelector<HTMLOListElement>('.project-index ol');

if (workList && projectIndex) {
  const list = workList;
  const rail = projectIndex;
  const motion = matchMedia('(prefers-reduced-motion: no-preference)');
  const pinMedia = matchMedia('(min-width: 960px) and (min-height: 620px) and (prefers-reduced-motion: no-preference)');
  const projects = [...list.querySelectorAll<HTMLElement>('[data-category]')];
  const pins = new Map(projects.map(card => [card, card.querySelector<HTMLElement>('.work-pin')]));
  const diagrams = new Map(projects.map(card => [card, card.querySelector<HTMLElement>('[data-project-signal]')]));
  const readouts = new Map(projects.map(card => [card, card.querySelector<HTMLElement>('.work-readout')]));
  const stageLabels = new Map(projects.map(card => [
    card,
    [...card.querySelectorAll<HTMLElement>('.signal-node > span')].map(el => el.textContent?.trim() ?? ''),
  ]));
  const links = new Map([...rail.querySelectorAll<HTMLAnchorElement>('[data-project-link]')].map(link => [link.hash.slice(1), link]));
  const header = document.querySelector<HTMLElement>('.site-header');
  const filters = document.querySelector<HTMLElement>('[data-filters]');
  const filterButtons = filters?.querySelectorAll<HTMLButtonElement>('[data-filter]');
  const status = document.querySelector<HTMLElement>('[data-filter-status]');

  let visible = projects;
  let current: HTMLElement | undefined;
  let frame = 0;
  const metrics = new Map<HTMLElement, { padTop: number; padBottom: number; pinTop: number }>();

  const clamp = (value: number) => Math.max(0, Math.min(1, value));

  function measureMetrics() {
    for (const project of projects) {
      const style = getComputedStyle(project);
      const pin = pins.get(project);
      const pinTop = pin ? (parseFloat(getComputedStyle(pin).top) || 0) : 0;
      metrics.set(project, {
        padTop: parseFloat(style.paddingTop) || 0,
        padBottom: parseFloat(style.paddingBottom) || 0,
        pinTop,
      });
    }
  }

  function syncPinMode() {
    list.toggleAttribute('data-pin', pinMedia.matches);
    measureMetrics();
    if (!pinMedia.matches) {
      for (const project of projects) {
        project.style.removeProperty('--diagram-entry');
        project.style.removeProperty('--diagram-exit');
        const labels = stageLabels.get(project) ?? [];
        const total = labels.length || 3;
        project.dataset.stage = String(total);
        const readout = readouts.get(project);
        if (readout) {
          const last = labels[total - 1];
          readout.textContent = last ? `0${total} / 0${total} · ${last}` : `0${total} / 0${total}`;
        }
      }
    }
  }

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
    const pinned = pinMedia.matches;
    if (stack.bottom < -height || stack.top > height * 2) return;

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
      if (pinned) {
        const pin = pins.get(project);
        const m = metrics.get(project);
        if (pin && m) {
          const runway = boxes[index].height - m.padTop - m.padBottom - pin.getBoundingClientRect().height;
          if (runway > 1) {
            return clamp((m.pinTop - (boxes[index].top + m.padTop)) / runway);
          }
        }
      }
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
        const project = visible[index];
        const entry = entries[index];
        project.style.setProperty('--diagram-entry', entry.toFixed(3));
        if (pinned) {
          const departing = boxes[index].bottom < height * .55 ? clamp((height * .55 - boxes[index].bottom) / (height * .35)) : 0;
          project.style.setProperty('--diagram-exit', departing.toFixed(3));
        }
        const labels = stageLabels.get(project) ?? [];
        const total = labels.length || 3;
        const stage = entry < .34 ? 1 : entry < .67 ? 2 : total;
        project.dataset.stage = String(stage);
        const readout = readouts.get(project);
        if (readout) {
          const label = labels[stage - 1];
          readout.textContent = label ? `0${stage} / 0${total} · ${label}` : `0${stage} / 0${total}`;
        }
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

  syncPinMode();
  if (visible[0]) select(visible[0]);
  addEventListener('scroll', schedule, { passive: true });
  addEventListener('resize', () => { syncPinMode(); schedule(); }, { passive: true });
  addEventListener('hashchange', schedule);
  motion.addEventListener('change', () => { syncPinMode(); schedule(); });
  pinMedia.addEventListener('change', () => { syncPinMode(); schedule(); });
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
