// Profile details and the change password option
jest.mock('../models/user', () => ({ findOne: jest.fn() }))
jest.mock('../models/record', () => ({
  countDocuments: jest.fn(),
  aggregate: jest.fn(),
  findOne: jest.fn()
}))
jest.mock('../models/recurringSchedule', () => ({ countDocuments: jest.fn() }))
jest.mock('imgur-node-api', () => ({}))

const bcrypt = require('bcryptjs')
const User = require('../models/user')
const Record = require('../models/record')
const RecurringSchedule = require('../models/recurringSchedule')
const userController = require('../controllers/userController')
const { signInMethod, buildProfile, validatePasswordChange } = require('../utils/profile')

const fakeRes = () => {
  const res = { statusCode: 200 }
  res.status = jest.fn(code => { res.statusCode = code; return res })
  res.render = jest.fn((view, data) => { res.view = view; res.data = data; return res })
  res.redirect = jest.fn(to => { res.redirectedTo = to; return res })
  return res
}
const fakeReq = (user, body = {}) => {
  const flashed = {}
  return { user, body, flashed, flash: (k, v) => { flashed[k] = v } }
}

describe('signInMethod', () => {
  test('email accounts can change their password', () => {
    expect(signInMethod({})).toEqual({ label: 'Email and password', canChangePassword: true })
  })
  test('Google and Facebook accounts cannot', () => {
    expect(signInMethod({ googleId: 'g1' }).canChangePassword).toBe(false)
    expect(signInMethod({ facebookId: 'f1' }).label).toBe('Facebook')
  })
})

describe('buildProfile', () => {
  const user = { name: 'Parag', email: 'p@example.com', avatar: 'a.png', budget: 2000, createdAt: new Date(Date.UTC(2026, 7, 4)) }
  const now = new Date(Date.UTC(2026, 10, 30))

  test('shows name, email, sign-in method and member since', () => {
    const p = buildProfile(user, {}, now)
    expect(p).toMatchObject({ name: 'Parag', email: 'p@example.com', signInMethod: 'Email and password', memberSince: '4 Aug 2026', month: 'November 2026' })
  })

  test('works out budget use and formats amounts', () => {
    const p = buildProfile(user, { monthSpent: 1065, monthEarned: 2500, recordCount: 42, activeRecurring: 2 }, now)
    expect(p).toMatchObject({ budget: '2,000', monthSpent: '1,065', monthEarned: '2,500', budgetPercent: 53, overBudget: false, recordCount: 42, activeRecurring: 2 })
  })

  test('flags going over budget and caps the meter at 100%', () => {
    const p = buildProfile(user, { monthSpent: 2500 }, now)
    expect(p.overBudget).toBe(true)
    expect(p.budgetPercent).toBe(100)
  })

  test('copes with a user without email or creation date', () => {
    const p = buildProfile({ name: 'X', budget: 0 }, undefined, now)
    expect(p).toMatchObject({ email: '', memberSince: null, budgetPercent: 0 })
  })
})

describe('validatePasswordChange', () => {
  test('accepts a correct change', () => {
    expect(validatePasswordChange({ currentMatches: true, newPassword: 'abcdef', confirmPassword: 'abcdef' })).toEqual([])
  })
  test('lists every problem', () => {
    expect(validatePasswordChange({ currentMatches: false, newPassword: 'abc', confirmPassword: 'abd' })).toHaveLength(3)
  })
})

describe('profile page', () => {
  test('renders the totals for this month', async () => {
    Record.countDocuments.mockResolvedValue(12)
    Record.aggregate.mockResolvedValue([{ _id: 'expense', total: 300 }, { _id: 'revenue', total: 2500 }])
    RecurringSchedule.countDocuments.mockResolvedValue(3)
    Record.findOne.mockReturnValue({ sort: () => ({ select: () => ({ lean: async () => ({ date: new Date(Date.UTC(2026, 7, 1)) }) }) }) })

    const res = fakeRes()
    await userController.getUserProfile(fakeReq({ _id: 'u1', name: 'Parag', email: 'p@example.com', budget: 1000 }), res)

    expect(res.view).toBe('users/profile')
    expect(res.data.profile).toMatchObject({ recordCount: 12, monthSpent: '300', monthEarned: '2,500', activeRecurring: 3, budgetPercent: 30, firstRecordDate: '1 Aug 2026', canChangePassword: true })
    expect(RecurringSchedule.countDocuments).toHaveBeenCalledWith({ userId: 'u1', status: 'active' })
  })

  test('still renders the basic details if the totals fail', async () => {
    Record.countDocuments.mockRejectedValue(new Error('db down'))
    const warn = jest.spyOn(console, 'warn').mockImplementation(() => {})
    const res = fakeRes()
    await userController.getUserProfile(fakeReq({ _id: 'u1', name: 'Parag', budget: 1000 }), res)
    warn.mockRestore()
    expect(res.data.profile.name).toBe('Parag')
    expect(res.data.error_msg).toBeDefined()
  })
})

describe('change password', () => {
  let stored
  beforeEach(async () => {
    stored = { password: await bcrypt.hash('oldpass', 4), save: jest.fn() }
    User.findOne.mockReturnValue({ exec: async () => stored })
  })

  test('Google users are sent back to the profile', () => {
    const req = fakeReq({ _id: 'u1', googleId: 'g' })
    const res = fakeRes()
    userController.getPasswordPage(req, res)
    expect(res.redirectedTo).toBe('/users/profile')
    expect(req.flashed.warning_msg).toMatch(/Google or Facebook/)
  })

  test('changes the password when the current one is right', async () => {
    const req = fakeReq({ _id: 'u1' }, { currentPassword: 'oldpass', newPassword: 'newpass1', confirmPassword: 'newpass1' })
    const res = fakeRes()
    await userController.putPassword(req, res)
    expect(res.redirectedTo).toBe('/users/profile')
    expect(stored.save).toHaveBeenCalled()
    expect(await bcrypt.compare('newpass1', stored.password)).toBe(true)
    expect(req.flashed.success_msg).toBe('Your password has been changed.')
  })

  test('refuses a wrong current password', async () => {
    const res = fakeRes()
    await userController.putPassword(fakeReq({ _id: 'u1' }, { currentPassword: 'nope', newPassword: 'newpass1', confirmPassword: 'newpass1' }), res)
    expect(res.statusCode).toBe(422)
    expect(res.data.errors[0].message).toBe('Your current password is not correct.')
    expect(stored.save).not.toHaveBeenCalled()
  })

  test('Facebook users cannot post a change', async () => {
    const res = fakeRes()
    await userController.putPassword(fakeReq({ _id: 'u1', facebookId: 'f' }, { currentPassword: 'oldpass', newPassword: 'newpass1', confirmPassword: 'newpass1' }), res)
    expect(res.redirectedTo).toBe('/users/profile')
    expect(stored.save).not.toHaveBeenCalled()
  })
})
