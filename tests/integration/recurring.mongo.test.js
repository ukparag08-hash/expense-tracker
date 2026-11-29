// Real MongoDB checks for recurring transactions (B2-B9, T1, T2).
// Skipped unless MONGODB_URI is set. Run with:  npm run test:mongo
//
// Safety: it always uses a separate database called "expense-tracker-test"
// (or MONGODB_TEST_DB if set, which must end in "-test"), and drops only that
// database at the end. Your real data is never read or changed.
if (process.env.NODE_ENV !== 'production') require('dotenv').config()

const URI = process.env.MONGODB_URI
const DB_NAME = process.env.MONGODB_TEST_DB || 'expense-tracker-test'
const run = URI ? describe : describe.skip

const express = require('express')
const request = require('supertest')
const mongoose = require('mongoose')

const Record = require('../../models/record')
const Category = require('../../models/category')
const RecurringSchedule = require('../../models/recurringSchedule')
const { apiAuthenticator } = require('../../middleware/auth')
const recurringRoutes = require('../../routes/modules/recurring')
const { processDueSchedules } = require('../../services/recurringScheduler')
const { getAmountByMonth } = require('../../utils/records')

jest.setTimeout(60000)

const utc = d => new Date(`${d}T00:00:00Z`)
const userA = { _id: new mongoose.Types.ObjectId() }
const userB = { _id: new mongoose.Types.ObjectId() }
let home
let revenue

// Empty the test database. Falls back to clearing collections if the
// database user is not allowed to drop databases.
async function clearTestDatabase() {
  try {
    await mongoose.connection.db.dropDatabase()
  } catch (err) {
    await Promise.all([Record, Category, RecurringSchedule].map(model => model.deleteMany({})))
  }
}

function appFor(user) {
  const app = express()
  app.use(express.json())
  app.use((req, res, next) => {
    req.user = user
    req.isAuthenticated = () => Boolean(user)
    next()
  })
  app.use('/api/recurring-schedules', apiAuthenticator, recurringRoutes)
  return app
}

run(`recurring transactions on a real MongoDB (database "${DB_NAME}")`, () => {
  beforeAll(async () => {
    if (!DB_NAME.endsWith('-test')) {
      throw new Error('MONGODB_TEST_DB must end in "-test" so real data is never touched')
    }
    await mongoose.connect(URI, {
      dbName: DB_NAME,
      useNewUrlParser: true,
      useUnifiedTopology: true,
      useCreateIndex: true,
      serverSelectionTimeoutMS: 15000
    })
    await clearTestDatabase()
    await Promise.all([Record.init(), Category.init(), RecurringSchedule.init()])
    ;[home, revenue] = await Category.create([
      { type: 'expense', name: 'Home', icon: 'fas fa-home' },
      { type: 'revenue', name: 'Revenue', icon: 'fas fa-money-check-alt' }
    ])
  })

  afterAll(async () => {
    if (mongoose.connection.readyState === 1) {
      await clearTestDatabase()
      await mongoose.disconnect()
    }
  })

  test('connected to the test database only', () => {
    expect(mongoose.connection.name).toBe(DB_NAME)
  })

  test('B8: the unique index on generated records exists in MongoDB', async () => {
    const indexes = await Record.collection.indexes()
    const index = indexes.find(i => i.key.recurringScheduleId === 1 && i.key.scheduledFor === 1)
    expect(index).toBeDefined()
    expect(index.unique).toBe(true)
    expect(index.partialFilterExpression).toEqual({ recurringScheduleId: { $exists: true } })
  })

  test('B8: MongoDB itself rejects a second record for the same occurrence', async () => {
    const scheduleId = new mongoose.Types.ObjectId()
    const base = { type: 'expense', name: 'X', date: utc('2026-01-01'), categoryId: home._id, amount: 1, userId: userA._id, recurringScheduleId: scheduleId, scheduledFor: utc('2026-01-01') }
    await Record.create(base)
    await expect(Record.create(base)).rejects.toMatchObject({ code: 11000 })
    // Normal records without a schedule are not affected by the index
    const normal = { type: 'expense', name: 'Lunch', date: utc('2026-01-01'), categoryId: home._id, amount: 5, userId: userA._id }
    await Record.create(normal)
    await Record.create(normal)
    await Record.deleteMany({ userId: userA._id })
  })

  describe('API (B2, B4, B5, B6)', () => {
    let id

    test('create, read back, and only the owner sees it', async () => {
      const res = await request(appFor(userA)).post('/api/recurring-schedules').send({
        type: 'expense', description: 'Rent', amount: 950, categoryId: String(home._id), frequency: 'monthly', startDate: '2030-01-31'
      })
      expect(res.status).toBe(201)
      id = res.body.schedule.id
      expect(res.body.schedule.nextRunDate).toBe('2030-01-31')

      const saved = await RecurringSchedule.findById(id).lean()
      expect(String(saved.userId)).toBe(String(userA._id))

      const listA = await request(appFor(userA)).get('/api/recurring-schedules')
      expect(listA.body.schedules.map(s => s.description)).toEqual(['Rent'])
      expect(listA.body.schedules[0].category.name).toBe('Home')
      const listB = await request(appFor(userB)).get('/api/recurring-schedules')
      expect(listB.body.schedules).toEqual([])
    })

    test('validation errors are returned and nothing is saved', async () => {
      const before = await RecurringSchedule.countDocuments()
      const res = await request(appFor(userA)).post('/api/recurring-schedules').send({ type: 'expense', amount: -5 })
      expect(res.status).toBe(400)
      expect(await RecurringSchedule.countDocuments()).toBe(before)
    })

    test('edit is saved and another user cannot edit', async () => {
      const res = await request(appFor(userA)).put(`/api/recurring-schedules/${id}`).send({ amount: 1000 })
      expect(res.status).toBe(200)
      expect((await RecurringSchedule.findById(id).lean()).amount).toBe(1000)
      expect((await request(appFor(userB)).put(`/api/recurring-schedules/${id}`).send({ amount: 1 })).status).toBe(404)
      expect((await RecurringSchedule.findById(id).lean()).amount).toBe(1000)
    })

    test('pause, resume and cancel are saved', async () => {
      const patch = action => request(appFor(userA)).patch(`/api/recurring-schedules/${id}/status`).send({ action })
      expect((await patch('pause')).body.schedule.status).toBe('paused')
      expect((await RecurringSchedule.findById(id).lean()).status).toBe('paused')
      expect((await patch('resume')).body.schedule.status).toBe('active')
      expect((await request(appFor(userB)).patch(`/api/recurring-schedules/${id}/status`).send({ action: 'cancel' })).status).toBe(404)
      expect((await patch('cancel')).body.schedule.status).toBe('cancelled')
      expect((await RecurringSchedule.findById(id).lean()).status).toBe('cancelled')
    })
  })

  describe('scheduler (B7, B8, B9)', () => {
    let rent
    let salary

    beforeAll(async () => {
      await RecurringSchedule.deleteMany({})
      ;[rent, salary] = await RecurringSchedule.create([
        { userId: userA._id, type: 'expense', description: 'Rent', amount: 950, categoryId: home._id, frequency: 'monthly', startDate: utc('2026-01-31'), nextRunDate: utc('2026-01-31') },
        { userId: userA._id, type: 'revenue', description: 'Salary', amount: 2500, categoryId: revenue._id, frequency: 'monthly', startDate: utc('2026-01-25'), endDate: utc('2026-03-25'), nextRunDate: utc('2026-01-25') }
      ])
      await RecurringSchedule.create({ userId: userA._id, type: 'expense', description: 'Gym', amount: 30, categoryId: home._id, frequency: 'daily', startDate: utc('2026-01-01'), nextRunDate: utc('2026-01-01'), status: 'paused' })
    })

    test('creates missed occurrences as normal records, with month-end handling', async () => {
      const summary = await processDueSchedules(utc('2026-04-30'))
      expect(summary.failed).toBe(0)
      const rentDates = (await Record.find({ recurringScheduleId: rent._id }).sort({ date: 1 }).lean()).map(r => r.date.toISOString().slice(0, 10))
      expect(rentDates).toEqual(['2026-01-31', '2026-02-28', '2026-03-31', '2026-04-30'])
      expect(await Record.countDocuments({ name: 'Gym' })).toBe(0)
    })

    test('end date reached: schedule is completed with 3 salary records', async () => {
      expect(await Record.countDocuments({ recurringScheduleId: salary._id })).toBe(3)
      const saved = await RecurringSchedule.findById(salary._id).lean()
      expect(saved.status).toBe('completed')
      expect(saved.nextRunDate).toBeNull()
    })

    test('next run date and last generated date are saved', async () => {
      const saved = await RecurringSchedule.findById(rent._id).lean()
      expect(saved.nextRunDate.toISOString().slice(0, 10)).toBe('2026-05-31')
      expect(saved.lastGeneratedAt.toISOString().slice(0, 10)).toBe('2026-04-30')
    })

    test('running again, and two runs at once, create no duplicates', async () => {
      const before = await Record.countDocuments()
      await processDueSchedules(utc('2026-04-30'))
      expect(await Record.countDocuments()).toBe(before)

      await Promise.all([processDueSchedules(utc('2026-06-30')), processDueSchedules(utc('2026-06-30'))])
      expect(await Record.countDocuments({ recurringScheduleId: rent._id })).toBe(6)
    })

    test('a crash between insert and update does not duplicate on retry', async () => {
      // Pretend the July record was written but the schedule never moved on
      await Record.create({ type: 'expense', name: 'Rent', date: utc('2026-07-31'), categoryId: home._id, amount: 950, userId: userA._id, recurringScheduleId: rent._id, scheduledFor: utc('2026-07-31') })
      const summary = await processDueSchedules(utc('2026-07-31'))
      expect(summary).toMatchObject({ created: 0, skipped: 1, failed: 0 })
      expect(await Record.countDocuments({ recurringScheduleId: rent._id })).toBe(7)
      expect((await RecurringSchedule.findById(rent._id).lean()).nextRunDate.toISOString().slice(0, 10)).toBe('2026-08-31')
    })

    test('W6: generated records are counted in the monthly totals', async () => {
      const byMonth = await getAmountByMonth({ userId: userA._id, type: 'expense' })
      expect(byMonth['2026-2']).toBe(950)
      const revenueByMonth = await getAmountByMonth({ userId: userA._id, type: 'revenue' })
      expect(revenueByMonth['2026-3']).toBe(2500)
    })
  })
})
