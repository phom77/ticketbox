import { fireEvent, render, screen, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { PlatformService } from '../../api/platformSettings';
import { AdminSettingsPage } from './AdminSettingsPage';

const api = vi.hoisted(() => ({ getPlatformSettings: vi.fn() }));
vi.mock('../../api/platformSettings', () => api);
const organizations = vi.hoisted(() => ({ getApprovedOrganizations: vi.fn() }));
vi.mock('../../api/organizations', () => organizations);
vi.mock('../../features/reporting/ExchangeRatePanel', () => ({
  ExchangeRatePanel: () => <div>USD rate editor</div>,
}));

const s = (key: string, value: string, source = 'ENV') => ({ key, value, source });
const data: Record<PlatformService, ReturnType<typeof s>[]> = {
  catalog: [
    s('publication.organizations', 'org-1,org-9', 'TICKETBOX_PERFORMANCE_SALES_ORGANIZATIONS'),
    s('organizer.legacyReadOnly', 'true'),
    s('artistBio.maxFileSize', '10MB'),
    s('poster.storageConfigured', 'no'),
  ],
  ticketing: [
    s('queue.adaptiveEnabled', 'false'),
    s('queue.shoppingSessionTtl', 'PT10M', 'TICKETBOX_QUEUE_SHOPPING_SESSION_TTL'),
    s('queue.waitingRoomOpenBefore', 'PT1H'),
    s('payment.reconciliationIntervalMs', '10000'),
  ],
  payment: [
    s('provider.mock', 'not configured'),
    s('provider.momo', 'configured'),
    s('provider.momo.mode', 'sandbox'),
    s('provider.vnpay', 'configured'),
    s('provider.vnpay.mode', 'production'),
  ],
  notification: [s('email.configured', 'yes'), s('email.host', 'not set')],
  identity: [
    s('session.lifetime', 'PT24H'),
    s('web.allowedOrigins', 'https://a.example,https://b.example'),
  ],
};

beforeEach(() => {
  vi.clearAllMocks();
  api.getPlatformSettings.mockImplementation((service: PlatformService) =>
    Promise.resolve({ service, values: data[service] }),
  );
  organizations.getApprovedOrganizations.mockResolvedValue([
    { id: 'org-1', name: 'Acme Live', initialManagerId: 'm' },
  ]);
});

const renderPage = () =>
  render(
    <MemoryRouter>
      <AdminSettingsPage />
    </MemoryRouter>,
  );
const region = (name: string) => screen.getByRole('region', { name });

describe('AdminSettingsPage', () => {
  it('shows the read-only note, the editable rate and finance facts', async () => {
    renderPage();
    expect(await screen.findByText(/Read-only\. Change these through deployment/)).toBeVisible();
    expect(screen.getByText('USD rate editor')).toBeInTheDocument();
    expect(within(region('Finance')).getByText('VND')).toBeInTheDocument();
  });

  it('formats durations, sizes and flags and shows each source', async () => {
    renderPage();
    const queue = await screen.findByRole('region', { name: 'Waiting room and checkout' });
    expect(await within(queue).findByText('10 minutes')).toBeInTheDocument();
    expect(within(queue).getByText('1 hour')).toBeInTheDocument();
    expect(within(queue).getByText('Disabled')).toBeInTheDocument();
    expect(within(queue).getByText('TICKETBOX_QUEUE_SHOPPING_SESSION_TTL')).toBeInTheDocument();
    const content = region('Content and media');
    expect(await within(content).findByText('10 MB')).toBeInTheDocument();
    expect(within(content).getByText('Not configured')).toBeInTheDocument();
    expect(
      within(await screen.findByRole('region', { name: 'Accounts and security' })).getByText(
        '1 day',
      ),
    ).toBeInTheDocument();
  });

  it('names publication organizations and falls back to the id', async () => {
    renderPage();
    const sales = await screen.findByRole('region', { name: 'Sales and publishing' });
    expect(await within(sales).findByText('Acme Live')).toBeInTheDocument();
    expect(within(sales).getByText('org-9')).toBeInTheDocument();
    expect(within(sales).getByText('15 minutes')).toBeInTheDocument();
    expect(within(sales).getByText('3 days without a decision')).toBeInTheDocument();
  });

  it('shows payment providers with status and mode badges', async () => {
    renderPage();
    const payments = await screen.findByRole('region', { name: 'Payments' });
    expect(await within(payments).findByText('Sandbox')).toBeInTheDocument();
    expect(within(payments).getByText('Production')).toBeInTheDocument();
    expect(within(payments).getAllByText('Configured')).toHaveLength(2);
    expect(within(payments).getByText('Not configured')).toBeInTheDocument();
  });

  it('keeps other sections when one service fails and retries only on demand', async () => {
    api.getPlatformSettings.mockImplementation((service: PlatformService) =>
      service === 'identity'
        ? Promise.reject(new Error('down'))
        : Promise.resolve({ service, values: data[service] }),
    );
    renderPage();
    const accounts = await screen.findByRole('region', { name: 'Accounts and security' });
    expect(await within(accounts).findByRole('alert')).toHaveTextContent('Could not load');
    expect(
      await within(
        await screen.findByRole('region', { name: 'Waiting room and checkout' }),
      ).findByText('10 minutes'),
    ).toBeInTheDocument();
    api.getPlatformSettings.mockImplementation((service: PlatformService) =>
      Promise.resolve({ service, values: data[service] }),
    );
    fireEvent.click(within(accounts).getByRole('button', { name: 'Try again' }));
    expect(await within(accounts).findByText('1 day')).toBeInTheDocument();
  });

  it('shows support links as not set when the build does not provide them', async () => {
    renderPage();
    const support = await screen.findByRole('region', { name: 'Support links' });
    expect(within(support).getAllByText('Not set')).toHaveLength(2);
    expect(within(support).getByText('VITE_SUPPORT_URL')).toBeInTheDocument();
  });
});
