import { useEffect, useState } from "react";
import { ArrowRight, LockKeyhole, X } from "lucide-react";
import { Link } from "wouter";
import { useAuth } from "../lib/auth-client";
import {
  getGetSubscriptionAccessPolicyQueryKey,
  useGetSubscriptionAccessPolicy,
} from "@workspace/api-client-react";
import "./PremiumUnlock.css";

export type LockedPremiumItem = {
  title: string;
  feature: string;
};

export function PremiumLockOverlay({
  title,
  feature,
}: {
  title: string;
  feature: string;
}) {
  const { isSignedIn } = useAuth();
  const basePath = import.meta.env.BASE_URL.replace(/\/$/, "");
  const subscriptionPath = `${basePath}/subscribe` || "/subscribe";
  const continueHref = isSignedIn
    ? subscriptionPath
    : `${basePath}/sign-in?redirect_url=${encodeURIComponent(subscriptionPath)}`;
  return (
    <div className="premium-lock-overlay">
      <span className="premium-lock-overlay__badge"><LockKeyhole size={15} /> Premium</span>
      <Link
        className="premium-lock-overlay__action"
        href={continueHref}
        aria-label={`Subscribe to unlock ${title}`}
        data-testid="button-premium-card-unlock"
      >
        Subscribe to unlock <ArrowRight size={15} />
      </Link>
    </div>
  );
}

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
  const { isSignedIn } = useAuth();
  const accessPolicy = useGetSubscriptionAccessPolicy({
    query: {
      queryKey: getGetSubscriptionAccessPolicyQueryKey(),
      staleTime: 0,
      refetchInterval: 15_000,
      refetchOnWindowFocus: true,
    },
  });
  useEffect(() => {
    if (!item) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [item, onClose]);
  useEffect(() => {
    if (accessPolicy.data?.enabled === false || accessPolicy.isError) onClose();
  }, [accessPolicy.data?.enabled, accessPolicy.isError, onClose]);

  if (!item || accessPolicy.data?.enabled !== true || accessPolicy.isError) return null;
  const basePath = import.meta.env.BASE_URL.replace(/\/$/, "");
  const subscriptionPath = `${basePath}/subscribe` || "/subscribe";
  const continueHref = isSignedIn
    ? subscriptionPath
    : `${basePath}/sign-in?redirect_url=${encodeURIComponent(subscriptionPath)}`;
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
          <strong>{item.title}</strong> is included with Premium. Get a pass to unlock this listing and remove the daily Metro and bus search limits.
        </p>
        <Link href={continueHref} className="premium-unlock-dialog__continue" data-testid="link-premium-unlock">
          {isSignedIn ? "View Premium pass" : "Sign in to continue"} <ArrowRight size={17} />
        </Link>
        <button className="premium-unlock-dialog__back" type="button" onClick={onClose}>Keep browsing free listings</button>
      </section>
    </div>
  );
}
