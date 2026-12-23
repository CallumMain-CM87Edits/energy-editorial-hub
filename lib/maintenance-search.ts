/** A bounded local metadata query. SQL is fixed; all user inputs are bindings. */
export type ArchiveFilters = { author?: string; category?: string; before?: string };
export function validIsoDay(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(value + "T00:00:00Z");
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value;
}
const categoryExpression = `CASE
  WHEN instr(lower(coalesce(url,'')), '/podcast/') > 0 OR instr(lower(coalesce(title,'')), 'podcast') > 0 THEN 'Podcast'
  WHEN trim(coalesce(category,'')) <> '' AND trim(category) <> 'Policy & Regulation' THEN trim(category)
  WHEN instr(lower(coalesce(url,'') || ' ' || coalesce(title,'')), 'renewables-energy-transition') > 0 OR instr(lower(coalesce(url,'') || ' ' || coalesce(title,'')), 'wind') > 0 THEN 'Energy Transition'
  WHEN instr(lower(coalesce(url,'') || ' ' || coalesce(title,'')), 'oilandgas') > 0 OR instr(lower(coalesce(url,'') || ' ' || coalesce(title,'')), 'north-sea') > 0 THEN 'North Sea'
  WHEN instr(lower(coalesce(url,'') || ' ' || coalesce(title,'')), 'opinion') > 0 THEN 'Opinion'
  ELSE coalesce(nullif(trim(category),''),'News') END`;
export function archiveQuery(queryText: string, tokens: string[], limit: number, filters: ArchiveFilters = {}, legacy = false) {
  const clean = queryText.trim().toLowerCase().slice(0, 200);
  const terms = (tokens.length ? tokens : clean ? [clean] : []).slice(0, 8).map(t => t.toLowerCase().slice(0, 100));
  const where: string[] = [];
  const bindings: (string | number)[] = [];
  const haystack = "lower(coalesce(title,'') || ' ' || coalesce(excerpt,'') || ' ' || coalesce(author_name,'') || ' ' || search_category || ' ' || coalesce(url,''))";
  for (const term of terms) {
    where.push(`instr(${haystack}, ?) > 0`);
    bindings.push(term);
  }
  if (filters.author?.trim()) {
    where.push("instr(lower(coalesce(author_name,'')), ?) > 0");
    bindings.push(filters.author.trim().toLowerCase().slice(0, 120));
  }
  if (filters.category && filters.category !== "ALL") {
    where.push("search_category = ?");
    bindings.push(filters.category.slice(0, 120));
  }
  if (filters.before && validIsoDay(filters.before)) {
    where.push("published_iso < ?");
    bindings.push(filters.before);
  }
  const order = legacy ? "published_iso" : "coalesce(published_at, published_iso)";
  const boundedLimit = Number.isFinite(limit) ? Math.max(1, Math.min(40, Math.floor(limit))) : 40;
  bindings.push(boundedLimit);
  return {
    sql: `SELECT * FROM (SELECT url,title,published_iso,${legacy ? "NULL AS published_at" : "published_at"},excerpt,category,source,thumbnail_url,author_name,
      ${categoryExpression} AS search_category FROM ev_articles)
      ${where.length ? "WHERE " + where.join(" AND ") : ""}
      ORDER BY ${order} DESC, url DESC LIMIT ?`,
    bindings,
  };
}
export const FEED_KEYS = ["ev_articles", "radar_events", "policy_reports"] as const;
export type FeedKey = typeof FEED_KEYS[number];
export type FeedState = { key: FeedKey; state: "recent" | "stale" | "error" | "unknown"; lastRecordedAt: string | null };
export function summariseFeedStates(rows: Record<string, unknown>[], now = Date.now()): FeedState[] {
  return FEED_KEYS.map(key => {
    const row = rows.find(r => r.feed_key === key);
    const raw = typeof row?.last_synced_at === "string" ? row.last_synced_at : "";
    const normal = /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/.test(raw) ? raw.replace(" ", "T") + "Z" : raw;
    const ts = Date.parse(normal);
    const lastRecordedAt = Number.isFinite(ts) && ts <= now ? new Date(ts).toISOString() : null;
    const status = String(row?.status || "").toLowerCase();
    const knownResult = ["ok", "no-new-items", "wp-rest", "wp-atom", "wp-rss", "empty", "atom", "rss"].includes(status);
    const state = /error|failed|denied|blocked|429|403/.test(status) ? "error"
      : !lastRecordedAt || !knownResult ? "unknown"
      : now - ts > 2 * 60 * 60 * 1000 ? "stale" : "recent";
    return { key, state, lastRecordedAt };
  });
}
export function feedLabel(state: FeedState["state"]): string {
  return state === "error" ? "Update failed" : state === "stale" ? "Update delayed" : state === "recent" ? "Recent recorded result" : "Status unknown";
}
