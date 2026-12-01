const Handlebars = require('handlebars')

Handlebars.registerHelper('eq', function (a, b) {
  return a === b
})

Handlebars.registerHelper('gt', function (a, b) {
  return Number(a) > Number(b)
})

// "-1,234" -> "−$1,234", "1,234" -> "$1,234"
Handlebars.registerHelper('money', function (value) {
  const text = String(value === undefined || value === null ? 0 : value)
  const negative = text.startsWith('-')
  return `${negative ? '−' : ''}$${text.replace(/^-/, '')}`
})

// "-1,234" -> "$1,234": the amount without its sign
Handlebars.registerHelper('abs', function (value) {
  const raw = value === undefined || value === null ? 0 : value
  // Raw numbers (such as category totals) get thousands separators
  const text = typeof raw === 'number' ? new Intl.NumberFormat().format(raw) : String(raw)
  return `$${text.replace(/^-/, '')}`
})
