# T2 · Screen tests on web and phone

## Automated

- `tests/recurringPages.test.js` (part of `npm test`): the pages render, every field has a label, the nav link is active, logged-out users are sent to login.
- A browser run (Playwright, Chromium) against the real views and API with in-memory data, at **iPhone 13** size and at **1280×800**. All 32 checks passed on 2026-11-29:
  - Empty state shows when there are no schedules.
  - Create form: error messages for an empty description and an amount of 0, and focus moves to the first wrong field.
  - Creating an expense and a revenue schedule. The revenue form only offers revenue categories.
  - List order (soonest first), Pause, Resume and Cancel update the status badge and next date. The change is announced to screen readers. Cancelled schedules have no buttons.
  - Edit form loads the current values, rejects an end date before the start date, and saves.
  - Pause can be reached with the keyboard (Tab).
  - No script errors from the new code.

## Real MongoDB check

`npm run test:mongo` runs `tests/integration/recurring.mongo.test.js` against the database in `MONGODB_URI` (from `.env`). It uses a separate database called `expense-tracker-test` and empties only that one, so real data is not touched. It covers the unique index, the API, the scheduler (catch-up, month-end, completed status, no duplicates on re-runs, parallel runs and crash retries) and the monthly totals.

## Still to do by hand (needs MongoDB and Redis running)

- [ ] Create, edit, pause and cancel from the screens on a real phone.
- [ ] Error messages for a missing description, a zero or negative amount and a bad date range.
- [ ] After `npm run recurring:run`, generated entries show in the Expense and Revenue lists with the "Recurring" badge, and the dashboard totals and charts include them.
- [ ] Existing add, edit, delete and filter features still work.
- [ ] Screenshots for the coursework report.

## Known issue (not caused by this feature)

On phones, every page in the app is about 15px wider than the screen, because `views/layouts/main.hbs` puts a Bootstrap `.row` directly inside `<main>` with no `.container`. It existed before this work.
