import { act, renderHook } from '@testing-library/react';
import { beforeEach, describe, expect, it } from 'vitest';
import {
  navLayoutPreferenceKey,
  readNavLayout,
  resetNavLayoutForTests,
  useNavLayoutPreference,
} from './useNavLayoutPreference';

describe('useNavLayoutPreference', () => {
  beforeEach(() => {
    window.localStorage.clear();
    resetNavLayoutForTests();
  });

  it('defaults to the top bar', () => {
    expect(readNavLayout()).toBe('top');
  });

  it('remembers the chosen layout on the device', () => {
    const { result } = renderHook(() => useNavLayoutPreference());
    act(() => result.current.setLayout('sidebar'));
    expect(result.current.layout).toBe('sidebar');
    expect(window.localStorage.getItem(navLayoutPreferenceKey)).toBe('sidebar');
    resetNavLayoutForTests();
    expect(readNavLayout()).toBe('sidebar');
  });
});
