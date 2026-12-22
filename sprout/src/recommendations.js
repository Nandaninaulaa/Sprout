// Pure, offline recommendations. Completion times are observations, not focus duration.
export function recordCompletion(history, task, done, now = new Date()) {
  const entries = Array.isArray(history) ? history : [];
  const next = entries.filter(entry => entry.id !== String(task.id));
  if (done) next.push({ id: String(task.id), subject: task.s || 'General', at: now.toISOString(), hour: now.getHours() });
  return next.slice(-500);
}

export function studyRecommendations(tasks = [], history = [], days = []) {
  const pending = tasks.filter(task => !task.done);
  const completed = tasks.filter(task => task.done);
  const messages = [`${completed.length} completed and ${pending.length} pending in your current plan.`];
  const entries = (Array.isArray(history) ? history : []).filter(entry =>
    entry && typeof entry.subject === 'string' && Number.isFinite(Date.parse(entry.at)));
  const subjects = new Map();
  for (const entry of entries) subjects.set(entry.subject, (subjects.get(entry.subject) || 0) + 1);
  const ranked = [...subjects].sort((a,b) => b[1] - a[1] || a[0].localeCompare(b[0]));
  if (ranked.length) messages.push(`Most recorded completions: ${ranked[0][0]} (${ranked[0][1]}). Keep building on that progress.`);
  if (pending.length) messages.push(`Try a small next step in ${pending[0].s || 'General'}: ${pending[0].tiny || pending[0].t}.`);
  const actualDays = days.filter(day => day && typeof day.k === 'string' && Number.isFinite(day.n) && day.n >= 0);
  if (actualDays.length >= 2) {
    const average = actualDays.reduce((sum, day) => sum + day.n, 0) / actualDays.length;
    messages.push(`Across ${actualDays.length} recorded days, you averaged ${average.toFixed(1)} completed visible tasks. Use that as a gentle planning guide.`);
  } else messages.push('Complete tasks across a few days to discover your usual completion pattern.');
  const periods = new Map();
  for (const entry of entries) {
    if (!Number.isInteger(entry.hour) || entry.hour < 0 || entry.hour > 23) continue;
    const period = entry.hour < 12 ? 'Morning' : entry.hour < 18 ? 'Afternoon' : 'Evening';
    const bucket = periods.get(period) || [];
    bucket.push(entry);
    periods.set(period, bucket);
  }
  const counts = [...periods].sort((a,b) => b[1].length - a[1].length);
  if (entries.length >= 5 && counts.length && counts[0][1].length >= 3 &&
      new Set(counts[0][1].map(entry => entry.at.slice(0,10))).size >= 3 &&
      (!counts[1] || counts[0][1].length > counts[1][1].length)) {
    messages.push(`${counts[0][0]} has your most recorded completions. Try a study block then if it suits you.`);
  } else messages.push('More timestamped completions across different days will help reveal study-time patterns.');
  return messages;
}
