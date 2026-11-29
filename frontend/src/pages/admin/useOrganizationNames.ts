import { useEffect, useState } from 'react';
import { getApprovedOrganizations } from '../../api/organizations';

/** Organization names by id for queue columns; an unreadable directory just leaves the ids unnamed. */
export function useOrganizationNames() {
  const [names, setNames] = useState<Map<string, string>>(() => new Map());
  useEffect(() => {
    const controller = new AbortController();
    getApprovedOrganizations(controller.signal)
      .then((list) => {
        if (!controller.signal.aborted) setNames(new Map(list.map(({ id, name }) => [id, name])));
      })
      .catch(() => undefined);
    return () => controller.abort();
  }, []);
  return names;
}
