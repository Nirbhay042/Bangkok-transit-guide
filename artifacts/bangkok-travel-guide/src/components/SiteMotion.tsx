import { useEffect, useLayoutEffect } from 'react';
import { useLocation } from 'wouter';

const revealSelector = [
  'main > section',
  'main section',
  '.planner-main > *',
  'main > .quick-facts',
  'main > .guide-section',
  '.guide-card',
  '.feature-overview-card',
  '.home-feature-photo-card',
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

const directoryContentSelector = '.guide-grid, .hotel-directory-list, .guide-card, .photo-gallery-intro, .photo-state, .photo-credits-list, .photo-credit-row';

const routeSelector = '.page-shell, .planner-shell, .auth-page, main[style*="min-height: 100dvh"]';
const tiltSelector = [
  '.guide-card',
  '.feature-overview-card',
  '.home-feature-photo-card',
  '.photo-card',
  '.trip-list-card',
  '.saved-place',
  '.post-card',
  '.report-card',
].join(',');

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
    let sceneFrame = 0;
    let tiltFrame = 0;
    let pendingPointer: PointerEvent | null = null;
    let activeTiltTarget: HTMLElement | null = null;
    const finePointer = window.matchMedia('(hover: hover) and (pointer: fine)');

    const clearActiveTilt = () => {
      activeTiltTarget?.style.setProperty('--tilt-x', '0deg');
      activeTiltTarget?.style.setProperty('--tilt-y', '0deg');
      activeTiltTarget = null;
    };

    const applyPointerTilt = () => {
      tiltFrame = 0;
      const event = pendingPointer;
      pendingPointer = null;
      if (!event) return;

      const target = event.target instanceof Element
        ? event.target.closest<HTMLElement>(tiltSelector)
        : null;
      if (!target || target.querySelector('.bangkok-map__canvas') || target.matches('.transit-map')) {
        clearActiveTilt();
        return;
      }
      if (activeTiltTarget !== target) clearActiveTilt();
      activeTiltTarget = target;
      const bounds = target.getBoundingClientRect();
      if (!bounds.width || !bounds.height) return;

      const horizontal = ((event.clientX - bounds.left) / bounds.width - 0.5) * 2;
      const vertical = ((event.clientY - bounds.top) / bounds.height - 0.5) * 2;
      target.style.setProperty('--tilt-x', `${(-vertical * 4.2).toFixed(2)}deg`);
      target.style.setProperty('--tilt-y', `${(horizontal * 5.2).toFixed(2)}deg`);
    };

    const handlePointerMove = (event: PointerEvent) => {
      if (event.pointerType !== 'mouse' || reducedMotion.matches || !finePointer.matches) return;
      pendingPointer = event;
      if (!tiltFrame) tiltFrame = window.requestAnimationFrame(applyPointerTilt);
    };

    const handlePointerOut = (event: PointerEvent) => {
      const leaving = event.target instanceof Element
        ? event.target.closest<HTMLElement>(tiltSelector)
        : null;
      const entering = event.relatedTarget instanceof Element
        ? event.relatedTarget.closest<HTMLElement>(tiltSelector)
        : null;
      if (leaving && leaving !== entering && leaving === activeTiltTarget) clearActiveTilt();
    };

    const updateScene = () => {
      sceneFrame = 0;
      const scrollingElement = document.scrollingElement;
      const maxScroll = Math.max(1, (scrollingElement?.scrollHeight ?? 1) - window.innerHeight);
      const progress = Math.min(1, Math.max(0, (scrollingElement?.scrollTop ?? window.scrollY) / maxScroll));
      // The palette drifts through the site's existing violet / rose identity.
      const hue = 278 + progress * 66;
      root.style.setProperty('--scene-hue', hue.toFixed(2));
      root.style.setProperty('--scene-progress', progress.toFixed(3));
    };

    const requestSceneUpdate = () => {
      if (!sceneFrame) sceneFrame = window.requestAnimationFrame(updateScene);
    };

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
        // Keep WebGL maps on a stable compositor layer; reveal their nearby
        // heading instead of translating the canvas or its containing panel.
        if (target instanceof HTMLElement && target.querySelector('.bangkok-map__canvas')) continue;
        // Directory results are essential page content. Keep them visible even
        // if a browser misses an IntersectionObserver notification.
        const essentialMobileFeatureLink = target.matches('.features-page .feature-overview-card')
          && window.matchMedia('(max-width: 650px)').matches;
        if (target.matches(directoryContentSelector) || essentialMobileFeatureLink) {
          target.classList.add('motion-visible');
          continue;
        }
        if (target.hasAttribute('data-motion-reveal')) {
          // Route changes recreate the observer. A marked element that had not
          // entered view yet must be observed again or it can stay transparent.
          if (!target.classList.contains('motion-visible')) {
            if (!reducedMotion.matches && revealObserver) revealObserver.observe(target);
            else target.classList.add('motion-visible');
          }
          continue;
        }
        target.setAttribute('data-motion-reveal', '');
        let siblingIndex = 0;
        for (let sibling = target.previousElementSibling; sibling; sibling = sibling.previousElementSibling) {
          if (sibling.matches(revealSelector)) siblingIndex += 1;
        }
        if (target instanceof HTMLElement) {
          target.style.setProperty('--motion-stagger', `${Math.min(siblingIndex, 7) * 48}ms`);
        }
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
    updateScene();
    window.addEventListener('scroll', requestSceneUpdate, { passive: true });
    window.addEventListener('resize', requestSceneUpdate, { passive: true });
    document.addEventListener('pointermove', handlePointerMove, { passive: true });
    document.addEventListener('pointerout', handlePointerOut);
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
      window.removeEventListener('scroll', requestSceneUpdate);
      window.removeEventListener('resize', requestSceneUpdate);
      document.removeEventListener('pointermove', handlePointerMove);
      document.removeEventListener('pointerout', handlePointerOut);
      if (sceneFrame) window.cancelAnimationFrame(sceneFrame);
      if (tiltFrame) window.cancelAnimationFrame(tiltFrame);
      clearActiveTilt();
      root.style.removeProperty('--scene-hue');
      root.style.removeProperty('--scene-progress');
      root.classList.remove('motion-enabled');
    };
  }, [pathname]);

  return null;
}
