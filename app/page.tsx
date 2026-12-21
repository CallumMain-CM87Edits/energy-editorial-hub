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
  const [reportItems, setReportItems] = useState<PolicyReportItem[]>(INITIAL_REPORT_ITEMS);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);

  const [radarSearch, setRadarSearch] = useState<string>("");
  const [selectedBeat, setSelectedBeat] = useState<BeatCategory>("All");
  const [selectedParliament, setSelectedParliament] = useState<string>("ALL");
  const [alertsOnly, setAlertsOnly] = useState<boolean>(false);
  const [evSiteQuery, setEvSiteQuery] = useState<string>("");
  const [watchList, setWatchList] = useState<WatchEntry[]>([]);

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
          setReportItems(deduped.reports);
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
      if (alertsOnly && !item.isHighAlert) return false;
      if (!q) return true;
      const hay = `${item.title} ${item.summary} ${item.source} ${beat} ${
        item.committeeOrBody || ""
      }`.toLowerCase();
      return hay.includes(q);
    });
  }, [radarItems, radarSearch, selectedBeat, selectedParliament, alertsOnly]);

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
              className={`ev-radar-card ${
                ev.isHighAlert ? "ev-radar-card-alert" : ""
              }`}
            >
              <div>
                <div className="ev-card-meta">
                  <span className="ev-pill">{ev.region || "UK"}</span>
                  <span className={getBeatPillClass(beat)}>{beat}</span>
                  {ev.isHighAlert && (
                    <span className="ev-alert-pill">Desk Alert</span>
                  )}
                  <span className="tabular-nums">
                    {formatReadableDate(ev.dateIso)}
                    {ev.timeLabel ? ` - ${ev.timeLabel}` : ""}
                  </span>
                </div>

                <h3 className="ev-card-title">{ev.title}</h3>
                <p className="ev-card-summary">{ev.summary}</p>
              </div>

              <div className="ev-card-actions">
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

        {/* Shared Team Watch List */}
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

        {/* Editorial Radar Filter & Search */}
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
            <button
              type="button"
              onClick={() => setAlertsOnly((v) => !v)}
              className={`ev-watch-btn ${alertsOnly ? "ev-watch-btn-active" : ""}`}
            >
              {alertsOnly ? "Desk Alerts Only: ON" : "Desk Alerts Only"}
            </button>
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

        {/* Latest Reports Preview */}
        <section className="ev-section-panel">
          <div className="ev-section-header">
            <h2 className="ev-section-title">Latest Reports &amp; OPRED Filings</h2>
            <div className="ev-toolbar-row">
              <span className="ev-count-pill">{reportItems.length}</span>
              <Link href="/reports" className="ev-source-link-btn">
                View All Reports
              </Link>
            </div>
          </div>

          {reportItems.length === 0 ? (
            <div className="ev-empty-box">No policy reports loaded yet.</div>
          ) : (
            <div className="ev-report-list">
              {reportItems.slice(0, 5).map((rep) => {
                const beat = rep.category || "Policy & Regulation";
                return (
                  <article key={rep.id} className="ev-report-row">
                    <div className="ev-report-row-body">
                      <div className="ev-card-meta">
                        <span className={getBeatPillClass(beat)}>{beat}</span>
                        {rep.docType && <span className="ev-pill">{rep.docType}</span>}
                        <span>{rep.source}</span>
                        <time className="tabular-nums">{rep.publishedIso}</time>
                      </div>
                      <h3 className="ev-card-title">{rep.title}</h3>
                      {rep.summary && <p className="ev-card-summary">{rep.summary}</p>}
                    </div>
                    <div className="ev-report-row-action">
                      <a
                        href={rep.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="ev-source-link-btn"
                      >
                        Open Document
                      </a>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </section>

        {/* Independent EnergyVoice.com Coverage Search */}
        <section className="ev-section-panel" aria-label="EnergyVoice coverage search">
          <div className="ev-section-header">
            <h2 className="ev-section-title">EnergyVoice.com Coverage Search</h2>
            <Link href="/search" className="ev-action-btn">
              Open Full Archive Search
            </Link>
          </div>
          <form
            action="/search"
            method="get"
            className="ev-toolbar-row"
            onSubmit={(e) => {
              if (!evSiteQuery.trim()) e.preventDefault();
            }}
          >
            <input
              type="search"
              name="q"
              value={evSiteQuery}
              onChange={(e) => setEvSiteQuery(e.target.value)}
              placeholder="Search past Energy Voice coverage and D1 archive (e.g. Cambo, NESO, EPL, ScotWind)..."
              className="ev-input"
            />
            <button type="submit" className="ev-source-link-btn">
              Search Archive
            </button>
          </form>
        </section>
      </main>
    </div>
  );
}
