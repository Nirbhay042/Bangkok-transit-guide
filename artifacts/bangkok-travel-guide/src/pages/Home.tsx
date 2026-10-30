import { useEffect, useMemo, useRef, useState, type MouseEvent } from 'react';
import { useAuth } from '@clerk/react';
import { Menu, X } from 'lucide-react';
import { Link, useLocation } from 'wouter';
import { ProfileMenu } from '../components/ProfileMenu';
import { LanguageMenu } from '../i18n/LanguageMenu';
import sourceHtml from '../../../../attached_assets/bangkok_travel_transit_planner_1793294615829.html?raw';

type EmbeddedMessage =
  | { type: 'bkk-home-size'; height: number; sections: Record<string, number> }
  | { type: 'bkk-home-scroll'; id: string; top: number };

const embeddedHomeHtml = sourceHtml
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

export default function Home() {
  const { isLoaded, isSignedIn } = useAuth();
  const [menuOpen, setMenuOpen] = useState(false);
  const [activeSection, setActiveSection] = useState<'home' | 'features' | 'places'>('home');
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
        else setActiveSection('home');
      }
    };

    const updateActiveSection = () => {
      const frame = frameRef.current;
      if (!frame) return;
      const frameTop = frame.getBoundingClientRect().top + window.scrollY;
      const currentPosition = window.scrollY + 150 - frameTop;
      const offsets = sectionOffsets.current;
      if (offsets.attractions !== undefined && currentPosition >= offsets.attractions) {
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
    section: 'home' | 'homepage-features' | 'attractions',
  ) => {
    event.preventDefault();
    setMenuOpen(false);
    setActiveSection(section === 'home' ? 'home' : section === 'homepage-features' ? 'features' : 'places');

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
          aria-label="Bangkok guide home"
        >
          <span className="mark">B</span>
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
          srcDoc={embeddedHomeHtml}
          sandbox="allow-scripts allow-forms allow-popups"
          referrerPolicy="strict-origin-when-cross-origin"
          style={{ display: 'block', width: '100%', height: '900px', border: 0 }}
        />
      </main>
    </div>
  );
}
