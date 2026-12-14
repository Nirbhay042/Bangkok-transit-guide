import { useEffect, useMemo, useRef, useState, type MouseEvent } from 'react';
import { useAuth } from '../lib/auth-client';
import { Bell, Menu, X } from 'lucide-react';
import { Link, useLocation } from 'wouter';
import { TransitBrandLockup } from '../components/TransitBrandMark';
import { SettingsMenu } from '../components/SettingsMenu';
import { useLanguage } from '../i18n/LanguageProvider';
import { homePricingTranslations } from '../i18n/homePricingTranslations';
import { trackAnalyticsFeature } from '../lib/siteAnalyticsEvents';
import { PwaInstallHeaderButton } from '../components/PwaInstallHeaderButton';
import {
  getGetPublicSiteSettingsQueryKey,
  getGetSubscriptionAccessPolicyQueryKey,
  useGetPublicSiteSettings,
  useGetSubscriptionAccessPolicy,
} from '@workspace/api-client-react';
import { AppShell } from '../components/AppShell';
import {
  buildMetroPlannerLines,
  buildMetroStationOptions,
  STATION_LINE_LABEL_COLORS,
  STATION_LINE_NAMES,
} from '../data/metro-station-options';
import sourceHtml from '../../../../attached_assets/bangkok_travel_transit_planner_1793294615829.html?raw';

type EmbeddedMessage =
  | { type: 'bkk-home-size'; height: number; sections: Record<string, number> }
  | { type: 'bkk-home-scroll'; id: string; top: number }
  | { type: 'bkk-home-route-search'; from: string; to: string }
  | {
      type: 'bkk-home-feature-navigation';
      path: '/guide/metro' | '/guide/metro/info' | '/guide/food' | '/guide/places' | '/guide/streets' | '/guide/hotels' | '/about' | '/privacy-policy' | '/terms-of-use' | '/feedback' | '/subscribe';
    };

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
    /(<footer\b[\s\S]*?<div class="flex items-center gap-3 mb-4">\s*)<div class="w-8 h-8 rounded-lg bg-bkk-accent flex items-center justify-center text-white text-base font-bold">\s*<i class="fa-solid fa-train"><\/i>\s*<\/div>/,
    (_match, footerBrand: string) =>
      `${footerBrand}<img src="${import.meta.env.BASE_URL}bangkok-transit-guide-symbol.png" alt="" class="w-8 h-8 rounded-lg bg-white p-0.5 object-contain" />`,
  )
  .replace(
    '<li><span class="text-slate-400">Official Fare Matrix Integrated</span></li>',
    '<li><span class="text-slate-400">Official Fare Matrix Integrated</span></li>\n                        <li><a href="#rate-us" class="hover:text-white transition">Rate us</a></li>',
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
    `<style>
      .home-station-picker { position: relative; width: 100%; }
      .home-station-picker .home-station-native { display: none !important; }
      .home-station-picker .home-station-combobox {
        display: block; box-sizing: border-box; width: 100%; min-width: 0;
        padding: 14px 40px 14px 44px; border: 1px solid #e2e8f0; border-radius: 12px;
        background: #f8fafc; color: #1e293b; font-family: inherit; font-size: 16px;
        font-weight: 600; line-height: 1.25; outline: none; text-overflow: ellipsis;
        transition: background .18s, border-color .18s, box-shadow .18s;
      }
      .home-station-picker .home-station-combobox::placeholder { color: #1e293b; opacity: 1; }
      .home-station-picker .home-station-combobox:focus {
        border-color: #3b82f6; background: #fff; box-shadow: 0 0 0 2px rgb(59 130 246 / 20%);
      }
      .home-station-options {
        position: fixed; z-index: 10000;
        box-sizing: border-box; width: 100%; max-height: min(320px, 42vh); overflow: auto;
        display: none; padding: 5px; border: 1px solid #dbe3f0; border-radius: 12px;
        background: #fff; box-shadow: 0 14px 34px rgb(15 23 42 / 18%);
      }
      .home-station-options.is-open { display: block; }
      .home-station-option {
        display: block; width: 100%; padding: 10px 12px; border: 0; border-radius: 8px;
        background: #fff; text-align: left; font-family: inherit; font-size: 14px;
        font-weight: 600; line-height: 1.35; cursor: pointer;
      }
      .home-station-option:hover, .home-station-option:focus-visible { background: #eff6ff; outline: none; }
      .home-station-no-results { padding: 12px; color: #64748b; font-size: 13px; }
      @media (max-width: 640px) {
        .home-station-options { max-height: min(260px, 36vh); }
      }
    </style>
    <script>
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
        const featureDestinations = {
          "#planner": "/guide/metro",
          "#matrix": "/guide/metro",
          "#attractions": "/guide/places",
          "#streets": "/guide/streets",
          "#hotels": "/guide/hotels",
          "#about": "/about",
          "#privacy-policy": "/privacy-policy",
          "#terms-of-use": "/terms-of-use",
          "#rate-us": "/feedback"
        };
        document.querySelectorAll('#homepage-features a[href^="#"], footer a[href^="#"]').forEach((link) => {
          const path = featureDestinations[link.getAttribute("href")];
          if (path) link.dataset.bkkFeaturePath = path;
        });
        document.addEventListener("click", (event) => {
          const featureLink = event.target instanceof Element
            ? event.target.closest("[data-bkk-feature-path]")
            : null;
          if (featureLink) {
            event.preventDefault();
            if (featureLink instanceof HTMLButtonElement && featureLink.disabled) return;
            parent.postMessage({
              type: "bkk-home-feature-navigation",
              path: featureLink.dataset.bkkFeaturePath
            }, "*");
            return;
          }
          const link = event.target instanceof Element ? event.target.closest('a[href^="#"]') : null;
          if (!link) return;
          const id = decodeURIComponent(link.getAttribute("href").slice(1));
          const target = document.getElementById(id);
          if (!target) return;
          event.preventDefault();
          requestParentScroll(target);
        }, true);
        window.addEventListener("message", (event) => {
          if (event.source !== parent || !event.data || event.data.type !== "bkk-home-subscription-policy") return;
          const button = document.querySelector('button[data-bkk-feature-path="/subscribe"]');
          if (!(button instanceof HTMLButtonElement)) return;
          button.disabled = event.data.enabled !== true;
          button.setAttribute("aria-disabled", String(button.disabled));
        });
        window.calculateRoute = (event) => {
          event.preventDefault();
          const from = document.getElementById("from-station")?.value || "";
          const to = document.getElementById("to-station")?.value || "";
          parent.postMessage({ type: "bkk-home-route-search", from, to }, "*");
        };
        const initializeStationPicker = (select) => {
          const picker = select.parentElement;
          if (!picker) return;
          picker.classList.add("home-station-picker");
          select.classList.add("home-station-native");
          select.required = false;
          select.setAttribute("aria-hidden", "true");
          select.tabIndex = -1;

          let input = picker.querySelector(".home-station-combobox");
          let list = document.getElementById(select.id + "-options");
          if (!input) {
            input = document.createElement("input");
            input.type = "text";
            input.className = "home-station-combobox";
            input.placeholder = "Choose a station";
            input.autocomplete = "off";
            input.required = true;
            input.setAttribute("role", "combobox");
            input.setAttribute("aria-autocomplete", "list");
            input.setAttribute("aria-expanded", "false");
            input.setAttribute("aria-label", select.id === "from-station" ? "From station" : "To station");
            input.setAttribute("aria-controls", select.id + "-options");
            select.insertAdjacentElement("afterend", input);
          }
          if (!list) {
            list = document.createElement("div");
            list.id = select.id + "-options";
            list.className = "home-station-options";
            list.setAttribute("role", "listbox");
            document.body.appendChild(list);
          }

          const inputElement = input;
          const listElement = list;
          const syncListPosition = () => {
            const bounds = inputElement.getBoundingClientRect();
            listElement.style.left = bounds.left + "px";
            listElement.style.top = bounds.bottom + 6 + "px";
            listElement.style.width = bounds.width + "px";
            listElement.style.maxHeight = Math.max(64, Math.min(320, window.innerHeight - bounds.bottom - 12)) + "px";
          };
          const closeList = () => {
            listElement.classList.remove("is-open");
            inputElement.setAttribute("aria-expanded", "false");
          };
          const chooseOption = (option) => {
            select.value = option.value;
            inputElement.value = option.textContent || option.value;
            inputElement.setCustomValidity("");
            closeList();
          };
          const renderOptions = () => {
            const query = inputElement.value.trim().toLocaleLowerCase();
            const matches = Array.from(select.options).filter((option) =>
              option.value && (!query || (option.textContent || "").toLocaleLowerCase().includes(query))
            );
            listElement.replaceChildren();
            if (!matches.length) {
              const empty = document.createElement("div");
              empty.className = "home-station-no-results";
              empty.textContent = "No matching stations";
              listElement.appendChild(empty);
              return;
            }
            matches.forEach((option) => {
              const button = document.createElement("button");
              button.type = "button";
              button.className = "home-station-option";
              button.setAttribute("role", "option");
              button.setAttribute("aria-selected", String(select.value === option.value));
              button.textContent = option.textContent || option.value;
              if (option.style.color) button.style.color = option.style.color;
              button.addEventListener("click", () => chooseOption(option));
              button.addEventListener("keydown", (event) => {
                if (event.key !== "ArrowDown" && event.key !== "ArrowUp") return;
                event.preventDefault();
                const options = Array.from(listElement.querySelectorAll("button"));
                const currentIndex = options.indexOf(button);
                const nextIndex = event.key === "ArrowDown"
                  ? Math.min(currentIndex + 1, options.length - 1)
                  : Math.max(currentIndex - 1, 0);
                options[nextIndex]?.focus();
              });
              listElement.appendChild(button);
            });
          };
          const openList = () => {
            renderOptions();
            syncListPosition();
            listElement.classList.add("is-open");
            inputElement.setAttribute("aria-expanded", "true");
          };

          const selectedOption = Array.from(select.options).find((option) => option.value && option.value === select.value);
          inputElement.value = selectedOption?.textContent || "";
          inputElement.setCustomValidity(select.value ? "" : "Choose a station from the suggestions.");

          if (inputElement.dataset.pickerInitialized !== "true") {
            inputElement.addEventListener("focus", openList);
            inputElement.addEventListener("click", openList);
            inputElement.addEventListener("input", () => {
              select.value = "";
              inputElement.setCustomValidity("Choose a station from the suggestions.");
              openList();
            });
            inputElement.addEventListener("keydown", (event) => {
              if (event.key === "Escape") {
                closeList();
                return;
              }
              if (event.key === "ArrowDown") {
                event.preventDefault();
                openList();
                listElement.querySelector("button")?.focus();
              }
              if (event.key === "Enter" && listElement.classList.contains("is-open")) {
                const firstMatch = listElement.querySelector("button");
                if (firstMatch) {
                  event.preventDefault();
                  firstMatch.click();
                }
              }
            });
            document.addEventListener("pointerdown", (event) => {
              if (!picker.contains(event.target) && !listElement.contains(event.target)) closeList();
            }, true);
            window.addEventListener("resize", () => {
              if (listElement.classList.contains("is-open")) syncListPosition();
            });
            window.addEventListener("scroll", () => {
              if (listElement.classList.contains("is-open")) syncListPosition();
            }, true);
            inputElement.dataset.pickerInitialized = "true";
          }
        };
        window.addEventListener("message", (event) => {
          if (event.source !== parent) return;
          if (event.data?.type === "bkk-home-stations" && Array.isArray(event.data.options)) {
            ["from-station", "to-station"].forEach((id) => {
              const select = document.getElementById(id);
              if (!(select instanceof HTMLSelectElement)) return;
              const previousValue = select.dataset.stationOptionsLoaded === "true" ? select.value : "";
              const placeholder = document.createElement("option");
              placeholder.value = "";
              placeholder.textContent = "Choose a station";
              placeholder.disabled = true;
              select.replaceChildren(placeholder);
              event.data.options.forEach((station) => {
                if (typeof station?.name !== "string" || !station.name.trim()) return;
                const option = document.createElement("option");
                option.value = station.name;
                const lines = Array.isArray(station.lines) ? station.lines : [];
                const lineNames = lines.map((line) => line?.name).filter((name) => typeof name === "string");
                option.textContent = lineNames.length
                  ? station.name + " (" + lineNames.join(" / ") + ")"
                  : station.name;
                if (typeof lines[0]?.color === "string") option.style.color = lines[0].color;
                select.appendChild(option);
              });
              select.required = true;
              select.dataset.stationOptionsLoaded = "true";
              select.value = previousValue;
              initializeStationPicker(select);
            });
            return;
          }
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
              <div class="mt-6 flex flex-wrap items-baseline gap-x-3 gap-y-1">
                <span class="text-4xl font-extrabold tracking-tight">$1.99 USD</span>
                <span class="text-sm text-blue-100">${escapeHtml(copy.oneTime)}</span>
              </div>
            </div>
            <div class="p-6 sm:p-8">
              <ul class="space-y-4 text-sm leading-6 text-slate-700">${benefits}</ul>
              <button type="button" disabled aria-disabled="true" data-bkk-feature-path="/subscribe" aria-describedby="pricing-checkout-note" class="mt-7 w-full rounded-xl bg-bkk-accent px-5 py-3 text-sm font-bold text-white transition hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-50 disabled:saturate-50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-bkk-accent">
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
    .replace(/<li><a href="#planner" class="hover:text-white transition">Route Planner<\/a><\/li>\s*/, '')
    .replace(/<section id="about"[\s\S]*?<\/section>/, '')
    .replace(
      '<li><a href="#about" class="hover:text-white transition">About Project</a></li>',
      '<li><a href="#about" class="hover:text-white transition">About</a></li>',
    )
    .replace(
      '<li><a href="#streets" class="hover:text-white transition">Night Markets</a></li>',
      '<li><a href="#streets" class="hover:text-white transition">Night Markets</a></li>\n                        <li><a href="#privacy-policy" class="hover:text-white transition">Privacy Policy</a></li>\n                        <li><a href="#terms-of-use" class="hover:text-white transition">Terms of Use</a></li>',
    )
    .replace(
      'const sectionIds = ["home", "homepage-features", "attractions"];',
      'const sectionIds = ["home", "homepage-features", "attractions", "pricing"];',
    );
}

export default function Home() {
  const { isLoaded, isSignedIn } = useAuth();
  const { locale } = useLanguage();
  const publicSettings = useGetPublicSiteSettings({
    query: {
      queryKey: getGetPublicSiteSettingsQueryKey(),
      staleTime: 60_000,
      refetchOnWindowFocus: false,
    },
  });
  const subscriptionPolicy = useGetSubscriptionAccessPolicy({
    query: {
      queryKey: getGetSubscriptionAccessPolicyQueryKey(),
      staleTime: 15_000,
      refetchInterval: 30_000,
      enabled: publicSettings.data?.maintenanceMode !== true,
    },
  });
  const copy = homePricingTranslations[locale];
  const homeStationOptions = useMemo(() => {
    return buildMetroStationOptions(buildMetroPlannerLines()).map((option) => ({
      name: option.name,
      lines: option.lines.map((line) => ({
        name: STATION_LINE_NAMES[line],
        color: STATION_LINE_LABEL_COLORS[line],
      })),
    }));
  }, []);
  const [menuOpen, setMenuOpen] = useState(false);
  const [activeSection, setActiveSection] = useState<'home' | 'features' | 'places' | 'pricing'>('home');
  const [pathname, setLocation] = useLocation();
  const menuToggleRef = useRef<HTMLButtonElement>(null);
  const navRef = useRef<HTMLElement>(null);
  const frameRef = useRef<HTMLIFrameElement>(null);
  const pendingHomeSectionRef = useRef<string | null>(
    typeof window !== 'undefined'
      && ['homepage-features', 'attractions', 'pricing'].includes(window.location.hash.slice(1))
      ? window.location.hash.slice(1)
      : null,
  );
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

      if (event.data.type === 'bkk-home-route-search') {
        const from = event.data.from.trim();
        const to = event.data.to.trim();
        if (!isLoaded || !isSignedIn) {
          const params = new URLSearchParams();
          if (from) params.set('from', from);
          if (to) params.set('to', to);
          const route = params.toString() ? `/guide/metro?${params.toString()}` : '/guide/metro';
          setLocation(`/sign-in?redirect_url=${encodeURIComponent(route)}`);
          return;
        }
        if (!from || !to) return;
        const params = new URLSearchParams({ from, to });
        const returnTo = `/guide/metro?${params.toString()}`;
        trackAnalyticsFeature('route_planner');
        window.scrollTo({ top: 0, left: 0, behavior: 'instant' });
        setLocation(returnTo);
        return;
      }

      if (event.data.type === 'bkk-home-feature-navigation') {
        const allowedPaths = ['/guide/metro', '/guide/metro/info', '/guide/food', '/guide/places', '/guide/streets', '/guide/hotels', '/about', '/privacy-policy', '/terms-of-use', '/feedback', '/subscribe'];
        if (!allowedPaths.includes(event.data.path)) return;
        const requiresSignIn = ['/guide/metro', '/subscribe'].includes(event.data.path);
        if (requiresSignIn && (!isLoaded || !isSignedIn)) {
          setLocation(`/sign-in?redirect_url=${encodeURIComponent(event.data.path)}`);
          return;
        }
        window.scrollTo({ top: 0, left: 0, behavior: 'instant' });
        setLocation(event.data.path);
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
        else setActiveSection('home');
      }
    };

    const updateActiveSection = () => {
      const frame = frameRef.current;
      if (!frame) return;
      const frameTop = frame.getBoundingClientRect().top + window.scrollY;
      const currentPosition = window.scrollY + 150 - frameTop;
      const offsets = sectionOffsets.current;
      if (offsets.pricing !== undefined && currentPosition >= offsets.pricing) {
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
  }, [isLoaded, isSignedIn, setLocation]);

  const sendHomeStationOptions = () => {
    frameRef.current?.contentWindow?.postMessage({
      type: 'bkk-home-stations',
      options: homeStationOptions,
    }, '*');
  };

  const sendSubscriptionPolicy = () => {
    frameRef.current?.contentWindow?.postMessage({
      type: 'bkk-home-subscription-policy',
      enabled: subscriptionPolicy.data?.enabled === true,
    }, '*');
  };

  const handleHomeFrameLoad = () => {
    sendHomeStationOptions();
    sendSubscriptionPolicy();
    const section = pendingHomeSectionRef.current;
    if (!section) return;
    frameRef.current?.contentWindow?.postMessage({ type: 'bkk-home-goto', id: section }, '*');
    pendingHomeSectionRef.current = null;
    window.history.replaceState(null, '', window.location.pathname + window.location.search);
  };

  useEffect(() => {
    sendHomeStationOptions();
  }, [homeStationOptions]);

  useEffect(() => {
    sendSubscriptionPolicy();
  }, [subscriptionPolicy.data?.enabled]);

  const scrollToTarget = (
    event: MouseEvent<HTMLAnchorElement>,
    section: 'home' | 'homepage-features' | 'attractions' | 'pricing',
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

  if (publicSettings.data?.maintenanceMode) {
    return (
      <AppShell
        eyebrow="Temporarily unavailable"
        title="We’re making improvements"
        intro="Bangkok Transit Guide is in maintenance mode. Please check back soon."
      >
        {null}
      </AppShell>
    );
  }

  return (
    <div className="page-shell" id="top">
      <header className="topbar home-topbar">
        <a
          className="wordmark"
          href="#top"
          onClick={(event) => scrollToTarget(event, 'home')}
          aria-label="Bangkok Transit Guide home"
        >
          <TransitBrandLockup />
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
          className={`top-nav${menuOpen ? ' open' : ''}${!isTraveler ? ' is-guest' : ''}`}
          aria-label={isTraveler ? 'Traveler navigation' : 'Public navigation'}
        >
          <a href="#top" onClick={(event) => scrollToTarget(event, 'home')} aria-current={activeSection === 'home' ? 'page' : undefined} data-testid="link-home">Home</a>
          <a href="#homepage-features" onClick={(event) => scrollToTarget(event, 'homepage-features')} aria-current={activeSection === 'features' ? 'page' : undefined} data-testid="link-features">Features</a>
          <a href="#attractions" onClick={(event) => scrollToTarget(event, 'attractions')} aria-current={activeSection === 'places' ? 'page' : undefined} data-testid="link-attractions">Attractions</a>
          <a href="#pricing" onClick={(event) => scrollToTarget(event, 'pricing')} aria-current={activeSection === 'pricing' ? 'page' : undefined} data-testid="link-pricing">{copy.pricingNav}</a>
          <Link href="/about" onClick={() => setMenuOpen(false)} aria-current={pathname === '/about' ? 'page' : undefined} data-testid="link-about">{copy.aboutNav}</Link>
          {!isTraveler && isLoaded && (
            <>
              <Link href={`/sign-in?redirect_url=${encodeURIComponent('/dashboard')}`} onClick={() => setMenuOpen(false)} data-testid="link-home-guest-map">Map</Link>
              <Link href={`/sign-in?redirect_url=${encodeURIComponent('/trips')}`} onClick={() => setMenuOpen(false)} data-testid="link-home-guest-plan-trip">Plan a trip</Link>
            </>
          )}
          {isTraveler && (
            <Link href="/dashboard" onClick={() => setMenuOpen(false)} data-testid="link-dashboard">Map</Link>
          )}
          {isTraveler && (
            <Link className="home-mobile-menu-link" href="/trips" onClick={() => setMenuOpen(false)} data-testid="link-home-mobile-plan-trip">
              Plan a trip
            </Link>
          )}
        </nav>
        {isTraveler ? (
          <div className="home-nav-actions">
            <PwaInstallHeaderButton />
            <Link className="home-icon-action" href="/notifications" aria-label="Notifications" title="Notifications" data-testid="link-home-notifications">
              <Bell size={18} aria-hidden="true" />
            </Link>
            <SettingsMenu />
          </div>
        ) : isLoaded && !isSignedIn && (
          <div className="home-nav-actions">
            <PwaInstallHeaderButton />
            <Link className="home-icon-action" href="/notifications" aria-label="Notifications" title="Notifications" data-testid="link-home-notifications">
              <Bell size={18} aria-hidden="true" />
            </Link>
            <div className="auth-actions" aria-label="Account">
              <Link className="auth-link-sign-in" href="/sign-in" data-testid="link-sign-in">Sign in</Link>
              <Link className="auth-link-sign-up" href="/sign-up" data-testid="link-sign-up">Sign up</Link>
            </div>
            <SettingsMenu />
          </div>
        )}
      </header>
      <main id="main-content" tabIndex={-1}>
        <iframe
          key={frameKey}
          ref={frameRef}
          className="provided-homepage-frame"
          title="Bangkok Travel and Transit Planner homepage"
          srcDoc={buildHomeDocument(locale)}
          onLoad={handleHomeFrameLoad}
          sandbox="allow-scripts allow-forms allow-popups"
          referrerPolicy="strict-origin-when-cross-origin"
          style={{ display: 'block', width: '100%', height: '900px', border: 0 }}
        />
      </main>
    </div>
  );
}
