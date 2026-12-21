import { BusFront, FileText, Hotel, MapPin, Search, Waypoints } from 'lucide-react';
import { Link, useLocation } from 'wouter';
import './BusHome.css';

const pages = [
  { href: '/bus', label: 'Home', Icon: BusFront },
  { href: '/bus/routes', label: 'Bus Routes', Icon: Search },
  { href: '/bus/stops', label: 'Bus Stops', Icon: MapPin },
  { href: '/bus/fares', label: 'Fares & Operators', Icon: FileText },
  { href: '/guide/hotels', label: 'Hotels', Icon: Hotel },
  { href: '/plan-a-trip', label: 'Plan a trip', Icon: Waypoints },
];

function activePage(path: string) {
  const normalized = path.replace(/\/+$/, '') || '/bus';
  if (normalized === '/bus') return '/bus';
  if (normalized === '/guide/hotels' || normalized.startsWith('/guide/hotels/')) return '/guide/hotels';
  if (normalized === '/plan-a-trip' || normalized.startsWith('/plan-a-trip/')) return '/plan-a-trip';
  if (normalized.startsWith('/bus/stops') || normalized.startsWith('/bus/stop/')) return '/bus/stops';
  if (normalized.startsWith('/bus/fares')) return '/bus/fares';
  return '/bus/routes';
}

export function BusPageNav() {
  const [location] = useLocation();
  const active = activePage(location.split('?')[0]);

  return (
    <nav className="btg-page-nav" aria-label="Bus pages" data-testid="bus-page-navigation">
      <div className="btg-page-nav__inner">
        {pages.map(({ href, label, Icon }) => (
          <Link
            href={href}
            key={href}
            className={active === href ? 'is-active' : ''}
            aria-current={active === href ? 'page' : undefined}
            data-testid={`link-bus-page-${href.split('/').filter(Boolean).pop() || 'home'}`}
          >
            <Icon size={16} aria-hidden="true" />
            <span>{label}</span>
          </Link>
        ))}
      </div>
    </nav>
  );
}
