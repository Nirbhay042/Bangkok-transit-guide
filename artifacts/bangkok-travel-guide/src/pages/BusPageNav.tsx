import { useState } from 'react';
import { BusFront, Camera, FileText, Hotel, MapPin, Menu, MessageCircle, Search, Waypoints, X } from 'lucide-react';
import { Link, useLocation } from 'wouter';
import { TransitBrandLockup } from '../components/TransitBrandMark';
import { useAdminAccess } from '../hooks/useAdminAccess';
import './BusHome.css';

const pages = [
  { href: '/bus', label: 'Home', Icon: BusFront },
  { href: '/bus/routes', label: 'Bus Routes', Icon: Search },
  { href: '/bus/stops', label: 'Bus Stops', Icon: MapPin },
  { href: '/bus/fares', label: 'Fares & Operators', Icon: FileText },
  { href: '/guide/hotels', label: 'Hotels', Icon: Hotel },
  { href: '/community', label: 'Community', Icon: MessageCircle },
];

function activePage(path: string) {
  const normalized = path.replace(/\/+$/, '') || '/bus';
  if (normalized === '/bus') return '/bus';
  if (normalized === '/guide/hotels' || normalized.startsWith('/guide/hotels/')) return '/guide/hotels';
  if (normalized === '/community' || normalized.startsWith('/community/')) return '/community';
  if (normalized === '/photos' || normalized.startsWith('/photos/')) return '/photos';
  if (normalized === '/plan-a-trip' || normalized.startsWith('/plan-a-trip/')) return '/plan-a-trip';
  if (normalized.startsWith('/bus/stops') || normalized.startsWith('/bus/stop/')) return '/bus/stops';
  if (normalized.startsWith('/bus/fares')) return '/bus/fares';
  return '/bus/routes';
}

export function BusPageNav() {
  const [location] = useLocation();
  const [menuOpen, setMenuOpen] = useState(false);
  const { canAdmin } = useAdminAccess();
  const visiblePages = canAdmin
    ? [...pages, { href: '/plan-a-trip', label: 'Plan a trip', Icon: Waypoints }, { href: '/photos', label: 'Traveler photos', Icon: Camera }]
    : pages;
  const active = activePage(location.split('?')[0]);

  return (
    <nav className="btg-page-nav" aria-label="Bus pages" data-testid="bus-page-navigation">
      <div className="btg-page-nav__bar">
        <Link className="btg-page-nav__brand" href="/" aria-label="Bangkok Transit Guide home">
          <TransitBrandLockup />
        </Link>
        <div id="btg-bus-page-links" className={`btg-page-nav__inner${menuOpen ? ' is-open' : ''}`}>
          {visiblePages.map(({ href, label, Icon }) => (
            <Link
              href={href}
              key={href}
              className={active === href ? 'is-active' : ''}
              aria-current={active === href ? 'page' : undefined}
              data-testid={`link-bus-page-${href.split('/').filter(Boolean).pop() || 'home'}`}
              onClick={() => setMenuOpen(false)}
            >
              <Icon size={16} aria-hidden="true" />
              <span>{label}</span>
            </Link>
          ))}
        </div>
        <div className="btg-page-nav__actions">
          <Link className="btg-page-nav__search" href="/bus" aria-label="Bus search" data-testid="link-bus-search">
            <Search size={18} aria-hidden="true" />
          </Link>
          <button
            className="btg-page-nav__toggle"
            type="button"
            aria-label={menuOpen ? 'Close bus navigation' : 'Open bus navigation'}
            aria-expanded={menuOpen}
            aria-controls="btg-bus-page-links"
            onClick={() => setMenuOpen((open) => !open)}
            data-testid="button-toggle-bus-navigation"
          >
            {menuOpen ? <X size={19} aria-hidden="true" /> : <Menu size={19} aria-hidden="true" />}
          </button>
        </div>
      </div>
    </nav>
  );
}
