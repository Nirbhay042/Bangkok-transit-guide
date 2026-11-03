import { useEffect } from 'react';
import { useLocation } from 'wouter';
import { buildStructuredData, canonicalUrlForPath, DEFAULT_SOCIAL_IMAGE, getSeoPage } from '../lib/seo';

function setMeta(selector: string, attribute: 'name' | 'property', key: string, content: string) {
  let element = document.head.querySelector<HTMLMetaElement>(selector);
  if (!element) {
    element = document.createElement('meta');
    element.setAttribute(attribute, key);
    document.head.append(element);
  }
  element.content = content;
}

export function SeoManager() {
  const [pathname] = useLocation();

  useEffect(() => {
    const page = getSeoPage(pathname);
    const canonicalUrl = canonicalUrlForPath(page.canonicalPath);
    document.title = page.title;

    setMeta('meta[name="description"]', 'name', 'description', page.description);
    setMeta('meta[name="robots"]', 'name', 'robots', page.indexable ? 'index,follow' : 'noindex,follow');
    setMeta('meta[property="og:title"]', 'property', 'og:title', page.title);
    setMeta('meta[property="og:description"]', 'property', 'og:description', page.description);
    setMeta('meta[property="og:type"]', 'property', 'og:type', page.entry ? 'article' : 'website');
    setMeta('meta[property="og:url"]', 'property', 'og:url', canonicalUrl);
    setMeta('meta[property="og:image"]', 'property', 'og:image', DEFAULT_SOCIAL_IMAGE);
    setMeta('meta[name="twitter:title"]', 'name', 'twitter:title', page.title);
    setMeta('meta[name="twitter:description"]', 'name', 'twitter:description', page.description);
    setMeta('meta[name="twitter:image"]', 'name', 'twitter:image', DEFAULT_SOCIAL_IMAGE);

    let canonical = document.head.querySelector<HTMLLinkElement>('link[rel="canonical"]');
    if (!canonical) {
      canonical = document.createElement('link');
      canonical.rel = 'canonical';
      document.head.append(canonical);
    }
    canonical.href = canonicalUrl;

    let structuredData = document.head.querySelector<HTMLScriptElement>('#route-structured-data');
    if (!structuredData) {
      structuredData = document.createElement('script');
      structuredData.id = 'route-structured-data';
      structuredData.type = 'application/ld+json';
      document.head.append(structuredData);
    }
    structuredData.textContent = JSON.stringify(buildStructuredData(page));
  }, [pathname]);

  return null;
}
