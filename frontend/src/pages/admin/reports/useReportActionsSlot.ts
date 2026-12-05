import { useEffect, useState } from 'react';

/** The header slot element (see AdminReportActions) once the page header has mounted, for createPortal. */
export function useReportActionsSlot() {
  const [slot, setSlot] = useState<HTMLElement | null>(null);
  useEffect(() => setSlot(document.getElementById('admin-report-actions')), []);
  return slot;
}
