import { useState } from 'react'
import { Button } from './ui/button'
import { Input } from './ui/input'
import { Label } from './ui/label'

const fields = [
  { id: 'name', label: 'Имя', type: 'text', autoComplete: 'name' },
  { id: 'contact', label: 'E-mail', type: 'email', autoComplete: 'email' },
  { id: 'phone', label: 'Номер телефона', type: 'tel', autoComplete: 'tel' },
]

// Показывает поля формы обратной связи.
export default function FeedbackSection() {
  const [feedback, setFeedback] = useState({ name: '', contact: '', phone: '', message: '' })

  // Сохраняет введённый текст поля в состоянии формы.
  function updateField(field, value) {
    setFeedback((previousFeedback) => ({ ...previousFeedback, [field]: value }))
  }

  return (
    <section aria-labelledby="feedback-title" className="border-t border-outline pt-8 pb-12">
      <h2 id="feedback-title" className="text-title font-semibold">Обратная связь</h2>
      <p className="mt-4 text-body text-on-surface-variant">Отправка формы пока недоступна.</p>
      <form className="mt-6 grid max-w-xl gap-4" onSubmit={(event) => {
        event.preventDefault()
      }}>
        {fields.map(({ id, label, type, autoComplete }) => (
          <div key={id}>
            <Label htmlFor={`feedback-${id}`} className="mb-2 text-label">{label}</Label>
            <Input id={`feedback-${id}`} type={type} autoComplete={autoComplete} value={feedback[id]} onChange={(event) => updateField(id, event.target.value)} />
          </div>
        ))}
        <div>
          <Label htmlFor="feedback-message" className="mb-2 text-label">Сообщение</Label>
          <textarea id="feedback-message" rows={4} value={feedback.message} onChange={(event) => updateField('message', event.target.value)} className="resize-y" />
        </div>
        <Button type="submit" className="justify-self-start" disabled>Отправить</Button>
      </form>
    </section>
  )
}
