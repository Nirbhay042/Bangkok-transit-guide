import { useEffect, useState } from "react";
import type { FormEvent, ReactNode } from "react";
import { ImagePlus, Plus, X } from "lucide-react";
import type { HotelCardOverrideData } from "@workspace/api-client-react";
import type { HotelCardAdminActions } from "./HotelCardAdminControls";

type Props = {
  actions: HotelCardAdminActions;
  onClose: () => void;
  onCreated: (hotel: { hotelId: string; name: string }) => void;
};

type Draft = {
  name: string;
  location: string;
  address: string;
  description: string;
  imageAlt: string;
  imageCredit: string;
  imageSource: string;
  imageLicense: string;
  imageLicenseUrl: string;
  starClass: string;
  stars: string;
  propertyType: string;
  transit: string;
  nearby: string;
  nightlyPrice: string;
  snapshotPriceAmount: string;
  snapshotCurrency: string;
  offerPriceInr: string;
  originalPriceAmount: string;
  originalPrice: string;
  discountPercent: string;
  tripSavingsAmount: string;
  tripSavings: string;
  couponAppliedAmount: string;
  couponApplied: string;
  perks: string;
  promoLabels: string;
  bookingActivity: string;
  soldOutText: string;
  bookingUrl: string;
  website: string;
};

const emptyDraft: Draft = {
  name: "",
  location: "",
  address: "",
  description: "",
  imageAlt: "",
  imageCredit: "",
  imageSource: "",
  imageLicense: "",
  imageLicenseUrl: "",
  starClass: "",
  stars: "",
  propertyType: "",
  transit: "",
  nearby: "",
  nightlyPrice: "",
  snapshotPriceAmount: "",
  snapshotCurrency: "",
  offerPriceInr: "",
  originalPriceAmount: "",
  originalPrice: "",
  discountPercent: "",
  tripSavingsAmount: "",
  tripSavings: "",
  couponAppliedAmount: "",
  couponApplied: "",
  perks: "",
  promoLabels: "",
  bookingActivity: "",
  soldOutText: "",
  bookingUrl: "",
  website: "",
};

function lines(value: string) {
  return value.split(/\r?\n/).map((item) => item.trim()).filter(Boolean);
}

function buildOverrides(draft: Draft, imageUrl: string): HotelCardOverrideData {
  const overrides: HotelCardOverrideData = {
    name: draft.name.trim(),
    location: draft.location.trim(),
    imageUrl,
    imageAlt: draft.imageAlt.trim() || `Photo of ${draft.name.trim()}`,
  };
  const textFields = [
    "address",
    "description",
    "imageCredit",
    "imageSource",
    "imageLicense",
    "imageLicenseUrl",
    "starClass",
    "stars",
    "propertyType",
    "transit",
    "nightlyPrice",
    "snapshotCurrency",
    "originalPrice",
    "discountPercent",
    "tripSavings",
    "couponApplied",
    "bookingActivity",
    "soldOutText",
    "bookingUrl",
    "website",
  ] as const;
  for (const key of textFields) {
    const value = draft[key].trim();
    if (value) overrides[key] = key === "snapshotCurrency" ? value.toUpperCase() : value;
  }

  const numberFields = [
    ["snapshotPriceAmount", draft.snapshotPriceAmount],
    ["offerPriceInr", draft.offerPriceInr],
    ["originalPriceAmount", draft.originalPriceAmount],
    ["tripSavingsAmount", draft.tripSavingsAmount],
    ["couponAppliedAmount", draft.couponAppliedAmount],
  ] as const;
  for (const [key, raw] of numberFields) {
    if (!raw.trim()) continue;
    const number = Number(raw);
    if (Number.isFinite(number) && number >= 0) overrides[key] = number;
  }

  for (const [key, value] of [
    ["nearby", draft.nearby],
    ["perks", draft.perks],
    ["promoLabels", draft.promoLabels],
  ] as const) {
    const entries = lines(value);
    if (entries.length) overrides[key] = entries;
  }
  return overrides;
}

export function HotelCardCreateDialog({ actions, onClose, onCreated }: Props) {
  const [draft, setDraft] = useState<Draft>(emptyDraft);
  const [imageUrl, setImageUrl] = useState("");
  const [previewUrl, setPreviewUrl] = useState("");
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");

  useEffect(() => () => {
    if (previewUrl.startsWith("blob:")) URL.revokeObjectURL(previewUrl);
  }, [previewUrl]);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape" && !busy) onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [busy, onClose]);

  const update = <K extends keyof Draft>(key: K, value: Draft[K]) => {
    setDraft((current) => ({ ...current, [key]: value }));
    setNotice("");
  };

  const uploadImage = async (file?: File) => {
    if (!file) return;
    setBusy(true);
    setNotice("");
    try {
      const uploadedUrl = await actions.uploadImage(file);
      setImageUrl(uploadedUrl);
      setPreviewUrl(URL.createObjectURL(file));
      setNotice("Photo uploaded. Complete the details, then create the hotel card.");
    } catch (error) {
      setNotice(error instanceof Error ? error.message : "The photo could not be uploaded.");
    } finally {
      setBusy(false);
    }
  };

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!draft.name.trim() || !draft.location.trim()) {
      setNotice("Enter the hotel name and location.");
      return;
    }
    if (!imageUrl) {
      setNotice("Upload a hotel photo before creating the card.");
      return;
    }
    if (draft.snapshotCurrency.trim() && !/^[A-Za-z]{3}$/.test(draft.snapshotCurrency.trim())) {
      setNotice("Use a three-letter currency code, such as THB or INR.");
      return;
    }
    setBusy(true);
    setNotice("");
    try {
      const created = await actions.create(buildOverrides(draft, imageUrl));
      onCreated({ hotelId: created.hotelId, name: draft.name.trim() });
    } catch (error) {
      setNotice(error instanceof Error ? error.message : "The hotel card could not be created.");
    } finally {
      setBusy(false);
    }
  };

  const field = (label: string, key: keyof Draft, multiline = false, type = "text"): ReactNode => (
    <label className="hotel-card-admin-editor__field" key={key}>
      <span>{label}</span>
      {multiline
        ? <textarea value={draft[key]} onChange={(event) => update(key, event.target.value)} rows={3} />
        : <input type={type} min={type === "number" ? "0" : undefined} step={type === "number" ? "any" : undefined} value={draft[key]} onChange={(event) => update(key, event.target.value)} />}
    </label>
  );

  const section = (label: string) => <h4 className="hotel-card-create-dialog__section" key={label}>{label}</h4>;

  return (
    <div className="hotel-card-create-backdrop">
      <form
        className="hotel-card-create-dialog hotel-card-admin-editor"
        onSubmit={submit}
        aria-label="Create hotel card"
        role="dialog"
        aria-modal="true"
      >
        <header className="hotel-card-admin-editor__header">
          <div>
            <span className="hotel-card-admin-editor__eyebrow">HOTEL DIRECTORY</span>
            <h3>Create hotel card</h3>
          </div>
          <button type="button" className="hotel-card-admin-editor__close" aria-label="Close create hotel form" onClick={onClose} disabled={busy}>
            <X size={18} />
          </button>
        </header>

        <div className="hotel-card-admin-editor__photo">
          {previewUrl
            ? <img src={previewUrl} alt={draft.imageAlt || `Photo of ${draft.name || "hotel"}`} />
            : <div className="hotel-card-admin-editor__photo-empty">Upload a hotel photo</div>}
          <label className="hotel-card-admin-editor__upload">
            <ImagePlus size={15} />
            {busy ? "Working…" : "Add photo"}
            <input
              type="file"
              accept="image/jpeg,image/png,image/webp"
              onChange={(event) => void uploadImage(event.currentTarget.files?.[0])}
              disabled={busy}
            />
          </label>
        </div>
        <p className="hotel-card-admin-editor__photo-note">
          Use a hotel photo you own or have permission to publish. JPEG, PNG or WebP; at least 700 × 450 px; up to 15 MB. Add required credit and license details below.
        </p>

        <div className="hotel-card-admin-editor__fields">
          {section("Hotel details")}
          {field("Hotel name (required)", "name")}
          {field("Location / area (required)", "location")}
          {field("Full address", "address")}
          {field("Description", "description", true)}
          {field("Photo alt text", "imageAlt")}
          {field("Star class shown on card", "starClass")}
          {field("Guest stars / rating", "stars")}
          {field("Property type", "propertyType")}
          {field("Nearby places (one per line)", "nearby", true)}
          {field("Transit details", "transit", true)}

          {section("Photo credits")}
          {field("Photo credit", "imageCredit")}
          {field("Photo source URL", "imageSource")}
          {field("Photo license", "imageLicense")}
          {field("Photo license URL", "imageLicenseUrl")}

          {section("Price and offers")}
          {field("Nightly price text", "nightlyPrice")}
          {field("Snapshot price amount", "snapshotPriceAmount", false, "number")}
          {field("Snapshot currency", "snapshotCurrency")}
          {field("Offer price (INR)", "offerPriceInr", false, "number")}
          {field("Original price amount (INR)", "originalPriceAmount", false, "number")}
          {field("Original price label", "originalPrice")}
          {field("Discount text", "discountPercent")}
          {field("Trip savings amount (INR)", "tripSavingsAmount", false, "number")}
          {field("Trip savings label", "tripSavings")}
          {field("Coupon amount (INR)", "couponAppliedAmount", false, "number")}
          {field("Coupon label", "couponApplied")}

          {section("Booking and card labels")}
          {field("Booking URL (Agoda)", "bookingUrl")}
          {field("Hotel website", "website")}
          {field("Perks (one per line)", "perks", true)}
          {field("Promotion labels (one per line)", "promoLabels", true)}
          {field("Booking activity", "bookingActivity")}
          {field("Availability / sold out text", "soldOutText")}
        </div>

        <p className="hotel-card-create-dialog__price-note">
          Enter verified details and prices only. Leave anything unknown blank; the form will not estimate missing rates.
        </p>
        {notice && <p className="hotel-card-admin-editor__notice" role="status">{notice}</p>}
        <footer className="hotel-card-admin-editor__actions">
          <button type="button" className="hotel-card-admin-editor__cancel" onClick={onClose} disabled={busy}>Cancel</button>
          <button type="submit" className="hotel-card-admin-editor__save" disabled={busy}>
            <Plus size={15} />{busy ? "Creating…" : "Create"}
          </button>
        </footer>
      </form>
    </div>
  );
}
