import { useId, useMemo, useRef, useState, type KeyboardEvent } from 'react';
import { Check, ChevronDown, Search } from 'lucide-react';
import type { WorkspaceSelectOption } from './WorkspaceSelect';
import './WorkspaceSelect.css';

function normalize(value: string) {
  return value.toLocaleLowerCase().normalize('NFD').replace(/\p{M}/gu, '').replace(/đ/g, 'd');
}

/**
 * One searchable single-choice field: the closed field shows the selected option, and typing filters the list.
 * It replaces the stacked "search box above a select" for long option lists.
 */
export function WorkspaceCombobox({
  label,
  value,
  options,
  onChange,
  placeholder,
  noMatchLabel,
  className,
  onSearch,
}: {
  label: string;
  value: string;
  options: readonly WorkspaceSelectOption[];
  onChange: (value: string) => void;
  placeholder?: string;
  noMatchLabel?: string;
  className?: string;
  /** Server-side search: called with the typed text (and '' on close); the options are then shown as given. */
  onSearch?: (term: string) => void;
}) {
  const listId = useId();
  const input = useRef<HTMLInputElement>(null);
  const [open, setOpen] = useState(false);
  const [term, setTerm] = useState('');
  const [active, setActive] = useState(0);
  const selected = options.find((option) => option.value === value);
  const visible = useMemo(() => {
    const needle = normalize(term.trim());
    return needle && !onSearch
      ? options.filter((option) => normalize(option.label).includes(needle))
      : options;
  }, [options, term, onSearch]);

  function choose(option: WorkspaceSelectOption | undefined) {
    setOpen(false);
    setTerm('');
    onSearch?.('');
    if (option && !option.disabled && option.value !== value) onChange(option.value);
  }

  function handleKey(event: KeyboardEvent<HTMLInputElement>) {
    if (event.nativeEvent.isComposing) return;
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault();
      if (!open) {
        setOpen(true);
        return;
      }
      const step = event.key === 'ArrowDown' ? 1 : -1;
      setActive((index) => Math.min(visible.length - 1, Math.max(0, index + step)));
    } else if (event.key === 'Enter') {
      if (open) {
        event.preventDefault();
        choose(visible[active]);
      }
    } else if (event.key === 'Escape' && open) {
      event.preventDefault();
      event.stopPropagation();
      setOpen(false);
      setTerm('');
      onSearch?.('');
    }
  }

  const activeId = open && visible[active] ? `${listId}-${active}` : undefined;
  return (
    <span className={className ? `workspace-combobox ${className}` : 'workspace-combobox'}>
      <span className="workspace-combobox-field">
        <Search size={16} aria-hidden="true" />
        <input
          ref={input}
          type="text"
          role="combobox"
          aria-label={label}
          aria-expanded={open}
          aria-controls={open ? listId : undefined}
          aria-activedescendant={activeId}
          aria-autocomplete="list"
          autoComplete="off"
          value={open ? term : (selected?.label ?? '')}
          placeholder={open ? (selected?.label ?? placeholder ?? label) : placeholder}
          onFocus={() => {
            setActive(
              Math.max(
                0,
                options.findIndex((option) => option.value === value),
              ),
            );
            setOpen(true);
          }}
          onBlur={() => {
            setOpen(false);
            setTerm('');
            onSearch?.('');
          }}
          onChange={(event) => {
            setTerm(event.target.value);
            onSearch?.(event.target.value);
            setActive(0);
            setOpen(true);
          }}
          onKeyDown={handleKey}
        />
        <ChevronDown size={17} aria-hidden="true" />
      </span>
      {open ? (
        <ul className="workspace-combobox-list" id={listId} role="listbox" aria-label={label}>
          {visible.map((option, index) => (
            <li
              key={option.value}
              id={`${listId}-${index}`}
              role="option"
              className="workspace-select-option"
              aria-selected={option.value === value}
              data-active={index === active || undefined}
              onMouseDown={(event) => event.preventDefault()}
              onClick={() => choose(option)}
            >
              <span>{option.label}</span>
              {option.value === value ? <Check size={17} aria-hidden="true" /> : null}
            </li>
          ))}
          {visible.length === 0 && noMatchLabel ? (
            <li className="workspace-combobox-empty" role="presentation">
              {noMatchLabel}
            </li>
          ) : null}
        </ul>
      ) : null}
    </span>
  );
}
