import { useRef, useState } from 'react'
import { fetchMovies } from './movie-search'

// Хранит состояние загрузки и результат одной формы.
export function useMovieRequest({ initial, loading, empty, failed }, cacheDuration = 0) {
  const [result, setResult] = useState({ movies: [], message: initial, busy: false })
  const pending = useRef(false)
  const cache = useRef(new Map())

  // Загружает фильмы после отправки формы и блокирует повторную отправку до ответа.
  async function load(path, params) {
    if (pending.current) return

    pending.current = true
    setResult({ movies: [], message: loading, busy: true })
    try {
      const url = `${path}?${new URLSearchParams(params)}`
      const now = Date.now()
      for (const [key, entry] of cache.current) {
        if (now - entry.loadedAt >= cacheDuration) cache.current.delete(key)
      }
      const cached = cache.current.get(url)
      const { movies, message } = cached ?? await fetchMovies(path, params)
      if (!cached && !message && cacheDuration > 0) {
        cache.current.set(url, { movies, loadedAt: Date.now() })
      }
      setResult({ movies, message: message ?? (movies.length ? `Найдено фильмов: ${movies.length}.` : empty), busy: false })
    } catch {
      setResult({ movies: [], message: failed, busy: false })
    } finally {
      pending.current = false
    }
  }

  return { ...result, load }
}
