export const messageLimit = 100

// Форматирует номер как +7 и сохраняет позицию курсора среди цифр.
export function formatPhone(value, selectionStart, inputType) {
  const digits = value.replace(/[^0-9]/g, '')
  const hasCountryCode = value.trimStart().startsWith('+7') || /^7[0-9]{10}$/.test(digits)
  const localDigits = (hasCountryCode ? digits.slice(1) : digits).slice(0, 10)
  const groups = [localDigits.slice(0, 3), localDigits.slice(3, 6), localDigits.slice(6, 8), localDigits.slice(8)]
  const formatted = localDigits ? '+7 ' + groups.filter(Boolean).join(' ') : ''
  if (formatted === value) return { formatted, cursor: selectionStart }

  const digitsBeforeCursor = value.slice(0, selectionStart).replace(/[^0-9]/g, '').length
  let remaining = Math.max(0, digitsBeforeCursor - Number(hasCountryCode))
  let cursor = Math.min(3, formatted.length)
  while (cursor < formatted.length && remaining > 0) {
    if (formatted[cursor] !== ' ') remaining -= 1
    cursor += 1
  }
  if (inputType === 'deleteContentForward' && formatted[cursor] === ' ') cursor += 1
  return { formatted, cursor }
}

// Проверяет обязательное имя.
function validateName(value) {
  if (value === '') return 'Введите имя.'
  if (!/^[\p{L} '\u2019-]+$/u.test(value) || !/\p{L}/u.test(value)) {
    return 'Введите имя буквами. Допускаются пробелы, дефисы и апострофы.'
  }
  return ''
}

// Проверяет обязательный адрес электронной почты.
function validateEmail(value) {
  if (value === '') return 'Введите e-mail.'
  if (!/^[^\s@]+@[^\s@.]+(?:\.[^\s@.]+)+$/u.test(value)) return 'Введите e-mail в формате name@example.com.'
  return ''
}

// Проверяет номер телефона, если он указан.
function validatePhone(value) {
  if (value === '' || /^\+7 [0-9]{3} [0-9]{3} [0-9]{2} [0-9]{2}$/.test(value)) return ''
  return 'Введите номер телефона в формате +7 777 777 77 77.'
}

// Считает остаток символов без пробелов по краям сообщения.
export function getMessageRemaining(value) {
  return messageLimit - Array.from(value.trim()).length
}

// Проверяет обязательное сообщение и его длину.
function validateMessage(value) {
  if (value === '') return 'Введите сообщение.'
  if (getMessageRemaining(value) < 0) return 'Сообщение должно содержать не больше ' + messageLimit + ' символов.'
  return ''
}

const validators = { name: validateName, contact: validateEmail, phone: validatePhone, message: validateMessage }

// Проверяет поле после удаления пробелов по краям.
export function validateFeedbackField(field, value) {
  return validators[field](value.trim())
}
