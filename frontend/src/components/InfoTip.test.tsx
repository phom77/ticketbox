import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { InfoTip } from './InfoTip';

describe('InfoTip', () => {
  it('toggles on click and closes with Escape', () => {
    const { container } = render(<InfoTip label="About">Explanation</InfoTip>);
    const button = screen.getByRole('button', { name: 'About' });
    const tip = container.querySelector('.info-tip') as HTMLElement;
    fireEvent.click(button);
    expect(tip).toHaveClass('is-open');
    expect(button).toHaveAttribute('aria-expanded', 'true');
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(tip).not.toHaveClass('is-open');
    fireEvent.click(button);
    fireEvent.click(button);
    expect(tip).not.toHaveClass('is-open');
  });
});
