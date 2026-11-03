import { Link, useLocation } from 'wouter';
import { UserRound } from 'lucide-react';
import { getStaticTranslation, useLanguage } from '../i18n/LanguageProvider';

export function ProfileMenu({ iconOnly = false }: { iconOnly?: boolean } = {}) {
  const [pathname] = useLocation();
  const { locale } = useLanguage();
  const currentPath = pathname.replace(/\/+$/, '') || '/';
  const active = currentPath === '/profile';

  return (
    <div className="profile-menu">
      <Link
        href="/profile"
        className={`profile-menu-trigger ${iconOnly ? 'profile-menu-account-trigger profile-menu-icon-only' : 'profile-menu-page-link'}${active ? ' nav-current' : ''}`}
        aria-label={iconOnly ? getStaticTranslation(locale, 'Profile') : undefined}
        title={iconOnly ? getStaticTranslation(locale, 'Profile') : undefined}
        aria-current={active ? 'page' : undefined}
        data-testid="link-profile"
      >
        <UserRound size={iconOnly ? 18 : 15} aria-hidden="true" />
        {!iconOnly && <span>{getStaticTranslation(locale, 'Profile')}</span>}
      </Link>
    </div>
  );
}
