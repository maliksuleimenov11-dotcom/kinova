import { useState } from 'react'
import { Card, CardContent } from './ui/card'

// Показывает постер, название, год и рейтинг фильма.
export default function MovieCard({ movie, headingLevel: Heading = 'h3', showPremiere, children }) {
  const { title, nameRu, nameOriginal, year, rating, poster, premiereRu } = movie
  const [failedPoster, setFailedPoster] = useState(null)
  const displayTitle = title || nameRu || nameOriginal || 'Название неизвестно'

  return (
    <Card className="h-full rounded-md3-lg bg-surface-container text-on-surface shadow-level-1">
      {poster && poster !== failedPoster ? (
        <img src={poster} alt={`Постер фильма «${displayTitle}»`} loading="lazy" onError={() => setFailedPoster(poster)} className="aspect-[2/3] w-full object-cover" />
      ) : (
        <p className="grid aspect-[2/3] place-items-center bg-surface-container-high text-label text-on-surface-variant">Постера нет</p>
      )}
      <CardContent className="grid gap-2">
        <Heading className="text-title font-semibold wrap-anywhere">{displayTitle}</Heading>
        <p className="text-body text-on-surface-variant">{Number.isInteger(year) ? `Год: ${year}` : 'Год не указан'}</p>
        <p className="text-label font-semibold text-primary-container">
          {Number.isFinite(rating) ? `Рейтинг API: ${rating} / 10` : 'Рейтинг API не указан'}
        </p>
        {showPremiere && (
          <p className="text-label text-on-surface-variant">
            {premiereRu ? `Премьера в России: ${premiereRu.split('-').reverse().join('.')}` : 'Дата премьеры не указана'}
          </p>
        )}
        {children}
      </CardContent>
    </Card>
  )
}
