import { useMemo, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react';
import {
  buildMetroPlannerLines,
  buildMetroStationOptions,
  normalizeStationName,
} from '../data/metro-station-options';
import {
  STITCHED_MAP_HEIGHT,
  STITCHED_MAP_LINES,
  STITCHED_MAP_WIDTH,
  type MapLine,
  type MapNode,
} from '../data/stitched-map-geometry';
import { listStationAnchors, type RouteEdge } from '../lib/stitched-map-route';
import './MetroSchematicMap.css';

const MIN_ZOOM = 1;
const MAX_ZOOM = 5;
const LINE_NAMES: Record<string, string> = {
  'MRT Pink Line': 'MRT Pink Line',
  'MRT Purple Line': 'MRT Purple Line',
  'MRT Blue Line': 'MRT Blue Line',
  'MRT Yellow Line': 'MRT Yellow Line',
  'Sukhumvit Line': 'BTS Sukhumvit Line',
  'Silom Line': 'BTS Silom Line',
  'BRT Bangkok': 'BRT Bangkok',
  'Airport City Line': 'Airport Rail Link',
  'SRT Light Red Line': 'SRT Light Red Line',
  'SRT Dark Red Line': 'SRT Dark Red Line',
  'APM Gold Line': 'APM Gold Line',
};

type MapSegment = {
  line: string;
  color: string;
  from: string;
  to: string;
  points: MapNode[];
};

function buildLineSegments(line: MapLine): MapSegment[] {
  const segments: MapSegment[] = [];
  let previousStation: string | null = null;
  let points: MapNode[] = [];

  for (const node of line.nodes) {
    points.push(node);
    if (!node.name) continue;
    if (previousStation && points.length > 1) {
      segments.push({
        line: line.key,
        color: line.color,
        from: previousStation,
        to: node.name,
        points,
      });
    }
    previousStation = node.name;
    points = [node];
  }

  return segments;
}

const MAP_SEGMENTS = STITCHED_MAP_LINES.flatMap(buildLineSegments);
const MAP_STATIONS = STITCHED_MAP_LINES.flatMap((line) =>
  line.nodes.flatMap((node, index) => node.name
    ? [{ line: line.key, color: line.color, name: node.name, x: node.x, y: node.y, key: `${line.key}-${index}` }]
    : []));
const MAP_ANCHORS = listStationAnchors();
const STATION_OPTIONS = buildMetroStationOptions(buildMetroPlannerLines());
const STATION_ALIASES = new Map(
  STATION_OPTIONS.map((option) => [
    normalizeStationName(option.name),
    option.aliases.find((alias) => /[\u0e00-\u0e7f]/.test(alias)) ?? '',
  ]),
);

const segmentKey = (line: string, from: string, to: string) => {
  const [first, second] = [normalizeStationName(from), normalizeStationName(to)].sort();
  return `${line.toLocaleLowerCase()}::${first}::${second}`;
};

function wrapEnglishLabel(name: string, width: number): string[] {
  const maxCharacters = Math.max(7, Math.floor(width / 10));
  const words = name.split(/\s+/);
  const rows: string[] = [];
  let row = '';
  words.forEach((word) => {
    if (row && `${row} ${word}`.length > maxCharacters) {
      rows.push(row);
      row = word;
    } else {
      row = row ? `${row} ${word}` : word;
    }
  });
  if (row) rows.push(row);
  return rows;
}

type DragStart = {
  pointerId: number;
  clientX: number;
  clientY: number;
  viewX: number;
  viewY: number;
};

export function MetroSchematicMap({ route }: { route: RouteEdge[] | null }) {
  const viewportRef = useRef<HTMLDivElement>(null);
  const dragRef = useRef<DragStart | null>(null);
  const [view, setView] = useState({ zoom: 1, x: 0, y: 0 });
  const [dragging, setDragging] = useState(false);

  const activeRoute = Boolean(route?.length);
  const selectedSegments = useMemo(() => new Set(
    (route ?? [])
      .filter((edge) => edge.line !== 'transfer')
      .map((edge) => segmentKey(edge.line, edge.from, edge.to)),
  ), [route]);
  const selectedStations = useMemo(() => new Set(
    (route ?? []).flatMap((edge) => [normalizeStationName(edge.from), normalizeStationName(edge.to)]),
  ), [route]);

  const viewWidth = STITCHED_MAP_WIDTH / view.zoom;
  const viewHeight = STITCHED_MAP_HEIGHT / view.zoom;
  const viewBox = `${view.x} ${view.y} ${viewWidth} ${viewHeight}`;

  const zoomBy = (amount: number) => {
    setView((current) => {
      const zoom = Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, current.zoom + amount));
      const width = STITCHED_MAP_WIDTH / zoom;
      const height = STITCHED_MAP_HEIGHT / zoom;
      const centerX = current.x + STITCHED_MAP_WIDTH / current.zoom / 2;
      const centerY = current.y + STITCHED_MAP_HEIGHT / current.zoom / 2;
      return {
        zoom,
        x: Math.max(0, Math.min(STITCHED_MAP_WIDTH - width, centerX - width / 2)),
        y: Math.max(0, Math.min(STITCHED_MAP_HEIGHT - height, centerY - height / 2)),
      };
    });
  };

  const resetZoom = () => setView({ zoom: 1, x: 0, y: 0 });

  const handlePointerDown = (event: ReactPointerEvent<SVGSVGElement>) => {
    if (view.zoom <= 1) return;
    if (event.target instanceof Element && event.target.closest('[data-station-label]')) return;
    event.currentTarget.setPointerCapture(event.pointerId);
    dragRef.current = {
      pointerId: event.pointerId,
      clientX: event.clientX,
      clientY: event.clientY,
      viewX: view.x,
      viewY: view.y,
    };
    setDragging(true);
  };

  const handlePointerMove = (event: ReactPointerEvent<SVGSVGElement>) => {
    const drag = dragRef.current;
    const viewport = viewportRef.current;
    if (!drag || !viewport || drag.pointerId !== event.pointerId) return;
    const bounds = viewport.getBoundingClientRect();
    const sourcePerPixelX = viewWidth / Math.max(1, bounds.width);
    const sourcePerPixelY = viewHeight / Math.max(1, bounds.height);
    setView((current) => ({
      ...current,
      x: Math.max(0, Math.min(STITCHED_MAP_WIDTH - viewWidth, drag.viewX - (event.clientX - drag.clientX) * sourcePerPixelX)),
      y: Math.max(0, Math.min(STITCHED_MAP_HEIGHT - viewHeight, drag.viewY - (event.clientY - drag.clientY) * sourcePerPixelY)),
    }));
  };

  const handlePointerEnd = (event: ReactPointerEvent<SVGSVGElement>) => {
    if (dragRef.current?.pointerId !== event.pointerId) return;
    dragRef.current = null;
    setDragging(false);
  };

  return (
    <section className="metro-schematic" aria-label="Bangkok rail network schematic">
      <div className="metro-schematic__controls" role="group" aria-label="Schematic zoom controls">
        <button type="button" onClick={() => zoomBy(-0.5)} disabled={view.zoom <= MIN_ZOOM} aria-label="Zoom schematic out" data-testid="button-schematic-zoom-out">−</button>
        <span aria-live="polite">{Math.round(view.zoom * 100)}%</span>
        <button type="button" onClick={() => zoomBy(0.5)} disabled={view.zoom >= MAX_ZOOM} aria-label="Zoom schematic in" data-testid="button-schematic-zoom-in">+</button>
        <button type="button" onClick={resetZoom} disabled={view.zoom === 1} aria-label="Reset schematic zoom" data-testid="button-schematic-reset">↺</button>
      </div>
      <div className={`metro-schematic__frame${dragging ? ' is-dragging' : ''}`} ref={viewportRef}>
        <svg
          className="metro-schematic__svg"
          viewBox={viewBox}
          preserveAspectRatio="xMidYMid meet"
          role="img"
          aria-label="Vector schematic of Bangkok transit lines with English and Thai station names"
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerEnd}
          onPointerCancel={handlePointerEnd}
          style={{ touchAction: view.zoom > 1 ? 'none' : 'pan-y' }}
          data-testid="map-vector-schematic"
        >
          <rect className="metro-schematic__paper" x="0" y="0" width={STITCHED_MAP_WIDTH} height={STITCHED_MAP_HEIGHT} />
          <g className="metro-schematic__routes">
            {MAP_SEGMENTS.map((segment, index) => {
              const active = selectedSegments.has(segmentKey(segment.line, segment.from, segment.to));
              const points = segment.points.map((point) => `${point.x},${point.y}`).join(' ');
              return (
                <polyline
                  key={`${segment.line}-${segment.from}-${segment.to}-${index}`}
                  points={points}
                  fill="none"
                  stroke={segment.color}
                  strokeWidth={activeRoute ? (active ? 11 : 8) : 9}
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  opacity={activeRoute ? (active ? 1 : 0.16) : 0.92}
                  data-line={segment.line}
                  data-from={segment.from}
                  data-to={segment.to}
                  data-route-active={active ? 'true' : 'false'}
                />
              );
            })}
          </g>
          <g className="metro-schematic__stations">
            {MAP_STATIONS.map((station) => {
              const active = selectedStations.has(normalizeStationName(station.name));
              const opacity = activeRoute ? (active ? 1 : 0.2) : 0.95;
              return (
                <g key={station.key} opacity={opacity} data-station={station.name}>
                  <circle cx={station.x} cy={station.y} r="7" className="metro-schematic__station-halo" />
                  <circle cx={station.x} cy={station.y} r="4.6" fill={station.color} />
                </g>
              );
            })}
          </g>
          <g className="metro-schematic__labels">
            {MAP_ANCHORS.map((anchor) => {
              const [,, width, height] = anchor.labelBox ?? [anchor.labelX - 35, anchor.labelY - 7, 70, 14];
              const rows = wrapEnglishLabel(anchor.name, width);
              const lineHeight = Math.max(18, Math.min(22, height / Math.max(1, rows.length)));
              const firstY = anchor.labelY - ((rows.length - 1) * lineHeight) / 2;
              const thai = STATION_ALIASES.get(normalizeStationName(anchor.name));
              const active = selectedStations.has(normalizeStationName(anchor.name));
              return (
                <text
                  key={anchor.name}
                  className="metro-schematic__label"
                  textAnchor="middle"
                  opacity={activeRoute ? (active ? 1 : 0.2) : 0.96}
                  data-station-label={anchor.name}
                >
                  {rows.map((row, index) => (
                    <tspan
                      key={`${anchor.name}-en-${index}`}
                      x={anchor.labelX}
                      y={firstY + index * lineHeight}
                      textLength={row.length > Math.floor(width / 10) ? width : undefined}
                      lengthAdjust="spacingAndGlyphs"
                    >
                      {row}
                    </tspan>
                  ))}
                  {thai && (
                    <tspan className="metro-schematic__label-thai" x={anchor.labelX} y={firstY + rows.length * lineHeight + 1}>
                      {thai}
                    </tspan>
                  )}
                </text>
              );
            })}
          </g>
        </svg>
      </div>
      <div className="metro-schematic__legend" aria-label="Transit line legend">
        {STITCHED_MAP_LINES.map((line) => (
          <div className="metro-schematic__legend-item" key={line.key}>
            <span className="metro-schematic__legend-line" style={{ backgroundColor: line.color }} aria-hidden="true" />
            <span>{LINE_NAMES[line.key] ?? line.key}</span>
          </div>
        ))}
      </div>
      <p className="metro-schematic__hint">Zoom to read station names; drag the map after zooming.</p>
    </section>
  );
}
