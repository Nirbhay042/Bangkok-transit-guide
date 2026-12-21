import { useEffect, useState } from 'react';
import { Link } from 'wouter';
import './HomeBusSeoLinks.css';

type BusSeoLinkGroup = {
  title: string;
  links: { path: string; label: string }[];
};

const linksUrl = `${import.meta.env.BASE_URL.replace(/\/?$/, '/')}bus-seo-links.json`;

export function HomeBusSeoLinks() {
  const [groups, setGroups] = useState<BusSeoLinkGroup[]>([]);

  useEffect(() => {
    const controller = new AbortController();
    void fetch(linksUrl, { signal: controller.signal })
      .then((response) => response.ok ? response.json() as Promise<BusSeoLinkGroup[]> : [])
      .then((items) => {
        if (Array.isArray(items)) setGroups(items.filter((group) => Array.isArray(group.links) && group.links.length > 0));
      })
      .catch(() => {
        // The primary home page and bus directory remain usable if this small index is unavailable.
      });
    return () => controller.abort();
  }, []);

  if (!groups.length) return null;

  return (
    <section className="home-bus-seo-links" aria-labelledby="home-bus-seo-links-title" data-testid="section-home-bus-pages">
      <div className="home-bus-seo-links__intro">
        <p>Bangkok bus guide</p>
        <h2 id="home-bus-seo-links-title">Explore listed bus routes and stops</h2>
        <Link href="/bus/" data-testid="link-home-bus-directory">Open the bus directory</Link>
      </div>
      <div className="home-bus-seo-links__groups">
        {groups.map((group) => (
          <section key={group.title} aria-label={group.title}>
            <h3>{group.title}</h3>
            <ul>
              {group.links.map((item) => (
                <li key={item.path}>
                  <Link href={item.path} data-testid={`link-home-bus-seo-${item.path.replace(/[^a-z0-9]+/gi, '-').replace(/^-|-$/g, '')}`}>
                    {item.label}
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        ))}
      </div>
    </section>
  );
}
