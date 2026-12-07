import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Link, RouterProvider, createMemoryRouter } from 'react-router-dom';
import { act } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { useUnsavedChangesGuard } from './useUnsavedChangesGuard';

function Editor({ dirty }: { dirty: boolean }) {
  const { dialog } = useUnsavedChangesGuard(dirty);
  return (
    <>
      <Link to="/other">Leave</Link>
      {dialog}
    </>
  );
}

function renderEditor(dirty: boolean) {
  const router = createMemoryRouter(
    [
      { path: '/', element: <Editor dirty={dirty} /> },
      { path: '/other', element: <p>Other page</p> },
    ],
    { initialEntries: ['/'] },
  );
  render(<RouterProvider router={router} />);
}

function StepEditor({ onLeave }: { onLeave: () => void }) {
  const { dialog } = useUnsavedChangesGuard(true, { guardHistorySearch: true, onLeave });
  return (
    <>
      <Link to="/?step=b">Next step</Link>
      {dialog}
    </>
  );
}

describe('useUnsavedChangesGuard', () => {
  it('guards Back between query steps but not in-page step links', async () => {
    const onLeave = vi.fn();
    const router = createMemoryRouter([{ path: '/', element: <StepEditor onLeave={onLeave} /> }], {
      initialEntries: ['/?step=a'],
    });
    render(<RouterProvider router={router} />);
    await userEvent.click(screen.getByRole('link', { name: 'Next step' }));
    expect(router.state.location.search).toBe('?step=b');
    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument();
    await act(() => router.navigate(-1));
    expect(await screen.findByRole('alertdialog')).toBeInTheDocument();
    expect(router.state.location.search).toBe('?step=b');
    await userEvent.click(screen.getByRole('button', { name: 'Discard changes' }));
    expect(onLeave).toHaveBeenCalled();
    await vi.waitFor(() => expect(router.state.location.search).toBe('?step=a'));
  });

  it('lets a clean screen navigate away', async () => {
    renderEditor(false);
    await userEvent.click(screen.getByRole('link', { name: 'Leave' }));
    expect(await screen.findByText('Other page')).toBeInTheDocument();
  });

  it('asks first when there are unsaved changes and stays on Keep editing', async () => {
    renderEditor(true);
    await userEvent.click(screen.getByRole('link', { name: 'Leave' }));
    expect(await screen.findByRole('alertdialog')).toHaveTextContent('Leave without saving?');
    await userEvent.click(screen.getByRole('button', { name: 'Keep editing' }));
    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument();
    expect(screen.queryByText('Other page')).not.toBeInTheDocument();
  });

  it('leaves after Discard changes', async () => {
    renderEditor(true);
    await userEvent.click(screen.getByRole('link', { name: 'Leave' }));
    await userEvent.click(await screen.findByRole('button', { name: 'Discard changes' }));
    expect(await screen.findByText('Other page')).toBeInTheDocument();
  });
});
