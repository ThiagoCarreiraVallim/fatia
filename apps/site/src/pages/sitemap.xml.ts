import type { APIRoute } from 'astro';

/**
 * `sitemap.xml` (#415): as páginas públicas que valem a busca. A 404 e os créditos ficam de fora.
 * As páginas da comunidade (#416) entram quando existirem.
 */
const PATHS = [
  '/',
  '/academias/',
  '/personais/',
  '/criadores/',
  '/planos/',
  '/ajuda/',
  '/pro/',
  '/claude-connect/',
  '/docs/',
  '/docs/en/',
  '/apagar-conta/',
];

export const GET: APIRoute = ({ site }) => {
  const urls = PATHS.map((p) => `  <url><loc>${new URL(p, site).href}</loc></url>`).join('\n');
  const body = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls}\n</urlset>\n`;
  return new Response(body, { headers: { 'content-type': 'application/xml; charset=utf-8' } });
};
