"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  BEAT_CATEGORIES,
  BeatCategory,
  EditorialHeader,
  INITIAL_RADAR_ITEMS,
  INITIAL_REPORT_ITEMS,
  PolicyReportItem,
  RadarEventItem,
  addDaysIso,
  deduplicateRadarAndReports,
  formatReadableDate,
  getBeatPillClass,
  getLondonTodayIso,
  isAdminRole,
  useEditorialSession,
} from "@/lib/editorial-hub";

interface WatchEntry {
  eventId: string;
  eventTitle: string;
  watcherName: string;
}

export default function EditorialDashboardPage() {
  const { user, authChecked } = useEditorialSession();
  const [radarItems, setRadarItems] = useState<RadarEventItem[]>(INITIAL_RADAR_ITEMS);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);

  const [radarSearch, setRadarSearch] = useState<string>("");
  const [selectedBeat, setSelectedBeat] = useState<BeatCategory>("All");
  const [selectedParliament, setSelectedParliament] = useState<string>("ALL");
  const [watchList, setWatchList] = useState<WatchEntry[]>([]);
  const [selectedEvent, setSelectedEvent] = useState<RadarEventItem | null>(null);

  useEffect(() => {
    try {
      const saved = window.localStorage.getItem("ev_editorial_watchlist");
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed)) setWatchList(parsed);
      }
    } catch {
      // Ignore storage errors
    }
  }, []);

  useEffect(() => {
    let active = true;
    async function loadFeeds() {
      try {
        setLoading(true);
        const [radarRes, reportsRes] = await Promise.all([
          fetch("/api/radar-feed", { cache: "no-store" }),
          fetch("/api/reports-feed", { cache: "no-store" }),
        ]);

        const radarData = radarRes.ok ? await radarRes.json() : { items: [] };
        const reportsData = reportsRes.ok ? await reportsRes.json() : { items: [] };

        const rawRadar: RadarEventItem[] = Array.isArray(radarData?.items)
          ? radarData.items
          : [];
        const rawReports: PolicyReportItem[] = Array.isArray(reportsData?.items)
          ? reportsData.items
          : [];

        const deduped = deduplicateRadarAndReports(rawRadar, rawReports);
        if (active) {
          setRadarItems(deduped.radar);
          setError(null);
        }
      } catch (err) {
        if (active) {
          setError(err instanceof Error ? err.message : "Failed to load editorial feeds.");
        }
      } finally {
        if (active) setLoading(false);
      }
    }
    loadFeeds();
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (!selectedEvent) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setSelectedEvent(null);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [selectedEvent]);

  const watcherDisplayName = user?.name || user?.email || "Desk Editor";

  const toggleWatch = (ev: RadarEventItem) => {
    setWatchList((prev) => {
      const exists = prev.some(
        (w) => w.eventId === ev.id && w.watcherName === watcherDisplayName
      );
      const next = exists
        ? prev.filter(
            (w) => !(w.eventId === ev.id && w.watcherName === watcherDisplayName)
          )
        : [
            ...prev,
            {
              eventId: ev.id,
              eventTitle: ev.title,
              watcherName: watcherDisplayName,
            },
          ];
      try {
        window.localStorage.setItem("ev_editorial_watchlist", JSON.stringify(next));
      } catch {
        // Ignore storage errors
      }
      return next;
    });
  };

  const filteredRadar = useMemo(() => {
    const q = radarSearch.trim().toLowerCase();
    return radarItems.filter((item) => {
      const beat = item.category || "Policy & Regulation";
      if (selectedBeat !== "All" && beat !== selectedBeat) return false;
      if (selectedParliament !== "ALL" && (item.parliament || "UK_PARL") !== selectedParliament) {
        return false;
      }
      if (!q) return true;
      const hay = `${item.title} ${item.summary} ${item.source} ${beat} ${
        item.committeeOrBody || ""
      }`.toLowerCase();
      return hay.includes(q);
    });
  }, [radarItems, radarSearch, selectedBeat, selectedParliament]);

  // Keep all events from today in "Today" until midnight UK time (Europe/London),
  // regardless of morning start time (e.g. 09:30 GMT).
  const buckets = useMemo(() => {
    const todayIso = getLondonTodayIso();
    const tomorrowIso = addDaysIso(todayIso, 1);
    const endOfWeekIso = addDaysIso(todayIso, 6);
    const endOfNextWeekIso = addDaysIso(todayIso, 13);

    const today: RadarEventItem[] = [];
    const tomorrow: RadarEventItem[] = [];
    const restOfWeek: RadarEventItem[] = [];
    const nextWeek: RadarEventItem[] = [];
    const previous: RadarEventItem[] = [];

    for (const item of filteredRadar) {
      const d = (item.dateIso || "").slice(0, 10);
      if (!d) continue;
      if (d < todayIso) {
        previous.push(item);
      } else if (d === todayIso) {
        today.push(item);
      } else if (d === tomorrowIso) {
        tomorrow.push(item);
      } else if (d <= endOfWeekIso) {
        restOfWeek.push(item);
      } else if (d <= endOfNextWeekIso) {
        nextWeek.push(item);
      } else {
        nextWeek.push(item);
      }
    }

    today.sort((a, b) => (a.timeLabel || "").localeCompare(b.timeLabel || ""));
    previous.sort((a, b) => b.dateIso.localeCompare(a.dateIso));
    return { today, tomorrow, restOfWeek, nextWeek, previous };
  }, [filteredRadar]);

  const renderRadarGrid = (items: RadarEventItem[], emptyLabel: string) => {
    if (items.length === 0) {
      return <div className="ev-empty-box">{emptyLabel}</div>;
    }

    return (
      <div className="ev-cards-grid-3">
        {items.map((ev) => {
          const watchers = watchList.filter((w) => w.eventId === ev.id);
          const isWatching = watchers.some(
            (w) => w.watcherName === watcherDisplayName
          );
          const beat = ev.category || "Policy & Regulation";

          return (
            <article
              key={ev.id}
              role="button"
              tabIndex={0}
              onClick={() => setSelectedEvent(ev)}
              onKeyDown={(e) => {
                if (e.key === "Enter" || e.key === " ") {
                  e.preventDefault();
                  setSelectedEvent(ev);
                }
              }}
              className="ev-radar-card ev-radar-card-clickable"
            >
              <div>
                <div className="ev-card-meta">
                  <span className="ev-pill">{ev.region || "UK"}</span>
                  <span className={getBeatPillClass(beat)}>{beat}</span>
                  <span className="tabular-nums">
                    {formatReadableDate(ev.dateIso)}
                    {ev.timeLabel ? ` - ${ev.timeLabel}` : ""}
                  </span>
                </div>

                <h3 className="ev-card-title">{ev.title}</h3>
                <p className="ev-card-summary">{ev.summary}</p>
              </div>

              <div className="ev-card-actions" onClick={(e) => e.stopPropagation()}>
                <button
                  type="button"
                  onClick={() => toggleWatch(ev)}
                  className={`ev-watch-btn ${
                    isWatching ? "ev-watch-btn-active" : ""
                  }`}
                >
                  {isWatching
                    ? `Watching (${watchers.length})`
                    : watchers.length > 0
                      ? `+ Watch (${watchers.length})`
                      : "+ Watch Event"}
                </button>

                <a
                  href={ev.liveStreamUrl || ev.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="ev-source-link-btn"
                >
                  {ev.liveStreamUrl ? "Watch / Review" : "Review Source"}
                </a>
              </div>
            </article>
          );
        })}
      </div>
    );
  };

  return (
    <div>
      <EditorialHeader user={user} />

      <main className="ev-dashboard-wrap">
        {authChecked && !user && (
          <div className="ev-section-panel">
            <div className="ev-section-header">
              <h2 className="ev-section-title">Editorial Session Sign-In</h2>
              <a href="https://evbooking.link/login" className="ev-source-link-btn">
                Sign In via evbooking.link
              </a>
            </div>
            <p className="ev-card-summary">
              Sign in with your Energy Voice booking account to sync team watch lists and role permissions.
            </p>
          </div>
        )}

        {watchList.length > 0 && (
          <section className="ev-section-panel" aria-label="Desk watch list">
            <div className="ev-section-header">
              <h2 className="ev-section-title">Desk Watch List</h2>
              <span className="ev-count-pill">{watchList.length}</span>
            </div>
            <div className="ev-toolbar-row">
              {watchList.map((entry) => (
                <span key={`${entry.eventId}-${entry.watcherName}`} className="ev-pill">
                  <strong>{entry.watcherName}:</strong>&nbsp;{entry.eventTitle}
                </span>
              ))}
            </div>
          </section>
        )}

        <section className="ev-section-panel" aria-label="Editorial radar filters">
          <div className="ev-section-header">
            <h2 className="ev-section-title">Parliamentary &amp; Regulatory Radar</h2>
            <div className="ev-toolbar-row">
              <span className="ev-count-pill">{filteredRadar.length} events</span>
              {isAdminRole(user) && (
                <Link href="/cost-and-data" className="ev-action-btn">
                  Live Cost &amp; Data
                </Link>
              )}
            </div>
          </div>

          <div className="ev-beat-tabs" role="tablist" aria-label="Radar beat filter">
            {BEAT_CATEGORIES.map((beat) => (
              <button
                key={beat}
                type="button"
                role="tab"
                aria-selected={selectedBeat === beat}
                onClick={() => setSelectedBeat(beat)}
                className={`ev-beat-tab ${selectedBeat === beat ? "is-active" : ""}`}
              >
                {beat}
              </button>
            ))}
          </div>

          <div className="ev-toolbar-row" style={{ marginTop: "12px" }}>
            <input
              type="search"
              value={radarSearch}
              onChange={(e) => setRadarSearch(e.target.value)}
              placeholder="Search radar events, committees, or inquiries..."
              className="ev-input"
            />
            <select
              aria-label="Filter by parliament"
              value={selectedParliament}
              onChange={(e) => setSelectedParliament(e.target.value)}
              className="ev-select"
            >
              <option value="ALL">All Legislatures</option>
              <option value="UK_PARL">UK Parliament</option>
              <option value="SCOT_PARL">Scottish Parliament</option>
              <option value="WELSH_PARL">Senedd Cymru</option>
            </select>
          </div>
        </section>

        {loading ? (
          <div className="ev-empty-box">Loading parliamentary radar from D1...</div>
        ) : error ? (
          <div className="ev-error-box">{error}</div>
        ) : (
          <>
            <section className="ev-section-panel">
              <div className="ev-section-header">
                <h2 className="ev-section-title">Today</h2>
                <span className="ev-count-pill">{buckets.today.length}</span>
              </div>
              {renderRadarGrid(buckets.today, "No parliamentary events scheduled for today.")}
            </section>

            <section className="ev-section-panel">
              <div className="ev-section-header">
                <h2 className="ev-section-title">Tomorrow</h2>
                <span className="ev-count-pill">{buckets.tomorrow.length}</span>
              </div>
              {renderRadarGrid(buckets.tomorrow, "No parliamentary events scheduled for tomorrow.")}
            </section>

            <section className="ev-section-panel">
              <div className="ev-section-header">
                <h2 className="ev-section-title">Rest of This Week</h2>
                <span className="ev-count-pill">{buckets.restOfWeek.length}</span>
              </div>
              {renderRadarGrid(buckets.restOfWeek, "No additional events scheduled for the rest of this week.")}
            </section>

            <section className="ev-section-panel">
              <div className="ev-section-header">
                <h2 className="ev-section-title">Next Week &amp; Upcoming</h2>
                <span className="ev-count-pill">{buckets.nextWeek.length}</span>
              </div>
              {renderRadarGrid(buckets.nextWeek, "No upcoming events listed beyond this week.")}
            </section>

            <section className="ev-section-panel">
              <div className="ev-section-header">
                <h2 className="ev-section-title">Previous Events (Archive)</h2>
                <span className="ev-count-pill">{buckets.previous.length}</span>
              </div>
              {renderRadarGrid(
                buckets.previous.slice(0, 9),
                "No archived events match the current filter."
              )}
            </section>
          </>
        )}

        {selectedEvent && (
          <div
            className="ev-modal-backdrop"
            role="dialog"
            aria-modal="true"
            aria-labelledby="ev-modal-title"
            onClick={() => setSelectedEvent(null)}
          >
            <div className="ev-modal-panel" onClick={(e) => e.stopPropagation()}>
              <div className="ev-modal-header">
                <div>
                  <div className="ev-card-meta">
                    <span className="ev-pill">{selectedEvent.region || "UK"}</span>
                    <span className={getBeatPillClass(selectedEvent.category)}>
                      {selectedEvent.category || "Policy & Regulation"}
                    </span>
                    {selectedEvent.eventType && (
                      <span className="ev-pill">{selectedEvent.eventType}</span>
                    )}
                  </div>
                  <h2 id="ev-modal-title" className="ev-modal-title">
                    {selectedEvent.title}
                  </h2>
                </div>
                <button
                  type="button"
                  aria-label="Close event details"
                  onClick={() => setSelectedEvent(null)}
                  className="ev-modal-close"
                >
                  ✕
                </button>
              </div>

              <div className="ev-modal-grid">
                <div className="ev-modal-field">
                  <div className="ev-modal-field-label">Date &amp; Time</div>
                  <div className="ev-modal-field-value tabular-nums">
                    {formatReadableDate(selectedEvent.dateIso)} ({selectedEvent.dateIso})
                    {selectedEvent.timeLabel ? ` · ${selectedEvent.timeLabel}` : ""}
                  </div>
                </div>
                <div className="ev-modal-field">
                  <div className="ev-modal-field-label">Source &amp; Legislature</div>
                  <div className="ev-modal-field-value">
                    {selectedEvent.source} ({selectedEvent.parliament || "UK_PARL"})
                  </div>
                </div>
                <div className="ev-modal-field">
                  <div className="ev-modal-field-label">Committee / Body</div>
                  <div className="ev-modal-field-value">
                    {selectedEvent.committeeOrBody || "Not specified"}
                  </div>
                </div>
                <div className="ev-modal-field">
                  <div className="ev-modal-field-label">Location</div>
                  <div className="ev-modal-field-value">
                    {selectedEvent.location || "Not specified"}
                  </div>
                </div>
              </div>

              <div>
                <div className="ev-modal-field-label" style={{ marginBottom: "6px" }}>
                  Event Summary &amp; Details
                </div>
                <p className="ev-modal-summary">
                  {selectedEvent.summary || "No additional summary provided."}
                </p>
              </div>

              <div className="ev-modal-actions">
                <div className="ev-toolbar-row">
                  <button
                    type="button"
                    onClick={() => toggleWatch(selectedEvent)}
                    className={`ev-watch-btn ${
                      watchList.some(
                        (w) =>
                          w.eventId === selectedEvent.id &&
                          w.watcherName === watcherDisplayName
                      )
                        ? "ev-watch-btn-active"
                        : ""
                    }`}
                  >
                    {watchList.some(
                      (w) =>
                        w.eventId === selectedEvent.id &&
                        w.watcherName === watcherDisplayName
                    )
                      ? "Watching"
                      : "+ Watch Event"}
                  </button>
                  <button
                    type="button"
                    onClick={() => setSelectedEvent(null)}
                    className="ev-action-btn"
                  >
                    Close
                  </button>
                </div>

                <div className="ev-toolbar-row">
                  {selectedEvent.liveStreamUrl && (
                    <a
                      href={selectedEvent.liveStreamUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="ev-action-btn"
                    >
                      Live Stream
                    </a>
                  )}
                  <a
                    href={selectedEvent.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="ev-source-link-btn"
                  >
                    Open Source Record
                  </a>
                </div>
              </div>
            </div>
          </div>
        )}
      </main>
    </div>
  );
}
