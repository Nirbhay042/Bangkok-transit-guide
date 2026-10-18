import { useEffect, useLayoutEffect } from 'react';
import { useLocation } from 'wouter';

const revealSelector = [
  'main > section',
  'main section',
  '.planner-main > *',
  'main > .quick-facts',
  'main > .guide-section',
  '.guide-card',
  '.photo-card',
  '.trip-list-card',
  'article',
  '.saved-place',
  '.profile-card',
  '.points-card',
  '.create-option',
  '.report-card',
  '.post-card',
  '.comment-card',
  '.day-card',
  '.stop-card',
  '.bangkok-map__canvas',
  '.transit-map',
  '.empty-panel',
  '.photo-state',
  '.section-head',
  '.planner-heading',
  '.profile-section-head',
  '.photo-gallery-intro',
  '.photo-results-line',
  '.photo-pagination',
  '.recommendation-strip',
  '.neighborhood-strip',
  '.transit-callout',
  '.nearby-section',
  '.trip-list',
].join(',');

const routeSelector = '.page-shell, .planner-shell, .auth-page';

function restoreRouteScrollPosition() {
  const targetId = window.location.hash.slice(1);
  const target = targetId ? document.getElementById(decodeURIComponent(targetId)) : null;

  if (target) {
    target.classList.add('motion-visible');
    window.requestAnimationFrame(() => {
      const top = target.getBoundingClientRect().top + window.scrollY;
      window.scrollTo({ top, left: 0, behavior: 'instant' });
    });
    return;
  }

  window.scrollTo({ top: 0, left: 0, behavior: 'instant' });
}

/**
 * Shared, progressive enhancement for page depth and route transitions.
 * It observes added nodes as well as the initial document so API-driven lists
 * receive the same reveal treatment without coupling motion to page logic.
 */
export function SiteMotion() {
  const [pathname] = useLocation();

  useLayoutEffect(() => {
    restoreRouteScrollPosition();
  }, [pathname]);

  useEffect(() => {
    const root = document.documentElement;
    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
    let revealObserver: IntersectionObserver | undefined;
    let mutationObserver: MutationObserver | undefined;
    let observedRoute: HTMLElement | null = null;

    const setRoute = () => {
      const nextRoute = document.querySelector<HTMLElement>(routeSelector);
      if (observedRoute && observedRoute !== nextRoute) {
        observedRoute.classList.remove('motion-route-enter');
      }
      if (!nextRoute || nextRoute === observedRoute) return;
      observedRoute = nextRoute;
      nextRoute.classList.remove('motion-route-enter');
      if (!reducedMotion.matches) {
        // Restart the entrance when the URL changes, without affecting layout.
        void nextRoute.offsetWidth;
        nextRoute.classList.add('motion-route-enter');
      }
    };

    const prepare = (scope: ParentNode) => {
      const targets: Element[] = [];
      if (scope instanceof Element && scope.matches(revealSelector)) targets.push(scope);
      targets.push(...Array.from(scope.querySelectorAll(revealSelector)));
      for (const target of targets) {
        if (target.hasAttribute('data-motion-reveal')) continue;
        target.setAttribute('data-motion-reveal', '');
        if (!reducedMotion.matches && revealObserver) revealObserver.observe(target);
        else target.classList.add('motion-visible');
      }
      setRoute();
    };

    if (reducedMotion.matches || !('IntersectionObserver' in window)) {
      root.classList.remove('motion-enabled');
      prepare(document);
      return () => {
        root.classList.remove('motion-enabled');
      };
    }

    revealObserver = new IntersectionObserver((entries, observer) => {
      for (const entry of entries) {
        if (!entry.isIntersecting) continue;
        entry.target.classList.add('motion-visible');
        observer.unobserve(entry.target);
      }
    }, { threshold: 0.02, rootMargin: '0px 0px 100px 0px' });

    root.classList.add('motion-enabled');
    prepare(document);
    mutationObserver = new MutationObserver((records) => {
      for (const record of records) {
        for (const node of Array.from(record.addedNodes)) {
          if (node instanceof Element) prepare(node);
        }
      }
    });
    mutationObserver.observe(document.body, { childList: true, subtree: true });

    return () => {
      mutationObserver?.disconnect();
      revealObserver?.disconnect();
      root.classList.remove('motion-enabled');
    };
  }, [pathname]);

  return null;
}
