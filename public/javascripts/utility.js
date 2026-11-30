// Ask for confirmation before deleting
const checkDelete = () => {
  return window.confirm('Delete this record? This cannot be undone.')
}

// Show or hide the password (login and register pages only)
const togglePassword = document.querySelector('#togglePassword')
const password = document.querySelector('#password')

if (togglePassword && password) {
  togglePassword.addEventListener('click', function () {
    const show = password.getAttribute('type') === 'password'
    password.setAttribute('type', show ? 'text' : 'password')
    this.setAttribute('aria-pressed', String(show))
    this.setAttribute('aria-label', show ? 'Hide password' : 'Show password')
    const icon = this.querySelector('i') || this
    icon.classList.toggle('fa-eye')
    icon.classList.toggle('fa-eye-slash')
  })
}

// Show the chosen file name in the profile picture field
const fileInput = document.querySelector('.custom-file-input')
if (fileInput) {
  fileInput.addEventListener('change', function () {
    const label = this.nextElementSibling
    if (label && this.files.length) label.textContent = this.files[0].name
  })
}
