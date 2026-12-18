// Показывает название фильма, год и пример рейтинга.
export default function MovieCard({ title, year, rating }) {
  return (
    <article className="h-full rounded-md3-lg bg-surface-container p-6 shadow-level-1">
      <h3 className="m-0 text-title font-semibold">{title}</h3>
      <p className="mt-2 mb-0 text-body text-on-surface-variant">Год: {year}</p>
      <p className="mt-2 mb-0 text-label font-semibold text-primary-container">
        Пример рейтинга: {rating} / 10
      </p>
    </article>
  )
}
