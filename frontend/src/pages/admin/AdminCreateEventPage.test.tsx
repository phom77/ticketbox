import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import * as organizations from '../../api/organizations';
import { AdminCreateEventPage } from './AdminCreateEventPage';

vi.mock('../../api/organizations');

function Destination() {
  const location = useLocation();
  return <p>{location.pathname + location.search}</p>;
}

function renderPage(search = '') {
  return render(
    <MemoryRouter initialEntries={['/admin/events/new' + search]}>
      <Routes>
        <Route path="/admin/events/new" element={<AdminCreateEventPage />} />
        <Route path="/organizer/events/new" element={<Destination />} />
      </Routes>
    </MemoryRouter>,
  );
}

const list = [
  { id: 'o1', name: 'TicketBox', initialManagerId: 'm' },
  { id: 'o2', name: 'Saigon Live', initialManagerId: 'm' },
];

beforeEach(() => vi.resetAllMocks());

describe('admin create event', () => {
  it('explains support access and continues to the organizer wizard for the chosen organization', async () => {
    vi.mocked(organizations.getApprovedOrganizations).mockResolvedValue(list);
    renderPage();
    expect(
      await screen.findByText(/acting for the organization as TicketBox support/),
    ).toBeVisible();
    const next = screen.getByRole('button', { name: /Continue in organizer workspace/ });
    expect(next).toBeDisabled();
    fireEvent.click(screen.getByRole('button', { name: 'Choose Saigon Live' }));
    expect(next).toBeEnabled();
    fireEvent.click(screen.getByRole('button', { name: 'Use TicketBox' }));
    fireEvent.click(next);
    expect(await screen.findByText('/organizer/events/new?organization=o1')).toBeVisible();
  });

  it('preselects the organization from the link', async () => {
    vi.mocked(organizations.getApprovedOrganizations).mockResolvedValue(list);
    renderPage('?organization=o2');
    expect(await screen.findByText('The event will belong to Saigon Live.')).toBeVisible();
    expect(screen.getByRole('button', { name: /Continue in organizer workspace/ })).toBeEnabled();
  });

  it('explains organizations without active members and links to them', async () => {
    vi.mocked(organizations.getApprovedOrganizations).mockResolvedValue([
      { ...list[1], status: 'INACTIVE' },
    ]);
    renderPage();
    expect(
      await screen.findByRole('link', { name: 'Open organization to add a member' }),
    ).toHaveAttribute('href', '/admin/organizations/o2');
  });

  it('says where to create the TicketBox organization when it is missing', async () => {
    vi.mocked(organizations.getApprovedOrganizations).mockResolvedValue([list[1]]);
    renderPage();
    expect(await screen.findByText(/no TicketBox organization yet/)).toBeVisible();
  });

  it('points to Organizations when none are approved', async () => {
    vi.mocked(organizations.getApprovedOrganizations).mockResolvedValue([]);
    renderPage();
    expect(await screen.findByText(/no approved organizations yet/)).toBeVisible();
    expect(screen.getByRole('link', { name: 'Go to organizations' })).toHaveAttribute(
      'href',
      '/admin/organizations',
    );
  });
});
