import type { APIRoute } from 'astro';

/** `robots.txt` (#415): tudo liberado, com o endereço do sitemap no domínio do build. */
export const GET: APIRoute = ({ site }) =>
  new Response(`User-agent: *\nAllow: /\n\nSitemap: ${new URL('/sitemap.xml', site).href}\n`, {
    headers: { 'content-type': 'text/plain; charset=utf-8' },
  });
