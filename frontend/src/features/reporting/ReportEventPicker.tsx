import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { isRequestCanceled } from '../../api/client';
import { WorkspaceCombobox } from '../../components/WorkspaceCombobox';

export type ReportEventItem = { id: string; title: string };

/**
 * A searchable event field for report filters. The options come from `load` (server-side search, debounced) and
 * the chosen event stays selectable while the list follows what is typed.
 */
export function ReportEventPicker({
  label,
  allLabel,
  placeholder,
  value,
  selectedTitle,
  load,
  onChange,
  onError,
  reloadKey,
  className,
}: {
  label: string;
  allLabel: string;
  placeholder: string;
  value: string;
  /** Title to show for the value before the list has loaded (for example from a deep link). */
  selectedTitle?: string;
  load: (term: string, signal: AbortSignal) => Promise<ReportEventItem[]>;
  onChange: (id: string, item?: ReportEventItem) => void;
  onError?: (failed: boolean) => void;
  /** Changing this reloads the list, for example when another filter narrows the choices. */
  reloadKey?: string;
  className?: string;
}) {
  const { t } = useTranslation();
  const [term, setTerm] = useState('');
  const [items, setItems] = useState<ReportEventItem[]>([]);
  const [chosen, setChosen] = useState<ReportEventItem>();
  const loadRef = useRef(load);
  loadRef.current = load;
  const errorRef = useRef(onError);
  errorRef.current = onError;

  useEffect(() => {
    const controller = new AbortController();
    const timer = window.setTimeout(
      () => {
        loadRef
          .current(term.trim(), controller.signal)
          .then((result) => {
            setItems(result);
            errorRef.current?.(false);
          })
          .catch((failure: unknown) => {
            if (!isRequestCanceled(failure) && !controller.signal.aborted) errorRef.current?.(true);
          });
      },
      term ? 250 : 0,
    );
    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [term, reloadKey]);

  const known = value
    ? (items.find((item) => item.id === value) ??
      (chosen?.id === value ? chosen : undefined) ?? { id: value, title: selectedTitle ?? '' })
    : undefined;
  const options = [
    { value: '', label: allLabel },
    ...(known && !items.some((item) => item.id === known.id)
      ? [{ value: known.id, label: known.title || t('operations-reports:salesSelectedEvent') }]
      : []),
    ...items.map((item) => ({ value: item.id, label: item.title })),
  ];
  return (
    <WorkspaceCombobox
      className={className}
      label={label}
      placeholder={placeholder}
      noMatchLabel={t('operations-reports:salesNoEvents')}
      value={value}
      options={options}
      onSearch={setTerm}
      onChange={(id) => {
        const item = items.find((entry) => entry.id === id);
        setChosen(item);
        onChange(id, item);
      }}
    />
  );
}
