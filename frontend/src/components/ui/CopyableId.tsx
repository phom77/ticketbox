import { Check, Copy } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useToast } from '../feedback/toast-context';

/** A code in the mono face. Use for order references, ticket and transaction IDs, timestamps. */
export function Mono({ children, title }: { children: string; title?: string }) {
  return (
    <code className="tb-mono" title={title}>
      {children}
    </code>
  );
}

/** A mono ID with a copy button. `display` shortens long IDs; the full value is copied. */
export function CopyableId({
  value,
  label,
  display,
}: {
  value: string;
  /** What is being copied, for the button name, for example "Order ID". */
  label: string;
  display?: string;
}) {
  const { t } = useTranslation('ui');
  const toast = useToast();
  const [copied, setCopied] = useState(false);
  const timer = useRef<number>();
  useEffect(() => () => window.clearTimeout(timer.current), []);

  async function copy() {
    try {
      await navigator.clipboard.writeText(value);
      setCopied(true);
      window.clearTimeout(timer.current);
      timer.current = window.setTimeout(() => setCopied(false), 1800);
    } catch {
      toast.error(t('ui:copy_failed'));
    }
  }

  return (
    <span className="tb-copy-id">
      <Mono title={value}>{display ?? value}</Mono>
      <button type="button" onClick={() => void copy()} aria-label={t('ui:copy_label', { label })}>
        {copied ? <Check size={14} aria-hidden="true" /> : <Copy size={14} aria-hidden="true" />}
      </button>
      <span className="sr-only" role="status">
        {copied ? t('ui:copy_done') : ''}
      </span>
    </span>
  );
}
