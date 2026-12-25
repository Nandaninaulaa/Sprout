# 🌱 Sprout: an adaptive study planner

Built for the **HyperBloom October: UI/UX & Web Design Hackathon**.

Sprout asks how your energy is today (Low / Okay / Great) and reshapes the day to match, so low-energy days feel doable instead of guilt-inducing.

## Screenshots
| Check-in | Today | Insights |
|---|---|---|
| ![Check-in](docs/checkin.png) | ![Today](docs/today.png) | ![Insights](docs/insights.png) |

| Design notes | Accessibility panel |
|---|---|
| ![Design notes](docs/design-notes.png) | ![Accessibility](docs/accessibility.png) |

_Add your screenshots to a `docs/` folder with these file names._

## Features
- **Landing page** with an animated sprout, a 3-step "how it works" and accessibility highlights
- **Onboarding** (3 steps, skippable): name, subjects, preferred study time
- **Daily energy check-in** with three large cards
- **Today dashboard** that adapts: Low = 2 tiny 10-min steps and a calm layout; Okay = 4 tasks and a 25-min focus block; Great = full list, stretch goal and streak card
- **Your own tasks**: add many tasks at once (one per line, optional `Subject: task | minutes | tiny first step`), then edit, delete and reorder them; Today recommends 2 tasks on Low days and 4 on Okay days
- **Real weekly history**: Insights updates from the tasks you complete
- **Growing plant** through 5 stages as tasks are completed, plus leaf confetti on completion
- **Focus mode**: full-screen timer with pause/resume and an "I need a break" button; Esc exits
- **Weekly insights**: energy vs tasks chart with a friendly insight sentence
- **Accessibility panel on every page**: dyslexia-friendly text and spacing, text size, high contrast, reduced motion, calm mode, light/dark/auto theme (all saved)
- **Demo mode**: loads sample tasks and a week of history in one click
- **Design decisions page** for judges
- Empty, loading and storage-error states

## Task priorities and deadlines

In **My tasks**, add or edit a task to choose **High**, **Medium** (the
default) or **Low** priority. Add an optional deadline or choose **Clear
deadline**. Quick add and bulk entry start at Medium with no deadline.

- **Today** puts overdue tasks first, then tasks due today, then those due
  in the next two local calendar days, then everything else. Within each
  group, higher priority comes first, followed by earlier deadlines.
- For ties, Low favours short tasks (up to 10 minutes), Okay favours
  11–25 minutes and Great favours longer tasks. Remaining ties follow
  **My tasks** order.
- Use the arrows on **Today** to set a manual order saved in this browser.
  New eligible tasks join the end. **Restore automatic order** turns
  ranking back on. Neither action rearranges **My tasks**.
- **Show more** indicates how many extra tasks are urgent. Expand it to
  complete or undo extra tasks. Only the current goal counts towards your
  plant. Checked tasks keep their places when completed. Changing energy,
  priorities or deadlines can change which tasks count towards the goal.
- A repeating task keeps its priority across the series. Its deadline
  must be on or after the scheduled date and applies only to the current
  occurrence. Undo keeps it. The next occurrence starts without a deadline.

## Recurring tasks

In **My tasks**, enter a task and optional subject. Choose **Daily**, **Weekly**
(on the start weekday), **Weekdays** (Monday–Friday), or **Custom days** and
select at least one day. The start date defaults to today in your local time.
Select **Add task**. Custom and weekday schedules begin on the first matching
date on or after the start. Quick add and bulk entry still create one-time tasks.

- **Today** shows eligible tasks in automatic or manual order, subject to your energy limit.
  An overdue task stays available until completed. Missed days do not pile up.
- Check a task to see its next date. Sprout keeps it checked for the day and
  schedules the next matching day after completion. Uncheck it the same day
  to undo. Future tasks stay in **My tasks** until due.
- Choose **Edit** to change a schedule, or select **Does not repeat** and
  **Save** to stop repeats while keeping the task and its past completions.
  **Delete and stop repeats**
  removes the task and cancels future repeats.
- Expand **Recurring task history** in **My tasks** to see the original title,
  subject, scheduled date and completion date, even after editing or deleting
  the task. History is stored in this browser.

## Accessibility
Semantic HTML, skip link, visible focus rings, full keyboard navigation, aria-live announcements for timer and task updates, 44px+ touch targets, never relies on colour alone, respects `prefers-reduced-motion` and `prefers-color-scheme`.

## Run it
Requires Node.js 18+.

```bash
npm install
npm run dev        # http://localhost:5173
npm run build      # outputs to dist/
npm run preview
```

No Node? Open the built `dist/index.html` through any static server, or deploy the `dist/` folder to Netlify or Vercel.

## Automated tests and CI

From the `sprout/` directory:

```bash
npm install
npm test             # Vitest unit and DOM integration tests (one run)
npm run test:watch   # Interactive watch mode
npm run build        # Verify production Vite build
```

The tests cover bulk task parsing, task completion, deletion and ordering, energy-based task limits, plant progress, localStorage round trips and failure handling, focus timer transitions (pause, resume, break and completion), and an integration smoke test of the demo-to-check-in workflow.

The GitHub Actions workflow at `../.github/workflows/ci.yml` runs the tests and production build for pull requests and pushes to `main`, using Node.js 20. It installs dependencies in `sprout/`, which is the actual Vite project directory.

The task planner, storage and focus timer helpers are extracted into `src/planner.js`, `src/storage.js`, and `src/focus-timer.js`. The existing UI in `src/main.js` calls those same functions, so the unit tests cover production logic rather than duplicating its algorithms.

## Tech
Vite + plain HTML, CSS and JavaScript. No backend; state is stored in `localStorage`. Typography: Lexend (Google Fonts).

## Project structure
```
index.html        page shell
src/main.js       views, routing, state, timer, accessibility
src/style.css     design tokens (light/dark/high-contrast) and styles
public/           favicon
```

## Installable offline app (PWA)

Sprout is installable on supported desktop/mobile browsers and uses the same
`sprout.v1` localStorage data as the regular site. No account, network API,
migration, or synchronization service was added.

1. Run `npm install && npm run build && npm run preview` from `sprout/`.
   Test on localhost (or deploy the `dist/` directory over HTTPS); `npm run dev`
   intentionally does not register a service worker.
2. Visit the app **online once** and allow the offline worker to finish
   installing. Use **Install Sprout** if the browser offers an install prompt,
   or use the browser's Install/Add to Home Screen menu.
3. Use DevTools > Network > Offline, reload the app, and add/edit/check off,
   reorder and delete tasks. Reload again to verify they remain in localStorage.
4. Deploy an updated build. When a waiting worker is available, select
   **Update now** to activate it and reload, or **Later** to keep the current
   version. A failed precache cannot replace the current working worker.

The build generates `dist/sw.js` with a fingerprinted, precached application
shell (HTML, CSS, JS, manifest, favicon, PNG install icons). The worker is scoped
to the deployment directory, so subdirectory hosting is supported. External
Google Fonts are not cached; offline rendering uses the existing system-font
fallback. The offline cache stores only static app files; task data remains
local to each browser/device and is **not** synced between devices.

On supported mobile browsers, installation may appear under the browser's
**Add to Home Screen** menu instead of an in-page button. Test actual installation
and offline use in Chrome/Edge desktop, Android Chrome, and Safari on iOS; browser
support and install UX vary. A browser must initially load the app over HTTPS
(or localhost) while online to populate its offline cache.
