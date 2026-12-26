# Weekly and monthly study calendar (#5)

Sprout's **Calendar** tab reads the existing local task state and recurring completion history. It does not add a new storage key or duplicate tasks. The weekly view starts on Monday; the monthly view uses 42 visible cells with adjacent-month context. Both provide previous, next and Today navigation, selected-day task details, and labelled upcoming deadlines, overdue work and completed tasks.

Dates are stored as local civil date strings (`YYYY-MM-DD`), so UTC field operations are used only for date arithmetic. A dated task or recurring occurrence appears in its appropriate day. A separate deadline is displayed on its due date. Tasks without dates remain in My tasks rather than being falsely assigned to a calendar day. Recurring occurrences in the visible window are derived from the saved recurrence rule and recorded completion history without modifying persisted tasks. Editing or deleting existing tasks is reflected after the calendar redraws; existing task management remains authoritative.

The layout keeps keyboard-operable controls and visible text labels (color is never the only indicator), with a narrow-screen compact month grid and a selected-day details panel.

## Verification

From `sprout/` run:

```sh
npm install
npm test
npm run build
npm run verify:pwa
```

`tests/study-calendar.test.js` covers leap years, month/year boundaries, weekly Monday start, recurring occurrences, deadlines and HTML escaping.

## Scope

The calendar is read-only. Tasks and schedules are edited using the existing My tasks screen. Unscheduled, deadline-less tasks are not artificially placed on a date, and the existing daily dashboard and task persistence behavior are unchanged.
