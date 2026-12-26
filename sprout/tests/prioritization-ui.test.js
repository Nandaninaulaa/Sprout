import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import html from '../index.html?raw';
import { STORAGE_KEY } from '../src/storage.js';

const $ = selector => document.querySelector(selector);
const state = () => JSON.parse(localStorage.getItem(STORAGE_KEY));
const form = action => $('form[data-a="' + action + '"]');
const submit = f => f.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
const task = (id, props = {}) => ({ id, t: 'Task ' + id, s: 'Art', tiny: 'Step ' + id,
  m: 25, done: false, ...props });
const day = '2026-12-25';
const tomorrow = '2026-12-26';
const boxes = () => [...document.querySelectorAll('[data-a=tog]')].map(el => el.id);
const progress = () => ['now', 'max'].map(key => $('[role=progressbar]').getAttribute('aria-value' + key));
const go = page => {
  history.replaceState(null, '', '#/' + page);
  window.dispatchEvent(new Event('hashchange'));
};
function energy(value) {
  go('checkin');
  $('[data-a=energy][data-v=' + value + ']').click();
  go('today');
}

let listeners;
function cleanup() {
  for (const [target, spy] of listeners || []) {
    for (const args of spy.mock.calls) target.removeEventListener(...args);
    spy.mockRestore();
  }
  vi.clearAllTimers();
  document.body.replaceChildren();
}
async function mount(tasks, level = 'great', route = 'today') {
  // Clearing fake timers can reset the clock to its original real-time value.
  // Preserve the scenario date across cleanup and simulated reloads.
  const scenarioTime = Date.now();
  cleanup();
  vi.setSystemTime(scenarioTime);
  vi.resetModules();
  if (tasks) localStorage.setItem(STORAGE_KEY, JSON.stringify({ tasks, energy: level }));
  document.body.innerHTML = new DOMParser().parseFromString(html, 'text/html').body.innerHTML;
  history.replaceState(null, '', '#/' + route);
  listeners = [window, document].map(t => [t, vi.spyOn(t, 'addEventListener')]);
  await import('../src/main.js');
  vi.advanceTimersByTime(1);
}
beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date(2026, 11, 25, 10));
  vi.stubGlobal('matchMedia', () => ({ matches: true }));
  vi.stubGlobal('scrollTo', vi.fn());
});
afterEach(() => {
  cleanup();
  listeners = null;
  localStorage.clear();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

it('creates, edits and removes a deadline and restores priority across reload', async () => {
  await mount([task(1)], 'great', 'plan');
  expect($('#ed1').closest('li').textContent).toContain('Medium priority');
  const f = form('single');
  expect(f.elements.priority.value).toBe('medium');
  f.elements.t.value = 'Read';
  f.elements.priority.value = 'high';
  f.elements.deadline.value = '2026-12-23';
  submit(f);
  const id = state().tasks[1].id;
  await mount();
  expect(boxes()[0]).toBe('c' + id);
  expect($('#c' + id).closest('li').textContent).toContain('Overdue');
  go('plan');
  $('#ed' + id).click();
  const edit = form('save');
  expect(edit.elements.priority.value).toBe('high');
  expect(edit.elements.deadline.value).toBe('2026-12-23');
  edit.elements.t.value = 'Revised';
  submit(edit);
  expect(state().tasks[1]).toMatchObject({ priority: 'high', deadline: '2026-12-23' });
  $('#ed' + id).click();
  form('save').elements.priority.value = 'low';
  form('save').querySelector('[data-a=clearDeadline]').click();
  submit(form('save'));
  expect(state().tasks[1]).toMatchObject({ priority: 'low', deadline: null });
});

it('validates a reschedule before saving and preserves fields when stopping recurrence', async () => {
  await mount([task(1, { deadline: day, priority: 'high' })], 'great', 'plan');
  $('#ed1').click();
  const f = form('save');
  f.elements.frequency.value = 'daily';
  f.elements.start.value = tomorrow;
  submit(f);
  expect(f.querySelector('[role=alert]').textContent).toMatch(/deadline/i);
  expect(document.activeElement).toBe(f.elements.deadline);
  expect(state().tasks[0].deadline).toBe(day);
  f.elements.deadline.value = tomorrow;
  submit(f);
  expect(state().tasks[0].scheduledFor).toBe(tomorrow);
  $('#ed1').click();
  form('save').elements.frequency.value = '';
  submit(form('save'));
  expect(state().tasks[0]).toMatchObject({ priority: 'high', deadline: tomorrow });
});

it('orders by urgency, priority and energy without promoting future repeats', async () => {
  await mount([task(1, { m: 45 }), task(2, { m: 10 }), task(3, { priority: 'high' }),
    task(4, { priority: 'low', deadline: day }),
    task(5, { scheduledFor: tomorrow, recurrence: { frequency: 'daily' }, deadline: tomorrow })]);
  expect(boxes()).toEqual(['c4', 'c3', 'c1', 'c2']);
  expect($('#c4').closest('li').textContent).toMatch(/Due today/);
  expect($('#c3').closest('li').textContent).toContain('High priority');
  expect($('#study-recommendations').parentElement.textContent).toContain('4 pending');
  energy('okay');
  expect(boxes()).toEqual(['c4', 'c3', 'c2', 'c1']);
  energy('low');
  expect(boxes()).toEqual(['c4', 'c3']);
  expect($('#c4').closest('li').textContent).toContain('Step 4');
});

it('persists manual moves across energy, reload and edits independently of My tasks', async () => {
  await mount([task(1), task(2, { priority: 'high' }), task(3)]);
  expect($('#rec-up-2').disabled).toBe(true);
  expect($('#rec-down-3').disabled).toBe(true);
  $('#nt').value = 'Unfinished draft';
  $('#rec-down-2').click();
  expect($('#nt').value).toBe('Unfinished draft');
  expect(boxes()).toEqual(['c1', 'c2', 'c3']);
  expect(state().recommendationOrder).toEqual(['1', '2', '3']);
  expect(state().tasks.map(t => t.id)).toEqual([1, 2, 3]);
  $('#rec-up-3').click();
  await mount();
  expect(boxes()).toEqual(['c1', 'c3', 'c2']);
  energy('low');
  go('plan');
  $('#ed2').click();
  form('save').elements.deadline.value = tomorrow;
  form('save').elements.priority.value = 'low';
  submit(form('save'));
  go('today');
  expect(boxes()).toEqual(['c1', 'c3']);
  expect($('#more-tasks').textContent).toMatch(/1 urgent/);
  $('#more-tasks').click();
  expect(boxes()).toEqual(['c1', 'c3', 'c2']);
  expect($('#c2').closest('li').textContent).toMatch(/Due tomorrow/);
  $('#c2').click();
  expect($('#more-tasks').textContent).not.toMatch(/1 urgent/);
  $('#c2').click();
  go('plan');
  $('#x3').click();
  expect(state().recommendationOrder).toEqual(['1', '2']);
  go('today');
  $('#restore-order').click();
  expect(boxes()).toEqual(['c2', 'c1']);
  expect(state().recommendationOrder).toBeNull();
});

it('keeps visible progress, plant and undo stable through final completion', async () => {
  await mount([task(1), task(2), task(3, { deadline: day })], 'low');
  expect(boxes()).toEqual(['c3', 'c1']);
  $('#c3').click();
  expect(progress()).toEqual(['1', '2']);
  expect($('#rec-up-3')).toBeNull();
  expect($('#pl svg').getAttribute('aria-label')).toContain('stage 3');
  $('#c1').click();
  expect(progress()).toEqual(['2', '2']);
  expect($('#pl svg').getAttribute('aria-label')).toContain('stage 5');
  expect(state().hist.at(-1).n).toBe(2);
  $('#c3').click();
  expect(progress()).toEqual(['1', '2']);
  expect($('#rec-up-3')).toBeTruthy();
});

it('retires a manual occurrence and deadline at midnight without touching its history', async () => {
  await mount([task(1, { recurrence: { frequency: 'daily' }, scheduledFor: day,
    deadline: day, priority: 'high' }), task(2)]);
  $('#rec-down-1').click();
  $('#c1').click();
  expect(state().tasks[0].deadline).toBe(day);
  $('#c1').click();
  expect(state().recommendationOrder).toEqual(['2', '1:' + day]);
  $('#c1').click();
  const history = state().occurrenceHistory;
  vi.setSystemTime(new Date(2026, 11, 26, 8));
  window.dispatchEvent(new Event('pageshow'));
  expect(state().tasks[0]).toMatchObject({ deadline: null, priority: 'high', scheduledFor: tomorrow });
  expect(state().recommendationOrder).toEqual(['2', '1:' + tomorrow]);
  expect(state().occurrenceHistory).toEqual(history);
});

it('retains order on reset and clears it on clear-all and demo replacement', async () => {
  await mount([task(1), task(2)]);
  $('#rec-down-1').click();
  $('#c2').click();
  go('plan');
  $('[data-a=rst]').click();
  expect(state().recommendationOrder).toEqual(['2', '1']);
  $('[data-a=clr]').click();
  $('[data-a=clr]').click();
  expect(state().recommendationOrder).toBeNull();
  await mount([task(1), task(2)]);
  $('#rec-down-1').click();
  go('');
  $('[data-a=demo]').click();
  expect(state().recommendationOrder).toBeNull();
});

it('refreshes My tasks deadlines on resume without replacing an open editor', async () => {
  await mount([task(1, { deadline: day }), task(2, { deadline: tomorrow })], 'okay', 'plan');
  $('#ed2').click();
  $('#e1').value = 'Draft';
  vi.setSystemTime(new Date(2026, 11, 26, 8));
  window.dispatchEvent(new Event('pageshow'));
  expect($('#ed1').closest('li').textContent).toContain('Overdue');
  expect($('#e1').value).toBe('Draft');
});

it('identifies matching tiny steps by task name and moves the intended task', async () => {
  await mount([task(1, { tiny: 'Read' }), task(2, { tiny: 'Read' })], 'low');
  expect($('#c1').labels[0].textContent).toContain('Task 1');
  expect($('#c2').labels[0].textContent).toContain('Task 2');
  $('#rec-up-2').click();
  expect(boxes()).toEqual(['c2', 'c1']);
  expect(document.activeElement).toBe($('#c2'));
});

it('renders malformed saved identifiers and estimates as text, never markup', async () => {
  await mount([task('7" data-probe="id', { m: '<i data-probe>25</i>' }),
    task(2, { priority: '<i data-probe>', deadline: '2026-02-30' })]);
  expect($('[data-probe]')).toBeNull();
  expect($('#c2').closest('li').textContent).toContain('Medium priority');
  go('plan');
  expect($('[data-probe]')).toBeNull();
});

it('keeps a stale deadline edit off a new occurrence and retains history', async () => {
  await mount([task(1, { recurrence: { frequency: 'daily' }, scheduledFor: day, deadline: day })]);
  $('#c1').click();
  const history = state().occurrenceHistory;
  go('plan');
  $('#ed1').click();
  const f = form('save');
  f.elements.deadline.value = tomorrow;
  vi.setSystemTime(new Date(2026, 11, 26, 8));
  submit(f);
  expect(f.querySelector('[role=alert]').textContent).toMatch(/rolled over/);
  expect(state().tasks[0]).toMatchObject({ scheduledFor: tomorrow, deadline: null, done: false });
  expect(state().occurrenceHistory).toEqual(history);
});

it.each([['low', 2], ['okay', 4]])('keeps %s overflow separate from goal progress', async (level, limit) => {
  const tasks = Array.from({ length: 6 }, (_, i) => task(i + 1, { deadline: day }));
  await mount([...tasks, task(7, { recurrence: { frequency: 'daily' },
    scheduledFor: tomorrow, deadline: tomorrow })], level);
  expect($('#more-tasks').textContent).toContain((6 - limit) + ' urgent');
  $('#more-tasks').focus();
  $('#more-tasks').click();
  expect(document.activeElement).toBe($('#more-tasks'));
  expect($('#more-tasks').getAttribute('aria-expanded')).toBe('true');
  expect(boxes()).toEqual(tasks.map(t => 'c' + t.id));
  $('#c6').click();
  expect(progress()).toEqual(['0', String(limit)]);
  expect($('#more-tasks').textContent).toContain((5 - limit) + ' urgent');
  $('#c6').click();
  expect($('#more-tasks').textContent).toContain((6 - limit) + ' urgent');
  $('#rec-up-6').click();
  expect(state().recommendationOrder).toEqual(['1', '2', '3', '4', '6', '5']);
  go('plan');
  $('#x5').click();
  go('today');
  expect($('#more-tasks').textContent).toContain((5 - limit) + ' urgent');
});

it('counts the current goal after edits, additions, energy changes and deletion', async () => {
  await mount([task(1), task(2), task(3)], 'okay');
  $('#c2').click();
  expect(progress()).toEqual(['1', '3']);
  energy('low');
  expect(progress()).toEqual(['1', '2']);
  go('plan');
  $('#ed3').click();
  form('save').elements.priority.value = 'high';
  submit(form('save'));
  go('today');
  expect(progress()).toEqual(['0', '2']);
  $('#more-tasks').click();
  expect($('#c2').checked).toBe(true);
  go('plan');
  $('#ed2').click();
  form('save').elements.deadline.value = day;
  submit(form('save'));
  form('single').elements.t.value = 'New';
  submit(form('single'));
  go('today');
  expect(progress()).toEqual(['1', '2']);
  energy('great');
  expect(progress()).toEqual(['1', '4']);
  go('plan');
  $('#x2').click();
  go('today');
  expect(progress()).toEqual(['0', '3']);
  for (const id of boxes()) $('#' + id).click();
  expect(progress()).toEqual(['3', '3']);
  expect($('[data-a=rec-up]')).toBeNull();
  go('plan');
  $('[data-a=clr]').click();
  $('[data-a=clr]').click();
  go('today');
  expect(boxes()).toEqual([]);
});
