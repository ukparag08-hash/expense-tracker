// Small in-memory stand-ins for the Mongoose models, so the API can be tested
// without a MongoDB server. They support only the calls the controller makes.
const mongoose = require('mongoose')

const value = v => (v instanceof Date ? v.getTime() : v === undefined ? null : v)
const same = (a, b) =>
  a instanceof Date || b instanceof Date
    ? value(a) === value(b)
    : String(a) === String(b)

// Supports plain equality plus the $ne and $lte operators the code uses
function matches(doc, filter) {
  return Object.entries(filter).every(([key, condition]) => {
    const isOperator =
      condition && typeof condition === 'object' && !(condition instanceof Date) &&
      Object.keys(condition).some(k => k.startsWith('$'))
    if (!isOperator) {
      if (condition === null) return doc[key] === null || doc[key] === undefined
      return same(doc[key], condition)
    }
    return Object.entries(condition).every(([op, operand]) => {
      const actual = value(doc[key])
      if (op === '$ne') return operand === null ? actual !== null : !same(doc[key], operand)
      if (op === '$lte') return actual !== null && actual <= value(operand)
      throw new Error(`fake model: unsupported operator ${op}`)
    })
  })
}

class Query {
  constructor(run, populateFrom) {
    this.run = run
    this.populateFrom = populateFrom
    this.populateField = null
  }
  populate(field) {
    this.populateField = field
    return this
  }
  lean() {
    this.isLean = true
    return this
  }
  async exec() {
    let result = this.run()
    const populate = doc => {
      if (!doc || !this.populateField) return doc
      const category = this.populateFrom().find(c => same(c._id, doc[this.populateField]))
      return { ...doc, [this.populateField]: category || doc[this.populateField] }
    }
    return Array.isArray(result) ? result.map(populate) : populate(result)
  }
}

function createFakes() {
  const categories = []
  const schedules = []
  const records = []
  // Set to make the next Record.create calls fail, to test error handling
  const failures = { recordCreate: null }

  const withSave = doc => {
    if (!doc) return doc
    return Object.assign({ ...doc }, {
      save: async function () {
        const { save, ...plain } = this
        const index = schedules.findIndex(s => same(s._id, plain._id))
        schedules[index] = plain
        return this
      }
    })
  }

  const Category = {
    find: () => new Query(() => categories.map(c => ({ ...c }))),
    findById: id => new Query(() => categories.find(c => same(c._id, id)) || null)
  }

  const RecurringSchedule = {
    find: filter =>
      new Query(() => schedules.filter(s => matches(s, filter)).map(s => ({ ...s })), () => categories),
    findOne: filter => {
      const query = new Query(() => {
        const found = schedules.find(s => matches(s, filter))
        return query.isLean ? (found ? { ...found } : null) : withSave(found)
      }, () => categories)
      return query
    },
    create: async values => {
      const doc = {
        _id: new mongoose.Types.ObjectId(),
        endDate: null,
        lastGeneratedAt: null,
        ...values
      }
      schedules.push(doc)
      return { ...doc }
    }
  }

  RecurringSchedule.updateOne = async (filter, update) => {
    const doc = schedules.find(s => matches(s, filter))
    if (!doc) return { n: 0, nModified: 0, ok: 1 }
    Object.assign(doc, update.$set)
    return { n: 1, nModified: 1, ok: 1 }
  }

  // Record with the same unique rule as the real partial index:
  // one record per (recurringScheduleId, scheduledFor)
  const Record = {
    create: async values => {
      if (failures.recordCreate) {
        const err = failures.recordCreate
        throw err
      }
      if (values.recurringScheduleId) {
        const duplicate = records.some(
          r => same(r.recurringScheduleId, values.recurringScheduleId) && same(r.scheduledFor, values.scheduledFor)
        )
        if (duplicate) {
          const err = new Error('E11000 duplicate key error')
          err.code = 11000
          throw err
        }
      }
      const doc = { _id: new mongoose.Types.ObjectId(), ...values }
      records.push(doc)
      return { ...doc }
    }
  }

  const reset = () => {
    categories.length = 0
    schedules.length = 0
    records.length = 0
    failures.recordCreate = null
  }

  return { Category, RecurringSchedule, Record, categories, schedules, records, failures, reset }
}

module.exports = createFakes()
