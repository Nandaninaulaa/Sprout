import { beforeEach, describe, expect, it, vi } from 'vitest';
import { loadState, saveState, STORAGE_KEY } from '../src/storage.js';

const defaults = {
  set: { theme: 'auto', size: 16 },
  energy: null, tasks: [],
};

describe('localStorage persistence', () => {
  beforeEach(() => localStorage.clear());

  it('persists tasks, check-in and settings across loads', () => {
    const state = { set: { theme: 'dark', size: 20 },
      energy: 'low', tasks: [{ id: 7, t: 'Study', done: true }] };
    expect(saveState(localStorage, state)).toBe(true);
    expect(JSON.parse(localStorage.getItem(STORAGE_KEY))).toEqual(state);
    expect(loadState(localStorage, defaults)).toEqual(state);
  });

  it('uses missing defaults and deep-merges settings for old saved data', () => {
    localStorage.setItem(STORAGE_KEY, JSON.stringify({ energy: 'okay', set: { theme: 'dark' } }));
    expect(loadState(localStorage, defaults)).toEqual({
      energy: 'okay', tasks: [], set: { theme: 'dark', size: 16 },
    });
  });

  it('recovers from corrupt or structurally invalid saved data', () => {
    localStorage.setItem(STORAGE_KEY, '{');
    expect(loadState(localStorage, defaults)).toEqual(defaults);
    localStorage.setItem(STORAGE_KEY, 'null');
    expect(loadState(localStorage, defaults)).toEqual(defaults);
    localStorage.setItem(STORAGE_KEY, '[]');
    expect(loadState(localStorage, defaults)).toEqual(defaults);
  });

  it('handles unavailable storage without throwing', () => {
    const broken = {
      getItem: vi.fn(() => { throw new Error('blocked'); }),
      setItem: vi.fn(() => { throw new Error('quota exceeded'); }),
    };
    expect(loadState(broken, defaults)).toEqual(defaults);
    expect(saveState(broken, defaults)).toBe(false);
  });
});
