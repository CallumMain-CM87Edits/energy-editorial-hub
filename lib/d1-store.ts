export interface D1PreparedStatement {
  bind: (...values: unknown[]) => D1PreparedStatement;
  all: <T = Record<string, unknown>>() => Promise<{ results?: T[] }>;
  run: () => Promise<{ success?: boolean }>;
}

export interface D1DatabaseBinding {
  prepare: (sql: string) => D1PreparedStatement;
  batch: (statements: D1PreparedStatement[]) => Promise<unknown[]>;
}

export interface RadarEventRow {
  id: string;
  title: string;
  source: string;
  region: string | null;
  parliament: string | null;
  category: string;
  date_iso: string;
  time_label: string;
  summary: string;
  url: string;
  live_stream_url: string | null;
  committee_or_body: string | null;
  location: string | null;
  updated_at: string;
}

export interface PolicyReportRow {
  id: string;
  title: string;
  source: string;
  region: string;
  parliament: string;
  category: string;
  published_iso: string;
  summary: string;
  url: string;
  doc_type: string | null;
  updated_at: string;
}

export function getD1Binding(): D1DatabaseBinding | null {
  const g = globalThis as unknown as {
    env?: { DB?: D1DatabaseBinding };
    __env?: { DB?: D1DatabaseBinding };
  };
  const db = g.env?.DB || g.__env?.DB;
  if (db && typeof db.prepare === "function" && typeof db.batch === "function") {
    return db;
  }
  return null;
}

export async function upsertRadarEventsToD1(
  db: D1DatabaseBinding,
  events: Array<{
    id: string;
    title: string;
    source: string;
    region?: "UK" | "Scotland" | "Wales";
    parliament?: "UK_PARL" | "SCOT_PARL" | "WELSH_PARL" | "OTHER";
    category: string;
    dateIso: string;
    timeLabel: string;
    summary: string;
    url: string;
    liveStreamUrl?: string;
    committeeOrBody?: string;
    location?: string;
  }>
): Promise<number> {
  if (!events.length) return 0;

  const sql = `
    INSERT INTO radar_events (
      id, title, source, region, parliament, category,
      date_iso, time_label, summary, url, live_stream_url,
      committee_or_body, location, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, datetime('now'))
    ON CONFLICT(id) DO UPDATE SET
      title = excluded.title,
      source = excluded.source,
      region = excluded.region,
      parliament = excluded.parliament,
      category = excluded.category,
      date_iso = excluded.date_iso,
      time_label = excluded.time_label,
      summary = excluded.summary,
      url = excluded.url,
      live_stream_url = excluded.live_stream_url,
      committee_or_body = excluded.committee_or_body,
      location = excluded.location,
      updated_at = datetime('now')
  `;

  const statements = events.slice(0, 60).map((ev) =>
    db
      .prepare(sql)
      .bind(
        ev.id,
        ev.title,
        ev.source,
        ev.region || "UK",
        ev.parliament || "UK_PARL",
        ev.category || "Policy & Regulation",
        ev.dateIso,
        ev.timeLabel,
        ev.summary,
        ev.url,
        ev.liveStreamUrl || null,
        ev.committeeOrBody || null,
        ev.location || null
      )
  );

  await db.batch(statements);
  return statements.length;
}

export async function upsertPolicyReportsToD1(
  db: D1DatabaseBinding,
  reports: Array<{
    id: string;
    title: string;
    source: string;
    region: "UK" | "Scotland" | "Wales";
    parliament: "UK_PARL" | "SCOT_PARL" | "WELSH_PARL" | "OTHER";
    category: string;
    publishedIso: string;
    summary: string;
    url: string;
    docType?: string;
  }>
): Promise<number> {
  if (!reports.length) return 0;

  const sql = `
    INSERT INTO policy_reports (
      id, title, source, region, parliament, category,
      published_iso, summary, url, doc_type, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, datetime('now'))
    ON CONFLICT(url) DO UPDATE SET
      title = excluded.title,
      source = excluded.source,
      region = excluded.region,
      parliament = excluded.parliament,
      category = excluded.category,
      published_iso = excluded.published_iso,
      summary = excluded.summary,
      doc_type = excluded.doc_type,
      updated_at = datetime('now')
  `;

  const statements = reports.slice(0, 60).map((rep) =>
    db
      .prepare(sql)
      .bind(
        rep.id,
        rep.title,
        rep.source,
        rep.region,
        rep.parliament,
        rep.category || "Policy & Regulation",
        rep.publishedIso,
        rep.summary,
        rep.url,
        rep.docType || "Policy paper"
      )
  );

  await db.batch(statements);
  return statements.length;
}

export async function recordFeedSyncState(
  db: D1DatabaseBinding,
  feedKey: string,
  itemCount: number,
  status: "ok" | "empty" | "error"
): Promise<void> {
  const sql = `
    INSERT INTO feed_sync_state (feed_key, last_synced_at, item_count, status)
    VALUES (?, datetime('now'), ?, ?)
    ON CONFLICT(feed_key) DO UPDATE SET
      last_synced_at = datetime('now'),
      item_count = excluded.item_count,
      status = excluded.status
  `;
  await db.batch([db.prepare(sql).bind(feedKey, itemCount, status)]);
}
