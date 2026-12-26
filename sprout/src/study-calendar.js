import { calendar, taskDeadline, nextOccurrence, occurrenceKey } from './recurrence.js';

/**
 * All calendar calculations use civil YYYY-MM-DD keys at UTC midnight.
 * Local wall clock is only read at the UI boundary; no date is parsed
 * as a midnight instant in a user's current timezone.
 */
export function shiftCalendar(date, view, count = 1) {
  const start = calendar(date);
  if (!start || !['month', 'week'].includes(view) || !Number.isInteger(count) || Math.abs(count) > 1200) {
    return null;
  }
  if (view === 'week') start.setUTCDate(start.getUTCDate() + count * 7);
  else {
    const day = start.getUTCDate();
    start.setUTCDate(1);
    start.setUTCMonth(start.getUTCMonth() + count);
    const lastDay = new Date(start);
    lastDay.setUTCMonth(lastDay.getUTCMonth() + 1);
    lastDay.setUTCDate(0);
    const final = lastDay.getUTCDate();
    start.setUTCDate(Math.min(day, final));
  }
  return start.getUTCFullYear() > 9999 || start.getUTCFullYear() < 1
    ? null : start.toISOString().slice(0, 10);
}

export function weekStart(key) {
  const date = calendar(key);
  if (!date) return null;
  date.setUTCDate(date.getUTCDate() - ((date.getUTCDay() + 6) % 7));
  return date.toISOString().slice(0, 10);
}

export function calendarDays(anchor, view = 'month') {
  if (!calendar(anchor) || !['month', 'week'].includes(view)) return [];
  const start = calendar(view === 'week' ? weekStart(anchor) : anchor);
  if (view === 'month') {
    start.setUTCDate(1);
    start.setUTCDate(start.getUTCDate() - ((start.getUTCDay() + 6) % 7));
  }
  const end = view === 'week' ? 7 : 42;
  return Array.from({ length: end }, (_, i) => {
    const current = new Date(start);
    current.setUTCDate(current.getUTCDate() + i);
    return current.toISOString().slice(0, 10);
  });
}

/**
 * Expand only visible occurrences. Skipped recurring occurrences remain
 * pending: they are not pretended to be completed. Completed current slots
 * and their known successors are explicitly distinguished.
 */
export function tasksForCalendar(tasks, occurrenceHistory = [], from, until, today) {
  if (!calendar(from) || !calendar(until) || !calendar(today) || until < from) return new Map();
  const result = new Map();
  const add = (date, task, kind, completed = false) => {
    if (date < from || date > until) return;
    const entries = result.get(date) || [];
    entries.push({ id: task.id, title: task.t, subject: task.s, date, kind,
      completed, priority: task.priority || 'medium', deadline: taskDeadline(task), scheduledFor: task.scheduledFor || null });
    result.set(date, entries);
  };

  for (const task of tasks) {
    if (task.recurrence && occurrenceKey(task)) {
      const history = Array.isArray(occurrenceHistory) ? occurrenceHistory : [];
      const previous = history.filter(entry => entry.taskId === task.id && calendar(entry.scheduledFor));
      for (const entry of previous) add(entry.scheduledFor, task, 'scheduled', true);

      // Pending / completed current occurrence is represented on the real day.
      if (!task.done) add(task.scheduledFor, task, 'scheduled', false);
      else add(task.scheduledFor, task, 'scheduled', true);

      // Upcoming occurrences are generated from the repeat rule without ever
      // changing stored tasks. Keep the date range bounded to avoid runaway work.
      const rule = { ...task.recurrence, start: task.recurrence.start || task.scheduledFor };
      let next = task.done && calendar(task.nextScheduledFor)
        ? task.nextScheduledFor : nextOccurrence(rule, task.scheduledFor);
      // Jump directly to this window for series that began years earlier.
      if (next && next < from) {
        const beforeFrom = calendar(from);
        beforeFrom.setUTCDate(beforeFrom.getUTCDate() - 1);
        next = nextOccurrence(rule, beforeFrom.toISOString().slice(0, 10));
      }
      for (let i = 0; next && i < 65 && next <= until; i++) {
        if (next >= from) add(next, task, 'scheduled', false);
        const following = nextOccurrence(rule, next);
        if (!following || following <= next) break;
        next = following;
      }
    } else if (task.scheduledFor && calendar(task.scheduledFor)) {
      add(task.scheduledFor, task, 'scheduled', Boolean(task.done));
    }

    const deadline = taskDeadline(task);
    // A task can have a separate due date, including unscheduled tasks.
    if (deadline && (!task.recurrence || !task.done)) add(deadline, task, 'deadline', Boolean(task.done));
  }
  for (const [day, entries] of result) {
    // One task may be both scheduled and due on the same day. Show a single
    // card with both states rather than displaying duplicate work.
    const merged = new Map();
    for (const item of entries) {
      const key = item.id + ':' + item.date;
      const prior = merged.get(key);
      if (prior) {
        prior.isDeadline = prior.isDeadline || item.kind === 'deadline';
        prior.kind = 'scheduled';
        prior.completed = prior.completed || item.completed;
      } else {
        merged.set(key, { ...item, isDeadline: item.kind === 'deadline' });
      }
    }
    result.set(day, [...merged.values()].map(item => ({
      ...item,
      status: item.completed ? 'done' : item.isDeadline && day < today ? 'overdue'
        : item.isDeadline && day === today ? 'today'
        : item.isDeadline && day > today ? 'upcoming'
        : item.kind === 'scheduled' && day < today ? 'overdue' : 'scheduled',
    })));
  }
  return result;
}

export function calendarSummary(date, today) {
  if (!calendar(date) || !calendar(today)) return 'Unknown day';
  if (date === today) return 'Today';
  if (date < today) return 'Past day';
  return 'Upcoming day';
}
