import { useEffect } from "react";
import { useLocation } from "wouter";
import { buildStructuredData, canonicalUrlForPath, DEFAULT_SOCIAL_IMAGE, getSeoPage } from "../lib/seo";
import { applyBusSeoMetadata, getBusDirectorySeoMetadata, isBusSeoDetailPath } from "../lib/bus-seo";

function setMeta(selector: string, attribute: "name" | "property", key: string, content: string) {
  let element = document.head.querySelector<HTMLMetaElement>(selector);
  if (!element) {
    element = document.createElement("meta");
    element.setAttribute(attribute, key);
    document.head.append(element);
  }
  element.content = content;
}

export function SeoManager() {
  const [pathname] = useLocation();

  useEffect(() => {
    const currentPath = pathname.replace(/\/+$/, "") || "/";
    const controller = new AbortController();
    void fetch("/api/redirects", { signal: controller.signal })
      .then((response) => response.ok ? response.json() : null)
      .then((result) => {
        const rule = result?.items?.find((item: { sourcePath: string }) => item.sourcePath === currentPath);
        if (!rule || rule.destinationPath === currentPath) return;
        if (rule.statusCode === 301) window.location.replace(rule.destinationPath);
        else window.location.assign(rule.destinationPath);
      })
      .catch(() => {
        // Redirect configuration is optional; keep the current route on failure.
      });
    return () => controller.abort();
  }, [pathname]);

  useEffect(() => {
    const busDirectoryMetadata = getBusDirectorySeoMetadata(pathname);
    if (busDirectoryMetadata) {
      applyBusSeoMetadata(busDirectoryMetadata);
      return;
    }
    if (isBusSeoDetailPath(pathname)) return;
    const page = getSeoPage(pathname);
    const defaultCanonical = canonicalUrlForPath(page.canonicalPath);
    const normalizedPath = pathname.replace(/\/+$/, "") || "/";
    let active = true;
    const applyMetadata = (metadata: {
      title: string;
      description: string;
      canonicalUrl: string;
      imageUrl: string;
      noIndex: boolean;
      keywords?: string[];
    }) => {
      if (!active) return;
      document.title = metadata.title;
      setMeta('meta[name="description"]', "name", "description", metadata.description);
      setMeta('meta[name="robots"]', "name", "robots", metadata.noIndex ? "noindex,follow" : "index,follow");
      setMeta('meta[property="og:title"]', "property", "og:title", metadata.title);
      setMeta('meta[property="og:description"]', "property", "og:description", metadata.description);
      setMeta('meta[property="og:type"]', "property", "og:type", page.entry ? "article" : "website");
      setMeta('meta[property="og:url"]', "property", "og:url", metadata.canonicalUrl);
      setMeta('meta[property="og:image"]', "property", "og:image", metadata.imageUrl);
      setMeta('meta[name="twitter:title"]', "name", "twitter:title", metadata.title);
      setMeta('meta[name="twitter:description"]', "name", "twitter:description", metadata.description);
      setMeta('meta[name="twitter:image"]', "name", "twitter:image", metadata.imageUrl);
      if (metadata.keywords?.length) {
        setMeta('meta[name="keywords"]', "name", "keywords", metadata.keywords.join(", "));
      }
      let canonical = document.head.querySelector<HTMLLinkElement>('link[rel="canonical"]');
      if (!canonical) {
        canonical = document.createElement("link");
        canonical.rel = "canonical";
        document.head.append(canonical);
      }
      canonical.href = metadata.canonicalUrl;
    };

    applyMetadata({
      title: page.title,
      description: page.description,
      canonicalUrl: defaultCanonical,
      imageUrl: DEFAULT_SOCIAL_IMAGE,
      noIndex: !page.indexable,
    });

    let structuredData = document.head.querySelector<HTMLScriptElement>("#route-structured-data");
    if (!structuredData) {
      structuredData = document.createElement("script");
      structuredData.id = "route-structured-data";
      structuredData.type = "application/ld+json";
      document.head.append(structuredData);
    }
    structuredData.textContent = JSON.stringify(buildStructuredData(page));

    const controller = new AbortController();
    const pagePath = encodeURIComponent(normalizedPath);
    void Promise.all([
      fetch(`/api/seo?path=${pagePath}`, { signal: controller.signal })
        .then((response) => response.ok ? response.json() : null),
      normalizedPath.startsWith("/content/")
        ? fetch(`/api/content/${encodeURIComponent(normalizedPath.slice("/content/".length))}`, { signal: controller.signal })
          .then((response) => response.ok ? response.json() : null)
        : Promise.resolve(null),
    ]).then(([seoResult, contentResult]) => {
      if (!active) return;
      const override = seoResult?.override;
      const content = contentResult;
      const selectedCanonical = override?.canonicalUrl || content?.canonicalUrl || defaultCanonical;
      const canonical = selectedCanonical.startsWith("http")
        ? selectedCanonical
        : canonicalUrlForPath(selectedCanonical);
      applyMetadata({
        title: override?.title || content?.seoTitle || page.title,
        description: override?.description || content?.metaDescription || content?.summary || page.description,
        canonicalUrl: canonical,
        imageUrl: override?.socialImageUrl || content?.ogImageUrl || content?.imageUrl || DEFAULT_SOCIAL_IMAGE,
        noIndex: Boolean(override?.noIndex || content?.noIndex || (!content && !override && !page.indexable)),
        keywords: override?.keywords ?? [],
      });
    }).catch(() => {
      // Keep static metadata if optional CMS metadata is unavailable.
    });

    return () => {
      active = false;
      controller.abort();
    };
  }, [pathname]);

  return null;
}
