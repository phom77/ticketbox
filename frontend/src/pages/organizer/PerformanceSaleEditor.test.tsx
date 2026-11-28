import { fireEvent, render, screen, within } from '@testing-library/react';
import { useState } from 'react';
import { describe, expect, it } from 'vitest';
import type { DraftLayout, ManagedPerformance, SaleDraft } from '../../api/performanceManagement';
import { PerformanceSaleEditor } from './PerformanceSaleEditor';

const performance = {
  id: 'p1',
  timezone: 'Asia/Ho_Chi_Minh',
  saleStartAt: '2026-12-01T03:00:00.000Z',
  saleEndAt: '2026-12-31T13:00:00.000Z',
  maxPerAccount: 4,
} as ManagedPerformance;

const pool = {
  id: 'g1',
  sectionId: null,
  sectionLabel: 'Floor',
  kind: 'GA' as const,
  capacity: 100,
  seats: [],
};
const standard = {
  id: 'o1',
  groupId: 'g1',
  name: 'Standard',
  price: 500000,
  currency: 'VND' as const,
  active: true,
  saleStartAt: performance.saleStartAt!,
  saleEndAt: performance.saleEndAt,
};

let latest: SaleDraft;

function Harness({
  initial,
  immutable = false,
  layout = null,
}: {
  initial: SaleDraft;
  immutable?: boolean;
  layout?: DraftLayout | null;
}) {
  const [sale, setSale] = useState(initial);
  latest = sale;
  return (
    <PerformanceSaleEditor
      sale={sale}
      setSale={setSale}
      layout={layout}
      performance={performance}
      immutable={immutable}
      disabled={false}
      editedDates={{}}
      dateErrors={{}}
      onDateChange={() => undefined}
      onResetDates={(offer) =>
        setSale((current) => ({
          ...current,
          offers: current.offers.map((entry) =>
            entry.id === offer.id
              ? {
                  ...entry,
                  saleStartAt: performance.saleStartAt!,
                  saleEndAt: performance.saleEndAt,
                }
              : entry,
          ),
        }))
      }
    />
  );
}

describe('PerformanceSaleEditor', () => {
  it('creates a new stock pool with the first ticket type', () => {
    render(<Harness initial={{ version: 1, groups: [], offers: [] }} />);
    fireEvent.click(screen.getByRole('button', { name: 'Add general admission' }));
    const form = screen.getByRole('form', { name: 'Add general admission ticket' });
    fireEvent.change(within(form).getByLabelText('Ticket type name'), {
      target: { value: 'General' },
    });
    fireEvent.change(within(form).getByLabelText(/^Capacity/), { target: { value: '250' } });
    fireEvent.change(within(form).getByLabelText(/^Price in VND/), {
      target: { value: '1500000' },
    });
    fireEvent.submit(form);
    expect(latest.groups).toHaveLength(1);
    expect(latest.groups[0]).toMatchObject({ kind: 'GA', capacity: 250 });
    expect(latest.offers).toHaveLength(1);
    expect(latest.offers[0]).toMatchObject({ name: 'General', price: 1500000 });
    expect(latest.offers[0].groupId).toBe(latest.groups[0].id);
    expect(latest.offers[0].saleStartAt).toBe(performance.saleStartAt);
    expect(latest.offers[0].saleEndAt).toBe(performance.saleEndAt);
    expect(document.body.textContent).not.toMatch(/inventory group|sale offer/i);
  });

  it('lists ticket types as compact rows without per-ticket dates', () => {
    render(<Harness initial={{ version: 1, groups: [pool], offers: [standard] }} />);
    expect(screen.getByText('Standard')).toBeVisible();
    expect(screen.getByText(/1 ticket type/)).toBeVisible();
    expect(screen.queryByLabelText(/Sale opens at/)).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: /^Standard/ }));
    expect(screen.getByLabelText(/^Minimum per order/)).toBeVisible();
    expect(screen.queryByLabelText(/Sale opens at/)).toBeNull();
    expect(screen.queryByText('When is it on sale?')).toBeNull();
  });

  it('adds an early bird from the actions menu with its own window', () => {
    render(<Harness initial={{ version: 1, groups: [pool], offers: [standard] }} />);
    fireEvent.click(screen.getByRole('button', { name: 'Actions for Standard' }));
    fireEvent.click(screen.getByRole('menuitem', { name: 'Add an early bird' }));
    expect(latest.offers).toHaveLength(2);
    const early = latest.offers[1];
    expect(early.groupId).toBe('g1');
    expect(early.name).toBe('Standard early bird');
    expect(early.saleStartAt).toBe(performance.saleStartAt);
    expect(Date.parse(early.saleEndAt)).toBeLessThan(Date.parse(performance.saleEndAt));
    expect(latest.offers[0]).toEqual(standard);
    expect(screen.getByText(/cannot sell more than its capacity/)).toBeVisible();
  });

  it('keeps an own sale window under Advanced and returns to the performance window when unticked', () => {
    const early = { ...standard, id: 'o2', name: 'Early', saleEndAt: '2026-12-10T00:00:00.000Z' };
    render(<Harness initial={{ version: 1, groups: [pool], offers: [early] }} />);
    expect(screen.getByText('Own sale window')).toBeVisible();
    fireEvent.click(screen.getByRole('button', { name: /^Early/ }));
    const own = screen.getByLabelText('Use its own sale window');
    expect(own).toBeChecked();
    expect(screen.getByLabelText('When is it on sale?')).toBeInTheDocument();
    fireEvent.click(own);
    expect(screen.queryByLabelText('When is it on sale?')).toBeNull();
    expect(screen.getByText(/Sells for the whole performance sale period/)).toBeVisible();
  });

  it('keeps Advanced open and the own window ticked without changing the preset', () => {
    render(<Harness initial={{ version: 1, groups: [pool], offers: [standard] }} />);
    fireEvent.click(screen.getByRole('button', { name: /^Standard/ }));
    const own = screen.getByLabelText('Use its own sale window');
    fireEvent.click(screen.getByText('Advanced'));
    fireEvent.click(own);
    expect(own).toBeChecked();
    expect(screen.getByText('Own sale window')).toBeVisible();
    fireEvent.click(screen.getByText('Advanced'));
    expect(screen.getByText('Advanced').closest('details')).not.toHaveProperty('open', true);
    fireEvent.click(screen.getByText('Advanced'));
    expect(own).toBeChecked();
  });

  it('opens the actions menu on its first item and moves with the arrow keys', () => {
    render(<Harness initial={{ version: 1, groups: [pool], offers: [standard] }} />);
    fireEvent.click(screen.getByRole('button', { name: 'Actions for Standard' }));
    const items = screen.getAllByRole('menuitem');
    expect(items[0]).toHaveFocus();
    const menu = screen.getByRole('menu');
    fireEvent.keyDown(menu, { key: 'ArrowDown' });
    expect(items[1]).toHaveFocus();
    fireEvent.keyDown(menu, { key: 'End' });
    expect(items[items.length - 1]).toHaveFocus();
    fireEvent.keyDown(menu, { key: 'Home' });
    expect(items[0]).toHaveFocus();
    fireEvent.keyDown(menu, { key: 'Escape' });
    expect(screen.queryByRole('menu')).toBeNull();
    expect(screen.getByRole('button', { name: 'Actions for Standard' })).toHaveFocus();
  });

  it('closes the actions menu when focus leaves it', () => {
    render(<Harness initial={{ version: 1, groups: [pool], offers: [standard] }} />);
    fireEvent.click(screen.getByRole('button', { name: 'Actions for Standard' }));
    fireEvent.blur(screen.getAllByRole('menuitem')[0], { relatedTarget: document.body });
    expect(screen.queryByRole('menu')).toBeNull();
  });

  it('offers only Edit on a released row and still opens its details', () => {
    render(<Harness initial={{ version: 1, groups: [pool], offers: [standard] }} immutable />);
    fireEvent.click(screen.getByRole('button', { name: 'Actions for Standard' }));
    fireEvent.click(screen.getByRole('menuitem', { name: 'Edit' }));
    expect(screen.getByLabelText(/^Minimum per order/)).toBeVisible();
    expect(screen.getByLabelText(/^Description for buyers/)).toBeVisible();
  });

  it('shows the pool as fixed after release', () => {
    render(<Harness initial={{ version: 1, groups: [pool], offers: [standard] }} immutable />);
    expect(screen.getByText(/Stock pools are fixed once sales open/)).toBeVisible();
    expect(screen.getByLabelText(/^Capacity/)).toBeDisabled();
    expect(screen.queryByRole('button', { name: 'Add ticket type to Floor' })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Actions for Standard' }));
    expect(screen.queryByRole('menuitem', { name: 'Add an early bird' })).toBeNull();
    expect(screen.queryByRole('menuitem', { name: 'Remove' })).toBeNull();
  });

  it('shows an error on the minimum field when it is above the per-account limit', () => {
    render(<Harness initial={{ version: 1, groups: [pool], offers: [standard] }} />);
    fireEvent.click(screen.getByRole('button', { name: /^Standard/ }));
    fireEvent.change(screen.getByLabelText(/^Minimum per order/), { target: { value: '6' } });
    expect(latest.offers[0].minPerOrder).toBe(6);
    expect(screen.getByText(/cannot be above the limit of 4 tickets per account/)).toBeVisible();
    expect(screen.getByLabelText(/^Minimum per order/)).toHaveAttribute('aria-invalid', 'true');
  });

  it('keeps a description of up to 500 characters with a counter', () => {
    render(<Harness initial={{ version: 1, groups: [pool], offers: [standard] }} />);
    fireEvent.click(screen.getByRole('button', { name: /^Standard/ }));
    fireEvent.change(screen.getByLabelText(/^Description for buyers/), {
      target: { value: 'Includes a poster' },
    });
    expect(latest.offers[0].description).toBe('Includes a poster');
    expect(screen.getByText('17 of 500 characters')).toBeVisible();
  });

  it('removes a ticket type from the actions menu', () => {
    render(<Harness initial={{ version: 1, groups: [pool], offers: [standard] }} />);
    fireEvent.click(screen.getByRole('button', { name: 'Actions for Standard' }));
    fireEvent.click(screen.getByRole('menuitem', { name: 'Remove' }));
    expect(latest.offers).toHaveLength(0);
    expect(latest.groups).toHaveLength(1);
  });
});
