import { useMemo, useState, type ComponentProps } from 'react';
import { Search } from 'lucide-react';
import { WorkspaceSelect } from './WorkspaceSelect';

type Props = ComponentProps<typeof WorkspaceSelect> & {
  searchLabel: string;
  /** Shown when the search matches nothing. */
  noMatchLabel?: string;
  /** The search field appears once there are more options than this. */
  threshold?: number;
};

function normalize(value: string) {
  return value.toLocaleLowerCase().normalize('NFD').replace(/\p{M}/gu, '').replace(/đ/g, 'd');
}

/** A WorkspaceSelect with a search field for long option lists; the selected option always stays listed. */
export function SearchableWorkspaceSelect({
  searchLabel,
  noMatchLabel,
  threshold = 8,
  options,
  value,
  className,
  ...select
}: Props) {
  const [term, setTerm] = useState('');
  const searchable = options.length > threshold;
  const visible = useMemo(() => {
    const needle = normalize(term.trim());
    if (!searchable || !needle) return options;
    return options.filter(
      (option) => option.value === value || normalize(option.label).includes(needle),
    );
  }, [options, searchable, term, value]);
  const matches = visible.filter((option) => option.value !== value).length;
  return (
    <div className="workspace-select-searchable">
      {searchable && (
        <label className="workspace-select-search">
          <Search size={16} aria-hidden />
          <span className="event-visually-hidden">{searchLabel}</span>
          <input
            type="search"
            value={term}
            placeholder={searchLabel}
            onChange={(event) => setTerm(event.target.value)}
          />
        </label>
      )}
      <WorkspaceSelect
        {...select}
        className={className}
        value={value}
        options={visible}
        onChange={(next) => {
          setTerm('');
          select.onChange(next);
        }}
      />
      {searchable && noMatchLabel && term.trim() && matches === 0 && (
        <span className="workspace-select-note" role="status">
          {noMatchLabel}
        </span>
      )}
    </div>
  );
}
