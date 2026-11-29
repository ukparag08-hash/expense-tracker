// T2: the recurring screens render with labels and the right data (W1-W3)
jest.mock('../models/recurringSchedule', () => require('./helpers/fakeModels').RecurringSchedule)
jest.mock('../models/category', () => require('./helpers/fakeModels').Category)
jest.mock('../models/record', () => require('./helpers/fakeModels').Record)
const request = require('supertest')
const mongoose = require('mongoose')
const { createTestApp, fakes } = require('./helpers/testServer')

let user = { _id: new mongoose.Types.ObjectId(), name: 'Test', avatar: '' }
const app = createTestApp({ getUser: () => user })
const home = { _id: new mongoose.Types.ObjectId(), type: 'expense', name: 'Home', icon: 'fas fa-home' }
const revenue = { _id: new mongoose.Types.ObjectId(), type: 'revenue', name: 'Revenue', icon: 'fas fa-money-check-alt' }

beforeEach(() => {
  fakes.reset()
  fakes.categories.push(home, revenue)
  user = { _id: new mongoose.Types.ObjectId(), name: 'Test', avatar: '' }
})

test('the list page has its containers, the nav link and the script', async () => {
  const res = await request(app).get('/recurring')
  expect(res.status).toBe(200)
  expect(res.text).toContain('id="recurring-list"')
  expect(res.text).toContain('aria-live="polite"')
  expect(res.text).toMatch(/class="nav-link active" href="\/recurring"/)
  expect(res.text).toContain('/javascripts/recurring.js')
})

test('the create form has a label for every field and both category types', async () => {
  const res = await request(app).get('/recurring/new?type=revenue')
  expect(res.status).toBe(200)
  for (const id of ['description', 'amount', 'categoryId', 'frequency', 'startDate', 'endDate', 'type-expense', 'type-revenue']) {
    expect(res.text).toContain(`for="${id}"`)
    expect(res.text).toContain(`id="${id}"`)
  }
  expect(res.text).toMatch(/id="type-revenue"[^>]*\n?[^>]*checked/)
  expect(res.text).toContain(`data-type="expense">Home`)
  expect(res.text).toContain(`data-type="revenue">Revenue`)
  expect(res.text).toContain('data-mode="create"')
})

test('the edit form carries the schedule id', async () => {
  const id = String(new mongoose.Types.ObjectId())
  const res = await request(app).get(`/recurring/${id}/edit`)
  expect(res.text).toContain(`data-id="${id}"`)
  expect(res.text).toContain('Save changes')
})

test('a malformed edit id goes back to the list', async () => {
  const res = await request(app).get('/recurring/nope/edit')
  expect(res.status).toBe(302)
  expect(res.headers.location).toBe('/recurring')
})

test('pages redirect to login when logged out', async () => {
  user = null
  const res = await request(app).get('/recurring')
  expect(res.status).toBe(302)
  expect(res.headers.location).toBe('/users/login')
})
