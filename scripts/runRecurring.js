// One-off run of the recurring scheduler (ticket B7).
// Usage: npm run recurring:run   (for Heroku Scheduler or a manual run)
if (process.env.NODE_ENV !== 'production') {
  require('dotenv').config()
}
const db = require('../config/mongoose')
const { processDueSchedules } = require('../services/recurringScheduler')

db.once('open', async () => {
  let exitCode = 0
  try {
    const summary = await processDueSchedules()
    console.log(`[recurring] ${JSON.stringify(summary)}`)
    if (summary.failed) exitCode = 1
  } catch (err) {
    console.warn(`[recurring] run failed: ${(err && err.name) || 'Error'}`)
    exitCode = 1
  }
  await db.close()
  process.exit(exitCode)
})
