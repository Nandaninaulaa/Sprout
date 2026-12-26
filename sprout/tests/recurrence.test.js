import { describe, expect, it } from 'vitest';
import {
  localDateKey, nextOccurrence, scheduleTask, removeSchedule, occurrenceKey,
  completeOccurrence, undoCompletion, rollover, isDue,
} from '../src/recurrence.js';

const task = { id: 7, s: 'Maths', t: 'Revision', m: 25, tiny: 'Read', done: false };
const daily = { frequency: 'daily' };
const weekly = { frequency: 'weekly' };
const weekdays = { frequency: 'weekdays' };
const custom = { frequency: 'custom', days: [1, 3, 5] };
const friday = '2026-12-25';
const saturday = '2026-12-26';
const monday = '2026-12-28';

describe('calendar dates', () => {
  it.each([
    [daily, '2026-04-30', '2026-05-01'],
    [daily, '2026-12-31', '2027-01-01'],
    [daily, '2028-02-28', '2028-02-29'],
    [daily, '2028-02-29', '2028-03-01'],
    [daily, '2027-02-28', '2027-03-01'],
    [weekly, friday, '2027-01-01'],
    [weekdays, friday, monday],
    [weekdays, monday, '2026-12-29'],
    [custom, monday, '2026-12-30'],
    [{ frequency: 'custom', days: [0] }, saturday, '2026-12-27'],
  ])('advances %j from %s to %s', (rule, from, expected) => {
    expect(nextOccurrence(rule, from)).toBe(expected);
  });

  it.each([0, 23])('uses local date components at hour %i', hour => {
    expect(localDateKey(new Date(2026, 11, 25, hour, 5))).toBe(friday);
  });

  it.each(['2026-02-29', '2026-04-31', '2026-1-01', '', null, '0000-01-01'])(
    'rejects invalid start %j', start => expect(scheduleTask(task, daily, start)).toBeNull()
  );

  it.each([null, {}, { frequency: 'monthly' }, ...[[], [-1], [7], [1.5], ['1'], null]
    .map(days => ({ frequency: 'custom', days }))])('rejects %j', rule => {
    expect(scheduleTask(task, rule, friday)).toBeNull();
    expect(nextOccurrence(rule, friday)).toBeNull();
  });

  it('aligns the start inclusively and normalizes days without mutating the input', () => {
    const rule = { frequency: 'custom', days: [5, 1, 5] };
    expect(scheduleTask(task, rule, saturday)).toMatchObject({
      scheduledFor: monday, recurrence: { frequency: 'custom', days: [1, 5] },
    });
    expect(rule.days).toEqual([5, 1, 5]);
    expect(scheduleTask(task, weekdays, friday).scheduledFor).toBe(friday);
  });
});

describe('recurring task lifecycle', () => {
  const start = () => scheduleTask(task, daily, friday);
  const finish = (item, date, history = []) =>
    completeOccurrence(item, history, date, occurrenceKey(item));

  it('keeps today checked and ignores duplicate events and stale checkbox keys', () => {
    const original = start();
    const { task: done, history } = finish(original, friday);
    expect(original.done).toBe(false);
    expect(done).toMatchObject({ done: true, nextScheduledFor: saturday });
    expect(history).toEqual([{ key: '7:' + friday, taskId: 7, scheduledFor: friday,
      completedOn: friday, title: task.t, subject: task.s }]);
    expect(finish(done, friday, history).history).toEqual(history);
    expect(finish(original, friday, history).history).toEqual(history);
    const next = rollover(done, saturday);
    expect(next).toEqual({ ...original, scheduledFor: saturday });
    expect(completeOccurrence(next, history, saturday, occurrenceKey(original)).task.done).toBe(false);
    expect(rollover(next, saturday)).toBe(next);
  });

  it('blocks future completion even after overnight promotion', () => {
    const done = finish(scheduleTask(task, weekdays, friday), friday).task;
    expect(rollover(done, friday)).toBe(done);
    const future = rollover(done, saturday);
    expect(isDue(future, saturday)).toBe(false);
    expect(finish(future, saturday).history).toEqual([]);
    expect(isDue(future, monday)).toBe(true);
  });

  it.each([[daily, '2027-01-06'], [weekly, '2027-01-08'], [custom, '2027-01-06']])(
    'keeps one overdue %j occurrence and skips backlog', (rule, expected) => {
      const overdue = rollover(scheduleTask(task, rule, friday), '2027-01-05');
      const result = finish(overdue, '2027-01-05');
      expect(result.task.nextScheduledFor).toBe(expected);
      expect(result.history).toHaveLength(1);
      expect(result.history[0].scheduledFor).toBe(friday);
    });

  it('undo affects only the current occurrence on its completion day', () => {
    const first = finish(start(), friday);
    const next = rollover(first.task, saturday);
    const second = finish(next, saturday, first.history);
    const undo = date => undoCompletion(second.task, second.history, date, occurrenceKey(next));
    expect(undo(saturday)).toEqual({ task: next, history: first.history });
    expect(undo(monday)).toEqual(second);
    expect(finish(undo(saturday).task, saturday, first.history)).toEqual(second);
  });

  it('edits pending and completed schedules without rewriting past records', () => {
    const edited = scheduleTask(start(), weekdays, saturday);
    expect(edited.scheduledFor).toBe(monday);
    const { task: done, history } = finish(start(), friday);
    const changed = scheduleTask({ ...done, t: 'New' }, weekly, friday);
    expect(changed.nextScheduledFor).toBe('2027-01-01');
    expect(changed.done).toBe(true);
    expect(removeSchedule(changed)).toEqual({ ...task, t: 'New', done: true });
    expect(history[0].title).toBe('Revision');
    expect(removeSchedule(start())).toEqual(task);
  });

  it.each([daily, weekly])('preserves the edited %j start after undo and recompletion', rule => {
    const { task: done, history } = finish(start(), friday);
    const edited = scheduleTask(done, rule, monday);
    const undo = undoCompletion(edited, history, friday, occurrenceKey(edited));
    expect(finish(undo.task, friday, undo.history).task.nextScheduledFor).toBe(monday);
  });

  it('round trips offline and preserves prior completions across days', () => {
    const saved = JSON.parse(JSON.stringify(finish(start(), friday)));
    const result = finish(rollover(saved.task, saturday), saturday, saved.history);
    expect(result.history.map(x => x.key)).toEqual(['7:' + friday, '7:' + saturday]);
    expect(saved.history).toHaveLength(1);
  });

  it('leaves one-time tasks alone and fails safely on corrupt schedules', () => {
    expect(isDue(task, friday)).toBe(true);
    expect(rollover(task, monday)).toBe(task);
    for (const invalid of [task, { ...start(), recurrence: {} }, { ...start(), scheduledFor: 'bad' }]) {
      expect(finish(invalid, friday)).toEqual({ task: invalid, history: [] });
    }
    const invalid = { ...finish(start(), friday).task, nextScheduledFor: 'bad' };
    expect(rollover(invalid, monday)).toBe(invalid);
  });
});

it('validates the actual scheduled date and keeps valid deadlines when editing or stopping', () => {
  const dated = { ...task, priority: 'low', deadline: saturday };
  const first = scheduleTask(dated, daily, friday);
  expect(removeSchedule(first)).toEqual(dated);
  expect(scheduleTask(first, weekly, saturday).deadline).toBe(saturday);
  expect(scheduleTask(first, weekdays, saturday).deadline).toBeNull();
  expect(scheduleTask(dated, daily, monday).deadline).toBeNull();
});

it('preserves a deadline through completion and undo but never transfers it to a successor', () => {
  const first = scheduleTask({ ...task, priority: 'high', deadline: friday }, daily, friday);
  const key = occurrenceKey(first);
  const { task: done, history } = completeOccurrence(first, [], friday, key);
  const saved = structuredClone(history);
  expect(done.deadline).toBe(friday);
  expect(undoCompletion(done, history, friday, key).task).toEqual(first);
  const edited = scheduleTask(done, daily, monday);
  expect(edited.deadline).toBe(friday);
  expect(rollover(edited, saturday)).toMatchObject({
    priority: 'high', deadline: null, scheduledFor: monday, done: false,
  });
  expect(history).toEqual(saved);
});
