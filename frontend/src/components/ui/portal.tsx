/* eslint-disable react-refresh/only-export-components */
import { createContext, useContext, type ReactNode } from 'react';

const PortalTarget = createContext<HTMLElement | null>(null);

/**
 * Popovers, menus and dialogs render into the shell's portal root so they inherit its theme
 * (data-theme) and tokens. Outside a shell they fall back to document.body.
 */
export function PortalTargetProvider({
  target,
  children,
}: {
  target: HTMLElement | null;
  children: ReactNode;
}) {
  return <PortalTarget.Provider value={target}>{children}</PortalTarget.Provider>;
}

export function usePortalTarget() {
  return useContext(PortalTarget) ?? document.body;
}
