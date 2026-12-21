import { describe, expect, it } from 'vitest';
import {
  advanceTimer, formatTime, newFocusTimer, pauseOrResume, switchTimerMode,
} from '../src/focus-timer.js';

describe('focus timer transitions', () => {
  it('starts a focus session with duration from energy level', () => {
    expect(newFocusTimer(10)).toMatchObject({ left: 600, total: 600, run: true, mode: 'focus' });
    expect(newFocusTimer(25)).toMatchObject({ left: 1500, total: 1500 });
  });

  it('counts down one second per running tick', () => {
    const start = newFocusTimer(10);
    expect(advanceTimer(start).left).toBe(599);
    expect(start.left).toBe(600);
    expect(formatTime(599)).toBe('09:59');
  });

  it('pauses and resumes without losing progress', () => {
    const paused = pauseOrResume(advanceTimer(newFocusTimer(10)));
    expect(advanceTimer(paused)).toEqual(paused);
    expect(pauseOrResume(paused)).toMatchObject({ run: true, left: 599 });
  });

  it('offers a five-minute break and resets focus when returning', () => {
    const start = newFocusTimer(25);
    const breakTime = switchTimerMode(start);
    expect(breakTime).toMatchObject({ mode: 'break', left: 300, total: 300, run: true });
    expect(switchTimerMode(breakTime)).toMatchObject({
      mode: 'focus', left: 1500, total: 1500, run: true,
    });
  });

  it('stops at zero, never goes negative and formats completion', () => {
    const nearlyDone = { ...newFocusTimer(10), left: 1 };
    const finished = advanceTimer(nearlyDone);
    expect(finished).toMatchObject({ left: 0, run: false });
    expect(advanceTimer(finished)).toEqual(finished);
    expect(formatTime(finished.left)).toBe('00:00');
  });
});
