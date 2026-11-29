// B7: how the in-app scheduler starts
jest.mock('../services/recurringScheduler', () => ({
  processDueSchedules: jest.fn().mockResolvedValue({ schedules: 0, created: 0, skipped: 0, failed: 0 })
}))
const { EventEmitter } = require('events')
const { startRecurringJobs } = require('../config/recurringJobs')
const { processDueSchedules } = require('../services/recurringScheduler')

afterEach(() => {
  delete process.env.RECURRING_CRON
  jest.clearAllMocks()
})

test('RECURRING_CRON=off does not start anything', () => {
  process.env.RECURRING_CRON = 'off'
  expect(startRecurringJobs(new EventEmitter())).toBeNull()
  expect(processDueSchedules).not.toHaveBeenCalled()
})

test('an invalid expression is reported and not started', () => {
  process.env.RECURRING_CRON = 'every hour'
  jest.spyOn(console, 'warn').mockImplementation(() => {})
  expect(startRecurringJobs(new EventEmitter())).toBeNull()
})

test('runs once to catch up when the database connects, then on the cron schedule', () => {
  const db = new EventEmitter()
  const task = startRecurringJobs(db)
  expect(task).not.toBeNull()
  expect(processDueSchedules).not.toHaveBeenCalled()
  db.emit('open')
  expect(processDueSchedules).toHaveBeenCalledTimes(1)
  task.stop()
})
