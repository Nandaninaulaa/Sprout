// Pure planner helpers shared by the application and the regression tests.
export const ENERGY = {
  low: { visible: 2, focusMinutes: 10 },
  okay: { visible: 4, focusMinutes: 25 },
  great: { visible: Infinity, focusMinutes: 25 },
};

export function visibleTasks(tasks, energy) {
  return tasks.slice(0, (ENERGY[energy] || ENERGY.great).visible);
}

export function plantStage(tasks) {
  if (tasks.length === 0) return 0;
  return Math.min(4, Math.round((tasks.filter(task => task.done).length / tasks.length) * 4));
}

export function parseTasks(text, idFactory = () => Date.now()) {
  return text.split('\n').map(line => line.trim()).filter(Boolean).map((line, index) => {
    const parts = line.split('|').map(value => value.trim());
    let title = parts[0], subject = 'General';
    const colon = title.indexOf(':');
    if (colon > 0 && colon <= 20) {
      subject = title.slice(0, colon).trim();
      title = title.slice(colon + 1).trim();
    }
    if (!title) return null;
    return {
      id: idFactory() + index,
      s: subject,
      t: title,
      m: Math.min(180, Math.max(5, parseInt(parts[1], 10) || 25)),
      tiny: parts[2] || 'Start with just 10 minutes: ' + title,
      done: false,
    };
  }).filter(Boolean);
}

export function moveTask(tasks, id, direction) {
  const next = [...tasks];
  const index = next.findIndex(task => task.id == id);
  const target = index + direction;
  if (index < 0 || target < 0 || target >= next.length) return next;
  [next[index], next[target]] = [next[target], next[index]];
  return next;
}

export function toggleTask(tasks, id, done) {
  return tasks.map(task => task.id == id ? { ...task, done } : task);
}

export function deleteTask(tasks, id) {
  return tasks.filter(task => task.id != id);
}
