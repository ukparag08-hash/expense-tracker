// Recurring schedule pages (W1-W3). Mounted at /recurring.
const express = require('express')
const router = express.Router()

const recurringPageController = require('../../controllers/recurringPageController')

router.get('/', recurringPageController.listPage)
router.get('/new', recurringPageController.newPage)
router.get('/:id/edit', recurringPageController.editPage)

module.exports = router
