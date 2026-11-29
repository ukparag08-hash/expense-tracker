# Recurring Transactions

This folder holds the research notes and design for the Recurring Transactions feature (Trello board: TaskFlow Enhancement, Sprint 1).

| Ticket | File | State |
| --- | --- | --- |
| R1 · Run the app and record how it works today | [R1-current-app.md](R1-current-app.md) | Code review done. Running the app and screenshots still to do on a machine with MongoDB and Redis |
| R2 · Agree the rules for dates, edits and cancelling | [R2-rules.md](R2-rules.md) | Proposed. Team to agree |
| R3 · Choose the scheduler and check MongoDB support | [R3-scheduler.md](R3-scheduler.md) | Proposed. Team to agree |
| B1 · Design the schedule data model and API | [B1-design.md](B1-design.md) | Built (`models/recurringSchedule.js`) |
| B2 · Create schedule API | `controllers/recurringController.js` | Built, tested |
| B3 · Next run date calculation | `utils/recurrence.js` | Built, tested |
| B4 · List schedules API | `controllers/recurringController.js` | Built, tested |
| B5 · Edit schedule API | `controllers/recurringController.js` | Built, tested |
| B6 · Pause and cancel API | `controllers/recurringController.js` (`updateStatus`) | Built, tested |
| B7 · Background scheduler | `services/recurringScheduler.js`, `config/recurringJobs.js`, `scripts/runRecurring.js` | Built, tested |
| B8 · Block duplicate transactions | `models/record.js` (unique index), `services/recurringScheduler.js` | Built, tested without a real MongoDB |
| B9 · Update status and log errors | `services/recurringScheduler.js` | Built, tested |
| T1 · Backend rule tests | `tests/recurringScheduler.test.js`, `tests/recurringApi.test.js` | Done |
| W1 · Create form | `views/recurring/form.hbs`, `public/javascripts/recurring.js` | Built |
| W2 · Upcoming list | `views/recurring/index.hbs`, `public/javascripts/recurring.js` | Built |
| W3 · Edit screen | `views/recurring/form.hbs` | Built |
| W4 · Pause and cancel buttons | `public/javascripts/recurring.js` | Built (Resume too) |
| W5 · Status on the list | `public/javascripts/recurring.js`, `public/stylesheets/recurring.css` | Built |
| W6 · Generated entries on existing screens | `views/index.hbs`, `views/records.hbs` | Built ("Recurring" badge) |
| T2 · Screen tests | [T2-screen-tests.md](T2-screen-tests.md), `tests/recurringPages.test.js` | Automated checks done; manual run on a real phone still to do |

Run the tests with `npm test`. They do not need MongoDB or Redis.

Run the scheduler by hand with `npm run recurring:run`. Inside the app it runs every hour by default (`RECURRING_CRON` in `.env`, set it to `off` to disable).
