// Require mongoose
const mongoose = require('mongoose')

// Define Schema
const Schema = mongoose.Schema
const recordSchema = new Schema({
  type: {
    type: String,
    required: true
  },
  name: {
    type: String,
    required: true
  },
  date: {
    type: Date,
    required: true
  },
  categoryId: {
    type: Schema.Types.ObjectId,
    ref: 'Category',
    index: true,
    required: true
  },
  amount: {
    type: Number,
    required: true
  },
  merchant: {
    type: String
  },
  userId: {
    type: Schema.Types.ObjectId,
    ref: 'User',
    index: true,
    required: true
  },
  // Set only on records created by the recurring scheduler (B8)
  recurringScheduleId: {
    type: Schema.Types.ObjectId,
    ref: 'RecurringSchedule'
  },
  // The occurrence date this record was generated for (B8)
  scheduledFor: {
    type: Date
  }
})

// Each schedule can create at most one record per occurrence date (B8, NFR02).
// Partial, so normal records without a schedule are not affected.
recordSchema.index(
  { recurringScheduleId: 1, scheduledFor: 1 },
  {
    unique: true,
    partialFilterExpression: { recurringScheduleId: { $exists: true } }
  }
)

// Create and export a model
module.exports = mongoose.model('Record', recordSchema)
