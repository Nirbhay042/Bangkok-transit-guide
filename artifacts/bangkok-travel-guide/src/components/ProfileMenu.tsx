import { useId, useLayoutEffect, useRef, useState, type CSSProperties } from 'react';
import { createPortal } from 'react-dom';
import { useClerk } from '@clerk/react';
import { Link, useLocation } from 'wouter';
import { ChevronDown, LogOut, UserRound } from 'lucide-react';
import { getStaticTranslation, useLanguage } from '../i18n/LanguageProvider';

export function ProfileMenu({ iconOnly = false }: { iconOnly?: boolean } = {}) {
  const [open, setOpen] = useState(false);
  const [signingOut, setSigningOut] = useState(false);
  const [signOutError, setSignOutError] = useState('');
  const [menuPosition, setMenuPosition] = useState<CSSProperties>();
  const rootRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const { signOut } = useClerk();
  const [pathname, setLocation] = useLocation();
  const { locale } = useLanguage();
  const currentPath = pathname.replace(/\/+$/, '') || '/';
  const basePath = import.meta.env.BASE_URL.replace(/\/$/, '');
  const menuId = `profile-menu-${useId()}`;
  useLayoutEffect(() => {
    if (!open) return;
    const updatePosition = () => {
      const trigger = triggerRef.current;
      if (!trigger) return;
      const bounds = trigger.getBoundingClientRect();
      const width = Math.min(230, window.innerWidth - 16);
      const left = Math.max(8, Math.min(window.innerWidth - width - 8, bounds.right - width));
      const maxHeight = Math.min(460, window.innerHeight * 0.72);
      const estimatedHeight = Math.min(maxHeight, 220);
      let top = bounds.bottom + 8;
      if (top + estimatedHeight > window.innerHeight - 8) {
        top = Math.max(8, bounds.top - estimatedHeight - 8);
      }
      setMenuPosition({
        position: 'fixed',
        top,
        left,
        right: 'auto',
        width,
        maxHeight,
        overflowY: 'auto',
        zIndex: 30000,
      });
    };
    const closeOnOutsidePress = (event: PointerEvent) => {
      const target = event.target as Node;
      if (!rootRef.current?.contains(target) && !menuRef.current?.contains(target)) setOpen(false);
    };
    updatePosition();
    window.addEventListener('resize', updatePosition);
    window.addEventListener('scroll', updatePosition, true);
    document.addEventListener('pointerdown', closeOnOutsidePress);
    return () => {
      window.removeEventListener('resize', updatePosition);
      window.removeEventListener('scroll', updatePosition, true);
      document.removeEventListener('pointerdown', closeOnOutsidePress);
    };
  }, [open]);

  async function handleSignOut() {
    setSigningOut(true);
    setSignOutError('');
    try {
      await signOut({ redirectUrl: basePath || '/' });
      setOpen(false);
      // Keep navigation deterministic if the SDK clears the session without
      // performing a full-page redirect in the current browser context.
      setLocation('/');
    } catch {
      setSignOutError('Could not sign out. Please try again.');
      setSigningOut(false);
    }
  }

  return (
    <>
      <div
        className="profile-menu"
        ref={rootRef}
        onKeyDown={(event) => {
          if (event.key === 'Escape') setOpen(false);
        }}
      >
        {iconOnly ? (
          <button
            ref={triggerRef}
            type="button"
            className="profile-menu-trigger profile-menu-account-trigger profile-menu-icon-only"
            aria-label={getStaticTranslation(locale, 'Profile')}
            title={getStaticTranslation(locale, 'Profile')}
            aria-expanded={open}
            aria-haspopup="menu"
            aria-controls={menuId}
            onClick={() => setOpen((value) => !value)}
            data-testid="button-profile-menu"
          >
            <UserRound size={18} aria-hidden="true" />
          </button>
        ) : (
          <>
            <Link
              href="/profile"
              className={`profile-menu-trigger profile-menu-page-link${currentPath === '/profile' ? ' nav-current' : ''}`}
              aria-current={currentPath === '/profile' ? 'page' : undefined}
              data-testid="link-profile"
            >
              <UserRound size={15} aria-hidden="true" />
              <span>{getStaticTranslation(locale, 'Profile')}</span>
            </Link>
            <button
              ref={triggerRef}
              type="button"
              className="profile-menu-trigger profile-menu-account-trigger"
              aria-label="Open account menu"
              aria-expanded={open}
              aria-haspopup="menu"
              aria-controls={menuId}
              onClick={() => setOpen((value) => !value)}
              data-testid="button-profile-menu"
            >
              <ChevronDown size={13} aria-hidden="true" />
            </button>
          </>
        )}
      </div>
      {open && createPortal(
        <div
          ref={menuRef}
          className="profile-menu-list"
          id={menuId}
          role="menu"
          style={menuPosition}
        >
          {iconOnly && (
            <Link
              href="/profile"
              role="menuitem"
              onClick={() => setOpen(false)}
              data-testid="link-profile-menu-item"
            >
              <UserRound size={14} aria-hidden="true" /> {getStaticTranslation(locale, 'Profile')}
            </Link>
          )}
          <button
            type="button"
            role="menuitem"
            onClick={() => void handleSignOut()}
            aria-busy={signingOut}
            disabled={signingOut}
            data-testid="button-profile-sign-out"
          >
            <LogOut size={14} aria-hidden="true" /> {signingOut ? 'Signing out…' : 'Sign out'}
          </button>
          {signOutError && <p className="form-error" role="alert">{signOutError}</p>}
        </div>,
        document.body,
      )}
    </>
  );
}
