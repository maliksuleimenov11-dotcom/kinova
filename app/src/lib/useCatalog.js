import { useEffect, useRef, useState } from 'react'
import { catalogKey, catalogLock, normalizeCatalogFilm, restoreCatalog } from './catalog-storage'

const conflict = 'Каталог изменился в другой вкладке. Перезагрузите страницу. Данные не перезаписаны.'

// Хранит каталог и сохраняет изменения под общей со старой страницей блокировкой.
export function useCatalog() {
  const [catalog, setCatalog] = useState(restoreCatalog)
  const [lastDeletion, setLastDeletion] = useState(null)
  const [notice, setNotice] = useState('')
  const [saving, setSaving] = useState(false)
  const current = useRef(catalog)
  const pending = useRef(false)

  useEffect(() => {
    // Блокирует изменения, если другая вкладка обновила или очистила хранилище.
    function handleStorage(event) {
      if (current.current.locked || (event.key !== catalogKey && event.key !== null)) return
      let error = conflict
      try {
        if (event.storageArea !== localStorage || localStorage.getItem(catalogKey) === current.current.raw) return
      } catch {
        error = 'Не удалось проверить хранилище. Проверьте доступ и перезагрузите страницу.'
      }
      const next = { ...current.current, locked: true, error }
      current.current = next
      setCatalog(next)
      setLastDeletion(null)
      setNotice('')
    }

    window.addEventListener('storage', handleStorage)
    return () => window.removeEventListener('storage', handleStorage)
  }, [])

  // Записывает следующую версию только при совпадении сохранённых данных.
  async function save(update, message, deletion = null) {
    if (pending.current || current.current.locked) return false

    // Обновляет сообщение, оставляя сохранённую версию каталога прежней.
    function report(error, locked = false) {
      const next = { ...current.current, error, locked }
      current.current = next
      setCatalog(next)
      setNotice('')
      if (locked) setLastDeletion(null)
      return false
    }

    if (!navigator.locks?.request) {
      return report('Безопасное сохранение недоступно. Откройте сайт по HTTPS в современном браузере.')
    }

    pending.current = true
    setSaving(true)
    try {
      return await navigator.locks.request(catalogLock, { ifAvailable: true }, (lock) => {
        if (!lock) return report('Каталог сейчас сохраняется в другой вкладке. Повторите действие.')
        const snapshot = current.current
        if (snapshot.locked) return false
        try {
          if (localStorage.getItem(catalogKey) !== snapshot.raw) return report(conflict, true)
          const films = update(snapshot.films)
          if (films === snapshot.films) return false
          const raw = JSON.stringify({ version: 2, films })
          localStorage.setItem(catalogKey, raw)
          const next = { films, raw, locked: false, error: '' }
          current.current = next
          setCatalog(next)
          setLastDeletion(deletion === null ? null : { id: deletion, films: snapshot.films })
          setNotice(message)
          return true
        } catch {
          return report('Не удалось сохранить изменения. Проверьте доступ к хранилищу и попробуйте снова.')
        }
      })
    } catch {
      return report('Не удалось начать безопасное сохранение. Попробуйте снова.')
    } finally {
      pending.current = false
      setSaving(false)
    }
  }

  // Добавляет фильм, если такого ID в каталоге ещё нет.
  function add(film, status, listTitle) {
    return save(
      (films) => films.some(({ id }) => id === film.id) ? films : [...films, normalizeCatalogFilm({ ...film, status })],
      `Фильм добавлен в список «${listTitle}».`,
    )
  }

  // Меняет статус существующей записи и ставит её первой в новом списке.
  function move(film, status, listTitle) {
    return save(
      (films) => [...films.filter(({ id }) => id !== film.id), { ...film, status }],
      `Фильм перенесён в список «${listTitle}».`,
    )
  }

  // Сохраняет личную оценку и отзыв фильма.
  function rate(film, personalRating, review) {
    return save(
      (films) => films.map((entry) => entry.id === film.id ? normalizeCatalogFilm({ ...entry, personalRating, review }) : entry),
      'Оценка и отзыв сохранены.',
    )
  }

  // Удаляет фильм с возможностью отменить последнее удаление.
  function remove(film) {
    return save(
      (films) => films.filter(({ id }) => id !== film.id),
      `Фильм «${film.nameRu || film.nameOriginal || 'Без названия'}» удалён.`,
      film.id,
    )
  }

  // Возвращает каталог к состоянию перед удалением.
  function undo() {
    if (!lastDeletion) return false
    return save(() => lastDeletion.films, 'Удаление отменено.')
  }

  // Добавляет только новые фильмы под блокировкой записи каталога.
  async function importFilms(incoming) {
    let added = 0
    const saved = await save((films) => {
      const existing = new Set(films.map(({ id }) => id))
      const additions = incoming.filter(({ id }) => !existing.has(id))
      added = additions.length
      return added > 0 ? [...films, ...additions] : films
    }, '')
    return saved ? added : null
  }

  return { ...catalog, saving, notice, lastDeletion, add, move, rate, remove, undo, importFilms }
}
