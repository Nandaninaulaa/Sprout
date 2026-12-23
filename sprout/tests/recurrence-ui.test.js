import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import html from '../index.html?raw';
import { loadState, STORAGE_KEY } from '../src/storage.js';

const $ = selector => document.querySelector(selector);
const state = () => JSON.parse(localStorage.getItem(STORAGE_KEY));
const form = action => $('form[data-a="' + action + '"]');
const submit = f => f.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
function go(route) {
  history.replaceState(null, '', '#/' + route);
  window.dispatchEvent(new Event('hashchange'));
}
function repeat(f, value) {
  f.elements.frequency.value = value;
  f.elements.frequency.dispatchEvent(new Event('change', { bubbles: true }));
}

beforeEach(async () => {
  vi.resetModules();
  localStorage.clear();
  vi.useFakeTimers();
  vi.setSystemTime(new Date(2026, 11, 25, 10));
  vi.stubGlobal('matchMedia', () => ({ matches: true }));
  vi.stubGlobal('scrollTo', vi.fn());
  localStorage.setItem(STORAGE_KEY, JSON.stringify({ energy: 'great' }));
  document.body.innerHTML = new DOMParser().parseFromString(html, 'text/html').body.innerHTML;
  history.replaceState(null, '', '#/plan');
  // main registers delegated listeners at import time. Remove only those on teardown.
  const listeners = [window, document].map(target => [target, vi.spyOn(target, 'addEventListener')]);
  await import('../src/main.js');
  vi.advanceTimersByTime(1);
  return () => {
    for (const [target, spy] of listeners) {
      for (const args of spy.mock.calls) target.removeEventListener(...args);
      spy.mockRestore();
    }
  };
});

afterEach(() => {
  vi.clearAllTimers();
  vi.useRealTimers();
  vi.unstubAllGlobals();
  document.body.replaceChildren();
  localStorage.clear();
});

it.each(['daily', 'weekly', 'weekdays', 'custom'])('creates and restores %s tasks', frequency => {
  go('plan');
  const f = form('single');
  expect(f).toBeTruthy();
  expect(f.elements.frequency.value).toBe('');
  f.elements.t.value = frequency;
  repeat(f, frequency);
  expect(f.elements.start.value).toBe('2026-12-25');
  if (frequency === 'custom') f.querySelector('[value="1"]').click();
  submit(f);
  const task = loadState(localStorage, { tasks: [] }).tasks.at(-1);
  expect(task.recurrence.frequency).toBe(frequency);
  expect(task.scheduledFor).toBe(frequency === 'custom' ? '2026-12-28' : '2026-12-25');
  expect($('#ed' + task.id)).toBeTruthy();
});

it('rejects missing days and dates, then updates and stops a future schedule', () => {
  go('plan');
  const f = form('single');
  f.elements.t.value = 'Future';
  repeat(f, 'custom');
  submit(f);
  expect(f.textContent).toContain('Choose at least one day');
  f.querySelector('[value="1"]').click();
  f.elements.start.value = '';
  submit(f);
  expect(f.textContent).toContain('Choose a valid start date');
  f.elements.start.value = '2027-01-01';
  submit(f);
  const id = state().tasks.at(-1).id;
  expect($('#ed' + id).closest('li').textContent).toContain('Upcoming');
  go('today');
  expect($('#c' + id)).toBeNull();
  go('plan');
  $('#ed' + id).click();
  expect(form('save').querySelector('[value="1"]').checked).toBe(true);
  repeat(form('save'), 'weekly');
  submit(form('save'));
  expect(state().tasks.at(-1).recurrence.frequency).toBe('weekly');
  $('#ed' + id).click();
  repeat(form('save'), '');
  submit(form('save'));
  expect(state().tasks.at(-1).recurrence).toBeUndefined();
});

it('shows overdue, next date, undo and historical snapshots after removal and deletion', () => {
  go('plan');
  const f = form('single');
  f.elements.t.value = 'Study';
  f.elements.s.value = 'Art';
  repeat(f, 'daily');
  f.elements.start.value = '2026-12-24';
  submit(f);
  const id = state().tasks.at(-1).id;
  go('today');
  const row = () => $('#c' + id).closest('li');
  expect(row().textContent).toContain('Overdue');
  $('#c' + id).click();
  expect(row().textContent).toContain('Next');
  expect(row().textContent).toContain('26 Dec 2026');
  $('#c' + id).click();
  expect(state().occurrenceHistory).toEqual([]);
  $('#c' + id).click();
  go('plan');
  expect($('#x' + id).textContent).toContain('stop');
  $('#ed' + id).click();
  form('save').elements.t.value = 'Changed';
  repeat(form('save'), '');
  submit(form('save'));
  $('#x' + id).click();
  const log = $('#recurring-history').textContent;
  for (const text of ['Study', 'Art', '24 Dec 2026', '25 Dec 2026']) expect(log).toContain(text);
  expect(log).not.toContain('Changed');
});

it('preserves one-time single, bulk and quick entry and unique IDs', () => {
  go('plan');
  form('single').elements.t.value = 'Once';
  submit(form('single'));
  $('#bk').value = 'A\nB';
  submit(form('bulk'));
  go('today');
  $('#nt').value = 'Quick';
  submit(form('add'));
  const tasks = state().tasks;
  expect(tasks.slice(-4).map(t => t.t)).toEqual(['Once', 'A', 'B', 'Quick']);
  expect(tasks.slice(-4).every(t => !t.recurrence)).toBe(true);
  expect(new Set(tasks.map(t => t.id)).size).toBe(tasks.length);
});

it('edits a rolled over schedule without reusing a completed date', () => {
  go('plan');
  const f = form('single');
  f.elements.t.value = 'Rollover';
  repeat(f, 'daily');
  submit(f);
  const id = state().tasks.at(-1).id;
  go('today');
  $('#c' + id).click();
  vi.setSystemTime(new Date(2026, 11, 26, 9));
  go('plan');
  $('#ed' + id).click();
  repeat(form('save'), 'weekly');
  submit(form('save'));
  expect(state().tasks.at(-1)).toMatchObject({
    scheduledFor: '2026-12-26', recurrence: { frequency: 'weekly' },
  });
  expect(state().occurrenceHistory.at(-1).scheduledFor).toBe('2026-12-25');
});

it('renders user text literally in tasks and completion history', () => {
  go('plan');
  const f = form('single');
  const title = 'Review <em>chapter</em> & "notes"';
  f.elements.t.value = title;
  f.elements.s.value = '<b>Art</b>';
  repeat(f, 'daily');
  submit(f);
  const id = state().tasks.at(-1).id;
  expect($('#ed' + id).closest('li').textContent).toContain(title);
  go('today');
  $('#c' + id).click();
  go('plan');
  expect($('#recurring-history').textContent).toContain(title);
  expect($('#recurring-history').textContent).toContain('<b>Art</b>');
  expect($('#recurring-history em')).toBeNull();
});

it('prevents a recurring task from silently exhausting its date range', () => {
  go('plan');
  const f = form('single');
  f.elements.t.value = 'End of range';
  repeat(f, 'daily');
  f.elements.start.value = '9999-12-31';
  submit(f);
  expect(f.querySelector('[role="alert"]').textContent).toMatch(/date/i);
});

it('protects the active occurrence when an open editor spans rollover', () => {
  vi.setSystemTime(new Date(2026, 11, 25, 10));
  go('plan');
  const f = form('single');
  f.elements.t.value = 'Revision';
  repeat(f, 'daily');
  f.elements.start.value = '2026-12-20';
  submit(f);
  const id = state().tasks.at(-1).id;
  go('today');
  $('#c' + id).click();
  go('plan');
  $('#ed' + id).click();
  const editor = form('save');
  vi.setSystemTime(new Date(2026, 11, 26, 9));
  window.dispatchEvent(new Event('pageshow'));
  const active = state().tasks.at(-1);
  expect(active).toMatchObject({ done: false, scheduledFor: '2026-12-26' });
  repeat(editor, 'custom');
  editor.querySelector('[value="1"]').click();
  submit(editor);
  expect(state().tasks.at(-1)).toEqual(active);
  expect(editor.querySelector('[role="alert"]').textContent).toMatch(/reopen/i);
  expect(document.activeElement).toBe(editor.elements.frequency);
  repeat(editor, '');
  submit(editor);
  expect(state().tasks.at(-1)).toEqual(active);
  repeat(editor, 'daily');
  editor.elements.t.value = 'Updated';
  submit(editor);
  expect(state().tasks.at(-1)).toEqual({ ...active, t: 'Updated' });
});

it('reloads demo tasks with fresh identities and preserves past occurrences', () => {
  function demo() {
    go('');
    $('[data-a="demo"]').click();
    go('checkin');
    $('[data-a="energy"][data-v="great"]').click();
    go('plan');
    return state().tasks.map(t => t.id);
  }
  function completeFirst(id) {
    $('#ed' + id).click();
    repeat(form('save'), 'daily');
    submit(form('save'));
    go('today');
    $('#c' + id).click();
  }
  const first = demo();
  completeFirst(first[0]);
  const record = state().occurrenceHistory.at(-1);
  const second = demo();
  expect(new Set([...first, ...second]).size).toBe(first.length + second.length);
  completeFirst(second[0]);
  expect(state().occurrenceHistory.slice(-2)).toEqual([
    record, expect.objectContaining({ taskId: second[0] }),
  ]);
});
