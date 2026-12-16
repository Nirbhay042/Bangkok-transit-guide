import { useEffect, useId, useRef, useState } from 'react';
import { Link, useLocation } from 'wouter';
import { Globe2, Settings, UserRound } from 'lucide-react';
import { useAuth } from '../lib/auth-client';
import { getStaticTranslation, useLanguage } from '../i18n/LanguageProvider';
import { LanguageMenu } from '../i18n/LanguageMenu';
import { AdminPageLink } from './ProfileMenu';
import './SettingsMenu.css';

export function SettingsMenu({ variant = 'default' }: { variant?: 'default' | 'home-header' } = {}) {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const panelId = useId();
  const [pathname] = useLocation();
  const { isSignedIn } = useAuth();
  const { locale } = useLanguage();
  const currentPath = pathname.replace(/\/+$/, '') || '/';
  const triggerLabel = getStaticTranslation(locale, 'Profile');

  useEffect(() => {
    if (!open) return;
    const closeOnOutsidePress = (event: PointerEvent) => {
      if (!rootRef.current?.contains(event.target as Node)) setOpen(false);
    };
    document.addEventListener('pointerdown', closeOnOutsidePress, true);
    return () => document.removeEventListener('pointerdown', closeOnOutsidePress, true);
  }, [open]);

  const close = () => setOpen(false);

  return (
    <div
      className={`settings-menu${open ? ' settings-menu--open' : ''}${variant !== 'default' ? ` settings-menu--${variant}` : ''}`}
      ref={rootRef}
      onKeyDown={(event) => {
        if (event.key === 'Escape') close();
      }}
    >
      <button
        className="settings-menu__trigger"
        type="button"
        aria-label={triggerLabel}
        title={triggerLabel}
        aria-haspopup="true"
        aria-expanded={open}
        aria-controls={panelId}
        onClick={() => setOpen((value) => !value)}
        data-testid="button-profile-menu"
      >
        <UserRound size={18} aria-hidden="true" />
      </button>
      {open && (
        <div className="settings-menu__panel" id={panelId}>
          <Link
            href="/profile"
            className={`settings-menu__item${currentPath === '/profile' ? ' is-current' : ''}`}
            aria-current={currentPath === '/profile' ? 'page' : undefined}
            onClick={close}
            data-testid="link-profile-menu-profile"
          >
            <UserRound size={16} aria-hidden="true" />
            <span>{getStaticTranslation(locale, 'Profile')}</span>
          </Link>
          <Link
            href="/settings"
            className={`settings-menu__item${currentPath === '/settings' ? ' is-current' : ''}`}
            aria-current={currentPath === '/settings' ? 'page' : undefined}
            onClick={close}
            data-testid="link-profile-menu-settings"
          >
            <Settings size={16} aria-hidden="true" />
            <span>{getStaticTranslation(locale, 'Settings')}</span>
          </Link>
          <div className="settings-menu__language">
            <span className="settings-menu__language-label">
              <Globe2 size={16} aria-hidden="true" />
              {getStaticTranslation(locale, 'Language')}
            </span>
            <LanguageMenu onSelection={close} />
          </div>
          {isSignedIn && <AdminPageLink className="settings-menu__item" onClick={close} />}
        </div>
      )}
    </div>
  );
}
