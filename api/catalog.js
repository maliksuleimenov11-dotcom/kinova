"use strict";

// Возвращает безопасный HTTPS-адрес постера для карточки.
function readPoster(value) {
  try {
    const url = new URL(value);
    return url.protocol === "https:" && !url.username && !url.password ? url.href : null;
  } catch {
    return null;
  }
}

// Читает общий каталог. Ключ Supabase используется только на сервере.
module.exports = async function catalog(req, res) {
  // Отправляет JSON без кеширования и деталей серверной ошибки.
  function send(status, body) {
    res.statusCode = status;
    res.setHeader("Content-Type", "application/json; charset=utf-8");
    res.setHeader("Cache-Control", "no-store");
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.end(JSON.stringify(body));
  }

  if (req.method !== "GET") {
    res.setHeader("Allow", "GET");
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

    const url = new URL("/rest/v1/films", project);
    url.searchParams.set("select", "id,kinopoisk_id,title,year,poster,api_rating,personal_rating,review,lists!inner(code)");
    url.searchParams.set("lists.code", "in.(planned,watched)");
    url.searchParams.set("order", "id.desc");
    url.searchParams.set("limit", "100");
    const signal = AbortSignal.timeout(8000);
    const films = [];
    let previousId = Infinity;

    while (true) {
      const response = await fetch(url, {
        headers: { apikey: key, Accept: "application/json" },
        signal,
        redirect: "error",
      });
      if (!response.ok) return send(502, { error: "UPSTREAM_ERROR" });
      const rows = await response.json();
      if (!Array.isArray(rows)) return send(502, { error: "UPSTREAM_ERROR" });
      if (rows.length === 0) return send(200, { films });

      for (const row of rows) {
        const status = row?.lists?.code;
        if (!Number.isSafeInteger(row?.id) || row.id <= 0 || row.id >= previousId
          || !Number.isSafeInteger(row.kinopoisk_id) || row.kinopoisk_id <= 0
          || !["planned", "watched"].includes(status)) {
          return send(502, { error: "UPSTREAM_ERROR" });
        }
        previousId = row.id;
        films.push({
          id: row.kinopoisk_id,
          title: row.title ?? null,
          year: row.year ?? null,
          poster: readPoster(row.poster),
          rating: row.api_rating ?? null,
          personalRating: row.personal_rating ?? null,
          review: row.review ?? "",
          status,
        });
      }
      url.searchParams.set("id", `lt.${previousId}`);
    }
  } catch {
    return send(502, { error: "UPSTREAM_ERROR" });
  }
};
