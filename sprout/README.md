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
- **Your own tasks**: add many tasks at once (one per line, optional `Subject: task | minutes | tiny first step`), then edit, delete and reorder them; the top 2 / 4 tasks are what Low / Okay days show
- **Real weekly history**: Insights updates from the tasks you complete
- **Growing plant** through 5 stages as tasks are completed, plus leaf confetti on completion
- **Focus mode**: full-screen timer with pause/resume and an "I need a break" button; Esc exits
- **Weekly insights**: energy vs tasks chart with a friendly insight sentence
- **Accessibility panel on every page**: dyslexia-friendly text and spacing, text size, high contrast, reduced motion, calm mode, light/dark/auto theme (all saved)
- **Demo mode**: loads sample tasks and a week of history in one click
- **Design decisions page** for judges
- Empty, loading and storage-error states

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
