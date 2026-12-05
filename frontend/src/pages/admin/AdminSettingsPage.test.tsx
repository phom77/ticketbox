import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiClientError } from '../../api/client';
import { ToastProvider } from '../../components/feedback/ToastProvider';
import { AdminSettingsPage } from './AdminSettingsPage';

const api = vi.hoisted(() => ({
  getBusinessSettings: vi.fn(),
  saveBusinessSetting: vi.fn(),
  getSystemStatus: vi.fn(),
}));
vi.mock('../../api/businessSettings', () => api);
vi.mock('../../features/reporting/ExchangeRatePanel', () => ({
  ExchangeRatePanel: () => <div>USD rate editor</div>,
}));

const numeric = (key: string, value: number, min: number, max: number) => ({
  key,
  value,
  default: value,
  min,
  max,
});
const lists: Record<string, unknown[]> = {
  ticketing: [
    numeric('order.unpaidExpiry', 15, 5, 60),
    numeric('queue.shoppingSession', 10, 5, 30),
    numeric('queue.openBefore', 1, 0, 24),
    numeric('queue.admissionCapacity', 50, 1, 500),
    numeric('queue.globalAdmissionCapacity', 500, 1, 5000),
    {
      ...numeric('refunds.escalationDays', 3, 1, 30),
      updatedBy: 'Minh Admin',
      updatedAt: '2030-05-10T12:00:00Z',
    },
  ],
  notification: [
    { key: 'email.senderName', value: 'TicketBox', default: 'TicketBox', maxLength: 80 },
    { key: 'email.senderAddress', value: 'no-reply@example.test', default: '', maxLength: 254 },
  ],
  catalog: [
    { key: 'site.supportUrl', value: '', default: '', maxLength: 300 },
    { key: 'site.termsUrl', value: '', default: '', maxLength: 300 },
  ],
};

beforeEach(() => {
  vi.resetAllMocks();
  api.getBusinessSettings.mockImplementation((service: string) => Promise.resolve(lists[service]));
});

const renderPage = (search = '') =>
  render(
    <ToastProvider>
      <MemoryRouter initialEntries={['/admin/settings' + search]}>
        <AdminSettingsPage />
      </MemoryRouter>
    </ToastProvider>,
  );

describe('business settings', () => {
  it('groups the settings with units, defaults and who saved them', async () => {
    renderPage();
    const expiry = await screen.findByLabelText('Unpaid order expiry');
    expect(expiry).toHaveValue(15);
    expect(screen.getAllByText(/minutes/).length).toBeGreaterThan(0);
    expect(screen.getByText(/Saved by Minh Admin/)).toBeVisible();
    for (const heading of ['Checkout', 'Waiting room', 'Refunds', 'Email', 'Buyer links']) {
      expect(screen.getByRole('heading', { name: heading })).toBeVisible();
    }
    expect(screen.queryByText(/VITE_|TICKETBOX_/)).not.toBeInTheDocument();
  });

  it('saves only the changed group and shows the server range on a 400', async () => {
    api.saveBusinessSetting.mockRejectedValue(
      new ApiClientError('bad', 400, {
        field: 'order.unpaidExpiry',
        min: 5,
        max: 60,
        unit: 'minutes',
      }),
    );
    renderPage();
    const field = await screen.findByLabelText('Unpaid order expiry');
    const group = field.closest('form')!;
    expect(within(group).getByRole('button', { name: 'Save changes' })).toBeDisabled();
    fireEvent.change(field, { target: { value: '90' } });
    fireEvent.click(within(group).getByRole('button', { name: 'Save changes' }));
    expect(await screen.findByText(/Enter a whole number from 5 to 60 minutes/)).toBeVisible();
    expect(api.saveBusinessSetting).toHaveBeenCalledTimes(1);
    expect(api.saveBusinessSetting).toHaveBeenCalledWith('ticketing', 'order.unpaidExpiry', 90);
  });

  it('saves a valid change', async () => {
    api.saveBusinessSetting.mockResolvedValue({
      data: {
        ...numeric('refunds.escalationDays', 5, 1, 30),
        updatedBy: 'Me',
        updatedAt: '2030-06-01T00:00:00Z',
      },
      message: 'ok',
    });
    renderPage();
    const field = await screen.findByLabelText('Escalate refund requests after');
    fireEvent.change(field, { target: { value: '5' } });
    fireEvent.click(within(field.closest('form')!).getByRole('button', { name: 'Save changes' }));
    await waitFor(() =>
      expect(api.saveBusinessSetting).toHaveBeenCalledWith(
        'ticketing',
        'refunds.escalationDays',
        5,
      ),
    );
  });
});

describe('sections', () => {
  it('opens the exchange rate and display sections from the index', async () => {
    renderPage();
    await screen.findByLabelText('Unpaid order expiry');
    fireEvent.click(screen.getByRole('button', { name: 'Finance' }));
    expect(screen.getByText('USD rate editor')).toBeVisible();
    fireEvent.click(screen.getByRole('button', { name: 'Display' }));
    expect(screen.getByRole('radio', { name: 'Sidebar' })).toBeVisible();
    expect(screen.getByRole('radio', { name: 'Dark' })).toBeVisible();
  });

  it('flags unsaved edits and keeps them when another section is visited', async () => {
    renderPage();
    const field = await screen.findByLabelText('Unpaid order expiry');
    fireEvent.change(field, { target: { value: '20' } });
    expect(screen.getAllByText('1 unsaved change').length).toBeGreaterThan(0);
    fireEvent.click(screen.getByRole('button', { name: 'Display' }));
    fireEvent.click(screen.getByRole('button', { name: /Business settings/ }));
    expect(screen.getByLabelText('Unpaid order expiry')).toHaveValue(20);
  });
});

describe('system status', () => {
  it('explains each check in plain language without environment names', async () => {
    api.getSystemStatus.mockImplementation((service: string) =>
      Promise.resolve({
        service,
        checks:
          service === 'notification'
            ? [{ code: 'EMAIL_DELIVERY', state: 'NOT_CONFIGURED' }]
            : service === 'identity'
              ? [{ code: 'PASSWORD_RESET', state: 'OK' }]
              : [],
      }),
    );
    renderPage('?tab=status');
    expect(await screen.findByText('Email delivery')).toBeVisible();
    expect(screen.getByText('Not set up')).toBeVisible();
    expect(screen.getByText(/cannot be emailed/)).toBeVisible();
    expect(screen.getByText('Working')).toBeVisible();
    expect(screen.queryByText(/PASSWORD_RESET|EMAIL_DELIVERY|SMTP|env/i)).not.toBeInTheDocument();
  });

  it('reports a service that cannot be checked', async () => {
    api.getSystemStatus.mockRejectedValue(new Error('down'));
    renderPage('?tab=status');
    expect((await screen.findAllByText('Not responding')).length).toBe(4);
  });
});
