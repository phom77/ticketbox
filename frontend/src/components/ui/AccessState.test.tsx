import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { AccessState } from './AccessState';

describe('AccessState', () => {
  it('names the needed permissions, who can grant them and the actions', () => {
    render(
      <AccessState
        title="No access"
        description="You cannot open this."
        needs={['View orders and revenue', 'Manage events']}
        hint="Ask a manager."
        actions={<button type="button">Back</button>}
      />,
    );
    expect(screen.getByRole('region', { name: 'No access' })).toBeVisible();
    expect(screen.getByText('Needs: View orders and revenue or Manage events')).toBeVisible();
    expect(screen.getByText('Ask a manager.')).toBeVisible();
    expect(screen.getByRole('button', { name: 'Back' })).toBeVisible();
  });

  it('omits the needs line without permissions', () => {
    render(<AccessState title="Empty" role="alert" />);
    expect(screen.queryByText(/Needs:/)).toBeNull();
    expect(screen.getByRole('alert')).toBeVisible();
  });
});
