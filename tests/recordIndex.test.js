// B8: the database rule that blocks duplicate generated records
const Record = require('../models/record')

test('Record has a unique, partial index on (recurringScheduleId, scheduledFor)', () => {
  const index = Record.schema
    .indexes()
    .find(([fields]) => fields.recurringScheduleId === 1 && fields.scheduledFor === 1)
  expect(index).toBeDefined()
  expect(index[1]).toMatchObject({
    unique: true,
    partialFilterExpression: { recurringScheduleId: { $exists: true } }
  })
})

test('normal records still validate without schedule fields', () => {
  const mongoose = require('mongoose')
  const record = new Record({
    type: 'expense', name: 'Lunch', date: new Date(), amount: 10,
    categoryId: new mongoose.Types.ObjectId(), userId: new mongoose.Types.ObjectId()
  })
  expect(record.validateSync()).toBeUndefined()
})
