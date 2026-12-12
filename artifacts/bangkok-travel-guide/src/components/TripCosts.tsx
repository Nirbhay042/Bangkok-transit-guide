import { ExternalLink, Hotel, TrainFront } from "lucide-react";
import type { TripDayBudget, TripHotelOption } from "@workspace/api-client-react";
import { useLocalCurrency } from "../lib/currencyDisplay";

export function TripDayBudgetCard({ budget }: { budget?: TripDayBudget }) {
  const currency = useLocalCurrency();
  if (!budget) return null;
  const money = (amount: number | null | undefined) => amount === null || amount === undefined
    ? "Not verified"
    : currency.format(amount, "THB") ?? "Local conversion unavailable";
  const statusLabel = budget.status === "within_target"
    ? "Known costs are within target"
    : budget.status === "over_target"
      ? "Known costs exceed this day’s target"
      : "Some costs could not be verified";

  return (
    <section className={`trip-day-budget trip-day-budget--${budget.status}`} aria-label="Daily budget estimate">
      <div className="trip-day-budget-heading">
        <span className="mini-label">DAILY COST CHECK</span>
        <strong>{statusLabel}</strong>
      </div>
      <small>Amounts shown in {currency.currencyCode}.</small>
      <div className="trip-day-budget-grid">
        <span>Budget target <strong>{money(budget.targetThb)}</strong></span>
        <span><Hotel size={14} aria-hidden="true" /> Hotel share <strong>{money(budget.hotelThb)}</strong></span>
        <span><TrainFront size={14} aria-hidden="true" /> Estimated rail fare <strong>{money(budget.transitFareThb)}</strong></span>
        <span>Remaining after known costs <strong>{money(budget.remainingThb)}</strong></span>
      </div>
      {budget.transitStatus !== "available" && (
        <small>
          {budget.transitStatus === "partial"
            ? "Some journey legs could not be matched to a verified rail fare."
            : "A route-based rail fare is unavailable for this day."}
        </small>
      )}
      <small>Rail fares use the site’s supplied formulas, not an official live fare quote.</small>
    </section>
  );
}

export function TripHotelResearch({
  options,
  status,
  checkIn,
  checkOut,
  guestCount,
}: {
  options?: TripHotelOption[];
  status?: "available" | "no_results" | "unavailable";
  checkIn?: string;
  checkOut?: string;
  guestCount?: number;
}) {
  const currency = useLocalCurrency();
  if (!checkIn || !checkOut || !guestCount) return null;
  if (!options?.length && !status) return null;
  const money = (amount: number | null | undefined) => amount === null || amount === undefined
    ? "Not verified"
    : currency.format(amount, "THB") ?? "Local conversion unavailable";
  const showingGuideFallback = !!options?.some(
    (option) => option.sourceTitle === "Bangkok Transit Guide curated hotel",
  );

  return (
    <section className="trip-hotel-research" aria-label="Hotel research">
      <div className="trip-hotel-research-heading">
        <Hotel size={17} aria-hidden="true" />
        <div>
          <span className="mini-label">HOTEL RESEARCH</span>
          <p>
            {checkIn && checkOut ? `${checkIn} to ${checkOut}` : "Stay dates"}
            {guestCount ? ` · ${guestCount} ${guestCount === 1 ? "guest" : "guests"}` : ""}
          </p>
        </div>
      </div>
      <p className="trip-hotel-currency-note">Prices shown in {currency.currencyCode} are approximate conversions.</p>
      <p className="trip-cost-disclaimer">Public hotel sources only. Rates for these dates and guests, room availability, and final prices are not confirmed; verify directly before booking.</p>
      {status === "unavailable" && (
        <p className="trip-hotel-empty" role="status">Live hotel research was unavailable for this request. No date-specific price has been added to the budget.</p>
      )}
      {status === "no_results" && (
        <p className="trip-hotel-empty" role="status">No hotel result had a source we could verify for these dates and guests. No hotel price has been added to the budget.</p>
      )}
      {showingGuideFallback && (
        <p className="trip-hotel-empty" role="status">
          Live Gemini search was unavailable. Showing curated guide hotels instead; dates, prices, and availability are not verified.
        </p>
      )}
      {!!options?.length && <div className="trip-hotel-list">
        {options.map((option, index) => {
          const isGuideFallback = option.sourceTitle === "Bangkok Transit Guide curated hotel";
          return (
            <article className="trip-hotel-option" key={`${option.sourceUrl}-${option.name}-${index}`}>
              <div className="trip-hotel-option-main">
                <div>
                  <h3>{option.name}</h3>
                  <p>{option.area}</p>
                </div>
                <strong>{option.stayTotalThb === null ? "Price not verified" : money(option.stayTotalThb)}</strong>
              </div>
              {option.stayTotalThb !== null && option.nightlyPriceThb !== null && (
                <p className="trip-hotel-nightly">{money(option.nightlyPriceThb)} / night · stay total</p>
              )}
              {option.sourceAmount !== null && option.sourceCurrency && (
                <small className="trip-hotel-fx">
                  Source quote checked {option.fxRateDate ?? new Date(option.checkedAt).toLocaleDateString()} · local estimate is approximate.
                </small>
              )}
              <details>
                <summary>{isGuideFallback ? "View guide hotel note" : "View source and price notes"}</summary>
                <blockquote>
                  {isGuideFallback
                    ? "This is a curated guide entry. Check the hotel for current prices and availability."
                    : "The source price is shown as an approximate local-currency conversion. Check the provider for the current amount and dates."}
                </blockquote>
                <small>Checked {new Date(option.checkedAt).toLocaleString()}</small>
              </details>
              <a href={option.sourceUrl} target="_blank" rel="noopener noreferrer nofollow">
                {isGuideFallback ? "Search for this hotel" : "Check with source"} <ExternalLink size={13} aria-hidden="true" />
              </a>
            </article>
          );
        })}
      </div>}
    </section>
  );
}
