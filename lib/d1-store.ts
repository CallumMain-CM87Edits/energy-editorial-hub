import { getRequestContext } from "@cloudflare/next-on-pages";
import type { PolicyReportItem, RadarEventItem } from "./editorial-hub";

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
