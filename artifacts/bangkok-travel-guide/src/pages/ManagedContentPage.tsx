import { getGetPublishedContentQueryKey, useGetPublishedContent } from "@workspace/api-client-react";
import { AppShell, ErrorPanel, LoadingPanel } from "../components/AppShell";
import "./ManagedContentPage.css";

export default function ManagedContentPage({ slug }: { slug: string }) {
  const content = useGetPublishedContent(slug, {
    query: { queryKey: getGetPublishedContentQueryKey(slug), enabled: Boolean(slug), staleTime: 60_000 },
  });

  if (content.isLoading) {
    return <AppShell eyebrow="Bangkok Transit Guide" title="Loading page"><LoadingPanel label="Loading published page" /></AppShell>;
  }
  if (content.isError || !content.data) {
    return <AppShell eyebrow="Bangkok Transit Guide" title="Page unavailable"><ErrorPanel message="This page may be unpublished or temporarily unavailable." retry={() => void content.refetch()} /></AppShell>;
  }

  const page = content.data;
  return (
    <AppShell
      eyebrow={page.category || page.contentType}
      title={page.title}
      intro={page.summary || undefined}
      className="managed-content-shell"
    >
      <article className="managed-content">
        {page.imageUrl && (
          <figure>
            <img src={page.imageUrl} alt={page.imageAlt ?? ""} loading="lazy" />
            {page.imageAlt && <figcaption>{page.imageAlt}</figcaption>}
          </figure>
        )}
        {page.videoUrl && (
          <div className="managed-content-video">
            <video src={page.videoUrl} controls preload="metadata" aria-label={`${page.title} video`} />
          </div>
        )}
        <div className="managed-content__body">
          {page.body.split(/\n{2,}/).map((paragraph, index) => (
            <p key={`${index}-${paragraph.slice(0, 24)}`}>{paragraph}</p>
          ))}
        </div>
        {page.publishedAt && <time dateTime={new Date(page.publishedAt).toISOString()}>Updated {new Date(page.publishedAt).toLocaleDateString()}</time>}
      </article>
    </AppShell>
  );
}
