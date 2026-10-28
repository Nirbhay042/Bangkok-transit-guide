import { useEffect, useMemo, useRef, useState, type KeyboardEvent } from 'react';
import { Link } from 'wouter';
import { AppShell } from './AppShell';
import stationCatalog from '../data/metro-station-catalog.txt?raw';
import transitMapUrl from '../assets/bangkok-transit-network.svg';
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

function StationPicker({ direction }: { direction: 'from' | 'to' }) {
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

export function MetroSections({ section }: { section: MetroSection }) {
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
            <StationPicker direction="from" />
            <span className="metro-timings-search__connector" aria-hidden="true" />
            <StationPicker direction="to" />
          </section>
          <img
            className="metro-timings-map"
            src={transitMapUrl}
            alt="Bangkok rail and transit network map"
            draggable={false}
          />
        </div>
      )}
    </AppShell>
  );
}
