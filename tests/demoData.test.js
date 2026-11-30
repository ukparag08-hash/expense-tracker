const { buildDemoRecords } = require('../utils/demoData')
const categories = require('../models/seeds/categories.json').results.map(c => c.name)

const monthKey = d => `${d.getUTCFullYear()}-${d.getUTCMonth() + 1}`

test('covers this month and the three before it', () => {
  const records = buildDemoRecords(new Date(Date.UTC(2026, 10, 30)))
  const months = [...new Set(records.map(r => monthKey(r.date)))]
  expect(months).toEqual(['2026-8', '2026-9', '2026-10', '2026-11'])
})

test('crosses the year boundary', () => {
  const months = [...new Set(buildDemoRecords(new Date(Date.UTC(2027, 1, 28))).map(r => monthKey(r.date)))]
  expect(months).toEqual(['2026-11', '2026-12', '2027-1', '2027-2'])
})

test('leaves out dates after today', () => {
  const now = new Date(Date.UTC(2026, 10, 10))
  const records = buildDemoRecords(now)
  expect(records.every(r => r.date <= now)).toBe(true)
  expect(records.some(r => r.name === 'Salary' && monthKey(r.date) === '2026-11')).toBe(false)
})

test('uses only seeded categories, positive amounts and valid types', () => {
  const records = buildDemoRecords(new Date(Date.UTC(2026, 10, 30)))
  records.forEach(r => {
    expect(categories).toContain(r.category)
    expect(r.amount).toBeGreaterThan(0)
    expect(['expense', 'revenue']).toContain(r.type)
    expect(r.type === 'revenue').toBe(r.category === 'Revenue')
  })
})

test('is the same every time for the same day', () => {
  const now = new Date(Date.UTC(2026, 10, 30))
  expect(buildDemoRecords(now)).toEqual(buildDemoRecords(now))
})

test('clamps day 31 style dates to short months', () => {
  const records = buildDemoRecords(new Date(Date.UTC(2027, 2, 31)))
  records.forEach(r => expect(r.date.getUTCDate()).toBeLessThanOrEqual(31))
  expect(records.some(r => r.name === 'Concert' && monthKey(r.date) === '2027-1')).toBe(true)
})
