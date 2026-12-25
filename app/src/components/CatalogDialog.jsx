import { useState } from 'react'
import { catalogLists, reviewLimit } from '../lib/catalog-storage'
import { Button } from './ui/button'
import { Dialog, DialogContent, DialogDescription, DialogTitle } from './ui/dialog'
import { Label } from './ui/label'

const ratings = Array.from({ length: 10 }, (_, index) => index + 1)

// Подтверждает добавление фильма или редактирует личную оценку и отзыв.
export default function CatalogDialog({ action, catalog, onClose, onRestoreFocus }) {
  const { film } = action
  const adding = action.type === 'add'
  const [status, setStatus] = useState(action.status)
  const [rating, setRating] = useState(film.personalRating === null || film.personalRating === undefined ? '' : String(film.personalRating))
  const [review, setReview] = useState(film.review ?? '')
  const [reviewError, setReviewError] = useState('')
  const reviewLength = Array.from(review.trim()).length

  // Сохраняет только подтверждённое действие с корректными полями.
  async function handleSubmit(event) {
    event.preventDefault()
    if (catalog.locked || catalog.saving) return

    if (!adding && reviewLength > reviewLimit) {
      setReviewError(`Отзыв должен быть не длиннее ${reviewLimit} символов.`)
      event.currentTarget.elements.namedItem('review').focus()
      return
    }

    const saved = adding
      ? await catalog.add(film, status, catalogLists.find((list) => list.status === status).title)
      : await catalog.rate(film, rating === '' ? null : Number(rating), review.trim())
    if (saved) onClose()
  }

  return (
    <Dialog open={action.open} onOpenChange={(open) => { if (!open && !catalog.saving) onClose() }}>
      <DialogContent showCloseButton={false} onCloseAutoFocus={onRestoreFocus} className="max-h-[calc(100dvh-2rem)] overflow-y-auto rounded-md3-lg border border-outline bg-surface-container text-on-surface shadow-level-3">
        <DialogTitle className="text-title">{adding ? (action.shared ? 'Добавить в общий каталог' : 'Добавить в каталог') : 'Оценка и отзыв'}</DialogTitle>
        <DialogDescription className="text-body text-on-surface-variant wrap-anywhere">
          {film.title || film.nameRu || film.nameOriginal || 'Название неизвестно'}
        </DialogDescription>
        <form className="grid min-w-0 gap-4" onSubmit={handleSubmit}>
          {adding ? (
            <div>
              <Label htmlFor="catalog-dialog-list" className="mb-2 text-label">Список</Label>
              <select id="catalog-dialog-list" value={status} onChange={(event) => setStatus(event.target.value)}>
                {catalogLists.map((list) => <option key={list.status} value={list.status}>{list.title}</option>)}
              </select>
            </div>
          ) : (
            <>
              <div>
                <Label htmlFor="catalog-dialog-rating" className="mb-2 text-label">Личная оценка</Label>
                <select id="catalog-dialog-rating" value={rating} onChange={(event) => setRating(event.target.value)}>
                  <option value="">Не указана</option>
                  {ratings.map((value) => <option key={value} value={value}>{value}</option>)}
                </select>
              </div>
              <div>
                <Label htmlFor="catalog-dialog-review" className="mb-2 text-label">Отзыв</Label>
                <textarea id="catalog-dialog-review" name="review" value={review} rows={4} className="resize-y" aria-invalid={Boolean(reviewError)} aria-describedby="catalog-review-count catalog-review-error" onChange={(event) => {
                  setReview(event.target.value)
                  setReviewError('')
                }} />
                <p id="catalog-review-count" className="mt-2 text-label text-on-surface-variant">{reviewLength} / {reviewLimit}</p>
                <p id="catalog-review-error" role="alert" className="text-label text-error empty:hidden">{reviewError}</p>
              </div>
            </>
          )}
          {catalog.error && <p role="alert" className="text-label text-error">{catalog.error}</p>}
          <div className="flex flex-wrap gap-2">
            <Button type="submit" disabled={catalog.locked || catalog.saving}>{adding ? 'Добавить' : 'Сохранить'}</Button>
            <Button type="button" disabled={catalog.saving} onClick={onClose}>Отмена</Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  )
}
