import { WorkspaceSelect } from '../../components/WorkspaceSelect';
import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { SaleDraft, SaleGroup } from '../../api/performanceManagement';
import type { MapSection, Seat } from '../../api/performances';
import { formatMoney } from '../../data/formatters';
import {
  assignSeatsToGroup,
  mapBounds,
  mapSeatRadius,
  sectionViewBox,
} from '../../features/performance/layoutTools';
import { Button, Callout, Card, ConfirmDialog } from '../../components/ui';

const rowBatchSize = 20;

/** Where the "Assign seats" shortcut should land: the ticket type's pool and its section. */
export type SeatAssignTarget = { groupId: string; sectionId: string; name: string };

export function PerformanceSeatAssignments({
  sections,
  sale,
  setSale,
  readOnly,
  onAddTicketType,
  target,
}: {
  sections: MapSection[];
  sale: SaleDraft;
  setSale: (sale: SaleDraft) => void;
  readOnly: boolean;
  onAddTicketType?: () => void;
  target?: SeatAssignTarget | null;
}) {
  const { t } = useTranslation();
  const [sectionId, setSectionId] = useState('');
  const [groupId, setGroupId] = useState('');
  const [visibleRows, setVisibleRows] = useState(rowBatchSize);
  const [repricing, setRepricing] = useState<SaleGroup['seats'] | null>(null);
  const [assignmentMessage, setAssignmentMessage] = useState('');
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    if (!target) return;
    setSectionId(target.sectionId);
    setGroupId(target.groupId);
    setVisibleRows(rowBatchSize);
    setAssignmentMessage(t('performances:assignSeatsReady', { name: target.name }));
    heading.current?.focus();
  }, [target, t]);
  const section = sections.find((item) => item.id === sectionId) ?? sections[0];
  if (!section) return null;

  const poolSeats = new Set(
    sale.groups.flatMap((group) => (group.kind === 'ASSIGNED' ? group.seats.map((s) => s.id) : [])),
  );
  const groups = sale.groups.filter(
    (group) => group.sectionId === section.id && group.kind === 'ASSIGNED',
  );
  const activeGroup = groups.find((group) => group.id === groupId) ?? groups[0];
  const groupBySeat = new Map(
    groups.flatMap((group) => group.seats.map((seat) => [seat.id, group.id] as const)),
  );
  const rows = section.rows.slice(0, visibleRows);
  const bounds = mapBounds(section.points);
  const radius = mapSeatRadius(section.rows, bounds);
  const remaining = section.rows.flatMap((row) =>
    row.seats
      .filter((seat) => !seat.blocked && !groupBySeat.has(seat.id))
      .map((seat) => seatRecord(seat, row.label)),
  );
  const disabled = readOnly || !activeGroup;
  const groupLabels = new Map(
    groups.map((group, index) => {
      const names = sale.offers
        .filter((offer) => offer.groupId === group.id && offer.name.trim())
        .map((offer) => `${offer.name} · ${formatMoney(offer.price, 'VND')}`);
      return [
        group.id,
        names.join(' / ') || t('performances:unnamedInventoryGroup', { index: index + 1 }),
      ];
    }),
  );
  const groupColors = new Map(groups.map((group, index) => [group.id, index % 5]));

  function assign(seats: SaleGroup['seats'], target: string | null) {
    setSale({ ...sale, groups: assignSeatsToGroup(sale.groups, section.id, seats, target) });
  }

  function reprice(seats: SaleGroup['seats']) {
    if (!activeGroup || readOnly) return;
    setRepricing(seats);
  }

  function confirmReprice() {
    if (!activeGroup || !repricing) return;
    assign(repricing, activeGroup.id);
    setAssignmentMessage(
      t('performances:setupAssignedCount', {
        count: repricing.length,
        name: groupLabels.get(activeGroup.id) ?? '',
      }),
    );
    setRepricing(null);
  }

  function hasDifferentPrice(seats: Seat[]) {
    return seats.some(
      (seat) =>
        !seat.blocked && groupBySeat.has(seat.id) && groupBySeat.get(seat.id) !== activeGroup?.id,
    );
  }

  function toggleSeat(seat: Seat, rowLabel: string) {
    if (disabled || seat.blocked || !activeGroup) return;
    assign(
      [seatRecord(seat, rowLabel)],
      groupBySeat.get(seat.id) === activeGroup.id ? null : activeGroup.id,
    );
  }

  function seatState(seat: Seat) {
    return seat.blocked
      ? t('performances:blockedSeatLabel')
      : (groupLabels.get(groupBySeat.get(seat.id) ?? '') ?? t('performances:unassignedSeat'));
  }

  return (
    <Card
      className="performance-seat-assignments"
      id="performance-seat-assignment"
      aria-label={t('performances:seatAssignment')}
    >
      <h4 ref={heading} tabIndex={-1}>
        {t('performances:seatAssignment')}
      </h4>
      <div className="performance-options">
        <label>
          {t('performances:seatingSection')}
          <WorkspaceSelect
            label={t('performances:seatingSection')}
            value={section.id}
            onChange={(value) => {
              setSectionId(value);
              setGroupId('');
              setVisibleRows(rowBatchSize);
              setAssignmentMessage('');
            }}
            options={sections.map((zone) => {
              const without = zone.rows
                .flatMap((row) => row.seats)
                .filter((seat) => !seat.blocked && !poolSeats.has(seat.id)).length;
              return {
                value: zone.id,
                label: `${zone.label} · ${t('performance-layout:zoneWithoutPool', { count: without })}`,
              };
            })}
          />
        </label>
      </div>
      {!readOnly && groups.length === 0 && (
        <Callout
          tone="info"
          title={t('performances:assignNeedsTicketType')}
          actions={
            onAddTicketType && (
              <Button onClick={onAddTicketType}>{t('performances:backToTicketTypes')}</Button>
            )
          }
        />
      )}
      {!readOnly && groups.length > 0 && (
        <>
          <div className="performance-options">
            <label>
              {t('performances:assignSeatsTo')}
              <WorkspaceSelect
                label={t('performances:assignSeatsTo')}
                value={activeGroup?.id ?? ''}
                onChange={(value) => {
                  setGroupId(value);
                  setAssignmentMessage('');
                }}
                options={Array.from(groupLabels, ([value, label]) => ({ value, label }))}
              />
            </label>
          </div>
          <p>{t('performances:seatAssignmentHelp')}</p>
        </>
      )}
      {assignmentMessage && <Callout tone="success" role="status" title={assignmentMessage} />}
      {(groups.length > 0 || remaining.length > 0) && (
        <ul className="performance-seat-legend" aria-label={t('performances:seatCoverage')}>
          {groups.map((group) => (
            <li key={group.id}>
              <span
                className="performance-seat-swatch"
                data-ticket-color={groupColors.get(group.id)}
                aria-hidden="true"
              />
              {groupLabels.get(group.id)} ·{' '}
              {t('performances:seatCountValue', { count: group.capacity })}
            </li>
          ))}
          {remaining.length > 0 && (
            <li>
              <span className="performance-seat-swatch" aria-hidden="true" />
              {t('performances:unassignedSeatCount', { count: remaining.length })}
            </li>
          )}
        </ul>
      )}
      {rows.length > 0 && (
        <svg
          className="performance-map performance-assignment-map"
          viewBox={sectionViewBox(bounds)}
          aria-hidden="true"
        >
          <polygon
            className="performance-map-area"
            points={section.points.map(({ x, y }) => `${x},${y}`).join(' ')}
          />
          {rows.flatMap((row) =>
            row.seats.map((seat) => {
              const currentGroup = groupBySeat.get(seat.id);
              return (
                <g key={seat.id}>
                  <circle
                    className="performance-assignment-seat"
                    data-seat-id={seat.id}
                    data-ticket-color={groupColors.get(currentGroup ?? '')}
                    data-current={Boolean(activeGroup && currentGroup === activeGroup.id)}
                    data-disabled={disabled || seat.blocked}
                    data-blocked={seat.blocked}
                    cx={seat.x}
                    cy={seat.y}
                    r={radius}
                    onClick={() => toggleSeat(seat, row.label)}
                  >
                    <title>
                      {t('performances:seat', { row: row.label, seat: seat.label })} ·{' '}
                      {seatState(seat)}
                    </title>
                  </circle>
                  {radius >= 4 && seat.label.length <= 3 && (
                    <text className="performance-map-label" x={seat.x} y={seat.y} fontSize={radius}>
                      {seat.label}
                    </text>
                  )}
                </g>
              );
            }),
          )}
        </svg>
      )}
      {!readOnly && groups.length > 0 && (
        <div className="performance-options">
          {remaining.length > 0 && (
            <Button
              type="button"
              disabled={disabled}
              onClick={() => activeGroup && assign(remaining, activeGroup.id)}
            >
              {t('performances:assignRemainingSection')}
            </Button>
          )}
          {section.rows.some((row) => hasDifferentPrice(row.seats)) && (
            <Button
              type="button"
              disabled={disabled}
              onClick={() =>
                reprice(
                  section.rows.flatMap((row) =>
                    row.seats
                      .filter((seat) => !seat.blocked)
                      .map((seat) => seatRecord(seat, row.label)),
                  ),
                )
              }
            >
              {t('performances:setupRepriceSection')}
            </Button>
          )}
        </div>
      )}
      <div className="performance-rows">
        {rows.map((row) => {
          const unassigned = row.seats.filter((seat) => !seat.blocked && !groupBySeat.has(seat.id));
          return (
            <div
              className="performance-assignment-row"
              key={row.id}
              role="group"
              aria-label={t('performances:row', { row: row.label })}
            >
              <div className="performance-actions">
                <strong>{t('performances:row', { row: row.label })}</strong>
                {!readOnly && groups.length > 0 && (
                  <div className="performance-options">
                    <Button
                      type="button"
                      disabled={disabled || !unassigned.length}
                      onClick={() =>
                        activeGroup &&
                        assign(
                          unassigned.map((seat) => seatRecord(seat, row.label)),
                          activeGroup.id,
                        )
                      }
                    >
                      {t('performances:assignRemainingRow', { row: row.label })}
                    </Button>
                    {hasDifferentPrice(row.seats) && (
                      <Button
                        type="button"
                        disabled={disabled}
                        onClick={() =>
                          reprice(
                            row.seats
                              .filter((seat) => !seat.blocked)
                              .map((seat) => seatRecord(seat, row.label)),
                          )
                        }
                      >
                        {t('performances:setupRepriceRow', { row: row.label })}
                      </Button>
                    )}
                  </div>
                )}
              </div>
              <div className="performance-options">
                {row.seats.map((seat) => {
                  const currentGroup = groupBySeat.get(seat.id);
                  return (
                    <Button
                      type="button"
                      key={seat.id}
                      size="sm"
                      data-ticket-color={groupColors.get(currentGroup ?? '')}
                      disabled={disabled || seat.blocked}
                      aria-pressed={Boolean(activeGroup && currentGroup === activeGroup.id)}
                      aria-label={t('performances:seat', { row: row.label, seat: seat.label })}
                      aria-description={seatState(seat)}
                      title={seatState(seat)}
                      onClick={() => toggleSeat(seat, row.label)}
                      className="performance-assignment-choice"
                    >
                      {seat.label}
                    </Button>
                  );
                })}
              </div>
            </div>
          );
        })}
      </div>
      {section.rows.length > visibleRows && (
        <Button type="button" onClick={() => setVisibleRows((count) => count + rowBatchSize)}>
          {t('performances:moreRows')}
        </Button>
      )}
      {repricing && (
        <ConfirmDialog
          title={t('performances:confirmTitle')}
          description={t('performances:setupConfirmReprice', { count: repricing.length })}
          confirmLabel={t('performances:confirmContinue')}
          onClose={() => setRepricing(null)}
          onConfirm={confirmReprice}
        />
      )}
    </Card>
  );
}

function seatRecord(seat: Seat, rowLabel: string) {
  return { id: seat.id, rowLabel, seatLabel: seat.label, blocked: seat.blocked };
}
