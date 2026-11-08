import { getSeoPage } from '../lib/seo';
import './SeoFaqSection.css';

export function SeoFaqSection({ path }: { path: string }) {
  const page = getSeoPage(path);
  if (page.note) {
    return (
      <aside className="seo-price-note" aria-label="Note">
        <strong>Note</strong>
        <p>{page.note}</p>
      </aside>
    );
  }
  if (!page.faqs?.length) return null;

  return (
    <section className="seo-faq-section" aria-labelledby="seo-faq-heading">
      <h2 id="seo-faq-heading">Common questions</h2>
      <div className="seo-faq-section__grid">
        {page.faqs.map((faq) => (
          <article key={faq.question}>
            <h3>{faq.question}</h3>
            <p>{faq.answer}</p>
          </article>
        ))}
      </div>
    </section>
  );
}
