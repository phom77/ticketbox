import { useEffect, useId, useState, type FormEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { getAdmissionStaff, type AdmissionStaff } from '../../api/organizations';
import {
  assignPerformanceStaff,
  listPerformanceStaff,
  revokePerformanceStaff,
  type PerformanceStaff,
} from '../../api/performanceManagement';
import { Button, Callout, Card, Field, TextInput } from '../../components/ui';
import { WorkspaceSelect } from '../../components/WorkspaceSelect';
import { useOrganization } from '../../features/organizations/OrganizationProvider';

export function PerformanceStaffPanel({ id }: { id: string }) {
  const organizationId = useOrganization()?.selected?.id;
  if (!organizationId) return null;
  return (
    <StaffAssignments key={`${organizationId}:${id}`} id={id} organizationId={organizationId} />
  );
}

function StaffAssignments({ id, organizationId }: { id: string; organizationId: string }) {
  const { t } = useTranslation();
  const headingId = useId();
  const [entries, setEntries] = useState<PerformanceStaff[] | null>(null);
  const [directory, setDirectory] = useState<AdmissionStaff[] | null>(null);
  const [query, setQuery] = useState('');
  const [selected, setSelected] = useState('');
  const [busy, setBusy] = useState(false);
  const [listFailed, setListFailed] = useState(false);
  const [directoryFailed, setDirectoryFailed] = useState(false);
  const [changeFailed, setChangeFailed] = useState(false);
  const [revision, setRevision] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    void listPerformanceStaff(id, controller.signal)
      .then((rows) => {
        if (!controller.signal.aborted) setEntries(rows);
      })
      .catch(() => {
        if (!controller.signal.aborted) setListFailed(true);
      });
    void getAdmissionStaff(organizationId, controller.signal)
      .then((staff) => {
        if (!controller.signal.aborted) setDirectory(staff);
      })
      .catch(() => {
        if (!controller.signal.aborted) setDirectoryFailed(true);
      });

    return () => controller.abort();
  }, [id, organizationId, revision]);

  const staffById = new Map(directory?.map((staff) => [staff.accountId, staff]));
  const assignedIds = new Set(entries?.map((entry) => entry.staffId));
  const available = directory?.filter((staff) => !assignedIds.has(staff.accountId)) ?? [];
  const term = query.trim().toLowerCase();
  const matching = available.filter(
    ({ fullName, email }) =>
      fullName.toLowerCase().includes(term) || email.toLowerCase().includes(term),
  );

  async function apply(staffId: string, grant: boolean) {
    setBusy(true);
    setChangeFailed(false);
    try {
      if (grant) await assignPerformanceStaff(id, staffId);
      else await revokePerformanceStaff(id, staffId);
      setEntries(await listPerformanceStaff(id));
      if (grant) {
        setSelected('');
        setQuery('');
      }
    } catch {
      setChangeFailed(true);
    } finally {
      setBusy(false);
    }
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (matching.some(({ accountId }) => accountId === selected)) void apply(selected, true);
  }

  return (
    <Card title={t('performances:staff')} aria-labelledby={headingId} className="performance-staff">
      {changeFailed && <Callout tone="danger" role="alert" title={t('performances:saveFailed')} />}
      {listFailed && (
        <Callout tone="danger" role="alert" title={t('performances:staffAssignmentsFailed')} />
      )}
      {directoryFailed && (
        <Callout tone="danger" role="alert" title={t('performances:staffDirectoryFailed')} />
      )}
      {(listFailed || directoryFailed) && (
        <div>
          <Button
            disabled={busy}
            onClick={() => {
              setListFailed(false);
              setDirectoryFailed(false);
              setRevision((current) => current + 1);
            }}
          >
            {t('performances:refresh')}
          </Button>
        </div>
      )}
      {((!entries && !listFailed) || (!directory && !directoryFailed)) && (
        <p role="status">{t('performances:staffLoading')}</p>
      )}
      {entries?.length ? (
        <ul className="performance-staff-list">
          {entries.map((entry) => {
            const staff = staffById.get(entry.staffId);
            return (
              <li key={entry.staffId}>
                <div>
                  <strong>{staff?.fullName ?? t('performances:staffUnavailable')}</strong>
                  {staff && <p>{staff.email}</p>}
                </div>
                <Button size="sm" disabled={busy} onClick={() => void apply(entry.staffId, false)}>
                  {t('performances:revokeStaff')}
                </Button>
              </li>
            );
          })}
        </ul>
      ) : null}
      {entries &&
        directory &&
        (available.length ? (
          <form className="performance-staff-form" onSubmit={submit}>
            <Field label={t('performances:staffSearch')}>
              <TextInput
                type="search"
                value={query}
                disabled={busy}
                onChange={(event) => {
                  setQuery(event.target.value);
                  setSelected('');
                }}
              />
            </Field>
            <Field label={t('performances:staffAccount')}>
              <WorkspaceSelect
                label={t('performances:staffAccount')}
                value={selected}
                disabled={busy}
                placeholder={t(
                  matching.length ? 'performances:staffChoose' : 'performances:staffNoMatches',
                )}
                onChange={setSelected}
                options={matching.map(({ accountId, fullName, email }) => ({
                  value: accountId,
                  label: `${fullName} · ${email}`,
                }))}
              />
            </Field>
            <Button type="submit" variant="primary" disabled={busy || !selected}>
              {t('performances:assignStaff')}
            </Button>
          </form>
        ) : (
          <p>{t('performances:staffNoCandidates')}</p>
        ))}
    </Card>
  );
}
