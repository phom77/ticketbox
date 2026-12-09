import { createPortal } from 'react-dom';
import type { ReactNode } from 'react';
import { useOutletContext } from 'react-router-dom';

/**
 * Renders its children into the booking bar's middle slot (the cobalt bar of the purchase steps).
 * Outside the buyer layout there is no slot, so the children render in place.
 */
export function BarSlot({ children }: { children: ReactNode }) {
  const context = useOutletContext<{ barSlot?: HTMLElement | null } | undefined>();
  if (context && 'barSlot' in context) {
    return context.barSlot ? createPortal(children, context.barSlot) : null;
  }
  return <>{children}</>;
}
