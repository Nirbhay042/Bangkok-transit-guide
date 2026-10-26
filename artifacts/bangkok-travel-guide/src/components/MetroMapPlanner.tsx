import { useMemo, useState, type KeyboardEvent } from 'react';
import { Minus, Plus, RotateCcw } from 'lucide-react';
import { useLanguage, getStaticTranslation } from '../i18n/LanguageProvider';
import { metroFieldTranslations } from '../i18n/metroFieldTranslations';
import {
  bangkokRailInterchanges,
  bangkokRailLines,
  pinkLineBranch,
} from '../data/bangkok-rail-map';
import './MetroMapPlanner.css';

const MIN_ZOOM = 0.65;
const MAX_ZOOM = 2.25;
const ZOOM_STEP = 0.2;
const SVG_WIDTH = 2960;
const TOP_PADDING = 86;
const STATION_STEP = 38;
const SVG_HEIGHT = TOP_PADDING + 47 * STATION_STEP + 76;
const ROUTE_X: Record<string, number> = {
  sukhumvit: 44,
  blue: 304,
  pink: 564,
  purple: 1124,
  silom: 1384,
  gold: 1644,
  yellow: 1904,
  arl: 2164,
  'dark-red': 2424,
  'light-red': 2684,
};
const DEFAULT_ZOOM = 1;

type MapStation = {
  lineId: string;
  lineName: string;
  code?: string;
  name: string;
  x: number;
  y: number;
};

const allStations = bangkokRailLines.flatMap((line) => {
  const x = ROUTE_X[line.id];
  return line.stations.map((station, index): MapStation => ({
    lineId: line.id,
    lineName: line.name,
    ...station,
    x,
    y: TOP_PADDING + STATION_STEP * index + STATION_STEP / 2,
  }));
});

const stationByKey = new Map(allStations.map((station) => [
  `${station.lineId}::${station.name}`,
  station,
]));

function connectionKey(lineId: string, stationName: string) {
  return `${lineId}::${stationName}`;
}

const transferStationKeys = new Set(
  bangkokRailInterchanges.flatMap((connection) => [
    connectionKey(connection.first.lineId, connection.first.stationName),
    connectionKey(connection.second.lineId, connection.second.stationName),
  ]),
);

const transferLinks = bangkokRailInterchanges.map((connection) => ({
  first: stationByKey.get(connectionKey(connection.first.lineId, connection.first.stationName)),
  second: stationByKey.get(connectionKey(connection.second.lineId, connection.second.stationName)),
})).filter((link): link is {
  first: MapStation;
  second: MapStation;
} => Boolean(link.first && link.second));

const pinkLine = bangkokRailLines.find((line) => line.id === 'pink');
const pinkBranchParent = pinkLine?.stations.find((station) => station.code === 'PK10');
const pinkBranchIndex = pinkLine?.stations.findIndex((station) => station.code === 'PK10') ?? -1;
const PINK_X = ROUTE_X.pink + 280;
const PINK_BRANCH_Y = TOP_PADDING + STATION_STEP * pinkBranchIndex + STATION_STEP / 2;

function translate(locale: string, source: string) {
  const metroCopy = metroFieldTranslations[locale as keyof typeof metroFieldTranslations]?.[source];
  return metroCopy ?? getStaticTranslation(locale as keyof typeof metroFieldTranslations, source);
}

function panWithKeyboard(event: KeyboardEvent<HTMLDivElement>) {
  const amount = event.shiftKey ? 130 : 60;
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

function stationAriaLabel(station: MapStation, t: (source: string) => string) {
  const code = station.code ? `${station.code}, ` : '';
  return `${code}${station.name}${transferStationKeys.has(connectionKey(station.lineId, station.name)) ? `, ${t('Interchange')}` : ''}`;
}

export function MetroMapPlanner() {
  const { locale } = useLanguage();
  const t = (source: string) => translate(locale, source);
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [zoom, setZoom] = useState(DEFAULT_ZOOM);
  const zoomedSize = useMemo(() => ({
    width: SVG_WIDTH * zoom,
    height: SVG_HEIGHT * zoom,
  }), [zoom]);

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
            <p id="metro-map-description">{t('Schematic; not to scale. Station order follows official operator lists. Use the arrow keys or scroll to pan.')}</p>
            <div className="metro-map__legend" aria-label={t('Interchange')}>
              <span className="metro-map__legend-line" aria-hidden="true" />
              <span>{t('Interchange')}</span>
            </div>
          </div>
          <div className="metro-map-planner__zoom" role="group" aria-label={t('Map zoom controls')}>
            <button
              type="button"
              aria-label={t('Zoom out')}
              title={t('Zoom out')}
              onClick={() => setZoom((current) => Math.max(MIN_ZOOM, Math.round((current - ZOOM_STEP) * 100) / 100))}
              disabled={zoom <= MIN_ZOOM}
              data-testid="button-metro-zoom-out"
            >
              <Minus size={17} aria-hidden="true" />
            </button>
            <button
              type="button"
              aria-label={t('Zoom in')}
              title={t('Zoom in')}
              onClick={() => setZoom((current) => Math.min(MAX_ZOOM, Math.round((current + ZOOM_STEP) * 100) / 100))}
              disabled={zoom >= MAX_ZOOM}
              data-testid="button-metro-zoom-in"
            >
              <Plus size={17} aria-hidden="true" />
            </button>
            <button
              type="button"
              aria-label={t('Reset zoom')}
              title={t('Reset zoom')}
              onClick={() => setZoom(DEFAULT_ZOOM)}
              disabled={zoom === DEFAULT_ZOOM}
              data-testid="button-metro-zoom-reset"
            >
              <RotateCcw size={16} aria-hidden="true" />
            </button>
          </div>
        </div>
        <div
          className="metro-map-planner__viewport"
          role="region"
          aria-label={t('Bangkok rail network schematic. Not to scale. All stations are shown in route order. Use the arrow keys or scrolling to pan.')}
          aria-describedby="metro-map-description"
          tabIndex={0}
          onKeyDown={panWithKeyboard}
          data-testid="region-metro-map"
        >
          <svg
            className="metro-map__svg"
            xmlns="http://www.w3.org/2000/svg"
            width={zoomedSize.width}
            height={zoomedSize.height}
            viewBox={`0 0 ${SVG_WIDTH} ${SVG_HEIGHT}`}
            role="group"
            data-no-translate="true"
            aria-labelledby="metro-map-title"
            aria-describedby="metro-map-svg-description"
            data-testid="svg-bangkok-rail-network"
          >
            <title id="metro-map-title">{t('Bangkok rail network')}</title>
            <desc id="metro-map-svg-description">{t('Schematic; not to scale. Station order follows official operator lists. Use the arrow keys or scroll to pan.')}</desc>

            <g className="metro-map__transfers" role="list" aria-label={t('Interchange')}>
              {transferLinks.map(({ first, second }, index) => {
                const bend = (index % 3 - 1) * 22;
                const middleX = (first.x + second.x) / 2 + bend;
                const label = `${t('Interchange')}: ${first.lineName}, ${first.code ? `${first.code} ` : ''}${first.name} — ${second.lineName}, ${second.code ? `${second.code} ` : ''}${second.name}`;
                return (
                  <g
                    key={`${first.lineId}-${first.name}-${second.lineId}-${second.name}`}
                    role="listitem"
                    aria-label={label}
                    data-testid={`edge-metro-interchange-${index + 1}`}
                  >
                    <title>{label}</title>
                    <path d={`M ${first.x} ${first.y} C ${middleX} ${first.y}, ${middleX} ${second.y}, ${second.x} ${second.y}`} />
                    <path className="metro-map__transfer-core" d={`M ${first.x} ${first.y} C ${middleX} ${first.y}, ${middleX} ${second.y}, ${second.x} ${second.y}`} />
                  </g>
                );
              })}
            </g>

            <g className="metro-map__routes">
              {bangkokRailLines.map((line) => {
                const x = ROUTE_X[line.id];
                const firstY = TOP_PADDING + STATION_STEP / 2;
                const lastY = TOP_PADDING + (line.stations.length - 1) * STATION_STEP + STATION_STEP / 2;
                return (
                  <g key={line.id} className="metro-map__route-group" data-testid={`group-metro-line-${line.id}`}>
                    <text className="metro-map__route-title" x={x} y="36" fill={line.color}>{line.name}</text>
                    <path
                      className="metro-map__route-path"
                      d={`M ${x} ${firstY} L ${x} ${lastY}`}
                      stroke={line.color}
                    />
                    <g role="list" aria-label={line.name}>
                      {line.stations.map((station, index) => {
                        const y = TOP_PADDING + index * STATION_STEP + STATION_STEP / 2;
                        const hasTransfer = transferStationKeys.has(connectionKey(line.id, station.name));
                        const accessibilityLabel = stationAriaLabel({ lineId: line.id, lineName: line.name, ...station, x, y }, t);
                        return (
                          <g
                            key={`${station.code ?? station.name}-${index}`}
                            className={`metro-map__station${hasTransfer ? ' is-interchange' : ''}`}
                            role="listitem"
                            aria-label={accessibilityLabel}
                            data-testid={`node-metro-station-${line.id}-${station.code ?? index}`}
                          >
                            <title>{accessibilityLabel}</title>
                            <circle
                              className="metro-map__station-node"
                              cx={x}
                              cy={y}
                              r={hasTransfer ? 7 : 4.5}
                              stroke={line.color}
                            />
                            {hasTransfer && <circle className="metro-map__station-core" cx={x} cy={y} r="2.4" />}
                            {station.code && <text className="metro-map__station-code" x={x + 13} y={y - 3}>{station.code}</text>}
                            <text
                              className="metro-map__station-name"
                              x={x + 13}
                              y={station.code ? y + 11 : y + 4}
                            >
                              {station.name}
                            </text>
                          </g>
                        );
                      })}
                    </g>
                  </g>
                );
              })}
            </g>

            {pinkBranchParent && pinkBranchIndex >= 0 && (
              <g className="metro-map__pink-branch" role="list" aria-label={t('Muang Thong Thani branch')}>
                <path d={`M ${ROUTE_X.pink} ${PINK_BRANCH_Y} L ${PINK_X} ${PINK_BRANCH_Y} L ${PINK_X} ${PINK_BRANCH_Y - 42}`} />
                <text className="metro-map__branch-title" x={PINK_X + 13} y={PINK_BRANCH_Y - 61}>
                  {t('Muang Thong Thani branch')}
                </text>
                {pinkLineBranch.stations.map((station, index) => {
                  const y = PINK_BRANCH_Y - index * 42;
                  const label = `${station.code}, ${station.name}`;
                  return (
                    <g
                      key={station.code}
                      role="listitem"
                      aria-label={label}
                      data-testid={`node-metro-station-pink-${station.code}`}
                    >
                      <title>{label}</title>
                      <circle className="metro-map__station-node" cx={PINK_X} cy={y} r="5.5" stroke="#dc4e9a" />
                      <text className="metro-map__station-code" x={PINK_X + 13} y={y - 3}>{station.code}</text>
                      <text className="metro-map__station-name" x={PINK_X + 13} y={y + 11}>{station.name}</text>
                    </g>
                  );
                })}
                <title>{`${t('Interchange')}: PK10 ${pinkBranchParent.name} — MT01, MT02`}</title>
              </g>
            )}
          </svg>
        </div>
        <footer className="metro-map__sources">
          <span>{t('Official operator sources')}</span>
          <span>EBM/NBM · BEM · SRTET · Thailand.go.th</span>
        </footer>
      </div>
    </section>
  );
}
