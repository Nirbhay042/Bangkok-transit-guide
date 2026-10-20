import { useEffect, useMemo, useState } from "react";
import {
  getGetMetroLinesQueryKey,
  getGetMetroTimetableQueryKey,
  useGetMetroLines,
  useGetMetroTimetable,
} from "@workspace/api-client-react";
import { AlertCircle, ArrowRight, CalendarDays, Clock3, ExternalLink, RefreshCw, TrainFront } from "lucide-react";
import { useLanguage } from "../i18n/LanguageProvider";
import { metroPageTranslations } from "../i18n/metroPageTranslations";
import "./MetroTimetablePanel.css";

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
  const t = (source: string) => metroPageTranslations[locale][source] ?? source;
  const today = useMemo(bangkokToday, []);
  const [travelDate, setTravelDate] = useState(today);
  const [selectedLineId, setSelectedLineId] = useState("");
  const [departureStationId, setDepartureStationId] = useState("");
  const [arrivalStationId, setArrivalStationId] = useState("");
  const [publicHoliday, setPublicHoliday] = useState(false);
  const linesQuery = useGetMetroLines({
    query: {
      queryKey: getGetMetroLinesQueryKey(),
      staleTime: 15 * 60 * 1000,
      retry: 1,
    },
  });
  const lines = linesQuery.data?.lines ?? [];
  const selectedLine = lines.find((line) => line.id === selectedLineId);

  useEffect(() => {
    if (!selectedLineId && lines.length > 0) {
      const firstLine = lines[0]!;
      setSelectedLineId(firstLine.id);
      setDepartureStationId(firstLine.stations[0]?.id ?? "");
      setArrivalStationId(firstLine.stations[1]?.id ?? "");
    }
  }, [lines, selectedLineId]);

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
      enabled: Boolean(selectedLine && departureStationId && arrivalStationId && departureStationId !== arrivalStationId),
      staleTime: 60 * 1000,
      retry: 1,
    },
  });
  const schedule = scheduleQuery.data;
  const chosenDayIsHoliday = publicHoliday || dateIsWeekend(travelDate);

  function selectLine(lineId: string) {
    const line = lines.find((item) => item.id === lineId);
    setSelectedLineId(lineId);
    setDepartureStationId(line?.stations[0]?.id ?? "");
    setArrivalStationId(line?.stations[1]?.id ?? "");
  }

  function selectDeparture(stationId: string) {
    setDepartureStationId(stationId);
    if (stationId === arrivalStationId) {
      setArrivalStationId(selectedLine?.stations.find((station) => station.id !== stationId)?.id ?? "");
    }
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
              <strong>{train.time ?? t("No published time")}</strong>
              <span>{train.direction}</span>
              {train.platform !== null && <small>Platform {train.platform}</small>}
            </li>
          ))}
        </ul>
      ) : <p className="metro-schedule__quiet">{t("No published time")}</p>}
    </section>
  );

  return (
    <section className="metro-schedule" aria-labelledby="metro-schedule-title">
      <header className="metro-schedule__header">
        <div className="metro-schedule__title">
          <span className="metro-schedule__icon"><TrainFront size={21} aria-hidden="true" /></span>
          <div>
            <span className="mini-label">{t("Official rail timetable")}</span>
            <h2 id="metro-schedule-title">{t("Official rail timetable")}</h2>
          </div>
        </div>
        <span className="metro-schedule__badge">{t("Official timetable · not live")}</span>
      </header>

      <div className="metro-schedule__controls">
        <label>
          <span><CalendarDays size={15} aria-hidden="true" />{t("Choose travel date")}</span>
          <input
            type="date"
            min={today}
            value={travelDate}
            onChange={(event) => setTravelDate(event.target.value)}
            aria-label={t("Choose travel date")}
          />
        </label>
        <label>
          <span>{t("Rail line")}</span>
          <select
            value={selectedLineId}
            onChange={(event) => selectLine(event.target.value)}
            disabled={lines.length === 0}
            aria-label={t("Rail line")}
          >
            {lines.map((line) => (
              <option key={line.id} value={line.id}>{line.name}</option>
            ))}
          </select>
        </label>
        <label>
          <span>{t("Departure station")}</span>
          <select
            value={departureStationId}
            onChange={(event) => selectDeparture(event.target.value)}
            disabled={!selectedLine}
            aria-label={t("Departure station")}
          >
            {selectedLine?.stations.map((station) => (
              <option key={station.id} value={station.id}>
                {station.code ? `${station.code} · ` : ""}{station.name}
              </option>
            ))}
          </select>
        </label>
        <label>
          <span>{t("Arrival station")}</span>
          <select
            value={arrivalStationId}
            onChange={(event) => setArrivalStationId(event.target.value)}
            disabled={!selectedLine}
            aria-label={t("Arrival station")}
          >
            {selectedLine?.stations
              .filter((station) => station.id !== departureStationId)
              .map((station) => (
                <option key={station.id} value={station.id}>
                  {station.code ? `${station.code} · ` : ""}{station.name}
                </option>
              ))}
          </select>
        </label>
      </div>

      <label className="metro-schedule__holiday">
        <input
          type="checkbox"
          checked={publicHoliday}
          onChange={(event) => setPublicHoliday(event.target.checked)}
        />
        <span>{t("Public holiday schedule")}</span>
      </label>

      {linesQuery.data?.warnings.map((warning) => (
        <p className="metro-schedule__warning" key={warning}>
          <AlertCircle size={15} aria-hidden="true" />{warning}
        </p>
      ))}

      {linesQuery.isLoading && (
        <div className="metro-schedule__status" role="status">
          <RefreshCw size={16} className="spin" aria-hidden="true" />{t("Loading official timetable…")}
        </div>
      )}
      {linesQuery.isError && (
        <div className="metro-schedule__status metro-schedule__status--error" role="alert">
          <AlertCircle size={17} aria-hidden="true" />
          <span>{t("Official timetable could not be loaded.")}</span>
          <button type="button" onClick={() => void linesQuery.refetch()}>{t("Retry")}</button>
        </div>
      )}

      {scheduleQuery.isLoading && (
        <div className="metro-schedule__status" role="status">
          <RefreshCw size={16} className="spin" aria-hidden="true" />{t("Loading official timetable…")}
        </div>
      )}
      {scheduleQuery.isError && (
        <div className="metro-schedule__status metro-schedule__status--error" role="alert">
          <AlertCircle size={17} aria-hidden="true" />
          <span>{t("Official timetable could not be loaded.")}</span>
          <button type="button" onClick={() => void scheduleQuery.refetch()}>{t("Retry")}</button>
        </div>
      )}

      {schedule && (
        <div className="metro-schedule__results" aria-live="polite">
          <div className="metro-schedule__route">
            <div>
              <span>{displayDate(schedule.requestedDate, locale)}</span>
              <strong>{schedule.departureStation.name}<ArrowRight size={16} aria-hidden="true" />{schedule.arrivalStation.name}</strong>
              <small>{schedule.lineName} · {schedule.operator}</small>
            </div>
            <span className="metro-schedule__day">
              {t(chosenDayIsHoliday ? "Weekend / public holiday" : "Weekday")}
            </span>
          </div>

          {!schedule.dateAvailable ? (
            <div className="metro-schedule__unavailable" role="status">
              <AlertCircle size={18} aria-hidden="true" />
              <div>
                <strong>{t("No official timetable data is available for this date.")}</strong>
                <p>{t("Times are hidden because the published timetable date does not match your selected date.")}</p>
                {schedule.scheduleDate && (
                  <small>{t("Operator timetable date")}: {displayDate(schedule.scheduleDate, locale)}</small>
                )}
              </div>
            </div>
          ) : (
            <>
              <p className="metro-schedule__arrival-note">
                <AlertCircle size={15} aria-hidden="true" />
                {t("Exact arrival time isn't published for this trip.")}
              </p>
              <div className="metro-schedule__time-grid">
                {renderTrainTimes("First trains", schedule.firstTrains)}
                {renderTrainTimes("Last trains", schedule.lastTrains)}
                {schedule.supplementaryTrains.length > 0 && renderTrainTimes("Extra late services", schedule.supplementaryTrains)}
              </div>
              {schedule.servicePeriods.length > 0 && (
                <section className="metro-schedule__frequency">
                  <h3>{t("Service intervals")} · {t(chosenDayIsHoliday ? "Weekend / public holiday" : "Weekday")}</h3>
                  <p>{t("Operator-published intervals")}</p>
                  <div className="metro-schedule__periods">
                    {schedule.servicePeriods.map((period) => (
                      <div className="metro-schedule__period" key={period.hours}>
                        <strong>{period.hours}</strong>
                        <span>{period.intervals.length ? period.intervals.join(" · ") : t("No published time")}</span>
                      </div>
                    ))}
                  </div>
                </section>
              )}
            </>
          )}

          <footer className="metro-schedule__footer">
            <span>{t("Data fetched")}: {displayFetchedAt(schedule.fetchedAt, locale)}</span>
            <a href={schedule.sourceUrl} target="_blank" rel="noreferrer noopener">
              {t("Open official source")}<ExternalLink size={13} aria-hidden="true" />
            </a>
            <span className="metro-schedule__disclaimer">{t("Schedule data can change; check the operator source before departure.")}</span>
          </footer>
        </div>
      )}
    </section>
  );
}
