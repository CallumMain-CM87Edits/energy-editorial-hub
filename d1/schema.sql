CREATE TABLE IF NOT EXISTS radar_items (
  id TEXT PRIMARY KEY,
  source TEXT NOT NULL,
  chamber_or_body TEXT NOT NULL,
  item_type TEXT NOT NULL,
  external_id TEXT NOT NULL,
  title TEXT NOT NULL,
  detail_summary TEXT NOT NULL,
  beat TEXT NOT NULL,
  scheduled_date TEXT,
  time_window TEXT,
  deadline_date TEXT,
  is_past_event INTEGER NOT NULL DEFAULT 0,
  source_url TEXT NOT NULL,
  transcript_or_brief_url TEXT,
  transcript_label TEXT,
  entities_json TEXT NOT NULL DEFAULT '[]',
  content_hash TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  UNIQUE(source, external_id)
);

CREATE INDEX IF NOT EXISTS idx_radar_scheduled ON radar_items(scheduled_date);
CREATE INDEX IF NOT EXISTS idx_radar_beat ON radar_items(beat);
CREATE INDEX IF NOT EXISTS idx_radar_past ON radar_items(is_past_event);

CREATE TABLE IF NOT EXISTS ev_articles (
  id TEXT PRIMARY KEY,
  url TEXT NOT NULL UNIQUE,
  title TEXT NOT NULL,
  section TEXT NOT NULL,
  author TEXT NOT NULL,
  published_at TEXT NOT NULL,
  excerpt TEXT NOT NULL,
  entities_json TEXT NOT NULL DEFAULT '[]',
  content_hash TEXT NOT NULL,
  indexed_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_articles_published ON ev_articles(published_at);
CREATE INDEX IF NOT EXISTS idx_articles_section ON ev_articles(section);

CREATE TABLE IF NOT EXISTS cost_telemetry_snapshots (
  id TEXT PRIMARY KEY,
  recorded_at TEXT NOT NULL,
  rows_read INTEGER NOT NULL,
  rows_written INTEGER NOT NULL,
  skipped_unchanged_writes INTEGER NOT NULL,
  estimated_storage_mb REAL NOT NULL,
  notes TEXT
);
