"use client";

import { CopilotLaunch, FeedStatusStrip } from "@/lib/research-maintenance";
import type { FeedState } from "@/lib/maintenance-search";
import React, { useEffect, useMemo, useState, useRef } from "react";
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
  const [searchError, setSearchError] = useState<string | null>(null);
  const [sourceWarnings, setSourceWarnings] = useState<string[]>([]);
  const [submittedLabel, setSubmittedLabel] = useState("Latest indexed articles");
  const [resultBefore, setResultBefore] = useState<string | null>(null);
  const [feedStates, setFeedStates] = useState<FeedState[]>([]);
  const [seenCategories, setSeenCategories] = useState<string[]>([]);
  const searchSequence = useRef(0);
  const [archiveAttempted, setArchiveAttempted] = useState(false);

  const [loading, setLoading] = useState<boolean>(false);
  const [olderLoading, setOlderLoading] = useState<boolean>(false);
  const [archiveLoading, setArchiveLoading] = useState<boolean>(false);

  const [hasSearched, setHasSearched] = useState<boolean>(false);
  const PAGE_SIZE = 20;
  const [evPage, setEvPage] = useState<number>(1);
  const [evSource, setEvSource] = useState<string>("d1");
  const [evArticles, setEvArticles] = useState<EvArticleSearchItem[]>([]);
  const [radarMatches, setRadarMatches] = useState<RadarEventItem[]>([]);
  const [reportMatches, setReportMatches] = useState<PolicyReportItem[]>([]);
  const [externalArchiveMatches, setExternalArchiveMatches] = useState<ArchiveResultItem[]>([]);
  const [externalUrl, setExternalUrl] = useState<string>("https://www.energyvoice.com/");

  const hasActiveSearch = hasSearched;

  const runSearch = async (
    term: string,
    opts?: { includeOlder?: boolean; includeArchive?: boolean; initialAuthor?: string; initialCategory?: string }
  ) => {
    const person = opts?.initialAuthor ?? authorFilter;
    const category = opts?.initialCategory ?? categoryFilter;
    const active = term.trim().length > 0 || person.trim().length > 0 || category !== "ALL";
    const sequence = ++searchSequence.current;
    setHasSearched(active);
    setSearchError(null);
    setSourceWarnings([]);
    setSubmittedLabel([term.trim(), person.trim() && "Author: " + person.trim(), category !== "ALL" && category].filter(Boolean).join(" · ") || "Latest indexed articles");
    setEvArticles([]); setRadarMatches([]); setReportMatches([]); setExternalArchiveMatches([]);
    setArchiveAttempted(Boolean(opts?.includeArchive));
    setEvPage(1);
    setLoading(true);
    setOlderLoading(Boolean(opts?.includeOlder));
    setArchiveLoading(Boolean(opts?.includeArchive));
    try {
      const params = new URLSearchParams({ q: term, author: person, category });
      if (opts?.includeOlder) {
        params.set("includeOlder", "1");
        if (beforeDate) params.set("before", beforeDate);
      }
      if (opts?.includeArchive) {
        params.set("includeArchive", "1");
        if (archiveFromDate) params.set("fromDate", archiveFromDate);
      }
      const res = await fetch(`/api/search?${params.toString()}`, { cache: "no-store" });
      const data = await res.json();
      if (sequence !== searchSequence.current) return;
      if (!res.ok) throw new Error(data?.error || "The archive is unavailable.");
      if (!Array.isArray(data?.evArticles)) throw new Error("Invalid archive response.");
      setSourceWarnings(Array.isArray(data.sourceWarnings) ? data.sourceWarnings.filter((v: unknown): v is string => typeof v === "string") : []);
      setResultBefore(typeof data.before === "string" ? data.before : null);
      setEvSource(String(data.evSource || "d1"));
      setFeedStates(Array.isArray(data.feedStates) ? data.feedStates : []);
      setEvArticles(data.evArticles);
      setSeenCategories(prev => Array.from(new Set([...prev, ...data.evArticles.map((a: EvArticleSearchItem) => a.category).filter((v: unknown): v is string => typeof v === "string" && Boolean(v))])));
      setRadarMatches(Array.isArray(data.radarMatches) ? data.radarMatches : []);
      setReportMatches(Array.isArray(data.reportMatches) ? data.reportMatches : []);
      setExternalArchiveMatches(Array.isArray(data.externalArchiveMatches) ? data.externalArchiveMatches : []);
      if (data.externalSearchUrl) setExternalUrl(data.externalSearchUrl);
    } catch (err) {
      if (sequence === searchSequence.current) {
        setSearchError(err instanceof Error ? err.message : "The search could not be completed.");
        setFeedStates([]);
      }
    } finally {
      if (sequence === searchSequence.current) {
        setLoading(false); setOlderLoading(false); setArchiveLoading(false);
      }
    }
  };

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const initialQ = (params.get("q") || "").slice(0, 200);
    const initialAuthor = (params.get("author") || "").slice(0, 120);
    const initialCategory = (params.get("category") || "ALL").slice(0, 120);
    setQuery(initialQ); setAuthorFilter(initialAuthor); setCategoryFilter(initialCategory);
    void runSearch(initialQ, { initialAuthor, initialCategory });
    return () => { searchSequence.current += 1; };
  }, []);

  const availableCategories = useMemo(() => Array.from(new Set([...seenCategories, ...(categoryFilter !== "ALL" ? [categoryFilter] : [])])).sort((a,b) => a.localeCompare(b)), [seenCategories, categoryFilter]);

  const sortedMatchedEvArticles = useMemo(() => {
    return [...evArticles]
      .sort((a, b) => {
        const diff = getArticleSortMs(b) - getArticleSortMs(a);
        if (diff !== 0) return diff;
        return b.url.localeCompare(a.url);
      });
  }, [evArticles]);

  const totalEvPages = Math.max(1, Math.ceil(sortedMatchedEvArticles.length / PAGE_SIZE));
  const currentEvPage = Math.min(evPage, totalEvPages);

  const filteredEvArticles = useMemo(() => {
    const start = (currentEvPage - 1) * PAGE_SIZE;
    return sortedMatchedEvArticles.slice(start, start + PAGE_SIZE);
  }, [sortedMatchedEvArticles, currentEvPage]);

  return (
    <div>
      <EditorialHeader user={user} />

      <main className="ev-dashboard-wrap">
        <section className="ev-section-panel" aria-label="Search Energy Voice archive">
          <div className="ev-section-header">
            <h1 className="ev-section-title">Search EnergyVoice.com &amp; Hub Archive</h1>
            <div className="ev-toolbar-row">
              <span className="ev-pill">Source: {evSource.toUpperCase()}</span>
              <CopilotLaunch />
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
              aria-label="Search archive keywords" maxLength={200}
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
              aria-label="Author name" maxLength={120}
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
            <button type="submit" className="ev-source-link-btn" disabled={loading} aria-busy={loading}>
              Search
            </button>
            <a
              href={query.trim() ? `https://www.energyvoice.com/?s=${encodeURIComponent(query.trim())}` : "https://www.energyvoice.com/"}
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
              disabled={loading || !beforeDate}
              onClick={() => runSearch(query, { includeOlder: true })}
              className="ev-watch-btn"
            >
              {olderLoading ? "Searching index..." : "Search indexed articles before date"}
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
              disabled={!query.trim() || loading}
              onClick={() => runSearch(query, { includeArchive: true })}
              className="ev-watch-btn"
            >
              {archiveLoading ? "Searching Gov/Parl..." : "Search Gov & Parliament Archive"}
            </button>
          </div>
        </section>

        <FeedStatusStrip states={feedStates} />
        <p className="ev-card-summary">Local indexed metadata only, up to 40 newest matching articles. Index coverage and recency are not guaranteed.</p>
        {!loading && !searchError && <p className="ev-card-summary">Results for: <strong>{submittedLabel}</strong>{resultBefore ? ` · before ${resultBefore}` : ""}</p>}
        {sourceWarnings.length > 0 && <div className="ev-error-box" role="alert">Partial results: {sourceWarnings.join(" ")}</div>}
        {loading ? (
          <div className="ev-empty-box" role="status">Searching D1 archive...</div>
        ) : searchError ? (
          <div className="ev-error-box" role="alert">{searchError}</div>
        ) : (
          <>
            <section className="ev-section-panel" aria-label="EnergyVoice.com coverage results">
              <div className="ev-section-header">
                <h2 className="ev-section-title">EnergyVoice.com Coverage (D1 Archive){resultBefore ? ` — before ${resultBefore}` : ""}</h2>
                <span className="ev-count-pill">{sortedMatchedEvArticles.length}</span>
              </div>
              {filteredEvArticles.length === 0 ? (
                <div className="ev-empty-box">
                  {sourceWarnings.some(w => w.startsWith("Energy Voice")) ? "Energy Voice index unavailable." : "No Energy Voice articles matched in D1. Try a different search or open EnergyVoice.com directly."}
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
                <div className="ev-empty-box">{sourceWarnings.some(w => w.startsWith("Radar")) ? "Radar search unavailable." : "No radar events matched in the bounded index."}</div>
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
                <div className="ev-empty-box">{sourceWarnings.some(w => w.startsWith("Policy")) ? "Report search unavailable." : "No reports matched in the bounded index."}</div>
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

            {archiveAttempted && externalArchiveMatches.length === 0 && <div className="ev-empty-box">No historical government or Parliament matches returned. The external search is limited and source requests may be unavailable.</div>}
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
