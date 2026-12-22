import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';

export const LANGUAGE_OPTIONS = [
  { locale: 'zh-CN', country: 'China', nativeName: '简体中文' },
  { locale: 'hi', country: 'India', nativeName: 'हिन्दी' },
  { locale: 'ru', country: 'Russia', nativeName: 'Русский' },
  { locale: 'vi', country: 'Vietnam', nativeName: 'Tiếng Việt' },
  { locale: 'ko', country: 'South Korea', nativeName: '한국어' },
  { locale: 'zh-TW', country: 'Taiwan', nativeName: '繁體中文' },
  { locale: 'id', country: 'Indonesia', nativeName: 'Bahasa Indonesia' },
  { locale: 'ja', country: 'Japan', nativeName: '日本語' },
  { locale: 'en-GB', country: 'United Kingdom', nativeName: 'English' },
  { locale: 'de', country: 'Germany', nativeName: 'Deutsch' },
  { locale: 'th', country: 'Thailand', nativeName: 'ไทย' },
] as const;

export type AppLocale = (typeof LANGUAGE_OPTIONS)[number]['locale'];
type Dictionary = Record<string, string>;

const STORAGE_KEY = 'bangkok-guide-locale';
const languageLabels: Record<AppLocale, string> = {
  'zh-CN': '语言',
  hi: 'भाषा',
  ru: 'Язык',
  vi: 'Ngôn ngữ',
  ko: '언어',
  'zh-TW': '語言',
  id: 'Bahasa',
  ja: '言語',
  'en-GB': 'Language',
  de: 'Sprache',
  th: 'ภาษา',
};

const localeDictionaryModules = import.meta.glob<Dictionary>('./locales/*.json', {
  import: 'default',
});

async function loadDictionary(locale: AppLocale): Promise<Dictionary> {
  if (locale === 'en-GB') return {};

  const localeDictionaryLoader = localeDictionaryModules[`./locales/${locale}.json`];
  if (!localeDictionaryLoader) throw new Error(`Missing translation dictionary for ${locale}.`);

  const [
    dictionary,
    { aboutPageTranslations },
    { templateTranslations, mapUiTranslations },
    { subscriptionTranslations, premiumPassPageTranslations },
    { premiumAccessTranslations },
    { tripPlannerTranslations },
    { hotelPageTranslations },
    { foodPageTranslations },
    { streetPageTranslations },
    { streetPartTranslations },
    { popularPlacePartTranslations },
    { attractionGuideTranslations },
    { metroFieldTranslations },
    { travelerPhotoTranslations },
    { pwaInstallTranslations },
    { seoFaqTranslations },
  ] = await Promise.all([
    localeDictionaryLoader(),
    import('./aboutPageTranslations'),
    import('./templateTranslations'),
    import('./subscriptionTranslations'),
    import('./premiumAccessTranslations'),
    import('./tripPlannerTranslations'),
    import('./hotelPageTranslations'),
    import('./foodPageTranslations'),
    import('./streetPageTranslations'),
    import('./streetPartTranslations'),
    import('./popularPlacePartTranslations'),
    import('./attractionGuideTranslations'),
    import('./metroFieldTranslations'),
    import('./travelerPhotoTranslations'),
    import('./pwaInstallTranslations'),
    import('./seoFaqTranslations'),
  ]);

  return {
    ...aboutPageTranslations[locale],
    ...templateTranslations[locale],
    ...subscriptionTranslations[locale],
    ...premiumPassPageTranslations[locale],
    ...premiumAccessTranslations[locale],
    ...tripPlannerTranslations[locale],
    ...travelerPhotoTranslations[locale],
    ...hotelPageTranslations[locale],
    ...foodPageTranslations[locale],
    ...streetPageTranslations[locale],
    ...streetPartTranslations[locale],
    ...popularPlacePartTranslations[locale],
    ...attractionGuideTranslations[locale],
    ...mapUiTranslations[locale],
    ...metroFieldTranslations[locale],
    ...pwaInstallTranslations[locale],
    ...seoFaqTranslations[locale],
    ...dictionary,
  };
}

type LanguageContextValue = {
  locale: AppLocale;
  setLocale: (locale: AppLocale) => void;
  languageLabel: string;
};

const LanguageContext = createContext<LanguageContextValue | null>(null);

const translatableAttributes = ['alt', 'aria-description', 'aria-label', 'placeholder', 'title'];
const originalText = new WeakMap<Text, string>();
const renderedText = new WeakMap<Text, string>();
const originalAttributes = new WeakMap<Element, Map<string, string>>();
const renderedAttributes = new WeakMap<Element, Map<string, string>>();
const loadedDictionaries = new Map<AppLocale, Dictionary>();

function getStoredLocale(): AppLocale {
  try {
    const stored = window.localStorage.getItem(STORAGE_KEY);
    if (LANGUAGE_OPTIONS.some((option) => option.locale === stored)) return stored as AppLocale;
  } catch {
    // Keep English available if browser storage is disabled.
  }
  return 'en-GB';
}

function shouldSkipTranslation(element: Element | null) {
  if (!element) return true;
  return Boolean(element.closest('script, style, code, svg, [translate="no"], .notranslate, [data-no-translate], [contenteditable="true"]'));
}

function withWhitespace(source: string, translated: string) {
  const prefix = source.match(/^\s*/)?.[0] ?? '';
  const suffix = source.match(/\s*$/)?.[0] ?? '';
  return `${prefix}${translated}${suffix}`;
}

function escapeRegExp(value: string) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function createTranslator(dictionary: Dictionary) {
  const templateEntries = Object.entries(dictionary)
    .filter(([source]) => /\{\{\d+\}\}/.test(source))
    .map(([source, translated]) => {
      const pieces = source.split(/(\{\{\d+\}\})/g);
      const slots: string[] = [];
      const expression = pieces.map((piece) => {
        if (/^\{\{\d+\}\}$/.test(piece)) {
          slots.push(piece);
          return '([\\s\\S]*?)';
        }
        return escapeRegExp(piece);
      }).join('');
      return { regex: new RegExp(`^${expression}$`), translated, slots };
    })
    .sort((a, b) => b.regex.source.length - a.regex.source.length);

  const translate = (source: string): string => {
    const exact = dictionary[source];
    if (typeof exact === 'string') return exact;
    for (const entry of templateEntries) {
      const match = source.match(entry.regex);
      if (!match) continue;
      return entry.slots.reduce(
        (output, slot, index) => output.replace(slot, match[index + 1] ?? ''),
        entry.translated,
      );
    }
    return source;
  };
  return translate;
}

function rememberAttribute(element: Element, name: string, value: string, translate: (text: string) => string) {
  let originals = originalAttributes.get(element);
  if (!originals) {
    originals = new Map();
    originalAttributes.set(element, originals);
  }
  let rendered = renderedAttributes.get(element);
  if (!rendered) {
    rendered = new Map();
    renderedAttributes.set(element, rendered);
  }

  const priorRendered = rendered.get(name);
  const source = priorRendered === value ? originals.get(name) ?? value : value;
  originals.set(name, source);
  const translated = translate(source);
  if (translated === value) {
    if (source !== value) rendered.set(name, value);
    else rendered.delete(name);
    return;
  }
  rendered.set(name, translated);
  element.setAttribute(name, translated);
}

function applyTranslations(root: Node, translate: (text: string) => string) {
  const visit = (node: Node) => {
    if (node.nodeType === Node.TEXT_NODE) {
      const textNode = node as Text;
      if (textNode.parentElement?.closest('textarea') || shouldSkipTranslation(textNode.parentElement)) return;
      const value = textNode.nodeValue ?? '';
      if (!value.trim()) return;
      const priorRendered = renderedText.get(textNode);
      const source = priorRendered === value ? originalText.get(textNode) ?? value : value;
      originalText.set(textNode, source);
      const translated = withWhitespace(value, translate(source.trim()));
      if (translated !== value) {
        renderedText.set(textNode, translated);
        textNode.nodeValue = translated;
      } else if (source !== value) {
        renderedText.set(textNode, value);
      } else {
        renderedText.delete(textNode);
      }
      return;
    }

    if (node.nodeType !== Node.ELEMENT_NODE) return;
    const element = node as Element;
    if (shouldSkipTranslation(element)) return;
    for (const attribute of translatableAttributes) {
      const value = element.getAttribute(attribute);
      if (value) rememberAttribute(element, attribute, value, translate);
    }
    element.childNodes.forEach(visit);
  };
  visit(root);
}

export function LanguageProvider({ children }: { children: ReactNode }) {
  const [locale, setLocaleState] = useState<AppLocale>(getStoredLocale);
  const setLocale = useCallback((nextLocale: AppLocale) => {
    setLocaleState(nextLocale);
    try {
      window.localStorage.setItem(STORAGE_KEY, nextLocale);
    } catch {
      // The active page still changes language when storage is unavailable.
    }
  }, []);

  useEffect(() => {
    document.documentElement.lang = locale;
    document.documentElement.dir = 'ltr';
    let isActive = true;
    let observer: MutationObserver | undefined;

    void loadDictionary(locale)
      .then((dictionary) => {
        if (!isActive || !document.body) return;
        loadedDictionaries.set(locale, dictionary);
        const translate = createTranslator(dictionary);
        const originalTitle = document.documentElement.dataset.localeBaseTitle ?? document.title;
        document.documentElement.dataset.localeBaseTitle = originalTitle;
        document.title = translate(originalTitle);

        applyTranslations(document.body, translate);
        observer = new MutationObserver((records) => {
          for (const record of records) {
            if (record.type === 'characterData') applyTranslations(record.target, translate);
            if (record.type === 'attributes') applyTranslations(record.target, translate);
            record.addedNodes.forEach((node) => applyTranslations(node, translate));
          }
        });
        observer.observe(document.body, {
          subtree: true,
          childList: true,
          characterData: true,
          attributes: true,
          attributeFilter: translatableAttributes,
        });
      })
      .catch((error: unknown) => {
        if (isActive) console.error(`Could not load the ${locale} translation dictionary.`, error);
      });

    return () => {
      isActive = false;
      observer?.disconnect();
    };
  }, [locale]);

  const value = useMemo(() => ({
    locale,
    setLocale,
    languageLabel: languageLabels[locale],
  }), [locale, setLocale]);

  return <LanguageContext.Provider value={value}>{children}</LanguageContext.Provider>;
}

export function useLanguage() {
  const value = useContext(LanguageContext);
  if (!value) throw new Error('useLanguage must be used inside LanguageProvider.');
  return value;
}

export function getStaticTranslation(locale: AppLocale, source: string) {
  return loadedDictionaries.get(locale)?.[source] ?? source;
}
