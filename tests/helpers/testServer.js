// Builds the app's views and recurring routes with in-memory models and a
// fixed logged-in user, for page tests (T2). No MongoDB or Redis needed.
const path = require('path')
const fakes = require('./fakeModels')

// Swap the real models for the fakes before any route loads them.
// (Under Jest, the test file uses jest.mock for the same thing.)
const root = path.join(__dirname, '..', '..')
const stub = (file, exports) => {
  const id = require.resolve(path.join(root, file))
  require.cache[id] = { id, filename: id, loaded: true, exports }
}
stub('models/recurringSchedule', fakes.RecurringSchedule)
stub('models/category', fakes.Category)
stub('models/record', fakes.Record)

const express = require('express')
const exphbs = require('express-handlebars')
require(path.join(root, 'utils/handlebars-helper'))
const { authenticator, apiAuthenticator } = require(path.join(root, 'middleware/auth'))
const recurring = require(path.join(root, 'routes/modules/recurring'))
const recurringPages = require(path.join(root, 'routes/modules/recurringPages'))

function createTestApp({ getUser }) {
  const app = express()
  app.engine('hbs', exphbs({ defaultLayout: 'main', extname: '.hbs', layoutsDir: path.join(root, 'views/layouts'), partialsDir: path.join(root, 'views/partials') }))
  app.set('view engine', 'hbs')
  app.set('views', path.join(root, 'views'))
  app.use(express.json())
  app.use(express.static(path.join(root, 'public')))
  app.use((req, res, next) => {
    const user = getUser()
    req.user = user
    req.isAuthenticated = () => Boolean(user)
    const messages = {}
    req.flash = (key, value) => {
      if (value === undefined) return messages[key] || []
      messages[key] = [value]
    }
    res.locals.isAuthenticated = Boolean(user)
    res.locals.user = user
    next()
  })
  app.get('/users/login', (req, res) => res.send('login page'))
  app.use('/api/recurring-schedules', apiAuthenticator, recurring)
  app.use('/recurring', authenticator, recurringPages)
  return app
}

module.exports = { createTestApp, fakes }
