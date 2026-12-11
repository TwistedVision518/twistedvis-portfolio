import type { APIRoute } from 'astro';
import { sitePages } from '../data/site';

export const GET: APIRoute = ({ site, url }) => {
  const entries = Object.values(sitePages).map(({ path }) => {
    const location = new URL(path, site ?? url);
    return `  <url><loc>${location.href}</loc></url>`;
  });

  return new Response([
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
    ...entries,
    '</urlset>',
    '',
  ].join('\n'), {
    headers: { 'Content-Type': 'application/xml; charset=utf-8' },
  });
};
