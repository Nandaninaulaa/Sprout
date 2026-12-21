import { describe, expect, it } from 'vitest';
import { deleteTask, moveTask, parseTasks, plantStage, toggleTask, visibleTasks } from '../src/planner.js';

const tasks = Array.from({ length: 6 }, (_, index) => ({
  id: index + 1, s: 'Maths', t: 'Task ' + (index + 1),
  tiny: 'Step ' + (index + 1), done: false,
}));

describe('task management and energy adaptation', () => {
  it('parses bulk tasks, subjects, custom duration and tiny steps', () => {
    expect(parseTasks('Maths: Integrals | 30 | Do one example\nRead chapter', () => 100))
      .toEqual([
        { id: 100, s: 'Maths', t: 'Integrals', m: 30, tiny: 'Do one example', done: false },
        { id: 101, s: 'General', t: 'Read chapter', m: 25,
          tiny: 'Start with just 10 minutes: Read chapter', done: false },
      ]);
  });

  it('clamps minutes and ignores empty task names', () => {
    const result = parseTasks('Maths:   \nRead | 999\nReview | 1', () => 4);
    expect(result).toHaveLength(2);
    expect(result.map(task => task.m)).toEqual([180, 5]);
  });

  it('reorders tasks and leaves out-of-range moves unchanged', () => {
    const moved = moveTask(tasks, 2, -1);
    expect(moved.map(task => task.id)).toEqual([2, 1, 3, 4, 5, 6]);
    expect(moveTask(tasks, 1, -1)).toEqual(tasks);
    expect(moveTask(tasks, 6, 1)).toEqual(tasks);
    expect(tasks[0].id).toBe(1); // Original array is not mutated.
  });

  it('toggles completion, removes tasks and updates growth', () => {
    const changed = toggleTask(tasks.slice(0, 2), 1, true);
    expect(changed[0].done).toBe(true);
    expect(tasks[0].done).toBe(false);
    expect(plantStage(changed)).toBe(2);
    expect(plantStage([])).toBe(0);
    expect(plantStage(toggleTask([changed[0]], 1, true))).toBe(4);
    expect(deleteTask(changed, 1)).toEqual([changed[1]]);
  });

  it('shows only the first 2, 4 or all tasks based on energy', () => {
    expect(visibleTasks(tasks, 'low')).toHaveLength(2);
    expect(visibleTasks(tasks, 'okay')).toHaveLength(4);
    expect(visibleTasks(tasks, 'great')).toHaveLength(6);
    expect(visibleTasks(tasks, null)).toHaveLength(6);
    expect(visibleTasks(tasks, 'low').map(task => task.tiny)).toEqual(['Step 1', 'Step 2']);
  });
});
