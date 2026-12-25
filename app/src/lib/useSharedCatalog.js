import { useEffect, useRef, useState } from 'react'
import { sharedCatalogFileLimit } from './catalog-storage'

const messages = {
  INVALID_PASSWORD: 'Неверный пароль ведущего.',
  INVALID_INPUT: 'Проверьте данные фильма и повторите попытку.',
  UNAVAILABLE: 'Редактирование общего каталога пока недоступно.',
  DUPLICATE: 'Этот фильм уже есть в общем каталоге. Обновите страницу, чтобы увидеть изменения.',
  FILM_NOT_FOUND: 'Фильм уже удалён. Обновите страницу, чтобы увидеть изменения.',
  PAYLOAD_TOO_LARGE: 'Данные для общего каталога больше 4 МиБ. Выберите файл меньшего размера.',
}

// Готовит поля карточки для добавления или импорта в общий каталог.
function filmPayload(film, status) {
  return {
    id: film.id,
    title: film.title || film.nameRu || film.nameOriginal || null,
    status,
    year: film.year ?? null,
    poster: film.poster ?? null,
    rating: film.rating ?? null,
    personalRating: film.personalRating ?? null,
    review: film.review ?? '',
  }
}

// Загружает фильмы общего каталога через сервер сайта.
async function loadFilms(signal) {
  const response = await fetch('/api/catalog', { signal })
  if (!response.ok) throw new Error('Catalog request failed')
  const data = await response.json()
  if (!Array.isArray(data?.films)) throw new Error('Invalid catalog response')
  return data.films
}

// Хранит состояние общего каталога и временный доступ ведущего.
export function useSharedCatalog() {
  const [films, setFilms] = useState([])
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState(false)
  const [editing, setEditing] = useState(false)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [lastDeletion, setLastDeletion] = useState(null)
  const password = useRef('')
  const pending = useRef(false)

  useEffect(() => {
    const controller = new AbortController()
    loadFilms(controller.signal).then((entries) => {
      if (!controller.signal.aborted) {
        setFilms(entries)
        setLoading(false)
      }
    }).catch(() => {
      if (!controller.signal.aborted) {
        setLoadError(true)
        setLoading(false)
      }
    })
    return () => controller.abort()
  }, [])

  // Отправляет одну команду и возвращает результат подтверждённой записи.
  async function send(action, data, credential = password.current) {
    if (pending.current || !credential) return null
    pending.current = true
    setSaving(true)
    setError('')
    setNotice('')
    try {
      const body = JSON.stringify({ ...data, action, password: credential })
      if (new Blob([body]).size > sharedCatalogFileLimit) {
        setError(messages.PAYLOAD_TOO_LARGE)
        return null
      }
      const response = await fetch('/api/catalog', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body,
      })
      if (response.status === 413) {
        setError(messages.PAYLOAD_TOO_LARGE)
        return null
      }
      const result = await response.json()
      if (!response.ok) {
        setError(messages[result.error] || 'Не удалось сохранить изменения. Попробуйте ещё раз.')
        return null
      }
      if (action === 'unlock' && result?.unlocked === true) return result
      if (action === 'import' && Array.isArray(result?.addedIds)) return result
      if (action !== 'unlock' && action !== 'import' && result?.film) return result
      throw new Error('Invalid catalog response')
    } catch {
      setError('Не удалось связаться с сервером. Попробуйте ещё раз.')
      return null
    } finally {
      pending.current = false
      setSaving(false)
    }
  }

  // Открывает редактирование после проверки пароля на сервере.
  async function unlock(credential) {
    const result = await send('unlock', {}, credential)
    if (result?.unlocked !== true) return false
    password.current = credential
    setEditing(true)
    return true
  }

  // Закрывает режим редактирования и забывает пароль.
  function lock() {
    if (pending.current) return
    password.current = ''
    setEditing(false)
    setError('')
    setNotice('')
    setLastDeletion(null)
  }

  // Добавляет фильм в начало выбранного общего списка.
  async function add(film, status) {
    const result = await send('add', filmPayload(film, status))
    if (!result?.film) return false
    setFilms((entries) => [result.film, ...entries.filter(({ id }) => id !== film.id)])
    setNotice('Фильм добавлен в общий каталог.')
    return true
  }

  // Обновляет карточку данными, которые вернула база после переноса.
  async function move(film, status) {
    const result = await send('move', { id: film.id, status })
    if (!result?.film) return false
    setFilms((entries) => entries.map((entry) => entry.id === film.id ? result.film : entry))
    setNotice('Фильм перенесён в другой список.')
    return true
  }

  // Сохраняет только оценку и отзыв выбранного фильма.
  async function rate(film, personalRating, review) {
    const result = await send('rate', { id: film.id, personalRating, review })
    if (!result?.film) return false
    setFilms((entries) => entries.map((entry) => entry.id === film.id ? result.film : entry))
    setNotice('Оценка и отзыв сохранены.')
    return true
  }

  // Удаляет фильм, сохраняя его данные для отмены.
  async function remove(film) {
    const result = await send('remove', { id: film.id })
    if (!result?.film) return false
    setFilms((entries) => entries.filter(({ id }) => id !== film.id))
    setLastDeletion(result.film)
    setNotice('Фильм удалён из общего каталога.')
    return true
  }

  // Восстанавливает последний удалённый фильм без перезаписи чужой записи.
  async function undo() {
    if (!lastDeletion || !await add(lastDeletion, lastDeletion.status)) return false
    setLastDeletion(null)
    setNotice('Удаление отменено.')
    return true
  }

  // Добавляет только принятые сервером фильмы и возвращает их количество.
  async function importFilms(entries) {
    const candidates = entries.map((film) => filmPayload(film, film.status))
    const result = await send('import', { films: candidates })
    if (!Array.isArray(result?.addedIds)) return null

    const addedIds = new Set(result.addedIds)
    const added = candidates.filter(({ id }) => addedIds.has(id)).reverse()
    setFilms((current) => [...added, ...current.filter(({ id }) => !addedIds.has(id))])
    return added.length
  }

  return { films, loading, loadError, editing, saving, error, notice, lastDeletion, locked: !editing || loading || loadError,
    unlock, lock, add, move, rate, remove, undo, importFilms }
}
