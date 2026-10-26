import { useEffect, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react';
import { Minus, Plus, RotateCcw } from 'lucide-react';
import transitNetworkMap from '../assets/bangkok-transit-network.svg';
import { useLanguage, getStaticTranslation } from '../i18n/LanguageProvider';
import { metroFieldTranslations } from '../i18n/metroFieldTranslations';
import './MetroMapPlanner.css';

const MIN_ZOOM = 0.5;
const MAX_ZOOM = 4;
const ZOOM_STEP = 0.25;
const DEFAULT_ZOOM = 1;

function translate(locale: string, source: string) {
  const metroCopy = metroFieldTranslations[locale as keyof typeof metroFieldTranslations]?.[source];
  return metroCopy ?? getStaticTranslation(locale as keyof typeof metroFieldTranslations, source);
}

function panWithKeyboard(event: KeyboardEvent<HTMLDivElement>) {
  const amount = event.shiftKey ? 150 : 65;
  const delta: Record<string, [number, number]> = {
    ArrowLeft: [-amount, 0],
    ArrowRight: [amount, 0],
    ArrowUp: [0, -amount],
    ArrowDown: [0, amount],
  };
  const direction = delta[event.key];
  if (!direction) return;
  event.preventDefault();
  event.currentTarget.scrollBy({
    left: direction[0],
    top: direction[1],
    behavior: 'smooth',
  });
}

export function MetroMapPlanner() {
  const { locale } = useLanguage();
  const t = (source: string) => translate(locale, source);
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [zoom, setZoom] = useState(DEFAULT_ZOOM);
  const viewportRef = useRef<HTMLDivElement>(null);
  const zoomAnchorRef = useRef<{ x: number; y: number } | null>(null);
  const dragRef = useRef<{ x: number; y: number; left: number; top: number } | null>(null);

  const changeZoom = (nextZoom: number) => {
    const viewport = viewportRef.current;
    if (viewport) {
      zoomAnchorRef.current = {
        x: (viewport.scrollLeft + viewport.clientWidth / 2) / viewport.scrollWidth,
        y: (viewport.scrollTop + viewport.clientHeight / 2) / viewport.scrollHeight,
      };
    }
    setZoom(Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, Math.round(nextZoom * 100) / 100)));
  };

  useEffect(() => {
    const viewport = viewportRef.current;
    const anchor = zoomAnchorRef.current;
    if (!viewport || !anchor) return undefined;

    const frame = window.requestAnimationFrame(() => {
      viewport.scrollLeft = anchor.x * viewport.scrollWidth - viewport.clientWidth / 2;
      viewport.scrollTop = anchor.y * viewport.scrollHeight - viewport.clientHeight / 2;
      zoomAnchorRef.current = null;
    });
    return () => window.cancelAnimationFrame(frame);
  }, [zoom]);

  const startMousePan = (event: PointerEvent<HTMLDivElement>) => {
    if (event.pointerType !== 'mouse' || event.button !== 0) return;
    dragRef.current = {
      x: event.clientX,
      y: event.clientY,
      left: event.currentTarget.scrollLeft,
      top: event.currentTarget.scrollTop,
    };
    event.currentTarget.setPointerCapture(event.pointerId);
  };

  const continueMousePan = (event: PointerEvent<HTMLDivElement>) => {
    const drag = dragRef.current;
    if (!drag) return;
    event.currentTarget.scrollLeft = drag.left - (event.clientX - drag.x);
    event.currentTarget.scrollTop = drag.top - (event.clientY - drag.y);
  };

  const endMousePan = (event: PointerEvent<HTMLDivElement>) => {
    dragRef.current = null;
    if (event.currentTarget.hasPointerCapture(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId);
    }
  };

  const stageWidth = `${Math.max(100, zoom * 100)}%`;
  const imageWidth = `${Math.min(100, zoom * 100)}%`;

  return (
    <section className="metro-map-planner" aria-label={t('Bangkok rail network')}>
      <form className="metro-map-planner__search" onSubmit={(event) => event.preventDefault()}>
        <label className="metro-map-planner__field">
          <span className="metro-map-planner__field-label">
            <span className="metro-map-planner__marker metro-map-planner__marker--from" aria-hidden="true" />
            {t('From')}
          </span>
          <input
            type="search"
            value={from}
            onChange={(event) => setFrom(event.target.value)}
            placeholder={t('Search a station')}
            aria-label={t('From')}
            autoComplete="off"
            data-testid="input-metro-from"
          />
        </label>
        <div className="metro-map-planner__connector" aria-hidden="true" />
        <label className="metro-map-planner__field">
          <span className="metro-map-planner__field-label">
            <span className="metro-map-planner__marker metro-map-planner__marker--to" aria-hidden="true" />
            {t('To')}
          </span>
          <input
            type="search"
            value={to}
            onChange={(event) => setTo(event.target.value)}
            placeholder={t('Search a station')}
            aria-label={t('To')}
            autoComplete="off"
            data-testid="input-metro-to"
          />
        </label>
      </form>

      <div className="metro-map-planner__map-area">
        <div className="metro-map__intro">
          <div className="metro-map__intro-copy">
            <h2>{t('Bangkok rail network')}</h2>
            <p id="metro-map-description">{t('Use the network map to find your bearings across Bangkok.')}</p>
          </div>
          <div className="metro-map-planner__zoom" role="group" aria-label={t('Map zoom controls')}>
            <button
              type="button"
              aria-label={t('Zoom out')}
              title={t('Zoom out')}
              onClick={() => changeZoom(zoom - ZOOM_STEP)}
              disabled={zoom <= MIN_ZOOM}
              data-testid="button-metro-zoom-out"
            >
              <Minus size={17} aria-hidden="true" />
            </button>
            <button
              type="button"
              aria-label={t('Zoom in')}
              title={t('Zoom in')}
              onClick={() => changeZoom(zoom + ZOOM_STEP)}
              disabled={zoom >= MAX_ZOOM}
              data-testid="button-metro-zoom-in"
            >
              <Plus size={17} aria-hidden="true" />
            </button>
            <button
              type="button"
              aria-label={t('Reset zoom')}
              title={t('Reset zoom')}
              onClick={() => changeZoom(DEFAULT_ZOOM)}
              disabled={zoom === DEFAULT_ZOOM}
              data-testid="button-metro-zoom-reset"
            >
              <RotateCcw size={16} aria-hidden="true" />
            </button>
          </div>
        </div>
        <div
          ref={viewportRef}
          className="metro-map-planner__viewport"
          role="region"
          aria-label={t("Bangkok Metropolitan Rapid Transit Network map, including rail lines, stations, and the map's original attribution.")}
          aria-describedby="metro-map-description"
          tabIndex={0}
          onKeyDown={panWithKeyboard}
          onPointerDown={startMousePan}
          onPointerMove={continueMousePan}
          onPointerUp={endMousePan}
          onPointerCancel={endMousePan}
          data-testid="region-metro-map"
        >
          <div className="metro-map__stage" style={{ width: stageWidth }}>
            <img
              className="metro-map__artwork"
              style={{ width: imageWidth }}
              src={transitNetworkMap}
              alt={t("Bangkok Metropolitan Rapid Transit Network map, including rail lines, stations, and the map's original attribution.")}
              draggable={false}
              data-no-translate="true"
              data-testid="image-bangkok-transit-network"
            />
          </div>
        </div>
      </div>
    </section>
  );
}
