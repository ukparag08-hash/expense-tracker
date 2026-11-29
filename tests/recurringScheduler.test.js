// T1 / B7 / B8 / B9: scheduler rules, without a database
jest.mock('../models/recurringSchedule', () => require('./helpers/fakeModels').RecurringSchedule)
jest.mock('../models/record', () => require('./helpers/fakeModels').Record)

const mongoose = require('mongoose')
const fakes = require('./helpers/fakeModels')
const { processDueSchedules, MAX_OCCURRENCES_PER_RUN } = require('../services/recurringScheduler')
const { nextRunDate } = require('../utils/recurrence')

const utc = d => new Date(`${d}T00:00:00Z`)
const dates = () => fakes.records.map(r => r.date.toISOString().slice(0, 10))
const userId = new mongoose.Types.ObjectId()
const categoryId = new mongoose.Types.ObjectId()

// Add a schedule the way the create API would
function addSchedule(fields, createdOn) {
  const schedule = {
    _id: new mongoose.Types.ObjectId(),
    userId,
    type: 'expense',
    description: 'Rent',
    amount: 950,
    categoryId,
    frequency: 'monthly',
    endDate: null,
    status: 'active',
    lastGeneratedAt: null,
    ...fields
  }
  schedule.startDate = utc(schedule.startDate)
  if (schedule.endDate) schedule.endDate = utc(schedule.endDate)
  if (schedule.nextRunDate === undefined) {
    const next = nextRunDate(schedule, createdOn || schedule.startDate)
    schedule.nextRunDate = next ? next.toDate() : null
  }
  fakes.schedules.push(schedule)
  return schedule
}

beforeEach(() => {
  fakes.reset()
  jest.spyOn(console, 'warn').mockImplementation(() => {})
})
afterEach(() => jest.restoreAllMocks())

describe('generation (B7)', () => {
  test('creates a normal record with the schedule details and moves the date on', async () => {
    const s = addSchedule({ startDate: '2026-11-29' })
    const summary = await processDueSchedules(utc('2026-11-29'))

    expect(summary).toEqual({ schedules: 1, created: 1, skipped: 0, failed: 0 })
    expect(fakes.records[0]).toMatchObject({
      type: 'expense', name: 'Rent', amount: 950, userId, categoryId,
      recurringScheduleId: s._id
    })
    expect(fakes.records[0].date).toEqual(utc('2026-11-29'))
    expect(fakes.records[0].scheduledFor).toEqual(utc('2026-11-29'))
    expect(s.nextRunDate).toEqual(utc('2026-12-29'))
    expect(s.lastGeneratedAt).toEqual(utc('2026-11-29'))
  })

  test('revenue schedules create revenue records', async () => {
    addSchedule({ type: 'revenue', description: 'Salary', amount: 2500, startDate: '2026-11-25' })
    await processDueSchedules(utc('2026-11-25'))
    expect(fakes.records[0]).toMatchObject({ type: 'revenue', name: 'Salary', amount: 2500 })
  })

  test('does nothing before the due date', async () => {
    addSchedule({ startDate: '2026-12-01' })
    expect((await processDueSchedules(utc('2026-11-30'))).created).toBe(0)
  })

  test.each([
    ['daily', '2026-11-27', '2026-11-29', ['2026-11-27', '2026-11-28', '2026-11-29']],
    ['weekly', '2026-11-01', '2026-11-29', ['2026-11-01', '2026-11-08', '2026-11-15', '2026-11-22', '2026-11-29']],
    ['monthly', '2026-01-31', '2026-05-31', ['2026-01-31', '2026-02-28', '2026-03-31', '2026-04-30', '2026-05-31']],
    ['monthly', '2028-01-31', '2028-03-01', ['2028-01-31', '2028-02-29']]
  ])('%s from %s, run on %s, catches up missed runs (R2)', async (frequency, start, runOn, expected) => {
    addSchedule({ frequency, startDate: start })
    await processDueSchedules(utc(runOn))
    expect(dates()).toEqual(expected)
  })

  test('stops at the end date and marks the schedule completed (B9)', async () => {
    const s = addSchedule({ frequency: 'daily', startDate: '2026-11-27', endDate: '2026-11-28' })
    await processDueSchedules(utc('2026-11-30'))
    expect(dates()).toEqual(['2026-11-27', '2026-11-28'])
    expect(s.status).toBe('completed')
    expect(s.nextRunDate).toBeNull()
  })

  test('paused, cancelled and completed schedules create nothing', async () => {
    addSchedule({ startDate: '2026-11-01', status: 'paused' })
    addSchedule({ startDate: '2026-11-01', status: 'cancelled' })
    addSchedule({ startDate: '2026-11-01', status: 'completed', nextRunDate: null })
    const summary = await processDueSchedules(utc('2026-11-29'))
    expect(summary.schedules).toBe(0)
    expect(fakes.records).toHaveLength(0)
  })

  test('caps very long catch-ups per run, and finishes on the next run', async () => {
    addSchedule({ frequency: 'daily', startDate: '2025-01-01' })
    await processDueSchedules(utc('2026-11-29'))
    expect(fakes.records).toHaveLength(MAX_OCCURRENCES_PER_RUN)
    await processDueSchedules(utc('2026-11-29'))
    await processDueSchedules(utc('2026-11-29'))
    // 2025 has 365 days, plus Jan 1 to Nov 29 2026 = 333 days
    expect(fakes.records).toHaveLength(365 + 333)
  })
})

describe('duplicate protection (B8, NFR02)', () => {
  test('running twice on the same day creates one record', async () => {
    addSchedule({ startDate: '2026-11-29' })
    await processDueSchedules(utc('2026-11-29'))
    const second = await processDueSchedules(utc('2026-11-29'))
    expect(second.created).toBe(0)
    expect(fakes.records).toHaveLength(1)
  })

  test('a crash after the insert but before moving the date does not duplicate on retry', async () => {
    const s = addSchedule({ startDate: '2026-11-29' })
    // Simulate the earlier crashed run: record exists, schedule did not move
    fakes.records.push({ recurringScheduleId: s._id, scheduledFor: utc('2026-11-29'), date: utc('2026-11-29') })

    const summary = await processDueSchedules(utc('2026-11-29'))
    expect(summary).toMatchObject({ created: 0, skipped: 1, failed: 0 })
    expect(fakes.records).toHaveLength(1)
    expect(s.nextRunDate).toEqual(utc('2026-12-29'))
  })

  test('two runs at the same time create each occurrence once', async () => {
    addSchedule({ frequency: 'daily', startDate: '2026-11-25' })
    await Promise.all([processDueSchedules(utc('2026-11-29')), processDueSchedules(utc('2026-11-29'))])
    expect(dates().sort()).toEqual(['2026-11-25', '2026-11-26', '2026-11-27', '2026-11-28', '2026-11-29'])
  })

  test('stops if the user pauses the schedule part-way through', async () => {
    const s = addSchedule({ frequency: 'daily', startDate: '2026-11-27' })
    const realUpdate = fakes.RecurringSchedule.updateOne
    jest.spyOn(fakes.RecurringSchedule, 'updateOne').mockImplementationOnce(async (filter, update) => {
      const result = await realUpdate(filter, update)
      s.status = 'paused' // the user pauses right after the first record
      return result
    })
    await processDueSchedules(utc('2026-11-29'))
    expect(dates()).toEqual(['2026-11-27'])
  })
})

describe('error handling (B9)', () => {
  test('one failing schedule does not stop the others, and the log has no personal data', async () => {
    const bad = addSchedule({ startDate: '2026-11-29', description: 'Secret therapy', amount: 123.45 })
    addSchedule({ startDate: '2026-11-29', description: 'Gym' })
    const realCreate = fakes.Record.create
    jest.spyOn(fakes.Record, 'create').mockImplementation(async values => {
      if (String(values.recurringScheduleId) === String(bad._id)) {
        const err = new Error('connection lost to mongodb://admin:pw@host')
        err.name = 'MongoNetworkError'
        throw err
      }
      return realCreate(values)
    })

    const summary = await processDueSchedules(utc('2026-11-29'))
    expect(summary).toMatchObject({ schedules: 2, created: 1, failed: 1 })
    expect(bad.nextRunDate).toEqual(utc('2026-11-29')) // retried next run

    const logged = console.warn.mock.calls.flat().join(' ')
    expect(logged).toContain(String(bad._id))
    expect(logged).toContain('MongoNetworkError')
    expect(logged).not.toMatch(/Secret|123\.45|admin|pw@/)
  })
})
