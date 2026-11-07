import { useId, useState, type FormEvent } from 'react';
import { Search, X } from 'lucide-react';

export type DirectorySearchSuggestion = {
  id: string;
  name: string;
  detail?: string;
  category?: string;
};

type DirectoryAutocompleteProps = {
  value: string;
  onChange(value: string): void;
  onSelect(suggestion: DirectorySearchSuggestion): void;
  suggestions: DirectorySearchSuggestion[];
  placeholder: string;
  ariaLabel: string;
  testId: string;
  fieldClassName: string;
  buttonTestId: string;
};

export function DirectoryAutocomplete({
  value,
  onChange,
  onSelect,
  suggestions,
  placeholder,
  ariaLabel,
  testId,
  fieldClassName,
  buttonTestId,
}: DirectoryAutocompleteProps) {
  const [isOpen, setIsOpen] = useState(false);
  const listboxId = useId();
  const visibleSuggestions = value.trim() ? suggestions.slice(0, 6) : [];

  function submitSearch(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const firstSuggestion = visibleSuggestions[0];
    if (firstSuggestion) onSelect(firstSuggestion);
    setIsOpen(false);
  }

  return (
    <form
      className="directory-autocomplete"
      role="search"
      onSubmit={submitSearch}
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setIsOpen(false);
      }}
    >
      <div className={fieldClassName}>
        <Search size={18} aria-hidden="true" />
        <input
          type="search"
          role="combobox"
          value={value}
          onChange={(event) => {
            onChange(event.target.value);
            setIsOpen(true);
          }}
          onFocus={() => setIsOpen(true)}
          onKeyDown={(event) => {
            if (event.key === 'Escape') setIsOpen(false);
          }}
          placeholder={placeholder}
          aria-label={ariaLabel}
          aria-autocomplete="list"
          aria-expanded={isOpen && visibleSuggestions.length > 0}
          aria-controls={listboxId}
          data-testid={testId}
        />
        {value && (
          <button type="button" aria-label="Clear search" onClick={() => { onChange(''); setIsOpen(true); }}>
            <X size={15} />
          </button>
        )}
        <button
          className="directory-autocomplete__submit"
          type="submit"
          aria-label="Search listings"
          data-testid={buttonTestId}
        >
          Search
        </button>
      </div>
      {isOpen && visibleSuggestions.length > 0 && (
        <div className="directory-autocomplete__suggestions" id={listboxId} role="listbox" aria-label="Matching places">
          {visibleSuggestions.map((suggestion) => (
            <button
              key={suggestion.id}
              type="button"
              role="option"
              aria-selected="false"
              className="directory-autocomplete__option"
              onMouseDown={(event) => event.preventDefault()}
              onClick={() => {
                onSelect(suggestion);
                setIsOpen(false);
              }}
            >
              <span className="directory-autocomplete__option-name">{suggestion.name}</span>
              <span className="directory-autocomplete__option-meta">
                {[suggestion.category, suggestion.detail].filter(Boolean).join(' · ')}
              </span>
            </button>
          ))}
        </div>
      )}
    </form>
  );
}
