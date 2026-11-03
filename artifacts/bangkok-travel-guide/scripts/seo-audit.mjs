import { readFile } from 'node:fs/promises';
import path from 'node:path';

const outputRoot = path.join(process.cwd(), 'dist/public');
const sitemap = await readFile(path.join(outputRoot, 'sitemap.xml'), 'utf8');
const robots = await readFile(path.join(outputRoot, 'robots.txt'), 'utf8');
const urls = [...sitemap.matchAll(/<loc>([^<]+)<\/loc>/g)].map((match) => match[1]);
if (urls.length < 20) throw new Error(`Expected at least 20 useful public URLs in sitemap; found ${urls.length}.`);
if (new Set(urls).size !== urls.length) throw new Error('Sitemap contains duplicate canonical URLs.');
if (!robots.includes('https://BangkokTransitGuide.replit.app/sitemap.xml')) throw new Error('robots.txt does not declare the production sitemap.');

const titles = new Set();
for (const url of urls) {
  const parsed = new URL(url);
  const route = decodeURIComponent(parsed.pathname).replace(/^\/|\/$/g, '');
  const htmlPath = route ? path.join(outputRoot, route, 'index.html') : path.join(outputRoot, 'index.html');
  const html = await readFile(htmlPath, 'utf8');
  const title = html.match(/<title>([\s\S]*?)<\/title>/i)?.[1]?.trim();
  const description = html.match(/<meta name="description" content="([^"]*)"/i)?.[1];
  const canonical = html.match(/<link rel="canonical" href="([^"]+)"/i)?.[1];
  const h1Count = (html.match(/<h1\b/gi) ?? []).length;
  if (!title || !description || !canonical) throw new Error(`Missing title, description, or canonical on ${parsed.pathname}`);
  if (titles.has(title)) throw new Error(`Duplicate title in sitemap: ${title}`);
  titles.add(title);
  if (canonical !== url) throw new Error(`Canonical mismatch on ${parsed.pathname}: ${canonical}`);
  if (h1Count !== 1) throw new Error(`Expected one prerendered H1 on ${parsed.pathname}; found ${h1Count}`);
  if (!html.includes('application/ld+json')) throw new Error(`Missing structured data on ${parsed.pathname}`);
}

for (const route of ['/sign-in', '/sign-up', '/dashboard', '/profile', '/settings', '/trips', '/notifications', '/moderation', '/community', '/photos', '/shared-trips']) {
  const html = await readFile(path.join(outputRoot, route.slice(1), 'index.html'), 'utf8');
  if (!/name="robots" content="noindex,follow"/i.test(html)) {
    throw new Error(`Account-only or personal page should be noindex: ${route}`);
  }
  if (urls.some((url) => new URL(url).pathname.replace(/\/+$/, '') === route)) {
    throw new Error(`Account-only or personal page must not appear in the sitemap: ${route}`);
  }
}

console.log(`SEO audit passed: ${urls.length} unique public pages, each with a unique title, description, canonical URL, one H1, structured data, and sitemap entry.`);
