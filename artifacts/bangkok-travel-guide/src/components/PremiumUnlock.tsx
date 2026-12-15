import { useEffect, useState } from "react";
import { ArrowRight, LockKeyhole, X } from "lucide-react";
import { Link } from "wouter";
import "./PremiumUnlock.css";

export type LockedPremiumItem = {
  title: string;
  feature: string;
};

export function PremiumLockedCard({
  title,
  subtitle,
  imageUrl,
  imageAlt,
  feature,
  onUnlock,
  hideWhenImageUnavailable = false,
  onImageUnavailable,
  imageLoading = "lazy",
}: {
  title: string;
  subtitle?: string;
  imageUrl?: string;
  imageAlt?: string;
  feature: string;
  onUnlock: (item: LockedPremiumItem) => void;
  hideWhenImageUnavailable?: boolean;
  onImageUnavailable?: () => void;
  imageLoading?: "eager" | "lazy";
}) {
  const [imageUnavailable, setImageUnavailable] = useState(false);
  if (hideWhenImageUnavailable && (!imageUrl?.trim() || imageUnavailable)) return null;

  return (
    <button
      type="button"
      className="premium-locked-card"
      onClick={() => onUnlock({ title, feature })}
      aria-label={`Subscribe to unlock ${title}`}
      data-testid="button-premium-locked-item"
    >
      {imageUrl && <img src={imageUrl} alt={imageAlt ?? ""} loading={imageLoading} onError={() => {
        setImageUnavailable(true);
        onImageUnavailable?.();
      }} />}
      <span className="premium-locked-card__body">
        <span className="premium-locked-card__lock"><LockKeyhole size={14} /> Premium</span>
        <strong>{title}</strong>
        {subtitle && <span className="premium-locked-card__subtitle">{subtitle}</span>}
        <span className="premium-locked-card__action">Subscribe to unlock</span>
      </span>
    </button>
  );
}

export function PremiumUnlockDialog({
  item,
  onClose,
}: {
  item: LockedPremiumItem | null;
  onClose: () => void;
}) {
  useEffect(() => {
    if (!item) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [item, onClose]);

  if (!item) return null;
  return (
    <div className="premium-unlock-backdrop" onMouseDown={(event) => {
      if (event.target === event.currentTarget) onClose();
    }}>
      <section
        className="premium-unlock-dialog"
        role="dialog"
        aria-modal="true"
        aria-labelledby="premium-unlock-title"
        aria-describedby="premium-unlock-description"
        data-testid="dialog-premium-unlock"
      >
        <button className="premium-unlock-dialog__close" type="button" onClick={onClose} aria-label="Close">
          <X size={19} />
        </button>
        <span className="premium-unlock-dialog__icon"><LockKeyhole size={22} /></span>
        <p className="premium-unlock-dialog__eyebrow">{item.feature}</p>
        <h2 id="premium-unlock-title">Subscribe to unlock premium feature</h2>
        <p id="premium-unlock-description">
          <strong>{item.title}</strong> is included with Premium. Get the seven-day Premium pass to unlock all listings and remove the daily Metro calculation limit.
        </p>
        <Link href="/subscribe" className="premium-unlock-dialog__continue" data-testid="link-premium-unlock">
          View Premium pass <ArrowRight size={17} />
        </Link>
        <button className="premium-unlock-dialog__back" type="button" onClick={onClose}>Keep browsing free listings</button>
      </section>
    </div>
  );
}
