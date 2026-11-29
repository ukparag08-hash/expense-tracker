// Starts the recurring scheduler inside the app (ticket B7, see R3).
// Set RECURRING_CRON=off to disable it, for example on Heroku where the
// `npm run recurring:run` script is run by Heroku Scheduler instead.
// RECURRING_CRON can also be a cron expression (default: 5 minutes past every hour).
const cron = require('node-cron')
const { processDueSchedules } = require('../services/recurringScheduler')

const DEFAULT_SCHEDULE = '5 * * * *'

async function runOnce() {
  try {
    const summary = await processDueSchedules()
    if (summary.created || summary.failed) {
      console.log(
        `[recurring] created ${summary.created}, skipped ${summary.skipped}, failed ${summary.failed}`
      )
    }
  } catch (err) {
    console.warn(`[recurring] run failed: ${(err && err.name) || 'Error'}`)
  }
}

function startRecurringJobs(db) {
  const setting = process.env.RECURRING_CRON
  if (setting === 'off') return null

  const expression = setting || DEFAULT_SCHEDULE
  if (!cron.validate(expression)) {
    console.warn(`[recurring] RECURRING_CRON "${expression}" is not valid, scheduler not started`)
    return null
  }

  // Catch up missed runs once the database is connected
  if (db.readyState === 1) runOnce()
  else db.once('open', runOnce)

  return cron.schedule(expression, runOnce, { timezone: 'Etc/UTC' })
}

module.exports = { startRecurringJobs, runOnce }
