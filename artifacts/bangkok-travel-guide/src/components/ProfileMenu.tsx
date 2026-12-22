import { Link, useLocation } from 'wouter';
import { useAuth } from '../lib/auth-client';
import { useQuery } from '@tanstack/react-query';
import { ShieldCheck, UserRound } from 'lucide-react';
import { getStaticTranslation, useLanguage } from '../i18n/LanguageProvider';
import { adminFetch } from '../lib/admin-fetch';

async function checkAdminAccess(): Promise<{ canAdmin: boolean }> {
  const response = await adminFetch('/api/admin/access');
  if (response.status === 403) return { canAdmin: false };
  if (!response.ok) throw new Error('Admin access check failed');
  const result = await response.json() as { canAdmin?: boolean };
  return { canAdmin: result.canAdmin === true };
}

export function AdminPageLink({
  className = 'profile-menu-trigger profile-menu-page-link',
  onClick,
}: {
  className?: string;
  onClick?: () => void;
}) {
  const [pathname] = useLocation();
  const { isLoaded, isSignedIn, userId } = useAuth();
  const currentPath = pathname.replace(/\/+$/, '') || '/';
  const adminAccess = useQuery({
    queryKey: ['admin-access', userId],
    queryFn: checkAdminAccess,
    enabled: Boolean(isLoaded && isSignedIn),
    retry: false,
    staleTime: 60_000,
  });

  if (!adminAccess.data?.canAdmin) return null;

  return (
    <Link
      href="/admin"
      className={`${className}${currentPath === '/admin' ? ' nav-current' : ''}`}
      aria-current={currentPath === '/admin' ? 'page' : undefined}
      data-testid="link-admin"
      onClick={onClick}
    >
      <ShieldCheck size={15} aria-hidden="true" />
      <span>Admin</span>
    </Link>
  );
}

export function ProfileMenu({ iconOnly = false }: { iconOnly?: boolean } = {}) {
  const [pathname] = useLocation();
  const { locale } = useLanguage();
  const currentPath = pathname.replace(/\/+$/, '') || '/';
  const active = currentPath === '/profile';

  return (
    <div className="profile-menu">
      <AdminPageLink />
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
