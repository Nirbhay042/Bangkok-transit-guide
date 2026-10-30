import { useEffect, useMemo, useRef, useState, type MouseEvent } from 'react';
import { useAuth } from '../lib/auth-client';
import { Menu, X } from 'lucide-react';
import { Link, useLocation } from 'wouter';
import { ProfileMenu } from '../components/ProfileMenu';
import { TransitBrandMark } from '../components/TransitBrandMark';
import { LanguageMenu } from '../i18n/LanguageMenu';
import { useLanguage } from '../i18n/LanguageProvider';
import { homePricingTranslations } from '../i18n/homePricingTranslations';
import sourceHtml from '../../../../attached_assets/bangkok_travel_transit_planner_1793294615829.html?raw';

type EmbeddedMessage =
  | { type: 'bkk-home-size'; height: number; sections: Record<string, number> }
  | { type: 'bkk-home-scroll'; id: string; top: number };

const embeddedHomeHtml = sourceHtml
  .replace(/<title>[\s\S]*?<\/title>/i, '<title>Bangkok Travel & Transit Planner</title>')
  .replace(
    /Bangkok Travel\s*&\s*<br[^>]*\/>\s*<span[^>]*>Transit Planner<\/span>/,
    'Bangkok Travel & <br class="hidden sm:inline"/><span class="bg-gradient-to-r from-blue-400 via-pink-400 to-purple-400 bg-clip-text text-transparent">Transit Planner</span>',
  )
  .replaceAll('About Bangkok Transit Planner', 'About Bangkok Transit Guide')
  .replaceAll('BangkokTransit', 'Bangkok Transit Guide')
  .replaceAll('Bangkok Travel & Transit Planner', 'Bangkok Transit Guide')
  .replaceAll('Complete Bangkok Travel Ecosystem', 'Explore more of Bangkok')
  .replace(
    '<div class="w-8 h-8 rounded-lg bg-bkk-accent flex items-center justify-center text-white text-base font-bold">\n                            <i class="fa-solid fa-train"></i>\n                        </div>',
    `<img src="${import.meta.env.BASE_URL}bangkok-transit-guide-symbol.png" alt="" class="w-8 h-8 object-contain" />`,
  )
  .replace(/<header\b[\s\S]*?<\/header>/i, '')
  .replace(
    '<section class="py-20 bg-slate-100/70 border-b border-slate-200">',
    '<section id="homepage-features" class="py-20 bg-slate-100/70 border-b border-slate-200">',
  )
  .replace(
    /\/\/ Mobile Navigation Toggle[\s\S]*?(?=\/\/ Mock Route Dataset for Dynamic Demo)/,
    '',
  )
  .replace(
    '<div class="text-xs text-slate-400 mt-1 font-medium">Fare Accuracy</div>\n                    </div>',
    `<div class="text-xs text-slate-400 mt-1 font-medium">Fare Accuracy</div>
                    </div>
                    <div>
                        <div class="text-3xl font-extrabold text-bkk-pink">20+</div>
                        <div class="text-xs text-slate-400 mt-1 font-medium">Popular Places</div>
                    </div>
                    <div>
                        <div class="text-3xl font-extrabold text-bkk-accent">1,000+</div>
                        <div class="text-xs text-slate-400 mt-1 font-medium">Hotels</div>
                    </div>
                    <div>
                        <div class="text-3xl font-extrabold text-bkk-gold">3D</div>
                        <div class="text-xs text-slate-400 mt-1 font-medium">Interactive Map</div>
                    </div>
                    <div>
                        <div class="text-3xl font-extrabold text-emerald-400">Private</div>
                        <div class="text-xs text-slate-400 mt-1 font-medium">User Privacy</div>`,
  )
  .replace(
    '</body>',
    `<script>
      (() => {
        const sectionIds = ["home", "homepage-features", "attractions"];
        const sendSize = () => {
          const height = Math.ceil(Math.max(document.body.scrollHeight, document.documentElement.scrollHeight));
          const sections = {};
          sectionIds.forEach((id) => {
            const element = document.getElementById(id);
            if (element) sections[id] = element.getBoundingClientRect().top + window.scrollY;
          });
          parent.postMessage({ type: "bkk-home-size", height, sections }, "*");
        };
        const requestParentScroll = (element) => {
          parent.postMessage({
            type: "bkk-home-scroll",
            id: element.id,
            top: element.getBoundingClientRect().top + window.scrollY
          }, "*");
        };
        const nativeScrollIntoView = Element.prototype.scrollIntoView;
        Element.prototype.scrollIntoView = function(options) {
          if (this.id) requestParentScroll(this);
          else nativeScrollIntoView.call(this, options);
        };
        document.addEventListener("click", (event) => {
          const link = event.target instanceof Element ? event.target.closest('a[href^="#"]') : null;
          if (!link) return;
          const id = decodeURIComponent(link.getAttribute("href").slice(1));
          const target = document.getElementById(id);
          if (!target) return;
          event.preventDefault();
          requestParentScroll(target);
        }, true);
        window.addEventListener("message", (event) => {
          if (event.data?.type !== "bkk-home-goto") return;
          const target = document.getElementById(event.data.id);
          if (target) requestParentScroll(target);
        });
        new ResizeObserver(sendSize).observe(document.body);
        window.addEventListener("load", sendSize);
        window.addEventListener("resize", sendSize);
        [0, 250, 1000, 2500].forEach((delay) => setTimeout(sendSize, delay));
      })();
    </script>
    </body>`,
  );

function escapeHtml(text: string) {
  return text
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

function buildPricingSection(locale: keyof typeof homePricingTranslations) {
  const copy = homePricingTranslations[locale];
  const benefits = copy.benefits.map((benefit) => `
    <li class="flex items-start gap-3">
      <span class="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-emerald-100 text-emerald-700" aria-hidden="true">
        <i class="fa-solid fa-check text-[10px]"></i>
      </span>
      <span>${escapeHtml(benefit)}</span>
    </li>`).join('');

  return `
    <section id="pricing" class="py-16 sm:py-20 bg-slate-100/70 border-y border-slate-200">
      <div class="mx-auto max-w-5xl px-4 sm:px-6 lg:px-8">
        <div class="mx-auto mb-8 max-w-2xl text-center">
          <span class="mb-3 inline-flex rounded-full border border-blue-200 bg-blue-50 px-3 py-1 text-xs font-bold uppercase tracking-widest text-bkk-accent">${escapeHtml(copy.eyebrow)}</span>
          <h2 class="text-3xl font-extrabold tracking-tight text-slate-900 sm:text-4xl">${escapeHtml(copy.heading)}</h2>
          <p class="mt-3 text-sm leading-6 text-slate-600 sm:text-base">${escapeHtml(copy.description)}</p>
        </div>
        <article class="mx-auto max-w-3xl overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-xl shadow-slate-900/5">
          <div class="grid md:grid-cols-[0.9fr_1.1fr]">
            <div class="bg-gradient-to-br from-[#153b72] via-[#255c9e] to-[#6b5ab9] p-6 text-white sm:p-8">
              <span class="inline-flex rounded-full border border-white/30 bg-white/15 px-3 py-1 text-xs font-semibold">${escapeHtml(copy.duration)}</span>
              <h3 class="mt-5 text-2xl font-extrabold leading-tight">${escapeHtml(copy.passName)}</h3>
              <p class="mt-2 text-sm text-blue-100">${escapeHtml(copy.oneTime)}</p>
              <div class="mt-6 flex flex-wrap items-baseline gap-x-3 gap-y-1">
                <span class="text-4xl font-extrabold tracking-tight">₹119</span>
                <span class="text-sm text-blue-100">/</span>
                <span class="text-2xl font-bold">$1.99</span>
              </div>
            </div>
            <div class="p-6 sm:p-8">
              <ul class="space-y-4 text-sm leading-6 text-slate-700">${benefits}</ul>
              <button type="button" disabled aria-describedby="pricing-checkout-note" class="mt-7 w-full cursor-not-allowed rounded-xl bg-slate-200 px-5 py-3 text-sm font-bold text-slate-500 opacity-90">
                ${escapeHtml(copy.checkout)}
              </button>
              <p id="pricing-checkout-note" class="mt-3 text-center text-xs leading-5 text-slate-500">${escapeHtml(copy.notice)}</p>
            </div>
          </div>
        </article>
      </div>
    </section>`;
}

function buildHomeDocument(locale: keyof typeof homePricingTranslations) {
  return embeddedHomeHtml
    .replace('    <!-- About Us Section -->', `${buildPricingSection(locale)}\n    <!-- About Us Section -->`)
    .replace(
      'const sectionIds = ["home", "homepage-features", "attractions"];',
      'const sectionIds = ["home", "homepage-features", "attractions", "pricing", "about"];',
    );
}

export default function Home() {
  const { isLoaded, isSignedIn } = useAuth();
  const { locale } = useLanguage();
  const copy = homePricingTranslations[locale];
  const [menuOpen, setMenuOpen] = useState(false);
  const [activeSection, setActiveSection] = useState<'home' | 'features' | 'places' | 'pricing' | 'about'>('home');
  const [pathname] = useLocation();
  const menuToggleRef = useRef<HTMLButtonElement>(null);
  const navRef = useRef<HTMLElement>(null);
  const frameRef = useRef<HTMLIFrameElement>(null);
  const sectionOffsets = useRef<Record<string, number>>({});

  const isTraveler = Boolean(isLoaded && isSignedIn);

  useEffect(() => {
    if (!menuOpen) return;
    const closeOnOutsidePress = (event: PointerEvent) => {
      const target = event.target as Node;
      if (!navRef.current?.contains(target) && !menuToggleRef.current?.contains(target)) setMenuOpen(false);
    };
    document.addEventListener('pointerdown', closeOnOutsidePress, true);
    return () => document.removeEventListener('pointerdown', closeOnOutsidePress, true);
  }, [menuOpen]);

  useEffect(() => {
    const onEmbeddedMessage = (event: MessageEvent<EmbeddedMessage>) => {
      if (event.source !== frameRef.current?.contentWindow || !event.data) return;
      if (event.data.type === 'bkk-home-size') {
        if (Number.isFinite(event.data.height) && event.data.height > 0) {
          frameRef.current.style.height = `${Math.ceil(event.data.height)}px`;
        }
        sectionOffsets.current = event.data.sections;
        return;
      }

      if (event.data.type === 'bkk-home-scroll') {
        const frame = frameRef.current;
        if (!frame || !Number.isFinite(event.data.top)) return;
        const frameTop = frame.getBoundingClientRect().top + window.scrollY;
        const stickyNavHeight = document.querySelector<HTMLElement>('.scroll-nav-fallback')?.offsetHeight ?? 0;
        window.scrollTo({
          top: Math.max(0, frameTop + event.data.top - Math.max(80, stickyNavHeight + 20)),
          left: 0,
          behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth',
        });
        if (event.data.id === 'homepage-features') setActiveSection('features');
        else if (event.data.id === 'attractions') setActiveSection('places');
        else if (event.data.id === 'pricing') setActiveSection('pricing');
        else if (event.data.id === 'about') setActiveSection('about');
        else setActiveSection('home');
      }
    };

    const updateActiveSection = () => {
      const frame = frameRef.current;
      if (!frame) return;
      const frameTop = frame.getBoundingClientRect().top + window.scrollY;
      const currentPosition = window.scrollY + 150 - frameTop;
      const offsets = sectionOffsets.current;
      if (offsets.about !== undefined && currentPosition >= offsets.about) {
        setActiveSection('about');
      } else if (offsets.pricing !== undefined && currentPosition >= offsets.pricing) {
        setActiveSection('pricing');
      } else if (offsets.attractions !== undefined && currentPosition >= offsets.attractions) {
        setActiveSection('places');
      } else if (offsets['homepage-features'] !== undefined && currentPosition >= offsets['homepage-features']) {
        setActiveSection('features');
      } else {
        setActiveSection('home');
      }
    };

    window.addEventListener('message', onEmbeddedMessage);
    window.addEventListener('scroll', updateActiveSection, { passive: true });
    window.addEventListener('resize', updateActiveSection);
    return () => {
      window.removeEventListener('message', onEmbeddedMessage);
      window.removeEventListener('scroll', updateActiveSection);
      window.removeEventListener('resize', updateActiveSection);
    };
  }, []);

  const scrollToTarget = (
    event: MouseEvent<HTMLAnchorElement>,
    section: 'home' | 'homepage-features' | 'attractions' | 'pricing' | 'about',
  ) => {
    event.preventDefault();
    setMenuOpen(false);
    setActiveSection(
      section === 'home' ? 'home'
        : section === 'homepage-features' ? 'features'
          : section === 'attractions' ? 'places'
            : section,
    );

    if (section === 'home') {
      window.history.replaceState(null, '', window.location.pathname + window.location.search);
      window.scrollTo({ top: 0, left: 0, behavior: 'smooth' });
      return;
    }

    window.history.replaceState(null, '', `#${section}`);
    frameRef.current?.contentWindow?.postMessage({ type: 'bkk-home-goto', id: section }, '*');
  };

  const frameKey = useMemo(() => pathname, [pathname]);

  return (
    <div className="page-shell" id="top">
      <header className="topbar home-topbar">
        <a
          className="wordmark"
          href="#top"
          onClick={(event) => scrollToTarget(event, 'home')}
          aria-label="Bangkok Transit Guide home"
        >
          <span className="brand-logo-mark"><TransitBrandMark /></span>
        </a>
        <button
          ref={menuToggleRef}
          className="menu-toggle"
          onClick={() => setMenuOpen((open) => !open)}
          aria-label={menuOpen ? 'Close navigation' : 'Open navigation'}
          aria-expanded={menuOpen}
          aria-controls="home-main-navigation"
          data-testid="button-menu"
        >
          {menuOpen ? <X size={22} /> : <Menu size={22} />}
        </button>
        <nav
          ref={navRef}
          id="home-main-navigation"
          className={`top-nav ${menuOpen ? 'open' : ''}`}
          aria-label={isTraveler ? 'Traveler navigation' : 'Public navigation'}
        >
          <a href="#top" onClick={(event) => scrollToTarget(event, 'home')} aria-current={activeSection === 'home' ? 'page' : undefined} data-testid="link-home">Home</a>
          <a href="#homepage-features" onClick={(event) => scrollToTarget(event, 'homepage-features')} aria-current={activeSection === 'features' ? 'page' : undefined} data-testid="link-features">Features</a>
          <a href="#attractions" onClick={(event) => scrollToTarget(event, 'attractions')} aria-current={activeSection === 'places' ? 'page' : undefined} data-testid="link-attractions">Attractions</a>
          <a href="#pricing" onClick={(event) => scrollToTarget(event, 'pricing')} aria-current={activeSection === 'pricing' ? 'page' : undefined} data-testid="link-pricing">{copy.pricingNav}</a>
          <a href="#about" onClick={(event) => scrollToTarget(event, 'about')} aria-current={activeSection === 'about' ? 'page' : undefined} data-testid="link-about">{copy.aboutNav}</a>
          {isTraveler && (
            <Link href="/dashboard" onClick={() => setMenuOpen(false)} data-testid="link-dashboard">Map</Link>
          )}
          <LanguageMenu />
        </nav>
        {isTraveler ? (
          <div className="home-nav-actions">
            <ProfileMenu iconOnly />
          </div>
        ) : isLoaded && !isSignedIn && (
          <div className="home-nav-actions">
            <div className="auth-actions" aria-label="Account">
              <Link className="auth-link-sign-in" href="/sign-in" data-testid="link-sign-in">Sign in</Link>
              <Link className="auth-link-sign-up" href="/sign-up" data-testid="link-sign-up">Sign up</Link>
            </div>
          </div>
        )}
      </header>
      <main>
        <iframe
          key={frameKey}
          ref={frameRef}
          className="provided-homepage-frame"
          title="Bangkok Travel and Transit Planner homepage"
          srcDoc={buildHomeDocument(locale)}
          sandbox="allow-scripts allow-forms allow-popups"
          referrerPolicy="strict-origin-when-cross-origin"
          style={{ display: 'block', width: '100%', height: '900px', border: 0 }}
        />
      </main>
    </div>
  );
}
