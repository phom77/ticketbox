import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { DraftLayout, ManagedPerformance } from '../../api/performanceManagement';
import { PerformanceLayoutEditor } from './PerformanceLayoutEditor';

vi.mock('../../api/performanceManagement', async (original) => ({
  ...(await original<typeof import('../../api/performanceManagement')>()),
  listLayoutTemplates: vi.fn().mockResolvedValue([]),
}));

const box = (x: number, y: number, size = 60) => [
  { x, y },
  { x: x + size, y },
  { x: x + size, y: y + size },
  { x, y: y + size },
];
const layout: DraftLayout = {
  width: 760,
  height: 460,
  shapes: [{ kind: 'STAGE', label: 'Stage', points: box(300, 20, 80) }],
  sections: [
    { id: 'a', label: 'Floor', code: 'FLOOR', kind: 'GA', points: box(40, 120), rows: [] },
    { id: 'b', label: 'Pit', code: 'PIT', kind: 'GA', points: box(300, 240), rows: [] },
    { id: 'c', label: 'Rear', code: 'REAR', kind: 'GA', points: box(560, 360, 40), rows: [] },
  ],
};
// Corner sections leave the middle of the map free for an arc.
const corners: DraftLayout = {
  ...layout,
  sections: [
    { id: 'a', label: 'Left', code: 'LEFT', kind: 'GA', points: box(10, 10, 50), rows: [] },
    { id: 'b', label: 'Right', code: 'RIGHT', kind: 'GA', points: box(700, 10, 50), rows: [] },
  ],
};

function open(readOnly = false, saved: DraftLayout = layout) {
  render(
    <PerformanceLayoutEditor
      performance={{ id: 'p', venueSpaceId: 's' } as ManagedPerformance}
      saved={{ version: 1, layout: saved }}
      onSave={vi.fn()}
      onDirtyChange={vi.fn()}
      onBusyChange={vi.fn()}
      readOnly={readOnly}
    />,
  );
  if (!readOnly) fireEvent.click(screen.getByRole('button', { name: 'Edit layout' }));
  return screen.getByRole('region', { name: 'Venue layout' });
}

const canvas = () => document.querySelector('[data-layout-canvas]') as SVGSVGElement;
const sections = () => document.querySelectorAll('[data-map-section]').length;

describe('PerformanceLayoutEditor', () => {
  beforeEach(() => {
    Element.prototype.requestFullscreen = undefined as never;
  });
  afterEach(cleanup);

  it('groups the tools and gives icon buttons a name and a tooltip', () => {
    open();
    const toolbar = screen.getByRole('toolbar', { name: 'Map tools' });
    for (const name of [
      'Select and move',
      'Pan map',
      'Duplicate',
      'Undo',
      'Redo',
      'Snap to grid',
    ]) {
      const button = within(toolbar).getByRole('button', { name });
      expect(button.getAttribute('data-tooltip')).toContain(name);
    }
    expect(within(toolbar).getByRole('button', { name: 'Snap to grid' })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    fireEvent.click(within(toolbar).getByRole('button', { name: 'Snap to grid' }));
    expect(within(toolbar).getByRole('button', { name: 'Snap to grid' })).toHaveAttribute(
      'aria-pressed',
      'false',
    );
  });

  it('offers the curved outline and arc section tools while placing an object', () => {
    open();
    expect(screen.queryByRole('button', { name: 'Arc section' })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Seated section' }));
    for (const name of ['Rectangle', 'Freeform outline', 'Curved outline', 'Arc section'])
      expect(screen.getByRole('button', { name })).toBeVisible();
    fireEvent.click(screen.getByRole('button', { name: 'Arc section' }));
    expect(canvas()).toHaveAttribute('data-tool', 'arc');
    expect(screen.getByRole('button', { name: 'Add an arc' })).toBeVisible();
    fireEvent.click(screen.getByRole('button', { name: 'Curved outline' }));
    expect(canvas()).toHaveAttribute('data-tool', 'polygon');
  });

  it('adds an arc section, shows its handles and edits it numerically with undo', () => {
    open(false, corners);
    fireEvent.click(screen.getByRole('button', { name: 'Seated section' }));
    fireEvent.click(screen.getByRole('button', { name: 'Arc section' }));
    fireEvent.click(screen.getByRole('button', { name: 'Add an arc' }));
    expect(sections()).toBe(3);
    expect(document.querySelectorAll('[data-handle-kind="arc"]')).toHaveLength(4);
    const outer = screen.getByLabelText('Outer radius') as HTMLInputElement;
    const before = Number(outer.value);
    fireEvent.change(outer, { target: { value: String(before - 20) } });
    fireEvent.click(screen.getByRole('button', { name: 'Apply' }));
    expect(Number((screen.getByLabelText('Outer radius') as HTMLInputElement).value)).toBeCloseTo(
      before - 20,
      0,
    );
    fireEvent.click(screen.getByRole('button', { name: 'Undo' }));
    expect(sections()).toBe(3);
    fireEvent.click(screen.getByRole('button', { name: 'Undo' }));
    expect(sections()).toBe(2);
    fireEvent.click(screen.getByRole('button', { name: 'Redo' }));
    expect(sections()).toBe(3);
  });

  it('selects everything from the keyboard, then aligns, duplicates and deletes the group', () => {
    open();
    fireEvent.keyDown(canvas(), { key: 'a', ctrlKey: true });
    expect(screen.getByText('4 objects selected')).toBeVisible();
    fireEvent.click(screen.getByRole('button', { name: 'Align top' }));
    expect(screen.getByText('4 objects selected')).toBeVisible();
    fireEvent.click(screen.getByRole('button', { name: 'Undo' }));
    fireEvent.keyDown(canvas(), { key: 'a', ctrlKey: true });
    fireEvent.click(screen.getByRole('button', { name: 'Distribute horizontally' }));
    fireEvent.keyDown(canvas(), { key: 'Delete' });
    expect(sections()).toBe(0);
    fireEvent.keyDown(canvas(), { key: 'z', ctrlKey: true });
    expect(sections()).toBe(3);
  });

  it('rotates the selected object and duplicates it', () => {
    open();
    fireEvent.click(screen.getByRole('button', { name: /^Floor/ }));
    fireEvent.click(screen.getByRole('button', { name: 'Rotate 15° right' }));
    expect(screen.getByRole('button', { name: 'Undo' })).toBeEnabled();
    fireEvent.click(screen.getByRole('button', { name: 'Duplicate' }));
    expect(sections()).toBe(4);
    expect(screen.getByRole('status')).toHaveTextContent('Added Floor 2.');
  });

  it('enters full screen as a dialog, keeps focus inside and leaves with Escape', () => {
    open();
    const toggle = screen.getByRole('button', { name: 'Full screen' });
    fireEvent.click(toggle);
    const dialog = screen.getByRole('dialog', { name: 'Venue layout' });
    expect(dialog).toHaveClass('is-fullscreen');
    expect(document.body.style.overflow).toBe('hidden');
    expect(canvas()).toHaveFocus();
    fireEvent.keyDown(dialog, { key: 'Escape' });
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(document.body.style.overflow).toBe('');
    expect(screen.getByRole('button', { name: 'Full screen' })).toHaveFocus();
  });

  it('uses Escape to leave a drawing tool before leaving full screen', () => {
    open();
    fireEvent.click(screen.getByRole('button', { name: 'Full screen' }));
    fireEvent.click(screen.getByRole('button', { name: 'Stage' }));
    expect(canvas()).toHaveAttribute('data-tool', 'rectangle');
    fireEvent.keyDown(screen.getByRole('dialog'), { key: 'Escape' });
    expect(canvas()).toHaveAttribute('data-tool', 'select');
    expect(screen.getByRole('dialog')).toBeVisible();
  });

  it('lets the page scroll over an unfocused inline canvas but zooms in full screen', () => {
    open();
    const wheel = () => {
      const event = new WheelEvent('wheel', { deltaY: -100, bubbles: true, cancelable: true });
      canvas().dispatchEvent(event);
      return event.defaultPrevented;
    };
    expect(wheel()).toBe(false);
    canvas().focus();
    expect(wheel()).toBe(true);
    canvas().blur();
    fireEvent.click(screen.getByRole('button', { name: 'Full screen' }));
    canvas().blur();
    expect(wheel()).toBe(true);
  });

  it('opens select menus inside the full screen editor so they stay on top', () => {
    open();
    fireEvent.click(screen.getByRole('button', { name: 'Full screen' }));
    const dialog = screen.getByRole('dialog', { name: 'Venue layout' });
    const select = within(dialog).getAllByRole('combobox')[0];
    fireEvent.click(select);
    expect(screen.getByRole('listbox').closest('[role="dialog"]')).toBe(dialog);
  });

  it('collapses the properties panel', () => {
    open();
    expect(screen.getByRole('heading', { name: 'Properties' })).toBeVisible();
    fireEvent.click(screen.getByRole('button', { name: 'Hide properties' }));
    expect(screen.queryByRole('heading', { name: 'Properties' })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Show properties' }));
    expect(screen.getByRole('heading', { name: 'Properties' })).toBeVisible();
  });

  it('shows the row curve and its value when drawing a row', () => {
    open();
    fireEvent.click(screen.getByRole('button', { name: 'Seated section' }));
    fireEvent.click(screen.getByRole('button', { name: 'Add in available space' }));
    fireEvent.click(screen.getByRole('button', { name: 'Draw a custom row' }));
    const slider = screen.getByLabelText(/Bend the row/);
    fireEvent.change(slider, { target: { value: '20' } });
    expect(document.querySelector('.layout-editor-curve strong')).toHaveTextContent('20%');
  });

  it('keeps the preview read-only with full screen available', () => {
    open(true);
    expect(screen.queryByRole('toolbar')).toBeNull();
    expect(screen.getByRole('button', { name: 'Full screen' })).toBeVisible();
  });
});
