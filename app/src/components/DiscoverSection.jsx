import { useState } from 'react'
import { Button } from './ui/button'
import { Label } from './ui/label'
import MovieList from './MovieList'

// Показывает поля выбора подборки и её начальное состояние.
export default function DiscoverSection() {
  const [kind, setKind] = useState('popular')
  const [month, setMonth] = useState('')

  return (
    <section aria-labelledby="discover-title" className="border-t border-outline pt-8 pb-12">
      <h2 id="discover-title" className="text-title font-semibold">Что посмотреть</h2>
      <form className="mt-6 flex flex-wrap items-end gap-4" onSubmit={(event) => {
        event.preventDefault()
      }}>
        <div className="min-w-0 flex-[1_1_224px]">
          <Label htmlFor="discover-kind" className="mb-2 text-label">Подборка</Label>
          <select id="discover-kind" value={kind} onChange={(event) => setKind(event.target.value)}>
            <option value="popular">Популярные сейчас</option>
            <option value="premieres">Премьеры месяца</option>
          </select>
        </div>
        {kind === 'premieres' && (
          <div className="min-w-0 flex-[1_1_224px]">
            <Label htmlFor="discover-month" className="mb-2 text-label">Месяц премьер</Label>
            <input id="discover-month" type="month" value={month} onChange={(event) => setMonth(event.target.value)} />
          </div>
        )}
        <Button type="submit" disabled>Показать подборку</Button>
      </form>
      <MovieList emptyText="Подборки появятся после подключения поиска." />
    </section>
  )
}
