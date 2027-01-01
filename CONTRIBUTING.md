# Contributing to Neon Starfighter

Reports and pull requests in English or Russian are welcome. Include the browser or Telegram version, screen size, game mode, steps and expected outcome. Remove player information from screenshots. Keep credentials, Telegram launch data and private reports out of issues.

## Test a change

Use Node.js 22+, npm and Python 3. Run these commands in the repository root.

```sh
npm ci --ignore-scripts
npx playwright install chromium
npm test
```

For an existing Chrome installation on macOS or Linux, skip the browser download and use `PW_CHANNEL=chrome npm test`. Tests start a local server on port 8124 and block external requests. A test-only browser route exposes the game instance for deterministic transitions. Production builds do not need Playwright.

Keep changes focused. Add a regression test for behavior changes. For UI work, try a 320 × 568 phone and a desktop viewport, then attach screenshots. Check both play modes. Keep the profile readable across versions and ensure practice never calls the score service or grants rewards.

For a Telegram release, manually verify on a test bot with a separate leaderboard. Check launch, swipe behavior, the Back button, sound, haptics and cloud progress after reopening. The mocked SDK test covers only part of this flow.
