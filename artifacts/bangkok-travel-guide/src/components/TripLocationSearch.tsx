import { useEffect, useState } from "react";
import { MapPin, Search, X } from "lucide-react";
import {
  getSearchMapLocationsQueryKey,
  useSearchMapLocations,
} from "@workspace/api-client-react";
import type {
  SearchMapLocationsParams,
  TripPlannerLocation,
} from "@workspace/api-client-react";

type TripLocationSearchProps = {
  id: string;
  label: string;
  value: TripPlannerLocation | null;
  placeholder: string;
  onSelect: (location: TripPlannerLocation | null) => void;
  onRemove?: () => void;
  removeLabel?: string;
  required?: boolean;
};

const BANGKOK_CENTER = { latitude: 13.7563, longitude: 100.5018 };

function toPlannerLocation(location: {
  id: string;
  name: string;
  address: string;
  category: string;
  latitude: number;
  longitude: number;
}): TripPlannerLocation {
  return {
    id: location.id,
    name: location.name,
    address: location.address,
    category: location.category,
    latitude: location.latitude,
    longitude: location.longitude,
  };
}

export function TripLocationSearch({
  id,
  label,
  value,
  placeholder,
  onSelect,
  onRemove,
  removeLabel,
  required = false,
}: TripLocationSearchProps) {
  const [inputValue, setInputValue] = useState(value?.name ?? "");
  const [debouncedQuery, setDebouncedQuery] = useState("");
  const [isFocused, setIsFocused] = useState(false);

  useEffect(() => {
    if (value) setInputValue(value.name);
  }, [value?.id, value?.name]);

  useEffect(() => {
    const timer = window.setTimeout(() => setDebouncedQuery(inputValue.trim()), 300);
    return () => window.clearTimeout(timer);
  }, [inputValue]);

  const searchParams: SearchMapLocationsParams = {
    query: debouncedQuery.length >= 3 ? debouncedQuery : "Bangkok",
    scope: "bangkok",
    ...BANGKOK_CENTER,
    language: "en",
  };
  const search = useSearchMapLocations(searchParams, {
    query: {
      enabled: debouncedQuery.length >= 3 && isFocused,
      queryKey: getSearchMapLocationsQueryKey(searchParams),
      staleTime: 60_000,
      retry: 1,
    },
  });
  const showSuggestions = isFocused && inputValue.trim().length >= 3;

  function handleInput(nextValue: string) {
    setInputValue(nextValue);
    if (value) onSelect(null);
  }

  return (
    <div className="trip-location-field">
      <label htmlFor={id}>{label}{required && <span aria-hidden="true"> *</span>}</label>
      <div className="trip-location-input-wrap">
        <Search size={17} aria-hidden="true" />
        <input
          id={id}
          type="search"
          autoComplete="off"
          role="combobox"
          aria-autocomplete="list"
          aria-expanded={showSuggestions}
          aria-controls={`${id}-suggestions`}
          aria-required={required}
          placeholder={placeholder}
          value={inputValue}
          onFocus={() => setIsFocused(true)}
          onBlur={() => setIsFocused(false)}
          onChange={(event) => handleInput(event.target.value)}
          data-testid={`input-location-${id}`}
        />
        {onRemove && (
          <button
            type="button"
            className="trip-location-remove"
            onClick={onRemove}
            aria-label={removeLabel ?? "Remove destination"}
            data-testid={`button-remove-location-${id}`}
          >
            <X size={15} aria-hidden="true" />
          </button>
        )}
      </div>
      {value && (
        <p className="trip-location-confirmed" data-testid={`text-location-confirmed-${id}`}>
          <MapPin size={13} aria-hidden="true" /> <span translate="no">{value.address || value.category}</span>
        </p>
      )}
      {showSuggestions && (
        <div className="trip-location-suggestions" id={`${id}-suggestions`} role="listbox" aria-label={`${label} suggestions`}>
          {search.isLoading && <p className="trip-location-state">Searching Bangkok locations…</p>}
          {search.isError && <p className="trip-location-state trip-location-state--error">Location search is unavailable. Try again shortly.</p>}
          {!search.isLoading && !search.isError && search.data?.results.length === 0 && (
            <p className="trip-location-state">No Bangkok locations found. Try another name.</p>
          )}
          {search.data?.results.map((result) => (
            <button
              key={result.id}
              type="button"
              role="option"
              aria-selected={value?.id === result.id}
              className="trip-location-suggestion"
              onMouseDown={(event) => event.preventDefault()}
              onClick={() => {
                onSelect(toPlannerLocation(result));
                setInputValue(result.name);
                setIsFocused(false);
              }}
              data-testid={`option-location-${id}-${result.id.replace(/[^a-zA-Z0-9_-]/g, "-")}`}
            >
              <span className="trip-location-suggestion__pin"><MapPin size={15} aria-hidden="true" /></span>
              <span className="trip-location-suggestion__copy">
                <strong translate="no">{result.name}</strong>
                <small translate="no">{result.category} · {result.address}</small>
              </span>
            </button>
          ))}
        </div>
      )}
      <span className="trip-location-source">Bangkok place search · OpenStreetMap</span>
    </div>
  );
}
