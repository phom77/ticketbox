import { useCallback, useSyncExternalStore } from 'react';

export type NavLayout = 'top' | 'sidebar';

export const navLayoutPreferenceKey = 'ticketbox.workspace.navLayout';

const listeners = new Set<() => void>();
let sessionLayout: NavLayout | null = null;

function savedLayout(): NavLayout | null {
  try {
    const saved = window.localStorage.getItem(navLayoutPreferenceKey);
    return saved === 'top' || saved === 'sidebar' ? saved : null;
  } catch {
    return null;
  }
}

export function readNavLayout(): NavLayout {
  return sessionLayout ?? savedLayout() ?? 'top';
}

export function selectNavLayout(next: NavLayout) {
  sessionLayout = next;
  try {
    window.localStorage.setItem(navLayoutPreferenceKey, next);
  } catch {
    // The choice still applies for the rest of this session.
  }
  listeners.forEach((listener) => listener());
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  function storageChanged(event: StorageEvent) {
    if (event.key !== navLayoutPreferenceKey) return;
    sessionLayout = null;
    listener();
  }
  window.addEventListener('storage', storageChanged);
  return () => {
    listeners.delete(listener);
    window.removeEventListener('storage', storageChanged);
  };
}

/** The device-wide workspace navigation layout: a top pill bar (default) or a left sidebar. */
export function useNavLayoutPreference() {
  const layout = useSyncExternalStore(subscribe, readNavLayout, () => 'top' as NavLayout);
  const setLayout = useCallback((next: NavLayout) => selectNavLayout(next), []);
  return { layout, setLayout };
}

/** Test helper: forget the in-memory session choice. */
export function resetNavLayoutForTests() {
  sessionLayout = null;
}
