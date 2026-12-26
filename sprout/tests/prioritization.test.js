import { expect, it } from 'vitest';
import { moveRecommendation, recommendations } from '../src/prioritization.js';
import { completeOccurrence, localDateKey, occurrenceKey, rollover, scheduleTask,
  undoCompletion } from '../src/recurrence.js';

const today = '2026-12-31';
const next = '2027-01-01';
const task = (id, fields = {}) => ({ id, done: false, ...fields });
const ids = plan => plan.items.map(item => item.task.id);

it('ranks urgency before priority, then date before energy across years', () => {
  const tasks = [
    task(1, { priority: 'high' }),
    task(2, { deadline: '2027-01-03', priority: 'high' }),
    task(3, { deadline: next, priority: 'low' }),
    task(4, { deadline: '2027-01-02', priority: 'high', m: 60 }),
    task(5, { deadline: today }),
    task(6, { deadline: '2026-12-30', priority: 'low' }),
    task(7, { deadline: next, priority: 'high', m: 10 }),
  ];
  const plan = recommendations(tasks, 'great', today);
  expect(ids(plan)).toEqual([6, 5, 7, 4, 3, 2, 1]);
  expect(plan.items.map(item => item.urgency))
    .toEqual(['overdue', 'today', 'soon', 'soon', 'soon', 'later', 'later']);
});

it('defaults legacy and malformed fields without changing the original objects', () => {
  const tasks = Object.freeze([
    Object.freeze(task(1, { priority: 'low' })),
    Object.freeze(task(2, { priority: 'urgent', deadline: '2026-02-29' })),
    Object.freeze(task(3)), Object.freeze(task(4, { priority: 'high' })),
  ]);
  const plan = recommendations(tasks, 'okay', today);
  expect(ids(plan)).toEqual([4, 2, 3, 1]);
  expect(plan.items[1]).toMatchObject({ priority: 'medium', deadline: null });
  expect(plan.items[2].task).toBe(tasks[2]);
  expect(recommendations(tasks, 'okay', today)).toEqual(plan);
  expect(recommendations([], 'okay', today)).toEqual({ items: [], order: null });
});

it.each([
  ['low', [1, 2, 3, 4]], ['okay', [2, 3, 1, 4]], ['great', [4, 2, 3, 1]],
])('prefers duration groups at %s energy with stable ties', (energy, expected) => {
  const tasks = [10, 11, 25, 26].map((m, i) => task(i + 1, { m }));
  const plan = recommendations(tasks, energy, today);
  expect(ids(plan)).toEqual(expected);
  expect(plan.items[0].energyFit).toBe(true);
  expect(plan.items.at(-1).energyFit).toBe(false);
});

it('defaults missing or invalid estimates to 25 minutes', () => {
  const tasks = [undefined, NaN, 0, 'bad', Infinity].map((m, i) => task(i, { m }));
  expect(recommendations(tasks, 'okay', today).items.map(x => x.minutes))
    .toEqual([25, 25, 25, 25, 25]);
});

it.each([
  [new Date(2028, 1, 27, 23, 59), '2028-02-29'],
  [new Date(2026, 2, 7, 23, 59), '2026-03-09'],
  [new Date(2026, 9, 31, 0, 1), '2026-11-02'],
])('counts two civil dates from %s', (now, deadline) => {
  expect(recommendations([task(1, { deadline })], 'low', localDateKey(now))
    .items[0].urgency).toBe('soon');
});

it('moves the entire active list independently and restores automatic order with null', () => {
  const tasks = [task(1), task(2), task(3, { priority: 'high' }), task(4, { done: true })];
  const auto = recommendations(tasks, 'low', today);
  expect(ids(auto)).toEqual([3, 1, 2]);
  expect(moveRecommendation(auto, '3', -1)).toBeNull();
  const order = moveRecommendation(auto, '1', -1);
  expect(order).toEqual(['1', '3', '2']);
  const manual = recommendations(tasks, 'great', today, order);
  expect(ids(manual)).toEqual([1, 3, 2]);
  expect(moveRecommendation(manual, '1', 1)).toEqual(['3', '1', '2']);
  expect(recommendations(tasks, 'low', today, null)).toEqual(auto);
  expect(tasks.map(t => t.id)).toEqual([1, 2, 3, 4]);
});

it('cleans stale keys and appends newly eligible tasks without displacing manual choices', () => {
  const tasks = [task(1), task(2), task(3, { deadline: today })];
  const order = ['2', null, '2', 1, 'deleted', '1'];
  const plan = recommendations(tasks, 'okay', today, order);
  expect(plan.order).toEqual(['2', '1', '3']);
  expect(ids(plan)).toEqual([2, 1, 3]);
  expect(recommendations(tasks.slice(1), 'great', today, plan.order).order).toEqual(['2', '3']);
  expect(recommendations(tasks, 'great', today, 'bad').order).toBeNull();
});

it('keeps an undo slot while moving pending work, then retires the old occurrence', () => {
  const first = scheduleTask(task(1), { frequency: 'weekly' }, today);
  const key = occurrenceKey(first);
  const order = ['2', key, '3'];
  const plan = (row, day, keys) => recommendations([row, task(2), task(3)], 'low', day, keys);
  const done = completeOccurrence(first, [], today, key);
  const pending = plan(done.task, today, order);
  expect(ids(pending)).toEqual([2, 3]);
  const moved = moveRecommendation(pending, '3', -1);
  expect(moved).toEqual(['3', key, '2']);
  const undo = undoCompletion(done.task, done.history, today, key);
  expect(ids(plan(undo.task, today, moved))).toEqual([3, 1, 2]);
  const successor = rollover(done.task, next);
  expect(plan(successor, next, moved).order).toEqual(['3', '2']);
  expect(ids(plan(successor, next, moved))).toEqual([3, 2]);
  expect(plan(successor, '2027-01-07', moved).order).toEqual(['3', '2', '1:2027-01-07']);
});
