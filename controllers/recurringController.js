// Recurring schedule API (tickets B2, B4, B5).
// JSON endpoints under /api/recurring-schedules for the web screens (W1-W3).
// Every query is scoped to req.user._id (NFR01).
const mongoose = require('mongoose')
const RecurringSchedule = require('../models/recurringSchedule')
const Category = require('../models/category')
const { processDueSchedules } = require('../services/recurringScheduler')
const {
  EDITABLE_FIELDS,
  toUtcDay,
  nextRunDate,
  nextSearchStart,
  validateScheduleInput,
  validateDateRange
} = require('../utils/recurrence')

// Create any entries that are already due for this schedule straight away,
// so they show in the lists and charts without waiting for the hourly run.
// A failure here is logged by the scheduler and retried on the next run.
async function generateDueNow(scheduleId) {
  try {
    await processDueSchedules(new Date(), { scheduleId })
  } catch (err) {
    console.warn('[recurring] immediate run failed', err && err.name)
  }
  return RecurringSchedule.findOne({ _id: scheduleId })
    .populate('categoryId', 'name icon')
    .lean()
    .exec()
}

const STATUS_ORDER = { active: 0, paused: 1, completed: 2, cancelled: 3 }

const formatDay = date => {
  const day = toUtcDay(date)
  return day ? day.format('YYYY-MM-DD') : null
}

// Shape sent to the screens
function toResponse(schedule) {
  const category =
    schedule.categoryId && schedule.categoryId.name
      ? {
          id: String(schedule.categoryId._id),
          name: schedule.categoryId.name,
          icon: schedule.categoryId.icon
        }
      : { id: String(schedule.categoryId) }
  return {
    id: String(schedule._id),
    type: schedule.type,
    description: schedule.description,
    amount: schedule.amount,
    category,
    frequency: schedule.frequency,
    startDate: formatDay(schedule.startDate),
    endDate: formatDay(schedule.endDate),
    nextRunDate: schedule.status === 'active' ? formatDay(schedule.nextRunDate) : null,
    status: schedule.status
  }
}

function validationError(res, errors) {
  return res.status(400).json({ message: 'Please fix the errors below.', errors })
}

function notFound(res) {
  return res.status(404).json({ message: 'Schedule not found.' })
}

function serverError(res, err) {
  // Log the error, but never send internals to the client (B9 / NFR01)
  console.warn('[recurring]', err && err.message)
  return res.status(500).json({ message: 'Something went wrong. Please try again.' })
}

// The category must exist and match the schedule type
async function checkCategory(categoryId, type) {
  const category = await Category.findById(categoryId).lean().exec()
  if (!category) return { categoryId: 'Choose a valid category.' }
  if (category.type !== type) {
    return { categoryId: `This category cannot be used for ${type}.` }
  }
  return {}
}

const recurringController = {
  // B4: GET /api/recurring-schedules
  listSchedules: async (req, res) => {
    try {
      const filter = { userId: req.user._id }
      if (req.query.status) {
        if (!Object.keys(STATUS_ORDER).includes(req.query.status)) {
          return validationError(res, { status: 'Unknown status.' })
        }
        filter.status = req.query.status
      }
      const schedules = await RecurringSchedule.find(filter)
        .populate('categoryId', 'name icon')
        .lean()
        .exec()

      // Active first, then by next run date (soonest first)
      schedules.sort((a, b) => {
        const byStatus = STATUS_ORDER[a.status] - STATUS_ORDER[b.status]
        if (byStatus !== 0) return byStatus
        const aTime = a.nextRunDate ? new Date(a.nextRunDate).getTime() : Infinity
        const bTime = b.nextRunDate ? new Date(b.nextRunDate).getTime() : Infinity
        return aTime - bTime
      })

      return res.json({ schedules: schedules.map(toResponse) })
    } catch (err) {
      return serverError(res, err)
    }
  },

  // GET /api/recurring-schedules/:id (used by the edit screen, W3)
  getSchedule: async (req, res) => {
    try {
      if (!mongoose.Types.ObjectId.isValid(req.params.id)) return notFound(res)
      const schedule = await RecurringSchedule.findOne({
        _id: req.params.id,
        userId: req.user._id
      })
        .populate('categoryId', 'name icon')
        .lean()
        .exec()
      if (!schedule) return notFound(res)
      return res.json({ schedule: toResponse(schedule) })
    } catch (err) {
      return serverError(res, err)
    }
  },

  // B2: POST /api/recurring-schedules
  createSchedule: async (req, res) => {
    try {
      const { errors, values } = validateScheduleInput(req.body)
      Object.assign(errors, validateDateRange(values.startDate, values.endDate))
      if (Object.keys(errors).length) return validationError(res, errors)

      Object.assign(errors, await checkCategory(values.categoryId, values.type))
      if (Object.keys(errors).length) return validationError(res, errors)

      // The first entry is on the start date. If that is today or earlier,
      // the entries up to today are created right away (R2, updated).
      const schedule = await RecurringSchedule.create({
        ...values,
        userId: req.user._id,
        status: 'active',
        nextRunDate: toUtcDay(values.startDate).toDate()
      })

      const saved = (await generateDueNow(schedule._id)) || schedule
      return res.status(201).json({ schedule: toResponse(saved) })
    } catch (err) {
      return serverError(res, err)
    }
  },

  // B5: PUT /api/recurring-schedules/:id
  updateSchedule: async (req, res) => {
    try {
      if (!mongoose.Types.ObjectId.isValid(req.params.id)) return notFound(res)
      const schedule = await RecurringSchedule.findOne({
        _id: req.params.id,
        userId: req.user._id
      }).exec()
      if (!schedule) return notFound(res)

      if (schedule.status === 'cancelled') {
        return res
          .status(409)
          .json({ message: 'A cancelled schedule cannot be edited.' })
      }

      const { errors, values } = validateScheduleInput(req.body, {
        partial: true
      })
      // Only these fields can be changed here. Status has its own API (B6).
      Object.keys(values).forEach(key => {
        if (!EDITABLE_FIELDS.includes(key)) delete values[key]
      })

      const merged = {
        type: values.type || schedule.type,
        categoryId: values.categoryId || schedule.categoryId,
        frequency: values.frequency || schedule.frequency,
        startDate: values.startDate || schedule.startDate,
        endDate: 'endDate' in values ? values.endDate : schedule.endDate
      }
      Object.assign(errors, validateDateRange(merged.startDate, merged.endDate))
      if (Object.keys(errors).length) return validationError(res, errors)

      if (values.type || values.categoryId) {
        Object.assign(errors, await checkCategory(merged.categoryId, merged.type))
        if (Object.keys(errors).length) return validationError(res, errors)
      }

      // Records that were already generated are never touched or repeated:
      // the next date is the first one after the last generated entry, or
      // the first one from the start date if nothing was generated yet.
      const from = schedule.lastGeneratedAt
        ? toUtcDay(schedule.lastGeneratedAt).add(1, 'day')
        : toUtcDay(merged.startDate)
      const next = nextRunDate(merged, from)
      if (!next) {
        return validationError(res, {
          endDate: 'This schedule has no dates left. Pick a later end date.'
        })
      }

      Object.assign(schedule, values, { nextRunDate: next.toDate() })
      // A finished schedule whose end date was moved later runs again
      if (schedule.status === 'completed') schedule.status = 'active'
      await schedule.save()

      const saved = (await generateDueNow(schedule._id)) || schedule
      return res.json({ schedule: toResponse(saved) })
    } catch (err) {
      return serverError(res, err)
    }
  },

  // B6: PATCH /api/recurring-schedules/:id/status  { action }
  // pause: active -> paused. resume: paused -> active. cancel: active or
  // paused -> cancelled (final). Records already generated never change.
  updateStatus: async (req, res) => {
    try {
      if (!mongoose.Types.ObjectId.isValid(req.params.id)) return notFound(res)
      const { action } = req.body || {}
      const allowedFrom = {
        pause: ['active'],
        resume: ['paused'],
        cancel: ['active', 'paused']
      }
      if (!allowedFrom[action]) {
        return validationError(res, {
          action: 'Action must be pause, resume or cancel.'
        })
      }

      const schedule = await RecurringSchedule.findOne({
        _id: req.params.id,
        userId: req.user._id
      }).exec()
      if (!schedule) return notFound(res)

      if (!allowedFrom[action].includes(schedule.status)) {
        return res.status(409).json({
          message: `A ${schedule.status} schedule cannot be ${
            { pause: 'paused', resume: 'resumed', cancel: 'cancelled' }[action]
          }.`
        })
      }

      if (action === 'pause') {
        schedule.status = 'paused'
      } else if (action === 'cancel') {
        schedule.status = 'cancelled'
      } else {
        // Resume from today: dates missed while paused are not created (R2)
        const next = nextRunDate(schedule, nextSearchStart(schedule.lastGeneratedAt))
        if (next) {
          schedule.status = 'active'
          schedule.nextRunDate = next.toDate()
        } else {
          schedule.status = 'completed'
          schedule.nextRunDate = null
        }
      }
      await schedule.save()

      // Resume creates any due entries; for every action the response is
      // read back with its category, so the list card keeps the category name.
      const saved = (await generateDueNow(schedule._id)) || schedule
      return res.json({ schedule: toResponse(saved) })
    } catch (err) {
      return serverError(res, err)
    }
  }
}

module.exports = recurringController
