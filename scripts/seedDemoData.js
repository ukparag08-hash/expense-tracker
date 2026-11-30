// Adds sample records for the last four months, so the dashboard and charts
// have something to show.
//
//   npm run seed:demo                         -> demo@example.com (created if missing, password 12345678)
//   SEED_EMAIL=you@example.com npm run seed:demo  -> adds the records to your existing account
//   npm run seed:demo -- --reset              -> first removes the demo account's records (demo account only)
//
// Safe to run more than once: a record with the same name, date and amount is not added twice.
if (process.env.NODE_ENV !== 'production') {
  require('dotenv').config()
}

const bcrypt = require('bcryptjs')
const db = require('../config/mongoose')
const User = require('../models/user')
const Record = require('../models/record')
const Category = require('../models/category')
const categorySeeds = require('../models/seeds/categories.json').results
const { buildDemoRecords } = require('../utils/demoData')

const DEMO = { name: 'Demo User', email: 'demo@example.com', password: '12345678' }

async function ensureCategories() {
  for (const category of categorySeeds) {
    await Category.updateOne({ name: category.name }, { $setOnInsert: category }, { upsert: true })
  }
  const list = await Category.find().lean()
  return new Map(list.map(c => [c.name, c._id]))
}

async function findUser(email) {
  const user = await User.findOne({ email })
  if (user) return user
  if (email !== DEMO.email) {
    throw new Error(`No account with the email ${email}. Register it first, or leave SEED_EMAIL empty to use the demo account.`)
  }
  const hash = await bcrypt.hash(DEMO.password, await bcrypt.genSalt(10))
  return User.create({ name: DEMO.name, email: DEMO.email, password: hash, avatar: `https://robohash.org/${encodeURIComponent(DEMO.name)}` })
}

async function seed() {
  const email = process.env.SEED_EMAIL || DEMO.email
  const reset = process.argv.includes('--reset')
  if (reset && email !== DEMO.email) {
    throw new Error('--reset only works on the demo account, so your own records are never removed.')
  }

  const categories = await ensureCategories()
  const user = await findUser(email)

  if (reset) {
    const { deletedCount } = await Record.deleteMany({ userId: user._id })
    console.log(`Removed ${deletedCount} records from ${email}.`)
  }

  let added = 0
  let skipped = 0
  for (const item of buildDemoRecords(new Date())) {
    const { category, ...fields } = item
    const record = { ...fields, categoryId: categories.get(category), userId: user._id }
    const exists = await Record.exists({ userId: user._id, name: record.name, date: record.date, amount: record.amount })
    if (exists) {
      skipped++
      continue
    }
    await Record.create(record)
    added++
  }
  console.log(`Added ${added} records to ${email} (${skipped} already there).`)
  if (email === DEMO.email) console.log(`Log in as ${DEMO.email} with the password ${DEMO.password}.`)
}

db.once('open', () => {
  seed()
    .catch(err => {
      console.error(err.message)
      process.exitCode = 1
    })
    .finally(() => db.close())
})
