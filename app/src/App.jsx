import { useState } from 'react'
import MovieCard from './components/MovieCard.jsx'
import MovieForm from './components/MovieForm.jsx'
import './App.css'

const initialMovies = [
  { id: 'interstellar', title: 'Интерстеллар', year: 2014, rating: 8.7 },
  { id: 'inception', title: 'Начало', year: 2010, rating: 8.6 },
  { id: 'arrival', title: 'Прибытие', year: 2016, rating: 7.9 },
  { id: 'soprano', title: 'Сопрано', year: 2001, rating: 8.2 },
]

// Управляет списком учебных фильмов и его видимостью.
export default function App() {
  const [movies, setMovies] = useState(initialMovies)
  const [showCards, setShowCards] = useState(true)

  // Добавляет фильм и открывает список, если он был скрыт.
  function addMovie(movie) {
    const newMovie = { ...movie, id: crypto.randomUUID() }
    setMovies((previousMovies) => [...previousMovies, newMovie])
    setShowCards(true)
  }

  // Удаляет фильм из списка по его ID.
  function deleteMovie(movieId) {
    setMovies((previousMovies) => previousMovies.filter((movie) => movie.id !== movieId))
  }

  // Переключает видимость списка карточек.
  function toggleCards() {
    setShowCards((previousValue) => !previousValue)
  }

  return (
    <>
      <header className="mx-auto max-w-[1040px] px-4 pt-8 sm:px-6 sm:pt-16">
        <h1 className="m-0 text-display-mobile font-bold tracking-tight sm:text-display">
          Кинова на React
        </h1>
      </header>
      <main className="mx-auto max-w-[1040px] px-4 py-8 sm:px-6">
        <section aria-labelledby="movies-title">
          <h2 id="movies-title" className="mt-0 mb-4 text-headline font-semibold">
            Примеры фильмов
          </h2>
          <MovieForm onAdd={addMovie} />
          <p className="mt-0 mb-4 text-body" role="status">Всего фильмов: {movies.length}</p>
          <button
            type="button"
            className="mb-4 min-h-[44px] min-w-[44px] rounded-lg bg-primary px-4 text-on-primary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
            aria-expanded={showCards}
            onClick={toggleCards}
          >
            {showCards ? 'Скрыть фильмы' : 'Показать фильмы'}
          </button>
          {showCards && (
            <ul className="m-0 grid list-none gap-4 p-0 sm:grid-cols-2 lg:grid-cols-3">
              {movies.map((movie) => (
                <li key={movie.id}>
                  <MovieCard
                    id={movie.id}
                    title={movie.title}
                    year={movie.year}
                    rating={movie.rating}
                    onDelete={deleteMovie}
                  />
                </li>
              ))}
            </ul>
          )}
        </section>
      </main>
    </>
  )
}
