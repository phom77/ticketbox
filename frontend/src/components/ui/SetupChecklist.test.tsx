import { render, screen, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it } from 'vitest';
import { SetupChecklist } from './SetupChecklist';

describe('SetupChecklist', () => {
  it('shows progress, item states and action links', () => {
    render(
      <MemoryRouter>
        <SetupChecklist
          title="Get ready"
          items={[
            { key: 'a', title: 'Info', done: true },
            {
              key: 'b',
              title: 'Schedule',
              description: 'Add a date',
              done: false,
              action: { label: 'Open schedule', to: '/organizer/events' },
            },
          ]}
        />
      </MemoryRouter>,
    );
    expect(screen.getByText('1 of 2')).toBeVisible();
    expect(screen.getByRole('progressbar', { name: 'Get ready' })).toHaveAttribute(
      'aria-valuenow',
      '1',
    );
    const [done, todo] = screen.getAllByRole('listitem');
    expect(within(done).getByText('(done)')).toBeInTheDocument();
    expect(within(todo).getByText('(to do)')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Open schedule' })).toHaveAttribute(
      'href',
      '/organizer/events',
    );
  });
});
