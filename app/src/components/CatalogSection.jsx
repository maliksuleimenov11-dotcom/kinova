import { useLayoutEffect, useState } from 'react'
import { defaultCatalogFilters, filterCatalog } from '../lib/catalog-filters'
import { catalogLists } from '../lib/catalog-storage'
import { Button } from './ui/button'
import CatalogFiles from './CatalogFiles'
import CatalogFilters from './CatalogFilters'
import MovieList from './MovieList'

// Показывает каталог, счётчики списков и действия с сохранёнными фильмами.
export default function CatalogSection({ catalog, importActive, onImportActiveChange, onRate }) {
  const disabled = catalog.locked || catalog.saving || importActive
  const [focusTarget, setFocusTarget] = useState(null)
  const [filters, setFilters] = useState(defaultCatalogFilters)
  const filtered = Boolean(filters.query) || filters.from !== null || filters.to !== null || filters.rating !== null
  const lists = catalogLists.map((list) => {
    const films = catalog.films.filter(({ status }) => status === list.status).reverse()
    return { list, total: films.length, movies: filterCatalog(films, filters) }
  })

  useLayoutEffect(() => {
    if (focusTarget) {
      const target = document.getElementById(focusTarget.id) ?? document.getElementById('catalog-title')
      target?.focus()
    }
  }, [focusTarget])

  // После переноса ставит фокус на кнопку в новом списке.
  async function moveFilm(film, list) {
    const target = catalogLists.find(({ status }) => status === list.target)
    if (await catalog.move(film, target.status, target.title)) {
      setFocusTarget({ id: `catalog-move-${film.id}` })
    }
  }

  // После удаления переводит фокус на кнопку отмены.
  async function removeFilm(film) {
    if (await catalog.remove(film)) {
      setFocusTarget({ id: 'catalog-undo' })
    }
  }

  // После отмены возвращает фокус к восстановленному фильму.
  async function undoRemoval() {
    const id = catalog.lastDeletion.id
    if (await catalog.undo()) {
      setFocusTarget({ id: `catalog-remove-${id}` })
    }
  }

  return (
    <section aria-labelledby="catalog-title" className="border-t border-outline pt-8 pb-12">
      <h2 id="catalog-title" tabIndex={-1} className="text-title font-semibold focus-visible:outline-3 focus-visible:outline-offset-4 focus-visible:outline-focus">Мой каталог</h2>
      <p role="status" className="mt-4 text-body text-on-surface-variant empty:hidden">{catalog.notice}</p>
      {catalog.error && <p role="alert" className="mt-4 text-body text-error">{catalog.error}</p>}
      <CatalogFiles catalog={catalog} onImportActiveChange={onImportActiveChange} />
      <CatalogFilters filters={filters} onFiltersChange={setFilters} />
      <p role="status" className="sr-only">
        {lists.map(({ list, total, movies }) => `${list.title}: показано ${movies.length} из ${total}`).join('. ')}
      </p>
      {catalog.lastDeletion && (
        <Button id="catalog-undo" type="button" disabled={disabled} onClick={undoRemoval} className="mt-4">Отменить удаление</Button>
      )}
      {lists.map(({ list, total, movies }) => (
        <section key={list.status} aria-labelledby={`catalog-${list.status}-title`} className="mt-8">
          <h3 id={`catalog-${list.status}-title`} className="text-title font-semibold">
            {list.title} <span className="ml-2 text-label text-on-surface-variant">{filtered ? `Найдено: ${movies.length} из ${total}` : total}</span>
          </h3>
          <MovieList
            movies={movies}
            headingLevel="h4"
            emptyText={total > 0 ? 'По текущим условиям ничего не найдено. Измените поиск или сбросьте фильтры.' : 'В списке пока нет фильмов.'}
            renderActions={(film) => (
              <>
                <p className="text-label text-primary-container">Личная оценка: {film.personalRating === null ? 'не указана' : `${film.personalRating} / 10`}</p>
                {film.review && <p className="text-body whitespace-pre-wrap wrap-anywhere">Мой отзыв: {film.review}</p>}
                <Button id={`catalog-move-${film.id}`} type="button" disabled={disabled} onClick={() => moveFilm(film, list)}>{list.moveLabel}</Button>
                <Button type="button" disabled={disabled} onClick={(event) => onRate(film, event.currentTarget)}>Оценка и отзыв</Button>
                <Button id={`catalog-remove-${film.id}`} type="button" disabled={disabled} onClick={() => removeFilm(film)}>Удалить из каталога</Button>
              </>
            )}
          />
        </section>
      ))}
    </section>
  )
}
