import { Plus } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { getConcertGuestList, type GuestListEntry } from '../../api/admin';
import { isRequestCanceled } from '../../api/client';
import type { Page } from '../../api/concerts';
import { Button, Callout, Card, DataTable, Field, TextInput } from '../../components/ui';
import { dateTime } from '../../features/guest-lists/batchLabels';
import { AddGuestDialog } from './AddGuestDialog';

const pageSize = 20;

/** The guests on a released performance's list: search by name or phone, and add one by hand. */
export function PerformanceGuestList({
  performanceId,
  refreshKey,
}: {
  performanceId: string;
  /** Changes when a batch finishes, so the list reloads. */
  refreshKey: string;
}) {
  const { t } = useTranslation();
  const [query, setQuery] = useState('');
  const [term, setTerm] = useState('');
  const [page, setPage] = useState(0);
  const [guests, setGuests] = useState<Page<GuestListEntry> | null>(null);
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);
  const [adding, setAdding] = useState(false);
  const [version, setVersion] = useState(0);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setTerm(query.trim());
      setPage(0);
    }, 300);
    return () => window.clearTimeout(timer);
  }, [query]);

  const load = useCallback(
    (signal: AbortSignal) => {
      setLoading(true);
      return getConcertGuestList(performanceId, page, pageSize, signal, 'organizer', {
        query: term,
      })
        .then((result) => {
          setGuests(result);
          setFailed(false);
        })
        .catch((failure) => {
          if (!isRequestCanceled(failure) && !signal.aborted) setFailed(true);
        })
        .finally(() => {
          if (!signal.aborted) setLoading(false);
        });
    },
    [performanceId, page, term],
  );

  useEffect(() => {
    const controller = new AbortController();
    void load(controller.signal);
    return () => controller.abort();
  }, [load, version, refreshKey]);

  return (
    <Card
      title={t('event-content:guestsListTitle')}
      headingLevel={3}
      className="guest-list-card"
      action={
        <Button
          variant="primary"
          icon={<Plus aria-hidden size={16} />}
          onClick={() => setAdding(true)}
        >
          {t('event-content:guestsAdd')}
        </Button>
      }
    >
      <div className="guest-list-search">
        <Field label={t('event-content:guestsSearch')}>
          <TextInput
            type="search"
            value={query}
            placeholder={t('event-content:guestsSearchPlaceholder')}
            onChange={(event) => setQuery(event.target.value)}
          />
        </Field>
      </div>
      {failed ? (
        <Callout
          tone="danger"
          role="alert"
          title={t('event-content:guestsListFailed')}
          actions={
            <Button size="sm" onClick={() => setVersion((current) => current + 1)}>
              {t('event-content:guestsRetry')}
            </Button>
          }
        />
      ) : null}
      <DataTable
        caption={t('event-content:guestsListTitle')}
        loading={loading && !guests}
        filtered={Boolean(term)}
        onClearFilters={() => setQuery('')}
        rows={guests?.content ?? []}
        rowKey={(guest) => guest.id}
        empty={<p>{t('event-content:guestsNone')}</p>}
        filteredEmpty={<p>{t('event-content:guestsNoMatches')}</p>}
        pagination={
          guests
            ? {
                page: guests.number,
                size: guests.size,
                total: guests.totalElements,
                onPageChange: setPage,
              }
            : undefined
        }
        columns={[
          {
            key: 'guest',
            header: t('admin:adminGuestImportsPage_khachMoi'),
            cell: (guest) => (
              <span className="guest-log-result">
                {guest.fullName}
                <small>{guest.phone}</small>
              </span>
            ),
          },
          {
            key: 'category',
            header: t('admin:adminGuestImportsPage_hang'),
            cell: (guest) => guest.category ?? '—',
          },
          {
            key: 'sponsor',
            header: t('sponsor'),
            cell: (guest) => guest.sponsorName ?? '—',
          },
          {
            key: 'status',
            header: t('admin:adminGuestImportsPage_trangThai'),
            cell: (guest) =>
              guest.active
                ? t('admin:adminGuestImportsPage_hieuLuc')
                : t('admin:adminGuestImportsPage_daHuy'),
          },
          {
            key: 'checkin',
            header: t('admin:adminGuestImportsPage_checkIn'),
            cell: (guest) =>
              guest.checkedInAt
                ? dateTime.format(new Date(guest.checkedInAt))
                : t('admin:adminGuestImportsPage_chuaVao'),
          },
        ]}
      />
      {adding ? (
        <AddGuestDialog
          performanceId={performanceId}
          onClose={() => setAdding(false)}
          onAdded={() => {
            setAdding(false);
            setVersion((current) => current + 1);
          }}
        />
      ) : null}
    </Card>
  );
}
