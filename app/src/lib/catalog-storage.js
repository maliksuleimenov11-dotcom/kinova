export const catalogKey = 'kinova.catalog'
export const catalogLock = 'kinova.catalog.write'
export const catalogLists = [
  { status: 'planned', title: 'Хочу посмотреть', moveLabel: 'Уже посмотрел', target: 'watched' },
  { status: 'watched', title: 'Просмотрено', moveLabel: 'Хочу пересмотреть', target: 'planned' },
]
export const reviewLimit = 500
export const catalogFileLimit = 5 * 1024 * 1024
export const sharedCatalogFileLimit = 4 * 1024 * 1024

// Очищает необязательный текст из записи каталога.
function readText(value) {
  if (value === null || value === undefined) return null
  if (typeof value !== 'string') throw new Error('Invalid text')
  return value.trim() || null
}

// Приводит фильм к формату, общему для старой страницы и React.
export function normalizeCatalogFilm(film) {
  if (!film || !Number.isSafeInteger(film.id) || film.id <= 0
    || !catalogLists.some(({ status }) => status === film.status)) throw new Error('Invalid film')

  const year = film.year ?? null
  const rating = film.rating ?? null
  const personalRating = film.personalRating ?? null
  const review = readText(film.review) ?? ''
  const poster = readText(film.poster)

  if (year !== null && !Number.isInteger(year)) throw new Error('Invalid year')
  if (rating !== null && (!Number.isFinite(rating) || rating < 0 || rating > 10)) throw new Error('Invalid rating')
  if (personalRating !== null && (!Number.isInteger(personalRating) || personalRating < 1 || personalRating > 10)) {
    throw new Error('Invalid personal rating')
  }
  if (Array.from(review).length > reviewLimit) throw new Error('Invalid review')

  const url = poster ? new URL(poster) : null
  if (url && (url.protocol !== 'https:' || url.username || url.password)) throw new Error('Invalid poster')

  return {
    id: film.id,
    nameRu: readText(film.nameRu),
    nameOriginal: readText(film.nameOriginal),
    year,
    rating,
    poster: url?.href ?? null,
    status: film.status,
    personalRating,
    review,
  }
}

// Проверяет формат каталога и сохраняет первую запись каждого фильма.
export function parseCatalog(raw) {
  const data = JSON.parse(raw.replace(/^\uFEFF/, ''))
  if (![1, 2].includes(data?.version) || !Array.isArray(data.films)) throw new Error('Invalid catalog')
  const films = new Map()
  for (const entry of data.films) {
    const film = normalizeCatalogFilm(data.version === 1 ? { ...entry, personalRating: null, review: '' } : entry)
    if (!films.has(film.id)) films.set(film.id, film)
  }
  return { films: [...films.values()], duplicates: data.films.length - films.size }
}

// Читает сохранённый каталог версий 1 и 2 без записи в хранилище.
export function restoreCatalog() {
  let raw
  try {
    raw = localStorage.getItem(catalogKey)
  } catch {
    return { films: [], raw: null, locked: true, error: 'Не удалось прочитать каталог. Проверьте доступ к хранилищу и перезагрузите страницу.' }
  }
  if (raw === null) return { films: [], raw, locked: false, error: '' }

  try {
    const { films, duplicates } = parseCatalog(raw)
    const error = duplicates > 0 ? 'Повторяющиеся фильмы объединены.' : ''
    return { films, raw, locked: false, error }
  } catch {
    return { films: [], raw, locked: true, error: 'Не удалось восстановить каталог. Сохранённые данные оставлены без изменений.' }
  }
}
