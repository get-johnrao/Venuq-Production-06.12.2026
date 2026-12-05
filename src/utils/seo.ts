export type PublicSeoRoute = 'home' | 'platform' | 'solutions' | 'faqs' | 'about' | 'contact';

export interface RouteSeoConfig {
  route: PublicSeoRoute;
  path: string;
  breadcrumbLabel: string;
  title: string;
  description: string;
  keywords: string;
  canonicalUrl: string;
}

export const SITE_ORIGIN = 'https://venuq.in';
export const OG_IMAGE_URL = `${SITE_ORIGIN}/og-image.jpg`;
export const OG_IMAGE_ALT =
  'VenuQ Smart Venue Management Software for Banquet Halls and Event Spaces — Powered by HotQube';
export const PUBLIC_SITEMAP_LASTMOD = '2026-11-27';

export const CORE_SEO_KEYWORDS = [
  'banquet hall management software',
  'venue management software India',
  'marriage hall booking software',
  'kalyana mandapam software',
  'banquet ERP',
  'convention centre software',
  'event space management software',
  'function prospectus software',
  'GST banquet billing',
  'hotel banquet software Chennai',
  'VenuQ',
  'HotQube Hospitality',
];

export function buildCanonicalUrl(path: string): string {
  const cleanedPath = (path || '/').split('?')[0].split('#')[0].trim();
  if (!cleanedPath || cleanedPath === '/') {
    return `${SITE_ORIGIN}/`;
  }
  const normalized = cleanedPath.replace(/\/+$/, '');
  return `${SITE_ORIGIN}${normalized.startsWith('/') ? normalized : `/${normalized}`}`;
}

export function resolvePublicSeoRoute(pathname: string): PublicSeoRoute {
  const clean = (pathname || '/').split('?')[0].split('#')[0].replace(/\/+$/, '') || '/';
  if (clean === '/platform') return 'platform';
  if (clean === '/solutions') return 'solutions';
  if (clean === '/faqs' || clean === '/faq') return 'faqs';
  if (clean === '/about') return 'about';
  if (clean === '/contact' || clean === '/pricing') return 'contact';
  return 'home';
}

export const ROUTE_SEO_MAP: Record<PublicSeoRoute, RouteSeoConfig> = {
  home: {
    route: 'home',
    path: '/',
    breadcrumbLabel: 'Home',
    title: 'VenuQ | Smart Venue Management Software for Banquet Halls & Event Spaces',
    description:
      'VenuQ (powered by HotQube) is smart venue management software for banquet halls & event spaces with 24-hour hall grids, GST billing & owner-owned cloud.',
    keywords: CORE_SEO_KEYWORDS.join(', '),
    canonicalUrl: buildCanonicalUrl('/'),
  },
  platform: {
    route: 'platform',
    path: '/platform',
    breadcrumbLabel: 'Platform',
    title: 'Platform | VenuQ Smart Venue Management Workflows & Banquet ERP',
    description:
      "Explore VenuQ's 8 integrated venue management workflows: 24-hour hall timeline, Muhurtham calendar, Proforma PDFs, Function Prospectus, and 18 ERP masters.",
    keywords:
      'banquet ERP workflows, 24-hour hall timeline, Muhurtham booking calendar, function prospectus software, banquet proforma invoice PDF, GST banquet billing, VenuQ platform',
    canonicalUrl: buildCanonicalUrl('/platform'),
  },
  solutions: {
    route: 'solutions',
    path: '/solutions',
    breadcrumbLabel: 'Solutions',
    title: 'Solutions | Banquet & Marriage Hall Venue Software – VenuQ',
    description:
      'See how VenuQ streamlines operations for marriage halls, convention centres, and hotel banquet wings with zero double bookings and owner-owned cloud data.',
    keywords:
      'marriage hall booking software, kalyana mandapam management software, convention centre software India, hotel banquet wing ERP, multi-property banquet software, VenuQ solutions',
    canonicalUrl: buildCanonicalUrl('/solutions'),
  },
  faqs: {
    route: 'faqs',
    path: '/faqs',
    breadcrumbLabel: 'FAQs',
    title: 'FAQs | VenuQ Venue Software & HotQube Hospitality Consultancy',
    description:
      'Read 32 FAQs on VenuQ smart venue management software, owner-owned cloud security, Function Prospectuses, and hospitality consulting by HotQube.',
    keywords:
      'VenuQ FAQs, banquet software questions, owner-owned cloud venue software, HotQube Hospitality Consultancy, marriage hall software support, banquet SOP audit',
    canonicalUrl: buildCanonicalUrl('/faqs'),
  },
  about: {
    route: 'about',
    path: '/about',
    breadcrumbLabel: 'About',
    title: 'About VenuQ | Powered by HotQube Hospitality Consultancy',
    description:
      'Learn about VenuQ by HotQube Hospitality Consultancy—smart venue management software backed by on-site training, 24x7 support, and monthly quality audits.',
    keywords:
      'About VenuQ, HotQube Hospitality Consultancy Chennai, banquet operations consulting, hospitality software India, hotel banquet onboarding and audits',
    canonicalUrl: buildCanonicalUrl('/about'),
  },
  contact: {
    route: 'contact',
    path: '/contact',
    breadcrumbLabel: 'Contact',
    title: 'Contact VenuQ | Book a Live Venue Management Software Demo',
    description:
      'Schedule a 15-minute live walkthrough of VenuQ smart venue management software. Call or WhatsApp +91 82497 70898 for onboarding and hospitality consultation.',
    keywords:
      'VenuQ demo, contact VenuQ Chennai, banquet software walkthrough, HotQube helpline, venue management software enquiry India',
    canonicalUrl: buildCanonicalUrl('/contact'),
  },
};

export const PUBLIC_SEO_ROUTES: PublicSeoRoute[] = [
  'home',
  'platform',
  'solutions',
  'faqs',
  'about',
  'contact',
];

export function getRouteSeo(route: PublicSeoRoute): RouteSeoConfig {
  return ROUTE_SEO_MAP[route] || ROUTE_SEO_MAP.home;
}

export function buildBreadcrumbJsonLd(route: PublicSeoRoute): Record<string, unknown> {
  const cfg = getRouteSeo(route);
  const items: Array<Record<string, unknown>> = [
    {
      '@type': 'ListItem',
      position: 1,
      name: 'VenuQ Home',
      item: `${SITE_ORIGIN}/`,
    },
  ];
  if (route !== 'home') {
    items.push({
      '@type': 'ListItem',
      position: 2,
      name: cfg.breadcrumbLabel,
      item: cfg.canonicalUrl,
    });
  }
  return {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: items,
  };
}

function escapeHtmlAttr(val: string): string {
  return val
    .replace(/&/g, '&amp;')
    .replace(/"/g, '&quot;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

/**
 * Server-side helper: injects route-specific title, meta description, meta keywords,
 * canonical URL, OG/Twitter tags, and BreadcrumbList JSON-LD into index.html for raw HTML crawlers.
 */
export function injectRouteSeoIntoHtml(html: string, pathname: string): string {
  const route = resolvePublicSeoRoute(pathname);
  const seo = getRouteSeo(route);
  const escapedTitle = escapeHtmlAttr(seo.title);
  const escapedDesc = escapeHtmlAttr(seo.description);
  const escapedKeywords = escapeHtmlAttr(seo.keywords);
  const escapedCanonical = escapeHtmlAttr(seo.canonicalUrl);

  let out = html;
  out = out.replace(/<title>[\s\S]*?<\/title>/i, `<title>${escapedTitle}</title>`);
  out = out.replace(
    /<meta\s+name="description"\s+content="[^"]*"\s*\/?>/i,
    `<meta name="description" content="${escapedDesc}" />`
  );
  out = out.replace(
    /<meta\s+name="keywords"\s+content="[^"]*"\s*\/?>/i,
    `<meta name="keywords" content="${escapedKeywords}" />`
  );
  out = out.replace(
    /<link\s+rel="canonical"\s+href="[^"]*"\s*\/?>/i,
    `<link rel="canonical" href="${escapedCanonical}" />`
  );
  out = out.replace(
    /<meta\s+property="og:url"\s+content="[^"]*"\s*\/?>/i,
    `<meta property="og:url" content="${escapedCanonical}" />`
  );
  out = out.replace(
    /<meta\s+property="og:title"\s+content="[^"]*"\s*\/?>/i,
    `<meta property="og:title" content="${escapedTitle}" />`
  );
  out = out.replace(
    /<meta\s+property="og:description"\s+content="[^"]*"\s*\/?>/i,
    `<meta property="og:description" content="${escapedDesc}" />`
  );
  out = out.replace(
    /<meta\s+name="twitter:title"\s+content="[^"]*"\s*\/?>/i,
    `<meta name="twitter:title" content="${escapedTitle}" />`
  );
  out = out.replace(
    /<meta\s+name="twitter:description"\s+content="[^"]*"\s*\/?>/i,
    `<meta name="twitter:description" content="${escapedDesc}" />`
  );

  const breadcrumbScript = `<script id="venuq-breadcrumb-jsonld" type="application/ld+json">${JSON.stringify(
    buildBreadcrumbJsonLd(route)
  )}</script>`;
  if (out.includes('id="venuq-breadcrumb-jsonld"')) {
    out = out.replace(
      /<script\s+id="venuq-breadcrumb-jsonld"[^>]*>[\s\S]*?<\/script>/i,
      breadcrumbScript
    );
  } else {
    out = out.replace('</head>', `    ${breadcrumbScript}\n  </head>`);
  }

  return out;
}

function upsertMetaTag(attr: 'name' | 'property', key: string, content: string): void {
  if (typeof document === 'undefined') return;
  let el = document.head.querySelector(`meta[${attr}="${key}"]`) as HTMLMetaElement | null;
  if (!el) {
    el = document.createElement('meta');
    el.setAttribute(attr, key);
    document.head.appendChild(el);
  }
  el.setAttribute('content', content);
}

function upsertCanonicalLink(href: string): void {
  if (typeof document === 'undefined') return;
  let link = document.head.querySelector('link[rel="canonical"]') as HTMLLinkElement | null;
  if (!link) {
    link = document.createElement('link');
    link.setAttribute('rel', 'canonical');
    document.head.appendChild(link);
  }
  link.setAttribute('href', href);
}

function upsertBreadcrumbJsonLd(route: PublicSeoRoute): void {
  if (typeof document === 'undefined') return;
  const scriptId = 'venuq-breadcrumb-jsonld';
  let el = document.getElementById(scriptId) as HTMLScriptElement | null;
  if (!el) {
    el = document.createElement('script');
    el.id = scriptId;
    el.type = 'application/ld+json';
    document.head.appendChild(el);
  }
  el.textContent = JSON.stringify(buildBreadcrumbJsonLd(route));
}

export function applyRouteSeo(route: PublicSeoRoute): RouteSeoConfig {
  const seo = getRouteSeo(route);
  if (typeof document !== 'undefined') {
    document.title = seo.title;
    upsertMetaTag('name', 'description', seo.description);
    upsertMetaTag('name', 'keywords', seo.keywords);
    upsertCanonicalLink(seo.canonicalUrl);
    upsertMetaTag('property', 'og:title', seo.title);
    upsertMetaTag('property', 'og:description', seo.description);
    upsertMetaTag('property', 'og:url', seo.canonicalUrl);
    upsertMetaTag('property', 'og:image', OG_IMAGE_URL);
    upsertMetaTag('property', 'og:image:alt', OG_IMAGE_ALT);
    upsertMetaTag('name', 'twitter:title', seo.title);
    upsertMetaTag('name', 'twitter:description', seo.description);
    upsertMetaTag('name', 'twitter:image', OG_IMAGE_URL);
    upsertMetaTag('name', 'twitter:image:alt', OG_IMAGE_ALT);
    upsertBreadcrumbJsonLd(route);
  }
  return seo;
}
