import { useId, type ReactNode } from 'react';
import './platform.css';

export type PlatformTab = { id: string; label: string; count?: number };

/** A tab list with roving focus and a matching panel. The caller owns the selected id. */
export function PlatformTabs({
  label,
  tabs,
  value,
  onChange,
  children,
}: {
  label: string;
  tabs: PlatformTab[];
  value: string;
  onChange: (id: string) => void;
  children: ReactNode;
}) {
  const base = useId();
  const active = tabs.find((tab) => tab.id === value) ?? tabs[0];
  const idOf = (id: string, kind: string) => `${base}-${kind}-${id}`;
  return (
    <>
      <div className="platform-tabs" role="tablist" aria-label={label}>
        {tabs.map((tab, index) => (
          <button
            key={tab.id}
            type="button"
            role="tab"
            id={idOf(tab.id, 'tab')}
            aria-selected={tab.id === active.id}
            aria-controls={idOf(tab.id, 'panel')}
            tabIndex={tab.id === active.id ? 0 : -1}
            onClick={() => onChange(tab.id)}
            onKeyDown={(event) => {
              let next: PlatformTab | undefined;
              if (event.key === 'ArrowRight') next = tabs[(index + 1) % tabs.length];
              else if (event.key === 'ArrowLeft')
                next = tabs[(index + tabs.length - 1) % tabs.length];
              else if (event.key === 'Home') next = tabs[0];
              else if (event.key === 'End') next = tabs[tabs.length - 1];
              if (!next) return;
              event.preventDefault();
              onChange(next.id);
              document.getElementById(idOf(next.id, 'tab'))?.focus();
            }}
          >
            {tab.label}
            {tab.count !== undefined ? (
              <span className="platform-tab-count">{tab.count}</span>
            ) : null}
          </button>
        ))}
      </div>
      <div role="tabpanel" id={idOf(active.id, 'panel')} aria-labelledby={idOf(active.id, 'tab')}>
        {children}
      </div>
    </>
  );
}
