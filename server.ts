import 'dotenv/config';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express from 'express';
import type { Request, Response } from 'express';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const getCliArg = (flag: string): string | undefined => {
  const idx = process.argv.indexOf(flag);
  if (idx !== -1 && idx + 1 < process.argv.length) {
    return process.argv[idx + 1];
  }
  const prefix = `${flag}=`;
  const eqArg = process.argv.find((arg) => arg.startsWith(prefix));
  return eqArg ? eqArg.slice(prefix.length) : undefined;
};

const PORT = Number(getCliArg('--port') || process.env.PORT || 3000);
const HOST = getCliArg('--host') || '0.0.0.0';
const isProduction = process.env.NODE_ENV === 'production';

async function createServer() {
  const app = express();
  app.use(express.json({ limit: '10mb' }));

  // Public-safe non-secret status check (never exposes bridge secret or raw URL)
  app.use('/api/storage', (_req: Request, res: Response) => {
    res.status(410).json({ ok: false, error: 'Google Sheets integration is disabled.' });
  });

  app.get('/api/health', (_req: Request, res: Response) => {
    res.status(200).json({ ok: true });
  });

  // Explicit SEO crawler endpoints served BEFORE static/SPA fallback with strict MIME types
  const resolvePublicFile = (filename: string): string | null => {
    const candidates = isProduction
      ? [path.resolve(__dirname, 'dist', filename), path.resolve(__dirname, 'public', filename)]
      : [path.resolve(__dirname, 'public', filename), path.resolve(__dirname, 'dist', filename)];
    for (const p of candidates) {
      if (fs.existsSync(p)) return p;
    }
    return null;
  };

  app.get('/robots.txt', (_req: Request, res: Response) => {
    const filePath = resolvePublicFile('robots.txt');
    res.setHeader('Content-Type', 'text/plain; charset=utf-8');
    res.setHeader('Cache-Control', 'public, max-age=3600');
    if (filePath) {
      res.status(200).send(fs.readFileSync(filePath, 'utf8'));
      return;
    }
    res
      .status(200)
      .send('User-agent: *\nAllow: /\nDisallow: /api/\n\nHost: https://venuq.in\nSitemap: https://venuq.in/sitemap.xml\n');
  });

  app.get('/sitemap.xml', (_req: Request, res: Response) => {
    const filePath = resolvePublicFile('sitemap.xml');
    res.setHeader('Content-Type', 'application/xml; charset=utf-8');
    res.setHeader('Cache-Control', 'public, max-age=3600');
    if (filePath) {
      res.status(200).send(fs.readFileSync(filePath, 'utf8'));
      return;
    }
    res.status(404).send('Sitemap not found');
  });

  const PUBLIC_ROUTE_SEO: Record<
    string,
    { label: string; title: string; description: string; keywords: string; canonical: string }
  > = {
    '/': {
      label: 'Home',
      title: 'VenuQ | Smart Venue Management Software for Banquet Halls & Event Spaces',
      description:
        'VenuQ (powered by HotQube) is smart venue management software for banquet halls & event spaces with 24-hour hall grids, GST billing & owner-owned cloud.',
      keywords:
        'banquet hall management software, venue management software India, marriage hall booking software, kalyana mandapam software, banquet ERP, convention centre software, event space management software, function prospectus software, GST banquet billing, hotel banquet software Chennai, VenuQ, HotQube Hospitality',
      canonical: 'https://venuq.in/',
    },
    '/platform': {
      label: 'Platform',
      title: 'Platform | VenuQ Smart Venue Management Workflows & Banquet ERP',
      description:
        "Explore VenuQ's 8 integrated venue management workflows: 24-hour hall timeline, Muhurtham calendar, Proforma PDFs, Function Prospectus, and 18 ERP masters.",
      keywords:
        'banquet ERP workflows, 24-hour hall timeline, Muhurtham booking calendar, function prospectus software, banquet proforma invoice PDF, GST banquet billing, VenuQ platform',
      canonical: 'https://venuq.in/platform',
    },
    '/solutions': {
      label: 'Solutions',
      title: 'Solutions | Banquet & Marriage Hall Venue Software – VenuQ',
      description:
        'See how VenuQ streamlines operations for marriage halls, convention centres, and hotel banquet wings with zero double bookings and owner-owned cloud data.',
      keywords:
        'marriage hall booking software, kalyana mandapam management software, convention centre software India, hotel banquet wing ERP, multi-property banquet software, VenuQ solutions',
      canonical: 'https://venuq.in/solutions',
    },
    '/faqs': {
      label: 'FAQs',
      title: 'FAQs | VenuQ Venue Software & HotQube Hospitality Consultancy',
      description:
        'Read 32 FAQs on VenuQ smart venue management software, owner-owned cloud security, Function Prospectuses, and hospitality consulting by HotQube.',
      keywords:
        'VenuQ FAQs, banquet software questions, owner-owned cloud venue software, HotQube Hospitality Consultancy, marriage hall software support, banquet SOP audit',
      canonical: 'https://venuq.in/faqs',
    },
    '/about': {
      label: 'About',
      title: 'About VenuQ | Powered by HotQube Hospitality Consultancy',
      description:
        'Learn about VenuQ by HotQube Hospitality Consultancy—smart venue management software backed by on-site training, 24x7 support, and monthly quality audits.',
      keywords:
        'About VenuQ, HotQube Hospitality Consultancy Chennai, banquet operations consulting, hospitality software India, hotel banquet onboarding and audits',
      canonical: 'https://venuq.in/about',
    },
    '/contact': {
      label: 'Contact',
      title: 'Contact VenuQ | Book a Live Venue Management Software Demo',
      description:
        'Schedule a 15-minute live walkthrough of VenuQ smart venue management software. Call or WhatsApp +91 82497 70898 for onboarding and hospitality consultation.',
      keywords:
        'VenuQ demo, contact VenuQ Chennai, banquet software walkthrough, HotQube helpline, venue management software enquiry India',
      canonical: 'https://venuq.in/contact',
    },
  };

  const escapeAttr = (v: string) =>
    v.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

  const injectProductionRouteSeo = (html: string, reqPath: string): string => {
    const clean = (reqPath || '/').replace(/\/+$/, '') || '/';
    const normalized = clean === '/faq' ? '/faqs' : clean === '/pricing' ? '/contact' : clean;
    const seo = PUBLIC_ROUTE_SEO[normalized] || PUBLIC_ROUTE_SEO['/'];
    const t = escapeAttr(seo.title);
    const d = escapeAttr(seo.description);
    const k = escapeAttr(seo.keywords);
    const c = escapeAttr(seo.canonical);

    const breadcrumbItems = [
      { '@type': 'ListItem', position: 1, name: 'VenuQ Home', item: 'https://venuq.in/' },
      ...(normalized !== '/'
        ? [{ '@type': 'ListItem', position: 2, name: seo.label, item: seo.canonical }]
        : []),
    ];
    const breadcrumbTag = `<script id="venuq-breadcrumb-jsonld" type="application/ld+json">${JSON.stringify({
      '@context': 'https://schema.org',
      '@type': 'BreadcrumbList',
      itemListElement: breadcrumbItems,
    })}</script>`;

    return html
      .replace(/<title>[\s\S]*?<\/title>/i, `<title>${t}</title>`)
      .replace(/<meta\s+name="description"\s+content="[^"]*"\s*\/?>/i, `<meta name="description" content="${d}" />`)
      .replace(/<meta\s+name="keywords"\s+content="[^"]*"\s*\/?>/i, `<meta name="keywords" content="${k}" />`)
      .replace(/<link\s+rel="canonical"\s+href="[^"]*"\s*\/?>/i, `<link rel="canonical" href="${c}" />`)
      .replace(/<meta\s+property="og:url"\s+content="[^"]*"\s*\/?>/i, `<meta property="og:url" content="${c}" />`)
      .replace(/<meta\s+property="og:title"\s+content="[^"]*"\s*\/?>/i, `<meta property="og:title" content="${t}" />`)
      .replace(/<meta\s+property="og:description"\s+content="[^"]*"\s*\/?>/i, `<meta property="og:description" content="${d}" />`)
      .replace(/<meta\s+name="twitter:title"\s+content="[^"]*"\s*\/?>/i, `<meta name="twitter:title" content="${t}" />`)
      .replace(/<meta\s+name="twitter:description"\s+content="[^"]*"\s*\/?>/i, `<meta name="twitter:description" content="${d}" />`)
      .replace(/<script\s+id="venuq-breadcrumb-jsonld"[^>]*>[\s\S]*?<\/script>/i, breadcrumbTag);
  };

  if (isProduction) {
    const distDir = path.resolve(__dirname, 'dist');
    const distIndexPath = path.join(distDir, 'index.html');
    const cachedIndexHtml = fs.existsSync(distIndexPath)
      ? fs.readFileSync(distIndexPath, 'utf8')
      : null;

    app.use(express.static(distDir));
    app.get('*', (req: Request, res: Response) => {
      if (cachedIndexHtml) {
        res.setHeader('Content-Type', 'text/html; charset=utf-8');
        res.status(200).send(injectProductionRouteSeo(cachedIndexHtml, req.path));
        return;
      }
      res.sendFile(distIndexPath);
    });

    app.listen(PORT, HOST, () => {
      console.log(`[VenuQ] Server listening on http://${HOST}:${PORT}`);
    });
    return;
  }

  // Bind port 3000 immediately so cold-start health checks succeed right away
  let viteMiddleware: express.RequestHandler | null = null;
  let viteInitPromise: Promise<express.RequestHandler> | null = null;

  app.use(async (req, res, next) => {
    try {
      const mw = viteMiddleware || (viteInitPromise ? await viteInitPromise : null);
      if (mw) {
        mw(req, res, next);
      } else {
        next();
      }
    } catch (err) {
      next(err);
    }
  });

  const httpServer = app.listen(PORT, HOST, () => {
    console.log(`[VenuQ] Server listening on http://${HOST}:${PORT}`);
  });

  const disableHmr = process.env.DISABLE_HMR === 'true';
  viteInitPromise = (async () => {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        allowedHosts: true,
        // Share Express httpServer for HMR (never bind standalone port 24678)
        hmr: disableHmr ? false : { server: httpServer },
        watch: disableHmr ? null : {},
      },
      appType: 'spa',
    });
    viteMiddleware = vite.middlewares;
    return vite.middlewares;
  })();

  await viteInitPromise;
}

createServer().catch((err) => {
  console.error('[VenuQ] Fatal server startup error:', err);
  process.exit(1);
});
