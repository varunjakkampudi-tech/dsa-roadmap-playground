# DSA Patterns Playground

An interactive, in-browser playground to master Data Structures & Algorithms the
**pattern-first** way — read a full walkthrough for each question, practice in
modern ES6 JavaScript, run your own solution, and compare against the reference Python
solution. Built with **vanilla JS + the Monaco editor** (the engine behind VS
Code), no build step required.

**Live demo:** https://varunjakkampudi-tech.github.io/dsa-roadmap-playground/

## Features

- **100 curated questions across 16 pattern categories** — Arrays & Hashing, Two
  Pointers, Sliding Window, Binary Search, Strings, Linked Lists, Stack & Queue,
  Trees & BST, Heap, Backtracking, Graphs, DP, Greedy, Bit Manipulation — in the
  exact order of the interview guide.
- **Full walkthrough per question** — why it matters, the pattern, brute-force &
  optimal approaches, step-by-step intuition, dry run, time/space complexity,
  common mistakes, interview follow-ups, a Python reference solution, and the key
  takeaway.
- **Monaco editor** with syntax highlighting, IntelliSense/function suggestions,
  and code formatting.
- **Run** — execute your JavaScript in a Web Worker (with an
  infinite-loop timeout).
- **Multiple solutions per problem** with independent tabs and execution timing.
- **Gamification** — XP, daily streaks, achievement badges, confetti, and four
  learning tiers (Foundations → Interview Mastery).
- **Common login** with isolated per-name progress.
- **Export / Import** your progress as a JSON backup.
- Auto-saves everything to `localStorage`.

## Run locally

No build is required. From the repository root, start a static server, for example:

```sh
python -m http.server 8000 --bind 127.0.0.1
```

Open `http://127.0.0.1:8000/`. Monaco loads from a CDN; the app has a textarea fallback if the editor is unavailable.

## How the playground works

[The controller](js/AppController.js) selects a problem from [the dataset](data.js), then sends the learner's JavaScript to [the runner](js/CodeRunner.js). The runner executes the snippet in a Web Worker, captures its output, and terminates runs that reach its time limit. Use code you wrote or trust; a Web Worker and timeout are not a security boundary for hostile code.

[Progress storage](js/StorageService.js) is in the current browser's local storage and is separate for each origin. Export before changing browsers, devices, or local-server ports, then import on the new origin. The app has no server-side backup.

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
