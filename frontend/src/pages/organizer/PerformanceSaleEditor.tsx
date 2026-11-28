import { ChevronDown, ChevronRight, MoreHorizontal, Plus } from 'lucide-react';
import { useEffect, useId, useRef, useState, type FormEvent, type KeyboardEvent } from 'react';
import { useTranslation } from 'react-i18next';
import type {
  DraftLayout,
  ManagedPerformance,
  SaleDraft,
  SaleGroup,
  SaleOffer,
} from '../../api/performanceManagement';
import { MoneyInput } from '../../components/admin/MoneyInput';
import { WorkspaceSelect } from '../../components/WorkspaceSelect';
import { currency } from '../../data/formatters';
import { assignSeatsToGroup } from '../../features/performance/layoutTools';
import {
  applyPreset,
  saleOpeningInstant,
  venueDate,
} from '../../features/performance/saleWindowPresets';
import { PerformanceTicketTypeFields } from './PerformanceTicketTypeFields';
import type { OfferDateField, OfferDates } from './performanceSaleReview';
import type { SeatAssignTarget } from './PerformanceSeatAssignments';
import { followsSaleWindow, hasOwnWindow, setOwnWindow } from './performanceSaleWindow';
import './PerformanceTickets.css';

type PoolForm = 'ga' | 'seated' | null;

export function PerformanceSaleEditor({
  sale,
  setSale,
  layout,
  performance,
  immutable,
  disabled,
  editedDates,
  dateErrors,
  onDateChange,
  onResetDates,
  onAssignSeats,
}: {
  sale: SaleDraft;
  setSale: (sale: SaleDraft) => void;
  layout: DraftLayout | null;
  performance: ManagedPerformance;
  immutable: boolean;
  disabled: boolean;
  editedDates: OfferDates;
  dateErrors: OfferDates;
  onDateChange: (id: string, field: OfferDateField, value: string) => void;
  onResetDates: (offer: SaleOffer) => void;
  onAssignSeats?: (target?: SeatAssignTarget) => void;
}) {
  const { t } = useTranslation();
  const idPrefix = useId();
  const [form, setForm] = useState<PoolForm>(null);
  const [collapsed, setCollapsed] = useState<Set<string>>(new Set());
  const [editing, setEditing] = useState('');
  const [earlyBirdError, setEarlyBirdError] = useState({ group: '', message: '' });
  const [seatedAdded, setSeatedAdded] = useState<SeatAssignTarget | null>(null);
  const sections = layout?.sections ?? [];
  const availableGaSections = sections.filter(
    (section) =>
      section.kind === 'GA' && !sale.groups.some((group) => group.sectionId === section.id),
  );
  const seatSections = sections.filter((section) => section.kind === 'ASSIGNED');
  const canAddGa = !layout || availableGaSections.length > 0;
  const canAddSeated = seatSections.length > 0;

  function addPool(group: SaleGroup, offer: SaleOffer, seats?: SaleGroup['seats']) {
    const groups = [...sale.groups, group];
    setSale({
      ...sale,
      groups:
        seats && group.sectionId
          ? assignSeatsToGroup(groups, group.sectionId, seats, group.id)
          : groups,
      offers: [...sale.offers, offer],
    });
    setEditing('');
    setForm(null);
    setSeatedAdded(
      group.kind === 'ASSIGNED' && group.sectionId
        ? { groupId: group.id, sectionId: group.sectionId, name: offer.name }
        : null,
    );
  }

  function updateGroup(next: SaleGroup) {
    setSale({ ...sale, groups: sale.groups.map((group) => (group.id === next.id ? next : group)) });
  }

  function updateOffer(id: string, patch: Partial<SaleOffer>) {
    setSale({
      ...sale,
      offers: sale.offers.map((entry) => (entry.id === id ? { ...entry, ...patch } : entry)),
    });
  }

  function addOffer(groupId: string) {
    const offer = newOffer(groupId, performance, '', 0);
    setSale({ ...sale, offers: [...sale.offers, offer] });
    setEditing(offer.id);
    setCollapsed((current) => {
      const next = new Set(current);
      next.delete(groupId);
      return next;
    });
  }

  /** A second ticket type in the same pool that sells at the early price until the middle of the sale. */
  function addEarlyBird(offer: SaleOffer) {
    const opens = performance.saleStartAt ? Date.parse(performance.saleStartAt) : Date.now();
    const middle = new Date((opens + Date.parse(performance.saleEndAt)) / 2).toISOString();
    const result = applyPreset('early', performance, {
      date: venueDate(middle, performance.timezone),
    });
    if (!result.ok) {
      setEarlyBirdError({ group: offer.groupId, message: t('performances:presetEmpty') });
      return;
    }
    setEarlyBirdError({ group: '', message: '' });
    const early = {
      ...newOffer(
        offer.groupId,
        performance,
        t('performances:earlyBirdName', { name: offer.name }).trim(),
        offer.price,
      ),
      ...result.window,
      minPerOrder: offer.minPerOrder,
    };
    setOwnWindow(early.id, true);
    setSale({ ...sale, offers: [...sale.offers, early] });
    setEditing(early.id);
  }

  const offersByGroup = new Map<string, string[]>();
  for (const offer of sale.offers) {
    if (!offer.name.trim()) continue;
    const names = offersByGroup.get(offer.groupId) ?? [];
    names.push(offer.name);
    offersByGroup.set(offer.groupId, names);
  }
  const labels = new Map<string, number>();
  for (const group of sale.groups)
    labels.set(group.sectionLabel, (labels.get(group.sectionLabel) ?? 0) + 1);

  function groupOptionLabel(group: SaleGroup, index: number) {
    const fallback = t('performances:unnamedInventoryGroup', { index: index + 1 });
    if (!group.sectionLabel) return fallback;
    if (labels.get(group.sectionLabel) === 1) return group.sectionLabel;
    return `${group.sectionLabel} · ${offersByGroup.get(group.id)?.join(' / ') || fallback}`;
  }

  const poolOptions = sale.groups.map((group, index) => ({
    value: group.id,
    label: groupOptionLabel(group, index),
  }));

  return (
    <section className="ticket-pools" aria-labelledby={`${idPrefix}-pools`}>
      <header className="ticket-section-header">
        <div>
          <h4 id={`${idPrefix}-pools`}>{t('performances:inventoryAndPricing')}</h4>
          <details className="ticket-help">
            <summary>{t('performances:howPoolsWork')}</summary>
            <p>{t('performances:howPoolsWorkBody')}</p>
          </details>
        </div>
        {!immutable && (
          <div className="ticket-toolbar">
            {canAddGa && (
              <button
                type="button"
                className="button button-secondary"
                disabled={disabled}
                aria-expanded={form === 'ga'}
                onClick={() => setForm(form === 'ga' ? null : 'ga')}
              >
                <Plus size={16} aria-hidden />
                {layout ? t('performances:addStandingPool') : t('performances:addGeneralAdmission')}
              </button>
            )}
            {canAddSeated && (
              <button
                type="button"
                className="button button-secondary"
                disabled={disabled}
                aria-expanded={form === 'seated'}
                onClick={() => setForm(form === 'seated' ? null : 'seated')}
              >
                <Plus size={16} aria-hidden />
                {t('performances:addSeatedTicketType')}
              </button>
            )}
          </div>
        )}
      </header>
      {immutable && <p className="ticket-muted">{t('performances:poolFixedAfterRelease')}</p>}
      {!immutable && form === 'ga' && canAddGa && (
        <AddGeneralAdmission
          layoutSections={layout ? availableGaSections : null}
          performance={performance}
          disabled={disabled}
          onAdd={addPool}
          onCancel={() => setForm(null)}
        />
      )}
      {!immutable && form === 'seated' && canAddSeated && (
        <AddSeatedType
          sections={seatSections}
          groups={sale.groups}
          performance={performance}
          disabled={disabled}
          onAdd={addPool}
          onCancel={() => setForm(null)}
        />
      )}
      {seatedAdded &&
        onAssignSeats &&
        sale.groups.some((group) => group.id === seatedAdded.groupId) && (
          <p role="status" className="ticket-success">
            {t('performances:seatedTypeAdded', { name: seatedAdded.name })}{' '}
            <button
              type="button"
              className="button button-secondary"
              onClick={() => {
                onAssignSeats(seatedAdded);
                setSeatedAdded(null);
              }}
            >
              {t('performances:assignSeatsTab')}
            </button>
          </p>
        )}
      {sale.groups.length === 0 && form === null && (
        <p className="ticket-empty">{t('performances:noPools')}</p>
      )}
      <ul className="ticket-pool-list">
        {sale.groups.map((group, index) => {
          const current = sections.find((section) => section.id === group.sectionId);
          const members = sale.offers.filter((offer) => offer.groupId === group.id);
          const open = !collapsed.has(group.id);
          const title = group.sectionLabel || groupOptionLabel(group, index);
          const bodyId = `${idPrefix}-pool-${group.id}`;
          return (
            <li key={group.id} className="ticket-pool">
              <div className="ticket-pool-header">
                <button
                  type="button"
                  className="ticket-pool-toggle"
                  aria-expanded={open}
                  aria-controls={bodyId}
                  onClick={() =>
                    setCollapsed((currentSet) => {
                      const next = new Set(currentSet);
                      if (open) next.add(group.id);
                      else next.delete(group.id);
                      return next;
                    })
                  }
                >
                  {open ? (
                    <ChevronDown size={18} aria-hidden />
                  ) : (
                    <ChevronRight size={18} aria-hidden />
                  )}
                  <span className="ticket-pool-title">
                    <strong>{title}</strong>
                    <small>
                      {group.kind === 'ASSIGNED'
                        ? t('performances:poolKindSeats')
                        : t('performances:poolKindStanding')}
                      {' · '}
                      {group.kind === 'ASSIGNED'
                        ? t('performances:seatCountValue', { count: group.capacity })
                        : t('performances:placeCount', { count: group.capacity })}
                      {' · '}
                      {t('performances:ticketTypeCount', { count: members.length })}
                    </small>
                  </span>
                </button>
                {!immutable && (
                  <button
                    type="button"
                    className="button button-secondary"
                    disabled={disabled}
                    aria-label={t('performances:addTicketTypeTo', { pool: title })}
                    onClick={() => addOffer(group.id)}
                  >
                    <Plus size={16} aria-hidden />
                    {t('performances:addTicketType')}
                  </button>
                )}
              </div>
              <div id={bodyId} className="ticket-pool-body" hidden={!open}>
                <fieldset className="ticket-pool-settings" disabled={disabled} aria-label={title}>
                  {layout && (
                    <label>
                      {t('performances:poolSection')}
                      <WorkspaceSelect
                        label={t('performances:poolSection')}
                        disabled={immutable}
                        value={current ? (group.sectionId ?? '') : ''}
                        placeholder={t('performances:selectSectionShort')}
                        onChange={(value) => {
                          const section = sections.find((entry) => entry.id === value);
                          if (!section || section.id === group.sectionId) return;
                          updateGroup({
                            ...group,
                            sectionId: section.id,
                            sectionLabel: section.label,
                            seats: [],
                            capacity: section.kind === 'GA' ? group.capacity : 0,
                          });
                        }}
                        options={sections
                          .filter(
                            (entry) =>
                              entry.kind === group.kind &&
                              (entry.kind === 'ASSIGNED' ||
                                !sale.groups.some(
                                  (other) => other.sectionId === entry.id && other.id !== group.id,
                                )),
                          )
                          .map(({ id, label }) => ({ value: id, label }))}
                      />
                    </label>
                  )}
                  {!layout && (
                    <label>
                      {t('performances:name')}
                      <input
                        disabled={immutable}
                        maxLength={200}
                        value={group.sectionLabel}
                        onChange={(change) =>
                          updateGroup({ ...group, sectionLabel: change.target.value })
                        }
                      />
                    </label>
                  )}
                  {group.kind === 'GA' && (
                    <label>
                      {t('performances:capacity')}
                      <input
                        disabled={immutable}
                        type="number"
                        min={1}
                        max={maxCapacity}
                        step={1}
                        value={group.capacity || ''}
                        onChange={(event) =>
                          updateGroup({ ...group, capacity: Number(event.target.value) })
                        }
                      />
                    </label>
                  )}
                  {group.kind === 'ASSIGNED' && current && onAssignSeats && (
                    <button
                      type="button"
                      className="button button-secondary"
                      onClick={() =>
                        onAssignSeats({
                          groupId: group.id,
                          sectionId: current.id,
                          name: offersByGroup.get(group.id)?.join(' / ') || title,
                        })
                      }
                    >
                      {t('performances:assignSeatsTab')}
                    </button>
                  )}
                  {!immutable && (
                    <button
                      type="button"
                      className="button button-secondary ticket-danger"
                      onClick={() => {
                        setSale({
                          ...sale,
                          groups: sale.groups.filter((entry) => entry.id !== group.id),
                          offers: sale.offers.filter((entry) => entry.groupId !== group.id),
                        });
                      }}
                    >
                      {t('performances:removePool')}
                    </button>
                  )}
                </fieldset>
                {layout && !current && (
                  <p role="alert" className="ticket-notice">
                    {t('performances:inventoryGroupMissingSection')}
                  </p>
                )}
                {members.length > 1 && (
                  <p className="ticket-muted">{t('performances:poolSharedHelp')}</p>
                )}
                {members.length === 0 ? (
                  <p className="ticket-empty">{t('performances:noTicketTypes')}</p>
                ) : (
                  <ul className="ticket-rows">
                    {members.map((offer) => (
                      <TicketRow
                        key={offer.id}
                        offer={offer}
                        group={group}
                        groups={poolOptions}
                        performance={performance}
                        immutable={immutable}
                        disabled={disabled}
                        editing={editing === offer.id}
                        editedDates={editedDates}
                        dateErrors={dateErrors}
                        onToggle={() => setEditing(editing === offer.id ? '' : offer.id)}
                        onChange={(patch) => updateOffer(offer.id, patch)}
                        onDateChange={(field, value) => onDateChange(offer.id, field, value)}
                        onResetDates={() => onResetDates(offer)}
                        onAddEarlyBird={() => addEarlyBird(offer)}
                        onRemove={() =>
                          setSale({
                            ...sale,
                            offers: sale.offers.filter((entry) => entry.id !== offer.id),
                          })
                        }
                      />
                    ))}
                  </ul>
                )}
                {earlyBirdError.group === group.id && (
                  <p role="alert" className="ticket-notice">
                    {earlyBirdError.message}
                  </p>
                )}
              </div>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

function TicketRow({
  offer,
  group,
  groups,
  performance,
  immutable,
  disabled,
  editing,
  editedDates,
  dateErrors,
  onToggle,
  onChange,
  onDateChange,
  onResetDates,
  onAddEarlyBird,
  onRemove,
}: {
  offer: SaleOffer;
  group: SaleGroup;
  groups: { value: string; label: string }[];
  performance: ManagedPerformance;
  immutable: boolean;
  disabled: boolean;
  editing: boolean;
  editedDates: OfferDates;
  dateErrors: OfferDates;
  onToggle: () => void;
  onChange: (patch: Partial<SaleOffer>) => void;
  onDateChange: (field: OfferDateField, value: string) => void;
  onResetDates: () => void;
  onAddEarlyBird: () => void;
  onRemove: () => void;
}) {
  const { t } = useTranslation();
  const editorId = useId();
  const name = offer.name || t('performances:offer');
  const [ownFlag, setOwnFlag] = useState(() => hasOwnWindow(offer, performance));
  const own = ownFlag || !followsSaleWindow(offer, performance);
  const items = [
    { value: 'edit', label: editing ? t('performances:doneEditing') : t('performances:edit') },
    ...(immutable
      ? []
      : [
          { value: 'earlyBird', label: t('performances:addEarlyBird') },
          { value: 'remove', label: t('performances:remove'), destructive: true },
        ]),
  ];
  return (
    <li className="ticket-row" data-editing={editing}>
      <div className="ticket-row-summary">
        <button
          type="button"
          className="ticket-row-name"
          aria-expanded={editing}
          aria-controls={editorId}
          onClick={onToggle}
        >
          <strong>{name}</strong>
          {own && <small>{t('performances:ownWindowBadge')}</small>}
        </button>
        <span className="ticket-row-price">
          {offer.price > 0 ? currency.format(offer.price) : '–'}
        </span>
        <label className="ticket-switch">
          <input
            type="checkbox"
            role="switch"
            checked={offer.active}
            disabled={disabled}
            aria-label={t('performances:activeFor', { name })}
            onChange={(event) => onChange({ active: event.target.checked })}
          />
          <span>{t('performances:ticketOnSale')}</span>
        </label>
        <span className="ticket-row-minimum">
          {t('performances:minShort', { count: offer.minPerOrder ?? 1 })}
        </span>
        <RowMenu
          label={t('performances:actionsFor', { name })}
          items={items}
          disabled={disabled}
          onSelect={(value) => {
            if (value === 'edit') onToggle();
            else if (value === 'earlyBird') onAddEarlyBird();
            else onRemove();
          }}
        />
      </div>
      <div id={editorId} hidden={!editing} className="ticket-row-editor">
        {editing && (
          <fieldset disabled={disabled} className="ticket-editor-fieldset" aria-label={name}>
            <PerformanceTicketTypeFields
              offer={offer}
              group={group}
              groups={groups}
              performance={performance}
              immutable={immutable}
              editedDates={editedDates}
              dateErrors={dateErrors}
              onChange={onChange}
              onDateChange={onDateChange}
              onResetDates={onResetDates}
              own={own}
              onOwnChange={(next) => {
                setOwnFlag(next);
                setOwnWindow(offer.id, next);
              }}
            />
          </fieldset>
        )}
      </div>
    </li>
  );
}

function RowMenu({
  label,
  items,
  disabled,
  onSelect,
}: {
  label: string;
  items: { value: string; label: string; destructive?: boolean }[];
  disabled: boolean;
  onSelect: (value: string) => void;
}) {
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);

  const menuItems = () =>
    Array.from(root.current?.querySelectorAll<HTMLButtonElement>('[role="menuitem"]') ?? []);

  useEffect(() => {
    if (open) menuItems()[0]?.focus();
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const close = (event: MouseEvent) => {
      if (!root.current?.contains(event.target as Node)) setOpen(false);
    };
    document.addEventListener('mousedown', close);
    return () => document.removeEventListener('mousedown', close);
  }, [open]);

  function move(event: KeyboardEvent<HTMLDivElement>) {
    if (!open) return;
    if (event.key === 'Escape') {
      event.preventDefault();
      setOpen(false);
      trigger.current?.focus();
      return;
    }
    const entries = menuItems();
    const index = entries.indexOf(document.activeElement as HTMLButtonElement);
    let next = -1;
    if (event.key === 'ArrowDown') next = (index + 1) % entries.length;
    else if (event.key === 'ArrowUp') next = (index <= 0 ? entries.length : index) - 1;
    else if (event.key === 'Home') next = 0;
    else if (event.key === 'End') next = entries.length - 1;
    if (next < 0) return;
    event.preventDefault();
    entries[next]?.focus();
  }

  return (
    <div
      className="ticket-menu"
      ref={root}
      onKeyDown={move}
      onBlur={(event) => {
        if (open && !root.current?.contains(event.relatedTarget as Node | null)) setOpen(false);
      }}
    >
      <button
        type="button"
        ref={trigger}
        className="button button-secondary ticket-menu-trigger"
        aria-label={label}
        aria-haspopup="menu"
        aria-expanded={open}
        disabled={disabled}
        onClick={() => setOpen((current) => !current)}
      >
        <MoreHorizontal size={18} aria-hidden />
      </button>
      {open && (
        <div className="ticket-menu-popover" role="menu" aria-label={label}>
          {items.map((item) => (
            <button
              key={item.value}
              type="button"
              role="menuitem"
              tabIndex={-1}
              className={item.destructive ? 'is-destructive' : undefined}
              onClick={() => {
                setOpen(false);
                onSelect(item.value);
              }}
            >
              {item.label}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

function AddGeneralAdmission({
  layoutSections,
  performance,
  disabled,
  onAdd,
  onCancel,
}: {
  layoutSections: { id: string; label: string }[] | null;
  performance: ManagedPerformance;
  disabled: boolean;
  onAdd: (group: SaleGroup, offer: SaleOffer) => void;
  onCancel: () => void;
}) {
  const { t } = useTranslation();
  const [area, setArea] = useState('');
  const [price, setPrice] = useState(0);
  const candidate = layoutSections?.find((section) => section.id === area) ?? layoutSections?.[0];

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const values = new FormData(event.currentTarget);
    const name = String(values.get('name') ?? '').trim();
    const capacity = Number(values.get('capacity'));
    if (!name || (layoutSections && !candidate) || !validCapacity(capacity) || !validPrice(price))
      return;
    const id = window.crypto.randomUUID();
    onAdd(
      {
        id,
        sectionId: candidate?.id ?? null,
        sectionLabel: candidate?.label ?? name,
        kind: 'GA',
        capacity,
        seats: [],
      },
      newOffer(id, performance, name, price),
    );
  }

  return (
    <form
      className="ticket-add-form"
      onSubmit={submit}
      aria-label={t('performances:addGeneralAdmissionTicket')}
    >
      <fieldset disabled={disabled}>
        {layoutSections && (
          <label>
            {t('performances:sections')}
            <WorkspaceSelect
              name="sectionId"
              label={t('performances:sections')}
              value={candidate?.id ?? ''}
              onChange={setArea}
              required
              options={layoutSections.map(({ id, label }) => ({ value: id, label }))}
            />
          </label>
        )}
        <label>
          {t('performances:ticketTypeName')}
          <input name="name" required maxLength={200} pattern={`.*\\S.*`} />
        </label>
        <label>
          {t('performances:capacity')}
          <input name="capacity" type="number" min={1} max={maxCapacity} step={1} required />
        </label>
        <label>
          {t('performances:price')}
          <MoneyInput name="price" required max={maxPrice} value={price} onValueChange={setPrice} />
        </label>
        <div className="ticket-form-actions">
          <button type="button" className="button button-secondary" onClick={onCancel}>
            {t('performances:cancel')}
          </button>
          <button className="button button-primary">
            {t('performances:addGeneralAdmissionTicket')}
          </button>
        </div>
      </fieldset>
    </form>
  );
}

function AddSeatedType({
  sections,
  groups,
  performance,
  disabled,
  onAdd,
  onCancel,
}: {
  sections: NonNullable<DraftLayout['sections']>;
  groups: SaleGroup[];
  performance: ManagedPerformance;
  disabled: boolean;
  onAdd: (group: SaleGroup, offer: SaleOffer, seats?: SaleGroup['seats']) => void;
  onCancel: () => void;
}) {
  const { t } = useTranslation();
  const [sectionId, setSectionId] = useState('');
  const [price, setPrice] = useState(0);
  const [applyRemaining, setApplyRemaining] = useState(false);
  const section = sections.find((entry) => entry.id === sectionId) ?? sections[0];
  const assigned = new Set(
    groups.flatMap((group) =>
      group.kind === 'ASSIGNED' ? group.seats.map((seat) => seat.id) : [],
    ),
  );
  const remaining = section.rows.flatMap((row) =>
    row.seats
      .filter((seat) => !seat.blocked && !assigned.has(seat.id))
      .map((seat) => ({
        id: seat.id,
        rowLabel: row.label,
        seatLabel: seat.label,
        blocked: seat.blocked,
      })),
  );

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const name = String(new FormData(event.currentTarget).get('name') ?? '').trim();
    if (!name || !validPrice(price)) return;
    const id = window.crypto.randomUUID();
    onAdd(
      {
        id,
        sectionId: section.id,
        sectionLabel: section.label,
        kind: 'ASSIGNED',
        capacity: 0,
        seats: [],
      },
      newOffer(id, performance, name, price),
      applyRemaining && remaining.length ? remaining : undefined,
    );
  }

  return (
    <form
      className="ticket-add-form"
      onSubmit={submit}
      aria-label={t('performances:addSeatedTicketType')}
    >
      <fieldset disabled={disabled}>
        <label>
          {t('performances:seatingSection')}
          <WorkspaceSelect
            label={t('performances:seatingSection')}
            value={section.id}
            onChange={setSectionId}
            options={sections.map(({ id, label }) => ({ value: id, label }))}
          />
        </label>
        <label>
          {t('performances:ticketTypeName')}
          <input name="name" maxLength={200} required pattern={`.*\\S.*`} />
        </label>
        <label>
          {t('performances:price')}
          <MoneyInput name="price" required max={maxPrice} value={price} onValueChange={setPrice} />
        </label>
        {remaining.length > 0 && (
          <label className="ticket-check">
            <input
              type="checkbox"
              checked={applyRemaining}
              onChange={(event) => setApplyRemaining(event.target.checked)}
            />
            {t('performances:setupApplyNewPrice', { count: remaining.length })}
          </label>
        )}
        <div className="ticket-form-actions">
          <button type="button" className="button button-secondary" onClick={onCancel}>
            {t('performances:cancel')}
          </button>
          <button className="button button-primary">{t('performances:addSeatedTicketType')}</button>
        </div>
      </fieldset>
    </form>
  );
}

const maxCapacity = 2_147_483_647;
const maxPrice = 999_999_999_999;
const validCapacity = (capacity: number) =>
  Number.isInteger(capacity) && capacity > 0 && capacity <= maxCapacity;
const validPrice = (price: number) => Number.isSafeInteger(price) && price > 0 && price <= maxPrice;

function newOffer(
  groupId: string,
  performance: ManagedPerformance,
  name: string,
  price: number,
): SaleOffer {
  return {
    id: window.crypto.randomUUID(),
    groupId,
    name,
    price,
    currency: 'VND',
    active: true,
    saleStartAt: saleOpeningInstant(performance),
    saleEndAt: performance.saleEndAt,
  };
}
