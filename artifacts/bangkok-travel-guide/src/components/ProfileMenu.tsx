import { useEffect, useRef, useState } from 'react';
import { useClerk } from '@clerk/react';
import { Link, useLocation } from 'wouter';
import { Camera, ChevronDown, LogOut, MessageCircle, UserRound } from 'lucide-react';

export function ProfileMenu() {
  const [open, setOpen] = useState(false);
  const [signingOut, setSigningOut] = useState(false);
  const [signOutError, setSignOutError] = useState('');
  const rootRef = useRef<HTMLDivElement>(null);
  const { signOut } = useClerk();
  const [, setLocation] = useLocation();
  const basePath = import.meta.env.BASE_URL.replace(/\/$/, '');

  useEffect(() => {
    if (!open) return;
    const closeOnOutsidePress = (event: PointerEvent) => {
      if (!rootRef.current?.contains(event.target as Node)) setOpen(false);
    };
    document.addEventListener('pointerdown', closeOnOutsidePress);
    return () => document.removeEventListener('pointerdown', closeOnOutsidePress);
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
    <div
      className="profile-menu"
      ref={rootRef}
      onKeyDown={(event) => {
        if (event.key === 'Escape') setOpen(false);
      }}
      onBlurCapture={(event) => {
        const nextTarget = event.relatedTarget;
        if (nextTarget && !event.currentTarget.contains(nextTarget as Node)) setOpen(false);
      }}
    >
      <button
        type="button"
        className="profile-menu-trigger"
        aria-expanded={open}
        aria-controls="profile-menu-links"
        onClick={() => setOpen((value) => !value)}
        data-testid="button-profile-menu"
      >
        <UserRound size={15} aria-hidden="true" />
        <span>Profile</span>
        <ChevronDown size={13} aria-hidden="true" />
      </button>
      {open && (
        <div className="profile-menu-list" id="profile-menu-links">
          <Link href="/profile" onClick={() => setOpen(false)} data-testid="link-your-profile">
            <UserRound size={14} aria-hidden="true" /> Your profile
          </Link>
          <Link href="/community" onClick={() => setOpen(false)} data-testid="link-profile-community">
            <MessageCircle size={14} aria-hidden="true" /> Community
          </Link>
          <Link href="/photos" onClick={() => setOpen(false)} data-testid="link-profile-photos">
            <Camera size={14} aria-hidden="true" /> Traveler photos
          </Link>
          <button
            type="button"
            onClick={() => void handleSignOut()}
            disabled={signingOut}
            data-testid="button-profile-sign-out"
          >
            <LogOut size={14} aria-hidden="true" /> {signingOut ? 'Signing out…' : 'Sign out'}
          </button>
          {signOutError && <p className="form-error" role="alert">{signOutError}</p>}
        </div>
      )}
    </div>
  );
}
