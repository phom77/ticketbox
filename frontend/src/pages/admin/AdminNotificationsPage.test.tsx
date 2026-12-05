import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AdminNotificationsPage } from './AdminNotificationsPage';

const api = vi.hoisted(() => ({
  getAdminNotifications: vi.fn(),
  retryAdminNotification: vi.fn(),
  sendAdminConcertReminder: vi.fn(),
}));
vi.mock('../../api/admin', () => api);
vi.mock('../../components/admin/EventPerformancePicker', () => ({
  EventPerformancePicker: () => null,
}));
const toast = vi.hoisted(() => ({ success: vi.fn(), error: vi.fn() }));
vi.mock('../../components/feedback/toast-context', () => ({ useToast: () => toast }));

const base = {
  eventType: 'PAYMENT_SUCCEEDED',
  subject: 'Your tickets',
  body: '',
  sentAt: null,
  readAt: null,
  read: false,
  referenceId: 'ref-1',
};
const items = [
  {
    ...base,
    id: 'n1',
    channel: 'EMAIL',
    status: 'FAILED',
    createdAt: '2026-11-20T02:00:10Z',
    lastError: 'Mailbox full',
  },
  { ...base, id: 'n2', channel: 'APP', status: 'SENT', createdAt: '2026-11-20T02:00:40Z' },
  {
    ...base,
    id: 'n3',
    channel: 'EMAIL',
    status: 'SENT',
    subject: 'Other',
    createdAt: '2026-11-20T04:00:00Z',
  },
];

beforeEach(() => {
  vi.clearAllMocks();
  api.getAdminNotifications.mockResolvedValue({
    content: items,
    number: 0,
    size: 50,
    totalElements: 3,
    totalPages: 1,
  });
});

describe('AdminNotificationsPage', () => {
  it('groups the channels of one message into a single row with a translated type', async () => {
    render(<AdminNotificationsPage />);
    expect(await screen.findAllByText('Payment confirmation')).toHaveLength(2);
    expect(screen.getAllByRole('row')).toHaveLength(3);
    expect(screen.getByText('Mailbox full')).toBeInTheDocument();
  });

  it('retries a failed email from its row', async () => {
    api.retryAdminNotification.mockResolvedValue({ data: {} });
    render(<AdminNotificationsPage />);
    await userEvent.click(await screen.findByRole('button', { name: 'Retry failed email' }));
    await waitFor(() => expect(api.retryAdminNotification).toHaveBeenCalledWith('n1'));
  });

  it('retries the selected messages from the bulk bar', async () => {
    api.retryAdminNotification.mockResolvedValue({ data: {} });
    render(<AdminNotificationsPage />);
    await screen.findAllByText('Payment confirmation');
    expect(screen.queryByRole('region', { name: 'Bulk actions' })).not.toBeInTheDocument();
    // Only the message with a failed email can be selected.
    expect(screen.getAllByRole('checkbox', { name: /^Select Your tickets/ })).toHaveLength(1);
    await userEvent.click(screen.getByRole('checkbox', { name: 'Select Your tickets' }));
    expect(screen.getByText('1 selected')).toBeVisible();
    await userEvent.click(screen.getByRole('button', { name: 'Retry selected (1)' }));
    await waitFor(() => expect(api.retryAdminNotification).toHaveBeenCalledWith('n1'));
  });

  it('selects every retryable message with select all and clears it', async () => {
    render(<AdminNotificationsPage />);
    await screen.findAllByText('Payment confirmation');
    await userEvent.click(screen.getByRole('checkbox', { name: 'Select all rows on this page' }));
    expect(screen.getByText('1 selected')).toBeVisible();
    await userEvent.click(screen.getByRole('button', { name: 'Clear selection' }));
    expect(screen.queryByText('1 selected')).not.toBeInTheDocument();
  });

  it('sends a reminder from a dialog', async () => {
    render(<AdminNotificationsPage />);
    await userEvent.click(await screen.findByRole('button', { name: 'Send reminder' }));
    expect(await screen.findByRole('alertdialog')).toHaveTextContent('Send an event reminder');
  });
});
