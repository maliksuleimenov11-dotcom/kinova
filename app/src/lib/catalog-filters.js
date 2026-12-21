export const catalogSortLabels = {
  original: 'Исходный порядок',
  'title-asc': 'Название: А–Я',
  'title-desc': 'Название: Я–А',
  'year-asc': 'Год: сначала старые',
  'year-desc': 'Год: сначала новые',
  'rating-asc': 'Личная оценка: сначала низкие',
  'rating-desc': 'Личная оценка: сначала высокие',
}

export const defaultCatalogFilters = { query: '', from: null, to: null, rating: null, sort: 'original' }

const titleOrder = new Intl.Collator('ru', { sensitivity: 'accent' })

// Возвращает название в том же порядке, что и карточка фильма.
function getTitle(film) {
  return film.nameRu || film.nameOriginal || 'Название неизвестно'
}

// Проверяет, можно ли использовать число при фильтрации или сортировке.
function inRange(value, maximum) {
  return Number.isInteger(value) && value >= 1 && value <= maximum
}

// Сравнивает две карточки, оставляя фильмы без числа в конце списка.
function compareFilms(left, right, sort) {
  if (sort === 'original') return 0
  const direction = sort.endsWith('desc') ? -1 : 1
  if (sort.startsWith('title')) return direction * titleOrder.compare(getTitle(left), getTitle(right))

  const byYear = sort.startsWith('year')
  const leftValue = byYear ? left.year : left.personalRating
  const rightValue = byYear ? right.year : right.personalRating
  const maximum = byYear ? 9999 : 10
  const leftValid = inRange(leftValue, maximum)
  const rightValid = inRange(rightValue, maximum)
  if (leftValid !== rightValid) return leftValid ? -1 : 1
  return leftValid ? direction * (leftValue - rightValue) : 0
}

// Отбирает и сортирует фильмы для одного списка каталога.
export function filterCatalog(films, { query, from, to, rating, sort }) {
  const search = query.toLocaleLowerCase('ru')
  const hasYearFilter = from !== null || to !== null
  return films.filter((film) => {
    const matchesTitle = getTitle(film).toLocaleLowerCase('ru').includes(search)
    const matchesYear = !hasYearFilter || (inRange(film.year, 9999)
      && (from === null || film.year >= from) && (to === null || film.year <= to))
    const matchesRating = rating === null || (inRange(film.personalRating, 10) && film.personalRating >= rating)
    return matchesTitle && matchesYear && matchesRating
  }).sort((left, right) => compareFilms(left, right, sort))
}
