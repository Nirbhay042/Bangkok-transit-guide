import {
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type ClipboardEvent as ReactClipboardEvent,
  type KeyboardEvent,
  type MouseEvent,
  type PointerEvent as ReactPointerEvent,
} from 'react';
import { Link } from 'wouter';
import { AppShell } from './AppShell';
import stationCatalog from '../data/metro-station-catalog.txt?raw';
import transitMapUrl from '../assets/bangkok-transit-network.svg';
import mapCopyTextSvgUrl from '../assets/bangkok-transit-map-copy-text.svg';
import pinkLineHighlightSvg from '../assets/bangkok-pink-line-highlight.svg?raw';
import { prepareMetroMapWithoutExcludedFeatures } from '../lib/metro-map-exclusions';
import { buildMetroRouteHighlightMarkup } from '../lib/metro-route-highlight';
import './MetroSections.css';

type MetroSection = 'timings' | 'info';
type TransitLine = { name: string; color: string };
type Station = { name: string; aliases: string[]; lines: TransitLine[] };

const LINE_DETAILS: Record<string, TransitLine> = {
  'MRT Pink Line': { name: 'MRT Pink Line', color: '#ce5981' },
  'MRT Purple Line': { name: 'MRT Purple Line', color: '#800080' },
  'MRT Blue Line': { name: 'MRT Blue Line', color: '#2522e3' },
  'MRT Yellow Line': { name: 'MRT Yellow Line', color: '#c4aa00' },
  'Sukhumvit Line': { name: 'BTS Sukhumvit Line', color: '#7bc447' },
  'Silom Line': { name: 'BTS Silom Line', color: '#116314' },
  'BRT Bangkok': { name: 'BRT Bangkok', color: '#fab600' },
  'Airport City Line': { name: 'Airport City Line', color: '#be2d2c' },
  'SRT Light Red Line': { name: 'SRT Light Red Line', color: '#fd5353' },
  'SRT Dark Red Line': { name: 'SRT Dark Red Line', color: '#e10506' },
  'APM Gold Line': { name: 'APM Gold Line', color: '#a58704' },
};

function buildStationList(catalog: string): Station[] {
  const stations = new Map<string, Station>();
  let activeLine: TransitLine | undefined;
  const rows = catalog.split(/\r?\n/).map((row) => row.trim()).filter(Boolean);

  for (let index = 0; index < rows.length; index += 1) {
    const row = rows[index]!;
    const line = LINE_DETAILS[row];
    if (line) {
      activeLine = line;
      continue;
    }

    const stationLine = activeLine;
    if (!stationLine) continue;
    const nextRow = rows[index + 1];
    const aliases = nextRow && /[\u0e00-\u0e7f]/.test(nextRow) ? [nextRow] : [];
    const key = row.toLocaleLowerCase();
    const station = stations.get(key) ?? { name: row, aliases: [], lines: [] };
    station.aliases.push(...aliases);
    if (!station.lines.some((item) => item.name === stationLine.name)) station.lines.push(stationLine);
    stations.set(key, station);
    if (aliases.length) index += 1;
  }
  return [...stations.values()];
}

const STATIONS = buildStationList(stationCatalog);

function StationPicker({
  direction,
  onSelect,
}: {
  direction: 'from' | 'to';
  onSelect: (station: Station | null) => void;
}) {
  const [query, setQuery] = useState('');
  const [open, setOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState(-1);
  const containerRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const listId = `metro-${direction}-stations`;
  const label = direction === 'from' ? 'From' : 'To';
  const filteredStations = useMemo(() => {
    const term = query.trim().toLocaleLowerCase();
    if (!term) return STATIONS;
    return STATIONS.filter((station) =>
      [station.name, ...station.aliases, ...station.lines.map((line) => line.name)]
        .some((item) => item.toLocaleLowerCase().includes(term)),
    );
  }, [query]);

  useEffect(() => {
    if (!open) return;
    const closeOutside = (event: PointerEvent) => {
      if (event.target instanceof Node && !containerRef.current?.contains(event.target)) setOpen(false);
    };
    document.addEventListener('pointerdown', closeOutside);
    return () => document.removeEventListener('pointerdown', closeOutside);
  }, [open]);

  function choose(station: Station) {
    setQuery(station.name);
    setOpen(false);
    onSelect(station);
    inputRef.current?.blur();
  }

  function handleKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    if (event.key === 'ArrowDown') {
      event.preventDefault();
      setOpen(true);
      setActiveIndex((index) => Math.min(index + 1, filteredStations.length - 1));
    } else if (event.key === 'ArrowUp') {
      event.preventDefault();
      setOpen(true);
      setActiveIndex((index) => Math.max(index - 1, 0));
    } else if (event.key === 'Enter' && open && filteredStations.length) {
      event.preventDefault();
      choose(filteredStations[Math.max(0, Math.min(activeIndex, filteredStations.length - 1))]!);
    } else if (event.key === 'Escape') {
      setOpen(false);
    }
  }

  return (
    <div className={`metro-station-field metro-station-field--${direction}`} ref={containerRef}>
      <label className="metro-station-field__label" htmlFor={`metro-${direction}-station`}>
        <span className={`metro-station-field__marker metro-station-field__marker--${direction}`} aria-hidden="true" />
        {label}
      </label>
      <input
        ref={inputRef}
        id={`metro-${direction}-station`}
        type="search"
        value={query}
        placeholder="Search or choose a station"
        autoComplete="off"
        role="combobox"
        aria-autocomplete="list"
        aria-expanded={open}
        aria-controls={listId}
        aria-activedescendant={open && activeIndex >= 0 ? `${listId}-${activeIndex}` : undefined}
        onFocus={() => setOpen(true)}
        onChange={(event) => {
          onSelect(null);
          setQuery(event.target.value);
          setActiveIndex(-1);
          setOpen(true);
        }}
        onKeyDown={handleKeyDown}
      />
      {open && (
        <div className="metro-station-field__options" id={listId} role="listbox" aria-label={`${label} stations`}>
          {filteredStations.length ? filteredStations.map((station, index) => (
            <button
              key={station.name}
              id={`${listId}-${index}`}
              type="button"
              role="option"
              aria-selected={query === station.name}
              className="metro-station-field__option"
              onPointerDown={(event) => event.preventDefault()}
              onMouseEnter={() => setActiveIndex(index)}
              onClick={() => choose(station)}
            >
              <span className="metro-station-field__station-name" style={{ color: station.lines[0]?.color }}>
                {station.name}
              </span>
              <small>
                {station.lines.map((line) => <span key={line.name} style={{ color: line.color }}>{line.name}</span>)}
              </small>
            </button>
          )) : <div className="metro-station-field__empty" role="status">No matching stations.</div>}
        </div>
      )}
    </div>
  );
}

function isMapCopySelection(selection: Selection | null): boolean {
  if (!selection || selection.isCollapsed) return false;
  const isMapLabelNode = (node: Node | null) => {
    if (!node) return false;
    const element = node.nodeType === Node.ELEMENT_NODE ? node as Element : node.parentElement;
    return Boolean(element?.closest('[data-map-copy]'));
  };
  return isMapLabelNode(selection.anchorNode) && isMapLabelNode(selection.focusNode);
}

function isMapStationCode(text: string): boolean {
  const label = text.trim();
  return /^(?:\d{1,3}|[A-Z]{1,3}\s?\d{1,3}|BTS|MRT|SRT|ARL|BRT|APM|CEN|GY|BR|BL|RN|RW|RE|RS|LB|SV)$/.test(label);
}

export function MetroSections({ section }: { section: MetroSection }) {
  const mapViewportRef = useRef<HTMLDivElement>(null);
  const mapCanvasRef = useRef<HTMLDivElement>(null);
  const dragRef = useRef<{
    pointerId: number;
    startX: number;
    startY: number;
    scrollLeft: number;
    scrollTop: number;
    moved: boolean;
  } | null>(null);
  const suppressMapClickRef = useRef(false);
  const previousZoomRef = useRef(1);
  const [mapZoom, setMapZoom] = useState(1);
  const mapZoomRef = useRef(mapZoom);
  const [isMapDragging, setIsMapDragging] = useState(false);
  const [mapCopyTextSvg, setMapCopyTextSvg] = useState('');
  const [routeGeometrySvg, setRouteGeometrySvg] = useState('');
  const [selectedFrom, setSelectedFrom] = useState<Station | null>(null);
  const [selectedTo, setSelectedTo] = useState<Station | null>(null);
  const [routeHighlightMarkup, setRouteHighlightMarkup] = useState('');
  const [mapCopyStatus, setMapCopyStatus] = useState('');
  const [mapLocationPopup, setMapLocationPopup] = useState<{
    text: string;
    xPercent: number;
    yPercent: number;
    align: 'left' | 'center' | 'right';
    placement: 'above' | 'below';
  } | null>(null);

  useLayoutEffect(() => {
    const viewport = mapViewportRef.current;
    const previousZoom = previousZoomRef.current;
    mapZoomRef.current = mapZoom;
    if (viewport && mapZoom !== previousZoom) {
      const ratio = mapZoom / previousZoom;
      const centerX = viewport.clientWidth / 2;
      const centerY = viewport.clientHeight / 2;
      viewport.scrollLeft = (viewport.scrollLeft + centerX) * ratio - centerX;
      viewport.scrollTop = (viewport.scrollTop + centerY) * ratio - centerY;
    }
    previousZoomRef.current = mapZoom;
  }, [mapZoom]);

  useEffect(() => {
    if (section !== 'timings') return;
    let active = true;
    Promise.all([
      fetch(mapCopyTextSvgUrl).then((response) => {
        if (!response.ok) throw new Error('Map text overlay failed to load');
        return response.text();
      }),
      fetch(transitMapUrl).then((response) => {
        if (!response.ok) throw new Error('Map route geometry failed to load');
        return response.text();
      }),
    ])
      .then(([copyTextSvg, mapSvg]) => {
        if (!active) return;
        const cleanedMap = prepareMetroMapWithoutExcludedFeatures(mapSvg, copyTextSvg);
        setMapCopyTextSvg(cleanedMap.copyTextSvg);
        setRouteGeometrySvg(cleanedMap.mapSvg);
      })
      .catch(() => {
        if (active) setMapCopyStatus('The transit map could not be prepared.');
      });
    return () => {
      active = false;
    };
  }, [section]);

  useEffect(() => {
    if (section !== 'timings' || !selectedFrom || !selectedTo) {
      setRouteHighlightMarkup('');
      return;
    }
    if (selectedFrom.name === selectedTo.name) {
      setRouteHighlightMarkup('');
      return;
    }

    const geometry = mapCanvasRef.current?.querySelector<SVGSVGElement>('.metro-timings-map > svg');
    const labels = mapCanvasRef.current?.querySelector<SVGSVGElement>('.metro-timings-map-overlay > svg');
    const pinkLineGeometry = mapCanvasRef.current?.querySelector<SVGSVGElement>('.metro-timings-route-highlight > svg');
    if (!geometry || !labels || !pinkLineGeometry) {
      setRouteHighlightMarkup('');
      return;
    }

    let active = true;
    const frame = window.requestAnimationFrame(() => {
      const markup = buildMetroRouteHighlightMarkup(
        geometry,
        labels,
        STATIONS,
        selectedFrom,
        selectedTo,
        pinkLineGeometry,
      );
      if (active) setRouteHighlightMarkup(markup ?? '');
    });
    return () => {
      active = false;
      window.cancelAnimationFrame(frame);
    };
  }, [section, routeGeometrySvg, mapCopyTextSvg, selectedFrom, selectedTo]);

  useEffect(() => {
    if (section !== 'timings') return;
    const viewport = mapViewportRef.current;
    const wheelTarget = viewport?.parentElement;
    if (!viewport || !wheelTarget) return;
    const zoomWithTrackpad = (event: WheelEvent) => {
      if (!event.ctrlKey && !event.metaKey) return;
      event.preventDefault();
      setMapZoom((current) => Math.max(1, Math.min(6, current + (event.deltaY < 0 ? 0.15 : -0.15))));
    };
    wheelTarget.addEventListener('wheel', zoomWithTrackpad, { passive: false });

    let pinchStart: { distance: number; zoom: number } | null = null;
    let pendingZoom: number | null = null;
    let zoomFrame: number | null = null;
    const touchDistance = (touches: TouchList) => {
      const first = touches[0];
      const second = touches[1];
      if (!first || !second) return 0;
      return Math.hypot(first.clientX - second.clientX, first.clientY - second.clientY);
    };
    const startMapPinch = (event: TouchEvent) => {
      if (event.touches.length !== 2) return;
      const distance = touchDistance(event.touches);
      if (distance > 0) pinchStart = { distance, zoom: mapZoomRef.current };
    };
    const zoomMapWithPinch = (event: TouchEvent) => {
      if (event.touches.length !== 2 || !pinchStart) return;
      if (event.cancelable) event.preventDefault();
      const distance = touchDistance(event.touches);
      if (!distance || !pinchStart.distance) return;
      pendingZoom = Math.max(1, Math.min(6, pinchStart.zoom * distance / pinchStart.distance));
      if (zoomFrame !== null) return;
      zoomFrame = window.requestAnimationFrame(() => {
        zoomFrame = null;
        if (pendingZoom !== null) setMapZoom(Number(pendingZoom.toFixed(2)));
      });
    };
    const endMapPinch = (event: TouchEvent) => {
      if (event.touches.length < 2) pinchStart = null;
    };
    viewport.addEventListener('touchstart', startMapPinch, { passive: true });
    viewport.addEventListener('touchmove', zoomMapWithPinch, { passive: false });
    viewport.addEventListener('touchend', endMapPinch, { passive: true });
    viewport.addEventListener('touchcancel', endMapPinch, { passive: true });

    return () => {
      wheelTarget.removeEventListener('wheel', zoomWithTrackpad);
      viewport.removeEventListener('touchstart', startMapPinch);
      viewport.removeEventListener('touchmove', zoomMapWithPinch);
      viewport.removeEventListener('touchend', endMapPinch);
      viewport.removeEventListener('touchcancel', endMapPinch);
      if (zoomFrame !== null) window.cancelAnimationFrame(zoomFrame);
    };
  }, [section]);

  function zoomMapBy(amount: number) {
    setMapZoom((current) => Math.max(1, Math.min(6, Number((current + amount).toFixed(2)))));
  }

  async function copyMapText(text: string) {
    let copied = false;
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(text);
        copied = true;
      }
    } catch {
      copied = false;
    }

    if (!copied) {
      const textarea = document.createElement('textarea');
      textarea.value = text;
      textarea.style.position = 'fixed';
      textarea.style.opacity = '0';
      document.body.appendChild(textarea);
      textarea.select();
      copied = document.execCommand('copy');
      textarea.remove();
    }

    setMapCopyStatus(copied ? `Copied: ${text}` : 'Copy failed. Select the location text to copy it.');
    window.setTimeout(() => setMapCopyStatus(''), 2200);
  }

  function handleMapCopy(event: ReactClipboardEvent<HTMLDivElement>) {
    const selectedText = window.getSelection()?.toString().replace(/\s+/g, ' ').trim();
    if (!selectedText) return;
    event.clipboardData.setData('text/plain', selectedText);
    event.preventDefault();
    setMapCopyStatus(`Copied: ${selectedText}`);
    window.setTimeout(() => setMapCopyStatus(''), 2200);
  }

  function handleMapClick(event: MouseEvent<HTMLDivElement>) {
    if (suppressMapClickRef.current) {
      suppressMapClickRef.current = false;
      return;
    }
    const clickedTarget = event.target instanceof Element
      ? event.target.closest<SVGTextElement>('[data-map-copy]')
      : null;
    const selection = window.getSelection();
    if (isMapCopySelection(selection)) return;
    if (selection && !selection.isCollapsed && clickedTarget) selection.removeAllRanges();

    const canvas = mapCanvasRef.current;
    const bounds = canvas?.getBoundingClientRect();
    if (!canvas || !bounds?.width || !bounds.height) return;
    const viewX = ((event.clientX - bounds.left) / bounds.width) * 841.89;
    const viewY = ((event.clientY - bounds.top) / bounds.height) * 841.89;
    const clickedText = clickedTarget?.getAttribute('data-map-copy') ?? '';
    const clickedIsCode = isMapStationCode(clickedText);
    let text = clickedText && !clickedIsCode ? clickedText : '';

    if (!text) {
      let nearestDistance = Number.POSITIVE_INFINITY;
      for (const label of canvas.querySelectorAll<SVGTextElement>('[data-map-copy]')) {
        const labelText = label.getAttribute('data-map-copy') ?? '';
        if (!labelText || isMapStationCode(labelText)) continue;
        const x0 = Number(label.getAttribute('data-map-x0'));
        const y0 = Number(label.getAttribute('data-map-y0'));
        const x1 = Number(label.getAttribute('data-map-x1'));
        const y1 = Number(label.getAttribute('data-map-y1'));
        const dx = Math.max(x0 - viewX, 0, viewX - x1) * bounds.width / 841.89;
        const dy = Math.max(y0 - viewY, 0, viewY - y1) * bounds.height / 841.89;
        const distance = Math.hypot(dx, dy);
        if (distance < nearestDistance) {
          nearestDistance = distance;
          text = labelText;
        }
      }
      const maxDistance = clickedIsCode ? Math.max(28, mapZoom * 12) : Math.max(16, mapZoom * 8);
      if (!text || nearestDistance > maxDistance) {
        setMapLocationPopup(null);
        return;
      }
    }

    if (!text) return;
    const xPercent = Math.max(0, Math.min(100, ((event.clientX - bounds.left) / bounds.width) * 100));
    const yPercent = Math.max(0, Math.min(100, ((event.clientY - bounds.top) / bounds.height) * 100));
    setMapLocationPopup({
      text,
      xPercent,
      yPercent,
      align: xPercent < 18 ? 'left' : xPercent > 82 ? 'right' : 'center',
      placement: yPercent < 18 ? 'below' : 'above',
    });
    void copyMapText(text);
  }

  function handleMapPointerDown(event: ReactPointerEvent<HTMLDivElement>) {
    if (event.pointerType === 'touch') return;
    const copyTarget = event.target instanceof Element
      ? event.target.closest('[data-map-copy]')
      : null;
    if (copyTarget && event.button === 0) {
      const selection = window.getSelection();
      if (isMapCopySelection(selection)) selection?.removeAllRanges();
      return;
    }
    if (event.button !== 0 || mapZoom <= 1) return;
    const viewport = mapViewportRef.current;
    if (!viewport) return;
    dragRef.current = {
      pointerId: event.pointerId,
      startX: event.clientX,
      startY: event.clientY,
      scrollLeft: viewport.scrollLeft,
      scrollTop: viewport.scrollTop,
      moved: false,
    };
    event.currentTarget.setPointerCapture(event.pointerId);
  }

  function handleMapPointerMove(event: ReactPointerEvent<HTMLDivElement>) {
    const drag = dragRef.current;
    const viewport = mapViewportRef.current;
    if (!drag || drag.pointerId !== event.pointerId || !viewport) return;
    const deltaX = event.clientX - drag.startX;
    const deltaY = event.clientY - drag.startY;
    if (Math.abs(deltaX) + Math.abs(deltaY) > 4) {
      drag.moved = true;
      setIsMapDragging(true);
    }
    if (drag.moved) {
      viewport.scrollLeft = drag.scrollLeft - deltaX;
      viewport.scrollTop = drag.scrollTop - deltaY;
    }
  }

  function handleMapPointerEnd(event: ReactPointerEvent<HTMLDivElement>) {
    const drag = dragRef.current;
    if (!drag || drag.pointerId !== event.pointerId) return;
    if (drag.moved) {
      suppressMapClickRef.current = true;
      window.setTimeout(() => {
        suppressMapClickRef.current = false;
      }, 0);
    }
    dragRef.current = null;
    setIsMapDragging(false);
  }

  return (
    <AppShell
      eyebrow=""
      title=""
      className="planner-shell--metro-sections"
      hideFooter
    >
      <nav className="metro-sections" aria-label="Metro pages">
        <Link
          href="/guide/metro"
          className={section === 'timings' ? 'is-active' : ''}
          aria-current={section === 'timings' ? 'page' : undefined}
        >
          Timings
        </Link>
        <Link
          href="/guide/metro/info"
          className={section === 'info' ? 'is-active' : ''}
          aria-current={section === 'info' ? 'page' : undefined}
        >
          Info
        </Link>
      </nav>
      {section === 'timings' && (
        <div className="metro-timings-layout">
          <section className="metro-timings-search" aria-label="Metro station search">
            <StationPicker direction="from" onSelect={setSelectedFrom} />
            <span className="metro-timings-search__connector" aria-hidden="true" />
            <StationPicker direction="to" onSelect={setSelectedTo} />
          </section>
          <div className="metro-timings-map-wrap">
            <div className="metro-timings-map-frame">
              <div
                className={`metro-timings-map-viewport${mapZoom > 1 ? ' is-zoomed' : ''}${isMapDragging ? ' is-dragging' : ''}`}
                ref={mapViewportRef}
                onClick={handleMapClick}
                onCopy={handleMapCopy}
                onPointerDown={handleMapPointerDown}
                onPointerMove={handleMapPointerMove}
                onPointerUp={handleMapPointerEnd}
                onPointerCancel={handleMapPointerEnd}
                role="region"
                aria-label="Bangkok transit map. Click a location to show its name. Select labels to copy. Pinch to zoom on touchscreens, or hold Control or Command while scrolling."
              >
                <div
                  className={`metro-timings-map-canvas${routeHighlightMarkup ? ' has-active-route' : ''}`}
                  ref={mapCanvasRef}
                  style={{ width: `${mapZoom * 100}%` }}
                >
                  {routeGeometrySvg && (
                    <div
                      className="metro-timings-map"
                      role="img"
                      aria-label="Bangkok transit map with route lines and station names"
                      dangerouslySetInnerHTML={{ __html: routeGeometrySvg }}
                    />
                  )}
                  <div
                    className={`metro-timings-route-highlight${routeHighlightMarkup ? ' is-obscured' : ''}`}
                    aria-hidden="true"
                    dangerouslySetInnerHTML={{ __html: pinkLineHighlightSvg }}
                  />
                  <div
                    className="metro-timings-map-overlay"
                    role="group"
                    aria-label="Clickable and selectable map location names"
                    dangerouslySetInnerHTML={{ __html: mapCopyTextSvg }}
                  />
                  {routeHighlightMarkup && (
                    <svg
                      className="metro-timings-route-highlight-dynamic"
                      viewBox="0 0 841.89 841.89"
                      preserveAspectRatio="none"
                      aria-label={`Selected route from ${selectedFrom?.name} to ${selectedTo?.name}`}
                      role="img"
                    >
                      <g dangerouslySetInnerHTML={{ __html: routeHighlightMarkup }} />
                    </svg>
                  )}
                  {mapLocationPopup && (
                    <div
                      className={`metro-map-location-popup is-${mapLocationPopup.align} is-${mapLocationPopup.placement}`}
                      style={{
                        left: `${mapLocationPopup.xPercent}%`,
                        top: `${mapLocationPopup.yPercent}%`,
                      }}
                      aria-live="polite"
                    >
                      {mapLocationPopup.text}
                    </div>
                  )}
                </div>
              </div>
              <div className="metro-map-zoom-controls" role="group" aria-label="Map zoom controls">
                <button type="button" onClick={() => zoomMapBy(-0.5)} disabled={mapZoom <= 1} aria-label="Zoom map out">
                  −
                </button>
                <span aria-live="polite">{Math.round(mapZoom * 100)}%</span>
                <button type="button" onClick={() => zoomMapBy(0.5)} disabled={mapZoom >= 6} aria-label="Zoom in to read map labels">
                  +
                </button>
                <button type="button" onClick={() => setMapZoom(1)} disabled={mapZoom === 1} aria-label="Reset map zoom">
                  ↺
                </button>
              </div>
            </div>
            <div className="metro-map-copy-status" aria-live="polite">{mapCopyStatus}</div>
          </div>
        </div>
      )}
    </AppShell>
  );
}
