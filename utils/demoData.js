// Sample records for the last four months (this month and the three before it),
// used by scripts/seedDemoData.js. Pure and deterministic, so it can be tested
// and re-run without creating different data each time.

// Each entry: day of the month, amount, and an optional merchant.
// Amounts vary a little month to month so the charts look realistic.
const MONTHLY_ITEMS = [
  { type: 'revenue', name: 'Salary', category: 'Revenue', day: 25, amounts: [2500, 2500, 2600, 2600] },
  { type: 'revenue', name: 'Freelance', category: 'Revenue', day: 14, amounts: [300, 0, 450, 200] },
  { type: 'expense', name: 'Rent', category: 'Home', day: 1, amounts: [950, 950, 950, 950], merchant: 'Landlord' },
  { type: 'expense', name: 'Electricity', category: 'Home', day: 8, amounts: [62, 70, 84, 95], merchant: 'Power Co' },
  { type: 'expense', name: 'Internet', category: 'Home', day: 12, amounts: [35, 35, 35, 35], merchant: 'FibreNet' },
  { type: 'expense', name: 'Groceries', category: 'Food', day: 3, amounts: [84, 91, 77, 88], merchant: 'FreshMart' },
  { type: 'expense', name: 'Groceries', category: 'Food', day: 17, amounts: [72, 66, 95, 81], merchant: 'FreshMart' },
  { type: 'expense', name: 'Lunch out', category: 'Food', day: 10, amounts: [18, 22, 15, 24], merchant: 'Noodle Bar' },
  { type: 'expense', name: 'Dinner out', category: 'Food', day: 21, amounts: [46, 38, 54, 61], merchant: 'Bistro 21' },
  { type: 'expense', name: 'Bus pass', category: 'Transportation', day: 2, amounts: [55, 55, 55, 55], merchant: 'City Transit' },
  { type: 'expense', name: 'Taxi', category: 'Transportation', day: 19, amounts: [24, 0, 31, 18] },
  { type: 'expense', name: 'Cinema', category: 'Entertainment', day: 15, amounts: [28, 0, 32, 0], merchant: 'Odeon' },
  { type: 'expense', name: 'Streaming', category: 'Entertainment', day: 5, amounts: [12, 12, 12, 12], merchant: 'StreamPlus' },
  { type: 'expense', name: 'Concert', category: 'Entertainment', day: 27, amounts: [0, 85, 0, 0] },
  { type: 'expense', name: 'Gym', category: 'Other', day: 6, amounts: [30, 30, 30, 30], merchant: 'FitHub' },
  { type: 'expense', name: 'Gift', category: 'Other', day: 23, amounts: [0, 40, 0, 65] }
]

const MONTHS = 4

// Returns plain record objects with a `category` name (not an id yet).
// `now` decides which months are used. Dates after `now` are left out,
// so this month only gets the entries that have already happened.
function buildDemoRecords(now = new Date()) {
  const records = []
  const year = now.getUTCFullYear()
  const month = now.getUTCMonth()

  for (let back = MONTHS - 1; back >= 0; back--) {
    const index = MONTHS - 1 - back // 0 = oldest month
    const first = new Date(Date.UTC(year, month - back, 1))
    const lastDay = new Date(Date.UTC(first.getUTCFullYear(), first.getUTCMonth() + 1, 0)).getUTCDate()

    MONTHLY_ITEMS.forEach(item => {
      const amount = item.amounts[index]
      if (!amount) return
      const date = new Date(Date.UTC(first.getUTCFullYear(), first.getUTCMonth(), Math.min(item.day, lastDay)))
      if (date > now) return
      const record = { type: item.type, name: item.name, category: item.category, amount, date }
      if (item.merchant) record.merchant = item.merchant
      records.push(record)
    })
  }
  return records
}

module.exports = { buildDemoRecords, MONTHS }
