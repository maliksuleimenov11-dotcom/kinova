import { useRef, useState } from 'react'
import { catalogLists } from '../lib/catalog-storage'
import { Button } from './ui/button'
import { Input } from './ui/input'
import CatalogFiles from './CatalogFiles'
import MovieList from './MovieList'

// Показывает общие списки и действия ведущего.
export default function SharedCatalogSection({ catalog, importActive, onImportActiveChange, onRate }) {
  const [password, setPassword] = useState('')
  const passwordInput = useRef(null)
  const titleElement = useRef(null)
  const editingDisabled = catalog.saving || importActive

  // Проверяет пароль и очищает поле после входа.
  async function handleUnlock(event) {
    event.preventDefault()
    if (await catalog.unlock(password)) {
      setPassword('')
      titleElement.current?.focus()
    } else {
      passwordInput.current?.focus()
    }
  }

  // Закрывает режим ведущего и сохраняет видимый фокус.
  function handleLock() {
    catalog.lock()
    titleElement.current?.focus()
  }

  // Возвращает фокус к заголовку после изменения списка.
  async function applyChange(change) {
    if (await change()) titleElement.current?.focus()
  }

  return (
    <section aria-labelledby="shared-catalog-title" className="border-t border-outline py-8">
      <h2 ref={titleElement} id="shared-catalog-title" tabIndex={-1} className="text-title font-semibold focus-visible:outline-3 focus-visible:outline-offset-4 focus-visible:outline-focus">Общий каталог</h2>
      {catalog.loading && <p role="status" className="mt-4">Загружаем общий каталог…</p>}
      {catalog.loadError && <p role="alert" className="mt-4 text-error">Не удалось загрузить общий каталог. Обновите страницу, чтобы повторить попытку.</p>}
      {!catalog.loading && !catalog.loadError && (
        <>
          {catalog.editing ? (
            <div className="mt-4 flex flex-wrap items-center gap-4">
              <p className="text-body">Чтобы добавить фильм в общий каталог, найди его в поиске или подборке.</p>
              <Button type="button" disabled={editingDisabled} onClick={handleLock}>Закрыть редактирование</Button>
            </div>
          ) : (
            <form className="mt-4 grid max-w-sm gap-2" onSubmit={handleUnlock}>
              <label htmlFor="catalog-editor-password" className="text-label">Пароль ведущего</label>
              <Input ref={passwordInput} id="catalog-editor-password" type="password" autoComplete="current-password"
                className="h-11" aria-invalid={Boolean(catalog.error)} aria-describedby={catalog.error ? 'shared-catalog-error' : undefined}
                maxLength={256} required value={password} onChange={(event) => setPassword(event.target.value)} />
              <Button type="submit" disabled={catalog.saving} className="justify-self-start">Открыть редактирование</Button>
            </form>
          )}
          {catalog.error && <p id="shared-catalog-error" role="alert" className="mt-4 text-error">{catalog.error}</p>}
          <p role="status" className="mt-4 text-body empty:hidden">{catalog.notice}</p>
          <CatalogFiles catalog={catalog} onImportActiveChange={onImportActiveChange} shared />
          {catalog.editing && catalog.lastDeletion && (
            <Button type="button" disabled={editingDisabled} onClick={() => applyChange(catalog.undo)}>Отменить удаление</Button>
          )}
          {catalogLists.map(({ status, title, target, moveLabel }) => (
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
                    {catalog.editing && (
                      <div className="flex flex-wrap gap-2">
                        <Button type="button" disabled={editingDisabled} onClick={() => applyChange(() => catalog.move(film, target))}>{moveLabel}</Button>
                        <Button type="button" disabled={editingDisabled} onClick={(event) => onRate(film, event.currentTarget)}>Оценка и отзыв</Button>
                        <Button type="button" disabled={editingDisabled} onClick={() => applyChange(() => catalog.remove(film))}>Удалить из общего каталога</Button>
                      </div>
                    )}
                  </>
                )}
              />
            </section>
          ))}
        </>
      )}
    </section>
  )
}
