import { Lock } from 'lucide-react';
import { useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { AccessState, ButtonLink } from '../../components/ui';
import '../../features/guest-lists/guestLists.css';
import { PerformanceGuestList } from './PerformanceGuestList';
import { BatchDetailDialog } from '../../features/guest-lists/BatchDetailDialog';
import { BatchHistory } from '../../features/guest-lists/BatchHistory';
import { GuestUploadPanel } from '../../features/guest-lists/GuestUploadPanel';
import { useBatchLogs } from '../../features/guest-lists/useBatchLogs';
import { useBatchTracking } from '../../features/guest-lists/useBatchTracking';
import { useGuestCsvUpload } from '../../features/guest-lists/useGuestCsvUpload';

/**
 * Guest lists of one performance. Check-in keys guests by the performance id for native performances, so
 * the existing import screens work with that id. Before the first release there is nothing to import into.
 */
export function PerformanceGuests({
  performanceId,
  label,
  released,
  reviewPath,
}: {
  performanceId: string;
  label: string;
  released: boolean;
  reviewPath?: string;
}) {
  const { t } = useTranslation();
  if (!released)
    return (
      <AccessState
        icon={<Lock aria-hidden size={22} />}
        title={t('event-content:guestsLockedTitle')}
        description={t('event-content:guestsLockedBody')}
        actions={
          reviewPath ? (
            <ButtonLink to={reviewPath}>{t('event-content:guestsLockedAction')}</ButtonLink>
          ) : undefined
        }
      />
    );
  return <GuestImports performanceId={performanceId} label={label} />;
}

function GuestImports({ performanceId, label }: { performanceId: string; label: string }) {
  const history = useBatchLogs('organizer');
  const { concertFilter, loadLogs, updateFilters } = history;
  const tracking = useBatchTracking({ apiScope: 'organizer', loadLogs });
  const upload = useGuestCsvUpload({
    apiScope: 'organizer',
    uploadMode: 'scheduled',
    showUploaded: tracking.showUploaded,
    refreshLogs: () => loadLogs(undefined, true),
  });
  useEffect(() => {
    if (concertFilter !== performanceId) updateFilters({ concertId: performanceId });
  }, [concertFilter, performanceId, updateFilters]);
  const scoped = {
    ...history,
    clearFilters: () => updateFilters({ status: '', source: '' }),
  };
  const { selectedLog } = tracking;

  return (
    <>
      <GuestUploadPanel
        performanceId={performanceId}
        upload={upload}
        latestBatch={tracking.latestBatch}
        openDetail={(log) => void tracking.openDetail(log)}
      />
      <PerformanceGuestList
        performanceId={performanceId}
        refreshKey={
          String(tracking.latestBatch?.status ?? '') + String(history.logs?.totalElements ?? '')
        }
      />
      <BatchHistory history={scoped} openDetail={(log) => void tracking.openDetail(log)} />
      {selectedLog ? (
        <BatchDetailDialog
          log={selectedLog}
          guests={tracking.selectedLogGuests}
          concertName={label}
          loading={tracking.detailLoading}
          showTechnicalDetails={false}
          onClose={tracking.closeDetail}
        />
      ) : null}
    </>
  );
}
