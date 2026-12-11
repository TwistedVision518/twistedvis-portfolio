import type { APIRoute } from 'astro';
import { sitePages } from '../data/site';

export const GET: APIRoute = ({ site, url }) => {
  const lastmod = new Date().toISOString().split('T')[0];
  const entries = Object.entries(sitePages).map(([key, { path }]) => {
    const location = new URL(path, site ?? url);
    const priority = key === 'portfolio' ? '1.0' : '0.8';
    return `  <url><loc>${location.href}</loc><lastmod>${lastmod}</lastmod><changefreq>monthly</changefreq><priority>${priority}</priority></url>`;
  });

  return new Response([
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap.xml">',
    ...entries,
    '</urlset>',
    '',
  ].join('\n').replace('schemas/sitemap.xml', 'schemas/sitemap/0.9'), {
    headers: { 'Content-Type': 'application/xml; charset=utf-8' },
  });
};
