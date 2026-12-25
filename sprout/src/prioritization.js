import { calendar, isDue, occurrenceKey, taskDeadline } from './recurrence.js';

const priorities = ['high', 'medium', 'low'];
const urgency = ['overdue', 'today', 'soon', 'later'];
const preferences = {
  low: ['short', 'medium', 'long'],
  okay: ['medium', 'short', 'long'],
  great: ['long', 'medium', 'short'],
};

export function taskPriority(task) {
  return priorities.includes(task.priority) ? task.priority : 'medium';
}

function keyFor(task) {
  if (task.recurrence != null) return occurrenceKey(task);
  return Number.isSafeInteger(task.id) ? String(task.id) : null;
}

// Keep completed slots for undo, but never keep deleted or superseded keys.
export function cleanOrder(tasks, order) {
  if (!Array.isArray(order)) return null;
  const valid = new Set(tasks.map(keyFor).filter(Boolean));
  const keys = order.filter(key => valid.delete(key));
  return keys.length ? keys : null;
}

export function deadlineInfo(task, today) {
  const date = calendar(today);
  const deadline = taskDeadline(task);
  // Both timestamps represent civil dates at UTC midnight, independent of DST.
  const days = deadline ? (calendar(deadline) - date) / 86400000 : Infinity;
  const urgency = days < 0 ? 'overdue' : days === 0 ? 'today' : days <= 2 ? 'soon' : 'later';
  return { deadline, days, urgency };
}

function describe(task, preference, today) {
  const minutes = Math.min(180, Math.max(5, parseInt(task.m, 10) || 25));
  const duration = minutes <= 10 ? 'short' : minutes <= 25 ? 'medium' : 'long';
  return {
    task, key: keyFor(task), priority: taskPriority(task), ...deadlineInfo(task, today), minutes,
    energyFit: duration === preference[0], duration,
  };
}

// Only the derived rows are sorted. Stable sort leaves exact ties in planner order.
export function recommendations(tasks, energy, today, order = null, withProgress = false) {
  const date = calendar(today);
  if (!date) throw new RangeError('Expected a local YYYY-MM-DD date');
  const preference = Object.hasOwn(preferences, energy) ? preferences[energy] : preferences.great;
  const eligible = tasks.filter(task => isDue(task, today));
  // Progress includes checked rows in their original slots. Moves only target pending rows.
  const items = eligible.filter(task => withProgress || !task.done)
    .map(task => describe(task, preference, today));
  const result = keys => withProgress
    ? { rows: items, items: items.filter(item => !item.task.done), order: keys }
    : { items, order: keys };
  items.sort((a, b) =>
    urgency.indexOf(a.urgency) - urgency.indexOf(b.urgency) ||
    priorities.indexOf(a.priority) - priorities.indexOf(b.priority) ||
    (a.days === b.days ? 0 : a.days - b.days) ||
    preference.indexOf(a.duration) - preference.indexOf(b.duration)
  );

  const keys = cleanOrder(eligible, order);
  if (!keys) return result(null);

  // Missing rows join the end in automatic order. Completed keys keep their slots.
  const positions = new Map(keys.map((key, index) => [key, index]));
  for (const { key } of items) {
    if (key && !positions.has(key)) positions.set(key, positions.size);
  }
  items.sort((a, b) => (positions.get(a.key) ?? positions.size) -
    (positions.get(b.key) ?? positions.size));
  return result([...positions.keys()]);
}

export function moveRecommendation({ items, order, rows = items }, key, direction) {
  const index = items.findIndex(item => item.key === key);
  const neighbor = items[index + direction];
  if (!key || index < 0 || ![-1, 1].includes(direction) || !neighbor?.key) return order;
  const keys = order ? [...order] : rows.map(item => item.key);
  const from = keys.indexOf(key);
  const to = keys.indexOf(neighbor.key);
  [keys[from], keys[to]] = [keys[to], keys[from]];
  return keys;
}
