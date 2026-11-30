// Dashboard charts (Chart.js 3). Colours match public/stylesheets/theme.css.
;(function () {
  if (typeof Chart === 'undefined') return

  const COLORS = {
    ink: '#18212f',
    slate: '#5e6a78',
    rule: '#e3e5de',
    spend: '#c8463d',
    earn: '#1e7f5c',
    signal: '#2f5bd3'
  }
  // Category colours: distinct, readable on white, and not relying on hue alone
  // (the list next to the chart names every category with its amount).
  const SERIES = ['#2f5bd3', '#1e7f5c', '#b07a10', '#c8463d', '#7a5aa6', '#3b8ea5', '#5e6a78']

  const readList = (id, key) => {
    const el = document.getElementById(id)
    return el && el.dataset[key] ? el.dataset[key].split(',') : []
  }

  Chart.defaults.font.family = "'Manrope', system-ui, sans-serif"
  Chart.defaults.color = COLORS.slate

  const categoryAmount = readList('category-amount', 'category')
  const categoryName = readList('category-name', 'category')
  const budgetAmount = readList('budget-amount', 'budget')
  const month = readList('month', 'category')
  const amountByMonth = readList('month-amount', 'category')

  const money = value => '$' + Number(value).toLocaleString()

  // Expenses by category
  const categoryCanvas = document.getElementById('myChart')
  if (categoryCanvas) {
    new Chart(categoryCanvas, {
      type: 'doughnut',
      data: {
        labels: categoryName,
        datasets: [{
          data: categoryAmount,
          backgroundColor: SERIES,
          borderColor: '#ffffff',
          borderWidth: 2
        }]
      },
      options: {
        responsive: true,
        cutout: '68%',
        plugins: {
          legend: { display: false },
          tooltip: { callbacks: { label: c => `${c.label}: ${money(c.raw)}` } }
        }
      }
    })
  }

  // Budget used this month
  const budgetCanvas = document.getElementById('myBudget')
  if (budgetCanvas) {
    const spent = Number(budgetAmount[0]) || 0
    const remaining = Math.max(0, Number(budgetAmount[1]) || 0)
    new Chart(budgetCanvas, {
      type: 'doughnut',
      data: {
        labels: ['Spent', 'Left'],
        datasets: [{
          data: [spent, remaining],
          backgroundColor: [remaining > 0 ? COLORS.ink : COLORS.spend, COLORS.rule],
          borderColor: '#ffffff',
          borderWidth: 2
        }]
      },
      options: {
        responsive: true,
        cutout: '72%',
        plugins: {
          legend: { display: false },
          tooltip: { callbacks: { label: c => `${c.label}: ${money(c.raw)}` } }
        }
      }
    })
  }

  // Spending by month (oldest on the left)
  const monthCanvas = document.getElementById('myCategory')
  if (monthCanvas) {
    const pairs = month.map((label, i) => [label, Number(amountByMonth[i]) || 0]).reverse()
    new Chart(monthCanvas, {
      type: 'bar',
      data: {
        labels: pairs.map(p => p[0]),
        datasets: [{
          label: 'Spent',
          data: pairs.map(p => p[1]),
          backgroundColor: COLORS.signal,
          borderRadius: 6,
          maxBarThickness: 36
        }]
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: {
          legend: { display: false },
          tooltip: { callbacks: { label: c => money(c.raw) } }
        },
        scales: {
          x: { grid: { display: false }, ticks: { font: { size: 11 } } },
          y: {
            beginAtZero: true,
            grid: { color: COLORS.rule },
            border: { display: false },
            ticks: { font: { size: 11 }, callback: v => money(v) }
          }
        }
      }
    })
  }
})()
