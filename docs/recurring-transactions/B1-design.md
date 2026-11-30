# B1 · Schedule data model and API

## Model: `RecurringSchedule` (`models/recurringSchedule.js`)

| Field | Type | Notes |
| --- | --- | --- |
| `userId` | ObjectId → User | Required. Always set from the logged-in user, never from the request body. |
| `type` | `expense` \| `revenue` | Same values as `Record.type`. |
| `description` | String, 1-50 chars | Copied into `Record.name` when a transaction is generated. |
| `amount` | Number > 0, max 2 decimals | Positive for both types, the same as Records. |
| `categoryId` | ObjectId → Category | Same format as Records. Its `type` must match the schedule `type`. |
| `frequency` | `daily` \| `weekly` \| `monthly` | |
| `startDate` | Date (UTC day) | Required. |
| `endDate` | Date (UTC day) or null | Optional, inclusive. |
| `nextRunDate` | Date (UTC day) or null | Worked out by the server. |
| `status` | `active` \| `paused` \| `cancelled` \| `completed` | Default `active`. Changed by the status API (B6). The scheduler sets `completed` when the end date has passed (B9). |
| `lastGeneratedAt` | Date or null | The last occurrence date that was generated (B7 to B9). |
| `createdAt`, `updatedAt` | Date | Mongoose timestamps. |

Indexes: `{ userId, status, nextRunDate }` for the list, and `{ status, nextRunDate }` for the scheduler.

`Record` has optional `recurringScheduleId` and `scheduledFor` fields with a unique partial index, so each occurrence is created once (B8, see R3).

## API

JSON endpoints under `/api/recurring-schedules`. You must be logged in (the same session cookie as the rest of the app). If you are not, the API answers `401 { message }` instead of redirecting. Requests and responses use JSON, and dates are `YYYY-MM-DD` strings.

| Method and path | Ticket | What it does |
| --- | --- | --- |
| `GET /api/recurring-schedules` | B4 | My schedules, active first and then by next run date. Optional `?status=active\|paused\|cancelled`. |
| `POST /api/recurring-schedules` | B2 | Create a schedule. `201 { schedule }`. Entries from the start date up to today are created straight away. |
| `GET /api/recurring-schedules/:id` | W3 | One of my schedules, for the edit screen. |
| `PUT /api/recurring-schedules/:id` | B5 | Edit any of `type, description, amount, categoryId, frequency, startDate, endDate`. Send only the fields that change. Send `endDate: ""` to remove the end date. |
| `PATCH /api/recurring-schedules/:id/status` | B6 | `{ "action": "pause" \| "resume" \| "cancel" }`. Pause: active only. Resume: paused only, next date worked out from today. Cancel: active or paused, final. Otherwise `409`. |

### Create request body

```json
{
  "type": "expense",
  "description": "Rent",
  "amount": 950,
  "categoryId": "<category _id>",
  "frequency": "monthly",
  "startDate": "2026-12-01",
  "endDate": "2027-11-30"
}
```

### Schedule in responses

```json
{
  "id": "…",
  "type": "expense",
  "description": "Rent",
  "amount": 950,
  "category": { "id": "…", "name": "Home", "icon": "fas fa-home" },
  "frequency": "monthly",
  "startDate": "2026-12-01",
  "endDate": "2027-11-30",
  "nextRunDate": "2026-12-01",
  "status": "active"
}
```

`nextRunDate` is `null` for paused, cancelled and completed schedules. After a create, `category` holds only `id`.

### Errors

| Status | When | Body |
| --- | --- | --- |
| 400 | Invalid input | `{ "message": "Please fix the errors below.", "errors": { "amount": "Amount must be more than 0." } }`, one message per field, ready to show next to the form field. |
| 401 | Not logged in | `{ "message": "Please login first!" }` |
| 404 | Not found, or the schedule belongs to someone else | `{ "message": "Schedule not found." }` (the same answer either way, so other users' ids are not revealed) |
| 409 | Editing a cancelled schedule, or a status action that does not fit (for example resuming an active one) | `{ "message": "…" }` |
| 500 | Unexpected error | A general message. Details are only logged on the server. |

### Calling it from the screens (W1 to W3)

```js
const res = await fetch('/api/recurring-schedules', {
  method: 'POST',
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify(formValues)
})
const data = await res.json()
if (res.status === 400) showFieldErrors(data.errors)
```

The category list for the dropdown is the same one the existing new-record page uses (`Category.find()`). Filter it by the chosen type.
