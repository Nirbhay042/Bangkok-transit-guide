import { useMemo, useState } from "react";
import type { FormEvent } from "react";
import { Building2, ExternalLink, Pencil, RotateCcw, Save, Search, Trash2, X } from "lucide-react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  getListAdminHotelCardOverridesQueryKey,
  getListPublicHotelCardOverridesQueryKey,
  useHideAdminHotelCard,
  useListAdminHotelCardOverrides,
  useRestoreAdminHotelCard,
  useUpdateAdminHotelCardOverride,
  type HotelCardOverrideData,
} from "@workspace/api-client-react";
import { ErrorPanel, LoadingPanel } from "../components/AppShell";
import type { HotelVideoListing } from "../components/HotelVideoDirectory";
import { buildHotelDirectory, hasHotelRateSnapshot } from "../data/hotel-directory";
import type { HotelDirectoryListing } from "../data/hotel-directory";
import { hotelVideoListings } from "../data/hotel-video-listings";
import { parseHotelPrice } from "../data/hotel-rate-snapshot";
import { adminErrorMessage } from "../lib/adminErrorMessage";
import { fetchBangkokHotels } from "../lib/overpass-hotels";
import { makeHotelCardOverrideMap } from "../lib/hotel-card-overrides";
import "./AdminHotels.css";

type HotelCardSource = {
  id: string;
  base: HotelCardOverrideData;
  hasVideo: boolean;
  hasDirectory: boolean;
  hasSnapshot: boolean;
};

type HotelDraft = {
  name: string;
  location: string;
  address: string;
  description: string;
  nightlyPrice: string;
  snapshotPriceAmount: string;
  snapshotCurrency: string;
  stars: string;
  starClass: string;
  propertyType: string;
  transit: string;
  website: string;
  bookingUrl: string;
  offerPriceInr: string;
  perks: string;
  promoLabels: string;
};

const emptyDraft: HotelDraft = {
  name: "",
  location: "",
  address: "",
  description: "",
  nightlyPrice: "",
  snapshotPriceAmount: "",
  snapshotCurrency: "",
  stars: "",
  starClass: "",
  propertyType: "",
  transit: "",
  website: "",
  bookingUrl: "",
  offerPriceInr: "",
  perks: "",
  promoLabels: "",
};

function lines(value: string | string[] | undefined | null): string[] {
  if (Array.isArray(value)) return value;
  return value?.split("\n").map((item) => item.trim()).filter(Boolean) ?? [];
}

function makeDirectoryBase(listing: HotelDirectoryListing): HotelCardOverrideData {
  return {
    name: listing.name,
    location: listing.location,
    address: listing.address ?? "",
    description: listing.about || listing.guideEntry?.detail || "",
    nightlyPrice: listing.nightlyPrice,
    ...(listing.rateSnapshot ? {
      snapshotPriceAmount: parseHotelPrice(listing.rateSnapshot.currentPrice) ?? undefined,
      snapshotCurrency: listing.rateSnapshot.currency,
    } : {}),
    stars: listing.stars ?? "",
    propertyType: listing.propertyType ?? "",
    transit: listing.rateSnapshot?.transit ?? "",
    website: listing.website ?? "",
  };
}

function makeVideoBase(listing: HotelVideoListing): HotelCardOverrideData {
  return {
    name: listing.name,
    location: listing.location,
    description: listing.description ?? "",
    starClass: listing.starClass,
    transit: listing.transit,
    bookingUrl: listing.bookingUrl ?? "",
    ...(listing.finalPriceAmount == null ? {} : { offerPriceInr: listing.finalPriceAmount }),
    perks: listing.perks,
    promoLabels: listing.promoLabels,
  };
}

function combineHotelSources(places: Awaited<ReturnType<typeof fetchBangkokHotels>>): HotelCardSource[] {
  const rows = new Map<string, HotelCardSource>();
  for (const video of hotelVideoListings) {
    const id = video.directoryId ?? video.id;
    rows.set(id, { id, base: makeVideoBase(video), hasVideo: true, hasDirectory: false, hasSnapshot: false });
  }
  for (const listing of buildHotelDirectory(places)
    .filter(hasHotelRateSnapshot)
    .filter((hotel) => Boolean(hotel.imageUrl?.trim() || hotel.guideEntry?.imageUrl?.trim()))) {
    const existing = rows.get(listing.id);
    const base = makeDirectoryBase(listing);
    if (existing) {
      rows.set(listing.id, {
        ...existing,
        base: { ...base, ...existing.base },
        hasDirectory: true,
        hasSnapshot: existing.hasSnapshot || Boolean(listing.rateSnapshot),
      });
    } else {
      rows.set(listing.id, { id: listing.id, base, hasVideo: false, hasDirectory: true, hasSnapshot: Boolean(listing.rateSnapshot) });
    }
  }
  return [...rows.values()].sort((left, right) =>
    String(left.base.name ?? left.id).localeCompare(String(right.base.name ?? right.id), "en"),
  );
}

function effectiveValues(source: HotelCardSource, saved?: HotelCardOverrideData): HotelCardOverrideData {
  return { ...source.base, ...(saved ?? {}) };
}

function draftFromSource(source: HotelCardSource, saved?: HotelCardOverrideData): HotelDraft {
  const values = effectiveValues(source, saved);
  return {
    name: String(values.name ?? ""),
    location: String(values.location ?? ""),
    address: String(values.address ?? ""),
    description: String(values.description ?? ""),
    nightlyPrice: String(values.nightlyPrice ?? ""),
    snapshotPriceAmount: values.snapshotPriceAmount == null ? "" : String(values.snapshotPriceAmount),
    snapshotCurrency: String(values.snapshotCurrency ?? ""),
    stars: String(values.stars ?? ""),
    starClass: String(values.starClass ?? ""),
    propertyType: String(values.propertyType ?? ""),
    transit: String(values.transit ?? ""),
    website: String(values.website ?? ""),
    bookingUrl: String(values.bookingUrl ?? ""),
    offerPriceInr: values.offerPriceInr == null ? "" : String(values.offerPriceInr),
    perks: lines(values.perks).join("\n"),
    promoLabels: lines(values.promoLabels).join("\n"),
  };
}

function toOverrideData(draft: HotelDraft, base: HotelCardOverrideData): HotelCardOverrideData {
  const result: HotelCardOverrideData = {};
  const stringFields = [
    "name", "location", "address", "description", "nightlyPrice", "stars",
    "starClass", "propertyType", "transit", "website", "bookingUrl", "snapshotCurrency",
  ] as const;
  for (const field of stringFields) {
    const value = draft[field].trim();
    if (value !== String(base[field] ?? "")) result[field] = value;
  }
  const price = draft.offerPriceInr.trim() ? Number(draft.offerPriceInr) : null;
  if (price !== (base.offerPriceInr ?? null) && price !== null && Number.isFinite(price)) {
    result.offerPriceInr = price;
  }
  const snapshotPrice = draft.snapshotPriceAmount.trim() ? Number(draft.snapshotPriceAmount) : null;
  if (snapshotPrice !== (base.snapshotPriceAmount ?? null) && snapshotPrice !== null && Number.isFinite(snapshotPrice)) {
    result.snapshotPriceAmount = snapshotPrice;
  }
  const perks = lines(draft.perks);
  if (JSON.stringify(perks) !== JSON.stringify(base.perks ?? [])) result.perks = perks;
  const promoLabels = lines(draft.promoLabels);
  if (JSON.stringify(promoLabels) !== JSON.stringify(base.promoLabels ?? [])) result.promoLabels = promoLabels;
  return result;
}

function getHotelErrorMessage(error: unknown, fallback: string) {
  return adminErrorMessage(error, fallback);
}

export default function AdminHotels() {
  const queryClient = useQueryClient();
  const sourcesQuery = useQuery({
    queryKey: ["admin-hotel-directory-sources"],
    queryFn: () => fetchBangkokHotels(),
    staleTime: 5 * 60_000,
  });
  const overridesQuery = useListAdminHotelCardOverrides({
    query: { queryKey: getListAdminHotelCardOverridesQueryKey() },
    request: { credentials: "include" },
  });
  const invalidateHotelData = () => {
    void queryClient.invalidateQueries({ queryKey: getListAdminHotelCardOverridesQueryKey() });
    void queryClient.invalidateQueries({ queryKey: getListPublicHotelCardOverridesQueryKey() });
  };
  const save = useUpdateAdminHotelCardOverride({
    request: { credentials: "include" },
    mutation: { onSuccess: invalidateHotelData },
  });
  const hide = useHideAdminHotelCard({
    request: { credentials: "include" },
    mutation: { onSuccess: invalidateHotelData },
  });
  const restore = useRestoreAdminHotelCard({
    request: { credentials: "include" },
    mutation: { onSuccess: invalidateHotelData },
  });
  const [search, setSearch] = useState("");
  const [visibility, setVisibility] = useState<"all" | "public" | "hidden">("all");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [draft, setDraft] = useState<HotelDraft>(emptyDraft);
  const [statusMessage, setStatusMessage] = useState("");
  const [formError, setFormError] = useState("");
  const baseRows = useMemo(() => combineHotelSources(sourcesQuery.data ?? []), [sourcesQuery.data]);
  const savedRows = overridesQuery.data?.items ?? [];
  const savedById = useMemo(
    () => new Map(savedRows.map((item) => [item.hotelId, item])),
    [savedRows],
  );
  const allRows = useMemo(() => {
    const combined = new Map(baseRows.map((row) => [row.id, row]));
    for (const saved of savedRows) {
      if (!combined.has(saved.hotelId)) {
        combined.set(saved.hotelId, {
          id: saved.hotelId,
          base: { name: saved.hotelId, location: "This card is not in the current source list." },
          hasVideo: false,
          hasDirectory: false,
          hasSnapshot: false,
        });
      }
    }
    return [...combined.values()].sort((left, right) =>
      String(effectiveValues(left, savedById.get(left.id)?.overrides).name ?? left.id)
        .localeCompare(String(effectiveValues(right, savedById.get(right.id)?.overrides).name ?? right.id), "en"),
    );
  }, [baseRows, savedById, savedRows]);
  const filteredRows = useMemo(() => {
    const term = search.trim().toLocaleLowerCase();
    return allRows.filter((row) => {
      const saved = savedById.get(row.id);
      if (visibility === "public" && saved?.isHidden) return false;
      if (visibility === "hidden" && !saved?.isHidden) return false;
      if (!term) return true;
      const values = effectiveValues(row, saved?.overrides);
      return [row.id, values.name, values.location, values.address, values.propertyType]
        .some((value) => String(value ?? "").toLocaleLowerCase().includes(term));
    });
  }, [allRows, search, savedById, visibility]);
  const selectedSource = selectedId ? allRows.find((row) => row.id === selectedId) ?? null : null;
  const selectedSaved = selectedId ? savedById.get(selectedId) : undefined;
  const isSaving = save.isPending || hide.isPending || restore.isPending;
  const error = overridesQuery.isError
    ? getHotelErrorMessage(overridesQuery.error, "Hotel edits could not be loaded.")
    : save.isError
      ? getHotelErrorMessage(save.error, "Hotel card edits could not be saved.")
      : hide.isError
        ? getHotelErrorMessage(hide.error, "The hotel card could not be deleted.")
        : restore.isError
          ? getHotelErrorMessage(restore.error, "The hotel card could not be restored.")
          : formError;

  function edit(source: HotelCardSource) {
    const saved = savedById.get(source.id);
    setSelectedId(source.id);
    setDraft(draftFromSource(source, saved?.overrides));
    setFormError("");
    setStatusMessage("");
    save.reset();
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!selectedSource) return;
    setFormError("");
    setStatusMessage("");
    if (!draft.name.trim()) {
      setFormError("Hotel name cannot be blank.");
      return;
    }
    const price = draft.offerPriceInr.trim() ? Number(draft.offerPriceInr) : null;
    if (price !== null && (!Number.isFinite(price) || price < 0 || price > 10_000_000)) {
      setFormError("Offer price must be a valid number from 0 to 10,000,000 INR.");
      return;
    }
    const overrides = toOverrideData(draft, selectedSource.base);
    save.mutate({ hotelId: selectedSource.id, data: { overrides } }, {
      onSuccess: () => {
        setStatusMessage("Hotel card changes saved.");
        setSelectedId(null);
      },
      onError: (mutationError) => setFormError(getHotelErrorMessage(mutationError, "Hotel card edits could not be saved.")),
    });
  }

  function deleteCard(source: HotelCardSource) {
    if (!window.confirm(`Delete "${String(source.base.name ?? source.id)}" from the public hotel guide? It will stay recoverable in Admin.`)) return;
    setStatusMessage("");
    hide.mutate({ hotelId: source.id }, {
      onSuccess: () => {
        setStatusMessage("Hotel card deleted from the public guide. You can restore it from Hidden cards.");
        if (selectedId === source.id) setSelectedId(null);
      },
    });
  }

  if (overridesQuery.isLoading) {
    return <section className="admin-section" aria-label="Hotel card management"><LoadingPanel label="Loading hotel cards" /></section>;
  }
  if (overridesQuery.isError) {
    return <section className="admin-section" aria-label="Hotel card management"><ErrorPanel message={getHotelErrorMessage(overridesQuery.error, "Hotel edits could not be loaded.")} retry={() => void overridesQuery.refetch()} /></section>;
  }

  return (
    <section className="admin-section admin-hotels" aria-label="Hotel card management" data-testid="admin-hotels">
      <div className="admin-section-heading">
        <div><span className="mini-label">PUBLIC HOTEL GUIDE</span><h2>Hotel cards</h2></div>
        <span>{filteredRows.length} of {allRows.length} cards</span>
      </div>
      <p className="admin-hotels__intro">
        Edit names, descriptions, prices, ratings, transit notes, amenities and booking links. Delete hides a card from travelers; hidden cards remain here so you can restore them.
      </p>
      {sourcesQuery.isError && <p className="admin-hotels__notice" role="status">The live hotel directory could not be loaded. Agoda hotel cards and saved hidden cards are still available.</p>}
      {statusMessage && <p className="admin-feedback" role="status">{statusMessage}</p>}
      {error && <p className="admin-hotels__error" role="alert">{error}</p>}

      {selectedSource && (
        <form className="admin-hotels__editor" onSubmit={submit} data-testid="form-admin-hotel">
          <div className="admin-hotels__editor-heading">
            <div><span className="mini-label">EDIT HOTEL CARD</span><h3>{draft.name || selectedSource.id}</h3><small>{selectedSource.id}</small></div>
            <button type="button" className="admin-hotels__icon-button" aria-label="Close editor" onClick={() => setSelectedId(null)}><X size={18} /></button>
          </div>
          <div className="admin-hotels__fields">
            <label>Name<input required maxLength={180} value={draft.name} onChange={(event) => setDraft((current) => ({ ...current, name: event.target.value }))} /></label>
            <label>Location / area<input maxLength={320} value={draft.location} onChange={(event) => setDraft((current) => ({ ...current, location: event.target.value }))} /></label>
            <label>Address<input maxLength={500} value={draft.address} onChange={(event) => setDraft((current) => ({ ...current, address: event.target.value }))} /></label>
            <label>Description<textarea rows={3} maxLength={2000} value={draft.description} onChange={(event) => setDraft((current) => ({ ...current, description: event.target.value }))} /></label>
            {selectedSource.hasDirectory && !selectedSource.hasSnapshot && <label>Nightly rate<input maxLength={120} value={draft.nightlyPrice} onChange={(event) => setDraft((current) => ({ ...current, nightlyPrice: event.target.value }))} /><small>Used for directory cards without a price snapshot.</small></label>}
            {selectedSource.hasSnapshot && <>
              <label>Snapshot price amount<input type="number" min="0" max="100000000" step="any" value={draft.snapshotPriceAmount} onChange={(event) => setDraft((current) => ({ ...current, snapshotPriceAmount: event.target.value }))} /><small>Updates the amount shown in the price panel.</small></label>
              <label>Snapshot currency<input maxLength={3} minLength={3} value={draft.snapshotCurrency} onChange={(event) => setDraft((current) => ({ ...current, snapshotCurrency: event.target.value.toUpperCase() }))} placeholder="INR" /></label>
            </>}
            {selectedSource.hasVideo && <label>Offer price (INR)<input type="number" min="0" max="10000000" step="any" value={draft.offerPriceInr} onChange={(event) => setDraft((current) => ({ ...current, offerPriceInr: event.target.value }))} /></label>}
            {selectedSource.hasDirectory && <label>Rating<input maxLength={80} value={draft.stars} onChange={(event) => setDraft((current) => ({ ...current, stars: event.target.value }))} /></label>}
            {selectedSource.hasVideo && <label>Hotel class<input maxLength={80} value={draft.starClass} onChange={(event) => setDraft((current) => ({ ...current, starClass: event.target.value }))} /></label>}
            {selectedSource.hasDirectory && <label>Property type<input maxLength={100} value={draft.propertyType} onChange={(event) => setDraft((current) => ({ ...current, propertyType: event.target.value }))} /></label>}
            <label>Nearby transit<input maxLength={320} value={draft.transit} onChange={(event) => setDraft((current) => ({ ...current, transit: event.target.value }))} /></label>
            {selectedSource.hasDirectory && <label>Website<input type="url" maxLength={500} placeholder="https://" value={draft.website} onChange={(event) => setDraft((current) => ({ ...current, website: event.target.value }))} /></label>}
            <label>Agoda booking link<input type="url" maxLength={500} placeholder="https://www.agoda.com/..." value={draft.bookingUrl} onChange={(event) => setDraft((current) => ({ ...current, bookingUrl: event.target.value }))} /><small>Use a secure Agoda link.</small></label>
            {selectedSource.hasVideo && <>
              <label>Amenities <small>One item per line.</small><textarea rows={4} maxLength={4000} value={draft.perks} onChange={(event) => setDraft((current) => ({ ...current, perks: event.target.value }))} /></label>
              <label>Promotion labels <small>One item per line.</small><textarea rows={4} maxLength={2000} value={draft.promoLabels} onChange={(event) => setDraft((current) => ({ ...current, promoLabels: event.target.value }))} /></label>
            </>}
          </div>
          {(selectedSource.hasVideo || selectedSource.hasDirectory) && (
            <p className="admin-hotels__source-note">
              <Building2 size={15} />
              {selectedSource.hasVideo && selectedSource.hasDirectory
                ? "This hotel appears in both hotel listings; shared edits update both cards."
                : selectedSource.hasVideo
                  ? "Agoda listing"
                  : "Hotel directory listing"}
            </p>
          )}
          <div className="admin-hotels__editor-actions">
            <button className="admin-action" type="submit" disabled={isSaving}><Save size={15} />{save.isPending ? "Saving…" : "Save changes"}</button>
            <button className="admin-action" type="button" disabled={isSaving} onClick={() => setSelectedId(null)}>Cancel</button>
          </div>
        </form>
      )}

      <div className="admin-hotels__tools">
        <label className="admin-search"><Search size={16} /><input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search hotel name, area or ID" aria-label="Search hotel cards" /></label>
        <label className="admin-hotels__filter">Show
          <select value={visibility} onChange={(event) => setVisibility(event.target.value as typeof visibility)}>
            <option value="all">All cards</option>
            <option value="public">Public cards</option>
            <option value="hidden">Hidden cards</option>
          </select>
        </label>
        <a className="admin-action" href="/guide/hotels" target="_blank" rel="noreferrer"><ExternalLink size={15} />Open hotel guide</a>
      </div>

      {filteredRows.length ? (
        <div className="admin-hotels__grid">
          {filteredRows.map((row) => {
            const saved = savedById.get(row.id);
            const values = effectiveValues(row, saved?.overrides);
            return (
              <article className={`admin-hotels__card${saved?.isHidden ? " is-hidden" : ""}`} key={row.id} data-testid={`admin-hotel-card-${row.id}`}>
                <div className="admin-hotels__card-top">
                  <span className={`admin-hotels__badge${saved?.isHidden ? " is-hidden" : ""}`}>{saved?.isHidden ? "Hidden" : "Public"}</span>
                  <span className="admin-hotels__kind">{row.hasVideo && row.hasDirectory ? "Two listings" : row.hasVideo ? "Agoda listing" : "Hotel directory"}</span>
                </div>
                <h3>{String(values.name ?? row.id)}</h3>
                <p>{[values.location, values.address].filter(Boolean).join(" · ") || "Location not listed"}</p>
                {values.nightlyPrice && <small>Nightly rate: {values.nightlyPrice}</small>}
                {saved?.updatedAt && <small>Last edited {new Date(saved.updatedAt).toLocaleDateString()}</small>}
                <div className="admin-hotels__card-actions">
                  <button className="admin-action" type="button" disabled={isSaving || saved?.isHidden} onClick={() => edit(row)}><Pencil size={15} />Edit</button>
                  {saved?.isHidden
                    ? <button className="admin-action" type="button" disabled={isSaving} onClick={() => restore.mutate({ hotelId: row.id }, { onSuccess: () => setStatusMessage("Hotel card restored to the public guide.") })}><RotateCcw size={15} />Restore</button>
                    : <button className="admin-action admin-hotels__delete" type="button" disabled={isSaving} onClick={() => deleteCard(row)}><Trash2 size={15} />Delete card</button>}
                </div>
              </article>
            );
          })}
        </div>
      ) : (
        <p className="admin-empty">{visibility === "hidden" ? "No hidden hotel cards match this search." : "No hotel cards match this search."}</p>
      )}
    </section>
  );
}
