// The Trequartista — Cloudflare Worker
// Serves the site from /public and forwards /api/* to football-data.org,
// keeping the API key secret and caching answers to stay inside the
// free plan's limit of 10 requests a minute.

const API = "https://api.football-data.org/v4";
const C = "(PL|PD|SA|BL1|FL1|CL|ELC|DED|PPL|BSA|EC|WC)";

// Allowed paths and how many seconds to cache each one.
const RULES = [
  [new RegExp(`^competitions/${C}/standings$`), 600],
  [new RegExp(`^competitions/${C}/matches$`), 120],
  [new RegExp(`^competitions/${C}/scorers$`), 1800],
  [new RegExp(`^competitions/${C}/teams$`), 86400],
  [/^teams\/\d+$/, 86400],
  [/^teams\/\d+\/matches$/, 600],
  [/^persons\/\d+$/, 86400],
  [/^matches$/, 60],
  [/^matches\/\d+$/, 60],
];
const QUERY = new Set(["matchday", "dateFrom", "dateTo", "status", "season", "limit", "competitions"]);

const memory = new Map(); // small in-memory cache per Worker instance

const json = (data, status = 200) =>
  new Response(JSON.stringify(data), { status, headers: { "content-type": "application/json" } });

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);
    if (!url.pathname.startsWith("/api/")) return env.ASSETS.fetch(request);
    if (request.method !== "GET") return json({ message: "Method not allowed" }, 405);

    const path = url.pathname.slice(5).replace(/\/+$/, "");
    const rule = RULES.find(([re]) => re.test(path));
    if (!rule) return json({ message: "Not found" }, 404);
    if (!env.FOOTBALL_DATA_KEY) return json({ message: "The API key hasn't been added yet." }, 503);

    const q = new URLSearchParams();
    [...url.searchParams].sort().forEach(([k, v]) => QUERY.has(k) && q.set(k, v));
    const qs = q.toString();
    const id = path + (qs ? "?" + qs : "");
    const ttl = rule[1];

    const m = memory.get(id);
    if (m && m.exp > Date.now()) return reply(m.body, 200, ttl);

    const cache = caches.default;
    const cacheKey = new Request("https://cache.trequartista.internal/" + id);
    const hit = await cache.match(cacheKey);
    if (hit) return hit;

    const upstream = await fetch(`${API}/${id}`, { headers: { "X-Auth-Token": env.FOOTBALL_DATA_KEY } });
    const body = await upstream.text();
    if (!upstream.ok) {
      if (m) return reply(m.body, 200, 30); // serve stale data rather than an error
      const message = upstream.status === 429
        ? "Too many requests right now. Try again in a minute."
        : "The football data service didn't answer properly.";
      return json({ message, status: upstream.status }, upstream.status === 429 ? 429 : 502);
    }
    memory.set(id, { body, exp: Date.now() + ttl * 1000 });
    if (memory.size > 300) memory.delete(memory.keys().next().value);
    const res = reply(body, 200, ttl);
    ctx.waitUntil(cache.put(cacheKey, res.clone()));
    return res;
  },
};

function reply(body, status, ttl) {
  return new Response(body, {
    status,
    headers: { "content-type": "application/json", "cache-control": `public, max-age=${ttl}` },
  });
}
