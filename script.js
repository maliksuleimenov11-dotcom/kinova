"use strict";

// Показывает приветствие по местному времени и случайный совет о фильмах.
function showGreeting() {
  const hour = new Date().getHours();
  let greeting;

  if (hour < 12) {
    greeting = "Доброе утро";
  } else if (hour < 18) {
    greeting = "Добрый день";
  } else {
    greeting = "Добрый вечер";
  }

  const tips = [
    "Добавьте интересный фильм в список «Хочу посмотреть».",
    "Попробуйте фильм в новом для себя жанре.",
    "После просмотра запишите короткий отзыв.",
    "Поставьте фильму личную оценку, пока впечатления свежи.",
    "Выберите фильм для совместного просмотра с друзьями.",
  ];
  const tipIndex = Math.floor(Math.random() * tips.length);

  document.querySelector("#greeting").textContent = greeting;
  document.querySelector("#daily-tip").textContent = "Совет дня: " + tips[tipIndex];
}

showGreeting();

const form = document.querySelector("#search-form");
const input = document.querySelector("#query");
const button = form.querySelector("button");
const error = document.querySelector("#input-error");
const status = document.querySelector("#search-status");
const results = document.querySelector("#results");
const count = document.querySelector("#result-count");
let searching = false;
let catalog = new Map();
const storageKey = "kinova.catalog";
let catalogLocked = false;
let knownCatalogRaw = null;
let catalogWriteLockHeld = false;
let lastDeletion = null;
const deleteStatus = document.querySelector("#catalog-delete-status");
const undoPanel = document.querySelector("#catalog-undo-panel");
const undoButton = document.querySelector("#catalog-undo");
const storageStatus = document.querySelector("#storage-status");
const exportButton = document.querySelector("#catalog-export");
const exportStatus = document.querySelector("#catalog-export-status");
const importChoose = document.querySelector("#catalog-import-choose");
const importFile = document.querySelector("#catalog-import-file");
const importStatus = document.querySelector("#catalog-import-status");
const importPreview = document.querySelector("#catalog-import-preview");
const importConfirm = document.querySelector("#catalog-import-confirm");
let pendingImport = null;
let importReading = false;
let importSequence = 0;
const catalogLists = [
  { status: "planned", id: "watchlist", title: "Хочу посмотреть", action: "Уже посмотрел", target: "watched" },
  { status: "watched", id: "watched", title: "Просмотрено", action: "Хочу пересмотреть", target: "planned" },
];
const catalogStatus = document.querySelector("#catalog-status");
let searchFilms = [];
let ratingEditor = null;
const catalogSearchForm = document.querySelector("#catalog-search-form");
const catalogQueryInput = document.querySelector("#catalog-query");
const catalogSearchError = document.querySelector("#catalog-search-error");
const catalogSearchStatus = document.querySelector("#catalog-search-status");
let catalogQuery = "";
const catalogYearFrom = document.querySelector("#catalog-year-from");
const catalogYearTo = document.querySelector("#catalog-year-to");
const catalogYearError = document.querySelector("#catalog-year-error");
let catalogYears = { from: null, to: null };
const catalogMinRating = document.querySelector("#catalog-min-rating");
const catalogRatingError = document.querySelector("#catalog-rating-error");
let catalogMinimumRating = null;
const catalogSortInput = document.querySelector("#catalog-sort");
const catalogSortLabels = {
  original: "Исходный порядок",
  "title-asc": "Название: А–Я", "title-desc": "Название: Я–А",
  "year-asc": "Год: сначала старые", "year-desc": "Год: сначала новые",
  "rating-asc": "Личная оценка: сначала низкие", "rating-desc": "Личная оценка: сначала высокие",
};
let catalogSort = "original";
const catalogTitleOrder = new Intl.Collator("ru", { sensitivity: "accent" });

// Подборки загружаются по кнопке через свою серверную функцию.
const discoverForm = document.querySelector("#discover-form");
const discoverKind = document.querySelector("#discover-kind");
const discoverMonth = document.querySelector("#discover-month");
const discoverSubmit = document.querySelector("#discover-submit");
const discoverResults = document.querySelector("#discover-results");
const discoverStatus = document.querySelector("#discover-status");
const discoverResultsTitle = document.querySelector("#discover-results-title");
let discoveryLoading = false;
let discoveryMonthSignature = "";
let discoveryFilms = [];
let discoveryLoadedKind = "popular";

function appendCatalogActions(card, film, source) {
  if (catalog.has(film.id)) {
    const label = document.createElement("p");
    label.className = "film-status my-4 text-body text-primary-container wrap-anywhere focus-visible:outline-3 focus-visible:outline-solid focus-visible:outline-focus focus-visible:outline-offset-4";
    label.textContent = `В списке „${catalogLists.find((list) => list.status === catalog.get(film.id).status).title}“`;
    label.tabIndex = -1;
    card.append(label);
    return label;
  }
  if (Number.isSafeInteger(film.id) && film.id > 0) {
    for (const list of catalogLists) {
      const add = document.createElement("button");
      add.type = "button";
      add.className = "film-action box-border mt-4 min-h-14 min-w-12 w-full cursor-pointer rounded-md3-md border border-solid border-outline px-4 py-4 font-system text-body font-semibold whitespace-normal focus-visible:outline-3 focus-visible:outline-solid focus-visible:outline-focus focus-visible:outline-offset-4 disabled:cursor-wait disabled:bg-surface-container disabled:text-on-surface-variant bg-primary text-on-primary hover:bg-surface-container-high";
      add.textContent = list.title;
      add.disabled = catalogChangesBlocked();
      add.addEventListener("click", () => addToCatalog(film, list.status, source));
      card.append(add);
    }
  }
  return null;
}

function renderDiscovery(focusId) {
  let focusTarget;
  discoverResults.replaceChildren(...discoveryFilms.map((film) => {
    const card = createCard(film);
    if (discoveryLoadedKind === "premieres") {
      const date = document.createElement("p");
      date.className = "premiere-date my-4 text-label text-on-surface-variant wrap-anywhere";
      date.textContent = film.premiereRu ? `Премьера в России: ${film.premiereRu.split("-").reverse().join(".")}` : "Дата премьеры не указана";
      card.append(date);
    }
    const label = appendCatalogActions(card, film, "discover");
    if (film.id === focusId && !focusTarget) focusTarget = label;
    return card;
  }));
  focusTarget?.focus();
}

function getDiscoveryMonths(now = new Date()) {
  const shifted = new Date(now.getTime() + 5 * 60 * 60 * 1000);
  const year = shifted.getUTCFullYear();
  const month = shifted.getUTCMonth();
  const names = ["Январь", "Февраль", "Март", "Апрель", "Май", "Июнь", "Июль", "Август", "Сентябрь", "Октябрь", "Ноябрь", "Декабрь"];
  return [0, 1].map((offset) => {
    const index = month - offset;
    const actualYear = index < 0 ? year - 1 : year;
    const actualMonth = (index + 12) % 12;
    return { value: `${actualYear}-${String(actualMonth + 1).padStart(2, "0")}`, label: `${names[actualMonth]} ${actualYear}` };
  });
}

function refreshDiscoveryMonths() {
  const months = getDiscoveryMonths();
  const signature = months.map((month) => month.value).join(",");
  const previous = discoverMonth.value;
  const expired = Boolean(discoveryMonthSignature && previous && !months.some((month) => month.value === previous));
  if (signature !== discoveryMonthSignature) {
    discoverMonth.replaceChildren(...months.map((month) => {
      const option = document.createElement("option");
      option.value = month.value;
      option.textContent = month.label;
      return option;
    }));
    discoverMonth.value = months.some((month) => month.value === previous) ? previous : months[0].value;
    discoveryMonthSignature = signature;
  }
  return expired;
}

function updateDiscoveryFields() {
  refreshDiscoveryMonths();
  const showMonth = discoverKind.value === "premieres";
  document.querySelector("#discover-month-field").hidden = !showMonth;
  discoverMonth.disabled = !showMonth;
}

const discoveryCache = new Map();

async function loadDiscovery(kind, month) {
  const query = kind === "popular" ? "kind=popular" : `kind=premieres&month=${encodeURIComponent(month)}`;
  const now = Date.now();
  for (const [key, entry] of discoveryCache) if (now - entry.loadedAt >= 3600000) discoveryCache.delete(key);
  const entry = discoveryCache.get(query);
  if (entry) return { films: entry.films, cached: true };
  if (location.protocol === "file:") throw Object.assign(new Error("unavailable"), { code: "LOCAL_SERVER" });
  const response = await fetch(`/api/search-discover?${query}`, { signal: AbortSignal.timeout(12000) });
  let data;
  try { data = await response.json(); }
  catch (error) { if (response.status !== 429) throw error; }
  if (response.status === 429 && data?.error !== "API_LIMIT") throw Object.assign(new Error("rate limited"), { code: "RATE_LIMITED" });
  if (!response.ok) throw Object.assign(new Error("request failed"), { code: data?.error });
  if (!Array.isArray(data?.films)) throw new Error("Invalid discovery response");
  const films = data.films.slice(0, 20);
  discoveryCache.set(query, { films, loadedAt: Date.now() });
  return { films, cached: false };
}

discoverKind.addEventListener("change", updateDiscoveryFields);
discoverMonth.addEventListener("change", () => { refreshDiscoveryMonths(); });
updateDiscoveryFields();

discoverForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  if (discoveryLoading) return;
  const kind = discoverKind.value;
  if (!["popular", "premieres"].includes(kind)) {
    discoverStatus.textContent = "Выберите доступную подборку";
    return;
  }
  const expired = refreshDiscoveryMonths();
  if (kind === "premieres" && expired) {
    discoverStatus.textContent = "Список месяцев обновился. Выберите месяц и нажмите кнопку снова";
    return;
  }
  const month = discoverMonth.value;
  const selectedMonth = getDiscoveryMonths().find((item) => item.value === month);
  if (kind === "premieres" && !selectedMonth) {
    discoverStatus.textContent = "Выберите текущий или предыдущий месяц";
    return;
  }
  const title = kind === "popular" ? "Популярные сейчас" : `Премьеры в России: ${selectedMonth.label}`;
  discoveryLoading = true;
  discoverSubmit.disabled = true;
  discoverResults.setAttribute("aria-busy", "true");
  discoverResults.replaceChildren();
  discoveryFilms = [];
  discoverResultsTitle.textContent = title;
  discoverStatus.textContent = "Загружаем подборку…";
  try {
    const { films, cached } = await loadDiscovery(kind, month);
    const shown = films.slice(0, 20);
    discoveryFilms = shown;
    discoveryLoadedKind = kind;
    renderDiscovery();
    discoverStatus.textContent = shown.length ? `Показано ${shown.length} фильмов.${cached ? " Уже загруженная подборка." : ""}` : "В этой подборке пока нет фильмов. Выберите другую подборку или месяц";
  } catch (error) {
    const messages = {
      API_LIMIT: "Лимит API исчерпан. Попробуйте позже",
      RATE_LIMITED: "Слишком много запросов. Подождите немного и попробуйте снова",
      UNAVAILABLE: "Подборки временно недоступны",
      INVALID_SELECTION: "Выберите доступную подборку и месяц заново",
      LOCAL_SERVER: "Откройте сайт через http://localhost:3000. Инструкция запуска — в README.",
    };
    discoverStatus.textContent = Object.hasOwn(messages, error.code) ? messages[error.code] : "Не удалось загрузить подборку. Проверьте соединение и попробуйте снова";
  } finally {
    discoveryLoading = false;
    discoverSubmit.disabled = false;
    discoverResults.setAttribute("aria-busy", "false");
  }
});

function catalogChangesBlocked() {
  return catalogLocked || importReading || pendingImport !== null;
}

function updateImportControls() {
  importChoose.disabled = catalogLocked || ratingEditor !== null || importReading;
  importConfirm.disabled = catalogLocked || importReading || !pendingImport || pendingImport.films.size === pendingImport.existing;
  document.querySelector("#catalog-import-hint").textContent = ratingEditor
    ? "Сначала сохраните или отмените редактирование фильма"
    : "JSON до 5 МиБ. Сначала покажем результат проверки; каталог не изменится.";
}

function refreshImportState() {
  updateImportControls();
  renderCatalog();
  renderSearch();
}

importChoose.addEventListener("click", () => {
  if (!importChoose.disabled) importFile.click();
});

importConfirm.addEventListener("click", () => withCatalogWrite(() => {
  if (catalogLocked || importReading || !pendingImport || ratingEditor) return;
  const preview = pendingImport;
  if (preview.films.size === preview.existing) return;
  if (!checkCatalogStorage()) return;
  const next = new Map(catalog);
  let added = 0;
  for (const [id, film] of preview.films) {
    if (!next.has(id)) {
      next.set(id, film);
      added++;
    }
  }
  // Запись синхронна: временно снимаем блокировку предварительного результата.
  pendingImport = null;
  if (!saveCatalog(next)) {
    if (!catalogLocked) {
      pendingImport = preview;
      refreshImportState();
    }
    return;
  }
  importSequence++;
  importFile.value = "";
  importPreview.hidden = true;
  catalogStatus.textContent = "";
  importStatus.textContent = `Добавлено фильмов: ${added}. Уже были в каталоге: ${preview.existing}`;
  refreshImportState();
  document.querySelector("#catalog-title").focus();
}));

document.querySelector("#catalog-import-cancel").addEventListener("click", () => {
  importSequence++;
  pendingImport = null;
  importReading = false;
  importFile.value = "";
  importPreview.hidden = true;
  importStatus.textContent = "Импорт отменён. Каталог не изменён.";
  refreshImportState();
  importChoose.focus();
});

importFile.addEventListener("change", async () => {
  const file = importFile.files?.[0];
  importFile.value = ""; // Повторный выбор того же файла должен вызвать change.
  if (!file || catalogLocked || ratingEditor || importReading) return;
  if (!checkCatalogStorage()) return;
  const sequence = ++importSequence;
  pendingImport = null;
  importPreview.hidden = true;
  if (file.size > 5 * 1024 * 1024) {
    importStatus.textContent = "Файл больше 5 МиБ. Выберите файл меньшего размера";
    refreshImportState();
    return;
  }
  importReading = true;
  importStatus.textContent = "Проверяем файл…";
  refreshImportState();
  let raw;
  try {
    raw = await file.text();
  } catch {
    if (sequence !== importSequence) return;
    importReading = false;
    importStatus.textContent = "Не удалось прочитать файл. Выберите его ещё раз";
    refreshImportState();
    return;
  }
  if (sequence !== importSequence) return;
  if (!checkCatalogStorage()) {
    importReading = false;
    importStatus.textContent = "Импорт не выполнен. Проверьте сообщение о хранилище.";
    refreshImportState();
    return;
  }
  try {
    const data = JSON.parse(raw.replace(/^\uFEFF/, ""));
    if (!data || ![1, 2].includes(data.version) || !Array.isArray(data.films)) throw new Error("Invalid import");
    const films = new Map();
    let duplicates = 0;
    for (const value of data.films) {
      const film = normalizeFilm(data.version === 1 && value ? { ...value, personalRating: null, review: "" } : value);
      if (films.has(film.id)) duplicates++;
      else films.set(film.id, film);
    }
    const existing = Array.from(films.keys()).filter((id) => catalog.has(id)).length;
    pendingImport = { films, existing, duplicates };
    document.querySelector("#catalog-import-name").textContent = `Файл: ${file.name}`;
    document.querySelector("#catalog-import-summary").textContent = `Уникальных фильмов: ${films.size}. Добавится: ${films.size - existing}. Уже есть: ${existing}. Повторов в файле пропущено: ${duplicates}.`;
    importStatus.textContent = films.size === existing ? "Новых фильмов нет" : "Файл проверен. Каталог пока не изменён.";
    importPreview.hidden = false;
  } catch {
    pendingImport = null;
    importStatus.textContent = "Не удалось импортировать каталог: файл повреждён или имеет неподдерживаемый формат. Ваш каталог не изменён";
  } finally {
    importReading = false;
    refreshImportState();
  }
  if (pendingImport) document.querySelector("#catalog-import-title").focus();
});

function compareCatalogFilms(left, right) {
  if (catalogSort === "original") return 0;
  const direction = catalogSort.endsWith("desc") ? -1 : 1;
  if (catalogSort.startsWith("title")) {
    return direction * catalogTitleOrder.compare(left.nameRu || left.nameOriginal || "Без названия", right.nameRu || right.nameOriginal || "Без названия");
  }
  const property = catalogSort.startsWith("year") ? "year" : "personalRating";
  const maximum = property === "year" ? 9999 : 10;
  const valid = (value) => Number.isInteger(value) && value >= 1 && value <= maximum;
  const leftValid = valid(left[property]);
  const rightValid = valid(right[property]);
  if (leftValid !== rightValid) return leftValid ? -1 : 1;
  return leftValid ? direction * (left[property] - right[property]) : 0;
}

function applyCatalogSearch() {
  const query = catalogQuery.toLocaleLowerCase("ru");
  const yearFilter = catalogYears.from !== null || catalogYears.to !== null;
  const results = [];
  for (const list of catalogLists) {
    const container = document.querySelector(`#${list.id}`);
    // Каждый раз начинаем с исходного порядка: равные значения не зависят от прошлой сортировки.
    const originalPositions = new Map(Array.from(catalog.keys()).reverse().map((id, index) => [id, index]));
    const cards = Array.from(container.children);
    cards.sort((left, right) => {
      const leftId = Number(left.dataset.filmId);
      const rightId = Number(right.dataset.filmId);
      return compareCatalogFilms(catalog.get(leftId), catalog.get(rightId))
        || originalPositions.get(leftId) - originalPositions.get(rightId);
    });
    if (cards.some((card, index) => card !== container.children[index])) container.replaceChildren(...cards);
    let visible = 0;
    for (const card of cards) {
      const film = catalog.get(Number(card.dataset.filmId));
      const title = film.nameRu || film.nameOriginal || "Без названия";
      const matchesYear = !yearFilter || (Number.isInteger(film.year) && film.year >= 1 && film.year <= 9999
        && (catalogYears.from === null || film.year >= catalogYears.from)
        && (catalogYears.to === null || film.year <= catalogYears.to));
      const matchesRating = catalogMinimumRating === null || (Number.isInteger(film.personalRating)
        && film.personalRating >= catalogMinimumRating && film.personalRating <= 10);
      card.hidden = !title.toLocaleLowerCase("ru").includes(query) || !matchesYear || !matchesRating;
      if (!card.hidden) visible++;
    }
    document.querySelector(`#${list.id}-count`).textContent = query || yearFilter || catalogMinimumRating !== null ? `Найдено: ${visible} из ${cards.length}` : String(cards.length);
    results.push(`${list.title}: найдено ${visible} из ${cards.length}`);
    const empty = document.querySelector(`#${list.id}-empty`);
    empty.hidden = visible > 0;
    empty.textContent = cards.length > 0
      ? "В этом списке нет фильмов по текущим условиям. Измените поиск или сбросьте фильтры"
      : "Пока нет фильмов. Добавьте фильм из поиска";
  }
  const conditions = [];
  if (catalogQuery) conditions.push(`Поиск в каталоге: «${catalogQuery}»`);
  if (yearFilter) conditions.push(`Годы: ${catalogYears.from ?? "без нижней границы"} — ${catalogYears.to ?? "без верхней границы"}`);
  if (catalogMinimumRating !== null) conditions.push(`Минимальная личная оценка: ${catalogMinimumRating}`);
  if (catalogSort !== "original") conditions.push(`Сортировка: ${catalogSortLabels[catalogSort]}`);
  catalogSearchStatus.textContent = `${conditions.join(". ") || "Показаны все сохранённые фильмы"}. ${results.join(". ")}.`;
}

function setCatalogFilters() {
  const fields = [catalogYearFrom, catalogYearTo];
  const values = fields.map((field) => field.value.trim());
  const invalid = values.map((value, index) => Boolean(fields[index].validity?.badInput)
    || (value !== "" && (!/^\d+$/.test(value) || Number(value) < 1 || Number(value) > 9999)));
  const reversed = !invalid.some(Boolean) && values.every((value) => value !== "") && Number(values[0]) > Number(values[1]);
  fields.forEach((field, index) => {
    if (invalid[index] || reversed) field.setAttribute("aria-invalid", "true");
    else field.removeAttribute("aria-invalid");
  });
  catalogYearError.textContent = invalid.some(Boolean)
    ? "Укажите целый год от 1 до 9999 или оставьте поле пустым. Предыдущие условия сохранены"
    : reversed ? "Год «от» не должен быть больше года «до». Предыдущие условия сохранены" : "";
  const ratingValue = catalogMinRating.value;
  const invalidRating = ratingValue !== "" && !/^(?:[1-9]|10)$/.test(ratingValue);
  catalogRatingError.textContent = invalidRating ? "Выберите «Любая» или целую личную оценку от 1 до 10. Предыдущие условия сохранены" : "";
  if (invalidRating) catalogMinRating.setAttribute("aria-invalid", "true");
  else catalogMinRating.removeAttribute("aria-invalid");
  if (invalid.some(Boolean) || reversed || invalidRating) return;
  catalogYears = { from: values[0] === "" ? null : Number(values[0]), to: values[1] === "" ? null : Number(values[1]) };
  catalogMinimumRating = ratingValue === "" ? null : Number(ratingValue);
  applyCatalogSearch();
}

catalogYearFrom.addEventListener("change", setCatalogFilters);
catalogYearTo.addEventListener("change", setCatalogFilters);
catalogMinRating.addEventListener("change", setCatalogFilters);
catalogSortInput.addEventListener("change", () => {
  if (!Object.hasOwn(catalogSortLabels, catalogSortInput.value)) {
    catalogSortInput.value = catalogSort;
    return;
  }
  catalogSort = catalogSortInput.value;
  applyCatalogSearch();
});

function setCatalogQuery(value) {
  const query = value.trim();
  if (query.length > 200) {
    catalogSearchError.textContent = "Название должно быть не длиннее 200 символов";
    catalogQueryInput.setAttribute("aria-invalid", "true");
    catalogQueryInput.focus();
    return;
  }
  catalogSearchError.textContent = "";
  catalogQueryInput.removeAttribute("aria-invalid");
  catalogQuery = query;
  applyCatalogSearch();
}

catalogSearchForm.addEventListener("submit", (event) => {
  event.preventDefault();
  setCatalogQuery(catalogQueryInput.value);
});
document.querySelector("#catalog-search-reset").addEventListener("click", () => {
  catalogQueryInput.value = "";
  setCatalogQuery("");
  catalogQueryInput.focus();
});
document.querySelector("#catalog-filters-reset").addEventListener("click", (event) => {
  catalogYearFrom.value = "";
  catalogYearTo.value = "";
  catalogMinRating.value = "";
  catalogSortInput.value = "original";
  catalogYears = { from: null, to: null };
  catalogMinimumRating = null;
  catalogSort = "original";
  for (const field of [catalogYearFrom, catalogYearTo, catalogMinRating]) field.removeAttribute("aria-invalid");
  catalogYearError.textContent = "";
  catalogRatingError.textContent = "";
  applyCatalogSearch();
  event.currentTarget.focus();
});

function normalizeFilm(film) {
  if (!film || !Number.isSafeInteger(film.id) || film.id <= 0
    || !["planned", "watched"].includes(film.status)) throw new Error("Invalid film");
  const text = (value) => {
    if (value == null) return null;
    if (typeof value !== "string") throw new Error("Invalid text");
    return value.trim() || null;
  };
  const year = film.year ?? null;
  const rating = film.rating ?? null;
  const personalRating = film.personalRating ?? null;
  const review = film.review ?? "";
  if (personalRating !== null && (!Number.isInteger(personalRating) || personalRating < 1 || personalRating > 10)) throw new Error("Invalid personal rating");
  if (typeof review !== "string" || Array.from(review.trim()).length > 500) throw new Error("Invalid review");
  if (year !== null && !Number.isInteger(year)) throw new Error("Invalid year");
  if (rating !== null && (typeof rating !== "number" || !Number.isFinite(rating) || rating < 0 || rating > 10)) throw new Error("Invalid rating");
  let poster = text(film.poster);
  if (poster !== null) {
    const url = new URL(poster);
    if (url.protocol !== "https:" || url.username || url.password) throw new Error("Invalid poster");
    poster = url.href;
  }
  return { id: film.id, nameRu: text(film.nameRu), nameOriginal: text(film.nameOriginal), year, rating, poster, status: film.status, personalRating, review: review.trim() };
}

function restoreCatalog() {
  let raw;
  try {
    raw = localStorage.getItem(storageKey);
    knownCatalogRaw = raw;
  } catch {
    catalogLocked = true;
    storageStatus.textContent = "Не удалось прочитать каталог. Проверьте доступ к хранилищу и перезагрузите страницу";
    return;
  }
  if (raw === null) return;
  try {
    const data = JSON.parse(raw);
    if (!data || ![1, 2].includes(data.version) || !Array.isArray(data.films)) throw new Error("Invalid catalog");
    const restored = new Map();
    let duplicates = false;
    for (const value of data.films) {
      const film = normalizeFilm(data.version === 1 && value ? { ...value, personalRating: null, review: "" } : value);
      if (restored.has(film.id)) duplicates = true;
      else restored.set(film.id, film);
    }
    catalog = restored;
    if (duplicates) storageStatus.textContent = "Повторяющиеся фильмы объединены";
  } catch {
    catalogLocked = true;
    storageStatus.textContent = "Не удалось восстановить каталог. Сохранённые данные оставлены без изменений";
  }
}

// Выполняет проверку, запись и обновление страницы под общей блокировкой вкладок.
async function withCatalogWrite(change) {
  if (catalogLocked) return;
  if (!globalThis.navigator?.locks?.request) {
    storageStatus.textContent = "Безопасное сохранение недоступно. Откройте сайт по HTTPS в современном браузере. Каталог не изменён.";
    return;
  }
  try {
    return await navigator.locks.request("kinova.catalog.write", { mode: "exclusive", ifAvailable: true }, (lock) => {
      if (!lock) {
        storageStatus.textContent = "Каталог сейчас сохраняется в другой вкладке. Повторите действие.";
        return;
      }
      catalogWriteLockHeld = true;
      try { return change(); }
      finally { catalogWriteLockHeld = false; }
    });
  } catch {
    storageStatus.textContent = "Не удалось начать безопасное сохранение. Проверьте доступ к хранилищу и попробуйте снова";
  }
}

// Сохраняет каталог только при совпадении версии и удержании блокировки вкладок.
function saveCatalog(next) {
  if (!catalogWriteLockHeld || catalogChangesBlocked() || !checkCatalogStorage()) return false;
  try {
    const serialized = JSON.stringify({ version: 2, films: Array.from(next.values()).map(normalizeFilm) });
    localStorage.setItem(storageKey, serialized);
    knownCatalogRaw = serialized;
  } catch {
    catalogStatus.textContent = "";
    storageStatus.textContent = "Не удалось сохранить изменения. Проверьте доступ к хранилищу браузера и попробуйте снова";
    return false;
  }
  catalog = next;
  lastDeletion = null;
  deleteStatus.textContent = "";
  renderUndo();
  storageStatus.textContent = "";
  return true;
}

function renderUndo() {
  if (catalogLocked) lastDeletion = null;
  undoPanel.hidden = lastDeletion === null;
  undoButton.disabled = catalogChangesBlocked() || lastDeletion === null;
}

// Проверяет актуальность каталога и останавливает устаревшую вкладку.
function checkCatalogStorage() {
  try {
    if (localStorage.getItem(storageKey) === knownCatalogRaw) return true;
  } catch {
    storageStatus.textContent = "Не удалось проверить хранилище. Проверьте доступ и попробуйте снова";
    return false;
  }
  catalogLocked = true;
  exportButton.disabled = true;
  if (pendingImport) importStatus.textContent = "Импорт не выполнен. Перезагрузите страницу.";
  pendingImport = null;
  importPreview.hidden = true;
  lastDeletion = null;
  catalogStatus.textContent = "";
  deleteStatus.textContent = "";
  storageStatus.textContent = "Каталог изменился в другой вкладке. Перезагрузите страницу. Данные не перезаписаны";
  refreshImportState();
  renderDiscovery();
  storageStatus.tabIndex = -1;
  storageStatus.focus();
  return false;
}

// Удаляет фильм и сохраняет возможность отмены.
function deleteFilm(id) {
  return withCatalogWrite(() => {
    if (catalogChangesBlocked() || ratingEditor?.id === id || !catalog.has(id)) return;
    const film = catalog.get(id);
    const before = new Map(catalog);
    const next = new Map(catalog);
    next.delete(id);
    if (!saveCatalog(next)) {
      if (!catalogLocked) deleteStatus.textContent = "Не удалось удалить фильм. Проверьте доступ к хранилищу и попробуйте снова";
      return;
    }
    lastDeletion = { id, before };
    renderCatalog();
    renderSearch();
    catalogStatus.textContent = "";
    deleteStatus.textContent = `Фильм „${film.nameRu || film.nameOriginal || "Без названия"}“ удалён`;
    undoButton.focus();
  });
}

undoButton.addEventListener("click", () => withCatalogWrite(() => {
  if (catalogChangesBlocked() || !lastDeletion) return;
  const deletion = lastDeletion;
  if (!saveCatalog(new Map(deletion.before))) {
    if (!catalogLocked) deleteStatus.textContent = "Не удалось отменить удаление. Проверьте доступ к хранилищу и попробуйте снова";
    return;
  }
  renderCatalog();
  renderSearch();
  catalogStatus.textContent = "";
  deleteStatus.textContent = "Удаление отменено";
  const film = catalog.get(deletion.id);
  const list = catalogLists.find((item) => item.status === film.status);
  const card = Array.from(document.querySelector(`#${list.id}`).children).find((item) => Number(item.dataset.filmId) === deletion.id);
  const remove = card && !card.hidden ? Array.from(card.children).find((item) => item.dataset?.action === "delete") : null;
  if (remove) remove.focus();
  else document.querySelector("#catalog-title").focus();
}));

function exportCatalog() {
  if (catalogLocked) return;
  let objectUrl;
  let link;
  try {
    // Экспортируем сохранённые записи, а не видимые карточки или черновик формы.
    const data = { version: 2, films: Array.from(catalog.values()).map(normalizeFilm) };
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: "application/json;charset=utf-8" });
    objectUrl = URL.createObjectURL(blob);
    const date = new Date();
    const day = [date.getFullYear(), String(date.getMonth() + 1).padStart(2, "0"), String(date.getDate()).padStart(2, "0")].join("-");
    link = document.createElement("a");
    link.href = objectUrl;
    link.download = `kinova-catalog-${day}.json`;
    link.hidden = true;
    document.body.append(link);
    link.click();
    exportStatus.textContent = "Файл подготовлен и передан браузеру для скачивания. Вы можете сохранить его или отменить скачивание.";
  } catch {
    exportStatus.textContent = "Не удалось подготовить файл. Попробуйте ещё раз";
  } finally {
    link?.remove();
    // Даём браузеру начать загрузку, затем освобождаем временный адрес файла.
    if (objectUrl) setTimeout(() => URL.revokeObjectURL(objectUrl), 1000);
  }
}

exportButton.addEventListener("click", exportCatalog);

function renderCatalog(focusId) {
  const editorFocus = ratingEditor?.form.contains?.(document.activeElement) ? document.activeElement : null;
  let focusTarget;
  for (const list of catalogLists) {
    const films = Array.from(catalog.values()).filter((film) => film.status === list.status).reverse();
    document.querySelector(`#${list.id}`).replaceChildren(...films.map((film) => {
      const card = createCard(film);
      const move = document.createElement("button");
      move.type = "button";
      move.className = "film-action box-border mt-4 min-h-14 min-w-12 w-full cursor-pointer rounded-md3-md border border-solid border-outline px-4 py-4 font-system text-body font-semibold whitespace-normal focus-visible:outline-3 focus-visible:outline-solid focus-visible:outline-focus focus-visible:outline-offset-4 disabled:cursor-wait disabled:bg-surface-container disabled:text-on-surface-variant bg-primary text-on-primary hover:bg-surface-container-high";
      move.textContent = list.action;
      move.disabled = catalogChangesBlocked() || ratingEditor?.id === film.id;
      move.addEventListener("click", () => moveFilm(film.id, list.target));
      card.append(move);
      const personal = document.createElement("p");
      personal.className = "film-status my-4 text-body text-primary-container wrap-anywhere";
      personal.textContent = film.personalRating == null ? "Моя оценка: не указана" : `Моя оценка: ${film.personalRating} из 10`;
      const edit = document.createElement("button");
      edit.type = "button";
      edit.className = "film-action box-border mt-4 min-h-14 min-w-12 w-full cursor-pointer rounded-md3-md border border-solid border-outline px-4 py-4 font-system text-body font-semibold whitespace-normal focus-visible:outline-3 focus-visible:outline-solid focus-visible:outline-focus focus-visible:outline-offset-4 disabled:cursor-wait disabled:bg-surface-container disabled:text-on-surface-variant bg-primary text-on-primary hover:bg-surface-container-high";
      edit.textContent = "Оценка и отзыв";
      edit.disabled = catalogChangesBlocked();
      edit.addEventListener("click", () => openRatingEditor(film.id));
      card.append(personal, edit);
      if (ratingEditor?.id === film.id) card.append(ratingEditor.form);
      if (film.review) {
        const review = document.createElement("p");
        review.className = "film-review my-4 text-body whitespace-pre-wrap text-on-surface wrap-anywhere";
        review.textContent = `Мой отзыв: ${film.review}`;
        card.append(review);
      }
      const remove = document.createElement("button");
      remove.type = "button";
      remove.className = "film-action film-remove box-border mt-4 min-h-14 min-w-12 w-full cursor-pointer rounded-md3-md border border-solid border-outline px-4 py-4 font-system text-body font-semibold whitespace-normal focus-visible:outline-3 focus-visible:outline-solid focus-visible:outline-focus focus-visible:outline-offset-4 disabled:cursor-wait disabled:bg-surface-container disabled:text-on-surface-variant bg-error-container text-error hover:bg-surface-container-high";
      remove.dataset.action = "delete";
      remove.textContent = "Удалить из каталога";
      remove.disabled = catalogChangesBlocked() || ratingEditor?.id === film.id;
      if (ratingEditor?.id === film.id) remove.title = "Сначала сохраните или отмените редактирование фильма";
      remove.addEventListener("click", () => deleteFilm(film.id));
      card.append(remove);
      if (film.id === focusId) focusTarget = move;
      return card;
    }));
    document.querySelector(`#${list.id}-count`).textContent = String(films.length);
    document.querySelector(`#${list.id}-empty`).hidden = films.length > 0;
  }
  applyCatalogSearch();
  updateImportControls();
  renderUndo();
  renderDiscovery();
  focusTarget?.focus();
  if (!focusTarget) editorFocus?.focus();
}

function closeRatingEditor(id) {
  ratingEditor = null;
  renderCatalog();
  const list = catalogLists.find((item) => item.status === catalog.get(id)?.status);
  if (!list) return;
  const cards = document.querySelector(`#${list.id}`).children;
  const card = Array.from(cards).find((card) => String(card.dataset.filmId) === String(id));
  if (card && !card.hidden) card.children[5].focus();
  else catalogQueryInput.focus();
}

function openRatingEditor(id) {
  if (catalogChangesBlocked() || !catalog.has(id)) return;
  if (ratingEditor?.id === id) {
    ratingEditor.select.focus();
    return;
  }
  const film = catalog.get(id);
  const editorForm = document.createElement("form");
  editorForm.className = "rating-form mt-4 rounded-md3-md border border-solid border-outline bg-surface-container p-4";
  editorForm.noValidate = true;
  const note = document.createElement("p");
  note.className = "demo-note my-4 text-label text-on-surface-variant";
  note.textContent = "Открытие формы другого фильма отменит несохранённый ввод.";
  const label = document.createElement("label");
  label.className = "mt-4 mb-2 block text-label text-on-surface";
  label.htmlFor = `personal-rating-${id}`;
  label.textContent = "Моя оценка";
  const select = document.createElement("select");
  select.className = "box-border block min-h-14 min-w-0 w-full rounded-md3-sm border border-solid border-outline bg-surface-container px-4 py-4 font-system text-body text-on-surface aria-[invalid=true]:border-error focus-visible:outline-3 focus-visible:outline-solid focus-visible:outline-focus focus-visible:outline-offset-4";
  select.id = label.htmlFor;
  for (let number = 0; number <= 10; number++) {
    const option = document.createElement("option");
    option.value = number ? String(number) : "";
    option.textContent = number ? String(number) : "Не указана";
    select.append(option);
  }
  select.value = film.personalRating == null ? "" : String(film.personalRating);
  const validation = document.createElement("p");
  validation.id = `rating-error-${id}`;
  validation.className = "error mt-2 mb-0 text-label text-error empty:hidden";
  validation.setAttribute("role", "alert");
  select.setAttribute("aria-describedby", validation.id);
  const reviewLabel = document.createElement("label");
  reviewLabel.className = "mt-4 mb-2 block text-label text-on-surface";
  reviewLabel.htmlFor = `review-${id}`;
  reviewLabel.textContent = "Отзыв";
  const reviewInput = document.createElement("textarea");
  reviewInput.className = "box-border block min-h-28 min-w-0 w-full rounded-md3-sm border border-solid border-outline bg-surface-container px-4 py-4 font-system text-body text-on-surface aria-[invalid=true]:border-error focus-visible:outline-3 focus-visible:outline-solid focus-visible:outline-focus focus-visible:outline-offset-4 resize-y";
  reviewInput.id = reviewLabel.htmlFor;
  reviewInput.rows = 5;
  reviewInput.value = film.review || "";
  const reviewCount = document.createElement("p");
  reviewCount.id = `review-count-${id}`;
  reviewCount.className = "demo-note my-4 text-label text-on-surface-variant";
  const reviewError = document.createElement("p");
  reviewError.id = `review-error-${id}`;
  reviewError.className = "error mt-2 mb-0 text-label text-error empty:hidden";
  reviewError.setAttribute("role", "alert");
  reviewInput.setAttribute("aria-describedby", `${reviewCount.id} ${reviewError.id}`);
  function updateReviewCount() {
    reviewCount.textContent = `${Array.from(reviewInput.value.trim()).length} / 500`;
    reviewError.textContent = "";
    reviewInput.removeAttribute("aria-invalid");
  }
  reviewInput.addEventListener("input", updateReviewCount);
  updateReviewCount();
  const save = document.createElement("button");
  save.className = "box-border mt-4 min-h-14 min-w-12 w-full cursor-pointer rounded-md3-md border border-solid border-outline px-4 py-4 font-system text-body font-semibold whitespace-normal focus-visible:outline-3 focus-visible:outline-solid focus-visible:outline-focus focus-visible:outline-offset-4 disabled:cursor-wait disabled:bg-surface-container disabled:text-on-surface-variant bg-primary text-on-primary hover:bg-surface-container-high";
  save.type = "submit";
  save.textContent = "Сохранить";
  const cancel = document.createElement("button");
  cancel.className = "box-border mt-4 min-h-14 min-w-12 w-full cursor-pointer rounded-md3-md border border-solid border-outline px-4 py-4 font-system text-body font-semibold whitespace-normal focus-visible:outline-3 focus-visible:outline-solid focus-visible:outline-focus focus-visible:outline-offset-4 disabled:cursor-wait disabled:bg-surface-container disabled:text-on-surface-variant bg-primary text-on-primary hover:bg-surface-container-high";
  cancel.type = "button";
  cancel.textContent = "Отмена";
  cancel.addEventListener("click", () => closeRatingEditor(id));
  editorForm.append(note, label, select, validation, reviewLabel, reviewInput, reviewCount, reviewError, save, cancel);
  editorForm.addEventListener("submit", (event) => {
    event.preventDefault();
    return withCatalogWrite(() => {
      if (catalogLocked || ratingEditor?.form !== editorForm) return;
      if (!/^(?:[1-9]|10)?$/.test(select.value)) {
        validation.textContent = "Выберите целую оценку от 1 до 10 или „Не указана“";
        select.setAttribute("aria-invalid", "true");
        select.focus();
        return;
      }
      validation.textContent = "";
      select.removeAttribute("aria-invalid");
      const review = reviewInput.value.trim();
      if (Array.from(review).length > 500) {
        reviewError.textContent = "Отзыв должен быть не длиннее 500 символов";
        reviewInput.setAttribute("aria-invalid", "true");
        reviewInput.focus();
        return;
      }
      reviewError.textContent = "";
      reviewInput.removeAttribute("aria-invalid");
      const next = new Map(catalog);
      next.set(id, { ...catalog.get(id), personalRating: select.value === "" ? null : Number(select.value), review });
      if (!saveCatalog(next)) return;
      closeRatingEditor(id);
      catalogStatus.textContent = "Оценка и отзыв сохранены";
    });
  });
  ratingEditor = { id, form: editorForm, select };
  renderCatalog();
  select.focus();
}

function renderSearch(focusId) {
  let focusTarget;
  results.replaceChildren(...searchFilms.map((film) => {
    const card = createCard(film);
    const label = appendCatalogActions(card, film, "search");
    if (film.id === focusId && !focusTarget) focusTarget = label;
    return card;
  }));
  focusTarget?.focus();
}

// Добавляет фильм в выбранный список.
function addToCatalog(film, target, source = "search") {
  return withCatalogWrite(() => {
    if (catalogChangesBlocked()) return;
    if (!Number.isSafeInteger(film.id) || film.id <= 0 || catalog.has(film.id)) return;
    const list = catalogLists.find((item) => item.status === target);
    if (!list) return;
    const next = new Map(catalog);
    // Дата премьеры остаётся в подборке, формат личного каталога не расширяем.
    next.set(film.id, normalizeFilm({ ...film, status: target }));
    if (!saveCatalog(next)) return;
    renderCatalog();
    renderSearch(source === "search" ? film.id : undefined);
    if (source === "discover") renderDiscovery(film.id);
    catalogStatus.textContent = `Фильм добавлен в „${list.title}“`;
  });
}

// Переносит фильм в другой список.
function moveFilm(id, target) {
  return withCatalogWrite(() => {
    if (catalogChangesBlocked() || ratingEditor?.id === id) return;
    const film = catalog.get(id);
    const list = catalogLists.find((item) => item.status === target);
    if (!film || !list || film.status === target) return;
    // Повторная вставка ставит перенесённую запись в начало нового списка.
    const next = new Map(catalog);
    next.delete(id);
    next.set(id, { ...film, status: target });
    if (!saveCatalog(next)) return;
    renderSearch();
    renderCatalog(id);
    catalogStatus.textContent = `Фильм перенесён в „${list.title}“`;
  });
}

function createCard(film) {
  const card = document.createElement("article");
  card.className = "film-card min-w-0";
  card.dataset.filmId = film.id;
  const poster = document.createElement("div");
  poster.className = "poster grid aspect-[2/3] place-items-center overflow-hidden rounded-md3-md bg-surface-container text-label text-on-surface-variant";
  poster.textContent = "Нет постера";
  const title = film.nameRu || film.nameOriginal || "Без названия";
  if (film.poster) {
    const image = document.createElement("img");
    image.className = "block h-full w-full object-cover";
    image.alt = `Постер: ${title}`;
    image.addEventListener("error", () => { poster.textContent = "Нет постера"; }, { once: true });
    image.src = film.poster;
    poster.replaceChildren(image);
  }
  const heading = document.createElement("h3");
  heading.className = "mt-4 mb-2 text-title font-semibold text-on-surface wrap-anywhere";
  heading.textContent = title;
  const meta = document.createElement("p");
  meta.className = "film-meta m-0 flex flex-wrap gap-x-4 gap-y-2 text-label text-on-surface-variant";
  const year = document.createElement("span");
  year.textContent = film.year ?? "Год не указан";
  const rating = document.createElement("span");
  rating.textContent = film.rating == null ? "Нет рейтинга" : `Рейтинг API: ${film.rating}`;
  meta.append(year, rating);
  card.append(poster, heading, meta);
  return card;
}

restoreCatalog();
exportButton.disabled = catalogLocked;
const feedbackForm = document.querySelector("#feedback-form");
const feedbackStatus = document.querySelector("#feedback-status");
const feedbackPhone = document.querySelector("#feedback-phone");
const feedbackMessage = document.querySelector("#feedback-message");
const feedbackMessageCount = document.querySelector("#feedback-message-count");
const feedbackMessageLimit = 100;

// Добавляет код страны и пробелы, сохраняя позицию курсора среди цифр.
function formatFeedbackPhone(event) {
  const { value, selectionStart } = feedbackPhone;
  const digits = value.replace(/[^0-9]/g, "");
  const hasCountryCode = value.trimStart().startsWith("+7") || /^7[0-9]{10}$/.test(digits);
  const localDigits = (hasCountryCode ? digits.slice(1) : digits).slice(0, 10);
  const groups = [localDigits.slice(0, 3), localDigits.slice(3, 6), localDigits.slice(6, 8), localDigits.slice(8)];
  const formatted = localDigits === "" ? "" : "+7 " + groups.filter(Boolean).join(" ");
  if (formatted === value) {
    return;
  }

  const digitsBeforeCursor = value.slice(0, selectionStart).replace(/[^0-9]/g, "").length;
  const localDigitsBeforeCursor = Math.max(0, digitsBeforeCursor - Number(hasCountryCode));
  feedbackPhone.value = formatted;
  let cursor = Math.min(3, formatted.length);
  let remainingDigits = localDigitsBeforeCursor;
  while (cursor < formatted.length && remainingDigits > 0) {
    if (formatted[cursor] !== " ") {
      remainingDigits -= 1;
    }
    cursor += 1;
  }
  if (event.inputType === "deleteContentForward" && formatted[cursor] === " ") {
    cursor += 1;
  }
  feedbackPhone.setSelectionRange(cursor, cursor);
}

feedbackPhone.addEventListener("input", formatFeedbackPhone);

// Возвращает текст ошибки для имени.
function validateFeedbackName(name) {
  if (name === "") {
    return "Введите имя.";
  } else if (!/^[\p{L} '’-]+$/u.test(name) || !/\p{L}/u.test(name)) {
    return "Введите имя буквами. Допускаются пробелы, дефисы и апострофы.";
  }
  return "";
}

// Возвращает текст ошибки для электронной почты.
function validateFeedbackEmail(email) {
  if (email === "") {
    return "Введите e-mail.";
  } else if (!/^[^\s@]+@[^\s@.]+(?:\.[^\s@.]+)+$/u.test(email)) {
    return "Введите e-mail в формате name@example.com.";
  }
  return "";
}

// Возвращает текст ошибки, если указан неполный номер телефона.
function validateFeedbackPhone(phone) {
  if (phone === "" || /^\+7 [0-9]{3} [0-9]{3} [0-9]{2} [0-9]{2}$/.test(phone)) {
    return "";
  }
  return "Введите номер телефона в формате +7 777 777 77 77.";
}

// Считает остаток символов без пробелов по краям сообщения.
function getFeedbackMessageRemaining(message) {
  return feedbackMessageLimit - Array.from(message.trim()).length;
}

// Обновляет счётчик под полем сообщения.
function updateFeedbackMessageCount() {
  const remaining = getFeedbackMessageRemaining(feedbackMessage.value);
  const overLimit = remaining < 0;
  feedbackMessageCount.setAttribute("data-over-limit", String(overLimit));
  feedbackMessageCount.textContent = overLimit
    ? `Превышение лимита: ${Math.abs(remaining)}`
    : `Осталось символов: ${remaining}`;
}

feedbackMessage.addEventListener("input", updateFeedbackMessageCount);
updateFeedbackMessageCount();

// Возвращает текст ошибки для сообщения.
function validateFeedbackMessage(message) {
  if (message === "") {
    return "Введите сообщение.";
  } else if (getFeedbackMessageRemaining(message) < 0) {
    return `Сообщение должно содержать не больше ${feedbackMessageLimit} символов.`;
  }
  return "";
}

const feedbackFields = [
  { input: document.querySelector("#feedback-name"), error: document.querySelector("#feedback-name-error"), validate: validateFeedbackName },
  { input: document.querySelector("#feedback-contact"), error: document.querySelector("#feedback-contact-error"), validate: validateFeedbackEmail },
  { input: feedbackPhone, error: document.querySelector("#feedback-phone-error"), validate: validateFeedbackPhone },
  { input: feedbackMessage, error: document.querySelector("#feedback-message-error"), validate: validateFeedbackMessage },
];

// Проверяет поле и обновляет подпись об ошибке.
function showFeedbackFieldError({ input, error, validate }) {
  const message = validate(input.value.trim());
  error.textContent = message;
  input.setAttribute("aria-invalid", String(message !== ""));
  return message;
}

for (const field of feedbackFields) {
  // Повторно проверяет только поле, у которого уже показана ошибка.
  field.input.addEventListener("input", () => {
    if (field.error.textContent !== "") {
      showFeedbackFieldError(field);
    }
  });
}

// Проверяет все поля и показывает подтверждение при корректном вводе.
feedbackForm.addEventListener("submit", (event) => {
  event.preventDefault();
  let firstInvalidInput = null;
  for (const field of feedbackFields) {
    const message = showFeedbackFieldError(field);
    if (message !== "" && firstInvalidInput === null) {
      firstInvalidInput = field.input;
    }
  }

  if (firstInvalidInput !== null) {
    feedbackStatus.textContent = "";
    firstInvalidInput.focus();
  } else {
    feedbackForm.reset();
    updateFeedbackMessageCount();
    feedbackStatus.textContent = "Спасибо, сообщение получено";
  }
});

renderCatalog();

input.addEventListener("input", () => {
  error.textContent = "";
  input.removeAttribute("aria-invalid");
});

form.addEventListener("submit", async (event) => {
  event.preventDefault();
  if (searching) return;
  const query = input.value.trim();
  if (!query || query.length > 200) {
    error.textContent = query ? "Название должно быть не длиннее 200 символов" : "Введите название фильма";
    input.setAttribute("aria-invalid", "true");
    input.focus();
    return;
  }
  error.textContent = "";
  input.removeAttribute("aria-invalid");
  searching = true;
  button.disabled = true;
  results.setAttribute("aria-busy", "true");
  results.replaceChildren();
  searchFilms = [];
  count.textContent = "";
  status.textContent = "Ищем фильмы…";
  try {
    if (location.protocol === "file:") {
      status.textContent = "Для поиска откройте сайт через http://localhost:3000. Инструкция запуска — в README.";
      return;
    }
    const response = await fetch(`/api/search?q=${encodeURIComponent(query)}`, {
      signal: AbortSignal.timeout(12000),
    });
    // Vercel Firewall может вернуть 429 с HTML или обычным текстом вместо JSON.
    let data;
    try {
      data = await response.json();
    } catch (parseError) {
      if (response.status !== 429) throw parseError;
    }
    if (response.status === 429 && data?.error !== "API_LIMIT") {
      status.textContent = "Слишком много запросов к поиску. Подождите немного и попробуйте снова";
      return;
    }
    if (!response.ok) {
      const messages = {
        API_LIMIT: "Лимит API исчерпан. Попробуйте позже",
        UNAVAILABLE: "Поиск временно недоступен",
        INVALID_QUERY: "Введите название фильма длиной до 200 символов",
      };
      status.textContent = messages[data.error] || "Не удалось выполнить поиск. Проверьте соединение и попробуйте ещё раз";
      return;
    }
    if (!Array.isArray(data.films)) throw new Error("Invalid response");
    searchFilms = data.films;
    renderSearch();
    status.textContent = data.films.length ? "" : "Ничего не найдено. Попробуйте другое название";
    count.textContent = `На этой странице: ${data.films.length}`;
  } catch {
    status.textContent = "Не удалось выполнить поиск. Проверьте соединение и попробуйте ещё раз";
  } finally {
    results.setAttribute("aria-busy", "false");
    button.disabled = false;
    searching = false;
  }
});
