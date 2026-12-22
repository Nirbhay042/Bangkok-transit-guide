import { useEffect, useMemo, useState } from "react";
import {
  getGetMetroLinesQueryKey,
  getGetMetroTimetableQueryKey,
  useGetMetroLines,
  useGetMetroTimetable,
  type GetMetroLinesQueryResult,
} from "@workspace/api-client-react";
import { AlertCircle, ArrowRight, ArrowUpDown, CalendarDays, Clock3, ExternalLink, RefreshCw, Search, TrainFront } from "lucide-react";
import { useLanguage } from "../i18n/LanguageProvider";
import { metroPageTranslations, metroRouteTranslations } from "../i18n/metroPageTranslations";
import { metroPublicTimetableTranslations } from "../i18n/metroPublicTimetableTranslations";
import "./MetroTimetablePanel.css";

const SRT_RED_LINE_ID = "train-srt-red-line";
const METRO_LINES_CACHE_KEY = "bangkok-guide.metro-lines.v1";

function readCachedMetroLines(): GetMetroLinesQueryResult | undefined {
  try {
    const value = localStorage.getItem(METRO_LINES_CACHE_KEY);
    if (!value) return undefined;
    const cached = JSON.parse(value) as GetMetroLinesQueryResult;
    if (
      !Array.isArray(cached.lines)
      || !cached.lines.some((line) => Array.isArray(line.stations) && line.stations.length > 0)
      || !Array.isArray(cached.warnings)
    ) return undefined;
    return cached;
  } catch {
    return undefined;
  }
}

function bangkokToday(): string {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Bangkok",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(new Date());
  const values = Object.fromEntries(parts.map((part) => [part.type, part.value]));
  return `${values.year}-${values.month}-${values.day}`;
}

function bangkokYesterday(): string {
  const yesterday = new Date(`${bangkokToday()}T12:00:00.000Z`);
  yesterday.setUTCDate(yesterday.getUTCDate() - 1);
  return yesterday.toISOString().slice(0, 10);
}

function dateIsWeekend(date: string): boolean {
  const day = new Date(`${date}T12:00:00.000Z`).getUTCDay();
  return day === 0 || day === 6;
}

function displayDate(date: string, locale: string): string {
  return new Intl.DateTimeFormat(locale, {
    dateStyle: "full",
    timeZone: "Asia/Bangkok",
  }).format(new Date(`${date}T12:00:00.000Z`));
}

function displayFetchedAt(value: string, locale: string): string {
  return new Intl.DateTimeFormat(locale, {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone: "Asia/Bangkok",
  }).format(new Date(value));
}

export function MetroTimetablePanel() {
  const { locale } = useLanguage();
  const t = (source: string) =>
    metroPublicTimetableTranslations[locale]?.[source]
      ?? metroPageTranslations[locale][source]
      ?? metroRouteTranslations[locale][source]
      ?? source;
  const today = useMemo(bangkokToday, []);
  const yesterday = useMemo(bangkokYesterday, []);
  const cachedLineCatalog = useMemo(readCachedMetroLines, []);
  const [transportMode, setTransportMode] = useState<"metro" | "train">("metro");
  const [trainService, setTrainService] = useState<"srt-long-distance" | "airport-rail-link" | "srt-red-line">("srt-red-line");
  const [travelDate, setTravelDate] = useState(today);
  const [selectedLineId, setSelectedLineId] = useState("");
  const [departureChoice, setDepartureChoice] = useState("");
  const [departureStationId, setDepartureStationId] = useState("");
  const [arrivalStationId, setArrivalStationId] = useState("");
  const [publicHoliday, setPublicHoliday] = useState(false);
  const [searchSubmitted, setSearchSubmitted] = useState(false);
  const linesQuery = useGetMetroLines({
    query: {
      queryKey: getGetMetroLinesQueryKey(),
      initialData: cachedLineCatalog,
      initialDataUpdatedAt: cachedLineCatalog ? 0 : undefined,
      staleTime: 15 * 60 * 1000,
      refetchOnMount: "always",
      retry: 1,
    },
  });
  useEffect(() => {
    if (!linesQuery.data) return;
    try {
      localStorage.setItem(METRO_LINES_CACHE_KEY, JSON.stringify(linesQuery.data));
    } catch {
      // The live operator-backed response remains usable when storage is unavailable.
    }
  }, [linesQuery.data]);
  const lines = linesQuery.data?.lines ?? [];
  const routeLines = useMemo(() => {
    if (transportMode === "metro") return lines.filter((line) => line.id !== SRT_RED_LINE_ID);
    return trainService === "srt-red-line" ? lines.filter((line) => line.id === SRT_RED_LINE_ID) : [];
  }, [lines, transportMode, trainService]);
  const selectedLine = routeLines.find((line) => line.id === selectedLineId);
  const departureOptions = useMemo(
    () => routeLines.flatMap((line) => line.stations.map((station) => ({
      value: `${line.id}::${station.id}`,
      label: `${station.code ? `${station.code} · ` : ""}${station.name} — ${line.name}`,
    }))),
    [routeLines],
  );

  const scheduleQueryParams = {
    lineId: selectedLineId,
    departureStationId,
    arrivalStationId,
    date: travelDate,
    publicHoliday,
  };
  const scheduleQuery = useGetMetroTimetable(scheduleQueryParams, {
    query: {
      queryKey: getGetMetroTimetableQueryKey(scheduleQueryParams),
      enabled: Boolean(
        searchSubmitted &&
        selectedLine &&
        departureStationId &&
        arrivalStationId &&
        departureStationId !== arrivalStationId &&
        (transportMode === "metro" || trainService === "srt-red-line"),
      ),
      staleTime: 60 * 1000,
      retry: 1,
    },
  });
  const schedule = scheduleQuery.data;
  const chosenDayIsHoliday = publicHoliday || dateIsWeekend(travelDate);

  function resetRouteSearch() {
    setSearchSubmitted(false);
    setSelectedLineId("");
    setDepartureChoice("");
    setDepartureStationId("");
    setArrivalStationId("");
  }

  function selectTransportMode(mode: "metro" | "train") {
    setTransportMode(mode);
    resetRouteSearch();
  }

  function selectTrainService(service: "srt-long-distance" | "airport-rail-link" | "srt-red-line") {
    setTrainService(service);
    resetRouteSearch();
  }

  function selectDeparture(choice: string) {
    const [lineId, stationId] = choice.split("::");
    setSearchSubmitted(false);
    setDepartureChoice(choice);
    setSelectedLineId(lineId ?? "");
    setDepartureStationId(stationId ?? "");
    setArrivalStationId("");
  }

  function swapStations() {
    if (!selectedLine || !departureStationId || !arrivalStationId) return;
    setDepartureChoice(`${selectedLine.id}::${arrivalStationId}`);
    setDepartureStationId(arrivalStationId);
    setArrivalStationId(departureStationId);
    setSearchSubmitted(false);
  }

  function findTrains() {
    if (!selectedLine || !departureStationId || !arrivalStationId || departureStationId === arrivalStationId) return;
    if (searchSubmitted) {
      void scheduleQuery.refetch();
      return;
    }
    setSearchSubmitted(true);
  }

  const renderTrainTimes = (
    heading: string,
    times: Array<{ time: string | null; direction: string; platform: number | null }>,
  ) => (
    <section className="metro-schedule__time-card">
      <h3><Clock3 size={16} aria-hidden="true" />{t(heading)}</h3>
      {times.length ? (
        <ul>
          {times.map((train, index) => (
            <li key={`${heading}-${index}-${train.direction}`}>
              <strong>{train.time ?? t("Time unavailable")}</strong>
              <span>{train.direction}</span>
              {train.platform !== null && <small>Platform {train.platform}</small>}
            </li>
          ))}
        </ul>
      ) : <p className="metro-schedule__quiet">{t("Time unavailable")}</p>}
    </section>
  );

  return (
    <section className="metro-schedule" aria-labelledby="metro-schedule-title">
      <header className="metro-schedule__header">
        <div className="metro-schedule__title">
          <span className="metro-schedule__icon"><TrainFront size={21} aria-hidden="true" /></span>
          <div>
            <span className="mini-label">{t("Rail timetable")}</span>
            <h2 id="metro-schedule-title">{t("Rail timetable")}</h2>
          </div>
        </div>
        <span className="metro-schedule__badge">{t("Not a live timetable")}</span>
      </header>

      <div className="metro-schedule__transport-tabs" role="tablist" aria-label={t("Rail timetable")}>
        <button
          type="button"
          role="tab"
          aria-selected={transportMode === "train"}
          className={transportMode === "train" ? "is-active" : ""}
          data-testid="tab-train"
          onClick={() => selectTransportMode("train")}
        >
          <TrainFront size={17} aria-hidden="true" />{t("Train")}
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={transportMode === "metro"}
          className={transportMode === "metro" ? "is-active" : ""}
          data-testid="tab-metro"
          onClick={() => selectTransportMode("metro")}
        >
          <TrainFront size={17} aria-hidden="true" />{t("Metro")}
        </button>
      </div>

      {transportMode === "train" && (
          <div className="metro-schedule__service-tabs" role="group" aria-label={t("Rail timetable")}>
          <button
            type="button"
            className={trainService === "srt-long-distance" ? "is-active" : ""}
            aria-pressed={trainService === "srt-long-distance"}
            onClick={() => selectTrainService("srt-long-distance")}
          >{t("SRT long-distance")}</button>
          <button
            type="button"
            className={trainService === "airport-rail-link" ? "is-active" : ""}
            aria-pressed={trainService === "airport-rail-link"}
            onClick={() => selectTrainService("airport-rail-link")}
          >{t("Airport Rail Link")}</button>
          <button
            type="button"
            className={trainService === "srt-red-line" ? "is-active" : ""}
            aria-pressed={trainService === "srt-red-line"}
            onClick={() => selectTrainService("srt-red-line")}
          >{t("SRT Red Line")}</button>
        </div>
      )}

      {transportMode === "train" && trainService === "srt-long-distance" ? (
        <div className="metro-schedule__source-notice">
          <div>
            <strong>{t("SRT long-distance timetable")}</strong>
            <p>{t("Open the SRT timetable separately to view the latest departure details.")}</p>
          </div>
          <a href="https://ttsview.railway.co.th/timetable_modern.php?ln=en" target="_blank" rel="noreferrer">
            {t("View timetable")}<ExternalLink size={15} aria-hidden="true" />
          </a>
        </div>
      ) : transportMode === "train" && trainService === "airport-rail-link" ? (
        <div className="metro-schedule__source-notice" role="status">
          <div>
            <strong>{t("Timetable unavailable")}</strong>
            <p>{t("Timetable details are not currently available here.")}</p>
          </div>
        </div>
      ) : (
        <>
          <div className="metro-schedule__route-form">
            <label>
              <span>{t("Departure station")}</span>
              <select
                value={departureChoice}
                onChange={(event) => selectDeparture(event.target.value)}
                disabled={departureOptions.length === 0}
                aria-label={t("Departure station")}
                data-testid="select-departure-station"
              >
                <option value="">{t("Departure station")}</option>
                {departureOptions.map((option) => (
                  <option key={option.value} value={option.value}>{option.label}</option>
                ))}
              </select>
            </label>
            <button
              type="button"
              className="metro-schedule__swap"
              aria-label={t("Swap stations")}
              title={t("Swap stations")}
              onClick={swapStations}
              disabled={!departureStationId || !arrivalStationId}
              data-testid="button-swap-stations"
            >
              <ArrowUpDown size={17} aria-hidden="true" />
            </button>
            <label>
              <span>{t("Arrival station")}</span>
              <select
                value={arrivalStationId}
                onChange={(event) => {
                  setSearchSubmitted(false);
                  setArrivalStationId(event.target.value);
                }}
                disabled={!selectedLine}
                aria-label={t("Arrival station")}
                data-testid="select-arrival-station"
              >
                <option value="">{t("Arrival station")}</option>
                {selectedLine?.stations
                  .filter((station) => station.id !== departureStationId)
                  .map((station) => (
                    <option key={station.id} value={station.id}>
                      {station.code ? `${station.code} · ` : ""}{station.name}
                    </option>
                  ))}
              </select>
            </label>
            <label className="metro-schedule__date-field">
              <span><CalendarDays size={15} aria-hidden="true" />{t("Choose travel date")}</span>
              <input
                type="date"
                min={yesterday}
                value={travelDate}
                onChange={(event) => {
                  setSearchSubmitted(false);
                  setTravelDate(event.target.value);
                }}
                aria-label={t("Choose travel date")}
                data-testid="input-metro-travel-date"
              />
            </label>
            <button
              type="button"
              className="metro-schedule__find"
              data-testid="button-find-trains"
              onClick={findTrains}
              disabled={!selectedLine || !departureStationId || !arrivalStationId || departureStationId === arrivalStationId}
            >
              <Search size={16} aria-hidden="true" />{t("Find trains")}
            </button>
          </div>

          <p className="metro-schedule__limits" data-testid="text-schedule-coverage-note">
            {transportMode === "train" && trainService === "srt-red-line"
              ? t("Not a live timetable")
              : t("Schedules can change; confirm times before departure.")}
          </p>

          {transportMode === "metro" && (
            <label className="metro-schedule__holiday">
              <input
                type="checkbox"
                checked={publicHoliday}
                data-testid="input-public-holiday-schedule"
                onChange={(event) => {
                  setSearchSubmitted(false);
                  setPublicHoliday(event.target.checked);
                }}
              />
              <span>{t("Public holiday schedule")}</span>
            </label>
          )}
        </>
      )}

      {linesQuery.data?.warnings.map((warning) => (
        <p className="metro-schedule__warning" key={warning}>
          <AlertCircle size={15} aria-hidden="true" />{warning}
        </p>
      ))}

      {linesQuery.isLoading && (
        <div className="metro-schedule__status" role="status">
          <RefreshCw size={16} className="spin" aria-hidden="true" />{t("Loading timetable…")}
        </div>
      )}
      {linesQuery.isError && (
        <div className="metro-schedule__status metro-schedule__status--error" role="alert">
          <AlertCircle size={17} aria-hidden="true" />
          <span>{t("Timetable could not be loaded.")}</span>
          <button type="button" onClick={() => void linesQuery.refetch()}>{t("Retry")}</button>
        </div>
      )}

      {scheduleQuery.isLoading && (
        <div className="metro-schedule__status" role="status">
          <RefreshCw size={16} className="spin" aria-hidden="true" />{t("Loading timetable…")}
        </div>
      )}
      {scheduleQuery.isError && (
        <div className="metro-schedule__status metro-schedule__status--error" role="alert">
          <AlertCircle size={17} aria-hidden="true" />
          <span>{t("Timetable could not be loaded.")}</span>
          <button type="button" onClick={() => void scheduleQuery.refetch()}>{t("Retry")}</button>
        </div>
      )}

      {schedule && (
        <div className="metro-schedule__results" aria-live="polite" data-testid="results-metro-schedule">
          <div className="metro-schedule__route">
            <div>
              <span>{displayDate(schedule.requestedDate, locale)}</span>
              <strong>{schedule.departureStation.name}<ArrowRight size={16} aria-hidden="true" />{schedule.arrivalStation.name}</strong>
              <small>{schedule.lineName} · {schedule.operator}</small>
            </div>
            {transportMode === "metro" && (
              <span className="metro-schedule__day">
                {t(chosenDayIsHoliday ? "Weekend / public holiday" : "Weekday")}
              </span>
            )}
          </div>

          {!schedule.dateAvailable ? (
            <div className="metro-schedule__unavailable" role="status">
              <AlertCircle size={18} aria-hidden="true" />
              <div>
                <strong>{t("No timetable is available for this date.")}</strong>
                <p>{t("Times aren't available for the selected date.")}</p>
                {schedule.scheduleDate && (
                  <small>{t("Timetable date")}: {displayDate(schedule.scheduleDate, locale)}</small>
                )}
              </div>
            </div>
          ) : (
            <>
              {schedule.scheduledDepartures.length > 0 ? (
                <section className="metro-schedule__departures">
                  <h3><Clock3 size={16} aria-hidden="true" />{t("Scheduled departures")}</h3>
                  <ul>
                    {schedule.scheduledDepartures.map((departure) => (
                      <li key={`${departure.time}-${departure.direction}`}>
                        <strong>{departure.time}</strong>
                        <span>{departure.direction}</span>
                      </li>
                    ))}
                  </ul>
                </section>
              ) : (
                <>
                  {schedule.lineId === SRT_RED_LINE_ID ? (
                    <div className="metro-schedule__unavailable" role="status">
                      <AlertCircle size={18} aria-hidden="true" />
                      <div>
                        <strong>{t("Time unavailable")}</strong>
                        <p>{t("Schedules can change; confirm times before departure.")}</p>
                      </div>
                    </div>
                  ) : (
                    <p className="metro-schedule__arrival-note">
                      <AlertCircle size={15} aria-hidden="true" />
                      {t("Exact arrival time isn't available for this trip.")}
                    </p>
                  )}
                  <div className="metro-schedule__time-grid">
                    {renderTrainTimes("First trains", schedule.firstTrains)}
                    {renderTrainTimes("Last trains", schedule.lastTrains)}
                    {schedule.supplementaryTrains.length > 0 && renderTrainTimes("Extra late services", schedule.supplementaryTrains)}
                  </div>
                </>
              )}
              {schedule.servicePeriods.length > 0 && (
                <section className="metro-schedule__frequency">
                  <h3>{t("Service intervals")} · {t(chosenDayIsHoliday ? "Weekend / public holiday" : "Weekday")}</h3>
                  <p>{t("Typical service intervals")}</p>
                  <div className="metro-schedule__periods">
                    {schedule.servicePeriods.map((period) => (
                      <div className="metro-schedule__period" key={period.hours}>
                        <strong>{period.hours}</strong>
                        <span>{period.intervals.length ? period.intervals.join(" · ") : t("Time unavailable")}</span>
                      </div>
                    ))}
                  </div>
                </section>
              )}
            </>
          )}

          <footer className="metro-schedule__footer">
            <span>{t("Updated")}: {displayFetchedAt(schedule.fetchedAt, locale)}</span>
            <a href={schedule.sourceUrl} target="_blank" rel="noreferrer noopener">
              {t("View timetable")}<ExternalLink size={13} aria-hidden="true" />
            </a>
            <span className="metro-schedule__disclaimer">{t("Schedules can change; confirm times before departure.")}</span>
          </footer>
        </div>
      )}
    </section>
  );
}
