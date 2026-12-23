import { useEffect, useState } from "react";
import type { FormEvent, ReactNode } from "react";
import { ImagePlus, MoreVertical, Save, Trash2, X } from "lucide-react";
import type { AdminHotelCardOverride, HotelCardOverrideData } from "@workspace/api-client-react";
import "./HotelCardAdminControls.css";

export type HotelCardAdminActions = {
  create: (overrides: HotelCardOverrideData) => Promise<AdminHotelCardOverride>;
  save: (hotelId: string, overrides: HotelCardOverrideData) => Promise<void>;
  hide: (hotelId: string) => Promise<void>;
  uploadImage: (file: File) => Promise<string>;
};

type HotelCardEditorVariant = "directory" | "video";

type Props = {
  hotelId: string;
  canManage: boolean;
  data: HotelCardOverrideData;
  variant: HotelCardEditorVariant;
  actions: HotelCardAdminActions;
};

type EditorDraft = {
  name: string;
  location: string;
  address: string;
  description: string;
  imageUrl: string;
  imageAlt: string;
  imageCredit: string;
  imageSource: string;
  imageLicense: string;
  imageLicenseUrl: string;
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
  originalPriceAmount: string;
  tripSavingsAmount: string;
  couponAppliedAmount: string;
  originalPrice: string;
  discountPercent: string;
  tripSavings: string;
  couponApplied: string;
  nearby: string;
  soldOutText: string;
  bookingActivity: string;
  perks: string;
  promoLabels: string;
};

function toDraft(data: HotelCardOverrideData): EditorDraft {
  return {
    name: data.name ?? "",
    location: data.location ?? "",
    address: data.address ?? "",
    description: data.description ?? "",
    imageUrl: data.imageUrl ?? "",
    imageAlt: data.imageAlt ?? "",
    imageCredit: data.imageCredit ?? "",
    imageSource: data.imageSource ?? "",
    imageLicense: data.imageLicense ?? "",
    imageLicenseUrl: data.imageLicenseUrl ?? "",
    nightlyPrice: data.nightlyPrice ?? "",
    snapshotPriceAmount: data.snapshotPriceAmount == null ? "" : String(data.snapshotPriceAmount),
    snapshotCurrency: data.snapshotCurrency ?? "",
    stars: data.stars ?? "",
    starClass: data.starClass ?? "",
    propertyType: data.propertyType ?? "",
    transit: data.transit ?? "",
    website: data.website ?? "",
    bookingUrl: data.bookingUrl ?? "",
    offerPriceInr: data.offerPriceInr == null ? "" : String(data.offerPriceInr),
    originalPriceAmount: data.originalPriceAmount == null ? "" : String(data.originalPriceAmount),
    tripSavingsAmount: data.tripSavingsAmount == null ? "" : String(data.tripSavingsAmount),
    couponAppliedAmount: data.couponAppliedAmount == null ? "" : String(data.couponAppliedAmount),
    originalPrice: data.originalPrice ?? "",
    discountPercent: data.discountPercent ?? "",
    tripSavings: data.tripSavings ?? "",
    couponApplied: data.couponApplied ?? "",
    nearby: data.nearby?.join("\n") ?? "",
    soldOutText: data.soldOutText ?? "",
    bookingActivity: data.bookingActivity ?? "",
    perks: data.perks?.join("\n") ?? "",
    promoLabels: data.promoLabels?.join("\n") ?? "",
  };
}

function lines(value: string) {
  return value.split(/\r?\n/).map((item) => item.trim()).filter(Boolean);
}

function changedString(
  updates: HotelCardOverrideData,
  key: "name" | "location" | "address" | "description" | "imageAlt" | "imageCredit" | "imageSource" | "imageLicense" | "imageLicenseUrl" | "nightlyPrice" | "snapshotCurrency" | "stars" | "starClass" | "propertyType" | "transit" | "website" | "bookingUrl" | "originalPrice" | "discountPercent" | "tripSavings" | "couponApplied" | "soldOutText" | "bookingActivity",
  next: string,
  current: string | null | undefined,
) {
  if (next !== (current ?? "")) updates[key] = next;
}

export function HotelCardAdminControls({ hotelId, canManage, data, variant, actions }: Props) {
  const [menuOpen, setMenuOpen] = useState(false);
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState<EditorDraft>(() => toDraft(data));
  const [previewUrl, setPreviewUrl] = useState("");
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");

  useEffect(() => () => {
    if (previewUrl.startsWith("blob:")) URL.revokeObjectURL(previewUrl);
  }, [previewUrl]);

  if (!canManage) return null;

  const startEditing = () => {
    setDraft(toDraft(data));
    setNotice("");
    setMenuOpen(false);
    setEditing(true);
  };

  const updateDraft = <K extends keyof EditorDraft>(key: K, value: EditorDraft[K]) => {
    setDraft((current) => ({ ...current, [key]: value }));
    setNotice("");
  };

  const uploadImage = async (file?: File) => {
    if (!file) return;
    setBusy(true);
    setNotice("");
    try {
      const imageUrl = await actions.uploadImage(file);
      setDraft((current) => ({ ...current, imageUrl }));
      setPreviewUrl(URL.createObjectURL(file));
      setNotice("Photo uploaded. Save & publish to show it on the public card.");
    } catch (error) {
      setNotice(error instanceof Error ? error.message : "The photo could not be uploaded.");
    } finally {
      setBusy(false);
    }
  };

  const makeUpdates = (initial: EditorDraft): HotelCardOverrideData => {
    const updates: HotelCardOverrideData = {};
    changedString(updates, "name", draft.name.trim(), data.name);
    changedString(updates, "location", draft.location.trim(), data.location);
    changedString(updates, "description", draft.description.trim(), data.description);
    changedString(updates, "imageAlt", draft.imageAlt.trim(), data.imageAlt);
    changedString(updates, "imageCredit", draft.imageCredit.trim(), data.imageCredit);
    changedString(updates, "imageSource", draft.imageSource.trim(), data.imageSource);
    changedString(updates, "imageLicense", draft.imageLicense.trim(), data.imageLicense);
    changedString(updates, "imageLicenseUrl", draft.imageLicenseUrl.trim(), data.imageLicenseUrl);
    changedString(updates, "transit", draft.transit.trim(), data.transit);
    changedString(updates, "bookingUrl", draft.bookingUrl.trim(), data.bookingUrl);

    if (variant === "directory") {
      changedString(updates, "address", draft.address.trim(), data.address);
      changedString(updates, "nightlyPrice", draft.nightlyPrice.trim(), data.nightlyPrice);
      const nextSnapshotCurrency = draft.snapshotCurrency.trim().toUpperCase();
      if (nextSnapshotCurrency !== (data.snapshotCurrency ?? "")) {
        updates.snapshotCurrency = nextSnapshotCurrency || null;
      }
      changedString(updates, "stars", draft.stars.trim(), data.stars);
      changedString(updates, "propertyType", draft.propertyType.trim(), data.propertyType);
      changedString(updates, "website", draft.website.trim(), data.website);
      if (draft.snapshotPriceAmount !== (data.snapshotPriceAmount == null ? "" : String(data.snapshotPriceAmount))) {
        updates.snapshotPriceAmount = draft.snapshotPriceAmount.trim() ? Number(draft.snapshotPriceAmount) : null;
      }
    } else {
      changedString(updates, "starClass", draft.starClass.trim(), data.starClass);
      if (draft.offerPriceInr !== (data.offerPriceInr == null ? "" : String(data.offerPriceInr))) {
        updates.offerPriceInr = draft.offerPriceInr.trim() ? Number(draft.offerPriceInr) : null;
      }
      for (const [key, draftValue, currentValue] of [
        ["originalPriceAmount", draft.originalPriceAmount, data.originalPriceAmount],
        ["tripSavingsAmount", draft.tripSavingsAmount, data.tripSavingsAmount],
        ["couponAppliedAmount", draft.couponAppliedAmount, data.couponAppliedAmount],
      ] as const) {
        if (draftValue !== (currentValue == null ? "" : String(currentValue))) {
          updates[key] = draftValue.trim() ? Number(draftValue) : null;
        }
      }
      changedString(updates, "originalPrice", draft.originalPrice.trim(), data.originalPrice);
      changedString(updates, "discountPercent", draft.discountPercent.trim(), data.discountPercent);
      changedString(updates, "tripSavings", draft.tripSavings.trim(), data.tripSavings);
      changedString(updates, "couponApplied", draft.couponApplied.trim(), data.couponApplied);
      changedString(updates, "soldOutText", draft.soldOutText.trim(), data.soldOutText);
      changedString(updates, "bookingActivity", draft.bookingActivity.trim(), data.bookingActivity);
      const nextNearby = lines(draft.nearby);
      const originalNearby = data.nearby ?? [];
      if (JSON.stringify(nextNearby) !== JSON.stringify(originalNearby)) updates.nearby = nextNearby;
      const nextPerks = lines(draft.perks);
      const originalPerks = data.perks ?? [];
      if (JSON.stringify(nextPerks) !== JSON.stringify(originalPerks)) updates.perks = nextPerks;
      const nextPromos = lines(draft.promoLabels);
      const originalPromos = data.promoLabels ?? [];
      if (JSON.stringify(nextPromos) !== JSON.stringify(originalPromos)) updates.promoLabels = nextPromos;
    }

    if (draft.imageUrl && draft.imageUrl !== initial.imageUrl) {
      updates.imageUrl = draft.imageUrl;
      updates.imageCredit = draft.imageCredit.trim();
      updates.imageSource = draft.imageSource.trim();
      updates.imageLicense = draft.imageLicense.trim();
      updates.imageLicenseUrl = draft.imageLicenseUrl.trim();
    }
    return updates;
  };

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!draft.name.trim()) {
      setNotice("Hotel name cannot be blank.");
      return;
    }
    if (variant === "directory" && draft.snapshotCurrency.trim() && !/^[A-Za-z]{3}$/.test(draft.snapshotCurrency.trim())) {
      setNotice("Use a three-letter currency code, such as THB or USD.");
      return;
    }
    const updates = makeUpdates(toDraft(data));
    if (!Object.keys(updates).length) {
      setEditing(false);
      return;
    }
    setBusy(true);
    setNotice("");
    try {
      await actions.save(hotelId, updates);
      setEditing(false);
      setPreviewUrl("");
    } catch (error) {
      setNotice(error instanceof Error ? error.message : "Hotel card changes could not be saved.");
    } finally {
      setBusy(false);
    }
  };

  const deleteCard = async () => {
    setMenuOpen(false);
    const hotelName = data.name?.trim() || "this hotel";
    if (!window.confirm(`Remove ${hotelName} from the public Hotels page?`)) return;
    setBusy(true);
    setNotice("");
    try {
      await actions.hide(hotelId);
    } catch (error) {
      setNotice(error instanceof Error ? error.message : "The hotel card could not be removed.");
      setBusy(false);
    }
  };

  const field = (label: string, key: keyof EditorDraft, multiline = false): ReactNode => (
    <label className="hotel-card-admin-editor__field" key={key}>
      <span>{label}</span>
      {multiline
        ? <textarea value={draft[key] as string} onChange={(event) => updateDraft(key, event.target.value)} rows={3} />
        : <input value={draft[key] as string} onChange={(event) => updateDraft(key, event.target.value)} />}
    </label>
  );

  return (
    <>
      <div className="hotel-card-admin-menu-anchor">
        <button
          type="button"
          className="hotel-card-admin-menu-button"
          aria-label={`Hotel card actions for ${data.name ?? "hotel"}`}
          aria-haspopup="menu"
          aria-expanded={menuOpen}
          onClick={() => setMenuOpen((open) => !open)}
          disabled={busy}
        >
          <MoreVertical size={20} aria-hidden="true" />
        </button>
        {menuOpen && <div className="hotel-card-admin-menu" role="menu">
          <button type="button" role="menuitem" onClick={startEditing}><ImagePlus size={15} />Edit</button>
          <button type="button" role="menuitem" className="is-danger" onClick={deleteCard}><Trash2 size={15} />Delete</button>
        </div>}
      </div>

      {editing && <div className="hotel-card-admin-editor-backdrop">
        <form className="hotel-card-admin-editor" onSubmit={submit} aria-label={`Edit ${data.name ?? "hotel"} card`}>
          <header className="hotel-card-admin-editor__header">
            <div>
              <span className="hotel-card-admin-editor__eyebrow">HOTEL CARD</span>
              <h3>Edit hotel</h3>
            </div>
            <button type="button" className="hotel-card-admin-editor__close" aria-label="Close hotel editor" onClick={() => setEditing(false)} disabled={busy}>
              <X size={18} />
            </button>
          </header>

          <div className="hotel-card-admin-editor__photo">
            {previewUrl || draft.imageUrl
              ? <img src={previewUrl || draft.imageUrl} alt={draft.imageAlt || `Photo of ${draft.name}`} />
              : <div className="hotel-card-admin-editor__photo-empty">No photo selected</div>}
            <label className="hotel-card-admin-editor__upload">
              <ImagePlus size={15} />
              {busy ? "Working…" : "Change photo"}
              <input
                type="file"
                accept="image/jpeg,image/png,image/webp"
                onChange={(event) => void uploadImage(event.currentTarget.files?.[0])}
                disabled={busy}
              />
            </label>
          </div>
          <p className="hotel-card-admin-editor__photo-note">
            Upload an exact hotel photo you have permission to use (JPEG, PNG or WebP; 700 × 450 px minimum; up to 15 MB). Keep required credits on the Photo Credits page.
          </p>

          <div className="hotel-card-admin-editor__fields">
            {field("Hotel name", "name")}
            {field("Location / area", "location")}
            {variant === "directory" && field("Address", "address")}
            {field("Description", "description", true)}
            {field("Photo alt text", "imageAlt")}
            {field("Photo credit", "imageCredit")}
            {field("Photo source URL", "imageSource")}
            {field("Photo license", "imageLicense")}
            {field("Photo license URL", "imageLicenseUrl")}
            {field("Transit details", "transit")}
            {variant === "directory" ? <>
              {field("Nightly price text", "nightlyPrice")}
              <label className="hotel-card-admin-editor__field">
                <span>Snapshot price amount</span>
                <input type="number" min="0" step="any" value={draft.snapshotPriceAmount} onChange={(event) => updateDraft("snapshotPriceAmount", event.target.value)} />
              </label>
              {field("Snapshot currency", "snapshotCurrency")}
              {field("Stars", "stars")}
              {field("Property type", "propertyType")}
              {field("Website URL", "website")}
              {field("Booking URL (Agoda)", "bookingUrl")}
            </> : <>
              {field("Star class", "starClass")}
              <label className="hotel-card-admin-editor__field">
                <span>Offer price (INR)</span>
                <input type="number" min="0" step="any" value={draft.offerPriceInr} onChange={(event) => updateDraft("offerPriceInr", event.target.value)} />
              </label>
              <label className="hotel-card-admin-editor__field">
                <span>Original price (INR)</span>
                <input type="number" min="0" step="any" value={draft.originalPriceAmount} onChange={(event) => updateDraft("originalPriceAmount", event.target.value)} />
              </label>
              {field("Original price label", "originalPrice")}
              {field("Discount text", "discountPercent")}
              <label className="hotel-card-admin-editor__field">
                <span>Trip savings (INR)</span>
                <input type="number" min="0" step="any" value={draft.tripSavingsAmount} onChange={(event) => updateDraft("tripSavingsAmount", event.target.value)} />
              </label>
              {field("Trip savings label", "tripSavings")}
              <label className="hotel-card-admin-editor__field">
                <span>Coupon discount (INR)</span>
                <input type="number" min="0" step="any" value={draft.couponAppliedAmount} onChange={(event) => updateDraft("couponAppliedAmount", event.target.value)} />
              </label>
              {field("Coupon label", "couponApplied")}
              {field("Nearby places (one per line)", "nearby", true)}
              {field("Booking activity", "bookingActivity")}
              {field("Availability / sold out text", "soldOutText")}
              {field("Booking URL (Agoda)", "bookingUrl")}
              {field("Perks (one per line)", "perks", true)}
              {field("Promotion labels (one per line)", "promoLabels", true)}
            </>}
          </div>

          {notice && <p className="hotel-card-admin-editor__notice" role="status">{notice}</p>}
          <footer className="hotel-card-admin-editor__actions">
            <button type="button" className="hotel-card-admin-editor__cancel" onClick={() => setEditing(false)} disabled={busy}>Cancel</button>
            <button type="submit" className="hotel-card-admin-editor__save" disabled={busy}>
              <Save size={15} />{busy ? "Saving…" : "Save & publish"}
            </button>
          </footer>
        </form>
      </div>}
    </>
  );
}
