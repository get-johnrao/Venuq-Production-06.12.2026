import React, { useEffect, useState } from 'react';
import { Menu, X } from 'lucide-react';
import { HomePage } from './HomePage';
import { PlatformPage } from './PlatformPage';
import { SolutionsPage } from './SolutionsPage';
import { AboutPage } from './AboutPage';
import { ContactPage } from './ContactPage';
import { FaqsPage } from './FaqsPage';
import { applyRouteSeo } from '../../utils/seo';

export type LandingPageRoute = 'home' | 'platform' | 'solutions' | 'faqs' | 'about' | 'contact';

interface VenuqLandingSiteProps {
  onOpenLogin: () => void;
  isSignedIn?: boolean;
  onReturnToApp?: () => void;
}

const ROUTE_TO_PATH: Record<LandingPageRoute, string> = {
  home: '/',
  platform: '/platform',
  solutions: '/solutions',
  faqs: '/faqs',
  about: '/about',
  contact: '/contact',
};

export const CALL_PHONE_DISPLAY = '+91 82497 70898';
export const CALL_PHONE_HREF = 'tel:+918249770898';
export const WHATSAPP_DISPLAY = '+91 82497 70898';
export const WHATSAPP_HREF =
  'https://wa.me/918249770898?text=Hello%20VenuQ%20Team%2C%20I%20would%20like%20to%20know%20more%20about%20VenuQ%20Smart%20Venue%20Management.';
export const HOTQUBE_WEBSITE_URL = 'https://www.hotqubehospitality.com';

function parseRouteFromLocation(): LandingPageRoute {
  if (typeof window === 'undefined') return 'home';
  const path = window.location.pathname.replace(/\/+$/, '') || '/';
  if (path === '/platform') return 'platform';
  if (path === '/solutions') return 'solutions';
  if (path === '/faqs' || path === '/faq') return 'faqs';
  if (path === '/about') return 'about';
  if (path === '/contact' || path === '/pricing') return 'contact';
  return 'home';
}

export const VenuqLandingSite: React.FC<VenuqLandingSiteProps> = ({
  onOpenLogin,
  isSignedIn = false,
  onReturnToApp,
}) => {
  const [route, setRoute] = useState<LandingPageRoute>(() => parseRouteFromLocation());
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  useEffect(() => {
    const onPopState = () => {
      setRoute(parseRouteFromLocation());
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  useEffect(() => {
    applyRouteSeo(route);
  }, [route]);

  const navigate = (nextRoute: LandingPageRoute) => {
    setRoute(nextRoute);
    setMobileMenuOpen(false);
    if (typeof window !== 'undefined') {
      const targetPath = ROUTE_TO_PATH[nextRoute];
      if (window.location.pathname !== targetPath) {
        window.history.pushState({ route: nextRoute }, '', targetPath);
      }
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  };

  const handleLinkNavigate = (
    e: React.MouseEvent<HTMLAnchorElement>,
    nextRoute: LandingPageRoute
  ) => {
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) {
      return;
    }
    e.preventDefault();
    navigate(nextRoute);
  };

  const navItems: Array<{ label: string; route: LandingPageRoute }> = [
    { label: 'Platform', route: 'platform' },
    { label: 'Solutions', route: 'solutions' },
    { label: 'FAQs', route: 'faqs' },
    { label: 'About', route: 'about' },
    { label: 'Contact', route: 'contact' },
  ];

  const handleLoginAction = isSignedIn && onReturnToApp ? onReturnToApp : onOpenLogin;

  return (
    <div
      id="venuq-landing-site"
      className="min-h-screen flex flex-col bg-white text-slate-900 font-sans antialiased selection:bg-teal-600 selection:text-white text-[16px]"
    >
      {/* Top Bar Contract: 1 Row, 3 Zones, ONLY ONE Login Button ("Registered Properties Login") */}
      <header className="sticky top-0 z-40 bg-white/95 backdrop-blur-md border-b border-slate-200">
        <div className="max-w-[1440px] mx-auto px-2.5 sm:px-6 lg:px-8 py-2.5 min-h-[68px] sm:min-h-[72px] flex items-center justify-between gap-1.5 sm:gap-5 lg:gap-8">
          {/* Zone 1: Spacious VenuQ Brand Lockup + Tagline + Clickable HotQube Link */}
          <div className="flex items-center gap-2 sm:gap-3 px-0.5 sm:px-2 py-1 shrink-0 min-w-0">
            <a
              href="/"
              onClick={(e) => handleLinkNavigate(e, 'home')}
              aria-label="VenuQ Home"
              className="w-8 h-8 sm:w-10 sm:h-10 rounded-xl bg-slate-950 text-teal-400 font-extrabold text-xs sm:text-sm inline-flex items-center justify-center tracking-tight shrink-0 cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-teal-600/40"
            >
              VQ
            </a>
            <div className="flex flex-col leading-tight min-w-0">
              <div className="flex items-baseline gap-2 flex-wrap">
                <a
                  href="/"
                  onClick={(e) => handleLinkNavigate(e, 'home')}
                  className="text-[17px] sm:text-[22px] font-extrabold tracking-tight text-slate-950 whitespace-nowrap cursor-pointer focus:outline-none focus-visible:underline"
                >
                  VenuQ
                </a>
                <span className="hidden sm:inline text-[13px] font-semibold text-teal-700 whitespace-nowrap">
                  Smart Venue Management
                </span>
              </div>
              <div className="text-[10px] sm:text-[12px] text-slate-500 font-medium whitespace-nowrap mt-0.5">
                (Powered by{' '}
                <a
                  href={HOTQUBE_WEBSITE_URL}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-teal-700 hover:text-teal-900 font-semibold underline decoration-teal-500/50 underline-offset-2 transition-colors"
                >
                  HotQube
                </a>
                )
              </div>
            </div>
          </div>

          {/* Zone 2: Concise Navigation Links (No Pricing, No Duplicate Login Links) */}
          <nav
            aria-label="Primary Navigation"
            className="hidden md:flex items-center gap-7 lg:gap-8 text-[16px] font-semibold text-slate-700"
          >
            {navItems.map((item) => {
              const isActive = route === item.route;
              return (
                <a
                  key={item.label}
                  href={ROUTE_TO_PATH[item.route]}
                  onClick={(e) => handleLinkNavigate(e, item.route)}
                  aria-current={isActive ? 'page' : undefined}
                  className={`whitespace-nowrap shrink-0 transition-colors cursor-pointer pb-0.5 border-b-2 ${
                    isActive
                      ? 'text-slate-950 font-bold border-teal-700'
                      : 'border-transparent hover:text-slate-950 hover:border-slate-300'
                  }`}
                >
                  {item.label}
                </a>
              );
            })}
          </nav>

          {/* Zone 3: Single Exclusive Login CTA ("Registered Properties Login") + Mobile Drawer Trigger */}
          <div className="flex items-center gap-1 sm:gap-3 shrink-0">
            <button
              type="button"
              onClick={handleLoginAction}
              data-testid="registered-properties-login-btn"
              className="px-2 sm:px-5 py-1.5 sm:py-2.5 rounded-xl bg-teal-700 hover:bg-teal-800 text-white text-[11px] sm:text-[15px] font-bold transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              {isSignedIn && onReturnToApp ? 'Open Workspace' : 'Registered Properties Login'}
            </button>
            <button
              type="button"
              onClick={() => setMobileMenuOpen((prev) => !prev)}
              aria-label={mobileMenuOpen ? 'Close navigation menu' : 'Open navigation menu'}
              aria-expanded={mobileMenuOpen}
              className="md:hidden p-1 sm:p-1.5 rounded-lg text-slate-700 hover:bg-slate-100 cursor-pointer shrink-0"
            >
              {mobileMenuOpen ? <X className="w-5 h-5 sm:w-6 sm:h-6" /> : <Menu className="w-5 h-5 sm:w-6 sm:h-6" />}
            </button>
          </div>
        </div>

        {/* Mobile Navigation Drawer (No duplicate login link) */}
        {mobileMenuOpen && (
          <nav aria-label="Mobile Navigation" className="md:hidden border-t border-slate-200 bg-white px-5 py-3 space-y-1">
            <a
              href="/"
              onClick={(e) => handleLinkNavigate(e, 'home')}
              aria-current={route === 'home' ? 'page' : undefined}
              className={`block w-full text-left px-3.5 py-2.5 rounded-lg text-[16px] font-semibold ${
                route === 'home' ? 'bg-teal-50 text-teal-900' : 'text-slate-700'
              }`}
            >
              Home
            </a>
            {navItems.map((item) => (
              <a
                key={item.label}
                href={ROUTE_TO_PATH[item.route]}
                onClick={(e) => handleLinkNavigate(e, item.route)}
                aria-current={route === item.route ? 'page' : undefined}
                className={`block w-full text-left px-3.5 py-2.5 rounded-lg text-[16px] font-semibold ${
                  route === item.route ? 'bg-teal-50 text-teal-900' : 'text-slate-700'
                }`}
              >
                {item.label}
              </a>
            ))}
          </nav>
        )}
      </header>

      {/* Active Route View */}
      <main className="flex-1">
        {route === 'home' && <HomePage onNavigate={navigate} />}
        {route === 'platform' && <PlatformPage onNavigate={navigate} />}
        {route === 'solutions' && <SolutionsPage onNavigate={navigate} />}
        {route === 'faqs' && <FaqsPage onNavigate={navigate} />}
        {route === 'about' && <AboutPage onNavigate={navigate} />}
        {route === 'contact' && <ContactPage />}
      </main>

      {/* Compact Structured Footer */}
      <footer className="bg-slate-950 text-slate-300 border-t border-slate-800">
        <div className="max-w-[1440px] mx-auto px-5 sm:px-8 py-7">
          <div className="flex flex-col lg:flex-row items-start lg:items-center justify-between gap-6 pb-5 border-b border-slate-800">
            <div className="space-y-1 max-w-xl">
              <div className="flex items-center gap-2.5 text-white font-extrabold text-lg flex-wrap">
                <span className="w-7 h-7 rounded-lg bg-teal-600/20 border border-teal-500/40 text-teal-400 text-xs inline-flex items-center justify-center">
                  VQ
                </span>
                <span>VenuQ.in</span>
                <span className="text-[14px] font-medium text-slate-400">
                  · Smart Venue Management (Powered by{' '}
                  <a
                    href={HOTQUBE_WEBSITE_URL}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-teal-400 hover:text-teal-300 underline underline-offset-2"
                  >
                    HotQube
                  </a>
                  )
                </span>
              </div>
              <p className="text-[14px] text-slate-400 leading-relaxed">
                All operational and guest records reside safely inside cloud storage belonging to the Business Owner itself.
              </p>
            </div>

            <nav aria-label="Footer Navigation" className="flex flex-wrap items-center gap-6 text-[15px] font-medium">
              {(
                [
                  ['Home', 'home'],
                  ['Platform', 'platform'],
                  ['Solutions', 'solutions'],
                  ['FAQs', 'faqs'],
                  ['About', 'about'],
                  ['Contact', 'contact'],
                ] as const
              ).map(([label, r]) => (
                <a
                  key={r}
                  href={ROUTE_TO_PATH[r]}
                  onClick={(e) => handleLinkNavigate(e, r)}
                  className="text-slate-300 hover:text-white transition-colors cursor-pointer"
                >
                  {label}
                </a>
              ))}
            </nav>

            <div className="text-[15px] text-slate-300 shrink-0">
              <span className="text-slate-400 mr-2">24×7 Helpline:</span>
              <a
                href={CALL_PHONE_HREF}
                className="font-mono font-bold text-teal-400 hover:text-teal-300 whitespace-nowrap"
              >
                {CALL_PHONE_DISPLAY}
              </a>
            </div>
          </div>

          <div className="pt-4 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-2 text-[13px] text-slate-400 sm:pr-16">
            <span>
              © {new Date().getFullYear()} VenuQ.in · No. 51, Krishna Nagar 3rd Street, Madipakkam, Chennai
            </span>
            <span>On-Site Training · 24×7 Support · Free Monthly Quality Audits</span>
          </div>
        </div>
      </footer>

      {/* Floating Round WhatsApp Icon Only (No Text or Number Displayed) */}
      <a
        data-testid="whatsapp-messenger-toast"
        href={WHATSAPP_HREF}
        target="_blank"
        rel="noopener noreferrer"
        aria-label="Chat on WhatsApp"
        title="Chat on WhatsApp"
        className="fixed bottom-5 right-5 z-50 w-12 h-12 rounded-full bg-[#25D366] hover:bg-[#1ebe5d] text-white shadow-lg flex items-center justify-center transition-transform hover:scale-105 focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500 focus-visible:ring-offset-2"
      >
        <svg
          viewBox="0 0 32 32"
          className="w-6 h-6 fill-current"
          aria-hidden="true"
        >
          <path d="M16.002 3C8.832 3 3 8.832 3 16c0 2.293.601 4.53 1.741 6.498L3 29l6.678-1.716A12.94 12.94 0 0 0 16.002 29C23.17 29 29 23.168 29 16S23.17 3 16.002 3zm0 23.62a10.58 10.58 0 0 1-5.394-1.477l-.387-.23-3.963 1.018 1.058-3.864-.252-.4A10.57 10.57 0 0 1 5.382 16c0-5.854 4.765-10.618 10.62-10.618 5.854 0 10.618 4.764 10.618 10.618S21.856 26.62 16.002 26.62zm5.825-7.953c-.319-.16-1.889-.932-2.182-1.038-.293-.107-.506-.16-.719.16-.213.319-.826 1.038-1.012 1.251-.187.213-.373.24-.692.08-.319-.16-1.348-.497-2.568-1.585-.949-.846-1.59-1.89-1.776-2.21-.186-.319-.02-.491.14-.65.143-.143.319-.373.479-.559.16-.187.213-.319.319-.532.107-.213.053-.4-.027-.559-.08-.16-.719-1.732-.985-2.371-.26-.622-.524-.538-.719-.548l-.613-.011c-.213 0-.559.08-.852.4-.293.319-1.119 1.092-1.119 2.664s1.146 3.09 1.305 3.303c.16.213 2.255 3.443 5.463 4.828.763.33 1.359.527 1.823.674.766.244 1.464.209 2.015.127.615-.092 1.889-.772 2.155-1.518.266-.746.266-1.385.186-1.518-.08-.133-.293-.213-.612-.373z" />
        </svg>
      </a>
    </div>
  );
};
