// Pages for recurring schedules (tickets W1, W2, W3).
// The pages are shells: public/javascripts/recurring.js loads and saves the
// data through the JSON API in controllers/recurringController.js.
const mongoose = require('mongoose')
const Category = require('../models/category')

async function renderForm(res, extra) {
  const categoryList = await Category.find().lean().exec()
  return res.render('recurring/form', {
    categoryList,
    formCSS: true,
    recurringJS: true,
    recurringPage: true,
    ...extra
  })
}

module.exports = {
  listPage: (req, res) =>
    res.render('recurring/index', { recurringJS: true, recurringPage: true }),

  newPage: async (req, res, next) => {
    try {
      const type = req.query.type === 'revenue' ? 'revenue' : 'expense'
      return await renderForm(res, { mode: 'create', type })
    } catch (err) {
      return next(err)
    }
  },

  editPage: async (req, res, next) => {
    try {
      if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
        req.flash('warning_msg', 'Schedule not found.')
        return res.redirect('/recurring')
      }
      return await renderForm(res, { mode: 'edit', scheduleId: req.params.id })
    } catch (err) {
      return next(err)
    }
  }
}
