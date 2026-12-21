const errors = {
  API_LIMIT: 'Лимит API исчерпан. Попробуйте позже.',
  RATE_LIMITED: 'Слишком много запросов. Подождите немного и попробуйте снова.',
  UNAVAILABLE: 'Сервис фильмов временно недоступен.',
  INVALID_QUERY: 'Введите название фильма длиной до 200 символов.',
  INVALID_SELECTION: 'Выберите доступную подборку и месяц заново.',
}

// Запрашивает фильмы через сервер «Киновы» и возвращает данные или понятное сообщение.
export async function fetchMovies(path, params) {
  const response = await fetch(`${path}?${new URLSearchParams(params)}`, {
    signal: AbortSignal.timeout(12000),
  })
  const data = await response.json().catch(() => null)

  if (!response.ok) {
    const code = response.status === 429 && data?.error !== 'API_LIMIT' ? 'RATE_LIMITED' : data?.error
    if (Object.hasOwn(errors, code)) {
      return { movies: [], message: errors[code] }
    }
    throw new Error('Movie request failed')
  }

  if (!Array.isArray(data?.films)) {
    throw new Error('Invalid movie response')
  }

  const movies = new Map()
  for (const film of data.films) {
    if (Number.isSafeInteger(film?.id) && film.id > 0 && !movies.has(film.id)) {
      movies.set(film.id, {
        ...film,
        title: film.nameRu?.trim() || film.nameOriginal?.trim(),
      })
    }
  }
  return { movies: [...movies.values()] }
}
