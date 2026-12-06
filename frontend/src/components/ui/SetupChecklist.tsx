import { Check } from 'lucide-react';
import { useId, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';

export type SetupChecklistItem = {
  key: string;
  title: ReactNode;
  description?: ReactNode;
  done: boolean;
  /** The link that completes (or revisits) the item. */
  action?: { label: string; to: string };
};

/** A card that shows how far a setup has come: progress, then each step with its state and a link to do it. */
export function SetupChecklist({
  title,
  items,
}: {
  title: ReactNode;
  items: SetupChecklistItem[];
}) {
  const { t } = useTranslation('ui');
  const titleId = useId();
  const done = items.filter((item) => item.done).length;
  return (
    <section className="tb-checklist" aria-labelledby={titleId}>
      <header className="tb-checklist-header">
        <h2 className="tb-card-title" id={titleId}>
          {title}
        </h2>
        <span className="tb-checklist-progress">
          {t('ui:checklist_progress', { done, total: items.length })}
        </span>
      </header>
      <div
        className="tb-checklist-track"
        role="progressbar"
        aria-labelledby={titleId}
        aria-valuemin={0}
        aria-valuemax={items.length}
        aria-valuenow={done}
        aria-valuetext={t('ui:checklist_progress', { done, total: items.length })}
      >
        <span style={{ inlineSize: items.length ? (done / items.length) * 100 + '%' : '0%' }} />
      </div>
      <ol className="tb-checklist-items">
        {items.map((item) => (
          <li key={item.key} data-state={item.done ? 'done' : 'todo'}>
            <span className="tb-checklist-mark" aria-hidden="true">
              {item.done ? <Check size={14} /> : null}
            </span>
            <div className="tb-checklist-copy">
              <p className="tb-checklist-item-title">
                {item.title}
                <span className="sr-only">
                  {' '}
                  {item.done ? t('ui:checklist_done') : t('ui:checklist_todo')}
                </span>
              </p>
              {item.description ? <p>{item.description}</p> : null}
            </div>
            {item.action ? (
              <Link className="tb-checklist-action" to={item.action.to}>
                {item.action.label}
              </Link>
            ) : null}
          </li>
        ))}
      </ol>
    </section>
  );
}
