import { useState } from 'react'

const inputClass = 'mt-2 block min-h-[44px] w-full rounded-md3-sm border border-outline bg-surface px-4 text-body focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus'
const errorClass = 'mt-2 mb-0 text-label text-error'

// Собирает данные фильма и передаёт их в App после проверки.
export default function MovieForm({ onAdd }) {
  const [title, setTitle] = useState('')
  const [year, setYear] = useState('')
  const [rating, setRating] = useState('')
  const [error, setError] = useState(null)

  // Проверяет поля, добавляет фильм и очищает форму.
  function handleSubmit(event) {
    event.preventDefault()
    const cleanTitle = title.trim()
    const movieYear = Number(year)
    const movieRating = rating === '' ? null : Number(rating)
    const { elements } = event.currentTarget
    let nextError = null

    if (cleanTitle === '') {
      nextError = { field: 'title', message: 'Введите название фильма.' }
    } else if (elements.year.validity.badInput || !Number.isInteger(movieYear) || movieYear <= 0) {
      nextError = { field: 'year', message: 'Введите год целым числом больше нуля.' }
    } else if (elements.rating.validity.badInput || (movieRating !== null &&
      (Number.isNaN(movieRating) || movieRating <= 0 || movieRating > 10))) {
      nextError = { field: 'rating', message: 'Введите рейтинг больше нуля и не выше 10.' }
    }

    setError(nextError)
    if (nextError) {
      elements.namedItem(nextError.field).focus()
      return
    }

    onAdd({ title: cleanTitle, year: movieYear, rating: movieRating })
    setTitle('')
    setYear('')
    setRating('')
  }

  return (
    <form className="mb-4 grid gap-4 rounded-md3-lg bg-surface-container p-6 shadow-level-1"
      aria-labelledby="movie-form-title" noValidate onSubmit={handleSubmit}>
      <h3 id="movie-form-title" className="m-0 text-title font-semibold">Добавить фильм</h3>
      <div>
        <label htmlFor="movie-title">Название</label>
        <input id="movie-title" name="title" type="text" required className={inputClass}
          value={title} onChange={(event) => setTitle(event.target.value)}
          aria-invalid={error?.field === 'title'}
          aria-describedby={error?.field === 'title' ? 'movie-title-error' : undefined} />
        {error?.field === 'title' && <p id="movie-title-error" className={errorClass} role="alert">{error.message}</p>}
      </div>
      <div>
        <label htmlFor="movie-year">Год</label>
        <input id="movie-year" name="year" type="number" min="1" required className={inputClass}
          value={year} onChange={(event) => setYear(event.target.value)}
          aria-invalid={error?.field === 'year'}
          aria-describedby={error?.field === 'year' ? 'movie-year-error' : undefined} />
        {error?.field === 'year' && <p id="movie-year-error" className={errorClass} role="alert">{error.message}</p>}
      </div>
      <div>
        <label htmlFor="movie-rating">Пример рейтинга (необязательно)</label>
        <input id="movie-rating" name="rating" type="number" max="10" step="any" className={inputClass}
          value={rating} onChange={(event) => setRating(event.target.value)}
          aria-invalid={error?.field === 'rating'}
          aria-describedby={error?.field === 'rating' ? 'movie-rating-error' : undefined} />
        {error?.field === 'rating' && <p id="movie-rating-error" className={errorClass} role="alert">{error.message}</p>}
      </div>
      <button type="submit"
        className="min-h-[44px] min-w-[44px] justify-self-start rounded-md3-sm bg-primary px-4 text-on-primary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus">
        Добавить фильм
      </button>
    </form>
  )
}
