"use strict";

const { createHash, timingSafeEqual } = require("node:crypto");
const filmFields = "id,kinopoisk_id,title,year,poster,api_rating,personal_rating,review";
const listCodes = ["planned", "watched"];
const maxBodyBytes = 4 * 1024 * 1024;
const insertPreference = "resolution=ignore-duplicates,missing=default,return=representation";

// Возвращает безопасный HTTPS-адрес постера для карточки.
function readPoster(value) {
  try {
    const url = new URL(value);
    return url.protocol === "https:" && !url.username && !url.password ? url.href : null;
  } catch {
    return null;
  }
}

// Преобразует запись базы в данные карточки React.
function toFilm(row, status) {
  return {
    id: row.kinopoisk_id,
    title: row.title ?? null,
    year: row.year ?? null,
    poster: readPoster(row.poster),
    rating: row.api_rating ?? null,
    personalRating: row.personal_rating ?? null,
    review: row.review ?? "",
    status,
  };
}

// Проверяет пароль ведущего, сравнивая значения одинаковой длины.
function matchesPassword(value, expected) {
  if (typeof value !== "string" || value.length > 256) return false;
  return timingSafeEqual(createHash("sha256").update(value).digest(), createHash("sha256").update(expected).digest());
}

// Читает ограниченный по размеру JSON от Vercel или локального сервера.
async function readBody(req) {
  if (req.body && typeof req.body === "object" && !Buffer.isBuffer(req.body)) {
    return Buffer.byteLength(JSON.stringify(req.body)) <= maxBodyBytes ? req.body : null;
  }
  if (typeof req.body === "string" || Buffer.isBuffer(req.body)) {
    return Buffer.byteLength(req.body) <= maxBodyBytes ? JSON.parse(req.body) : null;
  }
  let size = 0;
  const chunks = [];
  for await (const chunk of req.iterator({ destroyOnReturn: false })) {
    size += chunk.length;
    if (size > maxBodyBytes) {
      req.resume();
      return null;
    }
    chunks.push(chunk);
  }
  return JSON.parse(Buffer.concat(chunks).toString("utf8"));
}

// Проверяет оценку и длину отзыва перед записью.
function validReview(body) {
  const rating = body.personalRating;
  return (rating === null || (Number.isInteger(rating) && rating >= 1 && rating <= 10))
    && typeof body.review === "string" && !body.review.includes("\0") && Array.from(body.review.trim()).length <= 500;
}

// Формирует значения для добавления карточки фильма.
function newFilm(body) {
  const title = body.title;
  const rating = body.rating;
  if (!validReview(body) || (title !== null && (typeof title !== "string" || title.length > 500 || title.includes("\0")))
    || (body.year !== null && !Number.isSafeInteger(body.year))
    || (rating !== null && (typeof rating !== "number" || !Number.isFinite(rating) || rating < 0 || rating > 10))
    || (body.poster !== null && (typeof body.poster !== "string" || body.poster.length > 2048))) return null;
  return {
    kinopoisk_id: body.id,
    title: title?.trim() || null,
    year: body.year,
    poster: readPoster(body.poster),
    api_rating: rating,
    personal_rating: body.personalRating,
    review: body.review.trim(),
  };
}

// Проверяет весь импорт до записи и сохраняет только новые фильмы.
async function importFilms(films, lists, send, request) {
  if (!Array.isArray(films) || films.length === 0) return send(400, { error: "INVALID_INPUT" });
  const entries = new Map();
  for (const film of films) {
    const list = lists.find(({ code }) => code === film?.status);
    if (!list || !Number.isSafeInteger(film.id) || film.id <= 0) return send(400, { error: "INVALID_INPUT" });
    const values = newFilm(film);
    if (!values) return send(400, { error: "INVALID_INPUT" });
    if (!entries.has(film.id)) entries.set(film.id, { ...values, list_id: list.id });
  }
  const rows = await request("films", { select: "kinopoisk_id", on_conflict: "kinopoisk_id" },
    "POST", [...entries.values()], insertPreference);
  if (!Array.isArray(rows) || rows.some((row) => !entries.has(row?.kinopoisk_id))) {
    return send(502, { error: "UPSTREAM_ERROR" });
  }
  return send(200, { addedIds: rows.map(({ kinopoisk_id }) => kinopoisk_id) });
}

// Выполняет одно изменение после проверки пароля и входных данных.
async function writeCatalog(req, send, request) {
  const expected = process.env.CATALOG_EDITOR_PASSWORD;
  if (!expected || expected.length > 256) return send(503, { error: "UNAVAILABLE" });

  let body;
  try {
    if (req.headers["content-type"]?.split(";")[0].trim() !== "application/json") {
      return send(400, { error: "INVALID_INPUT" });
    }
    if (Number(req.headers["content-length"]) > maxBodyBytes) return send(413, { error: "PAYLOAD_TOO_LARGE" });
    body = await readBody(req);
  } catch {
    return send(400, { error: "INVALID_INPUT" });
  }
  if (body === null) return send(400, { error: "INVALID_INPUT" });
  if (!matchesPassword(body?.password, expected)) return send(401, { error: "INVALID_PASSWORD" });
  const { action, id, status } = body;
  if (action === "unlock") return send(200, { unlocked: true });
  if (action !== "import" && (!["add", "move", "rate", "remove"].includes(action) || !Number.isSafeInteger(id) || id <= 0)) {
    return send(400, { error: "INVALID_INPUT" });
  }

  let values;
  if (action === "add" || action === "move") {
    if (!listCodes.includes(status)) return send(400, { error: "INVALID_INPUT" });
    values = action === "add" ? newFilm(body) : {};
    if (!values) return send(400, { error: "INVALID_INPUT" });
  } else if (action === "rate") {
    if (!validReview(body)) return send(400, { error: "INVALID_INPUT" });
    values = { personal_rating: body.personalRating, review: body.review.trim() };
  }

  const lists = await request("lists", { select: "id,code", code: "in.(planned,watched)" });
  if (!Array.isArray(lists) || !listCodes.every((code) => lists.some((list) => list.code === code && Number.isSafeInteger(list.id)))) {
    return send(502, { error: "UPSTREAM_ERROR" });
  }
  if (action === "import") return importFilms(body.films, lists, send, request);
  if (action === "add" || action === "move") values.list_id = lists.find((list) => list.code === status).id;

  const select = `${filmFields},list_id`;
  if (action === "add") {
    const rows = await request("films", { select, on_conflict: "kinopoisk_id" }, "POST", values, insertPreference);
    if (Array.isArray(rows) && rows.length === 0) return send(409, { error: "DUPLICATE" });
    if (!Array.isArray(rows) || rows.length !== 1) return send(502, { error: "UPSTREAM_ERROR" });
    return send(200, { film: toFilm(rows[0], status) });
  }

  const method = action === "remove" ? "DELETE" : "PATCH";
  const listFilter = `in.(${lists.map((list) => list.id).join(",")})`;
  const rows = await request("films", { select, kinopoisk_id: `eq.${id}`, list_id: listFilter }, method, values, "return=representation");
  if (Array.isArray(rows) && rows.length === 0) return send(404, { error: "FILM_NOT_FOUND" });
  const list = Array.isArray(rows) && rows.length === 1 && lists.find(({ id: listId }) => listId === rows[0].list_id);
  if (!list) {
    return send(502, { error: "UPSTREAM_ERROR" });
  }
  return send(200, { film: toFilm(rows[0], list.code) });
}

// Обслуживает чтение каталога и действия ведущего.
module.exports = async function catalog(req, res) {
  // Отправляет JSON без кеширования и деталей серверной ошибки.
  function send(status, body) {
    res.statusCode = status;
    res.setHeader("Content-Type", "application/json; charset=utf-8");
    res.setHeader("Cache-Control", "no-store");
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.end(JSON.stringify(body));
  }

  if (req.method !== "GET" && req.method !== "POST") {
    res.setHeader("Allow", "GET, POST");
    return send(405, { error: "METHOD_NOT_ALLOWED" });
  }

  const key = process.env.SUPABASE_SECRET_KEY?.trim();
  const origin = process.env.SUPABASE_URL?.trim();
  if (!key || !origin) return send(503, { error: "UNAVAILABLE" });

  try {
    const project = new URL(origin);
    if (project.protocol !== "https:" || project.username || project.password) {
      return send(503, { error: "UNAVAILABLE" });
    }

    const signal = AbortSignal.timeout(8000);

    // Отправляет запрос к таблице проекта Supabase в пределах одного тайм-аута.
    async function request(table, params, method = "GET", values, prefer) {
      const url = new URL(`/rest/v1/${table}`, project);
      url.search = new URLSearchParams(params);
      const headers = { apikey: key, Accept: "application/json" };
      if (values) headers["Content-Type"] = "application/json";
      if (prefer) headers.Prefer = prefer;
      const response = await fetch(url, { method, headers, body: values && JSON.stringify(values), signal, redirect: "error" });
      if (!response.ok) throw new Error("Supabase request failed");
      return response.json();
    }

    if (req.method === "POST") return await writeCatalog(req, send, request);
    const params = {
      select: `${filmFields},lists!inner(code)`,
      "lists.code": "in.(planned,watched)",
      order: "id.desc",
      limit: "100",
    };
    const films = [];
    let previousId = Infinity;

    while (true) {
      const rows = await request("films", params);
      if (!Array.isArray(rows)) return send(502, { error: "UPSTREAM_ERROR" });
      if (rows.length === 0) return send(200, { films });

      for (const row of rows) {
        const status = row?.lists?.code;
        if (!Number.isSafeInteger(row?.id) || row.id <= 0 || row.id >= previousId
          || !Number.isSafeInteger(row.kinopoisk_id) || row.kinopoisk_id <= 0
          || !listCodes.includes(status)) {
          return send(502, { error: "UPSTREAM_ERROR" });
        }
        previousId = row.id;
        films.push(toFilm(row, status));
      }
      params.id = `lt.${previousId}`;
    }
  } catch {
    return send(502, { error: "UPSTREAM_ERROR" });
  }
};
