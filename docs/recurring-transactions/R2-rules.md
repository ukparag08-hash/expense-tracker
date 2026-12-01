# R2 · Rules for dates, edits and cancelling (proposal)

These are proposed answers. Please agree them as a team and change this file if you decide differently. The code in `utils/recurrence.js` already follows them.

| Question | Proposed rule | Why |
| --- | --- | --- |
| **Month-end:** a monthly schedule starts on the 29th, 30th or 31st and the month is shorter | Use the **last day of that month**, then go back to the original day when the month allows it. Jan 31 → Feb 28 (Feb 29 in a leap year) → Mar 31 → Apr 30. Each date is counted from the start date, so it never drifts. | Matches what banks and most apps do for rent and salary. Simple to explain and test. |
| **Missed runs:** the app was off on a due date | When the scheduler next runs, it **creates every missed occurrence**, one per due date, oldest first, each with its own date. Duplicate protection (B8) makes this safe to repeat. | A missed rent payment still happened, so totals stay accurate. |
| **Start date in the past** | Allowed up to one year back. When the schedule is saved, the entries from the start date up to today are **created straight away**, so this month's entry shows in the lists and charts at once. *(Changed on 2026-11-30 after testing: users expected an entry for this month when the start date was a few days ago.)* | Matches what users expect, and the one-year limit stops one save adding hundreds of entries. |
| **End date** | Optional and **inclusive**. A schedule with no dates left is rejected when it is created or edited. | |
| **Time zones** | Store every date as a calendar day at 00:00 UTC, the same way existing Records are read with `moment.utc()`. Show it as the same calendar day on screen. The scheduler compares days, not times. | The app already treats dates as days with no time, so a UK user and a server in the US see the same date. |
| **Edits** | Records already generated are never changed or repeated. The next date is the first one after the last generated entry, or the first one from the start date if nothing has been generated yet. Any that are already due are created straight away. A cancelled schedule cannot be edited. | Matches US04. |
| **Cancel** | **Keep** the schedule with status `cancelled`. It is not processed again and cannot be resumed. | Keeps history and lets the list show it (US05, US08). |
| **Resume** | **In scope.** A paused schedule can be resumed. The next run is the first occurrence on or after the resume day. Dates missed while paused are **not** created. | Pausing means "I don't want these for now". |
