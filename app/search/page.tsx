"use client";

import React, { useEffect, useMemo, useState } from "react";
import {
  ArchiveResultItem,
  EditorialHeader,
  EvArticleSearchItem,
  PolicyReportItem,
  RadarEventItem,
  formatArticlePublishedLabel,
  formatReportMonthDay,
  getBeatPillClass,
  useEditorialSession,
} from "@/lib/editorial-hub";

function isSafeHttpsUrl(raw?: string | null): boolean {
  if (!raw) return false;
  try {
    const u = new URL(raw);
    return u.protocol === "https:" || u.protocol === "http:";
  } catch {
    return false;
  }
}

function getArticleSortMs(art: EvArticleSearchItem): number {
  const raw = String(art.publishedAt || art.publishedIso || "").trim();
  if (!raw) return 0;
  const iso = /^\d{4}-\d{2}-\d{2}$/.test(raw) ? `${raw}T00:00:00Z` : raw;
  const ms = Date.parse(iso);
  return Number.isNaN(ms) ? 0 : ms;
}

export default function SearchPage() {
  const { user } = useEditorialSession();
  const [query, setQuery] = useState<string>("");
  const [authorFilter, setAuthorFilter] = useState<string>("");
  const [categoryFilter, setCategoryFilter] = useState<string>("ALL");
  const [beforeDate, setBeforeDate] = useState<string>("2025-12-21");
  const [archiveFromDate, setArchiveFromDate] = useState<string>("2023-01-01");
  const [aiAssist, setAiAssist] = useState<boolean>(false);

  const [loading, setLoading] = useState<boolean>(false);
  const [olderLoading, setOlderLoading] = useState<boolean>(false);
  const [archiveLoading, setArchiveLoading] = useState<boolean>(false);

  const [hasSearched, setHasSearched] = useState<boolean>(false);
  const PAGE_SIZE = 20;
  const [evPage, setEvPage] = useState<number>(1);
  const [evSource, setEvSource] = useState<string>("d1");
  const [evArticles, setEvArticles] = useState<EvArticleSearchItem[]>([]);
  const [olderEvArticles, setOlderEvArticles] = useState<EvArticleSearchItem[]>([]);
  const [radarMatches, setRadarMatches] = useState<RadarEventItem[]>([]);
  const [reportMatches, setReportMatches] = useState<PolicyReportItem[]>([]);
  const [externalArchiveMatches, setExternalArchiveMatches] = useState<ArchiveResultItem[]>([]);
  const [externalUrl, setExternalUrl] = useState<string>("https://www.energyvoice.com/");

  const hasActiveSearch =
    hasSearched ||
    query.trim().length > 0 ||
    authorFilter.trim().length > 0 ||
    categoryFilter !== "ALL";

  const runSearch = async (
    term: string,
    opts?: { includeOlder?: boolean; includeArchive?: boolean }
  ) => {
    const active =
      term.trim().length > 0 ||
      authorFilter.trim().length > 0 ||
      categoryFilter !== "ALL";
    setHasSearched(active);

    if (opts?.includeOlder) setOlderLoading(true);
    else if (opts?.includeArchive) setArchiveLoading(true);
    else setLoading(true);

    try {
      const params = new URLSearchParams({
        q: term,
        author: authorFilter,
        category: categoryFilter,
      });
      if (opts?.includeOlder) {
        params.set("includeOlder", "1");
        if (beforeDate) params.set("before", beforeDate);
      }
      if (opts?.includeArchive) {
        params.set("includeArchive", "1");
        if (archiveFromDate) params.set("fromDate", archiveFromDate);
      }

      const res = await fetch(`/api/search?${params.toString()}`, {
        cache: "no-store",
      });
      if (res.ok) {
        const data = await res.json();
        setEvPage(1);
        setEvSource(String(data?.evSource || "d1"));
        setEvArticles(Array.isArray(data?.evArticles) ? data.evArticles : []);
        if (opts?.includeOlder || Array.isArray(data?.olderEvArticles)) {
          setOlderEvArticles(
            Array.isArray(data?.olderEvArticles) ? data.olderEvArticles : []
          );
        }
        setRadarMatches(Array.isArray(data?.radarMatches) ? data.radarMatches : []);
        setReportMatches(Array.isArray(data?.reportMatches) ? data.reportMatches : []);
        if (opts?.includeArchive || Array.isArray(data?.externalArchiveMatches)) {
          setExternalArchiveMatches(
            Array.isArray(data?.externalArchiveMatches)
              ? data.externalArchiveMatches
              : []
          );
        }
        if (data?.externalSearchUrl) setExternalUrl(data.externalSearchUrl);
      }
    } finally {
      setLoading(false);
      setOlderLoading(false);
      setArchiveLoading(false);
    }
  };

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const initialQ = params.get("q") || "";
    const initialAuthor = params.get("author") || "";
    setQuery(initialQ);
    setAuthorFilter(initialAuthor);
    if (initialQ || initialAuthor) {
      setHasSearched(true);
      runSearch(initialQ);
    } else {
      fetch("/api/search?q=", { cache: "no-store" })
        .then((r) => (r.ok ? r.json() : null))
        .then((data) => {
          if (!data) return;
          setEvSource(String(data?.evSource || "d1"));
          setEvArticles(Array.isArray(data?.evArticles) ? data.evArticles : []);
          setRadarMatches([]);
          setReportMatches([]);
        })
        .catch(() => {});
    }
  }, []);

  const availableCategories = useMemo(() => {
    const s = new Set<string>();
    for (const art of [...evArticles, ...olderEvArticles]) {
      if (art.category) s.add(art.category);
    }
    return Array.from(s).sort((a, b) => a.localeCompare(b));
  }, [evArticles, olderEvArticles]);

  const sortedMatchedEvArticles = useMemo(() => {
    const authorQ = authorFilter.trim().toLowerCase();
    return evArticles
      .filter((art) => {
        if (categoryFilter !== "ALL" && (art.category || "") !== categoryFilter) {
          return false;
        }
        if (!authorQ) return true;
        return String(art.authorName || "").toLowerCase().includes(authorQ);
      })
      .sort((a, b) => {
        const diff = getArticleSortMs(b) - getArticleSortMs(a);
        if (diff !== 0) return diff;
        return b.url.localeCompare(a.url);
      });
  }, [evArticles, authorFilter, categoryFilter]);

  const totalEvPages = Math.max(1, Math.ceil(sortedMatchedEvArticles.length / PAGE_SIZE));
  const currentEvPage = Math.min(evPage, totalEvPages);

  const filteredEvArticles = useMemo(() => {
    const start = (currentEvPage - 1) * PAGE_SIZE;
    return sortedMatchedEvArticles.slice(start, start + PAGE_SIZE);
  }, [sortedMatchedEvArticles, currentEvPage]);

  const sortedOlderEvArticles = useMemo(() => {
    return [...olderEvArticles].sort((a, b) => {
      const diff = getArticleSortMs(b) - getArticleSortMs(a);
      if (diff !== 0) return diff;
      return b.url.localeCompare(a.url);
    });
  }, [olderEvArticles]);

  return (
    <div>
      <EditorialHeader user={user} />

      <main className="ev-dashboard-wrap">
        <section className="ev-section-panel" aria-label="Search Energy Voice archive">
          <div className="ev-section-header">
            <h1 className="ev-section-title">Search EnergyVoice.com &amp; Hub Archive</h1>
            <div className="ev-toolbar-row">
              <span className="ev-pill">Source: {evSource.toUpperCase()}</span>
              <button
                type="button"
                onClick={() => setAiAssist((v) => !v)}
                className={`ev-watch-btn ${aiAssist ? "ev-watch-btn-active" : ""}`}
              >
                {aiAssist ? "AI Assist: ON" : "AI Assist: OFF"}
              </button>
            </div>
          </div>

          <form
            className="ev-toolbar-row"
            onSubmit={(e) => {
              e.preventDefault();
              runSearch(query);
            }}
          >
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search tickers (BP, SSE, NSTA, NESO, EPL, CCS, SMR, AR7) or topics..."
              className="ev-input"
            />
            <input
              type="search"
              value={authorFilter}
              onChange={(e) => {
                setAuthorFilter(e.target.value);
                setEvPage(1);
              }}
              placeholder="Filter by author (e.g. Erikka Askeland, Ryan Duff)..."
              className="ev-input"
            />
            <select
              aria-label="Filter Energy Voice coverage by category"
              value={categoryFilter}
              onChange={(e) => {
                setCategoryFilter(e.target.value);
                setEvPage(1);
              }}
              className="ev-select"
            >
              <option value="ALL">All EV Categories ({availableCategories.length})</option>
              {availableCategories.map((cat) => (
                <option key={cat} value={cat}>
                  {cat}
                </option>
              ))}
            </select>
            <button type="submit" className="ev-source-link-btn">
              Search
            </button>
            <a
              href={externalUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="ev-action-btn"
            >
              Open on EnergyVoice.com
            </a>
          </form>

          <div className="ev-toolbar-row" style={{ marginTop: "12px" }}>
            <label className="ev-card-meta" style={{ gap: "6px" }}>
              <span>EV older than:</span>
              <input
                type="date"
                value={beforeDate}
                onChange={(e) => setBeforeDate(e.target.value)}
                className="ev-select"
                style={{ minHeight: "34px", padding: "4px 8px" }}
              />
            </label>
            <button
              type="button"
              disabled={!query.trim() || olderLoading}
              onClick={() => runSearch(query, { includeOlder: true })}
              className="ev-watch-btn"
            >
              {olderLoading ? "Searching WP Archive..." : "Search Older EV Archive (>12m)"}
            </button>

            <label className="ev-card-meta" style={{ gap: "6px" }}>
              <span>Gov/Parl from:</span>
              <input
                type="date"
                value={archiveFromDate}
                onChange={(e) => setArchiveFromDate(e.target.value)}
                className="ev-select"
                style={{ minHeight: "34px", padding: "4px 8px" }}
              />
            </label>
            <button
              type="button"
              disabled={!query.trim() || archiveLoading}
              onClick={() => runSearch(query, { includeArchive: true })}
              className="ev-watch-btn"
            >
              {archiveLoading ? "Searching Gov/Parl..." : "Search Gov & Parliament Archive"}
            </button>
          </div>
        </section>

        {loading ? (
          <div className="ev-empty-box">Searching D1 archive...</div>
        ) : (
          <>
            <section className="ev-section-panel" aria-label="EnergyVoice.com coverage results">
              <div className="ev-section-header">
                <h2 className="ev-section-title">EnergyVoice.com Coverage (D1 Archive)</h2>
                <span className="ev-count-pill">{sortedMatchedEvArticles.length}</span>
              </div>
              {filteredEvArticles.length === 0 ? (
                <div className="ev-empty-box">
                  No Energy Voice articles matched in D1
                  {query.trim() ? ` for "${query}"` : ""}.
                </div>
              ) : (
                <div className="ev-coverage-grid">
                  {filteredEvArticles.map((art) => (
                    <article key={art.url} className="ev-coverage-card">
                      <div className="ev-coverage-thumb-wrap">
                        {isSafeHttpsUrl(art.thumbnailUrl) ? (
                          <img
                            src={art.thumbnailUrl || ""}
                            alt={art.title}
                            loading="lazy"
                            className="ev-coverage-thumb"
                          />
                        ) : (
                          <span className="ev-coverage-thumb-fallback">EV</span>
                        )}
                      </div>

                      <div className="ev-coverage-body">
                        <div>
                          <div className="ev-card-meta">
                            <span className="ev-pill">{art.source || "Energy Voice"}</span>
                            {art.category && (
                              <span className={getBeatPillClass(art.category)}>
                                {art.category}
                              </span>
                            )}
                            {(art.publishedAt || art.publishedIso) && (
                              <time className="tabular-nums">
                                {formatArticlePublishedLabel(art.publishedAt, art.publishedIso)}
                              </time>
                            )}
                          </div>
                          <h3 className="ev-coverage-title">
                            <a
                              href={isSafeHttpsUrl(art.url) ? art.url : externalUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                            >
                              {art.title}
                            </a>
                          </h3>
                          {art.authorName && (
                            <div className="ev-card-meta" style={{ marginTop: "4px" }}>
                              <button
                                type="button"
                                className="ev-dropdown-clear"
                                onClick={() => {
                                  setAuthorFilter(art.authorName || "");
                                  setEvPage(1);
                                }}
                              >
                                By {art.authorName}
                              </button>
                            </div>
                          )}
                          {art.excerpt && (
                            <p className="ev-coverage-excerpt">{art.excerpt}</p>
                          )}
                        </div>

                        <div className="ev-coverage-footer">
                          <a
                            href={isSafeHttpsUrl(art.url) ? art.url : externalUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="ev-source-link-btn"
                          >
                            Read Article
                          </a>
                        </div>
                      </div>
                    </article>
                  ))}
                </div>
              )}

              {sortedMatchedEvArticles.length > PAGE_SIZE && (
                <div className="ev-pagination-bar">
                  <span>
                    Page {currentEvPage} of {totalEvPages} (20 per page)
                  </span>
                  <div className="ev-pagination-controls">
                    <button
                      type="button"
                      disabled={currentEvPage <= 1}
                      onClick={() => setEvPage((p) => Math.max(1, p - 1))}
                      className="ev-action-btn"
                    >
                      Previous
                    </button>
                    <button
                      type="button"
                      disabled={currentEvPage >= totalEvPages}
                      onClick={() => setEvPage((p) => Math.min(totalEvPages, p + 1))}
                      className="ev-action-btn"
                    >
                      Next
                    </button>
                  </div>
                </div>
              )}
            </section>

            {sortedOlderEvArticles.length > 0 && (
              <section className="ev-section-panel" aria-label="Older Energy Voice archive">
                <div className="ev-section-header">
                  <h2 className="ev-section-title">
                    Older EnergyVoice.com Results (Live WP Archive)
                  </h2>
                  <span className="ev-count-pill">{sortedOlderEvArticles.length}</span>
                </div>
                <div className="ev-coverage-grid">
                  {sortedOlderEvArticles.map((art) => (
                    <article key={art.url} className="ev-coverage-card">
                      <div className="ev-coverage-thumb-wrap">
                        {isSafeHttpsUrl(art.thumbnailUrl) ? (
                          <img
                            src={art.thumbnailUrl || ""}
                            alt={art.title}
                            loading="lazy"
                            className="ev-coverage-thumb"
                          />
                        ) : (
                          <span className="ev-coverage-thumb-fallback">EV</span>
                        )}
                      </div>
                      <div className="ev-coverage-body">
                        <div>
                          <div className="ev-card-meta">
                            <span className="ev-pill">{art.source || "Archive"}</span>
                            {art.category && (
                              <span className={getBeatPillClass(art.category)}>
                                {art.category}
                              </span>
                            )}
                            {(art.publishedAt || art.publishedIso) && (
                              <time className="tabular-nums">
                                {formatArticlePublishedLabel(art.publishedAt, art.publishedIso)}
                              </time>
                            )}
                          </div>
                          <h3 className="ev-coverage-title">
                            <a
                              href={isSafeHttpsUrl(art.url) ? art.url : externalUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                            >
                              {art.title}
                            </a>
                          </h3>
                          {art.authorName && (
                            <div className="ev-card-meta" style={{ marginTop: "4px" }}>
                              <span>By {art.authorName}</span>
                            </div>
                          )}
                          {art.excerpt && (
                            <p className="ev-coverage-excerpt">{art.excerpt}</p>
                          )}
                        </div>
                        <div className="ev-coverage-footer">
                          <a
                            href={isSafeHttpsUrl(art.url) ? art.url : externalUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="ev-source-link-btn"
                          >
                            Read Article
                          </a>
                        </div>
                      </div>
                    </article>
                  ))}
                </div>
              </section>
            )}

            <section className="ev-section-panel">
              <div className="ev-section-header">
                <h2 className="ev-section-title">Radar Events</h2>
                <span className="ev-count-pill">
                  {hasActiveSearch ? radarMatches.length : 0}
                </span>
              </div>
              {!hasActiveSearch ? (
                <div className="ev-empty-box">
                  Enter a search term or filter above to query Radar Events.
                </div>
              ) : radarMatches.length === 0 ? (
                <div className="ev-empty-box">No radar events matched.</div>
              ) : (
                <div className="ev-cards-grid-3">
                  {radarMatches.slice(0, 12).map((ev) => (
                    <article key={ev.id} className="ev-radar-card">
                      <div>
                        <div className="ev-card-meta">
                          <span className={getBeatPillClass(ev.category)}>
                            {ev.category || "Policy & Regulation"}
                          </span>
                          <time className="tabular-nums">{ev.dateIso}</time>
                        </div>
                        <h3 className="ev-card-title">{ev.title}</h3>
                        <p className="ev-card-summary">{ev.summary}</p>
                      </div>
                      <div className="ev-card-actions">
                        <a
                          href={ev.url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="ev-source-link-btn"
                        >
                          Review Source
                        </a>
                      </div>
                    </article>
                  ))}
                </div>
              )}
            </section>

            <section className="ev-section-panel">
              <div className="ev-section-header">
                <h2 className="ev-section-title">Reports &amp; Filings</h2>
                <span className="ev-count-pill">
                  {hasActiveSearch ? reportMatches.length : 0}
                </span>
              </div>
              {!hasActiveSearch ? (
                <div className="ev-empty-box">
                  Enter a search term or filter above to query Reports &amp; Filings.
                </div>
              ) : reportMatches.length === 0 ? (
                <div className="ev-empty-box">No reports matched.</div>
              ) : (
                <div className="ev-report-list">
                  {reportMatches.slice(0, 15).map((rep) => (
                    <article key={rep.id} className="ev-report-row">
                      <div className="ev-report-row-body">
                        <div className="ev-card-meta">
                          <span className={getBeatPillClass(rep.category)}>
                            {rep.category || "Policy & Regulation"}
                          </span>
                          {rep.docType && <span className="ev-pill">{rep.docType}</span>}
                          <time className="tabular-nums">
                            {formatReportMonthDay(rep.publishedIso)}
                          </time>
                        </div>
                        <h3 className="ev-card-title">{rep.title}</h3>
                        <p className="ev-card-summary">{rep.summary}</p>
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
                  ))}
                </div>
              )}
            </section>

            {externalArchiveMatches.length > 0 && (
              <section className="ev-section-panel" aria-label="Historical Gov and Parliament archive">
                <div className="ev-section-header">
                  <h2 className="ev-section-title">
                    Historical Gov &amp; Parliament Archive
                  </h2>
                  <span className="ev-count-pill">{externalArchiveMatches.length}</span>
                </div>
                <div className="ev-report-list">
                  {externalArchiveMatches.map((item) => (
                    <article key={item.id} className="ev-report-row">
                      <div className="ev-report-row-body">
                        <div className="ev-card-meta">
                          <span className="ev-pill">{item.source}</span>
                          {item.docType && <span className="ev-pill">{item.docType}</span>}
                          {item.publishedIso && (
                            <time className="tabular-nums">{item.publishedIso}</time>
                          )}
                        </div>
                        <h3 className="ev-card-title">{item.title}</h3>
                        <p className="ev-card-summary">{item.summary}</p>
                      </div>
                      <div className="ev-report-row-action">
                        <a
                          href={isSafeHttpsUrl(item.url) ? item.url : externalUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="ev-source-link-btn"
                        >
                          Open Record
                        </a>
                      </div>
                    </article>
                  ))}
                </div>
              </section>
            )}
          </>
        )}
      </main>
    </div>
  );
}
