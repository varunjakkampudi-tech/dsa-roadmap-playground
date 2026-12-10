# DSA Patterns Playground

An interactive, in-browser playground to master Data Structures & Algorithms the
**pattern-first** way — read a full walkthrough for each question, practice in
modern ES6 JavaScript, run your own solution, and compare against the reference JavaScript
solution. Built with **vanilla JS + the Monaco editor** (the engine behind VS
Code), no build step required.

**Live demo:** https://varunjakkampudi-tech.github.io/dsa-roadmap-playground/

## Features

- **127 problems across 20 pattern categories**, from Math & Recursion and
  Arrays & Hashing through Tries, Union Find, and advanced data structures.
- **Full walkthrough per question** — why it matters, the pattern, brute-force &
  optimal approaches, step-by-step intuition, dry run, time/space complexity,
  common mistakes, interview follow-ups, a JavaScript reference solution, and the key
  takeaway.
- **Monaco editor** with syntax highlighting, IntelliSense/function suggestions,
  and code formatting.
- **Run** — execute your JavaScript in a Web Worker (with an
  infinite-loop timeout).
- **Multiple solutions per problem** with independent tabs and execution timing.
- **Gamification** — XP, daily streaks, achievement badges, confetti, and four
  learning tiers (Foundations → Interview Mastery).
- **Local demo profiles** with separate per-name progress.
- **Export / Import** your progress as a JSON backup.
- Auto-saves everything to `localStorage`.

## Run locally

No build is required. From the repository root, start a static server, for example:

```sh
python -m http.server 8000 --bind 127.0.0.1
```

Open `http://127.0.0.1:8000/`. Monaco loads from a CDN; the app has a textarea fallback if the editor is unavailable.

## How the playground works

![DSA playground in Chromium: the problem list, Prime Number Check walkthrough, sample JavaScript, and actual worker output returning true.](docs/playground-browser.png)

Real desktop capture of the locally served app at 1440 × 900, using the built-in
textarea fallback and a disposable demo profile. The code and output are from a
real Run, not a mockup or benchmark.

```mermaid
flowchart LR
    A["Choose a problem"] --> B["Load prompt and saved draft"]
    B --> C["Edit JavaScript"]
    C --> D{"Run or Check?"}
    D -->|"Run"| E["Execute snippet in Web Worker"]
    D -->|"Check with fixtures"| F["Evaluate fixtures in Web Worker"]
    D -->|"Check without fixtures"| J["Compare output and mark complete manually"]
    J --> I
    E --> G["Display logs and status"]
    F --> H["Display results; mark complete if all pass"]
    C -->|"Autosave"| I["Per-profile localStorage"]
    H --> I
```

- [Dataset](data.js) and [views](js/views.js): available problems and their walkthroughs.
- [Controller](js/AppController.js) and [editor](js/MonacoEditor.js): selection,
  draft changes, and Run/Check actions. Check runs [test fixtures](js/tests.js) when present; otherwise the app
  offers manual completion. Run displays output without marking completion.
- [Runner](js/CodeRunner.js): worker, captured output, timeout and resource cleanup.
  Use code you wrote or trust; a worker and timeout are not a security boundary.
- [Storage](js/StorageService.js): drafts and progress stay in the current browser
  under the current origin and profile. Export before moving browsers, devices,
  or local-server ports. The app has no server-side backup.

## Verify runner cleanup

Run the worker and editor regression tests with Node.js 22 or newer:

```sh
node --test test/code-runner.test.cjs test/editor-autosave.test.cjs
```

GitHub Actions runs the same tests on pull requests and pushes to the default branch.

These tests cover successful results, worker errors, timeouts, constructor failure,
and post failures with stubbed browser APIs, plus pending drafts during tab changes, resets, and backup import/export. A browser smoke test should also
check that actual worker runs return output and release their Blob URLs.

## Demo profile gate

[The local gate](js/AuthService.js) uses the shared demo password documented in the source. It separates progress by name in one browser; it is not real authentication, does not encrypt progress, and should not be used to protect private data.

## Project structure

```
index.html          # app shell + login gate
styles.css          # design system
data.js             # problem dataset (levels + problems)
js/
  util.js           # helpers
  AuthService.js    # client-side login gate
  StorageService.js # per-user localStorage persistence + export/import
  RankService.js    # rank ladder logic
  AchievementService.js
  CodeRunner.js     # Web Worker runner + benchmark
  MonacoEditor.js   # Monaco wrapper (with textarea fallback)
  tests.js          # hidden validation fixtures
  views.js          # presentation layer
  AppController.js  # orchestration
```

## License

MIT
