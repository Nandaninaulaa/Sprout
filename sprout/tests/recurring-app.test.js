import { expect, it, vi } from 'vitest';
import html from '../index.html?raw';
import { loadState, saveState, STORAGE_KEY } from '../src/storage.js';
import { scheduleTask, completeOccurrence, occurrenceKey } from '../src/recurrence.js';

const plain = id => ({ id, t: 'Read', tiny: 'Page', s: 'Books', done: false });
const daily = (id, date) => scheduleTask({ ...plain(id), s: 'Maths' }, { frequency: 'daily' }, date);
const defaults = { tasks: [], occurrenceHistory: [], completionHistory: [], hist: [], set: {} };
const saved = () => JSON.parse(localStorage.getItem(STORAGE_KEY));

it.each([{}, { occurrenceHistory: {}, completionHistory: [null], hist: null }])(
  'restores legacy tasks with safe history defaults %j', extra => {
    localStorage.setItem(STORAGE_KEY, JSON.stringify({ tasks: [plain(1)], ...extra }));
    expect(loadState(localStorage, defaults)).toEqual({ ...defaults, tasks: [plain(1)] });
  }
);

it.each(['2026-12-25', '2026-12-28'])('round trips a completion on %s through sprout.v1', date => {
  const item = daily(2, '2026-12-25');
  const result = completeOccurrence(item, [], date, occurrenceKey(item));
  const state = { ...defaults, tasks: [result.task], occurrenceHistory: result.history };
  expect(saveState(localStorage, state)).toBe(true);
  expect(loadState(localStorage, defaults)).toEqual(state);
});

async function mount(tasks, extra = {}) {
  vi.useFakeTimers();
  vi.setSystemTime(new Date(2026, 11, 25, 23, 59, 59));
  localStorage.setItem(STORAGE_KEY, JSON.stringify({ tasks, energy: 'low', ...extra }));
  document.body.innerHTML = new DOMParser().parseFromString(html, 'text/html').body.innerHTML;
  vi.stubGlobal('matchMedia', () => ({ matches: true }));
  vi.stubGlobal('scrollTo', vi.fn());
  history.replaceState(null, '', '#/today');
  await import('../src/main.js');
  vi.advanceTimersByTime(1);
}

const box = id => document.querySelector('#c' + id);
function toggle(input, checked) {
  input.checked = checked;
  input.dispatchEvent(new Event('change', { bubbles: true }));
}

it('keeps one completion per occurrence across midnight, undo, reset and deletion', async () => {
  const friday = '2026-12-25';
  const saturday = '2026-12-26';
  const prior = daily(5, '2026-12-20');
  const old = completeOccurrence(prior, [], '2026-12-20', occurrenceKey(prior));
  await mount([daily(1, '2026-12-29'), daily(2, friday), plain(3), plain(4), old.task], { occurrenceHistory: old.history });
  expect(saved().tasks[4].scheduledFor).toBe('2026-12-21');
  expect([...document.querySelectorAll('[data-a="tog"]')].map(el => el.id)).toEqual(['c2', 'c3']);
  expect(document.querySelector('#main').textContent).toContain('4 pending');
  // A synthetic early event must not bypass the due-date filter.
  const early = box(2).cloneNode();
  early.dataset.v = '1';
  early.dataset.occurrence = '1:2026-12-29';
  document.body.append(early);
  toggle(early, true);
  early.remove();
  expect(saved().tasks[0].done).toBe(false);
  toggle(box(3), true);
  expect(saved().completionHistory[0].id).toBe('3');
  toggle(box(3), false);
  const stale = box(2).cloneNode();
  toggle(box(2), true);
  toggle(box(2), true);
  expect(saved().occurrenceHistory).toHaveLength(2);
  expect(saved().tasks[1].nextScheduledFor).toBe(saturday);
  expect(saved().completionHistory.map(e => e.id)).toEqual(['2:' + friday]);
  expect(document.querySelector('[aria-label="Tasks done"]').getAttribute('aria-valuenow')).toBe('1');
  vi.advanceTimersByTime(1000);
  expect(box(2).checked).toBe(false);
  document.body.append(stale);
  toggle(stale, true);
  stale.remove();
  expect(saved().tasks[1].done).toBe(false);
  toggle(box(2), true);
  expect(saved().hist.map(day => day.k)).toEqual([friday, saturday]);
  expect(document.body.textContent).toContain('Maths (2)');
  toggle(box(2), false);
  expect(saved().completionHistory.map(e => e.id)).toEqual(['2:' + friday]);
  toggle(box(2), true);
  expect(saved().occurrenceHistory).toHaveLength(3);

  history.replaceState(null, '', '#/plan');
  window.dispatchEvent(new Event('hashchange'));
  document.querySelector('[data-a="rst"]').click();
  expect(saved().tasks[1].done).toBe(false);
  expect(saved().tasks[1].nextScheduledFor).toBeUndefined();
  expect(saved().occurrenceHistory).toHaveLength(2);
  expect(saved().completionHistory).toHaveLength(1);
  expect(saved().hist.at(-1).n).toBe(0);
  document.querySelector('#ed2').click();
  document.querySelector('#e1').value = 'Changed title';
  document.querySelector('form[data-a="save"]').dispatchEvent(new Event('submit', { bubbles: true }));
  expect(saved().tasks[1].t).toBe('Changed title');
  expect(saved().occurrenceHistory[1].title).toBe('Read');

  // Sleep past multiple due dates without firing the scheduled timer.
  history.replaceState(null, '', '#/today');
  window.dispatchEvent(new Event('hashchange'));
  toggle(box(2), true);
  vi.setSystemTime(new Date(2026, 11, 30, 8));
  window.dispatchEvent(new Event('pageshow'));
  expect(saved().tasks[1].scheduledFor).toBe('2026-12-27');
  expect(box(1)).toBeTruthy();
  expect(box(2).checked).toBe(false);
  toggle(box(2), true);
  expect(saved().tasks[1].nextScheduledFor).toBe('2026-12-31');
  expect(saved().completionHistory).toHaveLength(3);
  history.replaceState(null, '', '#/plan');
  window.dispatchEvent(new Event('hashchange'));
  document.querySelector('[data-a="del"][data-v="2"]').click();
  expect(saved().tasks.map(t => t.id)).toEqual([1, 3, 4, 5]);
  for (let i = 0; i < 2; i++) document.querySelector('[data-a="clr"]').click();
  expect(saved().tasks).toEqual([]);
  expect(saved().occurrenceHistory[1].key).toBe('2:' + friday);
  expect(saved().occurrenceHistory).toHaveLength(4);
  vi.useRealTimers();
});

it('rejects malformed history rows and restores a damaged pending successor', () => {
  const item = daily(2, '2026-12-25');
  const { task, history } = completeOccurrence(item, [], item.scheduledFor, occurrenceKey(item));
  const corrupt = { ...task, nextScheduledFor: 'bad' };
  saveState(localStorage, { tasks: [corrupt], occurrenceHistory: [...history, {}], hist: [{}] });
  const restored = loadState(localStorage, defaults);
  expect(restored.tasks).toEqual([task]);
  expect(restored.occurrenceHistory).toEqual(history);
  expect(restored.hist).toEqual([]);
});

it('keeps the first valid snapshot per key and rejects impossible history', () => {
  const task = daily(2, '2026-12-25');
  const [row] = completeOccurrence(task, [], task.scheduledFor, occurrenceKey(task)).history;
  saveState(localStorage, { occurrenceHistory: [
    { ...row, completedOn: '2026-12-24' },
    { ...row, completedOn: '2026-12-32' },
    { ...row, scheduledFor: '2026-02-30', key: '2:2026-02-30' },
    row, { ...row, title: 'Duplicate' },
  ] });
  expect(loadState(localStorage, defaults).occurrenceHistory).toEqual([row]);
});

it.each([undefined, 'invalid', '2026-12-24'])('repairs completedOn %s using matching history only', completedOn => {
  const item = daily(2, '2026-12-25');
  const { task, history } = completeOccurrence(item, [], '2026-12-28', occurrenceKey(item));
  const broken = { ...task, completedOn, nextScheduledFor: '2026-12-22' };
  const activity = { id: history[0].key, subject: 'Maths', at: '2026-12-28T12:00:00Z' };
  const other = { ...activity, id: '3' };
  const data = { tasks: [broken], completionHistory: [other, activity] };
  saveState(localStorage, { ...data, occurrenceHistory: history });
  const recovered = loadState(localStorage, defaults);
  expect(recovered.tasks).toEqual([task]);
  expect(recovered.completionHistory).toEqual([other, activity]);
  expect(recovered.occurrenceHistory).toEqual(history);

  saveState(localStorage, data);
  const pending = loadState(localStorage, defaults);
  expect(pending.tasks).toEqual([item]);
  expect(pending.completionHistory).toEqual([other]);
  expect(pending.occurrenceHistory).toEqual([]);
  expect(completeOccurrence(pending.tasks[0], [], '2026-12-29', occurrenceKey(item)).task.done).toBe(true);
});
