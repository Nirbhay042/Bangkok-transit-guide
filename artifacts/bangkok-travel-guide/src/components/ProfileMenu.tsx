import { useId, useLayoutEffect, useRef, useState, type CSSProperties } from 'react';
import { createPortal } from 'react-dom';
import { useClerk } from '@clerk/react';
import { Link, useLocation } from 'wouter';
import { Camera, ChevronDown, LogOut, MessageCircle, UserRound } from 'lucide-react';

export function ProfileMenu() {
  const [open, setOpen] = useState(false);
  const [signingOut, setSigningOut] = useState(false);
  const [signOutError, setSignOutError] = useState('');
  const [menuPosition, setMenuPosition] = useState<CSSProperties>();
  const rootRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const { signOut } = useClerk();
  const [pathname, setLocation] = useLocation();
  const basePath = import.meta.env.BASE_URL.replace(/\/$/, '');
  const currentPath = pathname.replace(/\/+$/, '') || '/';
  const menuId = `profile-menu-${useId()}`;
  const profileSectionActive = ['/profile', '/community', '/photos'].some((path) => (
    currentPath === path || currentPath.startsWith(`${path}/`)
  ));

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
        <button
          ref={triggerRef}
          type="button"
          className="profile-menu-trigger"
          aria-expanded={open}
          aria-haspopup="menu"
          aria-current={profileSectionActive ? 'page' : undefined}
          aria-controls={menuId}
          onClick={() => setOpen((value) => !value)}
          data-testid="button-profile-menu"
        >
          <UserRound size={15} aria-hidden="true" />
          <span>Profile</span>
          <ChevronDown size={13} aria-hidden="true" />
        </button>
      </div>
      {open && createPortal(
        <div
          ref={menuRef}
          className="profile-menu-list"
          id={menuId}
          role="menu"
          style={menuPosition}
        >
          <Link href="/profile" role="menuitem" aria-current={currentPath === '/profile' ? 'page' : undefined} onClick={() => setOpen(false)} data-testid="link-your-profile">
            <UserRound size={14} aria-hidden="true" /> Your profile
          </Link>
          <Link href="/community" role="menuitem" aria-current={currentPath === '/community' ? 'page' : undefined} onClick={() => setOpen(false)} data-testid="link-profile-community">
            <MessageCircle size={14} aria-hidden="true" /> Community
          </Link>
          <Link href="/photos" role="menuitem" aria-current={currentPath === '/photos' ? 'page' : undefined} onClick={() => setOpen(false)} data-testid="link-profile-photos">
            <Camera size={14} aria-hidden="true" /> Traveler photos
          </Link>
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
