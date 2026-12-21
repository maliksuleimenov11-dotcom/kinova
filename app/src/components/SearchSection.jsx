import { useState } from 'react'
import { useMovieRequest } from '../lib/useMovieRequest'
import { Button } from './ui/button'
import { Input } from './ui/input'
import { Label } from './ui/label'
import MovieList from './MovieList'

const messages = {
  initial: 'Введите название и нажмите «Найти».',
  loading: 'Ищем фильмы…',
  empty: 'Ничего не найдено. Попробуйте другое название.',
  failed: 'Не удалось выполнить поиск. Проверьте соединение и попробуйте снова.',
}

// Показывает форму поиска и её результаты.
export default function SearchSection({ renderActions }) {
  const [query, setQuery] = useState('')
  const [error, setError] = useState('')
  const { movies, message, busy, load } = useMovieRequest(messages)

  // Проверяет название и отправляет запрос только после отправки формы.
  function handleSubmit(event) {
    event.preventDefault()
    if (busy) return

    const title = query.trim()
    if (title.length === 0 || title.length > 200) {
      setError(title.length === 0 ? 'Введите название фильма.' : 'Название должно быть не длиннее 200 символов.')
      event.currentTarget.elements.namedItem('query').focus()
      return
    }
    setError('')
    void load('/api/search', { q: title })
  }

  // Обновляет название и снимает прежнюю ошибку ввода.
  function handleChange(event) {
    setQuery(event.target.value)
    setError('')
  }

  return (
    <>
      <section aria-labelledby="page-title" className="max-w-[740px] py-8 sm:py-16">
        <h1 id="page-title" className="mb-4 text-display-mobile font-bold tracking-tight sm:text-display">Что посмотрим?</h1>
        <p className="mb-8 text-body text-on-surface-variant">Найдите фильм для следующего вечера.</p>
        <form onSubmit={handleSubmit}>
          <Label htmlFor="query" className="mb-2 text-label">Название фильма</Label>
          <div className="flex gap-2">
            <Input id="query" name="query" type="search" value={query} onChange={handleChange} maxLength={200} placeholder="Например, Матрица" aria-invalid={Boolean(error)} aria-describedby={error ? 'query-error' : undefined} />
            <Button type="submit" disabled={busy}>Найти</Button>
          </div>
          {error && <p id="query-error" role="alert" className="mt-2 text-label text-error">{error}</p>}
        </form>
      </section>

      <section aria-labelledby="results-title" className="min-h-[280px] border-t border-outline py-8">
        <h2 id="results-title" className="text-title font-semibold">Результаты поиска</h2>
        <p role="status" className="mt-4 text-body text-on-surface-variant">{message}</p>
        <div aria-busy={busy}>
          {movies.length > 0 && <MovieList movies={movies} renderActions={renderActions} />}
        </div>
      </section>
    </>
  )
}
