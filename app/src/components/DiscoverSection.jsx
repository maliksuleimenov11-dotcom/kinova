import { useState } from 'react'
import { useMovieRequest } from '../lib/useMovieRequest'
import { Button } from './ui/button'
import { Label } from './ui/label'
import MovieList from './MovieList'

const messages = {
  initial: 'Выберите подборку и нажмите «Показать подборку».',
  loading: 'Загружаем подборку…',
  empty: 'В этой подборке пока нет фильмов. Выберите другую подборку или месяц.',
  failed: 'Не удалось загрузить подборку. Проверьте соединение и попробуйте снова.',
}
const monthFormat = new Intl.DateTimeFormat('ru', { month: 'long', year: 'numeric', timeZone: 'UTC' })

// Возвращает текущий и предыдущий месяцы по UTC+5, как сервер.
function getPremiereMonths() {
  const now = new Date(Date.now() + 5 * 60 * 60 * 1000)
  return [0, 1].map((offset) => {
    const date = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - offset, 1))
    return { value: date.toISOString().slice(0, 7), label: monthFormat.format(date) }
  })
}

// Показывает форму подборок и фильмы выбранной подборки.
export default function DiscoverSection({ renderActions }) {
  const [kind, setKind] = useState('popular')
  const [month, setMonth] = useState(() => getPremiereMonths()[0].value)
  const [months, setMonths] = useState(getPremiereMonths)
  const [selection, setSelection] = useState(null)
  const [selectionError, setSelectionError] = useState('')
  const { movies, message, busy, load } = useMovieRequest(messages, 60 * 60 * 1000)

  // Учитывает смену месяца, пока страница открыта.
  function updateMonths() {
    const availableMonths = getPremiereMonths()
    setMonths(availableMonths)
    if (availableMonths.some((item) => item.value === month)) return availableMonths

    setMonth(availableMonths[0].value)
    return availableMonths
  }

  // Обновляет форму при переключении вида подборки.
  function changeKind(event) {
    setKind(event.target.value)
    setSelectionError('')
    updateMonths()
  }

  // Запрашивает популярное или премьеры за выбранный месяц.
  function handleSubmit(event) {
    event.preventDefault()
    if (busy) return

    const params = { kind }
    const availableMonths = updateMonths()
    const selectedMonth = availableMonths.find((item) => item.value === month)
    if (kind === 'premieres' && !selectedMonth) {
      setSelectionError('Список месяцев обновился. Выберите месяц и нажмите кнопку снова.')
      return
    }
    if (kind === 'premieres') {
      params.month = selectedMonth.value
    }
    setSelectionError('')
    setSelection({ kind, title: kind === 'popular' ? 'Популярные сейчас' : `Премьеры в России: ${selectedMonth.label}` })
    void load('/api/search-discover', params)
  }

  return (
    <section aria-labelledby="discover-title" className="border-t border-outline pt-8 pb-12">
      <h2 id="discover-title" className="text-title font-semibold">Что посмотреть</h2>
      <p className="mt-4 text-label text-on-surface-variant">Данные Kinopoisk API Unofficial. Премьеры показываем по России, за текущий или предыдущий месяц по UTC+5.</p>
      <form className="mt-6 flex flex-wrap items-end gap-4" onSubmit={handleSubmit}>
        <div className="min-w-0 flex-[1_1_224px]">
          <Label htmlFor="discover-kind" className="mb-2 text-label">Подборка</Label>
          <select id="discover-kind" value={kind} onChange={changeKind}>
            <option value="popular">Популярные сейчас</option>
            <option value="premieres">Премьеры месяца</option>
          </select>
        </div>
        {kind === 'premieres' && (
          <div className="min-w-0 flex-[1_1_224px]">
            <Label htmlFor="discover-month" className="mb-2 text-label">Месяц премьер</Label>
            <select id="discover-month" value={month} onChange={(event) => {
              setMonth(event.target.value)
              setSelectionError('')
            }}>
              {months.map((item) => <option key={item.value} value={item.value}>{item.label}</option>)}
            </select>
          </div>
        )}
        <Button type="submit" disabled={busy}>Показать подборку</Button>
      </form>
      {selectionError && <p role="alert" className="mt-4 text-label text-error">{selectionError}</p>}
      {selection && <h3 className="mt-8 text-title font-semibold">{selection.title}</h3>}
      <p role="status" className="mt-4 text-body text-on-surface-variant">{message}</p>
      <div aria-busy={busy}>
        {movies.length > 0 && <MovieList movies={movies} headingLevel="h4" showPremiere={selection?.kind === 'premieres'} renderActions={renderActions} />}
      </div>
    </section>
  )
}
