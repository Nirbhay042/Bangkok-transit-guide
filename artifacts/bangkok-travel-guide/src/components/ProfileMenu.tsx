import { useEffect, useRef, useState } from 'react';
import { useClerk } from '@clerk/react';
import { Link } from 'wouter';
import { Camera, ChevronDown, LogOut, MessageCircle, UserRound } from 'lucide-react';

export function ProfileMenu() {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const { signOut } = useClerk();
  const basePath = import.meta.env.BASE_URL.replace(/\/$/, '');

  useEffect(() => {
    if (!open) return;
    const closeOnOutsidePress = (event: PointerEvent) => {
      if (!rootRef.current?.contains(event.target as Node)) setOpen(false);
    };
    document.addEventListener('pointerdown', closeOnOutsidePress);
    return () => document.removeEventListener('pointerdown', closeOnOutsidePress);
  }, [open]);

  return (
    <div
      className="profile-menu"
      ref={rootRef}
      onKeyDown={(event) => {
        if (event.key === 'Escape') setOpen(false);
      }}
      onBlurCapture={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setOpen(false);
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
            onClick={() => {
              setOpen(false);
              void signOut({ redirectUrl: basePath || '/' });
            }}
            data-testid="button-profile-sign-out"
          >
            <LogOut size={14} aria-hidden="true" /> Sign out
          </button>
        </div>
      )}
    </div>
  );
}
