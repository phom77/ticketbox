import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { AdminSection } from './AdminSection';

describe('AdminSection', () => {
  it('names the region by its heading and shows description and actions', () => {
    render(
      <AdminSection title="Profile" description="Who they are" actions={<button>Edit</button>}>
        <p>Body</p>
      </AdminSection>,
    );
    const region = screen.getByRole('region', { name: 'Profile' });
    expect(region).toHaveTextContent('Who they are');
    expect(region).toHaveTextContent('Body');
    expect(screen.getByRole('button', { name: 'Edit' })).toBeInTheDocument();
  });
});
