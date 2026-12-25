import { useId, useLayoutEffect, useRef, useState } from 'react'
import { catalogFileLimit, normalizeCatalogFilm, parseCatalog, sharedCatalogFileLimit } from '../lib/catalog-storage'
import { Button } from './ui/button'

// Скачивает копию всего каталога в формате JSON.
function downloadCatalog(films, shared) {
  const blob = new Blob([JSON.stringify({ version: 2, films }, null, 2)], { type: 'application/json;charset=utf-8' })
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  const date = new Date()
  const day = [date.getFullYear(), date.getMonth() + 1, date.getDate()]
    .map((part) => String(part).padStart(2, '0')).join('-')
  link.href = url
  link.download = shared ? `kinova-shared-catalog-${day}.json` : `kinova-catalog-${day}.json`
  link.hidden = true
  try {
    document.body.append(link)
    link.click()
  } finally {
    link.remove()
    setTimeout(() => URL.revokeObjectURL(url), 1000)
  }
}

// Показывает скачивание и импорт каталога с подтверждением.
export default function CatalogFiles({ catalog, onImportActiveChange, shared = false }) {
  const [reading, setReading] = useState(false)
  const [preview, setPreview] = useState(null)
  const [importStatus, setImportStatus] = useState('')
  const [exportStatus, setExportStatus] = useState('')
  const fileInput = useRef(null)
  const chooseButton = useRef(null)
  const previewTitle = useRef(null)
  const fieldId = useId()
  const hintId = `${fieldId}-hint`
  const previewId = `${fieldId}-preview`
  const fileLimit = shared ? sharedCatalogFileLimit : catalogFileLimit
  const limitMiB = fileLimit / (1024 * 1024)
  const disabled = catalog.locked || catalog.saving
  const visiblePreview = catalog.locked ? null : preview

  useLayoutEffect(() => {
    if (visiblePreview) previewTitle.current?.focus()
  }, [visiblePreview])

  // Передаёт каталог браузеру для скачивания.
  function exportCatalog() {
    try {
      const films = shared
        ? [...catalog.films].reverse().map((film) => normalizeCatalogFilm({ ...film, nameRu: film.title }))
        : catalog.films
      downloadCatalog(films, shared)
      setExportStatus('Файл передан браузеру для скачивания.')
    } catch {
      setExportStatus('Не удалось подготовить файл. Попробуйте ещё раз.')
    }
  }

  // Читает выбранный файл и показывает результат проверки до записи.
  async function readCatalog(event) {
    const input = event.currentTarget
    const file = input.files?.[0]
    input.value = ''
    if (!file || disabled || reading) return

    setPreview(null)
    if (file.size > fileLimit) {
      setImportStatus(`Файл больше ${limitMiB} МиБ. Выберите файл меньшего размера.`)
      onImportActiveChange(false)
      return
    }

    setReading(true)
    onImportActiveChange(true)
    setImportStatus('Проверяем файл…')
    try {
      let raw
      try {
        raw = await file.text()
      } catch {
        setImportStatus('Не удалось прочитать файл. Выберите его ещё раз.')
        onImportActiveChange(false)
        return
      }
      const { films, duplicates } = parseCatalog(raw)
      const existingIds = new Set(catalog.films.map(({ id }) => id))
      const existing = films.filter(({ id }) => existingIds.has(id)).length
      setPreview({ films, duplicates, existing, name: file.name })
      setImportStatus(films.length === existing ? 'Новых фильмов нет.' : 'Файл проверен. Каталог пока не изменён.')
    } catch {
      setImportStatus('Не удалось импортировать каталог. Файл повреждён или имеет неподдерживаемый формат.')
      onImportActiveChange(false)
    } finally {
      setReading(false)
    }
  }

  // Закрывает предпросмотр без записи.
  function cancelImport() {
    setPreview(null)
    setImportStatus('Импорт отменён. Каталог не изменён.')
    onImportActiveChange(false)
    chooseButton.current?.focus()
  }

  // Подтверждает импорт и возвращает фокус к каталогу.
  async function confirmImport() {
    if (disabled || !visiblePreview || visiblePreview.films.length === visiblePreview.existing) return
    const added = await catalog.importFilms(visiblePreview.films)
    if (added === null) return
    setImportStatus(`Добавлено фильмов: ${added}. Уже были в каталоге: ${visiblePreview.films.length - added}.`)
    setPreview(null)
    onImportActiveChange(false)
    document.getElementById(shared ? 'shared-catalog-title' : 'catalog-title')?.focus()
  }

  return (
    <div className="mt-6 grid gap-4">
      <div>
        <Button type="button" disabled={shared ? catalog.saving : disabled} onClick={exportCatalog}>{shared ? 'Скачать общий каталог' : 'Скачать каталог'}</Button>
        <p role="status" className="mt-2 text-label text-on-surface-variant empty:hidden">{exportStatus}</p>
      </div>
      {(!shared || catalog.editing) && <div>
        <Button ref={chooseButton} type="button" disabled={disabled || reading} aria-describedby={hintId} onClick={() => fileInput.current?.click()}>{shared ? 'Выбрать JSON для общего каталога' : 'Выбрать файл каталога'}</Button>
        <label htmlFor={fieldId} className="sr-only">Файл каталога</label>
        <input id={fieldId} ref={fileInput} type="file" accept=".json,application/json" hidden disabled={disabled || reading} onChange={readCatalog} />
        <p id={hintId} className="mt-2 text-label text-on-surface-variant">JSON до {limitMiB} МиБ. Перед записью покажем, какие изменения будут внесены.</p>
        <p role="status" className="mt-2 text-label text-on-surface-variant empty:hidden">{catalog.locked && (preview || reading) ? 'Импорт не выполнен. Перезагрузите страницу.' : importStatus}</p>
      </div>}
      {visiblePreview && (
        <section aria-labelledby={previewId} className="grid gap-4 rounded-md3-md border border-outline bg-surface-container p-4 wrap-anywhere">
          <h3 id={previewId} ref={previewTitle} tabIndex={-1} className="text-title font-semibold focus-visible:outline-3 focus-visible:outline-offset-4 focus-visible:outline-focus">Предварительная проверка файла</h3>
          <p>Файл: {visiblePreview.name}</p>
          <ul className="grid gap-2">
            <li>Уникальных фильмов: {visiblePreview.films.length}</li>
            <li>Добавится: {visiblePreview.films.length - visiblePreview.existing}</li>
            <li>Уже есть: {visiblePreview.existing}</li>
            <li>Повторов в файле пропущено: {visiblePreview.duplicates}</li>
          </ul>
          <div className="flex flex-wrap gap-2">
            <Button type="button" disabled={disabled || visiblePreview.films.length === visiblePreview.existing} onClick={confirmImport}>Добавить из файла</Button>
            <Button type="button" disabled={catalog.saving} onClick={cancelImport}>Отмена импорта</Button>
          </div>
        </section>
      )}
    </div>
  )
}
