import { createContext, useContext, useEffect, useSyncExternalStore } from 'react';

export type ToastContextValue = {
  success: (message: string) => void;
  error: (message: string) => void;
};

export const ToastContext = createContext<ToastContextValue | null>(null);

export function useToast() {
  const context = useContext(ToastContext);
  if (!context) throw new Error('useToast must be used within ToastProvider');
  return context;
}

/*
 * The workspace shell announces its theme here so toasts, which render outside the shell, can
 * use the workspace look and sit below its sticky top bar. Buyer pages leave it unset.
 */
type WorkspaceTheme = 'light' | 'dark';
let workspaceTheme: WorkspaceTheme | null = null;
const listeners = new Set<() => void>();

function setWorkspaceTheme(next: WorkspaceTheme | null) {
  workspaceTheme = next;
  listeners.forEach((listener) => listener());
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function useToastWorkspaceTheme() {
  return useSyncExternalStore(
    subscribe,
    () => workspaceTheme,
    () => null,
  );
}

/** Called by the workspace shell while it is mounted. */
export function useAnnounceWorkspaceTheme(theme: WorkspaceTheme) {
  useEffect(() => {
    setWorkspaceTheme(theme);
    return () => setWorkspaceTheme(null);
  }, [theme]);
}
