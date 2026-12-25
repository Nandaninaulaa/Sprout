// Only the boundary with the clock uses local time. All other inputs are civil dates.
export function localDateKey(date) {
  if (!(date instanceof Date) || !Number.isFinite(date.getTime())) return null;
  return [date.getFullYear(), date.getMonth() + 1, date.getDate()]
    .map((value, i) => String(value).padStart(i ? 2 : 4, '0')).join('-');
}

// Use UTC fields as a calendar calculator, never to convert the user's instant to a day.
export function calendar(key) {
  if (typeof key !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(key) || key.startsWith('0000')) return null;
  const date = new Date(key + 'T00:00:00Z');
  return Number.isFinite(date.getTime()) && date.toISOString().startsWith(key) ? date : null;
}

function normalize(rule) {
  if (rule?.start !== undefined && !calendar(rule.start)) return null;
  const frequency = rule?.frequency;
  if (['daily', 'weekly', 'weekdays'].includes(frequency)) return { frequency };
  if (frequency !== 'custom' || !Array.isArray(rule.days)) return null;
  const days = [...new Set(rule.days)];
  if (!days.length || days.some(d => !Number.isInteger(d) || d < 0 || d > 6)) return null;
  return { frequency, days: days.sort((a, b) => a - b) };
}

// Weekly schedules keep the weekday of the original occurrence, even if completed late.
function findDay(rule, from, anchor, inclusive) {
  const date = calendar(from);
  const origin = calendar(anchor);
  const schedule = normalize(rule);
  if (!date || !origin || !schedule) return null;
  if (!inclusive) date.setUTCDate(date.getUTCDate() + 1);
  for (let i = 0; i < 7; i++) {
    const day = date.getUTCDay();
    if (date.getUTCFullYear() > 9999) return null;
    if (schedule.frequency === 'daily' ||
        (schedule.frequency === 'weekly' && day === origin.getUTCDay()) ||
        (schedule.frequency === 'weekdays' && day >= 1 && day <= 5) ||
        schedule.days?.includes(day)) return date.toISOString().slice(0, 10);
    date.setUTCDate(date.getUTCDate() + 1);
  }
  return null;
}

export function nextOccurrence(rule, scheduledFor, completedOn = scheduledFor) {
  if (!calendar(scheduledFor) || !calendar(completedOn) || completedOn < scheduledFor) return null;
  const start = rule?.start ?? scheduledFor;
  // A schedule edited after completion may start later than the occurrence being undone.
  if (start > completedOn) return findDay(rule, start, start, true);
  return findDay(rule, completedOn, start, false);
}

export function occurrenceKey(task) {
  if (!Number.isSafeInteger(task?.id) || !calendar(task.scheduledFor) || !normalize(task.recurrence)) return null;
  return task.id + ':' + task.scheduledFor;
}

export function isDue(task, today) {
  if (task.recurrence == null) return true;
  return Boolean(occurrenceKey(task) && calendar(today) && task.scheduledFor <= today);
}

export function taskDeadline(task) {
  if (!calendar(task.deadline)) return null;
  if (task.recurrence && (!calendar(task.scheduledFor) || task.deadline < task.scheduledFor)) return null;
  return task.deadline;
}

// A completed row stays checked today. Editing it changes only the pending successor.
export function scheduleTask(task, rule, start) {
  const recurrence = normalize(rule);
  if (!recurrence || !calendar(start) || !Number.isSafeInteger(task?.id)) return null;
  recurrence.start = start;
  if (task.done) {
    if (!occurrenceKey(task) || !calendar(task.completedOn)) return null;
    const nextScheduledFor = nextOccurrence(recurrence, task.scheduledFor, task.completedOn);
    return nextScheduledFor ? { ...task, recurrence, nextScheduledFor } : null;
  }
  const scheduledFor = findDay(recurrence, start, start, true);
  if (!scheduledFor || !nextOccurrence(recurrence, scheduledFor)) return null;
  const scheduled = { ...task, recurrence, scheduledFor };
  if ('deadline' in scheduled) scheduled.deadline = taskDeadline(scheduled);
  return scheduled;
}

export function removeSchedule(task) {
  const { recurrence, scheduledFor, completedOn, nextScheduledFor, ...plain } = task;
  return plain;
}

export function completeOccurrence(task, history, today, key) {
  if (!key || key !== occurrenceKey(task) || task.done || !isDue(task, today) ||
      !Array.isArray(history) || history.some(entry => entry?.key === key)) {
    return { task, history };
  }
  const nextScheduledFor = nextOccurrence(task.recurrence, task.scheduledFor, today);
  if (!nextScheduledFor) return { task, history };
  const record = {
    key, taskId: task.id, scheduledFor: task.scheduledFor, completedOn: today,
    title: task.t, subject: task.s,
  };
  return {
    task: { ...task, done: true, completedOn: today, nextScheduledFor },
    history: [...history, record],
  };
}

export function undoCompletion(task, history, today, key) {
  if (!key || key !== occurrenceKey(task) || !task.done || !calendar(today) ||
      task.completedOn !== today || !Array.isArray(history) ||
      !history.some(entry => entry?.key === key && entry.completedOn === today)) {
    return { task, history };
  }
  const { completedOn, nextScheduledFor, ...pending } = task;
  return { task: { ...pending, done: false }, history: history.filter(entry => entry?.key !== key) };
}

// Reconcile on date changes and resume. Never advance a missed, incomplete occurrence.
export function rollover(task, today) {
  if (!task.done || !occurrenceKey(task) || !calendar(today) || !calendar(task.completedOn) ||
      !calendar(task.nextScheduledFor) || task.completedOn < task.scheduledFor ||
      task.nextScheduledFor <= task.completedOn || today <= task.completedOn) return task;
  const { completedOn, nextScheduledFor, ...rest } = task;
  if ('deadline' in rest) rest.deadline = null;
  return { ...rest, scheduledFor: nextScheduledFor, done: false };
}
