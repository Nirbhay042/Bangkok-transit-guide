import { Camera, MessageCircle, UserRound } from 'lucide-react';
import './_group.css';
import './Arranged.css';

export function Arranged() {
  return (
    <main className="profile-nav-preview profile-nav-preview--arranged">
      <nav className="traveler-hub-nav" aria-label="Traveler sections">
        <span className="traveler-hub-nav__label">YOUR BANGKOK</span>
        <a href="#profile" className="active" aria-current="page" data-testid="link-hub-profile">
          <UserRound size={16} aria-hidden="true" />
          <span>Your Profile</span>
        </a>
        <a href="#community" data-testid="link-hub-community">
          <MessageCircle size={16} aria-hidden="true" />
          <span>Community</span>
        </a>
        <a href="#photos" data-testid="link-hub-photos">
          <Camera size={16} aria-hidden="true" />
          <span>Traveler Photos</span>
        </a>
      </nav>
    </main>
  );
}
