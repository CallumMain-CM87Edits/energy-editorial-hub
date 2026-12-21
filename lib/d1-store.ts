import { getRequestContext } from "@cloudflare/next-on-pages";
import type { EvArticleSearchItem, PolicyReportItem, RadarEventItem } from "./editorial-hub";

export interface D1PreparedStatement {
  bind(...values: unknown[]): D1PreparedStatement;
  all<T = Record<string, unknown>>(): Promise<{ results?: T[] }>;
  first<T = Record<string, unknown>>(): Promise<T | null>;
}

export interface D1DatabaseLike {
  prepare(query: string): D1PreparedStatement;
}

export function getD1Binding(): D1DatabaseLike | null {
  try {
    const ctx = getRequestContext();
    const env = ctx?.env as Record<string, unknown> | undefined;
    if (env?.DB && typeof (env.DB as D1DatabaseLike).prepare === "function") {
      return env.DB as D1DatabaseLike;
    }
  } catch {
    // Not running inside next-on-pages request context
  }

  const g = globalThis as Record<string, unknown>;
  if (g?.DB && typeof (g.DB as D1DatabaseLike).prepare === "function") {
    return g.DB as D1DatabaseLike;
  }

  return null;
}

export async function readRadarEventsFromD1(
  db: D1DatabaseLike,
  limit = 200
): Promise<RadarEventItem[]> {
  const res = await db
    .prepare(
      `SELECT
        id, title, source, region, parliament, category,
        date_iso, time_label, summary, url, live_stream_url,
        committee_or_body, location, event_type, is_relevant
      FROM radar_events
      WHERE COALESCE(is_relevant, 1) = 1
        AND LOWER(COALESCE(title, '') || ' ' || COALESCE(summary, '') || ' ' || COALESCE(committee_or_body, '')) NOT LIKE '%police scotland%'
        AND LOWER(COALESCE(title, '') || ' ' || COALESCE(summary, '') || ' ' || COALESCE(committee_or_body, '')) NOT LIKE '%scottish police%'
      ORDER BY date_iso ASC, id ASC
      LIMIT ?`
    )
    .bind(limit)
    .all<Record<string, unknown>>();

  const rows = Array.isArray(res?.results) ? res.results : [];
  return rows.map((r) => ({
    id: String(r.id || ""),
    title: String(r.title || ""),
    source: String(r.source || "UK Parliament"),
    region: r.region ? String(r.region) : "UK",
    parliament: r.parliament ? String(r.parliament) : "UK_PARL",
    category: r.category ? String(r.category) : "Policy & Regulation",
    dateIso: String(r.date_iso || ""),
    timeLabel: r.time_label ? String(r.time_label) : "00:00 GMT",
    summary: String(r.summary || ""),
    url: String(r.url || "https://committees.parliament.uk"),
    liveStreamUrl: r.live_stream_url ? String(r.live_stream_url) : undefined,
    committeeOrBody: r.committee_or_body ? String(r.committee_or_body) : undefined,
    location: r.location ? String(r.location) : undefined,
    eventType: r.event_type ? String(r.event_type) : undefined,
    isHighAlert: /fmq|pmq|gb energy|neso|grangemouth|north sea|epl/i.test(
      `${r.title || ""} ${r.summary || ""}`
    ),
  }));
}

export async function readPolicyReportsFromD1(
  db: D1DatabaseLike,
  limit = 200
): Promise<PolicyReportItem[]> {
  const res = await db
    .prepare(
      `SELECT
        id, title, source, region, parliament, category,
        published_iso, summary, url, doc_type, committee_or_body
      FROM policy_reports
      WHERE COALESCE(is_correspondence, 0) = 0
        AND COALESCE(is_excluded_noise, 0) = 0
        AND LOWER(COALESCE(title, '')) NOT LIKE '%public notice%'
        AND LOWER(COALESCE(summary, '')) NOT LIKE '%public notice%'
        AND LOWER(COALESCE(title, '') || ' ' || COALESCE(summary, '') || ' ' || COALESCE(committee_or_body, '')) NOT LIKE '%police scotland%'
        AND LOWER(COALESCE(title, '') || ' ' || COALESCE(summary, '') || ' ' || COALESCE(committee_or_body, '')) NOT LIKE '%scottish police%'
      ORDER BY published_iso DESC, id DESC
      LIMIT ?`
    )
    .bind(limit)
    .all<Record<string, unknown>>();

  const rows = Array.isArray(res?.results) ? res.results : [];
  return rows.map((r) => ({
    id: String(r.id || ""),
    title: String(r.title || ""),
    source: String(r.source || "UK Parliament Committee"),
    region: r.region ? String(r.region) : "UK",
    parliament: r.parliament ? String(r.parliament) : "UK_PARL",
    category: r.category ? String(r.category) : "Policy & Regulation",
    publishedIso: String(r.published_iso || ""),
    summary: String(r.summary || ""),
    url: String(r.url || ""),
    docType: r.doc_type ? String(r.doc_type) : "Policy paper",
    committeeOrBody: r.committee_or_body ? String(r.committee_or_body) : undefined,
  }));
}

export async function recordFeedSyncState(
  db: D1DatabaseLike,
  feedKey: string,
  itemCount: number,
  status = "ok"
): Promise<void> {
  await db
    .prepare(
      `INSERT INTO feed_sync_state (feed_key, last_synced_at, item_count, status)
       VALUES (?, datetime('now'), ?, ?)
       ON CONFLICT(feed_key) DO UPDATE SET
         last_synced_at = datetime('now'),
         item_count = excluded.item_count,
         status = excluded.status`
    )
    .bind(feedKey, itemCount, status)
    .all();
}

export async function upsertRadarEventsToD1(
  db: D1DatabaseLike,
  events: RadarEventItem[]
): Promise<number> {
  let inserted = 0;
  for (const ev of events.slice(0, 150)) {
    await db
      .prepare(
        `INSERT INTO radar_events (
          id, title, source, region, parliament, category,
          date_iso, time_label, summary, url, live_stream_url,
          committee_or_body, location, event_type, is_relevant,
          updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, datetime('now'))
        ON CONFLICT(id) DO NOTHING`
      )
      .bind(
        ev.id,
        ev.title,
        ev.source,
        ev.region || "UK",
        ev.parliament || "UK_PARL",
        ev.category || "Policy & Regulation",
        ev.dateIso,
        ev.timeLabel || "00:00 GMT",
        ev.summary,
        ev.url,
        ev.liveStreamUrl || null,
        ev.committeeOrBody || null,
        ev.location || null,
        ev.eventType || "Committee session"
      )
      .all();
    inserted += 1;
  }
  return inserted;
}

export async function upsertPolicyReportsToD1(
  db: D1DatabaseLike,
  reports: PolicyReportItem[]
): Promise<number> {
  let inserted = 0;
  for (const rep of reports.slice(0, 150)) {
    await db
      .prepare(
        `INSERT INTO policy_reports (
          id, title, source, region, parliament, category,
          published_iso, summary, url, doc_type, committee_or_body,
          is_correspondence, is_excluded_noise, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, 0, datetime('now'))
        ON CONFLICT(url) DO NOTHING`
      )
      .bind(
        rep.id,
        rep.title,
        rep.source,
        rep.region || "UK",
        rep.parliament || "UK_PARL",
        rep.category || "Policy & Regulation",
        rep.publishedIso,
        rep.summary,
        rep.url,
        rep.docType || "Policy paper",
        rep.committeeOrBody || null
      )
      .all();
    inserted += 1;
  }
  return inserted;
}

function inferCategoryFromUrlAndTitle(url: string, title: string, category?: string): string {
  const cleanCat = String(category || "").trim();
  const hay = `${url} ${title}`.toLowerCase();
  if (/\/podcast\//i.test(url) || /\bpodcast\b/i.test(title)) {
    return "Podcast";
  }
  if (cleanCat && cleanCat !== "Policy & Regulation") {
    return cleanCat;
  }
  if (hay.includes("renewables-energy-transition") || hay.includes("wind")) {
    return "Energy Transition";
  }
  if (hay.includes("oilandgas") || hay.includes("north-sea")) {
    return "North Sea";
  }
  if (hay.includes("opinion")) {
    return "Opinion";
  }
  return cleanCat || "News";
}

function parseTimestampMs(raw?: string | null): number {
  const s = String(raw || "").trim();
  if (!s) return 0;
  const normalized = /^\d{4}-\d{2}-\d{2}$/.test(s) ? `${s}T00:00:00Z` : s;
  const ms = Date.parse(normalized);
  return Number.isNaN(ms) ? 0 : ms;
}

export async function readEvArticlesFromD1(
  db: D1DatabaseLike,
  queryText: string,
  tokens: string[],
  limit = 40
): Promise<EvArticleSearchItem[]> {
  const cleanQ = String(queryText || "").trim().toLowerCase();
  const terms = tokens.length > 0 ? tokens : cleanQ ? [cleanQ] : [];

  let rows: Record<string, unknown>[] = [];
  try {
    const res = await db
      .prepare(
        `SELECT url, title, published_iso, published_at, excerpt, category, source, thumbnail_url, author_name
         FROM ev_articles
         ORDER BY COALESCE(published_at, published_iso) DESC, url DESC
         LIMIT 1500`
      )
      .all<Record<string, unknown>>();
    rows = Array.isArray(res?.results) ? res.results : [];
  } catch {
    const fallbackRes = await db
      .prepare(
        `SELECT url, title, published_iso, excerpt, category, source, thumbnail_url, author_name
         FROM ev_articles
         ORDER BY published_iso DESC, url DESC
         LIMIT 1500`
      )
      .all<Record<string, unknown>>();
    rows = Array.isArray(fallbackRes?.results) ? fallbackRes.results : [];
  }

  const mapped: EvArticleSearchItem[] = rows.map((r) => {
    const url = String(r.url || "");
    const title = String(r.title || "");
    const rawCat = r.category ? String(r.category) : undefined;
    return {
      url,
      title,
      publishedIso: String(r.published_iso || ""),
      publishedAt: r.published_at ? String(r.published_at) : null,
      excerpt: r.excerpt ? String(r.excerpt) : "",
      category: inferCategoryFromUrlAndTitle(url, title, rawCat),
      source: r.source ? String(r.source) : "Energy Voice",
      authorName: r.author_name ? String(r.author_name) : null,
      thumbnailUrl: r.thumbnail_url ? String(r.thumbnail_url) : null,
    };
  });

  mapped.sort((a, b) => {
    const diff =
      parseTimestampMs(b.publishedAt || b.publishedIso) -
      parseTimestampMs(a.publishedAt || a.publishedIso);
    if (diff !== 0) return diff;
    return b.url.localeCompare(a.url);
  });

  if (terms.length === 0) {
    return mapped.slice(0, limit);
  }

  return mapped
    .filter((item) => {
      const hay = `${item.title} ${item.excerpt} ${item.authorName || ""} ${
        item.category || ""
      } ${item.url}`.toLowerCase();
      return terms.every((tok) => hay.includes(tok));
    })
    .slice(0, limit);
}
