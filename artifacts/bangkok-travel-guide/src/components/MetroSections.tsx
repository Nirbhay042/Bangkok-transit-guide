import { Link } from 'wouter';
import { AppShell } from './AppShell';
import { MetroMapPlanner } from './MetroMapPlanner';
import './MetroSections.css';

type MetroSection = 'timings' | 'info';

export function MetroSections({ section }: { section: MetroSection }) {
  return (
    <AppShell
      eyebrow=""
      title=""
      className="planner-shell--metro"
      hideFooter
    >
      <nav className="metro-sections" aria-label="Metro pages">
        <Link
          href="/guide/metro"
          className={section === 'timings' ? 'is-active' : ''}
          aria-current={section === 'timings' ? 'page' : undefined}
        >
          Timings
        </Link>
        <Link
          href="/guide/metro/info"
          className={section === 'info' ? 'is-active' : ''}
          aria-current={section === 'info' ? 'page' : undefined}
        >
          Info
        </Link>
      </nav>
      {section === 'timings' && <MetroMapPlanner />}
    </AppShell>
  );
}
