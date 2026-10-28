import { useEffect, useMemo, useRef, useState, type KeyboardEvent } from 'react';
import { Link } from 'wouter';
import { AppShell } from './AppShell';
import metroStationCatalogText from '../data/metro-station-catalog.txt?raw';
import './MetroSections.css';

type MetroSection = 'timings' | 'info';
type MetroStationLine = { name: string; color: string };
type MetroStation = { name: string; aliases: string[]; lines: MetroStationLine[] };

const LINE_METADATA: Record<string, MetroStationLine> = {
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

function parseMetroStations(catalog: string): MetroStation[] {
  const stations = new Map<string, MetroStation>();
  let currentLine: MetroStationLine | undefined;
  const rows = catalog.split(/\r?\n/).map((row) => row.trim()).filter(Boolean);

  for (let index = 0; index < rows.length; index += 1) {
    const row = rows[index]!;
    const line = LINE_METADATA[row];
    if (line) {
      currentLine = line;
      continue;
    }
    const stationLine = currentLine;
    if (!stationLine) continue;

    const nextRow = rows[index + 1];
    const aliases = nextRow && /[\u0e00-\u0e7f]/.test(nextRow) ? [nextRow] : [];
    const key = row.toLocaleLowerCase();
    const station = stations.get(key) ?? { name: row, aliases: [], lines: [] };
    station.aliases.push(...aliases);
    if (!station.lines.some((existing) => existing.name === stationLine.name)) {
      station.lines.push(stationLine);
    }
    stations.set(key, station);
    if (aliases.length) index += 1;
  }

  return [...stations.values()];
}

const METRO_STATIONS = parseMetroStations(metroStationCatalogText);

function StationSearch({ field }: { field: 'from' | 'to' }) {
  const [value, setValue] = useState('');
  const [isOpen, setIsOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState(-1);
  const fieldRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const listId = `metro-${field}-station-options`;
  const label = field === 'from' ? 'From' : 'To';

  const options = useMemo(() => {
    const search = value.trim().toLocaleLowerCase();
    if (!search) return METRO_STATIONS;
    return METRO_STATIONS.filter((station) =>
      [station.name, ...station.aliases, ...station.lines.map((line) => line.name)]
        .some((candidate) => candidate.toLocaleLowerCase().includes(search)),
    );
  }, [value]);

  useEffect(() => {
    if (!isOpen) return;
    const closeOnOutsidePress = (event: PointerEvent) => {
      if (event.target instanceof Node && !fieldRef.current?.contains(event.target)) {
        setIsOpen(false);
        setActiveIndex(-1);
      }
    };
    document.addEventListener('pointerdown', closeOnOutsidePress);
    return () => document.removeEventListener('pointerdown', closeOnOutsidePress);
  }, [isOpen]);

  function selectStation(station: MetroStation) {
    setValue(station.name);
    setIsOpen(false);
    setActiveIndex(-1);
    inputRef.current?.blur();
  }

  function handleKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    if (event.key === 'ArrowDown') {
      event.preventDefault();
      setIsOpen(true);
      setActiveIndex((index) => Math.min(index + 1, options.length - 1));
    } else if (event.key === 'ArrowUp') {
      event.preventDefault();
      setIsOpen(true);
      setActiveIndex((index) => Math.max(index - 1, 0));
    } else if (event.key === 'Enter' && isOpen && options.length) {
      event.preventDefault();
      selectStation(options[Math.max(0, Math.min(activeIndex, options.length - 1))]!);
    } else if (event.key === 'Escape') {
      setIsOpen(false);
    }
  }

  return (
    <div className={`metro-station-field metro-station-field--${field}`} ref={fieldRef}>
      <label className="metro-station-field__label" htmlFor={`metro-${field}-station`}>
        <span className={`metro-station-field__marker metro-station-field__marker--${field}`} aria-hidden="true" />
        {label}
      </label>
      <input
        ref={inputRef}
        id={`metro-${field}-station`}
        type="search"
        value={value}
        placeholder="Search or choose a station"
        autoComplete="off"
        role="combobox"
        aria-autocomplete="list"
        aria-expanded={isOpen}
        aria-controls={listId}
        aria-activedescendant={isOpen && activeIndex >= 0 && options[activeIndex] ? `${listId}-${activeIndex}` : undefined}
        onFocus={() => setIsOpen(true)}
        onChange={(event) => {
          setValue(event.target.value);
          setActiveIndex(-1);
          setIsOpen(true);
        }}
        onKeyDown={handleKeyDown}
      />
      {isOpen && (
        <div className="metro-station-field__options" id={listId} role="listbox" aria-label={`${label} stations`}>
          {options.length ? options.map((station, index) => (
            <button
              key={station.name}
              id={`${listId}-${index}`}
              type="button"
              role="option"
              aria-selected={value === station.name}
              className="metro-station-field__option"
              onPointerDown={(event) => event.preventDefault()}
              onMouseEnter={() => setActiveIndex(index)}
              onClick={() => selectStation(station)}
            >
              <span
                className="metro-station-field__station-name"
                style={{ color: station.lines[0]?.color ?? '#d2cede' }}
              >
                {station.name}
              </span>
              <small>
                {station.lines.map((line) => (
                  <span key={line.name} style={{ color: line.color }}>{line.name}</span>
                ))}
              </small>
            </button>
          )) : (
            <div className="metro-station-field__empty" role="status">No matching stations.</div>
          )}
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
      className="planner-shell--metro"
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
        <section className="metro-timings-layout" aria-label="Choose metro stations">
          <div className="metro-timings-search">
            <StationSearch field="from" />
            <span className="metro-timings-search__connector" aria-hidden="true" />
            <StationSearch field="to" />
          </div>
        </section>
      )}
    </AppShell>
  );
}
