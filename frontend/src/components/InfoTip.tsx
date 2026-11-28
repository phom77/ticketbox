import { Info } from 'lucide-react';
import { useId, type ReactNode } from 'react';

/** A small info button whose text opens on hover, focus or tap. The text is also the button's description. */
export function InfoTip({ label, children }: { label: string; children: ReactNode }) {
  const id = useId();
  return (
    <span className="info-tip">
      <button type="button" className="info-tip-button" aria-label={label} aria-describedby={id}>
        <Info size={14} aria-hidden />
      </button>
      <span role="tooltip" id={id} className="info-tip-text">
        {children}
      </span>
    </span>
  );
}
