import { useCallback, useEffect, useRef, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { useBeforeUnload, useBlocker, type BlockerFunction } from 'react-router-dom';
import { ConfirmDialog } from '../components/ui';

/**
 * Guards a screen with unsaved changes: in-app navigation (links, the back button) opens a styled confirmation, and
 * closing or reloading the tab uses the browser's own prompt. Render `dialog` anywhere in the screen. After a
 * successful save, call `skipGuard()` right before navigating on, since `dirty` only clears on the next render.
 * Needs a data router (createBrowserRouter or createMemoryRouter).
 */
export function useUnsavedChangesGuard(
  dirty: boolean,
  options?: { title?: string; description?: string },
) {
  const { t } = useTranslation('ui');
  const dirtyRef = useRef(dirty);
  useEffect(() => {
    dirtyRef.current = dirty;
  }, [dirty]);
  const bypass = useRef(false);
  const blocker = useBlocker(
    useCallback(
      (({ currentLocation, nextLocation }) =>
        dirtyRef.current &&
        !bypass.current &&
        currentLocation.pathname !== nextLocation.pathname) as BlockerFunction,
      [],
    ),
  );
  useBeforeUnload(
    useCallback(
      (event) => {
        if (!dirty) return;
        event.preventDefault();
        event.returnValue = true;
      },
      [dirty],
    ),
  );
  const skipGuard = useCallback(() => {
    bypass.current = true;
  }, []);
  const dialog: ReactNode =
    blocker.state === 'blocked' ? (
      <ConfirmDialog
        title={options?.title ?? t('ui:unsaved_title')}
        description={options?.description ?? t('ui:unsaved_description')}
        confirmLabel={t('ui:unsaved_leave')}
        cancelLabel={t('ui:unsaved_stay')}
        onConfirm={() => blocker.proceed()}
        onClose={() => blocker.reset()}
      />
    ) : null;
  return { dialog, skipGuard };
}
