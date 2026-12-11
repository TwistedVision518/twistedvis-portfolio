# TwistedVis Portfolio

The personal portfolio of **Pranav Praveen**, also known as TwistedVis. It presents his work as one connected system: custom ROM maintenance for the Nothing Phone (2a) family, Linux tooling, cybersecurity experiments, and release infrastructure.

## Stack

- [Astro](https://astro.build/) for static HTML, native TypeScript interactions, and crawl metadata
- CSS for the orbital artwork, responsive layout, and motion
- Self-hosted Space Grotesk for headings, Geist for body text, and system monospace for labels
- Motion for the trace, spring-driven pointer movement, and project graphics
- Netlify for deployment

## Local development

Requirements: Node.js 22.12+ and npm.

```bash
npm install
npm run dev -- --background
```

The site runs at `http://localhost:4321`.

Production build:

```bash
npm run build
npm run preview
```

Netlify uses the settings in `netlify.toml`: `npm run build` with `dist` as the publish directory.

Live site: [twistedvis-portfolio.netlify.app](https://twistedvis-portfolio.netlify.app)

## Content and research

- `docs/research.md` contains the GitHub research used to write the site, including verified limits and prompt-sourced details.
- `DESIGN.md` documents the visual system and motion rules.
- Primary project links point to the source repositories under [TwistedVision518](https://github.com/TwistedVision518) and the relevant Android organisations.

## Accessibility and performance

- The system trace can be scrubbed with a mouse, touch, or keyboard. The project index highlights the card in view and follows the active filter.
- The hero orbit and project rail respond to scroll progress on browsers with scroll-driven animations. Case studies use native disclosures.
- Project diagrams settle and scan as the active card enters view. They stay visible with JavaScript disabled or reduced motion enabled.
- Reduced-motion preferences disable autoplay, scroll animation, and decorative motion. The trace can still be explored manually.
- The trace pauses outside the viewport or when the tab is hidden. Project content and case-study disclosures are available without JavaScript.
- Both pages have canonical URLs, social previews, and profile structured data. The production build generates the sitemap and robots file.

## Screenshot

The production screenshot is captured in `docs/screenshots/desktop.png` after the local browser QA pass.
