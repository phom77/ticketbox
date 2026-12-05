import { useCallback } from 'react';
import { useTranslation } from 'react-i18next';
import { getOperationsEvents } from '../../../api/operations';
import { getOrganizationProfile } from '../../../api/organizationProfile';
import { getOrganizationMembers } from '../../../api/organizations';
import { SetupChecklist, type SetupChecklistItem } from '../../../components/ui';
import { useSection } from './useSection';

/**
 * First-run checklist from existing data: profile completeness, any event, more than one member. Items the user
 * cannot act on are hidden, nothing shows when it cannot be read, and the card disappears once everything is done.
 */
export function OrganizerSetupChecklist({
  organizationId,
  events,
  members,
}: {
  organizationId: string;
  events: boolean;
  members: boolean;
}) {
  const { t } = useTranslation('operations-dashboard');
  const load = useCallback(
    async (signal: AbortSignal) => {
      const [profile, eventPage, team] = await Promise.all([
        getOrganizationProfile(organizationId, signal),
        events ? getOperationsEvents('organizer', { size: 1 }, signal) : null,
        members ? getOrganizationMembers(organizationId, signal) : null,
      ]);
      return { profile, hasEvent: eventPage ? eventPage.totalElements > 0 : null, team };
    },
    [organizationId, events, members],
  );
  const [result] = useSection(load);
  if (result.status !== 'ready') return null;
  const { profile, hasEvent, team } = result.data;
  const settings = '/organizer/settings';
  const items: SetupChecklistItem[] = [];
  if (profile.canEditProfile) {
    items.push(
      {
        key: 'logo',
        title: t('operations-dashboard:setupLogo'),
        description: t('operations-dashboard:setupLogoHint'),
        done: Boolean(profile.logoUrl),
        action: { label: t('operations-dashboard:setupActionSettings'), to: settings },
      },
      {
        key: 'contact',
        title: t('operations-dashboard:setupContact'),
        description: t('operations-dashboard:setupContactHint'),
        done: Boolean(profile.contactEmail || profile.contactPhone),
        action: { label: t('operations-dashboard:setupActionSettings'), to: settings },
      },
    );
  }
  if (profile.canEditStatementDetails)
    items.push({
      key: 'legal',
      title: t('operations-dashboard:setupLegal'),
      description: t('operations-dashboard:setupLegalHint'),
      done: Boolean(profile.legalName && profile.taxCode),
      action: { label: t('operations-dashboard:setupActionSettings'), to: settings },
    });
  if (hasEvent !== null)
    items.push({
      key: 'event',
      title: t('operations-dashboard:setupFirstEvent'),
      description: t('operations-dashboard:setupFirstEventHint'),
      done: hasEvent,
      action: { label: t('operations-dashboard:createConcert'), to: '/organizer/events/new' },
    });
  if (team)
    items.push({
      key: 'member',
      title: t('operations-dashboard:setupInvite'),
      description: t('operations-dashboard:setupInviteHint'),
      done: team.length > 1,
      action: { label: t('operations-dashboard:setupActionInvite'), to: '/organizer/members' },
    });
  if (items.length === 0 || items.every((item) => item.done)) return null;
  return <SetupChecklist title={t('operations-dashboard:setupTitle')} items={items} />;
}
