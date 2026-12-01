import './admin-ui.css';
import { Search, X } from 'lucide-react';
import { useEffect, useId, useRef, useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';

export type FilterChip = { key: string; label: string; onRemove: () => void };

/**
 * Search plus filter slots. The search value is applied while typing, after a short pause,
 * so there is no Search button to press. Active filters appear as removable chips.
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
  const { t } = useTranslation('admin-ui');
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

  const searchLabel = search?.label ?? t('admin-ui:filter_search');
  return (
    <div className="adm-filter-bar">
      <div className="adm-filter-row">
        {search ? (
          <div className="adm-filter-search">
            <label className="sr-only" htmlFor={inputId}>
              {searchLabel}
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
        <ul className="adm-filter-chips" aria-label={t('admin-ui:filter_active')}>
          {chips.map((chip) => (
            <li key={chip.key}>
              <span>{chip.label}</span>
              <button
                type="button"
                aria-label={t('admin-ui:filter_remove', { label: chip.label })}
                onClick={chip.onRemove}
              >
                <X size={14} aria-hidden="true" />
              </button>
            </li>
          ))}
          {onClearAll ? (
            <li>
              <button type="button" className="adm-filter-clear" onClick={onClearAll}>
                {t('admin-ui:filter_clearAll')}
              </button>
            </li>
          ) : null}
        </ul>
      ) : null}
    </div>
  );
}
