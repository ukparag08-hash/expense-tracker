// Helpers for the profile page and the change password form.
const moment = require('moment')

// How the person signs in. Only email accounts can change their password here,
// because Google and Facebook accounts sign in with that service instead.
function signInMethod(user) {
  if (user.googleId) return { label: 'Google', canChangePassword: false }
  if (user.facebookId) return { label: 'Facebook', canChangePassword: false }
  return { label: 'Email and password', canChangePassword: true }
}

// Builds the details shown on the profile page from the user and their totals.
function buildProfile(user, { recordCount = 0, monthSpent = 0, monthEarned = 0, activeRecurring = 0, firstRecordDate = null } = {}, now = new Date()) {
  const method = signInMethod(user)
  const budget = Number(user.budget) || 0
  const format = n => new Intl.NumberFormat().format(Math.round(n))
  return {
    name: user.name,
    email: user.email || '',
    avatar: user.avatar,
    memberSince: user.createdAt ? moment.utc(user.createdAt).format('D MMM YYYY') : null,
    signInMethod: method.label,
    canChangePassword: method.canChangePassword,
    budget: format(budget),
    budgetValue: budget,
    month: moment.utc(now).format('MMMM YYYY'),
    monthSpent: format(monthSpent),
    monthEarned: format(monthEarned),
    budgetPercent: budget > 0 ? Math.min(100, Math.round((monthSpent / budget) * 100)) : 0,
    overBudget: budget > 0 && monthSpent > budget,
    recordCount,
    activeRecurring,
    firstRecordDate: firstRecordDate ? moment.utc(firstRecordDate).format('D MMM YYYY') : null
  }
}

// Returns a list of error messages; empty means the change can go ahead.
function validatePasswordChange({ currentMatches, newPassword = '', confirmPassword = '' }) {
  const errors = []
  if (!currentMatches) errors.push('Your current password is not correct.')
  if (newPassword.length < 6 || newPassword.length > 20) errors.push('Your new password must be 6 to 20 characters.')
  if (newPassword !== confirmPassword) errors.push('The new passwords do not match.')
  return errors
}

module.exports = { signInMethod, buildProfile, validatePasswordChange }
