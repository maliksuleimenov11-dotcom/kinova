import { useState } from 'react'
import { catalogSortLabels, defaultCatalogFilters } from '../lib/catalog-filters'
import { Button } from './ui/button'
import { Input } from './ui/input'
import { Label } from './ui/label'

const initialRange = { from: '', to: '' }
const ratingOptions = Array.from({ length: 10 }, (_, index) => index + 1)

// Ищет в каталоге и задаёт условия отбора и порядок карточек.
export default function CatalogFilters({ filters, onFiltersChange }) {
  const [query, setQuery] = useState('')
  const [range, setRange] = useState(initialRange)
  const [rating, setRating] = useState('')
  const [yearError, setYearError] = useState(null)

  // Применяет поиск по части названия.
  function search(event) {
    event.preventDefault()
    onFiltersChange((previous) => ({ ...previous, query: query.trim() }))
  }

  // Сбрасывает строку поиска, сохраняя остальные условия.
  function clearSearch(event) {
    setQuery('')
    onFiltersChange((previous) => ({ ...previous, query: '' }))
    event.currentTarget.form.elements.namedItem('catalog-query').focus()
  }

  // Проверяет годы и сохраняет прежние условия при ошибке.
  function applyFilters(form, ratingValue = rating) {
    const fields = [form.elements.namedItem('catalog-year-from'), form.elements.namedItem('catalog-year-to')]
    const values = fields.map(({ value }) => value === '' ? null : Number(value))
    const [from, to] = values
    const invalid = fields.map((field, index) => field.validity.badInput || (values[index] !== null
      && (!/^\d+$/.test(field.value) || !Number.isInteger(values[index]) || values[index] < 1 || values[index] > 9999)))

    if (invalid.some(Boolean)) {
      setYearError({ invalid, message: 'Укажите целый год от 1 до 9999 или оставьте поле пустым. Предыдущие условия сохранены.' })
      return
    }
    if (from !== null && to !== null && from > to) {
      setYearError({ invalid: [true, true], message: 'Год «от» не должен быть больше года «до». Предыдущие условия сохранены.' })
      return
    }
    setYearError(null)
    onFiltersChange((previous) => ({ ...previous, from, to, rating: ratingValue === '' ? null : Number(ratingValue) }))
  }

  // Применяет фильтры по Enter в поле года.
  function submitFilters(event) {
    event.preventDefault()
    applyFilters(event.currentTarget)
  }

  // Обновляет черновик года до выхода из поля.
  function changeYear(event) {
    const field = event.target.name === 'catalog-year-from' ? 'from' : 'to'
    const value = event.target.value
    setRange((previous) => ({ ...previous, [field]: value }))
  }

  // Обновляет минимальную оценку и применяет фильтры.
  function changeRating(event) {
    setRating(event.target.value)
    applyFilters(event.currentTarget.form, event.target.value)
  }

  // Возвращает свободный диапазон, любую оценку и исходную сортировку.
  function resetFilters() {
    setRange(initialRange)
    setRating('')
    setYearError(null)
    onFiltersChange((previous) => ({ ...defaultCatalogFilters, query: previous.query }))
  }

  return (
    <div className="mt-6 grid max-w-2xl gap-6">
      <form onSubmit={search}>
        <Label htmlFor="catalog-query" className="mb-2 text-label">Название в моём каталоге</Label>
        <div className="flex flex-wrap gap-2">
          <Input id="catalog-query" name="catalog-query" type="search" value={query} maxLength={200} onChange={(event) => setQuery(event.target.value)} />
          <Button type="submit">Найти в каталоге</Button>
          <Button type="button" onClick={clearSearch}>Сбросить поиск</Button>
        </div>
      </form>
      <form onSubmit={submitFilters} noValidate className="grid gap-4">
        <fieldset className="min-w-0">
          <legend className="mb-2 text-label font-semibold">Год выпуска</legend>
          <div className="grid grid-cols-2 gap-4">
            {['from', 'to'].map((field, index) => (
              <div key={field} className="min-w-0">
                <Label htmlFor={`catalog-year-${field}`} className="mb-2 text-label">{field === 'from' ? 'Год от' : 'Год до'}</Label>
                <Input id={`catalog-year-${field}`} name={`catalog-year-${field}`} type="number" min={1} max={9999} step={1} value={range[field]} onChange={changeYear} onBlur={(event) => applyFilters(event.currentTarget.form)} aria-invalid={Boolean(yearError?.invalid[index])} aria-describedby={yearError ? 'catalog-year-error' : undefined} />
              </div>
            ))}
          </div>
          {yearError && <p id="catalog-year-error" role="alert" className="mt-2 text-label text-error">{yearError.message}</p>}
        </fieldset>
        <div>
          <Label htmlFor="catalog-min-rating" className="mb-2 text-label">Минимальная личная оценка</Label>
          <select id="catalog-min-rating" value={rating} onChange={changeRating}>
            <option value="">Любая</option>
            {ratingOptions.map((value) => <option key={value} value={value}>{value}</option>)}
          </select>
        </div>
        <div>
          <Label htmlFor="catalog-sort" className="mb-2 text-label">Сортировка каталога</Label>
          <select id="catalog-sort" value={filters.sort} onChange={(event) => {
            const sort = event.target.value
            onFiltersChange((previous) => ({ ...previous, sort }))
          }}>
            {Object.entries(catalogSortLabels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
          </select>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button type="submit">Применить фильтры</Button>
          <Button type="button" onClick={resetFilters}>Сбросить фильтры</Button>
        </div>
      </form>
    </div>
  )
}
