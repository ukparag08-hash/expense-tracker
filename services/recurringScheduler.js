// Background scheduler logic (tickets B7, B8, B9).
// processDueSchedules() turns every due occurrence of every active schedule
// into a normal Record. It is safe to run more than once, at the same time
// in two processes, or after a crash part-way through (NFR02):
//   1. The Record insert is blocked by a unique index on
//      (recurringScheduleId, scheduledFor), so an occurrence is created once.
//   2. The schedule is moved forward with a conditional update that only
//      matches if nobody else has moved it yet.
// No MongoDB transactions are needed (see docs/recurring-transactions/R3-scheduler.md).
const RecurringSchedule = require('../models/recurringSchedule')
const Record = require('../models/record')
const { toUtcDay, nextRunDate } = require('../utils/recurrence')

const DUPLICATE_KEY = 11000
// Upper limit of occurrences created for one schedule in one run, so a very
// old daily schedule cannot block the scheduler. The rest follow next run.
const MAX_OCCURRENCES_PER_RUN = 366

// Log without amounts, descriptions or user details (B9, NFR01)
function logFailure(scheduleId, err) {
  const code = err && err.code ? ` code=${err.code}` : ''
  const name = (err && err.name) || 'Error'
  console.warn(`[recurring] schedule ${scheduleId} failed: ${name}${code}`)
}

// Create the Record for one occurrence. Returns 'created' or 'exists'.
async function generateOccurrence(schedule, occurrence) {
  try {
    await Record.create({
      type: schedule.type,
      name: schedule.description,
      date: occurrence,
      categoryId: schedule.categoryId,
      amount: schedule.amount,
      userId: schedule.userId,
      recurringScheduleId: schedule._id,
      scheduledFor: occurrence
    })
    return 'created'
  } catch (err) {
    if (err && err.code === DUPLICATE_KEY) return 'exists'
    throw err
  }
}

// Process one schedule up to and including `today`.
async function processSchedule(schedule, today, summary) {
  let current = toUtcDay(schedule.nextRunDate)
  let count = 0

  while (current && !current.isAfter(today) && count < MAX_OCCURRENCES_PER_RUN) {
    const occurrence = current.toDate()
    // Before each catch-up occurrence, check the user has not paused,
    // cancelled or edited the schedule since this run started.
    if (count > 0) {
      const stillDue = await RecurringSchedule.findOne({
        _id: schedule._id,
        status: 'active',
        nextRunDate: occurrence
      })
        .lean()
        .exec()
      if (!stillDue) break
    }
    const result = await generateOccurrence(schedule, occurrence)
    summary[result === 'created' ? 'created' : 'skipped'] += 1

    const next = nextRunDate(schedule, current.clone().add(1, 'day'))
    const update = next
      ? { nextRunDate: next.toDate(), lastGeneratedAt: occurrence }
      : { nextRunDate: null, lastGeneratedAt: occurrence, status: 'completed' }

    // Only move forward if the schedule is still active and still at this
    // date. If a user paused, cancelled or edited it meanwhile, stop here.
    const moved = await RecurringSchedule.updateOne(
      { _id: schedule._id, status: 'active', nextRunDate: occurrence },
      { $set: update }
    )
    if (!moved || moved.nModified === 0 || moved.modifiedCount === 0) break

    current = next
    count += 1
  }
}

// Pass { scheduleId } to process only one schedule, for example right after
// it is created, so its due entries appear without waiting for the next run.
async function processDueSchedules(now = new Date(), { scheduleId } = {}) {
  const today = toUtcDay(now)
  const summary = { schedules: 0, created: 0, skipped: 0, failed: 0 }

  const filter = {
    status: 'active',
    nextRunDate: { $ne: null, $lte: today.toDate() }
  }
  if (scheduleId) filter._id = scheduleId
  const due = await RecurringSchedule.find(filter)
    .lean()
    .exec()

  for (const schedule of due) {
    summary.schedules += 1
    try {
      await processSchedule(schedule, today, summary)
    } catch (err) {
      // One broken schedule must not stop the others (B9)
      summary.failed += 1
      logFailure(schedule._id, err)
    }
  }

  return summary
}

module.exports = { processDueSchedules, MAX_OCCURRENCES_PER_RUN }
