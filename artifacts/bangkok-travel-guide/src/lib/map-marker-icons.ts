export const HOTEL_DESTINATION_MARKER_SVG = `<svg xmlns="http://www.w3.org/2000/svg" width="72" height="80" viewBox="0 0 72 80" aria-hidden="true">
  <path d="M36 76S7 44 7 29a29 29 0 1 1 58 0C65 44 36 76 36 76Z" fill="#ff9d12" stroke="#fff" stroke-width="3"/>
  <circle cx="36" cy="28" r="21" fill="#fff"/>
  <g fill="#ff9d12">
    <path d="M14 24h12v22H14zM28 14h16v32H28zM46 24h12v22H46z"/>
  </g>
  <g fill="#fff">
    <path d="M17 28h3v4h-3zm5 0h2v4h-2zm-5 7h3v4h-3zm5 0h2v4h-2z"/>
    <path d="M31 25h3v4h-3zm7 0h3v4h-3zm-7 7h3v4h-3zm7 0h3v4h-3zm-7 7h3v4h-3zm7 0h3v4h-3z"/>
    <path d="M49 28h3v4h-3zm5 0h2v4h-2zm-5 7h3v4h-3zm5 0h2v4h-2z"/>
  </g>
  <path d="M28 20h16v5H28z" fill="#f08c0d"/>
  <text x="36" y="24" text-anchor="middle" font-family="Arial,sans-serif" font-size="4.8" font-weight="700" fill="#fff">HOTEL</text>
</svg>`;

export const SEARCH_RESULT_MARKER_SVG = `<svg xmlns="http://www.w3.org/2000/svg" width="72" height="80" viewBox="0 0 72 80" aria-hidden="true">
  <path d="M36 77S9 45 9 29a27 27 0 1 1 54 0C63 45 36 77 36 77Z" fill="#f00012"/>
  <circle cx="36" cy="29" r="14" fill="#fff"/>
</svg>`;

export const PINNED_MAP_LOCATION_MARKER_SVG = `<svg xmlns="http://www.w3.org/2000/svg" width="58" height="68" viewBox="0 0 72 84" aria-hidden="true">
  <defs>
    <filter id="saved-flag-shadow" x="-30%" y="-20%" width="160%" height="150%">
      <feDropShadow dx="0" dy="2" stdDeviation="2" flood-color="#59131a" flood-opacity=".3"/>
    </filter>
  </defs>
  <path d="M26 77V9" fill="none" stroke="#633b2b" stroke-width="6" stroke-linecap="round"/>
  <path d="M29 11c15-7 27 8 39 1v27c-13 7-25-8-39-1V11Z" fill="#e33246" stroke="#fff" stroke-width="3" stroke-linejoin="round" filter="url(#saved-flag-shadow)"/>
  <path d="M34 16c10-3 18 6 28 3" fill="none" stroke="#ff8792" stroke-width="3" stroke-linecap="round" opacity=".8"/>
  <circle cx="26" cy="8" r="5" fill="#e33246" stroke="#fff" stroke-width="2"/>
  <ellipse cx="26" cy="79" rx="11" ry="3" fill="#52332b" opacity=".22"/>
</svg>`;

export const TRACKING_START_MARKER_SVG = `<svg xmlns="http://www.w3.org/2000/svg" width="72" height="84" viewBox="0 0 72 84" aria-hidden="true">
  <defs>
    <linearGradient id="tracking-start-red" x1="13" y1="6" x2="60" y2="68" gradientUnits="userSpaceOnUse">
      <stop stop-color="#ff5363"/><stop offset="1" stop-color="#bd1028"/>
    </linearGradient>
    <filter id="tracking-start-shadow" x="-25%" y="-15%" width="150%" height="145%">
      <feDropShadow dx="0" dy="3" stdDeviation="2" flood-color="#4b1018" flood-opacity=".35"/>
    </filter>
  </defs>
  <ellipse cx="36" cy="78" rx="22" ry="5" fill="#d9273e" opacity=".82"/>
  <ellipse cx="36" cy="78" rx="11" ry="2.5" fill="#fff" opacity=".95"/>
  <path d="M36 68S10 42 10 27a26 26 0 1 1 52 0C62 42 36 68 36 68Z" fill="url(#tracking-start-red)" stroke="#fff" stroke-width="3" filter="url(#tracking-start-shadow)"/>
  <circle cx="36" cy="27" r="11.5" fill="#fff" stroke="#a20d22" stroke-width="2"/>
  <circle cx="36" cy="27" r="4" fill="#ff5767" opacity=".55"/>
</svg>`;
