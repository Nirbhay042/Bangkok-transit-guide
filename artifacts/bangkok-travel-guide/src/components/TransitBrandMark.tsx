/** Compact route-network monogram for the Bangkok Transit Guide brand. */
export function TransitBrandMark() {
  return (
    <svg
      className="transit-brand-mark"
      viewBox="0 0 36 36"
      fill="none"
      aria-hidden="true"
      focusable="false"
    >
      <circle cx="18" cy="18" r="16" fill="#F8F6EF" stroke="#302D4D" strokeWidth="1.5" />
      <path
        d="M12 27V9h7.2a4.5 4.5 0 0 1 0 9H12h8a4.5 4.5 0 0 1 0 9H12"
        stroke="#302D4D"
        strokeWidth="2.7"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path d="M12 9h7.2" stroke="#D84F91" strokeWidth="2.7" strokeLinecap="round" />
      <path d="M12 18h8" stroke="#3866D8" strokeWidth="2.7" strokeLinecap="round" />
      <path d="M12 27h8" stroke="#65A84D" strokeWidth="2.7" strokeLinecap="round" />
      <circle cx="19.2" cy="9" r="2" fill="#D84F91" />
      <circle cx="20" cy="18" r="2" fill="#3866D8" />
      <circle cx="20" cy="27" r="2" fill="#65A84D" />
    </svg>
  );
}
