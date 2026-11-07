import { createPortal } from 'react-dom';
import { useId, useLayoutEffect, useRef, useState, type FormEvent } from 'react';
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
  onSubmitSearch(value: string, firstSuggestion?: DirectorySearchSuggestion): void;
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
  onSubmitSearch,
  suggestions,
  placeholder,
  ariaLabel,
  testId,
  fieldClassName,
  buttonTestId,
}: DirectoryAutocompleteProps) {
  const [isOpen, setIsOpen] = useState(false);
  const [dropdownPosition, setDropdownPosition] = useState<{ top: number; left: number; width: number; maxHeight: number } | null>(null);
  const formRef = useRef<HTMLFormElement>(null);
  const suggestionsRef = useRef<HTMLDivElement>(null);
  const listboxId = useId();
  const visibleSuggestions = value.trim() ? suggestions.slice(0, 6) : [];

  useLayoutEffect(() => {
    if (!isOpen || visibleSuggestions.length === 0 || typeof window === 'undefined') {
      setDropdownPosition(null);
      return;
    }

    const updatePosition = () => {
      const bounds = formRef.current?.getBoundingClientRect();
      if (!bounds) return;
      const width = Math.min(bounds.width, window.innerWidth - 16);
      setDropdownPosition({
        top: bounds.bottom + 6,
        left: Math.max(8, Math.min(bounds.left, window.innerWidth - width - 8)),
        width,
        maxHeight: Math.max(80, Math.min(360, window.innerHeight - bounds.bottom - 20)),
      });
    };

    updatePosition();
    window.addEventListener('resize', updatePosition);
    window.addEventListener('scroll', updatePosition, true);
    window.visualViewport?.addEventListener('resize', updatePosition);
    window.visualViewport?.addEventListener('scroll', updatePosition);
    return () => {
      window.removeEventListener('resize', updatePosition);
      window.removeEventListener('scroll', updatePosition, true);
      window.visualViewport?.removeEventListener('resize', updatePosition);
      window.visualViewport?.removeEventListener('scroll', updatePosition);
    };
  }, [isOpen, visibleSuggestions.length]);

  function submitSearch(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    onSubmitSearch(value.trim(), visibleSuggestions[0]);
    setIsOpen(false);
  }

  return (
    <form
      ref={formRef}
      className="directory-autocomplete"
      role="search"
      onSubmit={submitSearch}
      onBlur={(event) => {
        const nextTarget = event.relatedTarget as Node | null;
        if (
          !event.currentTarget.contains(nextTarget)
          && !suggestionsRef.current?.contains(nextTarget)
        ) {
          setIsOpen(false);
        }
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
      {isOpen && visibleSuggestions.length > 0 && dropdownPosition && typeof document !== 'undefined'
        ? createPortal(
          <div
            ref={suggestionsRef}
            className="directory-autocomplete__suggestions"
            id={listboxId}
            role="listbox"
            aria-label="Matching places"
            style={{
              top: dropdownPosition.top,
              left: dropdownPosition.left,
              width: dropdownPosition.width,
              maxHeight: dropdownPosition.maxHeight,
            }}
          >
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
          </div>,
          document.body,
        )
        : null}
    </form>
  );
}
