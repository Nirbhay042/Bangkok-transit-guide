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

type MapStationMark = {
  key: string;
  x: number;
  y: number;
  names: string[];
  colors: string[];
};

type MapInterchangeConnector = {
  key: string;
  fromName: string;
  toName: string;
  from: MapNode;
  to: MapNode;
  fromColor: string;
  toColor: string;
};

type SchematicLabel = {
  name: string;
  aliases: string[];
  rows: string[];
  thai: string;
  x: number;
  y: number;
  width: number;
  height: number;
};

const INTERCHANGE_STATIONS: Array<[string, string, string, string]> = [
  ['Silom Line', 'Sala Daeng', 'MRT Blue Line', 'Si Lom'],
  ['Silom Line', 'Siam', 'Sukhumvit Line', 'Siam'],
  ['Silom Line', 'Bang Wa', 'MRT Blue Line', 'Bang Wa'],
];

function buildInterchangeConnectors(): MapInterchangeConnector[] {
  return INTERCHANGE_STATIONS.flatMap(([fromLineName, fromName, toLineName, toName]) => {
    const fromLine = STITCHED_MAP_LINES.find((line) => line.key === fromLineName);
    const toLine = STITCHED_MAP_LINES.find((line) => line.key === toLineName);
    const from = fromLine?.nodes.find((node) => node.name
      && normalizeStationName(node.name) === normalizeStationName(fromName));
    const to = toLine?.nodes.find((node) => node.name
      && normalizeStationName(node.name) === normalizeStationName(toName));
    if (!from || !to || !fromLine || !toLine) return [];
    return [{
      key: `${fromLineName}::${normalizeStationName(fromName)}::${toLineName}::${normalizeStationName(toName)}`,
      fromName,
      toName,
      from,
      to,
      fromColor: fromLine.color,
      toColor: toLine.color,
    }];
  });
}

function buildRouteInterchangeConnectors(route: RouteEdge[] | null): MapInterchangeConnector[] {
  if (!route) return [];
  return route.flatMap((edge, index) => {
    if (edge.line !== 'transfer') return [];
    const previous = route[index - 1];
    const next = route[index + 1];
    const start = edge.points[0];
    const end = edge.points[edge.points.length - 1];
    if (!previous || !next || previous.line === 'transfer' || next.line === 'transfer' || !start || !end) return [];
    return [{
      key: `route-transfer-${index}-${transferKey(edge.from, edge.to)}`,
      fromName: edge.from,
      toName: edge.to,
      from: { name: edge.from, x: start.x, y: start.y },
      to: { name: edge.to, x: end.x, y: end.y },
      fromColor: previous.color,
      toColor: next.color,
    }];
  });
}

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

function buildStationMarks(lines: MapLine[]): MapStationMark[] {
  const marks = new Map<string, MapStationMark>();
  lines.forEach((line) => line.nodes.forEach((node, index) => {
    if (!node.name) return;
    const key = `${node.x.toFixed(1)}:${node.y.toFixed(1)}`;
    const mark = marks.get(key) ?? {
      key: `station-${index}-${key}`,
      x: node.x,
      y: node.y,
      names: [],
      colors: [],
    };
    const stationNames = node.name === 'Bang Sue'
      ? [node.name, 'Krung Thep Aphiwat', 'Krung Thep Aphiwat Central Terminal']
      : [node.name];
    stationNames.forEach((name) => {
      if (!mark.names.includes(name)) mark.names.push(name);
    });
    if (!mark.colors.includes(line.color)) mark.colors.push(line.color);
    marks.set(key, mark);
  }));
  return [...marks.values()];
}

const MAP_SEGMENTS = STITCHED_MAP_LINES.flatMap(buildLineSegments);
const MAP_STATIONS = buildStationMarks(STITCHED_MAP_LINES);
const INTERCHANGE_CONNECTORS = buildInterchangeConnectors();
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

const transferKey = (from: string, to: string) => {
  const [first, second] = [normalizeStationName(from), normalizeStationName(to)].sort();
  return `${first}::${second}`;
};

function wrapEnglishLabel(name: string, width: number): string[] {
  const maxCharacters = Math.max(6, Math.floor(width / 9.5));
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

function layoutSchematicLabels(): SchematicLabel[] {
  const labels = MAP_ANCHORS
    .filter((anchor) => anchor.name !== 'Krung Thonburi')
    .map((anchor) => {
      const [,, sourceWidth] = anchor.labelBox ?? [anchor.labelX - 35, anchor.labelY - 7, 70, 14];
      const rows = wrapEnglishLabel(anchor.name, sourceWidth);
      const thai = STATION_ALIASES.get(normalizeStationName(anchor.name)) ?? '';
      const width = Math.max(
        sourceWidth,
        ...rows.map((row) => row.length * 9.3),
        Array.from(thai).length * 8.2,
      ) + 6;
      return {
        name: anchor.name,
        aliases: anchor.name === 'Krung Thon Buri' ? ['Krung Thonburi'] : [],
        rows,
        thai,
        x: anchor.labelX,
        y: anchor.labelY,
        width,
        height: rows.length * 20 + (thai ? 17 : 0) + 4,
      };
    });
  const bangSueAnchor = MAP_ANCHORS.find((anchor) => anchor.name === 'Bang Sue');
  if (bangSueAnchor) {
    labels.push({
      name: 'Krung Thep Aphiwat Central Terminal',
      aliases: ['Krung Thep Aphiwat', 'Bang Sue'],
      rows: ['Krung Thep Aphiwat', 'Central Terminal'],
      thai: '',
      x: bangSueAnchor.x - 204,
      y: bangSueAnchor.y - 78,
      width: 174,
      height: 44,
    });
  }
  const ordered = [...labels].sort((first, second) =>
    (second.width * second.height) - (first.width * first.height));
  const placed: SchematicLabel[] = [];
  const directions = Array.from({ length: 24 }, (_, index) => (index * Math.PI) / 12);

  ordered.forEach((label) => {
    const offsets = [{ x: 0, y: 0 }];
    for (const radius of [8, 14, 20, 28, 36, 44, 52, 60, 68]) {
      directions.forEach((angle) => offsets.push({
        x: Math.cos(angle) * radius,
        y: Math.sin(angle) * radius,
      }));
    }

    let best = label;
    let bestScore = Number.POSITIVE_INFINITY;
    for (const offset of offsets) {
      const candidate = {
        ...label,
        x: Math.max(label.width / 2, Math.min(STITCHED_MAP_WIDTH - label.width / 2, label.x + offset.x)),
        y: Math.max(label.height / 2, Math.min(STITCHED_MAP_HEIGHT - label.height / 2, label.y + offset.y)),
      };
      const overlapArea = placed.reduce((area, previous) => {
        const width = Math.max(0, Math.min(candidate.x + candidate.width / 2, previous.x + previous.width / 2)
          - Math.max(candidate.x - candidate.width / 2, previous.x - previous.width / 2));
        const height = Math.max(0, Math.min(candidate.y + candidate.height / 2, previous.y + previous.height / 2)
          - Math.max(candidate.y - candidate.height / 2, previous.y - previous.height / 2));
        return area + width * height;
      }, 0);
      const distance = Math.hypot(candidate.x - label.x, candidate.y - label.y);
      const score = overlapArea * 1000 + distance;
      if (score < bestScore) {
        best = candidate;
        bestScore = score;
      }
      if (overlapArea === 0) break;
    }
    placed.push(best);
  });

  return placed;
}

const MAP_LABELS = layoutSchematicLabels();

type DragStart = {
  pointerId: number;
  clientX: number;
  clientY: number;
  viewX: number;
  viewY: number;
};

export function MetroSchematicMap({
  route,
  embedded = false,
  onStationSelect,
  selectedStationNames = [],
}: {
  route: RouteEdge[] | null;
  embedded?: boolean;
  onStationSelect?: (stationName: string) => void;
  selectedStationNames?: string[];
}) {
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
  const selectedTransfers = useMemo(() => new Set(
    (route ?? [])
      .filter((edge) => edge.line === 'transfer')
      .map((edge) => transferKey(edge.from, edge.to)),
  ), [route]);
  const routeConnectors = useMemo(() => buildRouteInterchangeConnectors(route), [route]);
  const selectedStations = useMemo(() => new Set(
    (route ?? []).flatMap((edge) => [normalizeStationName(edge.from), normalizeStationName(edge.to)]),
  ), [route]);
  const rippleStationNames = useMemo(
    () => new Set(selectedStationNames.map(normalizeStationName)),
    [selectedStationNames],
  );

  const viewWidth = STITCHED_MAP_WIDTH / view.zoom;
  const viewHeight = STITCHED_MAP_HEIGHT / view.zoom;
  const viewBox = embedded
    ? `0 0 ${STITCHED_MAP_WIDTH} ${STITCHED_MAP_HEIGHT}`
    : `${view.x} ${view.y} ${viewWidth} ${viewHeight}`;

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

  const renderConnector = (connector: MapInterchangeConnector, active: boolean) => {
    const midX = (connector.from.x + connector.to.x) / 2;
    const midY = (connector.from.y + connector.to.y) / 2;
    const opacity = activeRoute ? (active ? 1 : 0.16) : 1;
    const strokeWidth = activeRoute && active ? 12 : 10;
    return (
      <g
        key={connector.key}
        opacity={opacity}
        data-transfer={connector.key}
        data-route-active={active ? 'true' : 'false'}
      >
        <line
          x1={connector.from.x}
          y1={connector.from.y}
          x2={connector.to.x}
          y2={connector.to.y}
          stroke={embedded ? '#292d34' : '#e5e6e6'}
          strokeWidth={strokeWidth + 3}
          strokeLinecap="round"
        />
        <line
          x1={connector.from.x}
          y1={connector.from.y}
          x2={midX}
          y2={midY}
          stroke={connector.fromColor}
          strokeWidth={strokeWidth}
          strokeLinecap="round"
        />
        <line
          x1={midX}
          y1={midY}
          x2={connector.to.x}
          y2={connector.to.y}
          stroke={connector.toColor}
          strokeWidth={strokeWidth}
          strokeLinecap="round"
        />
      </g>
    );
  };

  return (
    <section className={`metro-schematic${embedded ? ' metro-schematic--embedded' : ''}`} aria-label="Bangkok rail network schematic">
      {!embedded && (
        <div className="metro-schematic__controls" role="group" aria-label="Schematic zoom controls">
          <button type="button" onClick={() => zoomBy(-0.5)} disabled={view.zoom <= MIN_ZOOM} aria-label="Zoom schematic out" data-testid="button-schematic-zoom-out">−</button>
          <span aria-live="polite">{Math.round(view.zoom * 100)}%</span>
          <button type="button" onClick={() => zoomBy(0.5)} disabled={view.zoom >= MAX_ZOOM} aria-label="Zoom schematic in" data-testid="button-schematic-zoom-in">+</button>
          <button type="button" onClick={resetZoom} disabled={view.zoom === 1} aria-label="Reset schematic zoom" data-testid="button-schematic-reset">↺</button>
        </div>
      )}
      <div
        className={embedded
          ? 'metro-schematic__embedded-frame'
          : `metro-schematic__frame${dragging ? ' is-dragging' : ''}`}
        ref={embedded ? undefined : viewportRef}
      >
        <svg
          className={`metro-schematic__svg${embedded ? ' metro-schematic__svg--embedded' : ''}`}
          viewBox={viewBox}
          preserveAspectRatio="xMidYMid meet"
          role={onStationSelect ? 'group' : 'img'}
          aria-label="Vector schematic of Bangkok transit lines with English and Thai station names"
          onPointerDown={embedded ? undefined : handlePointerDown}
          onPointerMove={embedded ? undefined : handlePointerMove}
          onPointerUp={embedded ? undefined : handlePointerEnd}
          onPointerCancel={embedded ? undefined : handlePointerEnd}
          style={embedded ? undefined : { touchAction: view.zoom > 1 ? 'none' : 'pan-y' }}
          data-testid="map-vector-schematic"
        >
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
                  strokeWidth={activeRoute ? (active ? 12 : 8) : 10}
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  opacity={activeRoute ? (active ? 1 : 0.32) : 1}
                  data-line={segment.line}
                  data-from={segment.from}
                  data-to={segment.to}
                  data-route-active={active ? 'true' : 'false'}
                />
              );
            })}
            {INTERCHANGE_CONNECTORS
              .filter((connector) => !routeConnectors.some((routeConnector) =>
                transferKey(routeConnector.fromName, routeConnector.toName)
                  === transferKey(connector.fromName, connector.toName)))
              .map((connector) => renderConnector(
                connector,
                selectedTransfers.has(transferKey(connector.fromName, connector.toName)),
              ))}
            {routeConnectors.map((connector) => renderConnector(connector, true))}
          </g>
          <g className="metro-schematic__stations">
            {MAP_STATIONS.map((station) => {
              const active = station.names.some((name) => selectedStations.has(normalizeStationName(name)));
              const isSelected = station.names.some((name) => rippleStationNames.has(normalizeStationName(name)));
              const opacity = activeRoute ? (active ? 1 : 0.22) : 1;
              return (
                <g
                  key={station.key}
                  className={onStationSelect ? 'metro-schematic__station-mark' : undefined}
                  opacity={opacity}
                  data-station={station.names.join('|')}
                  role={onStationSelect ? 'button' : undefined}
                  tabIndex={onStationSelect ? 0 : undefined}
                  aria-label={onStationSelect ? `Select station ${station.names.join(' / ')}` : undefined}
                  data-station-selected={isSelected ? 'true' : 'false'}
                  onClick={(event) => {
                    event.stopPropagation();
                    // Pointer taps are handled by the containing map so it can
                    // distinguish a tap from a pan; keep click activation for
                    // keyboard and programmatic users only.
                    if (event.detail === 0) onStationSelect?.(station.names[0]!);
                  }}
                  onKeyDown={(event) => {
                    if (!onStationSelect || (event.key !== 'Enter' && event.key !== ' ')) return;
                    event.preventDefault();
                    event.stopPropagation();
                    event.currentTarget.dispatchEvent(new MouseEvent('click', {
                      bubbles: true,
                      cancelable: true,
                      view: window,
                    }));
                  }}
                >
                  {isSelected && [0, 1].map((waveIndex) => (
                    <circle
                      key={`ripple-${station.key}-${waveIndex}`}
                      className="metro-schematic__station-ripple"
                      cx={station.x}
                      cy={station.y}
                      r="12"
                      fill="none"
                      color={station.colors[0]}
                      stroke={station.colors[0]}
                      strokeWidth="4.2"
                      style={{ animationDelay: `${waveIndex * -0.85}s` }}
                      pointerEvents="none"
                      data-testid="station-ripple"
                    />
                  ))}
                  {onStationSelect && (
                    <circle
                      cx={station.x}
                      cy={station.y}
                      r="15"
                      fill="transparent"
                      pointerEvents="all"
                      aria-hidden="true"
                    />
                  )}
                  <circle cx={station.x} cy={station.y} r="14.5" className="metro-schematic__station-halo" />
                  <circle
                    cx={station.x}
                    cy={station.y}
                    r={station.colors.length > 1 ? '12.8' : '12'}
                    className="metro-schematic__station-ring"
                    fill={station.colors[0]}
                    stroke={station.colors.length > 1 ? station.colors[1] : 'none'}
                    strokeWidth={station.colors.length > 1 ? '2.2' : '0'}
                  />
                  <circle
                    cx={station.x}
                    cy={station.y}
                    r="4.5"
                    className="metro-schematic__station-center"
                    pointerEvents="none"
                  />
                </g>
              );
            })}
          </g>
          <g className="metro-schematic__labels">
            {MAP_LABELS.map((label) => {
              const blockHeight = label.rows.length * 20 + (label.thai ? 17 : 0);
              const firstY = label.y - blockHeight / 2 + 14;
              const active = [label.name, ...label.aliases]
                .some((name) => selectedStations.has(normalizeStationName(name)));
              return (
                <text
                  key={label.name}
                  className="metro-schematic__label"
                  textAnchor="middle"
                  opacity={activeRoute ? (active ? 1 : 0.45) : 1}
                  data-station-label={label.name}
                  data-map-copy={label.name}
                >
                  {label.rows.map((row, index) => (
                    <tspan
                      key={`${label.name}-en-${index}`}
                      x={label.x}
                      y={firstY + index * 20}
                      textLength={row.length * 9.3 > label.width ? label.width : undefined}
                      lengthAdjust="spacingAndGlyphs"
                    >
                      {row}
                    </tspan>
                  ))}
                  {label.thai && (
                    <tspan className="metro-schematic__label-thai" x={label.x} y={firstY + label.rows.length * 20 + 1}>
                      {label.thai}
                    </tspan>
                  )}
                </text>
              );
            })}
          </g>
          {embedded && (
            <g
              className="metro-schematic__embedded-legend"
              transform="translate(445 2040)"
              data-map-legend
              aria-label="Transit line legend"
            >
              <title>Transit line legend</title>
              {STITCHED_MAP_LINES.map((line, index) => {
                const column = index >= 6 ? 1 : 0;
                const row = index % 6;
                const x = 14 + column * 302;
                const y = 25 + row * 36;
                return (
                  <g key={line.key}>
                    <line x1={x} y1={y} x2={x + 40} y2={y} stroke={line.color} />
                    <text x={x + 51} y={y + 7}>
                      {LINE_NAMES[line.key] ?? line.key}
                    </text>
                  </g>
                );
              })}
            </g>
          )}
        </svg>
      </div>
      {!embedded && (
        <>
          <div className="metro-schematic__legend" aria-label="Transit line legend">
            {STITCHED_MAP_LINES.map((line) => (
              <div className="metro-schematic__legend-item" key={line.key}>
                <span className="metro-schematic__legend-line" style={{ backgroundColor: line.color }} aria-hidden="true" />
                <span>{LINE_NAMES[line.key] ?? line.key}</span>
              </div>
            ))}
          </div>
          <p className="metro-schematic__hint">Zoom to read station names; drag the map after zooming.</p>
        </>
      )}
    </section>
  );
}
