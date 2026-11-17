/** The user's supplied Bangkok Transit Guide mark, cropped for compact headers. */
export function TransitBrandMark() {
  return (
    <img
      className="transit-brand-mark"
      src={`${import.meta.env.BASE_URL}bangkok-transit-guide-symbol.png`}
      alt=""
      aria-hidden="true"
    />
  );
}

export function TransitBrandLockup({ siteName = 'Bangkok Transit Guide' }: { siteName?: string }) {
  return (
    <span className="transit-brand-lockup">
      <span className="brand-logo-mark"><TransitBrandMark /></span>
      <span className="transit-brand-name">{siteName}</span>
    </span>
  );
}
