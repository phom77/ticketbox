import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { RefreshCw, UserPlus } from 'lucide-react';
import { ApiClientError, isRequestCanceled } from '../../api/client';
import {
  createOrganizationInvites,
  getOrganizationMembers,
  getPendingOrganizationInvites,
  organizationGrantLabels,
  resendOrganizationInvite,
  setOwnOrganizationMemberActivity,
  updateOrganizationMember,
  type InviteResult,
  type OrganizationGrant,
  type OrganizationMember,
  type PendingOrganizerInvite,
} from '../../api/organizations';
import { useToast } from '../../components/feedback/toast-context';
import {
  Badge,
  Button,
  Card,
  ConfirmDialog,
  DataTable,
  Dialog,
  EmptyState,
  Field,
  FilterBar,
  Menu,
  Page,
  PageHeader,
  TextArea,
  Thumbnail,
  type DataTableColumn,
} from '../../components/ui';
import { formatLanguage } from '../../i18n';
import { useAuth } from '../../features/auth/AuthContext';
import { formatAdminDateTime } from '../../features/format/adminDateTime';
import { useOrganization } from '../../features/organizations/OrganizationProvider';
import './OrganizationMembersPage.css';

const grants = Object.keys(organizationGrantLabels) as OrganizationGrant[];
const MAX_INVITES = 50;

type Action = 'edit' | 'status' | 'remove';
type Dialogs = { kind: 'invite' } | { kind: Action; member: OrganizationMember } | null;

function GrantFields({
  value,
  onChange,
  disabled,
}: {
  value: OrganizationGrant[];
  onChange: (value: OrganizationGrant[]) => void;
  disabled: boolean;
}) {
  const { t } = useTranslation();
  return (
    <fieldset className="mem-grants" disabled={disabled}>
      <legend className="tb-field-label">{t('organizer:organizationMembersPage_quyen')}</legend>
      {grants.map((grant) => (
        <label key={grant} className="mem-grant">
          <input
            type="checkbox"
            checked={value.includes(grant)}
            onChange={(event) =>
              onChange(
                event.target.checked ? [...value, grant] : value.filter((item) => item !== grant),
              )
            }
          />
          <span>
            <strong>{organizationGrantLabels[grant]}</strong>
            <small>{t(`organizer:organizationMembersPage_grantHelp_${grant}`)}</small>
          </span>
        </label>
      ))}
    </fieldset>
  );
}

function failureMessage(failure: unknown, fallback: string, conflict?: string) {
  if (failure instanceof ApiClientError && failure.status === 409 && conflict) return conflict;
  return failure instanceof Error ? failure.message : fallback;
}

/** Members of the organization: permissions, access status and invitations. */
export function OrganizationMembersPage() {
  const { t } = useTranslation();
  const toast = useToast();
  const organization = useOrganization();
  const { user } = useAuth();
  const id = organization?.selected?.id;
  const [members, setMembers] = useState<OrganizationMember[]>();
  const [pending, setPending] = useState<PendingOrganizerInvite[]>([]);
  const [failed, setFailed] = useState(false);
  const [query, setQuery] = useState('');
  const [dialog, setDialog] = useState<Dialogs>(null);
  const [busy, setBusy] = useState(false);
  const [emails, setEmails] = useState('');
  const [inviteGrants, setInviteGrants] = useState<OrganizationGrant[]>([]);
  const [inviteError, setInviteError] = useState('');
  const [results, setResults] = useState<InviteResult[]>([]);
  const [editGrants, setEditGrants] = useState<OrganizationGrant[]>([]);

  const load = useCallback(
    async (signal?: AbortSignal) => {
      if (!id) return;
      setFailed(false);
      try {
        const [next, invitations] = await Promise.all([
          getOrganizationMembers(id, signal),
          getPendingOrganizationInvites(id, signal),
        ]);
        if (signal?.aborted) return;
        setMembers(next);
        setPending(invitations);
      } catch (failure) {
        if (!signal?.aborted && !isRequestCanceled(failure)) setFailed(true);
      }
    },
    [id],
  );

  useEffect(() => {
    const controller = new AbortController();
    setMembers(undefined);
    void load(controller.signal);
    return () => controller.abort();
  }, [load]);

  const filter = query.trim().toLocaleLowerCase(formatLanguage());
  const rows = (members ?? []).filter((member) =>
    [member.fullName, member.email].some((value) =>
      value.toLocaleLowerCase(formatLanguage()).includes(filter),
    ),
  );
  const activeOf = (member: OrganizationMember) => member.membershipActive !== false;

  function close() {
    if (!busy) setDialog(null);
  }

  function openInvite() {
    setEmails('');
    setInviteGrants([]);
    setInviteError('');
    setResults([]);
    setDialog({ kind: 'invite' });
  }

  async function sendInvite(event: FormEvent) {
    event.preventDefault();
    if (!id || busy || inviteGrants.length === 0) return;
    const recipients = emails
      .split(/[\n,;]+/)
      .map((email) => email.trim())
      .filter(Boolean);
    if (!recipients.length) return;
    if (recipients.length > MAX_INVITES) {
      setInviteError(t('shared:partnerBatchLimit'));
      return;
    }
    setBusy(true);
    setInviteError('');
    try {
      setResults(await createOrganizationInvites(id, recipients, inviteGrants));
      setEmails('');
      setInviteGrants([]);
      await load();
    } catch (failure) {
      setInviteError(
        failureMessage(failure, t('organizer:organizationMembersPage_khongTheTaoLoiMoi')),
      );
    } finally {
      setBusy(false);
    }
  }

  async function run(
    work: () => Promise<unknown>,
    done: string,
    fallback: string,
    conflict?: string,
  ) {
    if (busy) return;
    setBusy(true);
    try {
      await work();
      toast.success(done);
      setDialog(null);
      await load();
    } catch (failure) {
      toast.error(failureMessage(failure, fallback, conflict));
    } finally {
      setBusy(false);
    }
  }

  async function saveGrants(member: OrganizationMember) {
    if (!id) return;
    await run(
      async () => {
        await updateOrganizationMember(id, member.accountId, editGrants);
        if (member.accountId === user?.id) await organization?.reload(id);
      },
      t('organizer:organizationMembersPage_daCapNhatQuyen'),
      t('organizer:organizationMembersPage_khongTheCapNhatQuyen'),
    );
  }

  async function removeMember(member: OrganizationMember) {
    if (!id) return;
    await run(
      async () => {
        await updateOrganizationMember(id, member.accountId, []);
        if (member.accountId === user?.id) await organization?.reload(id);
      },
      t('organizer:organizationMembersPage_daGoThanhVien'),
      t('organizer:organizationMembersPage_khongTheCapNhatQuyen'),
    );
  }

  async function toggleStatus(member: OrganizationMember) {
    if (!id) return;
    const next = !activeOf(member);
    await run(
      () => setOwnOrganizationMemberActivity(id, member.accountId, next),
      t(
        next
          ? 'organizer:organizationMembersPage_reactivated'
          : 'organizer:organizationMembersPage_deactivated',
        { name: member.fullName },
      ),
      t('organizer:organizationMembersPage_statusFailed'),
      t('organizer:organizationMembersPage_statusConflict'),
    );
  }

  const columns: DataTableColumn<OrganizationMember>[] = [
    {
      key: 'member',
      header: t('organizer:organizationMembersPage_colMember'),
      cell: (member) => (
        <span className="mem-cell">
          <Thumbnail src={null} alt="" fallback={member.fullName} />
          <span>
            <strong>
              {member.fullName}
              {member.accountId === user?.id
                ? ` (${t('organizer:organizationMembersPage_you')})`
                : ''}
            </strong>
            <span className="mem-muted">{member.email}</span>
          </span>
        </span>
      ),
    },
    {
      key: 'role',
      header: t('organizer:organizationMembersPage_colRole'),
      cell: (member) => t(`common:role_${member.role}`, { defaultValue: member.role }),
    },
    {
      key: 'grants',
      header: t('organizer:organizationMembersPage_quyen'),
      cell: (member) => (
        <ul className="mem-chips" aria-label={t('organizer:organizationMembersPage_quyen')}>
          {member.grants.map((grant) => (
            <li key={grant}>
              <Badge tone="info">{organizationGrantLabels[grant]}</Badge>
            </li>
          ))}
        </ul>
      ),
    },
    {
      key: 'status',
      header: t('organizer:organizationMembersPage_colStatus'),
      cell: (member) => (
        <span className="mem-chips">
          <Badge tone={activeOf(member) ? 'success' : 'neutral'} dot={activeOf(member)}>
            {t(
              activeOf(member)
                ? 'organizer:organizationMembersPage_active'
                : 'organizer:organizationMembersPage_inactive',
            )}
          </Badge>
          {!member.active && (
            <Badge tone="warning">{t('organizer:organizationMembersPage_taiKhoanDaKhoa')}</Badge>
          )}
        </span>
      ),
    },
    {
      key: 'actions',
      header: t('organizer:organizationMembersPage_colActions'),
      hideHeader: true,
      interactive: true,
      align: 'end',
      cell: (member) => {
        const self = member.accountId === user?.id;
        return (
          <Menu<Action>
            appearance="overflow"
            label={t('organizer:organizationMembersPage_actions')}
            ariaLabel={t('organizer:organizationMembersPage_actionsFor', {
              member: member.fullName,
            })}
            items={[
              { value: 'edit', label: t('organizer:organizationMembersPage_editPermissions') },
              {
                value: 'status',
                label: t(
                  activeOf(member)
                    ? 'organizer:organizationMembersPage_deactivate'
                    : 'organizer:organizationMembersPage_reactivate',
                ),
                disabled: self,
              },
              {
                value: 'remove',
                label: t('organizer:organizationMembersPage_goThanhVien'),
                destructive: true,
              },
            ]}
            onSelect={(action) => {
              if (action === 'edit') setEditGrants(member.grants);
              setDialog({ kind: action, member });
            }}
          />
        );
      },
    },
  ];

  const editing = dialog && dialog.kind === 'edit' ? dialog.member : null;
  const grantsChanged =
    editing !== null &&
    (editGrants.length !== editing.grants.length ||
      editGrants.some((grant) => !editing.grants.includes(grant)));

  return (
    <Page>
      <PageHeader
        title={t('organizer:organizationMembersPage_thanhVien')}
        description={
          members
            ? t('organizer:organizationMembersPage_memberCount', { count: members.length })
            : undefined
        }
        actions={
          <>
            <Button
              icon={<RefreshCw size={16} aria-hidden="true" />}
              onClick={() => void load()}
              disabled={busy || (!members && !failed)}
            >
              {t('organizer:organizationMembersPage_lamMoiDanhSach')}
            </Button>
            <Button
              variant="primary"
              icon={<UserPlus size={16} aria-hidden="true" />}
              onClick={openInvite}
            >
              {t('organizer:organizationMembersPage_moiThanhVien')}
            </Button>
          </>
        }
      />
      <FilterBar
        search={{
          value: query,
          onChange: setQuery,
          label: t('organizer:organizationMembersPage_searchMembers'),
          placeholder: t('organizer:organizationMembersPage_searchMembers'),
        }}
        chips={[]}
      />
      {failed ? (
        <div role="alert">
          <EmptyState
            title={t('organizer:organizationMembersPage_khongTheTaiDanhSachThanhVien')}
            action={
              <Button size="sm" onClick={() => void load()}>
                {t('organization-settings:retry')}
              </Button>
            }
          />
        </div>
      ) : (
        <DataTable<OrganizationMember>
          caption={t('organizer:organizationMembersPage_danhSachThanhVien')}
          columns={columns}
          rows={rows}
          rowKey={(member) => member.accountId}
          loading={!members}
          filtered={Boolean(filter)}
          empty={<p>{t('organizer:organizationMembersPage_noMembers')}</p>}
          filteredEmpty={<p>{t('organizer:organizationMembersPage_noMatchingMembers')}</p>}
          onClearFilters={() => setQuery('')}
        />
      )}
      {members && pending.length > 0 && (
        <Card
          title={t('shared:partnerPendingInvites')}
          description={t('organizer:organizationMembersPage_pendingHelp')}
        >
          <ul className="mem-pending">
            {pending.map((invite) => (
              <li key={invite.id}>
                <span>
                  <strong>{invite.email}</strong>
                  <span className="mem-muted">
                    {t('organizer:organizationMembersPage_expires', {
                      date: formatAdminDateTime(invite.expiresAt),
                    })}
                  </span>
                </span>
                <Badge tone={invite.delivered ? 'success' : 'warning'}>
                  {t(invite.delivered ? 'shared:partnerInviteSent' : 'shared:partnerInvite_QUEUED')}
                </Badge>
                <Button
                  size="sm"
                  disabled={busy}
                  aria-label={t('organizer:organizationMembersPage_resendTo', {
                    email: invite.email,
                  })}
                  onClick={() => {
                    if (!id) return;
                    void run(
                      () => resendOrganizationInvite(id, invite.email),
                      t('organizer:organizationMembersPage_resent', { email: invite.email }),
                      t('shared:partnerUnavailable'),
                    );
                  }}
                >
                  {t('shared:partnerResend')}
                </Button>
              </li>
            ))}
          </ul>
        </Card>
      )}

      {dialog?.kind === 'invite' && (
        <Dialog
          title={t('organizer:organizationMembersPage_moiThanhVien')}
          description={t('organizer:organizationMembersPage_inviteHelp')}
          size="lg"
          busy={busy}
          onClose={close}
          footer={
            <>
              <Button onClick={close} disabled={busy}>
                {t('organizer:organizationMembersPage_close')}
              </Button>
              <Button
                variant="primary"
                type="submit"
                form="member-invite-form"
                loading={busy}
                disabled={!emails.trim() || inviteGrants.length === 0}
              >
                {t('organizer:organizationMembersPage_taoLoiMoi')}
              </Button>
            </>
          }
        >
          <form
            id="member-invite-form"
            className="mem-form"
            onSubmit={(event) => void sendInvite(event)}
          >
            <Field label={t('shared:partnerTeamEmails')} error={inviteError || undefined}>
              <TextArea
                value={emails}
                onChange={(event) => setEmails(event.target.value)}
                rows={4}
                maxLength={13000}
                spellCheck={false}
                disabled={busy}
                data-autofocus
              />
            </Field>
            <GrantFields value={inviteGrants} onChange={setInviteGrants} disabled={busy} />
          </form>
          {results.length > 0 && (
            <ul
              className="mem-results"
              aria-live="polite"
              aria-label={t('organizer:organizationMembersPage_results')}
            >
              {results.map((result) => (
                <li key={result.email}>
                  <span>{result.email}</span>
                  <Badge
                    tone={
                      result.outcome === 'QUEUED' || result.outcome === 'PENDING'
                        ? 'success'
                        : result.outcome === 'MEMBER'
                          ? 'neutral'
                          : 'danger'
                    }
                  >
                    {t(`shared:partnerInvite_${result.outcome}`)}
                  </Badge>
                </li>
              ))}
            </ul>
          )}
        </Dialog>
      )}

      {editing && (
        <Dialog
          title={t('organizer:organizationMembersPage_editFor', { member: editing.fullName })}
          description={editing.email}
          busy={busy}
          onClose={close}
          footer={
            <>
              <Button onClick={close} disabled={busy}>
                {t('shared:adminConfirmDialog_huy')}
              </Button>
              <Button
                variant="primary"
                loading={busy}
                disabled={!grantsChanged || editGrants.length === 0}
                onClick={() => void saveGrants(editing)}
              >
                {t('organizer:organizationMembersPage_luuQuyen')}
              </Button>
            </>
          }
        >
          <GrantFields value={editGrants} onChange={setEditGrants} disabled={busy} />
          {editGrants.length === 0 && (
            <p className="tb-field-hint">{t('organizer:organizationMembersPage_needsOneGrant')}</p>
          )}
        </Dialog>
      )}

      {dialog?.kind === 'status' && (
        <ConfirmDialog
          title={t(
            activeOf(dialog.member)
              ? 'organizer:organizationMembersPage_deactivateTitle'
              : 'organizer:organizationMembersPage_reactivateTitle',
            { name: dialog.member.fullName },
          )}
          description={t(
            activeOf(dialog.member)
              ? 'organizer:organizationMembersPage_deactivateBody'
              : 'organizer:organizationMembersPage_reactivateBody',
            { name: dialog.member.fullName },
          )}
          confirmLabel={t(
            activeOf(dialog.member)
              ? 'organizer:organizationMembersPage_deactivate'
              : 'organizer:organizationMembersPage_reactivate',
          )}
          destructive={activeOf(dialog.member)}
          loading={busy}
          onConfirm={() => void toggleStatus(dialog.member)}
          onClose={close}
        />
      )}

      {dialog?.kind === 'remove' && (
        <ConfirmDialog
          title={t('organizer:organizationMembersPage_removeTitle', {
            name: dialog.member.fullName,
          })}
          description={t('organizer:organizationMembersPage_confirmRemoval')}
          confirmLabel={t('organizer:organizationMembersPage_goThanhVien')}
          loading={busy}
          onConfirm={() => void removeMember(dialog.member)}
          onClose={close}
        />
      )}
    </Page>
  );
}
