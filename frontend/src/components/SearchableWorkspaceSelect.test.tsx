import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { SearchableWorkspaceSelect } from './SearchableWorkspaceSelect';

const options = Array.from({ length: 10 }, (_, index) => ({
  value: 'o' + index,
  label: index === 7 ? 'Saigon Live' : 'Organization ' + index,
}));

function renderSelect(list = options, onChange = vi.fn()) {
  render(
    <SearchableWorkspaceSelect
      label="Organization"
      searchLabel="Search organizations"
      noMatchLabel="No match"
      value="o0"
      options={list}
      onChange={onChange}
    />,
  );
  return onChange;
}

describe('SearchableWorkspaceSelect', () => {
  it('hides the search field for short lists', () => {
    renderSelect(options.slice(0, 3));
    expect(screen.queryByRole('searchbox')).not.toBeInTheDocument();
  });

  it('filters long lists, keeps the selection and reports a choice', () => {
    const onChange = renderSelect();
    fireEvent.change(screen.getByRole('searchbox', { name: 'Search organizations' }), {
      target: { value: 'saigon' },
    });
    fireEvent.click(screen.getByRole('combobox', { name: 'Organization' }));
    const names = screen.getAllByRole('option').map((option) => option.textContent);
    expect(names).toEqual(['Organization 0', 'Saigon Live']);
    fireEvent.click(screen.getByRole('option', { name: 'Saigon Live' }));
    expect(onChange).toHaveBeenCalledWith('o7');
  });

  it('explains when nothing matches', () => {
    renderSelect();
    fireEvent.change(screen.getByRole('searchbox'), { target: { value: 'zzz' } });
    expect(screen.getByRole('status')).toHaveTextContent('No match');
  });
});
