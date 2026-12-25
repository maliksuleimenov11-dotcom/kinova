import { useEffect, useState } from 'react'
import { catalogLists } from '../lib/catalog-storage'
import MovieList from './MovieList'

// Загружает фильмы общего каталога через сервер сайта.
async function loadFilms(signal) {
  const response = await fetch('/api/catalog', { signal })
  if (!response.ok) throw new Error('Catalog request failed')
  const data = await response.json()
  if (!Array.isArray(data?.films)) throw new Error('Invalid catalog response')
  return data.films
}

// Показывает общие списки и состояние загрузки.
export default function SharedCatalogSection() {
  const [catalog, setCatalog] = useState({ films: [], loading: true, error: false })

  useEffect(() => {
    const controller = new AbortController()
    loadFilms(controller.signal).then((films) => {
      if (!controller.signal.aborted) setCatalog({ films, loading: false, error: false })
    }).catch(() => {
      if (!controller.signal.aborted) setCatalog({ films: [], loading: false, error: true })
    })
    return () => controller.abort()
  }, [])

  return (
    <section aria-labelledby="shared-catalog-title" className="border-t border-outline py-8">
      <h2 id="shared-catalog-title" className="text-title font-semibold">Общий каталог</h2>
      {catalog.loading && <p role="status" className="mt-4">Загружаем общий каталог…</p>}
      {catalog.error && <p role="alert" className="mt-4 text-error">Не удалось загрузить общий каталог. Обновите страницу, чтобы повторить попытку.</p>}
      {!catalog.loading && !catalog.error && catalogLists.map(({ status, title }) => (
        <section key={status} aria-labelledby={`shared-${status}-title`} className="mt-8">
          <h3 id={`shared-${status}-title`} className="text-title font-semibold">{title}</h3>
          <MovieList
            movies={catalog.films.filter((film) => film.status === status)}
            emptyText="В списке пока нет фильмов."
            headingLevel="h4"
            renderActions={(film) => (
              <>
                <p className="text-label text-primary-container">Личная оценка: {film.personalRating === null ? 'не указана' : `${film.personalRating} / 10`}</p>
                {film.review && <p className="text-body whitespace-pre-wrap wrap-anywhere">Отзыв: {film.review}</p>}
              </>
            )}
          />
        </section>
      ))}
    </section>
  )
}
