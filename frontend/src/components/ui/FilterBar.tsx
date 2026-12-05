import { Search, X } from 'lucide-react';
import { useEffect, useId, useRef, useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';

export type FilterChip = { key: string; label: string; onRemove: () => void };

/**
 * The filter card above a directory: a pill search applied while typing (after a short pause),
 * filter controls beside it, and active filters as removable chips.
 */
export function FilterBar({
  search,
  children,
  chips = [],
  onClearAll,
  debounceMs = 300,
}: {
  search?: {
    value: string;
    onChange: (value: string) => void;
    label?: string;
    placeholder?: string;
  };
  /** Filter controls, for example WorkspaceSelect fields. */
  children?: ReactNode;
  chips?: FilterChip[];
  onClearAll?: () => void;
  debounceMs?: number;
}) {
  const { t } = useTranslation('ui');
  const inputId = useId();
  const [draft, setDraft] = useState(search?.value ?? '');
  const applied = useRef(search?.value ?? '');
  const onChange = useRef(search?.onChange);
  onChange.current = search?.onChange;
  const external = search?.value;

  // Follow outside changes, such as "Clear all" resetting the query.
  useEffect(() => {
    if (external !== undefined && external !== applied.current) {
      applied.current = external;
      setDraft(external);
    }
  }, [external]);

  useEffect(() => {
    if (draft === applied.current) return;
    const timer = window.setTimeout(() => {
      applied.current = draft;
      onChange.current?.(draft);
    }, debounceMs);
    return () => window.clearTimeout(timer);
  }, [draft, debounceMs]);

  return (
    <div className="tb-filter-bar">
      <div className="tb-filter-row">
        {search ? (
          <div className="tb-filter-search">
            <label className="sr-only" htmlFor={inputId}>
              {search.label ?? t('ui:filter_search')}
            </label>
            <Search size={17} aria-hidden="true" />
            <input
              id={inputId}
              type="search"
              value={draft}
              placeholder={search.placeholder}
              autoComplete="off"
              onChange={(event) => setDraft(event.target.value)}
            />
          </div>
        ) : null}
        {children}
      </div>
      {chips.length > 0 ? (
        <ul className="tb-filter-chips" aria-label={t('ui:filter_active')}>
          {chips.map((chip) => (
            <li key={chip.key}>
              <span>{chip.label}</span>
              <button
                type="button"
                aria-label={t('ui:filter_remove', { label: chip.label })}
                onClick={chip.onRemove}
              >
                <X size={14} aria-hidden="true" />
              </button>
            </li>
          ))}
          {onClearAll ? (
            <li>
              <button type="button" className="tb-filter-clear" onClick={onClearAll}>
                {t('ui:filter_clearAll')}
              </button>
            </li>
          ) : null}
        </ul>
      ) : null}
    </div>
  );
}
