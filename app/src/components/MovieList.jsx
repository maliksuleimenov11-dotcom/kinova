import MovieCard from './MovieCard'

// Показывает список карточек или пояснение для пустого раздела.
export default function MovieList({ movies = [], emptyText, headingLevel, showPremiere, renderActions }) {
  if (movies.length === 0) {
    return <p className="mt-4 text-body text-on-surface-variant">{emptyText}</p>
  }

  return (
    <ul className="mt-6 grid gap-6 md:grid-cols-2 lg:grid-cols-3">
      {movies.map((movie) => (
        <li key={movie.id}>
          <MovieCard movie={movie} headingLevel={headingLevel} showPremiere={showPremiere}>
            {renderActions?.(movie)}
          </MovieCard>
        </li>
      ))}
    </ul>
  )
}
