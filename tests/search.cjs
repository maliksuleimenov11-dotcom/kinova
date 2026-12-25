"use strict";

// Воспроизводимые проверки без настоящего ключа и без запросов к API.
const assert = require("node:assert/strict");
const { readFileSync } = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const read = (name) => readFileSync(path.join(__dirname, "..", name), "utf8");

function element() {
  return {
    value: "", textContent: "", children: [], dataset: {}, attrs: {}, listeners: {},
    addEventListener(name, callback) { this.listeners[name] = callback; },
    setAttribute(name, value) { this.attrs[name] = value; },
    removeAttribute(name) { delete this.attrs[name]; },
    replaceChildren(...children) { this.children = children; },
    append(...children) { this.children.push(...children); },
    focus() { this.focused = true; },
  };
}

// Проверяет заполнение приветствия и совета при запуске страницы.
function checkGreeting(nodes) {
  assert(["Доброе утро", "Добрый день", "Добрый вечер"].includes(nodes.greeting.textContent));
  assert(nodes["daily-tip"].textContent.startsWith("Совет дня: "));
  assert(nodes["daily-tip"].textContent.length > "Совет дня: ".length);
}

// Моделирует асинхронную выдачу общей исключительной блокировки вкладкам.
function createLockManager() {
  const held = new Set();
  return {
    async request(name, options, callback) {
      assert.equal(options.mode, "exclusive");
      assert.equal(options.ifAvailable, true);
      await Promise.resolve();
      if (held.has(name)) return callback(null);
      held.add(name);
      try { return await callback({ name }); }
      finally { held.delete(name); }
    },
  };
}

async function run() {
  const nodes = Object.fromEntries(["search-form", "query", "input-error", "search-status", "results", "result-count", "watchlist", "watchlist-count", "watchlist-empty", "watched", "watched-count", "watched-empty", "catalog-status", "storage-status", "catalog-search-form", "catalog-query", "catalog-search-error", "catalog-search-status", "catalog-search-reset", "catalog-export", "catalog-export-status", "catalog-import-choose", "catalog-import-file", "catalog-import-hint", "catalog-import-status", "catalog-import-preview", "catalog-import-title", "catalog-import-name", "catalog-import-summary", "catalog-import-cancel"].map((id) => [id, element()]));
  for (const id of ["greeting", "daily-tip"]) nodes[id] = element();
  const stored = new Map([["unrelated", "keep"]]);
  nodes["catalog-sort"] = element();
  nodes["catalog-sort"].value = "original";
  nodes["catalog-filters-reset"] = element();
  for (const id of ["catalog-year-from", "catalog-year-to", "catalog-year-error", "catalog-min-rating", "catalog-rating-error"]) nodes[id] = element();
  nodes["catalog-import-confirm"] = element();
  nodes["catalog-title"] = element();
  nodes["catalog-delete-status"] = element();
  nodes["catalog-undo-panel"] = element();
  nodes["catalog-undo"] = element();
  for (const id of ["discover-form", "discover-kind", "discover-month", "discover-month-field", "discover-submit", "discover-results", "discover-status", "discover-results-title"]) nodes[id] = element();
  nodes["feedback-form"] = element();
  nodes["feedback-status"] = element();
  nodes["feedback-message-count"] = element();
  for (const field of ["name", "contact", "phone", "message"]) {
    nodes[`feedback-${field}`] = element();
    nodes[`feedback-${field}-error`] = element();
  }
  nodes["discover-kind"].value = "popular";
  let writeFails = false;
  const storage = {
    getItem(key) { return stored.get(key) ?? null; },
    setItem(key, value) { if (writeFails) throw new Error("quota"); stored.set(key, value); },
  };
  const button = element();
  nodes["search-form"].querySelector = () => button;
  let requests = 0;
  let reply = async () => ({ ok: true, json: async () => ({ films: [] }) });
  let clientTimeout;
  const client = vm.createContext({
    localStorage: storage, URL, navigator: { locks: createLockManager() },
    document: { querySelector: (selector) => nodes[selector.slice(1)], createElement: element },
    location: { protocol: "http:" },
    AbortSignal: { timeout(ms) { clientTimeout = ms; return new AbortController().signal; } },
    fetch: async (url, options) => { requests++; assert.equal(new URL(url, "http://localhost").pathname, "/api/search"); assert(options.signal); return reply(); },
  });
  vm.runInContext(read("script.js"), client);
  checkGreeting(nodes);
  const submit = () => nodes["search-form"].listeners.submit({ preventDefault() {} });
  const ready = () => { assert.equal(button.disabled, false); assert.equal(nodes.results.attrs["aria-busy"], "false"); };
  const message = () => nodes["search-status"].textContent;
  nodes.query.value = "   ";
  await submit();
  assert.equal(requests, 0);
  assert.equal(nodes["input-error"].textContent, "Введите название фильма");
  nodes.query.value = "я".repeat(201);
  await submit();
  assert.equal(requests, 0);
  nodes.query.value = " Матрица ";
  nodes.query.listeners.input();
  assert.equal(requests, 0);
  let resolve;
  reply = () => new Promise((done) => { resolve = done; });
  const pending = submit();
  assert.equal(button.disabled, true);
  assert.equal(message(), "Ищем фильмы…");
  await submit();
  assert.equal(requests, 1);
  resolve({ ok: true, json: async () => ({ films: [{ id: 1, nameOriginal: "Original", poster: "https://example.org/poster.jpg" }, { id: 2 }] }) });
  await pending;
  ready();
  assert.equal(clientTimeout, 16000);
  assert.equal(nodes.results.children.length, 2);
  const card = nodes.results.children[0];
  assert.equal(card.children[1].textContent, "Original");
  assert.equal(card.children[2].children[0].textContent, "Год не указан");
  assert.equal(card.children[2].children[1].textContent, "Нет рейтинга");
  card.children[0].children[0].listeners.error();
  assert.equal(card.children[0].textContent, "Нет постера");
  assert.equal(nodes.results.children[1].children[1].textContent, "Без названия");
  const beforeAdd = requests;
  const addFirst = card.children[3].listeners.click;
  await addFirst();
  await addFirst();
  assert.equal(nodes.watchlist.children.length, 1);
  assert.equal(nodes["watchlist-count"].textContent, "1");
  assert.equal(nodes["watchlist-empty"].hidden, true);
  assert.equal(requests, beforeAdd);
  assert.equal(nodes.results.children[0].children[3].textContent, "В списке „Хочу посмотреть“");
  reply = async () => ({ ok: true, json: async () => ({ films: [{ id: 1, nameRu: "Другое название" }, { id: 4, nameOriginal: "Original" }] }) });
  await submit();
  assert.equal(nodes.results.children[0].children[3].textContent, "В списке „Хочу посмотреть“");
  await nodes.results.children[1].children[3].listeners.click();
  assert.equal(nodes.watchlist.children.length, 2);
  assert.equal(nodes.watchlist.children[0].dataset.filmId, 4);
  assert.equal(nodes.watchlist.children[1].dataset.filmId, 1);
  const beforeMove = requests;
  const moveFirst = nodes.watchlist.children[0].children[3].listeners.click;
  await moveFirst();
  await moveFirst();
  assert.equal(nodes.watchlist.children.length, 1);
  assert.equal(nodes.watched.children.length, 1);
  assert.equal(nodes["watched-count"].textContent, "1");
  assert.equal(nodes["watchlist-count"].textContent, "1");
  assert.equal(nodes.results.children[1].children[3].textContent, "В списке „Просмотрено“");
  assert.equal(nodes.watched.children[0].children[3].focused, true);
  await nodes.watched.children[0].children[3].listeners.click();
  assert.equal(nodes.watchlist.children.length, 2);
  assert.equal(nodes.watched.children.length, 0);
  assert.equal(nodes["watched-empty"].hidden, false);
  assert.equal(nodes.watchlist.children[0].dataset.filmId, 4);
  assert.equal(requests, beforeMove);
  reply = async () => ({ ok: true, json: async () => ({ films: [] }) });
  await submit();
  assert.equal(nodes.results.children.length, 0);
  assert(message().startsWith("Ничего не найдено"));
  assert.equal(nodes.watchlist.children.length, 2);
  for (const [code, expected] of [["API_LIMIT", "Лимит API исчерпан. Попробуйте позже"], ["UNAVAILABLE", "Поиск временно недоступен"]]) {
    reply = async () => ({ ok: false, json: async () => ({ error: code }) });
    const before = requests;
    await submit();
    assert.equal(message(), expected);
    assert.equal(requests, before + 1);
    ready();
    assert.equal(nodes.watchlist.children.length, 2);
  }
  for (const failure of [new Error("network"), new DOMException("timeout", "TimeoutError")]) {
    reply = async () => { throw failure; };
    await submit();
    assert(message().startsWith("Не удалось выполнить поиск"));
    ready();
  }
  for (const json of [async () => { throw new SyntaxError("HTML firewall response"); }, async () => ({ error: "RATE_LIMITED" })]) {
    reply = async () => ({ status: 429, ok: false, json });
    const before = requests;
    await submit();
    assert.equal(message(), "Слишком много запросов к поиску. Подождите немного и попробуйте снова");
    assert.equal(requests, before + 1);
    ready();
  }
  reply = async () => ({ status: 429, ok: false, json: async () => ({ error: "API_LIMIT" }) });
  await submit();
  assert.equal(message(), "Лимит API исчерпан. Попробуйте позже");
  ready();
  reply = async () => ({ ok: true, json: async () => { throw new SyntaxError("JSON"); } });
  await submit();
  ready();
  assert(message().startsWith("Не удалось выполнить поиск"));
  reply = async () => ({ ok: true, json: async () => ({ films: [{ id: 3, nameRu: "Повторный поиск", rating: 0 }] }) });
  await submit();
  ready();
  assert.equal(nodes.results.children[0].children[1].textContent, "Повторный поиск");
  const directWatched = nodes.results.children[0].children[4].listeners.click;
  await directWatched();
  await directWatched();
  assert.equal(nodes.watched.children.length, 1);
  assert.equal(nodes.watchlist.children.length, 2);
  assert.equal(nodes.results.children[0].children[3].textContent, "В списке „Просмотрено“");
  assert.equal(nodes.results.children[0].children[3].focused, true);
  await nodes.watchlist.children[1].children[3].listeners.click();
  assert.equal(nodes.watched.children[0].dataset.filmId, 1);
  assert.equal(nodes.watched.children[1].dataset.filmId, 3);
  assert.equal(nodes.watchlist.children.length + nodes.watched.children.length, 3);
  assert.equal(nodes["catalog-status"].textContent, "Фильм перенесён в „Просмотрено“");
  const savedCards = () => JSON.stringify([nodes.watchlist, nodes.watched].map((list) => list.children.map((item) => ({
    id: item.dataset.filmId,
    title: item.children[1].textContent,
    meta: item.children[2].children.map((field) => field.textContent),
  }))));
  const beforeErrors = savedCards();
  const beforeErrorsCount = [nodes["watchlist-count"].textContent, nodes["watched-count"].textContent];
  for (const nextReply of [
    async () => ({ ok: true, json: async () => ({ films: [] }) }),
    async () => { throw new Error("network"); },
    async () => ({ ok: false, json: async () => ({ error: "API_LIMIT" }) }),
  ]) {
    reply = nextReply;
    await submit();
    assert.equal(savedCards(), beforeErrors);
    assert.deepEqual([nodes["watchlist-count"].textContent, nodes["watched-count"].textContent], beforeErrorsCount);
  }
  const requestsBeforeOfflineMove = requests;
  await nodes.watched.children[0].children[3].listeners.click();
  assert.equal(requests, requestsBeforeOfflineMove);
  assert.equal(nodes.watchlist.children[0].dataset.filmId, 1);
  assert.equal(nodes.watchlist.children[0].children[1].textContent, "Original");
  assert.equal(nodes.watchlist.children[0].children[2].children[0].textContent, "Год не указан");
  assert.equal(nodes["catalog-status"].textContent, "Фильм перенесён в „Хочу посмотреть“");
  reply = async () => ({ ok: true, json: async () => ({ films: [
    { id: 0 }, { id: -1 }, { id: 1.5 }, { id: "5" },
    { id: 7, nameRu: "Один фильм" }, { id: 7, nameRu: "Другой вариант названия" },
  ] }) });
  await submit();
  for (const invalidCard of nodes.results.children.slice(0, 4)) assert.equal(invalidCard.children.length, 3);
  const firstDuplicate = nodes.results.children[4].children[3].listeners.click;
  const secondDuplicate = nodes.results.children[5].children[4].listeners.click;
  await firstDuplicate();
  await secondDuplicate();
  assert.equal(nodes.watchlist.children.length + nodes.watched.children.length, 4);
  assert.equal(nodes.results.children[4].children[3].textContent, "В списке „Хочу посмотреть“");
  assert.equal(nodes.results.children[5].children[3].textContent, "В списке „Хочу посмотреть“");
  assert.equal(nodes["catalog-status"].textContent, "Фильм добавлен в „Хочу посмотреть“");

  // Сбой записи не меняет интерфейс, порядок или прежнюю строку в хранилище.
  const beforeFailedMove = savedCards();
  const storedBeforeFailure = stored.get("kinova.catalog");
  const retryMove = nodes.watchlist.children[0].children[3].listeners.click;
  writeFails = true;
  await retryMove();
  assert.equal(savedCards(), beforeFailedMove);
  assert.equal(stored.get("kinova.catalog"), storedBeforeFailure);
  assert(nodes["storage-status"].textContent.startsWith("Не удалось сохранить изменения"));
  assert.equal(nodes["catalog-status"].textContent, "");
  writeFails = false;
  await retryMove();
  assert.equal(nodes["storage-status"].textContent, "");
  assert.equal(nodes.watched.children[0].dataset.filmId, 7);
  assert.equal(stored.get("unrelated"), "keep");

  // Новый контекст страницы восстанавливает оба списка без API.
  const freshNodes = Object.fromEntries(Object.keys(nodes).map((id) => [id, element()]));
  freshNodes["search-form"].querySelector = () => element();
  const freshContext = vm.createContext({
    localStorage: storage, URL, navigator: { locks: createLockManager() },
    document: { querySelector: (selector) => freshNodes[selector.slice(1)], createElement: element },
  });
  vm.runInContext(read("script.js"), freshContext);
  checkGreeting(freshNodes);
  for (const id of ["watchlist", "watched"]) {
    assert.deepEqual(freshNodes[id].children.map((item) => item.dataset.filmId), nodes[id].children.map((item) => item.dataset.filmId));
    assert.equal(freshNodes[`${id}-count`].textContent, nodes[`${id}-count`].textContent);
    assert.equal(freshNodes[`${id}-empty`].hidden, nodes[`${id}-empty`].hidden);
  }
  assert.equal(freshNodes["storage-status"].textContent, "");
  const beforeRestoredDuplicate = stored.get("kinova.catalog");
  await vm.runInContext('addToCatalog({ id: 7, nameRu: "Повтор" }, "planned")', freshContext);
  assert.equal(stored.get("kinova.catalog"), beforeRestoredDuplicate);
  assert.equal(freshNodes.watchlist.children.length + freshNodes.watched.children.length, 4);
  assert(read("index.html").includes("Каталог сохраняется в этом браузере"));

  function storagePage(raw, readFails = false, shared = {}) {
    const pageNodes = Object.fromEntries(Object.keys(nodes).map((id) => [id, element()]));
    const searchButton = element();
    pageNodes["search-form"].querySelector = () => searchButton;
    const values = shared.values ?? new Map([["unrelated", "keep"]]);
    if (raw !== null) values.set("kinova.catalog", raw);
    let writes = 0;
    let failWrite = false;
    let failRead = readFails;
    let networkCalls = 0;
    let response = async () => ({ ok: true, json: async () => ({ films: [{ id: 90, nameRu: "Проверка" }] }) });
    const context = vm.createContext({
      URL, location: { protocol: "http:" }, AbortSignal, navigator: { locks: shared.locks ?? createLockManager() },
      localStorage: {
        getItem(key) { if (failRead) throw new Error("denied"); return values.get(key) ?? null; },
        setItem(key, value) { writes++; if (failWrite) throw new Error("quota"); values.set(key, value); },
      },
      document: { querySelector: (selector) => pageNodes[selector.slice(1)], createElement: element },
      fetch: () => { networkCalls++; return response(); },
    });
    vm.runInContext(read("script.js"), context);
    checkGreeting(pageNodes);
    return { nodes: pageNodes, values, context, button: searchButton, writes: () => writes, failRead: (value) => { failRead = value; }, failWrite: (value) => { failWrite = value; }, respond: (value) => { response = value; }, networkCalls: () => networkCalls };
  }
  const validFilm = { id: 11, status: "planned", nameRu: "Первый фильм", nameOriginal: null, year: 2000, rating: 8, poster: null };
  const invalidRows = [null, { ...validFilm, id: "11" }, { ...validFilm, status: "other" },
    { ...validFilm, nameRu: 123 }, { ...validFilm, year: 2000.5 }, { ...validFilm, rating: 11 },
    { ...validFilm, poster: "javascript:alert(1)" }, { ...validFilm, poster: "https://user:password@example.org/a.jpg" }];
  const invalidRaw = ["{broken", "null", "[]", JSON.stringify({ version: 3, films: [] }),
    JSON.stringify({ version: 1, films: {} }), ...invalidRows.map((film) => JSON.stringify({ version: 1, films: [validFilm, film] }))];
  for (const raw of invalidRaw) {
    const page = storagePage(raw);
    assert.equal(page.nodes.watchlist.children.length, 0);
    assert(page.nodes["storage-status"].textContent.startsWith("Не удалось восстановить каталог"));
    page.nodes.query.value = "фильм";
    await page.nodes["search-form"].listeners.submit({ preventDefault() {} });
    assert.equal(page.nodes.results.children.length, 1);
    assert.equal(page.nodes.results.children[0].children[3].disabled, true);
    assert.equal(page.button.disabled, false);
    await vm.runInContext('addToCatalog({ id: 90 }, "planned")', page.context);
    assert.equal(page.writes(), 0);
    assert.equal(page.values.get("kinova.catalog"), raw);
    assert.equal(page.values.get("unrelated"), "keep");
  }
  const unreadable = storagePage(JSON.stringify({ version: 1, films: [validFilm] }), true);
  assert(unreadable.nodes["storage-status"].textContent.startsWith("Не удалось прочитать каталог"));
  await vm.runInContext('addToCatalog({ id: 90 }, "planned")', unreadable.context);
  assert.equal(unreadable.writes(), 0);
  const recovered = storagePage(unreadable.values.get("kinova.catalog"));
  assert.equal(recovered.nodes.watchlist.children.length, 1);
  const duplicateRaw = JSON.stringify({ version: 1, films: [validFilm, { ...validFilm, status: "watched", nameRu: "Повтор" }] });
  const duplicates = storagePage(duplicateRaw);
  assert.equal(duplicates.nodes.watchlist.children.length, 1);
  assert.equal(duplicates.nodes.watched.children.length, 0);
  assert.equal(duplicates.nodes.watchlist.children[0].children[1].textContent, "Первый фильм");
  assert.equal(duplicates.nodes["storage-status"].textContent, "Повторяющиеся фильмы объединены");
  assert.equal(duplicates.values.get("kinova.catalog"), duplicateRaw);
  const empty = storagePage(null);
  assert.equal(empty.nodes["storage-status"].textContent, "");
  assert.equal(empty.nodes["watchlist-count"].textContent, "0");
  empty.failWrite(true);
  await vm.runInContext('addToCatalog({ id: 90 }, "planned")', empty.context);
  assert.equal(empty.nodes.watchlist.children.length, 0);
  assert.equal(empty.values.has("kinova.catalog"), false);
  assert(empty.nodes["storage-status"].textContent.startsWith("Не удалось сохранить изменения"));
  empty.failWrite(false);
  await vm.runInContext('addToCatalog({ id: 90 }, "planned")', empty.context);
  assert.equal(empty.nodes.watchlist.children.length, 1);
  assert.equal(empty.nodes["storage-status"].textContent, "");
  assert.equal(empty.values.get("unrelated"), "keep");

  // Поиск после восстановления не записывает каталог и учитывает оба статуса.
  const restoredRaw = JSON.stringify({ version: 1, films: [
    { ...validFilm, id: 90 }, { ...validFilm, id: 91, status: "watched" },
  ] });
  const restoredPage = storagePage(restoredRaw);
  const pageSubmit = () => restoredPage.nodes["search-form"].listeners.submit({ preventDefault() {} });
  restoredPage.nodes.query.value = "фильм";
  restoredPage.respond(async () => ({ ok: true, json: async () => ({ films: [{ id: 90 }, { id: 91 }] }) }));
  await pageSubmit();
  assert.equal(restoredPage.nodes.results.children[0].children[3].textContent, "В списке „Хочу посмотреть“");
  assert.equal(restoredPage.nodes.results.children[1].children[3].textContent, "В списке „Просмотрено“");
  const restoredSnapshot = () => JSON.stringify(["watchlist", "watched"].map((id) => ({
    count: restoredPage.nodes[`${id}-count`].textContent,
    films: restoredPage.nodes[id].children.map((card) => [card.dataset.filmId, card.children[1].textContent]),
  })));
  const beforeRestoredErrors = restoredSnapshot();
  for (const failure of [
    async () => ({ ok: true, json: async () => ({ films: [] }) }),
    async () => { throw new Error("network"); },
    async () => ({ ok: false, json: async () => ({ error: "API_LIMIT" }) }),
  ]) {
    restoredPage.respond(failure);
    await pageSubmit();
    assert.equal(restoredSnapshot(), beforeRestoredErrors);
    assert.equal(restoredPage.values.get("kinova.catalog"), restoredRaw);
    assert.equal(restoredPage.writes(), 0);
  }
  // Перенос восстановленного фильма сохраняется и виден при следующем открытии.
  await restoredPage.nodes.watchlist.children[0].children[3].listeners.click();
  assert.equal(restoredPage.nodes.watched.children.length, 2);
  const openedAgain = storagePage(restoredPage.values.get("kinova.catalog"));
  assert.equal(openedAgain.nodes.watchlist.children.length, 0);
  assert.deepEqual(openedAgain.nodes.watched.children.map((card) => card.dataset.filmId), [90, 91]);
  assert.equal(openedAgain.nodes["watched-count"].textContent, "2");
  assert.equal(openedAgain.nodes["watchlist-empty"].hidden, false);

  const oldRaw = JSON.stringify({ version: 1, films: [validFilm] });
  const ratedPage = storagePage(oldRaw);
  assert.equal(ratedPage.values.get("kinova.catalog"), oldRaw);
  const ratingCard = () => ratedPage.nodes.watchlist.children[0];
  const openRating = () => { ratingCard().children[5].listeners.click(); return ratingCard().children[6]; };
  let ratingForm = openRating();
  assert.equal(ratingCard().children[3].disabled, true);
  assert.equal(ratingForm.children[2].focused, true);
  ratingForm.children[2].value = "8";
  ratedPage.failWrite(true);
  await ratingForm.listeners.submit({ preventDefault() {} });
  assert.equal(ratingCard().children[6], ratingForm);
  assert.equal(ratingForm.children[2].value, "8");
  assert.equal(ratedPage.values.get("kinova.catalog"), oldRaw);
  assert.equal(ratingCard().children[4].textContent, "Моя оценка: не указана");
  ratedPage.failWrite(false);
  await ratingForm.listeners.submit({ preventDefault() {} });
  assert.equal(ratingCard().children[4].textContent, "Моя оценка: 8 из 10");
  assert.equal(ratingCard().children[5].focused, true);
  let savedRating = JSON.parse(ratedPage.values.get("kinova.catalog"));
  assert.equal(savedRating.version, 2);
  assert.equal(savedRating.films[0].rating, 8);
  assert.equal(savedRating.films[0].personalRating, 8);
  assert.equal(savedRating.films[0].review, "");
  ratingForm = openRating();
  ratingForm.children[2].value = "1";
  ratingForm.children[9].listeners.click();
  assert.equal(ratingCard().children[4].textContent, "Моя оценка: 8 из 10");
  ratingForm = openRating();
  for (const invalid of ["0", "11", "2.5", "abc"]) {
    ratingForm.children[2].value = invalid;
    await ratingForm.listeners.submit({ preventDefault() {} });
    assert(ratingForm.children[3].textContent.startsWith("Выберите целую оценку"));
    assert.equal(JSON.parse(ratedPage.values.get("kinova.catalog")).films[0].personalRating, 8);
  }
  for (const value of ["1", "10", ""]) {
    ratingForm.children[2].value = value;
    await ratingForm.listeners.submit({ preventDefault() {} });
    assert.equal(JSON.parse(ratedPage.values.get("kinova.catalog")).films[0].personalRating, value ? Number(value) : null);
    ratingForm = openRating();
  }
  ratingForm.children[2].value = "8";
  await ratingForm.listeners.submit({ preventDefault() {} });
  await ratingCard().children[3].listeners.click();
  const reloadedRating = storagePage(ratedPage.values.get("kinova.catalog"));
  assert.equal(reloadedRating.nodes.watched.children[0].children[4].textContent, "Моя оценка: 8 из 10");
  const futureReview = storagePage(JSON.stringify({ version: 2, films: [{ ...validFilm, personalRating: 9, review: "Сохранённый отзыв" }] }));
  futureReview.nodes.watchlist.children[0].children[5].listeners.click();
  const futureForm = futureReview.nodes.watchlist.children[0].children[6];
  futureForm.children[2].value = "7";
  await futureForm.listeners.submit({ preventDefault() {} });
  assert.equal(JSON.parse(futureReview.values.get("kinova.catalog")).films[0].review, "Сохранённый отзыв");
  const reviewPage = storagePage(JSON.stringify({ version: 2, films: [{ ...validFilm, personalRating: 8, review: "Прежний отзыв" }] }));
  const reviewCard = () => reviewPage.nodes.watchlist.children.find((card) => card.dataset.filmId === 11);
  const openReview = () => { reviewCard().children[5].listeners.click(); return reviewCard().children[6]; };
  let reviewForm = openReview();
  const submitReview = () => reviewForm.listeners.submit({ preventDefault() {} });
  const setReview = (text) => { reviewForm.children[5].value = text; reviewForm.children[5].listeners.input(); };
  setReview("я".repeat(501));
  await submitReview();
  assert.equal(reviewForm.children[6].textContent, "501 / 500");
  assert.equal(reviewForm.children[7].textContent, "Отзыв должен быть не длиннее 500 символов");
  assert.equal(reviewForm.children[5].value.length, 501);
  assert.equal(reviewForm.children[5].focused, true);
  assert.equal(JSON.parse(reviewPage.values.get("kinova.catalog")).films[0].review, "Прежний отзыв");
  setReview("я".repeat(500));
  await submitReview();
  assert.equal(JSON.parse(reviewPage.values.get("kinova.catalog")).films[0].review.length, 500);
  reviewForm = openReview();
  setReview("  Отличный фильм  ");
  assert.equal(reviewForm.children[6].textContent, "14 / 500");
  reviewPage.failWrite(true);
  await submitReview();
  assert.equal(reviewCard().children[6], reviewForm);
  assert.equal(reviewForm.children[5].value, "  Отличный фильм  ");
  assert.equal(JSON.parse(reviewPage.values.get("kinova.catalog")).films[0].review.length, 500);
  reviewPage.failWrite(false);
  await submitReview();
  assert.equal(JSON.parse(reviewPage.values.get("kinova.catalog")).films[0].review, "Отличный фильм");
  assert.equal(reviewPage.nodes["catalog-status"].textContent, "Оценка и отзыв сохранены");
  reviewForm = openReview();
  setReview("Отменённый текст");
  reviewForm.children[9].listeners.click();
  reviewForm = openReview();
  assert.equal(reviewForm.children[5].value, "Отличный фильм");
  setReview("😀".repeat(500));
  assert.equal(reviewForm.children[6].textContent, "500 / 500");
  await submitReview();
  assert.equal(Array.from(JSON.parse(reviewPage.values.get("kinova.catalog")).films[0].review).length, 500);
  reviewForm = openReview();
  setReview("<b>Фильм</b>\nВторая строка");
  // Поиск и добавление другого фильма не заменяют форму с черновиком.
  reviewPage.nodes.query.value = "фильм";
  await reviewPage.nodes["search-form"].listeners.submit({ preventDefault() {} });
  assert.equal(reviewCard().children[6], reviewForm);
  await reviewPage.nodes.results.children[0].children[3].listeners.click();
  assert.equal(reviewCard().children[6], reviewForm);
  assert.equal(reviewForm.children[5].value, "<b>Фильм</b>\nВторая строка");
  await submitReview();
  assert.equal(reviewCard().children[6].textContent, "Мой отзыв: <b>Фильм</b>\nВторая строка");
  assert.equal(reviewCard().children[6].children.length, 0);
  await reviewCard().children[3].listeners.click();
  const reviewReloaded = storagePage(reviewPage.values.get("kinova.catalog"));
  const movedReview = reviewReloaded.nodes.watched.children[0];
  assert.equal(movedReview.children[4].textContent, "Моя оценка: 8 из 10");
  assert.equal(movedReview.children[6].textContent, "Мой отзыв: <b>Фильм</b>\nВторая строка");
  movedReview.children[5].listeners.click();
  const clearReview = reviewReloaded.nodes.watched.children[0].children[6];
  clearReview.children[2].value = "";
  clearReview.children[5].value = "   ";
  await clearReview.listeners.submit({ preventDefault() {} });
  const clearedPersonal = JSON.parse(reviewReloaded.values.get("kinova.catalog")).films.find((film) => film.id === 11);
  assert.equal(clearedPersonal.personalRating, null);
  assert.equal(clearedPersonal.review, "");

  // Редактирование не меняет порядок, статус, счётчики и другие фильмы.
  const finalRaw = JSON.stringify({ version: 2, films: [
    { ...validFilm, personalRating: 6, review: "Сохранено" },
    { ...validFilm, id: 12, status: "watched", personalRating: 9, review: "Другой фильм" },
  ] });
  const finalPage = storagePage(finalRaw);
  finalPage.nodes.watchlist.children[0].children[5].listeners.click();
  const finalForm = finalPage.nodes.watchlist.children[0].children[6];
  finalForm.children[5].value = "Черновик";
  // Повторное нажатие той же кнопки не стирает черновик.
  finalPage.nodes.watchlist.children[0].children[5].listeners.click();
  assert.equal(finalPage.nodes.watchlist.children[0].children[6], finalForm);
  assert.equal(finalForm.children[5].value, "Черновик");
  finalPage.respond(async () => { throw new Error("network"); });
  finalPage.nodes.query.value = "фильм";
  await finalPage.nodes["search-form"].listeners.submit({ preventDefault() {} });
  assert.equal(finalPage.nodes.watchlist.children[0].children[6], finalForm);
  assert.equal(finalPage.values.get("kinova.catalog"), finalRaw);
  // Прямой вызов переноса также защищает редактируемый фильм.
  await vm.runInContext('moveFilm(11, "watched")', finalPage.context);
  assert.equal(finalPage.values.get("kinova.catalog"), finalRaw);
  // Перенос другого фильма сохраняет открытый черновик.
  await finalPage.nodes.watched.children[0].children[3].listeners.click();
  const editingCard = () => finalPage.nodes.watchlist.children.find((card) => card.dataset.filmId === 11);
  assert.equal(editingCard().children[6], finalForm);
  assert.equal(finalForm.children[5].value, "Черновик");
  const beforeEditRows = JSON.parse(finalPage.values.get("kinova.catalog")).films;
  finalForm.children[2].value = "10";
  await finalForm.listeners.submit({ preventDefault() {} });
  const afterEditRows = JSON.parse(finalPage.values.get("kinova.catalog")).films;
  assert.deepEqual(afterEditRows.map((film) => [film.id, film.status]), beforeEditRows.map((film) => [film.id, film.status]));
  assert.deepEqual(afterEditRows.find((film) => film.id === 12), beforeEditRows.find((film) => film.id === 12));
  assert.equal(finalPage.nodes["watchlist-count"].textContent, "2");
  assert.equal(afterEditRows.find((film) => film.id === 11).review, "Черновик");
  // Открытие другой формы отменяет только несохранённый ввод предыдущей.
  editingCard().children[5].listeners.click();
  editingCard().children[6].children[5].value = "Не сохранять";
  finalPage.nodes.watchlist.children.find((card) => card.dataset.filmId === 12).children[5].listeners.click();
  editingCard().children[5].listeners.click();
  assert.equal(editingCard().children[6].children[5].value, "Черновик");
  assert.equal(finalPage.nodes.watchlist.children.filter((card) => /(?:^|\s)rating-form(?:\s|$)/.test(card.children[6]?.className || "")).length, 1);

  for (const broken of [{ personalRating: 0 }, { personalRating: 1.5 }, { personalRating: "8" }, { review: 123 }, { review: "я".repeat(501) }]) {
    const raw = JSON.stringify({ version: 2, films: [{ ...validFilm, personalRating: null, review: "", ...broken }] });
    const page = storagePage(raw);
    assert(page.nodes["storage-status"].textContent.startsWith("Не удалось восстановить каталог"));
    assert.equal(page.values.get("kinova.catalog"), raw);
    assert.equal(page.writes(), 0);
  }

  const localPage = storagePage(JSON.stringify({ version: 2, films: [
    { ...validFilm, id: 101, nameRu: "Матрица" },
    { ...validFilm, id: 102, nameRu: "Дюна" },
    { ...validFilm, id: 103, nameRu: null, nameOriginal: "Матрица", status: "watched" },
  ] }));
  const localNodes = localPage.nodes;
  const localRaw = localPage.values.get("kinova.catalog");
  // Любой запрос к сети — ошибка проверки, поиск каталога должен работать без неё.
  localPage.respond(async () => { throw new Error("Unexpected network request"); });
  const localSubmit = () => localNodes["catalog-search-form"].listeners.submit({ preventDefault() {} });
  const visibleIds = (id) => localNodes[id].children.filter((card) => !card.hidden).map((card) => card.dataset.filmId);
  localNodes["catalog-query"].value = " МАТР ";
  assert.equal(visibleIds("watchlist").length, 2);
  localSubmit();
  assert.deepEqual(visibleIds("watchlist"), [101]);
  assert.deepEqual(visibleIds("watched"), [103]);
  assert.equal(localNodes["watchlist-count"].textContent, "Найдено: 1 из 2");
  assert.equal(localNodes["watched-count"].textContent, "Найдено: 1 из 1");
  localNodes["catalog-query"].value = "Дюна";
  assert.deepEqual(visibleIds("watchlist"), [101]);
  localNodes["catalog-query"].value = "я".repeat(201);
  localSubmit();
  assert.deepEqual(visibleIds("watchlist"), [101]);
  assert(localNodes["catalog-search-error"].textContent);
  localNodes["catalog-query"].value = "нет совпадений";
  localSubmit();
  assert.equal(visibleIds("watchlist").length, 0);
  assert.equal(localNodes["watchlist-empty"].hidden, false);
  assert(localNodes["watchlist-empty"].textContent.startsWith("В этом списке нет фильмов по текущим условиям"));
  assert.equal(localPage.values.get("kinova.catalog"), localRaw);
  assert.equal(localPage.writes(), 0);
  localNodes["catalog-search-reset"].listeners.click();
  assert.equal(localNodes["catalog-query"].value, "");
  assert.equal(localNodes["catalog-query"].focused, true);
  assert.deepEqual(visibleIds("watchlist"), [102, 101]);
  localNodes.watchlist.children[1].children[5].listeners.click();
  const localDraft = localNodes.watchlist.children[1].children[6];
  localDraft.children[5].value = "Черновик";
  localNodes["catalog-query"].value = "Дюна";
  localSubmit();
  assert.equal(localNodes.watchlist.children[1].hidden, true);
  localNodes["catalog-search-reset"].listeners.click();
  assert.equal(localNodes.watchlist.children[1].children[6], localDraft);
  assert.equal(localDraft.children[5].value, "Черновик");
  localDraft.children[9].listeners.click();
  localNodes["catalog-query"].value = "матр";
  localSubmit();
  await localNodes.watchlist.children[1].children[3].listeners.click();
  assert.equal(visibleIds("watchlist").length, 0);
  assert.deepEqual(visibleIds("watched"), [101, 103]);
  assert.equal(localNodes["watchlist-count"].textContent, "Найдено: 0 из 1");
  localNodes["catalog-query"].value = "  ";
  localSubmit();
  assert.deepEqual(visibleIds("watchlist"), [102]);
  assert.equal(localNodes["watchlist-count"].textContent, "1");
  assert.equal(localPage.networkCalls(), 0);

  // Диапазон годов: оба списка, включённые границы и неизменность хранения.
  const yearRaw = JSON.stringify({ version: 2, films: ["planned", "watched"].flatMap((status, index) =>
    [2000, 2010, 2020, null].map((year, offset) => ({ ...validFilm, id: 300 + index * 10 + offset,
      nameRu: offset === 1 ? "Бета" : "Альфа", status, year }))) });
  const yearPage = storagePage(yearRaw);
  const yn = yearPage.nodes;
  const years = (from, to) => {
    yn["catalog-year-from"].value = from;
    yn["catalog-year-to"].value = to;
    yn["catalog-year-from"].listeners.change();
  };
  const visibleYears = (list) => yearPage.nodes[list].children.filter((card) => !card.hidden).map((card) => card.dataset.filmId);
  years("2000", "2010");
  assert.deepEqual(visibleYears("watchlist"), [301, 300]);
  assert.deepEqual(visibleYears("watched"), [311, 310]);
  assert.equal(yn["watchlist-count"].textContent, "Найдено: 2 из 4");
  years("2010", "");
  assert.deepEqual(visibleYears("watchlist"), [302, 301]);
  years("", "2010");
  assert.deepEqual(visibleYears("watchlist"), [301, 300]);
  for (const [from, to] of [["2020", "2000"], ["2000.5", ""], ["0", ""], ["", "10000"], ["abc", ""], ["1e3", ""]]) {
    years(from, to);
    assert(yn["catalog-year-error"].textContent);
    assert.deepEqual(visibleYears("watchlist"), [301, 300]);
  }
  yn["catalog-year-from"].validity = { badInput: true };
  years("", "");
  assert.equal(yn["catalog-year-from"].attrs["aria-invalid"], "true");
  assert.deepEqual(visibleYears("watchlist"), [301, 300]);
  yn["catalog-year-from"].validity.badInput = false;
  years("1", "9999");
  assert.equal(yn["catalog-year-error"].textContent, "");
  assert.equal(yn["catalog-year-from"].attrs["aria-invalid"], undefined);
  assert.deepEqual(visibleYears("watchlist"), [302, 301, 300]);
  yn["catalog-query"].value = "Бета"; // Неотправленный текст не применяется фильтром.
  years("2000", "2010");
  assert.deepEqual(visibleYears("watchlist"), [301, 300]);
  yn["catalog-search-form"].listeners.submit({ preventDefault() {} });
  assert.deepEqual(visibleYears("watchlist"), [301]);
  assert.deepEqual(visibleYears("watched"), [311]);
  years("2020", "2020");
  assert.deepEqual(visibleYears("watchlist"), []);
  assert.equal(yn["watchlist-empty"].hidden, false);
  yn["catalog-search-reset"].listeners.click();
  assert.deepEqual(visibleYears("watchlist"), [302]);
  assert(yn["catalog-search-status"].textContent.includes("2020"));
  years("", "");
  assert.deepEqual(visibleYears("watchlist"), [303, 302, 301, 300]);
  assert.equal(yn["watchlist-count"].textContent, "4");
  let draftCard = yn.watchlist.children.find((card) => card.dataset.filmId === 300);
  draftCard.children[5].listeners.click();
  draftCard = yn.watchlist.children.find((card) => card.dataset.filmId === 300);
  const yearDraft = draftCard.children[6];
  yearDraft.children[5].value = "Черновик при фильтрации";
  years("2020", "");
  assert.equal(draftCard.hidden, true);
  years("", "");
  assert.equal(draftCard.children[6], yearDraft);
  assert.equal(yearDraft.children[5].value, "Черновик при фильтрации");
  assert.equal(yearPage.writes(), 0);
  assert.equal(yearPage.values.get("kinova.catalog"), yearRaw);
  assert.equal(yearPage.networkCalls(), 0);
  years("2020", "");
  const yearsReloaded = storagePage(yearPage.values.get("kinova.catalog"));
  assert.equal(yearsReloaded.nodes["watchlist-count"].textContent, "4");
  const emptyYearPage = storagePage(null);
  emptyYearPage.nodes["catalog-year-to"].value = "2010";
  emptyYearPage.nodes["catalog-year-to"].listeners.change();
  assert.equal(emptyYearPage.nodes["watchlist-empty"].textContent, "Пока нет фильмов. Добавьте фильм из поиска");

  // Находка 1: модель запрещает фокус на скрытой карточке и её потомках.
  for (const [list, status] of [["watchlist", "planned"], ["watched", "watched"]]) {
    for (const extra of [false, true]) {
      const films = [{ ...validFilm, id: 801, status, personalRating: 8, review: "Сохранённый отзыв" }];
      if (extra) films.push({ ...validFilm, id: 802, status, personalRating: 9 });
      const page = storagePage(JSON.stringify({ version: 2, films }));
      const pn = page.nodes;
      const doc = page.context.document;
      let active;
      function hiddenInTree(node, target, hidden = false) {
        hidden ||= !!node.hidden;
        if (node === target) return hidden;
        for (const child of node.children) {
          const result = hiddenInTree(child, target, hidden);
          if (result !== undefined) return result;
        }
      }
      function guardedElement() {
        const node = element();
        node.focus = () => {
          for (const root of Object.values(pn)) assert.notEqual(hiddenInTree(root, node), true, "Попытка фокуса в скрытом элементе");
          active = node;
        };
        return node;
      }
      doc.createElement = guardedElement;
      pn["catalog-query"].focus = () => { active = pn["catalog-query"]; };
      pn["catalog-min-rating"].value = "8";
      pn["catalog-min-rating"].listeners.change();
      const currentCard = () => pn[list].children.find((card) => card.dataset.filmId === 801);
      const open = () => { currentCard().children[5].listeners.click(); return currentCard().children[6]; };
      let form = open();
      form.children[2].value = "9";
      await form.listeners.submit({ preventDefault() {} });
      assert.equal(active, currentCard().children[5]);
      form = open();
      form.children[2].value = "7";
      form.children[9].listeners.click();
      assert.equal(active, currentCard().children[5]);
      assert.equal(currentCard().hidden, false);
      form = open();
      form.children[2].value = "7";
      await form.listeners.submit({ preventDefault() {} });
      assert.equal(currentCard().hidden, true);
      assert.equal(active, pn["catalog-query"]);
      assert.equal(pn[list].children.filter((card) => !card.hidden).length, extra ? 1 : 0);
      assert(pn["catalog-search-status"].textContent.includes(
        `${list === "watchlist" ? "Хочу посмотреть" : "Просмотрено"}: найдено ${extra ? 1 : 0} из ${extra ? 2 : 1}`
      ));
      assert.equal(pn[list + "-count"].textContent, extra ? "Найдено: 1 из 2" : "Найдено: 0 из 1");
      const reloaded = storagePage(page.values.get("kinova.catalog"));
      const saved = JSON.parse(page.values.get("kinova.catalog")).films.find((film) => film.id === 801);
      assert.equal(saved.personalRating, 7);
      assert.equal(saved.review, "Сохранённый отзыв");
      assert.equal(reloaded.nodes[list].children.find((card) => card.dataset.filmId === 801).children[4].textContent, "Моя оценка: 7 из 10");
      assert.equal(page.networkCalls(), 0);
    }
  }

  // Минимальная личная оценка: пороги, совместные условия, сохранение оценки.
  const minimumRaw = JSON.stringify({ version: 2, films: ["planned", "watched"].flatMap((status, index) =>
    [1, 8, 10, null].map((personalRating, offset) => ({ ...validFilm, id: 400 + index * 10 + offset,
      nameRu: offset === 1 ? "Бета" : "Альфа", status, year: offset === 2 ? 2020 : 2000,
      personalRating, rating: offset === 3 ? 10 : 1 }))) });
  const minimumPage = storagePage(minimumRaw);
  const mn = minimumPage.nodes;
  const minimum = (value) => {
    mn["catalog-min-rating"].value = value;
    mn["catalog-min-rating"].listeners.change();
  };
  const minimumIds = (list) => mn[list].children.filter((card) => !card.hidden).map((card) => card.dataset.filmId);
  minimum("1");
  assert.deepEqual(minimumIds("watchlist"), [402, 401, 400]);
  assert.deepEqual(minimumIds("watched"), [412, 411, 410]);
  minimum("8");
  assert.deepEqual(minimumIds("watchlist"), [402, 401]);
  assert.equal(mn["watchlist-count"].textContent, "Найдено: 2 из 4");
  minimum("10");
  assert.deepEqual(minimumIds("watchlist"), [402]);
  assert.deepEqual(minimumIds("watched"), [412]);
  for (const invalidMinimum of ["0", "11", "1.5", "abc"]) {
    minimum(invalidMinimum);
    assert(mn["catalog-rating-error"].textContent);
    assert.equal(mn["catalog-min-rating"].attrs["aria-invalid"], "true");
    assert.deepEqual(minimumIds("watchlist"), [402]);
  }
  minimum("");
  assert.equal(mn["catalog-rating-error"].textContent, "");
  assert.equal(mn["catalog-min-rating"].attrs["aria-invalid"], undefined);
  assert.deepEqual(minimumIds("watchlist"), [403, 402, 401, 400]);
  mn["catalog-query"].value = "Бета";
  minimum("8"); // Набранное, но не отправленное название не применяется.
  assert.deepEqual(minimumIds("watchlist"), [402, 401]);
  mn["catalog-year-to"].value = "2010";
  mn["catalog-year-to"].listeners.change();
  assert.deepEqual(minimumIds("watchlist"), [401]);
  assert.deepEqual(minimumIds("watched"), [411]);
  mn["catalog-search-form"].listeners.submit({ preventDefault() {} });
  assert.deepEqual(minimumIds("watchlist"), [401]);
  minimum("10");
  assert.deepEqual(minimumIds("watchlist"), []);
  assert.equal(mn["watchlist-empty"].hidden, false);
  assert.equal(mn["watchlist-empty"].textContent, "В этом списке нет фильмов по текущим условиям. Измените поиск или сбросьте фильтры");
  mn["catalog-search-reset"].listeners.click();
  assert.deepEqual(minimumIds("watchlist"), []); // Оба фильтра сохраняются.
  mn["catalog-year-to"].value = "1990";
  mn["catalog-year-from"].value = "2020";
  minimum("1"); // Нельзя частично применить оценку при неверном диапазоне.
  assert.deepEqual(minimumIds("watchlist"), []);
  assert(mn["catalog-search-status"].textContent.includes("оценка: 10"));
  mn["catalog-year-from"].value = "";
  mn["catalog-year-to"].value = "";
  minimum("8");
  assert.deepEqual(minimumIds("watchlist"), [402, 401]);
  assert.equal(minimumPage.writes(), 0);
  assert.equal(minimumPage.values.get("kinova.catalog"), minimumRaw);
  assert.equal(minimumPage.networkCalls(), 0);
  let minimumCard = mn.watchlist.children.find((card) => card.dataset.filmId === 401);
  minimumCard.children[5].listeners.click();
  minimumCard = mn.watchlist.children.find((card) => card.dataset.filmId === 401);
  const minimumDraft = minimumCard.children[6];
  minimumDraft.children[5].value = "Не терять при смене фильтра";
  minimum("10");
  assert.equal(minimumCard.hidden, true);
  minimum("8");
  assert.equal(minimumCard.children[6], minimumDraft);
  assert.equal(minimumDraft.children[5].value, "Не терять при смене фильтра");
  minimumDraft.children[2].value = "7";
  await minimumDraft.listeners.submit({ preventDefault() {} });
  assert.deepEqual(minimumIds("watchlist"), [402]);
  assert.equal(mn["watchlist-count"].textContent, "Найдено: 1 из 4");
  assert.equal(JSON.parse(minimumPage.values.get("kinova.catalog")).films.find((film) => film.id === 401).personalRating, 7);
  await mn.watchlist.children.find((card) => card.dataset.filmId === 402).children[3].listeners.click();
  assert.deepEqual(minimumIds("watchlist"), []);
  assert.deepEqual(minimumIds("watched"), [402, 412, 411]);
  const minimumReload = storagePage(minimumPage.values.get("kinova.catalog"));
  assert.equal(minimumReload.nodes["catalog-min-rating"].value, "");
  assert.equal(minimumReload.nodes["watchlist-count"].textContent, "3");
  emptyYearPage.nodes["catalog-min-rating"].value = "10";
  emptyYearPage.nodes["catalog-min-rating"].listeners.change();
  assert.equal(emptyYearPage.nodes["watchlist-empty"].textContent, "Пока нет фильмов. Добавьте фильм из поиска");

  // Сортировка меняет только порядок существующих карточек, не записи каталога.
  const sortRaw = JSON.stringify({ version: 2, films: ["planned", "watched"].flatMap((status, index) => [
    { nameRu: "Бета", year: 2010, personalRating: 8 },
    { nameRu: "альфа", year: 2000, personalRating: 1 },
    { nameRu: "Альфа", year: 2010, personalRating: 8 },
    { nameRu: null, nameOriginal: "Гамма", year: null, personalRating: null },
    { nameRu: null, nameOriginal: null, year: 2020, personalRating: 10 },
  ].map((film, offset) => ({ ...validFilm, ...film, id: 500 + index * 10 + offset, status }))) });
  const sortPage = storagePage(sortRaw);
  const sn = sortPage.nodes;
  const sortBy = (value) => { sn["catalog-sort"].value = value; sn["catalog-sort"].listeners.change(); };
  const sortIds = (list, visible = false) => sn[list].children.filter((card) => !visible || !card.hidden).map((card) => card.dataset.filmId);
  const originalObjects = vm.runInContext('Array.from(catalog.values())', sortPage.context);
  const originalData = JSON.stringify(originalObjects);
  const expectedSorts = {
    "title-asc": [502, 501, 504, 500, 503], "title-desc": [503, 500, 504, 502, 501],
    "year-asc": [501, 502, 500, 504, 503], "year-desc": [504, 502, 500, 501, 503],
    "rating-asc": [501, 502, 500, 504, 503], "rating-desc": [504, 502, 500, 501, 503],
    original: [504, 503, 502, 501, 500],
  };
  const exportSort = async () => {
    let exported;
    sortPage.context.Blob = Blob;
    sortPage.context.URL = class extends URL {
      static createObjectURL(blob) { exported = blob; return "blob:sort-test"; }
      static revokeObjectURL() {}
    };
    sortPage.context.setTimeout = (callback) => callback();
    sortPage.context.document.body = { append() {} };
    sortPage.context.document.createElement = () => ({ click() {}, remove() {} });
    sn["catalog-export"].listeners.click();
    return exported.text();
  };
  const beforeSortExport = await exportSort();
  sortPage.context.document.createElement = element;
  sn.watchlist.children.find((card) => card.dataset.filmId === 501).children[5].listeners.click();
  const sortDraft = sn.watchlist.children.find((card) => card.dataset.filmId === 501).children[6];
  sortDraft.children[5].value = "Черновик при сортировке";
  for (const [mode, expectedIds] of Object.entries(expectedSorts)) {
    sortBy(mode);
    assert.deepEqual(sortIds("watchlist"), expectedIds);
    assert.deepEqual(sortIds("watched"), expectedIds.map((id) => id + 10));
    assert.equal(sn["watchlist-count"].textContent, "5");
    assert.equal(sn.watchlist.children.find((card) => card.dataset.filmId === 501).children[6], sortDraft);
    assert.equal(JSON.stringify(vm.runInContext('Array.from(catalog.values())', sortPage.context)), originalData);
    const currentObjects = vm.runInContext('Array.from(catalog.values())', sortPage.context);
    currentObjects.forEach((film, index) => assert.equal(film, originalObjects[index]));
    assert.equal(await exportSort(), beforeSortExport);
  }
  assert.equal(sortDraft.children[5].value, "Черновик при сортировке");
  sn["catalog-query"].value = "альфа"; // Сортировка не отправляет новый запрос.
  sortBy("year-desc");
  assert.equal(sortIds("watchlist", true).length, 5);
  sn["catalog-search-form"].listeners.submit({ preventDefault() {} });
  sn["catalog-year-from"].value = "2000";
  sn["catalog-year-to"].value = "2010";
  sn["catalog-min-rating"].value = "8";
  sn["catalog-min-rating"].listeners.change();
  assert.deepEqual(sortIds("watchlist", true), [502]);
  assert.deepEqual(sortIds("watched", true), [512]);
  assert.equal(await exportSort(), beforeSortExport); // Экспорт полон даже при фильтрации.
  sn["catalog-search-reset"].listeners.click();
  assert.deepEqual(sortIds("watchlist", true), [502, 500]);
  assert.equal(sn["catalog-sort"].value, "year-desc");
  sortBy("unknown");
  assert.equal(sn["catalog-sort"].value, "year-desc");
  assert.equal(sortPage.writes(), 0);
  assert.equal(sortPage.values.get("kinova.catalog"), sortRaw);
  assert.equal(sortPage.networkCalls(), 0);
  const sortReload = storagePage(sortPage.values.get("kinova.catalog"));
  assert.deepEqual(sortReload.nodes.watchlist.children.map((card) => card.dataset.filmId), expectedSorts.original);
  emptyYearPage.nodes["catalog-sort"].value = "title-asc";
  emptyYearPage.nodes["catalog-sort"].listeners.change();
  assert.equal(emptyYearPage.nodes["watchlist-empty"].textContent, "Пока нет фильмов. Добавьте фильм из поиска");

  // Сброс сохраняет применённый поиск и неотправленный текст, снимает ошибки.
  const resetFilters = (page) => page.nodes["catalog-filters-reset"].listeners.click({ currentTarget: page.nodes["catalog-filters-reset"] });
  sn["catalog-query"].value = "Неотправленный запрос";
  sn["catalog-year-from"].value = "2020";
  sn["catalog-year-to"].value = "2000";
  sn["catalog-min-rating"].value = "11";
  sn["catalog-min-rating"].listeners.change();
  assert(sn["catalog-year-error"].textContent);
  assert(sn["catalog-rating-error"].textContent);
  const exportBeforeReset = await exportSort();
  resetFilters(sortPage);
  assert.equal(sn["catalog-query"].value, "Неотправленный запрос");
  assert.equal(sn["catalog-filters-reset"].focused, true);
  for (const id of ["catalog-year-from", "catalog-year-to", "catalog-min-rating"]) {
    assert.equal(sn[id].value, "");
    assert.equal(sn[id].attrs["aria-invalid"], undefined);
  }
  assert.equal(sn["catalog-sort"].value, "original");
  assert.equal(sn["catalog-year-error"].textContent, "");
  assert.equal(sn["catalog-rating-error"].textContent, "");
  assert.deepEqual(sortIds("watchlist", true), expectedSorts.original);
  assert.equal(await exportSort(), exportBeforeReset);
  sn["catalog-query"].value = "Альфа";
  sn["catalog-search-form"].listeners.submit({ preventDefault() {} });
  sn["catalog-query"].value = "Бета";
  sortBy("rating-desc");
  resetFilters(sortPage);
  assert.equal(sn["catalog-query"].value, "Бета");
  assert.deepEqual(sortIds("watchlist", true), [502, 501]);
  assert.equal(sn["watchlist-count"].textContent, "Найдено: 2 из 5");
  sn["catalog-search-reset"].listeners.click();
  assert.deepEqual(sortIds("watchlist", true), expectedSorts.original);
  assert.equal(sortPage.writes(), 0);
  assert.equal(sortPage.networkCalls(), 0);
  resetFilters(emptyYearPage);
  assert.equal(emptyYearPage.nodes["watchlist-empty"].textContent, "Пока нет фильмов. Добавьте фильм из поиска");

  // Все операции каталога пересчитывают совместные условия без сброса поиска.
  const operations = storagePage(JSON.stringify({ version: 2, films: [
    { ...validFilm, id: 601, nameRu: "Тест Б", personalRating: 8 },
    { ...validFilm, id: 602, nameRu: "Тест А", personalRating: 9, status: "watched" },
  ] }));
  const on = operations.nodes;
  assert.equal(storagePage().nodes["catalog-search-status"].textContent,
    "Показаны все сохранённые фильмы. Хочу посмотреть: найдено 0 из 0. Просмотрено: найдено 0 из 0.");
  const assertResults = (planned, watched) => assert(on["catalog-search-status"].textContent.endsWith(
    `Хочу посмотреть: найдено ${planned}. Просмотрено: найдено ${watched}.`
  ));
  assertResults("1 из 1", "1 из 1");
  assert.match(read("index.html"), /id="catalog-search-status"[^>]*role="status"[^>]*aria-live="polite"/);
  const operationIds = (list) => on[list].children.filter((card) => !card.hidden).map((card) => card.dataset.filmId);
  on["catalog-query"].value = "Тест";
  on["catalog-search-form"].listeners.submit({ preventDefault() {} });
  on["catalog-year-from"].value = "2000";
  on["catalog-year-to"].value = "2010";
  on["catalog-min-rating"].value = "8";
  on["catalog-min-rating"].listeners.change();
  on["catalog-sort"].value = "title-asc";
  on["catalog-sort"].listeners.change();
  await vm.runInContext('addToCatalog({ id: 603, nameRu: "Тест В", year: 2005 }, "planned")', operations.context);
  assert.deepEqual(operationIds("watchlist"), [601]); // Новая запись ещё без личной оценки.
  assert.equal(on["watchlist-count"].textContent, "Найдено: 1 из 2");
  assertResults("1 из 2", "1 из 1");
  await on.watchlist.children.find((card) => card.dataset.filmId === 601).children[3].listeners.click();
  assertResults("0 из 1", "2 из 2");
  assert.deepEqual(operationIds("watched"), [602, 601]);
  on.watched.children.find((card) => card.dataset.filmId === 601).children[5].listeners.click();
  let operationsEditor = on.watched.children.find((card) => card.dataset.filmId === 601).children[6];
  operationsEditor.children[2].value = "7";
  await operationsEditor.listeners.submit({ preventDefault() {} });
  assert.deepEqual(operationIds("watched"), [602]);
  assertResults("0 из 1", "1 из 2");
  on.watched.children.find((card) => card.dataset.filmId === 602).children[5].listeners.click();
  operationsEditor = on.watched.children.find((card) => card.dataset.filmId === 602).children[6];
  operationsEditor.children[5].value = "Черновик до удаления и импорта";
  await vm.runInContext('deleteFilm(601)', operations.context);
  assertResults("0 из 1", "1 из 1");
  assert.equal(on["catalog-undo-panel"].hidden, false);
  resetFilters(operations);
  assert.equal(on["catalog-undo-panel"].hidden, false);
  on["catalog-min-rating"].value = "8";
  on["catalog-year-from"].value = "2000";
  on["catalog-year-to"].value = "2010";
  on["catalog-min-rating"].listeners.change();
  on["catalog-sort"].value = "title-asc";
  on["catalog-sort"].listeners.change();
  await on["catalog-undo"].listeners.click();
  assert.deepEqual(operationIds("watched"), [602]); // Восстановлен с оценкой 7, потому скрыт.
  assert.equal(on.watched.children.find((card) => card.dataset.filmId === 602).children[6], operationsEditor);
  assert.equal(operationsEditor.children[5].value, "Черновик до удаления и импорта");
  assert.equal(on["catalog-import-choose"].disabled, true);
  await operationsEditor.listeners.submit({ preventDefault() {} }); // Существующая защита: импорт только после закрытия редактора.
  const operationImport = JSON.stringify({ version: 2, films: [
    { ...validFilm, id: 604, nameRu: "Тест Г", personalRating: 10 },
    { ...validFilm, id: 605, nameRu: "Другой", personalRating: 10 },
  ] });
  on["catalog-query"].value = "Неотправленный текст";
  on["catalog-import-file"].files = [{ name: "step4.json", size: 500, text: async () => operationImport }];
  await on["catalog-import-file"].listeners.change();
  await on["catalog-import-confirm"].listeners.click();
  assert.deepEqual(operationIds("watchlist"), [604]);
  assert.deepEqual(operationIds("watched"), [602]);
  assert.equal(on["catalog-query"].value, "Неотправленный текст");
  assert.equal(on["catalog-sort"].value, "title-asc");
  assert.equal(on["watchlist-count"].textContent, "Найдено: 1 из 3");
  assert.equal(JSON.parse(operations.values.get("kinova.catalog")).films.find((film) => film.id === 602).review, "Черновик до удаления и импорта");
  assert.equal(operations.networkCalls(), 0);
  const operationsReload = storagePage(operations.values.get("kinova.catalog"));
  assert.equal(operationsReload.nodes["watchlist-count"].textContent, "3");
  assert.equal(operationsReload.nodes["watched-count"].textContent, "2");

  // Выгрузка всех сохранённых данных, без черновика и без сети.
  const exportRaw = JSON.stringify({ version: 2, films: [
    { ...validFilm, personalRating: 8, review: "Сохранённый отзыв", unexpectedField: "do-not-export" },
    { ...validFilm, id: 12, nameRu: "Другой фильм", status: "watched", personalRating: 10, review: "Вторая запись" },
  ] });
  const exportPage = storagePage(exportRaw);
  const links = [];
  const blobs = [];
  const released = [];
  const cleanup = [];
  let failDownload = false;
  const mockURL = class extends URL {
    static createObjectURL(blob) { blobs.push(blob); return `blob:test-${blobs.length}`; }
    static revokeObjectURL(url) { released.push(url); }
  };
  exportPage.context.URL = mockURL;
  exportPage.context.Blob = Blob;
  exportPage.context.Date = class extends Date { constructor() { super(2026, 10, 27, 23, 30); } };
  exportPage.context.setTimeout = (callback) => { cleanup.push(callback); };
  exportPage.context.document.body = { append(link) { links.push(link); } };
  const createElement = exportPage.context.document.createElement;
  exportPage.context.document.createElement = (tag) => {
    const item = createElement(tag);
    if (tag === "a") {
      item.click = () => { if (failDownload) throw new Error("download failed"); item.clicked = true; };
      item.remove = () => { item.removed = true; };
    }
    return item;
  };
  exportPage.nodes.watchlist.children[0].children[5].listeners.click();
  const exportDraft = exportPage.nodes.watchlist.children[0].children[6];
  exportDraft.children[5].value = "Несохранённый черновик";
  exportPage.nodes["catalog-query"].value = "Другой";
  exportPage.nodes["catalog-search-form"].listeners.submit({ preventDefault() {} });
  assert.equal(exportPage.nodes.watchlist.children[0].hidden, true);
  exportPage.nodes["catalog-export"].listeners.click();
  const downloaded = JSON.parse(await blobs[0].text());
  assert.equal(downloaded.version, 2);
  assert.deepEqual(downloaded.films.map((film) => film.id), [11, 12]);
  assert.equal(downloaded.films[0].personalRating, 8);
  assert.equal(downloaded.films[0].review, "Сохранённый отзыв");
  assert.equal(downloaded.films[1].status, "watched");
  assert.equal(downloaded.films[1].personalRating, 10);
  assert(!("unexpectedField" in downloaded.films[0]));
  assert.equal(links[0].download, "kinova-catalog-2026-11-27.json");
  assert.equal(links[0].clicked, true);
  assert.equal(links[0].removed, true);
  assert.equal(blobs[0].type, "application/json;charset=utf-8");
  assert.equal(exportPage.values.get("kinova.catalog"), exportRaw);
  assert.equal(exportPage.values.get("unrelated"), "keep");
  assert.equal(exportPage.nodes.watchlist.children[0].children[6], exportDraft);
  assert.equal(exportDraft.children[5].value, "Несохранённый черновик");
  assert.equal(exportPage.writes(), 0);
  assert.equal(exportPage.networkCalls(), 0);
  cleanup.shift()();
  assert.deepEqual(released, ["blob:test-1"]);
  failDownload = true;
  exportPage.nodes["catalog-export"].listeners.click();
  assert.equal(exportPage.nodes["catalog-export-status"].textContent, "Не удалось подготовить файл. Попробуйте ещё раз");
  assert.equal(links[1].removed, true);
  cleanup.shift()();
  assert.equal(released.length, 2);
  failDownload = false;
  exportPage.nodes["catalog-export"].listeners.click();
  assert(exportPage.nodes["catalog-export-status"].textContent.startsWith("Файл подготовлен"));
  cleanup.shift()();
  const emptyExport = storagePage(null);
  emptyExport.context.Blob = Blob;
  emptyExport.context.URL = mockURL;
  emptyExport.context.setTimeout = (callback) => cleanup.push(callback);
  emptyExport.context.document.body = exportPage.context.document.body;
  emptyExport.context.document.createElement = exportPage.context.document.createElement;
  emptyExport.nodes["catalog-export"].listeners.click();
  assert.equal(JSON.parse(await blobs[blobs.length - 1].text()).films.length, 0);
  cleanup.shift()();
  const lockedExport = storagePage("{broken");
  assert.equal(lockedExport.nodes["catalog-export"].disabled, true);
  lockedExport.nodes["catalog-export"].listeners.click();
  assert.equal(lockedExport.values.get("kinova.catalog"), "{broken");

  const previewRaw = JSON.stringify({ version: 2, films: [validFilm] });
  const importPage = storagePage(previewRaw);
  let reads = 0;
  const chooseFile = async (content, options = {}) => {
    importPage.nodes["catalog-import-file"].files = [{
      name: options.name || "catalog.json", size: options.size ?? 100,
      text: async () => { reads++; if (options.error) throw new Error("read failed"); return content; },
    }];
    await importPage.nodes["catalog-import-file"].listeners.change();
  };
  const importData = JSON.stringify({ version: 2, films: [
    { ...validFilm, personalRating: 3, review: "Из файла" },
    { ...validFilm, id: 22, status: "watched", personalRating: 9, review: "Новый" },
    { ...validFilm, id: 22, status: "planned", personalRating: 1 },
  ] });
  await chooseFile(importData, { name: "<b>Каталог</b>.json" });
  assert.equal(importPage.nodes["catalog-import-preview"].hidden, false);
  assert.equal(importPage.nodes["catalog-import-name"].textContent, "Файл: <b>Каталог</b>.json");
  assert.equal(importPage.nodes["catalog-import-name"].children.length, 0);
  assert.equal(importPage.nodes["catalog-import-summary"].textContent, "Уникальных фильмов: 2. Добавится: 1. Уже есть: 1. Повторов в файле пропущено: 1.");
  assert.equal(importPage.nodes["catalog-import-title"].focused, true);
  assert.equal(importPage.nodes["catalog-import-file"].value, "");
  assert.equal(importPage.nodes.watchlist.children[0].children[3].disabled, true);
  assert.equal(importPage.nodes.watchlist.children[0].children[5].disabled, true);
  await vm.runInContext('addToCatalog({ id: 99 }, "planned"); moveFilm(11, "watched"); openRatingEditor(11);', importPage.context);
  assert.equal(importPage.nodes.watchlist.children.length, 1);
  assert.equal(importPage.nodes.watched.children.length, 0);
  assert.equal(importPage.values.get("kinova.catalog"), previewRaw);
  assert.equal(importPage.writes(), 0);
  importPage.nodes["catalog-import-cancel"].listeners.click();
  assert.equal(importPage.nodes["catalog-import-preview"].hidden, true);
  assert.equal(importPage.nodes["catalog-import-choose"].focused, true);
  assert.equal(importPage.nodes.watchlist.children[0].children[3].disabled, false);
  await chooseFile(importData);
  assert.equal(reads, 2); // Повторный выбор того же файла.
  importPage.nodes["catalog-import-cancel"].listeners.click();
  const beforeBigFile = reads;
  await chooseFile("not read", { size: 5242881 });
  assert.equal(reads, beforeBigFile);
  assert(importPage.nodes["catalog-import-status"].textContent.startsWith("Файл больше 5 МиБ"));
  for (const bad of ["{broken", JSON.stringify({ version: 3, films: [] }), JSON.stringify({ version: 2, films: [validFilm, { ...validFilm, review: "я".repeat(501) }] })]) {
    await chooseFile(bad);
    assert.equal(importPage.nodes["catalog-import-preview"].hidden, true);
    assert(importPage.nodes["catalog-import-status"].textContent.startsWith("Не удалось импортировать каталог"));
    assert.equal(importPage.values.get("kinova.catalog"), previewRaw);
  }
  await chooseFile("", { error: true });
  assert.equal(importPage.nodes["catalog-import-status"].textContent, "Не удалось прочитать файл. Выберите его ещё раз");
  await chooseFile('\uFEFF' + JSON.stringify({ version: 1, films: [validFilm] }), { size: 5242880 });
  assert.equal(importPage.nodes["catalog-import-status"].textContent, "Новых фильмов нет");
  assert.equal(vm.runInContext('pendingImport.films.get(11).personalRating', importPage.context), null);
  importPage.nodes["catalog-import-cancel"].listeners.click();
  await chooseFile(JSON.stringify({ version: 2, films: [] }));
  assert.equal(importPage.nodes["catalog-import-status"].textContent, "Новых фильмов нет");
  importPage.nodes["catalog-import-cancel"].listeners.click();
  importPage.nodes.watchlist.children[0].children[5].listeners.click();
  assert.equal(importPage.nodes["catalog-import-choose"].disabled, true);
  const beforeEditorRead = reads;
  await chooseFile(importData);
  assert.equal(reads, beforeEditorRead);
  assert.match(importPage.nodes.watchlist.children[0].children[6].className, /(?:^|\s)rating-form(?:\s|$)/);
  assert.equal(importPage.networkCalls(), 0);
  assert.equal(importPage.writes(), 0);
  assert.equal(importPage.values.get("unrelated"), "keep");

  const cancelReadingPage = storagePage(null);
  let finishReading;
  cancelReadingPage.nodes["catalog-import-file"].files = [{ name: "slow.json", size: 100, text: () => new Promise((resolve) => { finishReading = resolve; }) }];
  const reading = cancelReadingPage.nodes["catalog-import-file"].listeners.change();
  assert.equal(cancelReadingPage.nodes["catalog-import-choose"].disabled, true);
  cancelReadingPage.nodes["catalog-import-cancel"].listeners.click();
  finishReading(importData);
  await reading;
  assert.equal(cancelReadingPage.nodes["catalog-import-preview"].hidden, true);
  assert.equal(cancelReadingPage.writes(), 0);

  const loadImport = async (page, content) => {
    page.nodes["catalog-import-file"].files = [{ name: "copy.json", size: 500, text: async () => content }];
    await page.nodes["catalog-import-file"].listeners.change();
  };
  const confirmPage = storagePage(JSON.stringify({ version: 2, films: [{ ...validFilm, personalRating: 8, review: "Текущий отзыв" }] }));
  const confirmRaw = confirmPage.values.get("kinova.catalog");
  confirmPage.nodes["catalog-query"].value = "скрыть всё";
  confirmPage.nodes["catalog-search-form"].listeners.submit({ preventDefault() {} });
  await loadImport(confirmPage, importData);
  assert.equal(confirmPage.nodes["catalog-import-confirm"].disabled, false);
  confirmPage.failWrite(true);
  await confirmPage.nodes["catalog-import-confirm"].listeners.click();
  assert.equal(confirmPage.values.get("kinova.catalog"), confirmRaw);
  assert.equal(confirmPage.nodes.watchlist.children.length, 1);
  assert.equal(confirmPage.nodes["catalog-import-preview"].hidden, false);
  assert.equal(confirmPage.nodes["catalog-import-confirm"].disabled, false);
  const writesBeforeSuccess = confirmPage.writes();
  confirmPage.failWrite(false);
  await confirmPage.nodes["catalog-import-confirm"].listeners.click();
  assert.equal(confirmPage.writes(), writesBeforeSuccess + 1);
  const merged = JSON.parse(confirmPage.values.get("kinova.catalog"));
  assert.deepEqual(merged.films.map((film) => film.id), [11, 22]);
  assert.equal(merged.films[0].personalRating, 8);
  assert.equal(merged.films[0].review, "Текущий отзыв");
  assert.equal(merged.films[0].status, "planned");
  assert.equal(merged.films[1].personalRating, 9);
  assert.equal(merged.films[1].review, "Новый");
  assert.equal(merged.films[1].status, "watched");
  assert.equal(confirmPage.nodes["catalog-query"].value, "скрыть всё");
  assert.equal(confirmPage.nodes.watchlist.children[0].hidden, true);
  assert.equal(confirmPage.nodes["catalog-import-preview"].hidden, true);
  assert.equal(confirmPage.nodes["catalog-title"].focused, true);
  assert.equal(confirmPage.nodes["catalog-import-status"].textContent, "Добавлено фильмов: 1. Уже были в каталоге: 1");
  const successfulWrites = confirmPage.writes();
  await confirmPage.nodes["catalog-import-confirm"].listeners.click();
  assert.equal(confirmPage.writes(), successfulWrites);
  await loadImport(confirmPage, importData);
  assert.equal(confirmPage.nodes["catalog-import-status"].textContent, "Новых фильмов нет");
  assert.equal(confirmPage.nodes["catalog-import-confirm"].disabled, true);
  await confirmPage.nodes["catalog-import-confirm"].listeners.click();
  assert.equal(confirmPage.writes(), successfulWrites);
  assert.equal(confirmPage.networkCalls(), 0);
  const mergedReloaded = storagePage(confirmPage.values.get("kinova.catalog"));
  assert.equal(mergedReloaded.nodes["watchlist-count"].textContent, "1");
  assert.equal(mergedReloaded.nodes["watched-count"].textContent, "1");
  assert.equal(mergedReloaded.nodes.watched.children[0].children[4].textContent, "Моя оценка: 9 из 10");

  const emptyTarget = storagePage(null);
  await loadImport(emptyTarget, JSON.stringify({ version: 1, films: [validFilm, { ...validFilm, id: 33 }] }));
  await emptyTarget.nodes["catalog-import-confirm"].listeners.click();
  const oldVersionImported = JSON.parse(emptyTarget.values.get("kinova.catalog"));
  assert.equal(oldVersionImported.version, 2);
  assert.deepEqual(emptyTarget.nodes.watchlist.children.map((card) => card.dataset.filmId), [33, 11]);
  assert.equal(oldVersionImported.films[0].personalRating, null);
  assert.equal(oldVersionImported.films[0].review, "");

  const changedTab = storagePage(previewRaw);
  await loadImport(changedTab, importData);
  const otherTabRaw = JSON.stringify({ version: 2, films: [{ ...validFilm, review: "Из другой вкладки" }] });
  changedTab.values.set("kinova.catalog", otherTabRaw);
  await changedTab.nodes["catalog-import-confirm"].listeners.click();
  assert.equal(changedTab.values.get("kinova.catalog"), otherTabRaw);
  assert.equal(changedTab.writes(), 0);
  assert.equal(changedTab.nodes["catalog-import-preview"].hidden, true);
  assert(changedTab.nodes["storage-status"].textContent.includes("Перезагрузите страницу"));
  assert.equal(changedTab.nodes.watchlist.children[0].children[3].disabled, true);
  assert.equal(changedTab.nodes["catalog-export"].disabled, true);


  // Два независимых документа используют одно хранилище и один менеджер блокировок.
  const twoTabs = () => {
    const shared = { values: new Map(), locks: createLockManager() };
    return [storagePage(previewRaw, false, shared), storagePage(null, false, shared)];
  };
  const addFromTab = (page, id) => vm.runInContext(`addToCatalog({ id: ${id} }, "planned")`, page.context);
  const assertConflict = (tab, savedRaw, previousWrites = 0) => {
    assert.equal(tab.values.get("kinova.catalog"), savedRaw);
    assert.equal(tab.writes(), previousWrites);
    assert.match(tab.nodes["storage-status"].textContent, /Перезагрузите страницу/);
    assert.equal(tab.nodes["storage-status"].focused, true);
    assert.equal(tab.nodes["catalog-status"].textContent, "");
  };
  for (const action of ["add", "move", "rating", "review", "delete", "undo", "import-before", "import-preview"]) {
    const [older, newer] = twoTabs();
    let editor;
    if (action === "rating" || action === "review") {
      vm.runInContext("openRatingEditor(11)", older.context);
      editor = older.nodes.watchlist.children[0].children[6];
      if (action === "rating") editor.children[2].value = "9";
      else editor.children[5].value = "Новый отзыв";
    }
    if (action === "undo") {
      await vm.runInContext("deleteFilm(11)", older.context);
      const shared = { values: older.values, locks: newer.context.navigator.locks };
      await addFromTab(storagePage(null, false, shared), 303);
    } else {
      if (action === "import-preview") await loadImport(older, importData);
      await addFromTab(newer, 303);
    }
    const raw = older.values.get("kinova.catalog");
    const writes = older.writes();
    assert(JSON.parse(raw).films.some((film) => film.id === 303));
    if (action === "add") await addFromTab(older, 304);
    if (action === "move") await vm.runInContext('moveFilm(11, "watched")', older.context);
    if (editor) await editor.listeners.submit({ preventDefault() {} });
    if (action === "delete") await vm.runInContext("deleteFilm(11)", older.context);
    if (action === "undo") await older.nodes["catalog-undo"].listeners.click();
    if (action === "import-before") await loadImport(older, importData);
    if (action === "import-preview") await older.nodes["catalog-import-confirm"].listeners.click();
    assertConflict(older, raw, writes);
    if (action.startsWith("import")) assert.equal(older.nodes["catalog-import-preview"].hidden, true);
    if (editor) assert.equal(older.nodes.watchlist.children[0].children[6], editor);
  }

  const [readingTab, writingTab] = twoTabs();
  let finishFile;
  const readingFile = new Promise((resolve) => { finishFile = resolve; });
  readingTab.nodes["catalog-import-file"].files = [{ name: "copy.json", size: 500, text: () => readingFile }];
  const readingInProgress = readingTab.nodes["catalog-import-file"].listeners.change();
  await addFromTab(writingTab, 303);
  const rawDuringRead = writingTab.values.get("kinova.catalog");
  finishFile(importData);
  await readingInProgress;
  assertConflict(readingTab, rawDuringRead);
  assert.equal(readingTab.nodes["catalog-import-preview"].hidden, true);

  const [firstWriter, secondWriter] = twoTabs();
  await Promise.all([addFromTab(firstWriter, 303), addFromTab(secondWriter, 304)]);
  assert.equal(firstWriter.writes() + secondWriter.writes(), 1);
  const rejectedWriter = firstWriter.writes() === 0 ? firstWriter : secondWriter;
  assert.match(rejectedWriter.nodes["storage-status"].textContent, /Повторите действие|Перезагрузите страницу/);
  const concurrentRaw = firstWriter.values.get("kinova.catalog");
  await addFromTab(rejectedWriter, 305);
  assertConflict(rejectedWriter, concurrentRaw);

  const readError = storagePage(previewRaw);
  readError.failRead(true);
  await addFromTab(readError, 303);
  assert.equal(readError.writes(), 0);
  assert.equal(readError.values.get("kinova.catalog"), previewRaw);
  assert.match(readError.nodes["storage-status"].textContent, /Не удалось проверить хранилище/);
  readError.failRead(false);
  await addFromTab(readError, 303);
  assert.equal(readError.writes(), 1);

  for (const locks of [{}, { async request() { throw new Error("denied"); } }]) {
    const unavailable = storagePage(previewRaw, false, { locks });
    await addFromTab(unavailable, 303);
    assert.equal(unavailable.writes(), 0);
    assert.equal(unavailable.values.get("kinova.catalog"), previewRaw);
    assert.match(unavailable.nodes["storage-status"].textContent, /Безопасное сохранение недоступно|Не удалось начать безопасное сохранение/);
  }

  // Полный перенос именно сформированного экспорта в независимый каталог.
  const transfer = storagePage(null);
  const exportedJson = await blobs[0].text();
  transfer.respond(async () => ({ ok: true, json: async () => ({ films: [{ id: 11 }, { id: 12 }] }) }));
  transfer.nodes.query.value = "фильм";
  await transfer.nodes["search-form"].listeners.submit({ preventDefault() {} });
  const callsBeforeTransfer = transfer.networkCalls();
  await loadImport(transfer, exportedJson);
  assert.equal(transfer.writes(), 0);
  await transfer.nodes["catalog-import-confirm"].listeners.click();
  const transferredRaw = transfer.values.get("kinova.catalog");
  assert.deepEqual(JSON.parse(transferredRaw), downloaded);
  assert.equal(transfer.writes(), 1);
  assert.equal(transfer.networkCalls(), callsBeforeTransfer);
  assert.equal(transfer.nodes.results.children[0].children[3].textContent, "В списке „Хочу посмотреть“");
  assert.equal(transfer.nodes.results.children[1].children[3].textContent, "В списке „Просмотрено“");
  const reopenedTransfer = storagePage(transferredRaw);
  assert.equal(reopenedTransfer.nodes.watchlist.children[0].children[4].textContent, "Моя оценка: 8 из 10");
  assert.equal(reopenedTransfer.nodes.watchlist.children[0].children[6].textContent, "Мой отзыв: Сохранённый отзыв");
  assert.equal(reopenedTransfer.nodes.watched.children[0].children[4].textContent, "Моя оценка: 10 из 10");
  assert.equal(reopenedTransfer.nodes.watched.children[0].children[6].textContent, "Мой отзыв: Вторая запись");
  await loadImport(reopenedTransfer, exportedJson);
  assert.equal(reopenedTransfer.nodes["catalog-import-confirm"].disabled, true);
  await reopenedTransfer.nodes["catalog-import-confirm"].listeners.click();
  assert.equal(reopenedTransfer.writes(), 0);
  assert.equal(reopenedTransfer.values.get("kinova.catalog"), transferredRaw);
  assert.equal(reopenedTransfer.values.get("unrelated"), "keep");

  const deletionRows = [
    { ...validFilm, id: 201, nameRu: "Одинаковое название", personalRating: 7, review: "Первый" },
    { ...validFilm, id: 202, nameRu: "Средний фильм", personalRating: 9, review: "Вернуть отзыв" },
    { ...validFilm, id: 203, nameRu: "Одинаковое название", personalRating: 8, review: "Третий" },
    { ...validFilm, id: 204, nameRu: "Просмотренный", status: "watched", personalRating: 10, review: "Просмотрен" },
  ];
  const deletionPage = storagePage(JSON.stringify({ version: 2, films: deletionRows }));
  const deleteButton = (page, list, id) => page.nodes[list].children.find((card) => card.dataset.filmId === id).children.find((child) => child.dataset?.action === "delete");
  const idsIn = (page, list) => page.nodes[list].children.map((card) => card.dataset.filmId);
  const middleDelete = deleteButton(deletionPage, "watchlist", 202).listeners.click;
  await middleDelete();
  await middleDelete();
  assert.deepEqual(idsIn(deletionPage, "watchlist"), [203, 201]);
  assert.equal(deletionPage.nodes["watchlist-count"].textContent, "2");
  assert.equal(deletionPage.nodes["catalog-undo-panel"].hidden, false);
  assert.equal(deletionPage.nodes["catalog-undo"].focused, true);
  assert.equal(deletionPage.nodes["catalog-delete-status"].textContent, "Фильм „Средний фильм“ удалён");
  assert.equal(deletionPage.writes(), 1);
  const afterDeletionRaw = deletionPage.values.get("kinova.catalog");
  const deletionReload = storagePage(afterDeletionRaw);
  assert.deepEqual(idsIn(deletionReload, "watchlist"), [203, 201]);
  assert.equal(deletionReload.nodes["catalog-undo-panel"].hidden, true);
  deletionPage.failWrite(true);
  await deletionPage.nodes["catalog-undo"].listeners.click();
  assert.equal(deletionPage.values.get("kinova.catalog"), afterDeletionRaw);
  assert.deepEqual(idsIn(deletionPage, "watchlist"), [203, 201]);
  assert.equal(deletionPage.nodes["catalog-undo-panel"].hidden, false);
  assert(deletionPage.nodes["catalog-delete-status"].textContent.startsWith("Не удалось отменить удаление"));
  deletionPage.failWrite(false);
  await deletionPage.nodes["catalog-undo"].listeners.click();
  assert.deepEqual(idsIn(deletionPage, "watchlist"), [203, 202, 201]);
  assert.equal(deleteButton(deletionPage, "watchlist", 202).focused, true);
  const restoredDeleted = JSON.parse(deletionPage.values.get("kinova.catalog")).films.find((film) => film.id === 202);
  assert.equal(restoredDeleted.personalRating, 9);
  assert.equal(restoredDeleted.review, "Вернуть отзыв");
  const writesAfterUndo = deletionPage.writes();
  await deletionPage.nodes["catalog-undo"].listeners.click();
  assert.equal(deletionPage.writes(), writesAfterUndo);
  const savedBeforeFailedDeletion = deletionPage.values.get("kinova.catalog");
  deletionPage.failWrite(true);
  await deleteButton(deletionPage, "watchlist", 201).listeners.click();
  assert.equal(deletionPage.values.get("kinova.catalog"), savedBeforeFailedDeletion);
  assert.deepEqual(idsIn(deletionPage, "watchlist"), [203, 202, 201]);
  assert(deletionPage.nodes["catalog-delete-status"].textContent.startsWith("Не удалось удалить фильм"));
  deletionPage.failWrite(false);
  await deleteButton(deletionPage, "watched", 204).listeners.click();
  assert.equal(deletionPage.nodes.watched.children.length, 0);
  assert.equal(deletionPage.nodes["watched-empty"].hidden, false);
  await deletionPage.nodes["catalog-undo"].listeners.click();
  assert.equal(deletionPage.nodes.watched.children[0].children[4].textContent, "Моя оценка: 10 из 10");
  assert.equal(deletionPage.nodes.watched.children[0].children[6].textContent, "Мой отзыв: Просмотрен");
  await deleteButton(deletionPage, "watchlist", 201).listeners.click();
  assert.deepEqual(idsIn(deletionPage, "watchlist"), [203, 202]);
  assert.equal(deletionPage.networkCalls(), 0);
  assert.equal(deletionPage.values.get("unrelated"), "keep");
  const conflictingRaw = JSON.stringify({ version: 2, films: [{ ...validFilm, review: "Другая вкладка" }] });
  deletionPage.values.set("kinova.catalog", conflictingRaw);
  const beforeConflict = deletionPage.writes();
  await deletionPage.nodes["catalog-undo"].listeners.click();
  assert.equal(deletionPage.writes(), beforeConflict);
  assert.equal(deletionPage.values.get("kinova.catalog"), conflictingRaw);
  assert.equal(deletionPage.nodes["catalog-undo-panel"].hidden, true);
  assert(deletionPage.nodes["storage-status"].textContent.includes("Перезагрузите страницу"));
  assert.equal(deleteButton(deletionPage, "watchlist", 203).disabled, true);
  const beforeDeleteConflict = storagePage(JSON.stringify({ version: 2, films: deletionRows }));
  beforeDeleteConflict.values.set("kinova.catalog", conflictingRaw);
  await deleteButton(beforeDeleteConflict, "watchlist", 201).listeners.click();
  assert.equal(beforeDeleteConflict.writes(), 0);
  assert.equal(beforeDeleteConflict.values.get("kinova.catalog"), conflictingRaw);

  const compatibilityPage = () => storagePage(JSON.stringify({ version: 2, films: deletionRows }));
  const deleteForCompatibility = (page, id = 202) => deleteButton(page, "watchlist", id).listeners.click();
  const assertUndoAvailable = (page) => {
    assert.equal(page.nodes["catalog-undo-panel"].hidden, false);
    assert.equal(page.nodes["catalog-undo"].disabled, false);
  };
  const searchAfterDelete = compatibilityPage();
  await deleteForCompatibility(searchAfterDelete);
  searchAfterDelete.nodes["catalog-query"].value = "Средний";
  searchAfterDelete.nodes["catalog-search-form"].listeners.submit({ preventDefault() {} });
  assert.equal(searchAfterDelete.nodes["watchlist-count"].textContent, "Найдено: 0 из 2");
  assertUndoAvailable(searchAfterDelete);
  searchAfterDelete.nodes["catalog-search-reset"].listeners.click();
  assertUndoAvailable(searchAfterDelete);
  searchAfterDelete.nodes["catalog-query"].value = "Средний";
  searchAfterDelete.nodes["catalog-search-form"].listeners.submit({ preventDefault() {} });
  searchAfterDelete.nodes.query.value = "фильм";
  await searchAfterDelete.nodes["search-form"].listeners.submit({ preventDefault() {} });
  assertUndoAvailable(searchAfterDelete);
  await searchAfterDelete.nodes["catalog-undo"].listeners.click();
  assert.equal(searchAfterDelete.nodes["watchlist-count"].textContent, "Найдено: 1 из 3");
  assert.equal(searchAfterDelete.nodes["catalog-query"].value, "Средний");

  const draftDuringDeletion = compatibilityPage();
  const editedCard = () => draftDuringDeletion.nodes.watchlist.children.find((card) => card.dataset.filmId === 201);
  editedCard().children[5].listeners.click();
  const untouchedDraft = editedCard().children[6];
  untouchedDraft.children[5].value = "Не терять черновик";
  assert.equal(deleteButton(draftDuringDeletion, "watchlist", 201).disabled, true);
  await vm.runInContext('deleteFilm(201)', draftDuringDeletion.context);
  assert.equal(draftDuringDeletion.writes(), 0);
  await deleteForCompatibility(draftDuringDeletion);
  assert.equal(editedCard().children[6], untouchedDraft);
  assert.equal(untouchedDraft.children[5].value, "Не терять черновик");
  await draftDuringDeletion.nodes["catalog-undo"].listeners.click();
  assert.equal(editedCard().children[6], untouchedDraft);
  assert.equal(untouchedDraft.children[5].value, "Не терять черновик");

  const editAfterDeletion = compatibilityPage();
  await deleteForCompatibility(editAfterDeletion);
  editAfterDeletion.nodes.watchlist.children[0].children[5].listeners.click();
  let editWithUndo = editAfterDeletion.nodes.watchlist.children[0].children[6];
  editWithUndo.children[9].listeners.click();
  assertUndoAvailable(editAfterDeletion);
  editAfterDeletion.nodes.watchlist.children[0].children[5].listeners.click();
  editWithUndo = editAfterDeletion.nodes.watchlist.children[0].children[6];
  editWithUndo.children[2].value = "10";
  editAfterDeletion.failWrite(true);
  await editWithUndo.listeners.submit({ preventDefault() {} });
  assertUndoAvailable(editAfterDeletion);
  editAfterDeletion.failWrite(false);
  await editWithUndo.listeners.submit({ preventDefault() {} });
  assert.equal(editAfterDeletion.nodes["catalog-undo-panel"].hidden, true);

  for (const action of ['addToCatalog({ id: 999, nameRu: "Новый" }, "planned")', 'moveFilm(201, "watched")', 'addToCatalog({ id: 202, nameRu: "Добавлен заново" }, "planned")']) {
    const page = compatibilityPage();
    await deleteForCompatibility(page);
    await vm.runInContext(action, page.context);
    assert.equal(page.nodes["catalog-undo-panel"].hidden, true);
    const newRaw = page.values.get("kinova.catalog");
    await page.nodes["catalog-undo"].listeners.click();
    assert.equal(page.values.get("kinova.catalog"), newRaw);
    const readded = JSON.parse(newRaw).films.find((film) => film.id === 202);
    if (readded) { assert.equal(readded.personalRating, null); assert.equal(readded.review, ""); }
  }
  const twoDeletions = compatibilityPage();
  await deleteForCompatibility(twoDeletions, 201);
  await deleteForCompatibility(twoDeletions, 202);
  await twoDeletions.nodes["catalog-undo"].listeners.click();
  assert.deepEqual(idsIn(twoDeletions, "watchlist"), [203, 202]);

  const importWithUndo = compatibilityPage();
  await deleteForCompatibility(importWithUndo);
  await loadImport(importWithUndo, importData);
  assert.equal(importWithUndo.nodes["catalog-undo"].disabled, true);
  const previewBeforeUndoClick = importWithUndo.values.get("kinova.catalog");
  assert.equal(deleteButton(importWithUndo, "watchlist", 201).disabled, true);
  await vm.runInContext('deleteFilm(201)', importWithUndo.context);
  assert.equal(importWithUndo.values.get("kinova.catalog"), previewBeforeUndoClick);
  await importWithUndo.nodes["catalog-undo"].listeners.click();
  assert.equal(importWithUndo.values.get("kinova.catalog"), previewBeforeUndoClick);
  importWithUndo.nodes["catalog-import-cancel"].listeners.click();
  assertUndoAvailable(importWithUndo);
  await loadImport(importWithUndo, importData);
  importWithUndo.failWrite(true);
  await importWithUndo.nodes["catalog-import-confirm"].listeners.click();
  importWithUndo.nodes["catalog-import-cancel"].listeners.click();
  assertUndoAvailable(importWithUndo);
  importWithUndo.failWrite(false);
  await loadImport(importWithUndo, importData);
  await importWithUndo.nodes["catalog-import-confirm"].listeners.click();
  assert.equal(importWithUndo.nodes["catalog-undo-panel"].hidden, true);

  const exportWithUndo = compatibilityPage();
  await deleteForCompatibility(exportWithUndo);
  exportWithUndo.context.Blob = Blob;
  exportWithUndo.context.URL = mockURL;
  exportWithUndo.context.setTimeout = (callback) => cleanup.push(callback);
  exportWithUndo.context.document.body = exportPage.context.document.body;
  exportWithUndo.context.document.createElement = exportPage.context.document.createElement;
  exportWithUndo.nodes["catalog-export"].listeners.click();
  cleanup.shift()();
  assertUndoAvailable(exportWithUndo);
  assert(!JSON.parse(await blobs[blobs.length - 1].text()).films.some((film) => film.id === 202));
  assert.equal(exportWithUndo.networkCalls(), 0);

  const externalStatusDeletion = compatibilityPage();
  externalStatusDeletion.respond(async () => ({ ok: true, json: async () => ({ films: [{ id: 202, nameRu: "Средний фильм" }] }) }));
  externalStatusDeletion.nodes.query.value = "Средний";
  await externalStatusDeletion.nodes["search-form"].listeners.submit({ preventDefault() {} });
  const callsBeforeDeleting = externalStatusDeletion.networkCalls();
  await deleteForCompatibility(externalStatusDeletion);
  assert.equal(externalStatusDeletion.nodes.results.children[0].children[3].textContent, "Хочу посмотреть");
  await externalStatusDeletion.nodes["catalog-undo"].listeners.click();
  assert.equal(externalStatusDeletion.nodes.results.children[0].children[3].textContent, "В списке „Хочу посмотреть“");
  assert.equal(externalStatusDeletion.networkCalls(), callsBeforeDeleting);

  // Полный цикл для последнего фильма каждого списка: удаление, экспорт, отмена, повторное открытие.
  for (const state of ["planned", "watched"]) {
    const row = { ...validFilm, id: 301, nameRu: "Последний фильм", status: state, personalRating: 9, review: "Сохранить полностью" };
    const page = storagePage(JSON.stringify({ version: 2, films: [row] }));
    const list = state === "planned" ? "watchlist" : "watched";
    await deleteButton(page, list, 301).listeners.click();
    assert.equal(page.nodes.watchlist.children.length + page.nodes.watched.children.length, 0);
    assert.equal(page.nodes[`${list}-count`].textContent, "0");
    assert.equal(page.nodes[`${list}-empty`].hidden, false);
    page.context.Blob = Blob;
    page.context.URL = mockURL;
    page.context.setTimeout = (callback) => cleanup.push(callback);
    page.context.document.body = exportPage.context.document.body;
    page.context.document.createElement = exportPage.context.document.createElement;
    page.nodes["catalog-export"].listeners.click();
    cleanup.shift()();
    assert.equal(JSON.parse(await blobs[blobs.length - 1].text()).films.length, 0);
    assertUndoAvailable(page);
    await page.nodes["catalog-undo"].listeners.click();
    const restoredRaw = page.values.get("kinova.catalog");
    assert.deepEqual(JSON.parse(restoredRaw).films, [row]);
    const reopened = storagePage(restoredRaw);
    assert.equal(reopened.nodes[list].children.length, 1);
    assert.equal(reopened.nodes[list].children[0].children[4].textContent, "Моя оценка: 9 из 10");
    assert.equal(reopened.nodes[list].children[0].children[6].textContent, "Мой отзыв: Сохранить полностью");
    assert.equal(reopened.nodes["catalog-undo-panel"].hidden, true);
    assert.equal(page.networkCalls(), 0);
  }
  const failedSecondDelete = compatibilityPage();
  await deleteForCompatibility(failedSecondDelete, 201);
  failedSecondDelete.failWrite(true);
  await deleteForCompatibility(failedSecondDelete, 202);
  assertUndoAvailable(failedSecondDelete);
  failedSecondDelete.failWrite(false);
  await failedSecondDelete.nodes["catalog-undo"].listeners.click();
  assert.deepEqual(idsIn(failedSecondDelete, "watchlist"), [203, 202, 201]);

  // Подборка и обычный поиск используют один каталог, даже при повторном показе из кеша.
  const linkedDiscovery = storagePage(null);
  linkedDiscovery.nodes["discover-kind"].value = "popular";
  const showLinked = () => linkedDiscovery.nodes["discover-form"].listeners.submit({ preventDefault() {} });
  const linkedCard = () => linkedDiscovery.nodes["discover-results"].children[0];
  await showLinked();
  linkedDiscovery.nodes.query.value = "Проверка";
  await linkedDiscovery.nodes["search-form"].listeners.submit({ preventDefault() {} });
  const staleAdd = linkedCard().children[3];
  await staleAdd.listeners.click();
  assert.equal(linkedCard().children[3].textContent, "В списке „Хочу посмотреть“");
  assert.equal(linkedCard().children[3].focused, true);
  assert.equal(linkedDiscovery.nodes.results.children[0].children[3].textContent, "В списке „Хочу посмотреть“");
  const linkedWrites = linkedDiscovery.writes();
  await staleAdd.listeners.click();
  assert.equal(linkedDiscovery.writes(), linkedWrites);
  await vm.runInContext('moveFilm(90, "watched")', linkedDiscovery.context);
  assert.equal(linkedCard().children[3].textContent, "В списке „Просмотрено“");
  await vm.runInContext('deleteFilm(90)', linkedDiscovery.context);
  assert.equal(linkedCard().children.length, 5);
  linkedDiscovery.failWrite(true);
  await linkedCard().children[4].listeners.click();
  assert.equal(linkedDiscovery.nodes["catalog-undo-panel"].hidden, false);
  assert.equal(linkedCard().children.length, 5);
  linkedDiscovery.failWrite(false);
  await linkedDiscovery.nodes["catalog-undo"].listeners.click();
  assert.equal(linkedCard().children[3].textContent, "В списке „Просмотрено“");
  await showLinked();
  assert.equal(linkedDiscovery.networkCalls(), 2);
  assert.equal(linkedCard().children[3].textContent, "В списке „Просмотрено“");
  await vm.runInContext('deleteFilm(90)', linkedDiscovery.context);
  await loadImport(linkedDiscovery, JSON.stringify({ version: 2, films: [{ ...validFilm, id: 90, status: "watched" }] }));
  assert.equal(linkedCard().children[3].disabled, true);
  await linkedDiscovery.nodes["catalog-import-confirm"].listeners.click();
  assert.equal(linkedCard().children[3].textContent, "В списке „Просмотрено“");
  await vm.runInContext('deleteFilm(90)', linkedDiscovery.context);
  await linkedCard().children[3].listeners.click();
  assert.equal(linkedDiscovery.nodes["catalog-undo-panel"].hidden, true);
  assert.equal(JSON.parse(linkedDiscovery.values.get("kinova.catalog")).films.length, 1);
  const linkedReload = storagePage(linkedDiscovery.values.get("kinova.catalog"));
  assert.equal(linkedReload.nodes.watchlist.children.length, 1);

  const draftDiscovery = storagePage(JSON.stringify({ version: 2, films: [validFilm] }));
  vm.runInContext('openRatingEditor(11)', draftDiscovery.context);
  const discoveryDraft = draftDiscovery.nodes.watchlist.children[0].children[6];
  discoveryDraft.children[5].value = "Несохранённый отзыв";
  draftDiscovery.nodes["discover-kind"].value = "popular";
  await draftDiscovery.nodes["discover-form"].listeners.submit({ preventDefault() {} });
  await draftDiscovery.nodes["discover-results"].children[0].children[3].listeners.click();
  assert.equal(draftDiscovery.nodes.watchlist.children.find((card) => card.dataset.filmId === 11).children[6], discoveryDraft);
  assert.equal(discoveryDraft.children[5].value, "Несохранённый отзыв");

  const premiereCatalog = storagePage(null);
  premiereCatalog.nodes["discover-kind"].value = "premieres";
  premiereCatalog.respond(async () => ({ ok: true, json: async () => ({ films: [{ ...validFilm, id: 91, status: undefined, rating: null, premiereRu: "2026-11-12" }] }) }));
  await premiereCatalog.nodes["discover-form"].listeners.submit({ preventDefault() {} });
  await premiereCatalog.nodes["discover-results"].children[0].children[5].listeners.click();
  const savedPremiere = JSON.parse(premiereCatalog.values.get("kinova.catalog")).films[0];
  assert.equal(savedPremiere.status, "watched");
  assert.equal(savedPremiere.rating, null);
  assert.equal(Object.hasOwn(savedPremiere, "premiereRu"), false);
  assert.equal(premiereCatalog.networkCalls(), 1);

  const discoverSubmit = () => nodes["discover-form"].listeners.submit({ preventDefault() {} });
  const originalFetch = client.fetch;
  const savedCatalogBeforeDiscovery = stored.get("kinova.catalog");
  let discoveryRequests = 0;
  let discoveryNow = Date.now();
  const RealDate = vm.runInContext("Date", client);
  client.Date = class extends Date { static now() { return discoveryNow; } };
  const discoveryFilms = [
    { id: 301, nameRu: "Первый", year: 2020, rating: 8, poster: null },
    { id: 302, nameRu: "Второй", year: null, rating: null, poster: null },
  ];
  let discoveryReply = async (url) => ({ ok: true, status: 200, json: async () => ({ films: discoveryFilms.map((film) => url.includes("premieres") ? { ...film, rating: null, premiereRu: nodes["discover-month"].value + "-12" } : film) }) });
  client.fetch = async (url, options) => { discoveryRequests++; assert(url.startsWith("/api/search-discover?kind=")); assert(options.signal); return discoveryReply(url); };
  assert.equal(discoveryRequests, 0);
  const loadingDiscovery = discoverSubmit();
  assert.equal(nodes["discover-submit"].disabled, true);
  await discoverSubmit();
  await loadingDiscovery;
  assert.equal(discoveryRequests, 1);
  assert.equal(nodes["discover-results"].children.length, 2);
  assert.equal(nodes["discover-results"].children[0].children.length, 5);
  await discoverSubmit();
  assert.equal(discoveryRequests, 1);
  assert(nodes["discover-status"].textContent.includes("Уже загруженная подборка"));
  const popularHeading = nodes["discover-results-title"].textContent;
  nodes["discover-kind"].value = "premieres";
  nodes["discover-kind"].listeners.change();
  assert.equal(nodes["discover-results-title"].textContent, popularHeading);
  assert.equal(discoveryRequests, 1);
  const monthValue = nodes["discover-month"].children[1].value;
  nodes["discover-month"].value = monthValue;
  await discoverSubmit();
  assert.equal(discoveryRequests, 2);
  assert.equal(nodes["discover-results"].children[0].children[3].textContent, `Премьера в России: 12.${monthValue.slice(5)}.${monthValue.slice(0, 4)}`);
  assert.equal(nodes["discover-results"].children[0].children[2].children[1].textContent, "Нет рейтинга");
  const monthCases = [["2026-12-31T18:59:59Z", ["2026-12", "2026-11"]], ["2026-12-31T19:00:00Z", ["2027-01", "2026-12"]], ["2028-02-29T19:00:00Z", ["2028-03", "2028-02"]]];
  for (const [date, expected] of monthCases) assert.deepEqual(JSON.parse(vm.runInContext(`JSON.stringify(getDiscoveryMonths(new Date(${JSON.stringify(date)})).map(item => item.value))`, client)), expected);
  nodes["discover-kind"].value = "popular";
  nodes["discover-kind"].listeners.change();
  discoveryNow += 3599999;
  await discoverSubmit();
  assert.equal(discoveryRequests, 2);
  discoveryNow++;
  await discoverSubmit();
  assert.equal(discoveryRequests, 3);
  for (const [reply, expected] of [
    [async () => ({ ok: false, status: 429, json: async () => { throw new SyntaxError("HTML"); } }), "Слишком много запросов"],
    [async () => ({ ok: false, status: 429, json: async () => ({ error: "API_LIMIT" }) }), "Лимит API исчерпан"],
    [async () => ({ ok: false, status: 503, json: async () => ({ error: "UNAVAILABLE" }) }), "Подборки временно недоступны"],
    [async () => { throw new Error("network"); }, "Не удалось загрузить подборку"],
    [async () => ({ ok: true, status: 200, json: async () => ({ other: true }) }), "Не удалось загрузить подборку"],
  ]) {
    vm.runInContext("discoveryCache.clear()", client);
    discoveryReply = reply;
    const before = discoveryRequests;
    await discoverSubmit();
    assert(nodes["discover-status"].textContent.startsWith(expected));
    await discoverSubmit();
    assert.equal(discoveryRequests, before + 2);
    assert.equal(nodes["discover-submit"].disabled, false);
  }
  discoveryReply = async () => ({ ok: true, status: 200, json: async () => ({ films: [] }) });
  await discoverSubmit();
  assert(nodes["discover-status"].textContent.startsWith("В этой подборке пока нет фильмов"));
  const beforeEmptyCache = discoveryRequests;
  await discoverSubmit();
  assert.equal(discoveryRequests, beforeEmptyCache);
  vm.runInContext("discoveryCache.clear()", client);
  discoveryReply = async () => ({ ok: true, status: 200, json: async () => ({ films: Array.from({ length: 25 }, (_, index) => ({ id: index + 1, nameRu: "Тест" })) }) });
  await discoverSubmit();
  assert.equal(nodes["discover-results"].children.length, 20);
  assert.equal(stored.get("kinova.catalog"), savedCatalogBeforeDiscovery);
  client.fetch = originalFetch;
  client.Date = RealDate;
  await require("./discover.cjs")();
  await require("./build.cjs")();

  let timer;
  let timeoutMs;
  let cleared = 0;
  let apiReply;
  let apiRequests = 0;
  const backendWarnings = [];
  const environment = { KINOPOISK_API_KEY: "local-test-placeholder" };
  const backend = vm.createContext({
    module: { exports: {} }, process: { env: environment }, URL, AbortController,
    console: { warn(...args) { backendWarnings.push(args); } },
    setTimeout(callback, ms) { timer = callback; timeoutMs = ms; return 1; },
    clearTimeout() { cleared++; },
    fetch: async (url, options) => {
      apiRequests++;
      assert.equal(url.origin + url.pathname, "https://kinopoiskapiunofficial.tech/api/v2.2/films");
      assert.equal(url.searchParams.get("page"), "1");
      assert.equal(options.headers["X-API-KEY"], environment.KINOPOISK_API_KEY);
      assert.equal(options.redirect, "error");
      return apiReply(options);
    },
  });
  vm.runInContext(read("api/search.js"), backend);
  const request = async () => {
    const res = { headers: {}, setHeader(k, v) { this.headers[k] = v; }, end(body) { this.body = JSON.parse(body); } };
    await backend.module.exports({ method: "GET", url: "/api/search?q=test" }, res);
    assert(!JSON.stringify(res).includes(environment.KINOPOISK_API_KEY || "never-a-real-key"));
    return res;
  };
  for (const [code, status, error] of [[402, 429, "API_LIMIT"], [429, 429, "API_LIMIT"], [401, 503, "UNAVAILABLE"], [403, 503, "UNAVAILABLE"], [500, 502, "UPSTREAM_ERROR"]]) {
    apiReply = async () => ({ status: code, ok: false });
    const res = await request();
    assert.equal(res.statusCode, status);
    assert.equal(res.body.error, error);
    assert.deepEqual(backendWarnings.at(-1), ["[kinopoisk:search] upstream_http_status", code]);
  }
  apiReply = async () => ({ ok: true, json: async () => ({ items: [] }) });
  assert.equal((await request()).body.films.length, 0);
  apiReply = async () => ({ ok: true, json: async () => ({ unexpected: true }) });
  assert.equal((await request()).statusCode, 502);
  assert.deepEqual(backendWarnings.at(-1), ["[kinopoisk:search] unexpected_response"]);
  apiReply = async () => ({ ok: true, json: async () => { throw new SyntaxError("private response text"); } });
  assert.equal((await request()).statusCode, 502);
  assert.deepEqual(backendWarnings.at(-1), ["[kinopoisk:search] invalid_json"]);
  apiReply = async () => { throw new Error("private upstream error"); };
  assert.equal((await request()).statusCode, 502);
  assert.deepEqual(backendWarnings.at(-1), ["[kinopoisk:search] upstream_connection_error"]);
  apiReply = (options) => new Promise((resolve, reject) => {
    options.signal.addEventListener("abort", () => reject(new Error("timeout")), { once: true });
    timer();
  });
  const before = apiRequests;
  assert.equal((await request()).statusCode, 502);
  assert.equal(timeoutMs, 12000);
  assert.deepEqual(backendWarnings.at(-1), ["[kinopoisk:search] upstream_timeout"]);
  assert.equal(apiRequests, before + 1);
  assert.equal(cleared, apiRequests);
  environment.KINOPOISK_API_KEY = "";
  assert.equal((await request()).body.error, "UNAVAILABLE");
  assert.deepEqual(backendWarnings.at(-1), ["[kinopoisk:search] missing_configuration"]);
  assert.equal(apiRequests, before + 1);
  return "Пройдены проверки поиска, списков, сохранения, восстановления и ошибки записи. Запросов к настоящему API не было.";
}

if (require.main === module) {
  run().then(console.log).catch(() => { console.error("Проверка не пройдена. Запустите отладку tests/search.cjs."); process.exitCode = 1; });
}
module.exports = run;
