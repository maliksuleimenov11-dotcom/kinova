import { Card, CardContent } from './ui/card'

// Показывает постер, название, год и рейтинг фильма.
export default function MovieCard({ movie, headingLevel: Heading = 'h3' }) {
  const { title, year, rating, poster } = movie
  const displayTitle = title?.trim() || 'Название неизвестно'

  return (
    <Card className="h-full rounded-md3-lg bg-surface-container text-on-surface shadow-level-1">
      {poster ? (
        <img src={poster} alt={`Постер фильма «${displayTitle}»`} loading="lazy" className="aspect-[2/3] w-full object-cover" />
      ) : (
        <p className="grid aspect-[2/3] place-items-center bg-surface-container-high text-label text-on-surface-variant">Постера нет</p>
      )}
      <CardContent className="grid gap-2">
        <Heading className="text-title font-semibold wrap-anywhere">{displayTitle}</Heading>
        <p className="text-body text-on-surface-variant">{Number.isInteger(year) ? `Год: ${year}` : 'Год не указан'}</p>
        <p className="text-label font-semibold text-primary-container">
          {Number.isFinite(rating) ? `Рейтинг API: ${rating} / 10` : 'Рейтинг API не указан'}
        </p>
      </CardContent>
    </Card>
  )
}
