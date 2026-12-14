import { Hotel, Landmark, Store, TrainFront, UtensilsCrossed } from 'lucide-react';
import { createPortal } from 'react-dom';
import { Link } from 'wouter';
import './MobileGuideNav.css';

const guideLinks = [
  { href: '/guide/hotels', label: 'Hotels', Icon: Hotel },
  { href: '/guide/metro', label: 'Metro', Icon: TrainFront },
  { href: '/guide/restaurants', label: 'Restaurants', Icon: UtensilsCrossed },
  { href: '/guide/attractions', label: 'Attractions', Icon: Landmark },
  { href: '/guide/markets', label: 'Markets', Icon: Store },
];

export function MobileGuideNav({ currentPath }: { currentPath: string }) {
  if (typeof document === 'undefined') return null;

  return createPortal(
    <nav className="mobile-guide-nav" aria-label="Bangkok guide shortcuts">
      {guideLinks.map(({ href, label, Icon }) => {
        const isActive = currentPath === href || currentPath.startsWith(`${href}/`);
        return (
          <Link
            key={href}
            href={href}
            className={isActive ? 'is-active' : undefined}
            aria-label={label}
            aria-current={isActive ? 'page' : undefined}
            title={label}
            data-testid={`link-mobile-guide-${label.toLowerCase()}`}
          >
            <Icon size={19} strokeWidth={2.1} aria-hidden="true" />
            <span className="mobile-guide-nav__label">{label}</span>
          </Link>
        );
      })}
    </nav>,
    document.body,
  );
}
