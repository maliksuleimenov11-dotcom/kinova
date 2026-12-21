import { catalogLists } from '../lib/catalog-storage'
import { Button } from './ui/button'

// Предлагает выбрать список или показывает, где фильм уже сохранён.
export default function CatalogAddActions({ film, catalog, importActive, onAdd }) {
  const saved = catalog.films.find(({ id }) => id === film.id)
  if (saved) {
    const list = catalogLists.find(({ status }) => status === saved.status)
    return <p className="text-label text-primary-container">В списке «{list.title}»</p>
  }
  return catalogLists.map(({ status, title }) => (
    <Button key={status} type="button" disabled={catalog.locked || catalog.saving || importActive} onClick={(event) => onAdd(film, status, event.currentTarget)}>
      {title}
    </Button>
  ))
}
