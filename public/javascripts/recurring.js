// Recurring transactions screens (W1-W5).
// Talks to the JSON API at /api/recurring-schedules (see docs/recurring-transactions/B1-design.md).
;(function () {
  const API = '/api/recurring-schedules'
  const FIELDS = ['type', 'description', 'amount', 'categoryId', 'frequency', 'startDate', 'endDate']
  const STATUS_LABELS = {
    active: 'Active',
    paused: 'Paused',
    cancelled: 'Cancelled',
    completed: 'Finished'
  }
  const STATUS_BADGES = {
    active: 'badge-success',
    paused: 'badge-warning',
    cancelled: 'badge-secondary',
    completed: 'badge-light'
  }
  const FREQUENCY_LABELS = { daily: 'Daily', weekly: 'Weekly', monthly: 'Monthly' }

  async function api(path, options = {}) {
    const response = await fetch(API + path, {
      credentials: 'same-origin',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      ...options
    })
    if (response.status === 401) {
      window.location.href = '/users/login'
      throw new Error('Please login first!')
    }
    let body = {}
    try {
      body = await response.json()
    } catch (err) {
      body = {}
    }
    return { status: response.status, ok: response.ok, body }
  }

  function el(tag, attrs = {}, children = []) {
    const node = document.createElement(tag)
    Object.entries(attrs).forEach(([key, value]) => {
      if (key === 'text') node.textContent = value
      else if (key === 'className') node.className = value
      else node.setAttribute(key, value)
    })
    children.forEach(child => child && node.appendChild(child))
    return node
  }

  const formatAmount = amount =>
    new Intl.NumberFormat(undefined, { minimumFractionDigits: 0, maximumFractionDigits: 2 }).format(amount)

  // Dates come as YYYY-MM-DD calendar days; show them without time zone shifts
  function formatDay(day) {
    if (!day) return ''
    const [y, m, d] = day.split('-').map(Number)
    return new Date(Date.UTC(y, m - 1, d)).toLocaleDateString(undefined, {
      day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC'
    })
  }

  function showAlert(box, message) {
    box.textContent = message
    box.classList.remove('d-none')
  }

  function hideAlert(box) {
    box.textContent = ''
    box.classList.add('d-none')
  }

  // ---------- List page (W2, W4, W5) ----------

  function scheduleItem(schedule) {
    const label = STATUS_LABELS[schedule.status] || schedule.status
    const sign = schedule.type === 'expense' ? '-' : '+'
    const nextText =
      schedule.status === 'active' && schedule.nextRunDate
        ? `Next: ${formatDay(schedule.nextRunDate)}`
        : schedule.status === 'paused'
          ? 'Paused, no new entries until resumed'
          : schedule.status === 'completed'
            ? 'Finished, no dates left'
            : 'Cancelled, no new entries'

    const actions = el('div', { className: 'schedule-actions' })
    const addButton = (text, action, style) =>
      actions.appendChild(
        el('button', {
          type: 'button',
          className: `btn btn-sm ${style}`,
          'data-action': action,
          'data-id': schedule.id,
          'aria-label': `${text} ${schedule.description}`,
          text
        })
      )

    if (schedule.status !== 'cancelled') {
      actions.appendChild(
        el('a', {
          className: 'btn btn-sm btn-outline-primary',
          href: `/recurring/${schedule.id}/edit`,
          'aria-label': `Edit ${schedule.description}`,
          text: 'Edit'
        })
      )
    }
    if (schedule.status === 'active') addButton('Pause', 'pause', 'btn-outline-warning')
    if (schedule.status === 'paused') addButton('Resume', 'resume', 'btn-outline-success')
    if (schedule.status === 'active' || schedule.status === 'paused') {
      addButton('Cancel', 'cancel', 'btn-outline-danger')
    }

    return el('li', { className: `schedule schedule-${schedule.status}`, 'data-id': schedule.id }, [
      el('div', { className: 'd-flex flex-wrap justify-content-between align-items-start' }, [
        el('div', { className: 'mr-3' }, [
          el('div', { className: 'schedule-name', text: schedule.description }),
          el('div', { className: 'schedule-meta' }, [
            el('span', { className: `badge ${STATUS_BADGES[schedule.status] || 'badge-light'} mr-2`, text: label }),
            document.createTextNode(
              `${schedule.type === 'expense' ? 'Expense' : 'Revenue'} · ${FREQUENCY_LABELS[schedule.frequency] || schedule.frequency}` +
                (schedule.category && schedule.category.name ? ` · ${schedule.category.name}` : '')
            )
          ]),
          el('div', { className: 'schedule-meta schedule-next', text: nextText })
        ]),
        el('div', { className: 'text-right' }, [
          el('div', {
            className: `schedule-amount ${schedule.type === 'expense' ? 'text-danger' : 'text-success'}`,
            text: `${sign}$${formatAmount(schedule.amount)}`
          })
        ]),
        actions
      ])
    ])
  }

  function renderList(list, schedules) {
    list.innerHTML = ''
    schedules.forEach(schedule => list.appendChild(scheduleItem(schedule)))
    document.getElementById('recurring-empty').classList.toggle('d-none', schedules.length > 0)
  }

  async function initList(list) {
    const alertBox = document.getElementById('recurring-alert')
    const status = document.getElementById('recurring-status')
    const loading = document.getElementById('recurring-loading')
    let schedules = []

    try {
      const res = await api('')
      if (!res.ok) throw new Error(res.body.message || 'Could not load your schedules.')
      schedules = res.body.schedules
      renderList(list, schedules)
    } catch (err) {
      showAlert(alertBox, err.message || 'Could not load your schedules.')
    } finally {
      loading.classList.add('d-none')
    }

    list.addEventListener('click', async event => {
      const button = event.target.closest('button[data-action]')
      if (!button) return
      const { action, id } = button.dataset
      const schedule = schedules.find(s => s.id === id)
      if (
        action === 'cancel' &&
        !window.confirm(`Cancel "${schedule.description}"? No new entries will be created. This cannot be undone.`)
      ) {
        return
      }

      hideAlert(alertBox)
      button.disabled = true
      try {
        const res = await api(`/${id}/status`, { method: 'PATCH', body: JSON.stringify({ action }) })
        if (!res.ok) throw new Error(res.body.message || 'That did not work. Please try again.')
        schedules = schedules.map(s => (s.id === id ? res.body.schedule : s))
        renderList(list, schedules)
        status.textContent = `${res.body.schedule.description} is now ${STATUS_LABELS[res.body.schedule.status].toLowerCase()}.`
        // Keep keyboard focus on the same schedule after it is re-drawn
        const item = list.querySelector(`li[data-id="${id}"]`)
        const focusTarget = item && item.querySelector('button, a')
        if (focusTarget) focusTarget.focus()
      } catch (err) {
        button.disabled = false
        showAlert(alertBox, err.message)
      }
    })
  }

  // ---------- Form page (W1, W3) ----------

  function filterCategories(form, keepValue) {
    const type = form.querySelector('input[name="type"]:checked').value
    const select = form.elements.categoryId
    let firstMatch = null
    Array.from(select.options).forEach(option => {
      const fits = option.dataset.type === type
      option.hidden = !fits
      option.disabled = !fits
      if (fits && !firstMatch) firstMatch = option
    })
    const current = select.selectedOptions[0]
    if (!keepValue || !current || current.disabled) select.value = firstMatch ? firstMatch.value : ''
  }

  function clearErrors(form) {
    FIELDS.forEach(field => {
      const error = document.getElementById(`${field}-error`)
      if (error) {
        error.textContent = ''
        error.style.display = ''
      }
      form.querySelectorAll(`[name="${field}"]`).forEach(input => {
        input.classList.remove('is-invalid')
        input.removeAttribute('aria-invalid')
      })
    })
  }

  function showErrors(form, errors) {
    let first = null
    Object.entries(errors).forEach(([field, message]) => {
      const error = document.getElementById(`${field}-error`)
      const inputs = form.querySelectorAll(`[name="${field}"]`)
      if (error) {
        error.textContent = message
        error.style.display = 'block'
      }
      inputs.forEach(input => {
        input.classList.add('is-invalid')
        input.setAttribute('aria-invalid', 'true')
      })
      if (!first && inputs[0]) first = inputs[0]
    })
    if (first) first.focus()
  }

  // Checks in the browser before sending, the same rules as the server (NFR03)
  function checkForm(values) {
    const errors = {}
    if (!values.description.trim()) errors.description = 'Enter a description.'
    if (values.amount === '') errors.amount = 'Enter an amount.'
    else if (!(Number(values.amount) > 0)) errors.amount = 'Amount must be more than 0.'
    if (!values.categoryId) errors.categoryId = 'Choose a category.'
    if (!values.startDate) errors.startDate = 'Enter a start date.'
    if (values.startDate && values.endDate && values.endDate < values.startDate) {
      errors.endDate = 'End date must be on or after the start date.'
    }
    return errors
  }

  async function initForm(form) {
    const alertBox = document.getElementById('form-alert')
    const loading = document.getElementById('form-loading')
    const { mode, id } = form.dataset

    form.querySelectorAll('input[name="type"]').forEach(radio =>
      radio.addEventListener('change', () => filterCategories(form, false))
    )
    filterCategories(form, false)

    if (mode === 'edit') {
      try {
        const res = await api(`/${id}`)
        if (!res.ok) throw new Error(res.body.message || 'Could not load this schedule.')
        const s = res.body.schedule
        form.querySelector(`input[name="type"][value="${s.type}"]`).checked = true
        filterCategories(form, false)
        form.elements.description.value = s.description
        form.elements.amount.value = s.amount
        form.elements.categoryId.value = s.category.id
        form.elements.frequency.value = s.frequency
        form.elements.startDate.value = s.startDate
        form.elements.endDate.value = s.endDate || ''
        form.classList.remove('d-none')
        if (s.status === 'cancelled') {
          showAlert(alertBox, 'This schedule is cancelled and cannot be edited.')
          form.querySelectorAll('input, select, button').forEach(input => (input.disabled = true))
        }
      } catch (err) {
        showAlert(alertBox, err.message)
      } finally {
        loading.classList.add('d-none')
      }
    } else {
      // Default the start date to today in the user's own calendar
      const now = new Date()
      const pad = n => String(n).padStart(2, '0')
      form.elements.startDate.value = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`
    }

    form.addEventListener('submit', async event => {
      event.preventDefault()
      clearErrors(form)
      hideAlert(alertBox)

      const values = {}
      FIELDS.forEach(field => {
        values[field] =
          field === 'type' ? form.querySelector('input[name="type"]:checked').value : form.elements[field].value
      })

      const localErrors = checkForm(values)
      if (Object.keys(localErrors).length) {
        showAlert(alertBox, 'Please fix the errors below.')
        return showErrors(form, localErrors)
      }

      const submit = form.querySelector('button[type="submit"]')
      submit.disabled = true
      try {
        const res = await api(mode === 'edit' ? `/${id}` : '', {
          method: mode === 'edit' ? 'PUT' : 'POST',
          body: JSON.stringify(values)
        })
        if (res.status === 400) {
          showAlert(alertBox, res.body.message || 'Please fix the errors below.')
          showErrors(form, res.body.errors || {})
        } else if (!res.ok) {
          showAlert(alertBox, res.body.message || 'Something went wrong. Please try again.')
          alertBox.focus()
        } else {
          window.location.href = '/recurring'
          return
        }
      } catch (err) {
        showAlert(alertBox, 'Could not save. Check your connection and try again.')
        alertBox.focus()
      }
      submit.disabled = false
    })
  }

  document.addEventListener('DOMContentLoaded', () => {
    const list = document.getElementById('recurring-list')
    const form = document.getElementById('recurring-form')
    if (list) initList(list)
    if (form) initForm(form)
  })
})()
