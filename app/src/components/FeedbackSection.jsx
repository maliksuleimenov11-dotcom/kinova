import { useLayoutEffect, useRef, useState } from 'react'
import { formatPhone, getMessageRemaining, validateFeedbackField } from '../lib/feedback'
import { Button } from './ui/button'
import { Input } from './ui/input'
import { Label } from './ui/label'

const fields = [
  { id: 'name', label: 'Имя', type: 'text', autoComplete: 'name', required: true },
  { id: 'contact', label: 'E-mail', type: 'email', autoComplete: 'email', required: true },
  { id: 'phone', label: 'Номер телефона', type: 'tel', autoComplete: 'tel', inputMode: 'numeric' },
]
const emptyFeedback = { name: '', contact: '', phone: '', message: '' }

// Показывает форму обратной связи с локальной проверкой полей.
export default function FeedbackSection() {
  const [feedback, setFeedback] = useState(emptyFeedback)
  const [errors, setErrors] = useState({})
  const [status, setStatus] = useState('')
  const phoneSelection = useRef(null)
  const remaining = getMessageRemaining(feedback.message)

  useLayoutEffect(() => {
    const selection = phoneSelection.current
    if (selection) {
      selection.input.setSelectionRange(selection.cursor, selection.cursor)
      phoneSelection.current = null
    }
  }, [feedback])

  // Обновляет поле и повторно проверяет его, если ошибка уже показана.
  function updateField(event) {
    const input = event.currentTarget
    const field = input.name
    let value = input.value
    if (field === 'phone') {
      const { formatted, cursor } = formatPhone(value, input.selectionStart, event.nativeEvent.inputType)
      if (formatted !== value) phoneSelection.current = { input, cursor }
      value = formatted
    }
    setFeedback((previous) => ({ ...previous, [field]: value }))
    if (errors[field]) {
      setErrors((previous) => ({ ...previous, [field]: validateFeedbackField(field, value) }))
    }
    setStatus('')
  }

  // Проверяет все поля, ставит фокус на первую ошибку или очищает форму.
  function handleSubmit(event) {
    event.preventDefault()
    const nextErrors = Object.fromEntries(Object.entries(feedback).map(([field, value]) => [field, validateFeedbackField(field, value)]))
    setErrors(nextErrors)
    const firstInvalid = Object.keys(nextErrors).find((field) => nextErrors[field])
    if (firstInvalid) {
      setStatus('')
      event.currentTarget.elements.namedItem(firstInvalid)?.focus()
      return
    }
    setFeedback(emptyFeedback)
    setStatus('Спасибо! Данные формы прошли проверку.')
  }

  return (
    <section aria-labelledby="feedback-title" className="border-t border-outline pt-8 pb-12">
      <h2 id="feedback-title" className="text-title font-semibold">Обратная связь</h2>
      <p className="mt-4 text-body text-on-surface-variant">Данные формы проверяются только в браузере.</p>
      <form className="mt-6 grid max-w-xl gap-4" noValidate onSubmit={handleSubmit}>
        {fields.map(({ id, label, ...inputProps }) => (
          <div key={id}>
            <Label htmlFor={`feedback-${id}`} className="mb-2 text-label">{label}</Label>
            <Input {...inputProps} id={`feedback-${id}`} name={id} value={feedback[id]} onChange={updateField} aria-invalid={Boolean(errors[id])} aria-describedby={`feedback-${id}-error`} />
            <p id={`feedback-${id}-error`} className="text-label text-error not-empty:mt-2" aria-live="polite">{errors[id]}</p>
          </div>
        ))}
        <div>
          <Label htmlFor="feedback-message" className="mb-2 text-label">Сообщение</Label>
          <textarea id="feedback-message" name="message" required rows={4} value={feedback.message} onChange={updateField} aria-invalid={Boolean(errors.message)} aria-describedby="feedback-message-count feedback-message-error" className="resize-y" />
          <p id="feedback-message-count" data-over-limit={remaining < 0} className="mt-2 text-label text-on-surface-variant data-[over-limit=true]:text-error">
            {remaining < 0 ? `Превышение лимита: ${-remaining}` : `Осталось символов: ${remaining}`}
          </p>
          <p id="feedback-message-error" className="text-label text-error not-empty:mt-2" aria-live="polite">{errors.message}</p>
        </div>
        <Button type="submit" className="justify-self-start">Отправить</Button>
        <p role="status" className="text-body text-primary-container empty:hidden">{status}</p>
      </form>
    </section>
  )
}
