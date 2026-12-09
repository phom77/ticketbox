import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { PosterFallback } from './PosterFallback';

describe('PosterFallback', () => {
  it('gives the same title the same tint', () => {
    const { container, rerender } = render(<PosterFallback title="Hanoi Rock Night" />);
    const first = container.firstElementChild?.getAttribute('data-tint');
    rerender(<PosterFallback title="Hanoi Rock Night" />);
    expect(container.firstElementChild?.getAttribute('data-tint')).toBe(first);
    expect(container.textContent).toContain('HR');
  });

  it('is an image with a name only when a label is given', () => {
    const { rerender } = render(<PosterFallback title="Jazz" label="No poster for Jazz" />);
    expect(screen.getByRole('img', { name: 'No poster for Jazz' })).toBeInTheDocument();
    rerender(<PosterFallback title="Jazz" />);
    expect(screen.queryByRole('img')).not.toBeInTheDocument();
  });
});
