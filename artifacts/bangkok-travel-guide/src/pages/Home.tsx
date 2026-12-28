import { useEffect, useMemo, useRef, useState, type MouseEvent } from 'react';
import { useAuth } from '../lib/auth-client';
import { Bell, Crown, Menu, UserRound, X } from 'lucide-react';
import { Link, useLocation } from 'wouter';
import { TransitBrandLockup } from '../components/TransitBrandMark';
import { SettingsMenu } from '../components/SettingsMenu';
import { AdminPageLink } from '../components/ProfileMenu';
import { getStaticTranslation, useLanguage } from '../i18n/LanguageProvider';
import { homePricingTierTranslations, homePricingTranslations } from '../i18n/homePricingTranslations';
import { trackAnalyticsFeature } from '../lib/siteAnalyticsEvents';
import { useLocalCurrency } from '../lib/currencyDisplay';
import { PwaInstallHeaderButton } from '../components/PwaInstallHeaderButton';
import {
  getGetPublicSiteSettingsQueryKey,
  getGetPremiumPassConfigQueryKey,
  getGetSubscriptionAccessPolicyQueryKey,
  useGetPublicSiteSettings,
  useGetPremiumPassConfig,
  useGetSubscriptionAccessPolicy,
} from '@workspace/api-client-react';
import { AppShell } from '../components/AppShell';
import { useAdminAccess } from '../hooks/useAdminAccess';
import homeEmbedStyles from './home-embed.css?inline';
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
      path: '/guide/metro' | '/guide/metro/info' | '/guide/restaurants' | '/guide/hotels' | '/bus' | '/plan-a-trip' | '/about' | '/privacy-policy' | '/terms-of-use' | '/feedback' | '/subscribe';
      plan?: 'plus' | 'pro';
    };

type HomePricingView = {
  status: 'loading' | 'ready' | 'unavailable';
  plusCurrent: string;
  plusOriginal: string;
  proCurrent: string;
  proOriginal: string;
};

function formatHomePricingAmount(amount: number, currency: string, locale: string) {
  try {
    return new Intl.NumberFormat(locale, { style: 'currency', currency }).format(amount);
  } catch {
    return `${currency} ${amount.toFixed(2)}`;
  }
}

const mobileGuideMenuItems = [
  { slug: 'hotels', href: '/guide/hotels', label: 'Hotels' },
  { slug: 'metro', href: '/guide/metro', label: 'Metro' },
  { slug: 'bus', href: '/bus', label: 'Bus' },
  { slug: 'restaurants', href: '/guide/restaurants', label: 'Restaurants' },
] as const;

const embeddedHomeHtml = sourceHtml
  .replace(/<script src="https:\/\/cdn\.tailwindcss\.com"><\/script>/i, '')
  .replace(
    /<script>\s*tailwind\.config\s*=\s*\{[\s\S]*?<\/script>/i,
    '',
  )
  .replace('</head>', `<style id="bkk-home-bundled-styles">${homeEmbedStyles}</style>\n</head>`)
  .replace(/<title>[\s\S]*?<\/title>/i, '<title>Bangkok Travel & Transit Planner</title>')
  .replace(
    /<!-- Card 2 -->[\s\S]*?(?=<!-- Card 4 -->)/,
    `<div class="bg-white rounded-2xl p-6 shadow-sm border border-slate-200/80 group flex flex-col justify-between">
                    <div>
                        <div class="w-14 h-14 rounded-2xl bg-slate-100 text-bkk-accent flex items-center justify-center text-2xl font-bold mb-6">
                            <i class="fa-solid fa-bus"></i>
                        </div>
                        <h3 class="text-xl font-bold text-slate-800 mb-3">Bangkok Bus Routes</h3>
                        <p class="text-slate-600 text-sm leading-relaxed mb-6">Search bus stops, route numbers, operators, and available route details.</p>
                    </div>
                    <a href="#bus" class="inline-flex items-center gap-2 text-sm font-bold text-bkk-accent">
                        <span>Find bus routes</span> <i class="fa-solid fa-arrow-right text-xs"></i>
                    </a>
                </div>

                <div class="bg-white rounded-2xl p-6 shadow-sm border border-slate-200/80 group flex flex-col justify-between">
                    <div>
                        <div class="w-14 h-14 rounded-2xl bg-orange-100 text-orange-600 flex items-center justify-center text-2xl font-bold mb-6">
                            <i class="fa-solid fa-utensils"></i>
                        </div>
                        <h3 class="text-xl font-bold text-slate-800 mb-3">Bangkok Restaurants</h3>
                        <p class="text-slate-600 text-sm leading-relaxed mb-6">Discover Bangkok restaurants, cafés, and street food by area.</p>
                    </div>
                    <a href="#restaurants" class="inline-flex items-center gap-2 text-sm font-bold text-orange-600">
                        <span>Explore restaurants</span> <i class="fa-solid fa-arrow-right text-xs"></i>
                    </a>
                </div>

                `,
  )
  .replace(/<li><a href="#attractions"[^>]*>[\s\S]*?<\/a><\/li>/g, '<li><a href="#bus" class="hover:text-white transition">Bus Routes</a></li>')
  .replace(/<li><a href="#streets"[^>]*>[\s\S]*?<\/a><\/li>/g, '')
  .replace(/<a href="#attractions"[^>]*>[\s\S]*?<\/a>/g, '')
  .replace(/<a href="#streets"[^>]*>[\s\S]*?<\/a>/g, '')
  .replace(
    /Bangkok Travel\s*&\s*<br[^>]*\/>\s*<span[^>]*>Transit Planner<\/span>/,
    'Bangkok Travel & <br class="hidden sm:inline"/><span class="bg-gradient-to-r from-blue-400 via-pink-400 to-purple-400 bg-clip-text text-transparent">Transit Planner</span>',
  )
  .replaceAll('About Bangkok Transit Planner', 'About Bangkok Transit Guide')
  .replaceAll('18,336', '28,116')
  .replaceAll('verified transit routes', 'verified transit fare pairs')
  .replace(
    /Full coverage across 28,116 route pairs\. Includes BTS, MRT Blue, Purple, Pink, Yellow, SRT Red Lines, Gold Line & ARL\./,
    'Includes 28,116+ verified station-to-station fare pairs across BTS, MRT, SRT and Airport Rail Link lines.',
  )
  .replace(
    /over <strong>28,116 station-to-station route pairs<\/strong>, we empower travelers and locals with exact fares, primary path recommendations, and alternate line interchanges\./,
    'over <strong>28,116 verified station-to-station fare pairs</strong>, we help travelers compare route details and available interchanges.',
  )
  .replace('Mapped Routes', 'Verified Fare Pairs')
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
        padding: 14px 76px 14px 44px; border: 1px solid #e2e8f0; border-radius: 12px;
        background: #f8fafc; color: #1e293b; font-family: inherit; font-size: 16px;
        font-weight: 600; line-height: 1.25; outline: none; text-overflow: ellipsis;
        transition: background .18s, border-color .18s, box-shadow .18s;
      }
      .home-station-picker .home-station-combobox::placeholder { color: #1e293b; opacity: 1; }
      .home-station-picker .home-station-combobox:focus {
        border-color: #3b82f6; background: #fff; box-shadow: 0 0 0 2px rgb(59 130 246 / 20%);
      }
      .home-station-picker .home-station-picker-controls {
        position: absolute; z-index: 1; top: 50%; right: 6px; display: flex;
        align-items: center; gap: 2px; transform: translateY(-50%);
      }
      .home-station-picker .home-station-picker-control {
        display: grid; width: 30px; height: 32px; place-items: center;
        padding: 0; border: 0; border-radius: 8px; background: transparent;
        color: #64748b; cursor: pointer; font: 600 18px/1 var(--app-font-sans, sans-serif);
      }
      .home-station-picker .home-station-picker-control:hover,
      .home-station-picker .home-station-picker-control:focus-visible {
        outline: none; background: #e8eef7; color: #1e293b;
      }
      .home-station-picker .home-station-toggle { position: relative; top: -2px; font-size: 25px; }
      .home-station-picker .home-station-clear[hidden] { display: none; }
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
        const sectionIds = ["home", "homepage-features"];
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
          "#bus": "/bus",
          "#restaurants": "/guide/restaurants",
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
              path: featureLink.dataset.bkkFeaturePath,
              plan: featureLink.dataset.bkkSubscriptionPlan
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
        let pricingLimitsEnabled = false;
        let pricingPolicyReady = false;
        const pricingReady = document.querySelector("#pricing")?.dataset.pricingReady === "true";
        const setPricingHidden = (selector, hidden) => {
          document.querySelectorAll(selector).forEach((element) => {
            element.hidden = hidden;
            element.style.display = hidden ? "none" : "";
          });
        };
        const updatePricingCards = () => {
          const status = document.querySelector("#pricing [data-pricing-status]");
          if (status instanceof HTMLElement) {
            const statusText = !pricingPolicyReady
              ? status.dataset.policyPendingText
              : !pricingLimitsEnabled
                ? status.dataset.freeText
                : pricingReady
                  ? status.dataset.readyText
                  : document.querySelector("#pricing")?.dataset.pricingState === "loading"
                    ? status.dataset.loadingText
                    : status.dataset.unavailableText;
            if (statusText) status.textContent = statusText;
          }
          const fullFreeAccess = pricingPolicyReady && !pricingLimitsEnabled;
          const showPaidPricing = pricingPolicyReady && pricingLimitsEnabled;
          setPricingHidden("[data-pricing-paid-details]", !showPaidPricing);
          setPricingHidden("[data-free-access-features]", fullFreeAccess);
          setPricingHidden("[data-full-access-features]", !fullFreeAccess);
          setPricingHidden("[data-free-forever]", fullFreeAccess);
          setPricingHidden("[data-full-access-offer]", !fullFreeAccess);
          setPricingHidden("[data-pricing-description]", fullFreeAccess);
          setPricingHidden("[data-free-access-description]", !fullFreeAccess);
          document.querySelectorAll("#pricing button[data-pricing-paid]").forEach((button) => {
            if (!(button instanceof HTMLButtonElement)) return;
            button.disabled = !pricingReady || !pricingPolicyReady || !pricingLimitsEnabled;
            button.setAttribute("aria-disabled", String(button.disabled));
            if (!button.disabled) {
              button.dataset.bkkFeaturePath = "/subscribe";
              button.dataset.bkkSubscriptionPlan = button.dataset.pricingPlan;
            } else {
              button.removeAttribute("data-bkk-feature-path");
              button.removeAttribute("data-bkk-subscription-plan");
            }
          });
        };
        window.addEventListener("message", (event) => {
          if (event.source !== parent || !event.data || event.data.type !== "bkk-home-subscription-policy") return;
          pricingPolicyReady = event.data.ready === true;
          pricingLimitsEnabled = event.data.enabled === true;
          updatePricingCards();
        });
        updatePricingCards();
        const pricingCard = document.querySelector("#pricing [data-pricing-card]");
        const pricingFireworks = document.querySelector("#pricing .pricing-fireworks-layer");
        if (pricingCard && pricingFireworks && !window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
          let fireworksPlayed = false;
          window.addEventListener("message", (event) => {
            if (event.source !== parent || !event.data || event.data.type !== "bkk-home-viewport" || fireworksPlayed) return;
            if (typeof event.data.frameTop !== "number" || typeof event.data.viewportHeight !== "number") return;
            const cardRect = pricingCard.getBoundingClientRect();
            const cardTop = event.data.frameTop + cardRect.top;
            const cardBottom = cardTop + cardRect.height;
            if (cardTop < event.data.viewportHeight * 0.9 && cardBottom > event.data.viewportHeight * 0.1) {
              fireworksPlayed = true;
              pricingFireworks.classList.add("is-active");
            }
          });
        }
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
          picker.querySelector(".fa-chevron-down")?.remove();
          let controls = picker.querySelector(".home-station-picker-controls");
          if (!controls) {
            controls = document.createElement("div");
            controls.className = "home-station-picker-controls";
            const clearButton = document.createElement("button");
            clearButton.type = "button";
            clearButton.className = "home-station-picker-control home-station-clear";
            clearButton.setAttribute("aria-label", "Clear " + (select.id === "from-station" ? "From" : "To") + " station");
            clearButton.textContent = "×";
            const toggleButton = document.createElement("button");
            toggleButton.type = "button";
            toggleButton.className = "home-station-picker-control home-station-toggle";
            toggleButton.setAttribute("aria-label", "Show " + (select.id === "from-station" ? "From" : "To") + " station choices");
            toggleButton.setAttribute("aria-expanded", "false");
            toggleButton.textContent = "⌄";
            controls.append(clearButton, toggleButton);
            inputElement.insertAdjacentElement("afterend", controls);
          }
          const clearButton = controls.querySelector(".home-station-clear");
          const toggleButton = controls.querySelector(".home-station-toggle");
          const updateControls = () => {
            clearButton.hidden = !select.value && !inputElement.value;
            const isOpen = listElement.classList.contains("is-open");
            toggleButton.setAttribute("aria-expanded", String(isOpen));
            toggleButton.textContent = isOpen ? "⌃" : "⌄";
          };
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
            updateControls();
          };
          const chooseOption = (option) => {
            select.value = option.value;
            inputElement.value = option.textContent || option.value;
            inputElement.setCustomValidity("");
            closeList();
            updateControls();
          };
          const renderOptions = (showAll = false) => {
            const query = showAll ? "" : inputElement.value.trim().toLocaleLowerCase();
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
          const openList = (showAll = false) => {
            renderOptions(showAll);
            syncListPosition();
            listElement.classList.add("is-open");
            inputElement.setAttribute("aria-expanded", "true");
            updateControls();
          };

          const selectedOption = Array.from(select.options).find((option) => option.value && option.value === select.value);
          inputElement.value = selectedOption?.textContent || "";
          inputElement.setCustomValidity(select.value ? "" : "Choose a station from the suggestions.");
          updateControls();

          if (inputElement.dataset.pickerInitialized !== "true") {
            inputElement.addEventListener("focus", () => openList(Boolean(select.value)));
            inputElement.addEventListener("click", () => openList(Boolean(select.value)));
            inputElement.addEventListener("input", () => {
              select.value = "";
              inputElement.setCustomValidity("Choose a station from the suggestions.");
              updateControls();
              openList();
            });
            clearButton.addEventListener("click", () => {
              select.value = "";
              inputElement.value = "";
              inputElement.setCustomValidity("Choose a station from the suggestions.");
              closeList();
              inputElement.focus();
            });
            toggleButton.addEventListener("click", () => {
              if (listElement.classList.contains("is-open")) closeList();
              else openList(true);
            });
            inputElement.addEventListener("keydown", (event) => {
              if (event.key === "Escape") {
                closeList();
                return;
              }
              if (event.key === "ArrowDown") {
                event.preventDefault();
                openList(Boolean(select.value));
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

// Vecteezy photo 29631461 is used under its Free License with visible credit for digital use.
function buildPricingSection(locale: keyof typeof homePricingTranslations, pricing: HomePricingView) {
  const tiers = homePricingTierTranslations[locale];
  const statusText = pricing.status === 'ready'
    ? tiers.checkoutNotice
    : pricing.status === 'unavailable'
      ? tiers.priceUnavailable
      : tiers.loadingPrice;
  const featureList = (features: string[]) => features.map((feature) => `
    <li class="flex items-start gap-2.5 text-sm leading-5 text-slate-700">
      <span class="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-emerald-100 text-emerald-700" aria-hidden="true">
        <i class="fa-solid fa-check text-[10px]"></i>
      </span>
      <span>${escapeHtml(feature)}</span>
    </li>`).join('');

  return `
    <section id="pricing" data-pricing-ready="${pricing.status === 'ready'}" data-pricing-state="${pricing.status}" class="py-16 sm:py-20 bg-slate-100/70 border-y border-slate-200">
      <style>
        @keyframes pricing-rocket-rise {
          0% { opacity: 0; transform: translateY(42px) scaleY(.25); }
          18% { opacity: 1; }
          82% { opacity: 1; transform: translateY(-58px) scaleY(1); }
          100% { opacity: 0; transform: translateY(-58px) scaleY(.7); }
        }
        @keyframes pricing-spark-burst {
          0% { opacity: 0; transform: translate(-50%, -50%) scale(.2); }
          16% { opacity: 1; }
          100% { opacity: 0; transform: translate(calc(-50% + var(--spark-x)), calc(-50% + var(--spark-y))) scale(.25); }
        }
        @keyframes pricing-burst-ring {
          0%, 48% { opacity: 0; transform: scale(.08) rotate(0deg); }
          61% { opacity: 1; }
          100% { opacity: 0; transform: scale(1.35) rotate(24deg); }
        }
        .pricing-card-shell { position: relative; isolation: isolate; margin: 0 auto; max-width: 72rem; padding: 1.5rem 0; }
        .pricing-tier-card { min-height: 100%; }
        .pricing-fireworks-layer { position: absolute; inset: -2rem -1.5rem; z-index: 0; pointer-events: none; }
        .pricing-firework { position: absolute; width: 0; height: 0; }
        .pricing-firework-a { top: 50%; left: 0; --launch-delay: 0s; }
        .pricing-firework-b { top: 50%; right: 0; --launch-delay: .42s; }
        .pricing-launch { position: absolute; top: -3.8rem; left: -1px; width: 2px; height: 3.6rem; border-radius: 999px; background: linear-gradient(to top, transparent, #fff7ed 68%, #fbbf24); box-shadow: 0 0 10px #fbbf24; opacity: 0; transform-origin: center bottom; }
        .pricing-burst-ring { position: absolute; top: -5.2rem; left: -5.2rem; width: 10.4rem; height: 10.4rem; border-radius: 50%; background: radial-gradient(circle, #fff 0 2%, var(--burst-color) 3% 5%, transparent 7%), repeating-conic-gradient(var(--burst-color) 0deg 4deg, transparent 4deg 20deg); filter: drop-shadow(0 0 12px var(--burst-color)); opacity: 0; }
        .pricing-spark { position: absolute; top: 0; left: 0; width: 7px; height: 7px; border-radius: 999px; background: var(--spark-color); box-shadow: 0 0 16px 3px var(--spark-color); opacity: 0; }
        .pricing-fireworks-layer.is-active .pricing-launch { animation: pricing-rocket-rise 720ms cubic-bezier(.2,.8,.3,1) var(--launch-delay) both; }
        .pricing-fireworks-layer.is-active .pricing-spark { animation: pricing-spark-burst 920ms ease-out calc(var(--launch-delay) + 620ms) both; }
        .pricing-fireworks-layer.is-active .pricing-burst-ring { animation: pricing-burst-ring 1.6s ease-out calc(var(--launch-delay) + 480ms) both; }
        @media (prefers-reduced-motion: reduce) { .pricing-fireworks-layer { display: none !important; } }
      </style>
      <div class="mx-auto max-w-5xl px-4 sm:px-6 lg:px-8">
        <div class="mx-auto mb-8 max-w-2xl text-center">
          <span class="mb-3 inline-flex rounded-full border border-blue-200 bg-blue-50 px-3 py-1 text-xs font-bold uppercase tracking-widest text-bkk-accent">${escapeHtml(tiers.eyebrow)}</span>
          <h2 class="text-3xl font-extrabold tracking-tight text-slate-900 sm:text-4xl">${escapeHtml(tiers.heading)}</h2>
          <p data-pricing-description class="mt-3 text-sm leading-6 text-slate-600 sm:text-base">${escapeHtml(tiers.description)}</p>
          <p data-free-access-description hidden class="mt-3 text-sm font-semibold leading-6 text-emerald-800 sm:text-base">For a limited time, everyone gets full access to every website feature completely free.</p>
        </div>
        <div class="pricing-card-shell">
          <div class="pricing-fireworks-layer" aria-hidden="true">
            <div class="pricing-firework pricing-firework-a">
              <span class="pricing-launch"></span>
              <span class="pricing-burst-ring" style="--burst-color:#fbbf24"></span>
              <i class="pricing-spark" style="--spark-x:0px;--spark-y:-76px;--spark-color:#fde047"></i><i class="pricing-spark" style="--spark-x:52px;--spark-y:-52px;--spark-color:#fb7185"></i><i class="pricing-spark" style="--spark-x:76px;--spark-y:0px;--spark-color:#fbbf24"></i><i class="pricing-spark" style="--spark-x:52px;--spark-y:52px;--spark-color:#fff7ed"></i><i class="pricing-spark" style="--spark-x:0px;--spark-y:76px;--spark-color:#fb7185"></i><i class="pricing-spark" style="--spark-x:-52px;--spark-y:52px;--spark-color:#fde047"></i><i class="pricing-spark" style="--spark-x:-76px;--spark-y:0px;--spark-color:#fff7ed"></i><i class="pricing-spark" style="--spark-x:-52px;--spark-y:-52px;--spark-color:#fbbf24"></i>
            </div>
            <div class="pricing-firework pricing-firework-b">
              <span class="pricing-launch"></span>
              <span class="pricing-burst-ring" style="--burst-color:#34d399"></span>
              <i class="pricing-spark" style="--spark-x:0px;--spark-y:-76px;--spark-color:#fff7ed"></i><i class="pricing-spark" style="--spark-x:52px;--spark-y:-52px;--spark-color:#fbbf24"></i><i class="pricing-spark" style="--spark-x:76px;--spark-y:0px;--spark-color:#34d399"></i><i class="pricing-spark" style="--spark-x:52px;--spark-y:52px;--spark-color:#fde047"></i><i class="pricing-spark" style="--spark-x:0px;--spark-y:76px;--spark-color:#fb7185"></i><i class="pricing-spark" style="--spark-x:-52px;--spark-y:52px;--spark-color:#fff7ed"></i><i class="pricing-spark" style="--spark-x:-76px;--spark-y:0px;--spark-color:#fde047"></i><i class="pricing-spark" style="--spark-x:-52px;--spark-y:-52px;--spark-color:#34d399"></i>
            </div>
          </div>
          <div data-pricing-card class="relative z-10 grid gap-4 lg:grid-cols-3">
            <article class="pricing-tier-card flex flex-col rounded-3xl border border-slate-200 bg-white p-6 shadow-xl shadow-slate-900/5 sm:p-7" data-testid="home-pricing-free">
              <div class="flex items-start justify-between gap-3">
                 <div><h3 class="text-2xl font-extrabold text-slate-900">Free</h3></div>
                 <span data-free-forever class="shrink-0 rounded-full bg-emerald-50 px-3 py-1 text-xs font-bold text-emerald-800">${escapeHtml(tiers.freeForever)}</span>
              </div>
               <p data-full-access-offer hidden class="mt-4 rounded-xl border-2 border-emerald-300 bg-emerald-50 px-4 py-3 text-center shadow-sm">
                 <span class="block text-xs font-extrabold uppercase tracking-wide text-emerald-800">Limited-time bumper offer</span>
                 <span class="mt-1 block text-sm font-bold leading-5 text-emerald-950">Get full access completely free.</span>
               </p>
              <p class="mt-3 text-sm font-semibold text-emerald-800">Free</p>
               <ul data-free-access-features class="mt-5 flex-1 space-y-3">${featureList(tiers.freeFeatures)}</ul>
               <ul data-full-access-features hidden class="mt-5 flex-1 space-y-3">${featureList(tiers.premiumFeatures)}</ul>
              <button type="button" data-bkk-feature-path="/guide/hotels" class="mt-6 w-full rounded-xl border border-slate-300 bg-white px-5 py-3 text-sm font-bold text-slate-800 transition hover:bg-slate-50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-bkk-accent" data-testid="button-home-pricing-free">
                ${escapeHtml(tiers.continueFree)}
              </button>
            </article>
            <article class="pricing-tier-card flex flex-col rounded-3xl border border-blue-200 bg-white p-6 shadow-xl shadow-slate-900/5 sm:p-7" data-testid="home-pricing-plus">
              <div class="flex items-start justify-between gap-3">
                <div><p class="text-xs font-bold uppercase tracking-[0.16em] text-bkk-accent">${escapeHtml(tiers.sevenDayAccess)}</p><h3 class="mt-2 text-2xl font-extrabold text-slate-900">Plus</h3></div>
              </div>
                 <div data-pricing-paid-details hidden>
                   <div class="mt-4 flex flex-wrap items-center gap-2">
                     <del class="text-sm font-semibold text-slate-500" data-pricing-value="plus-original">${escapeHtml(pricing.plusOriginal)}</del>
                     <span class="rounded-full bg-emerald-50 px-3 py-1 text-xs font-extrabold text-emerald-800">24% ${escapeHtml(tiers.discountSuffix)}</span>
                   </div>
                   <p class="mt-1 text-4xl font-extrabold tracking-tight text-slate-900" data-pricing-value="plus-current">${escapeHtml(pricing.plusCurrent)}</p>
                   <p class="mt-1 text-xs text-slate-500" data-pricing-value="plus-base">${escapeHtml(tiers.basePriceNote.replace('{price}', '99').replace('{days}', '7'))}</p>
                   <p class="mt-4 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs font-bold leading-5 text-amber-900">${escapeHtml(tiers.limitedOffer)}</p>
                 </div>
              <ul class="mt-5 flex-1 space-y-3">${featureList(tiers.premiumFeatures)}</ul>
                 <button type="button" disabled aria-disabled="true" data-pricing-paid data-pricing-cta data-pricing-plan="plus" class="mt-6 w-full rounded-xl bg-bkk-accent px-5 py-3 text-sm font-bold text-white transition hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-50 disabled:saturate-50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-bkk-accent" data-testid="button-home-pricing-plus">
                ${escapeHtml(tiers.choosePlus)}
              </button>
            </article>
            <article class="pricing-tier-card relative flex flex-col rounded-3xl border-2 border-amber-400 bg-white p-6 shadow-xl shadow-amber-900/10 sm:p-7" data-testid="home-pricing-pro">
               <span data-pricing-paid-details hidden class="absolute -top-3 right-6 rounded-full bg-amber-400 px-3 py-1 text-xs font-extrabold uppercase tracking-wide text-amber-950">${escapeHtml(tiers.bestValue)}</span>
              <div class="flex items-start justify-between gap-3">
                <div><p class="text-xs font-bold uppercase tracking-[0.16em] text-amber-700">${escapeHtml(tiers.fourteenDayAccess)}</p><h3 class="mt-2 text-2xl font-extrabold text-slate-900">Pro</h3></div>
              </div>
                 <div data-pricing-paid-details hidden>
                   <div class="mt-4 flex flex-wrap items-center gap-2">
                     <del class="text-sm font-semibold text-slate-500" data-pricing-value="pro-original">${escapeHtml(pricing.proOriginal)}</del>
                     <span class="rounded-full bg-emerald-50 px-3 py-1 text-xs font-extrabold text-emerald-800">25% ${escapeHtml(tiers.discountSuffix)}</span>
                   </div>
                   <p class="mt-1 text-4xl font-extrabold tracking-tight text-slate-900" data-pricing-value="pro-current">${escapeHtml(pricing.proCurrent)}</p>
                   <p class="mt-1 text-xs text-slate-500" data-pricing-value="pro-base">${escapeHtml(tiers.basePriceNote.replace('{price}', '149').replace('{days}', '14'))}</p>
                   <p class="mt-4 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs font-bold leading-5 text-amber-900">${escapeHtml(tiers.limitedOffer)}</p>
                 </div>
              <ul class="mt-5 flex-1 space-y-3">${featureList(tiers.premiumFeatures)}</ul>
                 <button type="button" disabled aria-disabled="true" data-pricing-paid data-pricing-cta data-pricing-plan="pro" class="mt-6 w-full rounded-xl bg-amber-500 px-5 py-3 text-sm font-bold text-white transition hover:bg-amber-600 disabled:cursor-not-allowed disabled:opacity-50 disabled:saturate-50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-500" data-testid="button-home-pricing-pro">
                ${escapeHtml(tiers.choosePro)}
              </button>
            </article>
          </div>
          <p class="relative z-10 mx-auto mt-4 max-w-2xl text-center text-xs leading-5 text-slate-500"
            data-pricing-status
            data-loading-text="${escapeHtml(tiers.loadingPrice)}"
            data-policy-pending-text="Checking available access…"
            data-ready-text="${escapeHtml(tiers.checkoutNotice)}"
            data-free-text="${escapeHtml(tiers.freeAccessNotice)}"
            data-unavailable-text="${escapeHtml(tiers.priceUnavailable)}">${escapeHtml(statusText)}</p>
        </div>
      </div>
    </section>`;
}

function buildHomeDocument(locale: keyof typeof homePricingTranslations, pricing: HomePricingView) {
  return embeddedHomeHtml
    .replace('    <!-- About Us Section -->', `${buildPricingSection(locale, pricing)}\n    <!-- About Us Section -->`)
    .replace(/<li><a href="#planner" class="hover:text-white transition">Route Planner<\/a><\/li>\s*/, '')
    .replace(/<section id="about"[\s\S]*?<\/section>/, '')
    .replace(
      '<li><a href="#about" class="hover:text-white transition">About Project</a></li>',
      '<li><a href="#about" class="hover:text-white transition">About</a></li>',
    )
    .replace(
      '<li><a href="#matrix" class="hover:text-white transition">Full Route Matrix</a></li>',
      '<li><a href="#matrix" class="hover:text-white transition">Full Route Matrix</a></li>\n                        <li><a href="#privacy-policy" class="hover:text-white transition">Privacy Policy</a></li>\n                        <li><a href="#terms-of-use" class="hover:text-white transition">Terms of Use</a></li>',
    )
    .replace(
      'const sectionIds = ["home", "homepage-features"];',
      'const sectionIds = ["home", "homepage-features", "pricing"];',
    );
}

export default function Home() {
  const { isLoaded, isSignedIn } = useAuth();
  const { locale } = useLanguage();
  const localCurrency = useLocalCurrency();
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
      staleTime: 5_000,
      refetchInterval: 15_000,
      refetchOnWindowFocus: true,
      enabled: publicSettings.data?.maintenanceMode !== true,
    },
  });
  const premiumPricing = useGetPremiumPassConfig({ currency: localCurrency.currencyCode }, {
    query: {
      queryKey: getGetPremiumPassConfigQueryKey({ currency: localCurrency.currencyCode }),
      enabled: localCurrency.isReady && subscriptionPolicy.data?.enabled === true,
      staleTime: 6 * 60 * 60 * 1000,
      refetchOnWindowFocus: false,
    },
  });
  const copy = homePricingTranslations[locale];
  const tierCopy = homePricingTierTranslations[locale];
  const homePricingView = useMemo(() => {
    const offers = premiumPricing.data?.internationalOffers ?? [];
    const formatPlan = (durationDays: 7 | 14, baseInr: number, originalInr: number) => {
      const offer = offers.find((candidate) => candidate.durationDays === durationDays);
      if (!offer) return null;
      let fractionDigits = 2;
      try {
        fractionDigits = new Intl.NumberFormat(locale, {
          style: 'currency',
          currency: offer.currency,
        }).resolvedOptions().maximumFractionDigits ?? 2;
      } catch {
        // Fall back to two decimals if the browser does not recognize a currency.
      }
      const currentMajor = offer.amountMinor / (10 ** fractionDigits);
      return {
        current: formatHomePricingAmount(currentMajor, offer.currency, locale),
        original: formatHomePricingAmount(currentMajor * originalInr / baseInr, offer.currency, locale),
      };
    };
    const plus = formatPlan(7, 99, 130);
    const pro = formatPlan(14, 149, 199);
    const hasFailed = localCurrency.isError || premiumPricing.isError;
    const isLoading = !hasFailed && (!localCurrency.isReady || premiumPricing.isLoading);
    return {
      status: hasFailed ? 'unavailable' as const : isLoading ? 'loading' as const : (plus && pro ? 'ready' as const : 'unavailable' as const),
      plusCurrent: plus?.current ?? tierCopy.priceUnavailable,
      plusOriginal: plus?.original ?? tierCopy.priceUnavailable,
      proCurrent: pro?.current ?? tierCopy.priceUnavailable,
      proOriginal: pro?.original ?? tierCopy.priceUnavailable,
    };
  }, [localCurrency.currencyCode, localCurrency.isError, localCurrency.isReady, locale, premiumPricing.data, premiumPricing.isError, premiumPricing.isLoading, tierCopy.priceUnavailable]);
  const homeDocument = useMemo(
    () => buildHomeDocument(locale, homePricingView),
    [locale, homePricingView],
  );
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
  const [activeSection, setActiveSection] = useState<'home' | 'features' | 'pricing'>('home');
  const [pathname, setLocation] = useLocation();
  const menuToggleRef = useRef<HTMLButtonElement>(null);
  const navRef = useRef<HTMLElement>(null);
  const frameRef = useRef<HTMLIFrameElement>(null);
  const pendingHomeSectionRef = useRef<string | null>(
    typeof window !== 'undefined'
      && ['homepage-features', 'pricing'].includes(window.location.hash.slice(1))
      ? window.location.hash.slice(1)
      : null,
  );
  const sectionOffsets = useRef<Record<string, number>>({});

  const isTraveler = Boolean(isLoaded && isSignedIn);
  const { canAdmin } = useAdminAccess();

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
        if (!from || !to) return;
        const params = new URLSearchParams({ from, to });
        const returnTo = `/guide/metro?${params.toString()}`;
        trackAnalyticsFeature('route_planner');
        window.scrollTo({ top: 0, left: 0, behavior: 'instant' });
        setLocation(returnTo);
        return;
      }

      if (event.data.type === 'bkk-home-feature-navigation') {
        const allowedPaths = ['/guide/metro', '/guide/metro/info', '/guide/restaurants', '/guide/hotels', '/bus', '/plan-a-trip', '/about', '/privacy-policy', '/terms-of-use', '/feedback', '/subscribe'];
        if (!allowedPaths.includes(event.data.path)) return;
      if (event.data.path === '/subscribe' && (
        subscriptionPolicy.data?.enabled !== true
        || subscriptionPolicy.isError
      )) return;
        const plan = event.data.path === '/subscribe' ? event.data.plan : undefined;
        const subscriptionPath = plan === 'plus'
          ? '/subscribe?plan=plus'
          : plan === 'pro'
            ? '/subscribe?plan=pro'
            : '/subscribe';
        const destination = event.data.path === '/subscribe' ? subscriptionPath : event.data.path;
        if (plan && !isLoaded) return;
        window.scrollTo({ top: 0, left: 0, behavior: 'instant' });
        if (plan && !isSignedIn) {
          setLocation(`/sign-in?redirect_url=${encodeURIComponent(destination)}`);
          return;
        }
        setLocation(destination);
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
        else if (event.data.id === 'pricing') setActiveSection('pricing');
        else setActiveSection('home');
      }
    };

    const updateActiveSection = () => {
      const frame = frameRef.current;
      if (!frame) return;
      const frameTopInViewport = frame.getBoundingClientRect().top;
      frame.contentWindow?.postMessage({
        type: 'bkk-home-viewport',
        frameTop: frameTopInViewport,
        viewportHeight: window.innerHeight,
      }, '*');
      const frameTop = frameTopInViewport + window.scrollY;
      const currentPosition = window.scrollY + 150 - frameTop;
      const offsets = sectionOffsets.current;
      if (offsets.pricing !== undefined && currentPosition >= offsets.pricing) {
        setActiveSection('pricing');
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
  }, [isLoaded, isSignedIn, setLocation, subscriptionPolicy.data?.enabled, subscriptionPolicy.isError]);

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
      ready: typeof subscriptionPolicy.data?.enabled === 'boolean' && !subscriptionPolicy.isError,
    }, '*');
  };

  const handleHomeFrameLoad = () => {
    sendHomeStationOptions();
    sendSubscriptionPolicy();
    const frame = frameRef.current;
    if (frame) {
      frame.contentWindow?.postMessage({
        type: 'bkk-home-viewport',
        frameTop: frame.getBoundingClientRect().top,
        viewportHeight: window.innerHeight,
      }, '*');
    }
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
  }, [subscriptionPolicy.data?.enabled, subscriptionPolicy.isError]);

  const scrollToTarget = (
    event: MouseEvent<HTMLAnchorElement>,
    section: 'home' | 'homepage-features' | 'pricing',
  ) => {
    event.preventDefault();
    setMenuOpen(false);
    setActiveSection(
      section === 'home' ? 'home'
        : section === 'homepage-features' ? 'features'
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
          <a className="home-anchor-features-link" href="#homepage-features" onClick={(event) => scrollToTarget(event, 'homepage-features')} aria-current={activeSection === 'features' ? 'page' : undefined} data-testid="link-features">Features</a>
          <Link className="home-desktop-guide-link" href="/guide/metro" onClick={() => setMenuOpen(false)} data-testid="link-home-guide">Guide</Link>
          <div className="home-mobile-category-links" aria-label="Guide categories">
            {mobileGuideMenuItems.map(({ slug, href, label }) => (
              <Link key={slug} href={href} onClick={() => setMenuOpen(false)} data-testid={`link-home-mobile-category-${slug}`}>
                {getStaticTranslation(locale, label)}
              </Link>
            ))}
            <Link href="/community" onClick={() => setMenuOpen(false)} data-testid="link-home-mobile-community">
              Community
            </Link>
            {canAdmin && <>
              <Link href="/plan-a-trip" onClick={() => setMenuOpen(false)} data-testid="link-home-mobile-plan-trip">
                {getStaticTranslation(locale, 'Plan a trip')}
              </Link>
              <Link href="/photos" onClick={() => setMenuOpen(false)} data-testid="link-home-mobile-traveler-photos">
                Traveler photos
              </Link>
            </>}
          </div>
          <Link className="home-anchor-bus-link" href="/bus" onClick={() => setMenuOpen(false)} data-testid="link-home-bus">Bus routes</Link>
          <a className="home-pricing-nav-link" href="#pricing" onClick={(event) => scrollToTarget(event, 'pricing')} aria-current={activeSection === 'pricing' ? 'page' : undefined} data-testid="link-pricing">
            <Crown size={15} aria-hidden="true" />{copy.pricingNav}
          </a>
          <Link className="home-desktop-about-link" href="/about" onClick={() => setMenuOpen(false)} aria-current={pathname === '/about' ? 'page' : undefined} data-testid="link-about">{copy.aboutNav}</Link>
          <Link className="home-desktop-plan-trip-link" href="/community" onClick={() => setMenuOpen(false)} data-testid="link-home-community">
            Community
          </Link>
          {canAdmin && <>
            <Link className="home-desktop-plan-trip-link" href="/plan-a-trip" onClick={() => setMenuOpen(false)} data-testid="link-home-plan-trip">
              {getStaticTranslation(locale, 'Plan a trip')}
            </Link>
            <Link className="home-desktop-plan-trip-link" href="/photos" onClick={() => setMenuOpen(false)} data-testid="link-home-traveler-photos">
              Traveler photos
            </Link>
          </>}
          <Link className="home-mobile-menu-link" href="/profile" onClick={() => setMenuOpen(false)} data-testid="link-home-mobile-profile">
            <UserRound size={16} aria-hidden="true" />
            {getStaticTranslation(locale, 'Profile')}
          </Link>
          <AdminPageLink
            className="home-mobile-menu-link home-mobile-admin-link"
            onClick={() => setMenuOpen(false)}
          />
        </nav>
        {isTraveler ? (
          <div className="home-nav-actions">
            <PwaInstallHeaderButton />
            <Link className="home-icon-action" href="/notifications" aria-label="Notifications" title="Notifications" data-testid="link-home-notifications">
              <Bell size={18} aria-hidden="true" />
            </Link>
            <SettingsMenu variant="home-header" />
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
            <SettingsMenu variant="home-header" />
          </div>
        )}
      </header>
      <main id="main-content" tabIndex={-1}>
        <iframe
          key={frameKey}
          ref={frameRef}
          className="provided-homepage-frame"
          title="Bangkok Travel and Transit Planner homepage"
          srcDoc={homeDocument}
          onLoad={handleHomeFrameLoad}
          sandbox="allow-scripts allow-forms allow-popups allow-popups-to-escape-sandbox"
          referrerPolicy="strict-origin-when-cross-origin"
          style={{ display: 'block', width: '100%', height: '900px', border: 0 }}
        />
      </main>
    </div>
  );
}
