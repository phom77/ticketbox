import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createMemoryRouter, RouterProvider, useSearchParams } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { ManagedEvent } from '../../api/performanceManagement';
import { PerformanceEventPage } from './PerformanceEventsPage';

const api = vi.hoisted(() => ({ getManagedEvent: vi.fn(), listVenues: vi.fn() }));
vi.mock('../../api/performanceManagement', async (original) => ({
  ...(await original<typeof import('../../api/performanceManagement')>()),
  getManagedEvent: api.getManagedEvent,
  listVenues: api.listVenues,
}));
vi.mock('../../components/feedback/toast-context', () => ({
  useToast: () => ({ success: vi.fn(), error: vi.fn(), info: vi.fn() }),
}));
vi.mock('./EventDetailsStep', () => ({
  EventDetailsStep: ({ onDirtyChange }: { onDirtyChange: (dirty: boolean) => void }) => (
    <button onClick={() => onDirtyChange(true)}>Make a change</button>
  ),
}));
vi.mock('./PerformanceWorkspace', () => ({ PerformanceWorkspace: () => <p>Tickets stage</p> }));
vi.mock('./PerformanceScheduleForm', () => ({
  PerformanceScheduleForm: () => <p>Schedule stage</p>,
}));
vi.mock('./PerformanceGuests', () => ({ PerformanceGuests: () => <p>Guests stage</p> }));
vi.mock('./scheduling/PerformanceSalesPanel', () => ({ PerformanceSalesPanel: () => null }));

const performance = {
  id: 'p1',
  eventId: 'e1',
  status: 'DRAFT',
  startsAt: '2030-03-05T12:00:00.000Z',
  endsAt: '2030-03-05T14:00:00.000Z',
  timezone: 'Asia/Ho_Chi_Minh',
  venueName: 'Room',
  venueSpaceId: 's1',
  saleStartAt: '2030-01-01T03:00:00.000Z',
  saleEndAt: '2030-03-05T11:00:00.000Z',
  salesSuspended: false,
  draftVersion: 1,
};
const event = {
  id: 'e1',
  title: 'Autumn Jazz',
  posterUrl: null,
  draftVersion: 1,
  contentVersion: 1,
  performances: [performance],
} as unknown as ManagedEvent;

function Probe() {
  const [params] = useSearchParams();
  return <output aria-label="step">{params.get('step') ?? ''}</output>;
}

function renderPage() {
  const router = createMemoryRouter(
    [
      {
        path: '/organizer/events/:eventId',
        element: (
          <>
            <PerformanceEventPage />
            <Probe />
          </>
        ),
      },
    ],
    { initialEntries: ['/organizer/events/e1?step=event&show=p1'] },
  );
  render(<RouterProvider router={router} />);
}

describe('PerformanceEventPage', () => {
  beforeEach(() => {
    api.getManagedEvent.mockReset().mockResolvedValue(event);
    api.listVenues.mockReset().mockResolvedValue([]);
  });

  it('shows the event header, performance context and the steps', async () => {
    renderPage();
    expect(await screen.findByRole('heading', { level: 1, name: 'Autumn Jazz' })).toBeVisible();
    expect(screen.getByRole('button', { name: 'Add performance' })).toBeEnabled();
    expect(screen.getByRole('link', { name: 'Preview' })).toHaveAttribute(
      'href',
      '/organizer/events/e1/preview?performance=p1',
    );
    const steps = screen.getByRole('list', { name: 'Concert preparation steps' });
    expect(within(steps).getAllByRole('listitem')).toHaveLength(5);
    // A draft reaches Review through the tickets step, so Review is not a link.
    expect(within(steps).queryByRole('button', { name: /Review/ })).not.toBeInTheDocument();
    expect(within(steps).getByRole('button', { name: /Guests/ })).toBeEnabled();
    expect(screen.getByRole('button', { name: 'Event actions' })).toBeEnabled();
  });

  it('asks before leaving a step with unsaved changes', async () => {
    const user = userEvent.setup();
    renderPage();
    await user.click(await screen.findByRole('button', { name: 'Make a change' }));
    await user.click(screen.getByRole('button', { name: /Guests/ }));
    const dialog = await screen.findByRole('alertdialog');
    expect(dialog).toHaveTextContent('Leave this step and discard unsaved changes?');
    await user.click(within(dialog).getByRole('button', { name: 'Keep editing' }));
    expect(screen.getByLabelText('step')).toHaveTextContent('event');
    await user.click(screen.getByRole('button', { name: /Guests/ }));
    await user.click(
      within(await screen.findByRole('alertdialog')).getByRole('button', {
        name: 'Discard changes',
      }),
    );
    await waitFor(() => expect(screen.getByLabelText('step')).toHaveTextContent('guests'));
    expect(await screen.findByText('Guests stage')).toBeInTheDocument();
  });
});
