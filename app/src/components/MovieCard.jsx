// Показывает данные фильма и кнопку удаления.
export default function MovieCard({ id, title, year, rating, onDelete }) {
  // Передаёт ID фильма в App при нажатии кнопки.
  function handleDelete() {
    onDelete(id)
  }

  return (
    <article className="h-full rounded-md3-lg bg-surface-container p-6 shadow-level-1">
      <h3 className="m-0 wrap-anywhere text-title font-semibold">{title}</h3>
      <p className="mt-2 mb-0 text-body text-on-surface-variant">Год: {year}</p>
      <p className="mt-2 mb-0 text-label font-semibold text-primary-container">
        {rating === null ? 'Рейтинг не указан' : `Пример рейтинга: ${rating} / 10`}
      </p>
      <button
        type="button"
        className="mt-4 min-h-[44px] min-w-[44px] rounded-lg bg-primary px-4 text-on-primary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
        aria-label={`Удалить фильм «${title}»`}
        onClick={handleDelete}
      >
        Удалить
      </button>
    </article>
  )
}
