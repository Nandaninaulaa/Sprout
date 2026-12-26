// Deterministic timer transitions; browser interval management stays in main.js.
export function newFocusTimer(focusMinutes) {
  const seconds = focusMinutes * 60;
  return { on: true, left: seconds, total: seconds, run: true, mode: 'focus', m: seconds };
}

export function pauseOrResume(timer) {
  return { ...timer, run: !timer.run };
}

export function switchTimerMode(timer) {
  if (timer.mode === 'focus') {
    return { ...timer, mode: 'break', left: 300, total: 300, run: true };
  }
  return { ...timer, mode: 'focus', left: timer.m, total: timer.m, run: true };
}

export function advanceTimer(timer) {
  if (!timer.run) return timer;
  const left = Math.max(0, timer.left - 1);
  return { ...timer, left, run: left > 0 };
}

export function formatTime(seconds) {
  return String(Math.floor(seconds / 60)).padStart(2, '0') + ':' + String(seconds % 60).padStart(2, '0');
}
