import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Check, Copy } from 'lucide-react';
import { useToast } from '../../../components/feedback/toast-context';
import { shortId } from './shortId';
import './AdminOrders.css';

export function CopyableId({
  value,
  label,
  truncate = true,
}: {
  value: string;
  /** What is being copied, for the button name, for example "Order ID". */
  label: string;
  truncate?: boolean;
}) {
  const { t } = useTranslation();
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
      toast.error(t('admin-orders:copyFailed'));
    }
  }

  return (
    <span className="admin-copy-id">
      <code title={value}>{truncate ? shortId(value) : value}</code>
      <button
        type="button"
        onClick={() => void copy()}
        aria-label={t('admin-orders:copyLabel', { label })}
      >
        {copied ? <Check size={14} aria-hidden="true" /> : <Copy size={14} aria-hidden="true" />}
      </button>
      <span className="sr-only" role="status">
        {copied ? t('admin-orders:copied') : ''}
      </span>
    </span>
  );
}
