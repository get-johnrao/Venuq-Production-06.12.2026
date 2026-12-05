import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  buildBreadcrumbJsonLd,
  buildCanonicalUrl,
  getRouteSeo,
  injectRouteSeoIntoHtml,
  OG_IMAGE_URL,
  PUBLIC_SEO_ROUTES,
  PUBLIC_SITEMAP_LASTMOD,
  resolvePublicSeoRoute,
  ROUTE_SEO_MAP,
  SITE_ORIGIN,
} from './seo';

test('homepage SEO title matches exact target title and canonical URL', () => {
  const home = getRouteSeo('home');
  assert.equal(
    home.title,
    'VenuQ | Smart Venue Management Software for Banquet Halls & Event Spaces'
  );
  assert.equal(home.canonicalUrl, 'https://venuq.in/');
  assert.equal(OG_IMAGE_URL, 'https://venuq.in/og-image.jpg');
});

test('buildCanonicalUrl normalizes slashes, query strings, and hashes', () => {
  assert.equal(buildCanonicalUrl('/'), 'https://venuq.in/');
  assert.equal(buildCanonicalUrl('/platform/'), 'https://venuq.in/platform');
  assert.equal(buildCanonicalUrl('/contact?ref=demo#top'), 'https://venuq.in/contact');
  assert.equal(buildCanonicalUrl('about'), 'https://venuq.in/about');
});

test('all six public routes have unique titles, 120-160 char descriptions, keywords, and no pricing or legacy phone numbers', () => {
  const seenTitles = new Set<string>();
  const seenDescriptions = new Set<string>();
  const seenCanonicals = new Set<string>();

  for (const route of PUBLIC_SEO_ROUTES) {
    const cfg = ROUTE_SEO_MAP[route];
    assert.ok(cfg.canonicalUrl.startsWith(SITE_ORIGIN), `Canonical for ${route} must use ${SITE_ORIGIN}`);
    assert.ok(
      cfg.description.length >= 120 && cfg.description.length <= 160,
      `Description for ${route} should be 120-160 chars, got ${cfg.description.length}`
    );
    assert.ok(cfg.keywords.split(',').length >= 5, `Keywords for ${route} should contain at least 5 terms`);
    assert.equal(seenTitles.has(cfg.title), false, `Duplicate title detected for ${route}`);
    assert.equal(seenDescriptions.has(cfg.description), false, `Duplicate description detected for ${route}`);
    assert.equal(seenCanonicals.has(cfg.canonicalUrl), false, `Duplicate canonical detected for ${route}`);

    const combined = `${cfg.title} ${cfg.description} ${cfg.keywords}`;
    assert.equal(
      /\b(?:91761|44738|1999|3499)\b|\bRs\.|₹/i.test(combined),
      false,
      `Unexpected pricing or old phone in ${route}`
    );

    seenTitles.add(cfg.title);
    seenDescriptions.add(cfg.description);
    seenCanonicals.add(cfg.canonicalUrl);
  }
});

test('public/robots.txt and public/sitemap.xml are properly configured for https://venuq.in', () => {
  const root = process.cwd();
  const robots = fs.readFileSync(path.join(root, 'public', 'robots.txt'), 'utf8');
  assert.match(robots, /User-agent:\s*\*/);
  assert.match(robots, /Allow:\s*\//);
  assert.match(robots, /Disallow:\s*\/api\//);
  assert.match(robots, /Sitemap:\s*https:\/\/venuq\.in\/sitemap\.xml/);

  const sitemap = fs.readFileSync(path.join(root, 'public', 'sitemap.xml'), 'utf8');
  for (const route of PUBLIC_SEO_ROUTES) {
    const expectedLoc = ROUTE_SEO_MAP[route].canonicalUrl;
    assert.ok(sitemap.includes(`<loc>${expectedLoc}</loc>`), `Missing ${expectedLoc} in sitemap.xml`);
  }
  const lastmodMatches = sitemap.match(new RegExp(`<lastmod>${PUBLIC_SITEMAP_LASTMOD}</lastmod>`, 'g')) || [];
  assert.equal(lastmodMatches.length, PUBLIC_SEO_ROUTES.length);
});

test('index.html contains keywords, sitemap link, semantic noscript headings, and multi-schema JSON-LD', () => {
  const html = fs.readFileSync(path.join(process.cwd(), 'index.html'), 'utf8');
  assert.ok(
    html.includes('<title>VenuQ | Smart Venue Management Software for Banquet Halls &amp; Event Spaces</title>') ||
      html.includes('<title>VenuQ | Smart Venue Management Software for Banquet Halls & Event Spaces</title>')
  );
  assert.ok(html.includes('rel="canonical" href="https://venuq.in/"'));
  assert.ok(html.includes('rel="sitemap" type="application/xml" title="Sitemap" href="/sitemap.xml"'));
  assert.ok(html.includes('name="keywords"'));
  assert.ok(html.includes('property="og:url" content="https://venuq.in/"'));
  assert.ok(html.includes('property="og:image" content="https://venuq.in/og-image.jpg"'));
  assert.ok(html.includes('name="twitter:card" content="summary_large_image"'));
  assert.ok(html.includes('<h1>Smart Venue &amp; Banquet Hall Management Software</h1>'));

  const jsonLdScripts = Array.from(
    html.matchAll(/<script[^>]*type="application\/ld\+json"[^>]*>([\s\S]*?)<\/script>/g)
  );
  assert.ok(jsonLdScripts.length >= 3, 'index.html should include multiple Schema.org JSON-LD blocks');

  const softwareApp = JSON.parse(jsonLdScripts[0][1]) as Record<string, unknown>;
  assert.equal(softwareApp['@type'], 'SoftwareApplication');
  assert.equal(softwareApp.url, 'https://venuq.in/');
  assert.equal(softwareApp.name, 'VenuQ');
  assert.equal(softwareApp.offers, undefined, 'Structured data must not fabricate pricing offers');

  const graphBlock = JSON.parse(jsonLdScripts[1][1]) as { '@graph': Array<Record<string, unknown>> };
  const graphTypes = graphBlock['@graph'].map((node) => node['@type']);
  assert.ok(graphTypes.includes('Organization'));
  assert.ok(graphTypes.includes('WebSite'));
  assert.ok(graphTypes.includes('FAQPage'));

  const breadcrumb = JSON.parse(jsonLdScripts[2][1]) as Record<string, unknown>;
  assert.equal(breadcrumb['@type'], 'BreadcrumbList');
});

test('injectRouteSeoIntoHtml and buildBreadcrumbJsonLd produce route-specific SEO HTML', () => {
  const html = fs.readFileSync(path.join(process.cwd(), 'index.html'), 'utf8');
  assert.equal(resolvePublicSeoRoute('/faq'), 'faqs');
  assert.equal(resolvePublicSeoRoute('/platform/'), 'platform');

  const platformHtml = injectRouteSeoIntoHtml(html, '/platform');
  assert.ok(
    platformHtml.includes(
      `<title>${ROUTE_SEO_MAP.platform.title.replace(/&/g, '&amp;')}</title>`
    )
  );
  assert.ok(platformHtml.includes('rel="canonical" href="https://venuq.in/platform"'));
  assert.ok(platformHtml.includes('banquet ERP workflows'));

  const crumb = buildBreadcrumbJsonLd('faqs') as { itemListElement: Array<{ position: number; name: string }> };
  assert.equal(crumb.itemListElement.length, 2);
  assert.equal(crumb.itemListElement[1].name, 'FAQs');
});

test('server.ts registers explicit /robots.txt and /sitemap.xml endpoints', () => {
  const serverCode = fs.readFileSync(path.join(process.cwd(), 'server.ts'), 'utf8');
  assert.ok(serverCode.includes("app.get('/robots.txt'"));
  assert.ok(serverCode.includes("app.get('/sitemap.xml'"));
  assert.ok(serverCode.includes('application/xml; charset=utf-8'));
  assert.ok(serverCode.includes('text/plain; charset=utf-8'));
});
