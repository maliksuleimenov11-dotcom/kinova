import SearchSection from './components/SearchSection'
import DiscoverSection from './components/DiscoverSection'
import FeedbackSection from './components/FeedbackSection'
import MovieList from './components/MovieList'
import logo from '../../images/logo.jpg'

// Показывает разделы «Киновы» в порядке старой страницы.
export default function App() {
  return (
    <>
      <header className="mx-auto flex w-[calc(100%-32px)] max-w-[1040px] items-center border-b border-outline py-6 sm:w-[calc(100%-48px)] sm:py-8">
        <a href="./" className="inline-flex min-h-12 flex-col justify-center text-headline font-bold tracking-tight focus-visible:outline-3 focus-visible:outline-offset-4 focus-visible:outline-focus">
          кинóва
          <span className="text-label font-normal tracking-normal text-on-surface-variant">Личный каталог фильмов</span>
        </a>
      </header>

      <main className="mx-auto w-[calc(100%-32px)] max-w-[1040px] sm:w-[calc(100%-48px)]">
        <SearchSection />

        <DiscoverSection />

        <section aria-labelledby="catalog-title" className="border-t border-outline pt-8 pb-12">
          <h2 id="catalog-title" className="text-title font-semibold">Мой каталог</h2>
          <h3 className="mt-4 text-title font-semibold">Хочу посмотреть <span className="ml-2 text-label text-on-surface-variant">0</span></h3>
          <MovieList headingLevel="h4" emptyText="В списке пока нет фильмов." />
          <h3 className="mt-8 text-title font-semibold">Просмотрено <span className="ml-2 text-label text-on-surface-variant">0</span></h3>
          <MovieList headingLevel="h4" emptyText="В списке пока нет фильмов." />
        </section>

        <section aria-labelledby="about-title" className="flex flex-wrap items-center gap-8 border-t border-outline pt-8 pb-12">
          <div className="min-w-0 flex-[1_1_400px]">
            <h2 id="about-title" className="text-title font-semibold">О проекте</h2>
            <p className="my-4 text-body text-on-surface-variant">«Кинова» — личный каталог для тех, кто любит кино и хочет держать под рукой список фильмов на вечер, свои оценки и впечатления.</p>
            <a className="inline-flex min-h-12 min-w-12 items-center py-2 text-primary-container underline underline-offset-4 wrap-anywhere focus-visible:outline-3 focus-visible:outline-offset-4 focus-visible:outline-focus" href="https://github.com/maliksuleimenov11-dotcom/kinova" target="_blank" rel="noopener noreferrer">
              Репозиторий проекта на GitHub ↗
            </a>
          </div>
          <img className="h-auto w-60 max-w-full rounded-md3-md" src={logo} alt="Логотип «Кинова»: звезда, киноплёнка и название сайта" width="536" height="465" loading="lazy" />
        </section>

        <FeedbackSection />
      </main>

      <footer className="mx-auto flex w-[calc(100%-32px)] max-w-[1040px] flex-col justify-between gap-4 border-t border-outline py-6 text-label text-on-surface-variant sm:w-[calc(100%-48px)] sm:flex-row">
        Кинова <span>Место для ваших будущих кинооткрытий</span>
      </footer>
    </>
  )
}
