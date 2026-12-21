"use client";

import React, { useEffect, useMemo, useState } from "react";
import {
  EditorialHeader,
  EvArticleSearchItem,
  PolicyReportItem,
  RadarEventItem,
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

export default function SearchPage() {
  const { user } = useEditorialSession();
  const [query, setQuery] = useState<string>("");
  const [authorFilter, setAuthorFilter] = useState<string>("");
  const [categoryFilter, setCategoryFilter] = useState<string>("ALL");
  const [aiAssist, setAiAssist] = useState<boolean>(false);
  const [loading, setLoading] = useState<boolean>(false);
  const [evSource, setEvSource] = useState<string>("d1");
  const [evArticles, setEvArticles] = useState<EvArticleSearchItem[]>([]);
  const [radarMatches, setRadarMatches] = useState<RadarEventItem[]>([]);
  const [reportMatches, setReportMatches] = useState<PolicyReportItem[]>([]);
  const [externalUrl, setExternalUrl] = useState<string>("https://www.energyvoice.com/");

  const runSearch = async (term: string) => {
    setLoading(true);
    try {
      const res = await fetch(`/api/search?q=${encodeURIComponent(term)}`, {
        cache: "no-store",
      });
      if (res.ok) {
        const data = await res.json();
        setEvSource(String(data?.evSource || "d1"));
        setEvArticles(Array.isArray(data?.evArticles) ? data.evArticles : []);
        setRadarMatches(Array.isArray(data?.radarMatches) ? data.radarMatches : []);
        setReportMatches(Array.isArray(data?.reportMatches) ? data.reportMatches : []);
        if (data?.externalSearchUrl) setExternalUrl(data.externalSearchUrl);
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const initialQ = params.get("q") || "";
    const initialAuthor = params.get("author") || "";
    setQuery(initialQ);
    setAuthorFilter(initialAuthor);
    runSearch(initialQ);
  }, []);

  const availableCategories = useMemo(() => {
    const s = new Set<string>();
    for (const art of evArticles) {
      if (art.category) s.add(art.category);
    }
    return Array.from(s).sort((a, b) => a.localeCompare(b));
  }, [evArticles]);

  const filteredEvArticles = useMemo(() => {
    const authorQ = authorFilter.trim().toLowerCase();
    return evArticles.filter((art) => {
      if (categoryFilter !== "ALL" && (art.category || "") !== categoryFilter) {
        return false;
      }
      if (!authorQ) return true;
      return String(art.authorName || "").toLowerCase().includes(authorQ);
    });
  }, [evArticles, authorFilter, categoryFilter]);

  return (
    <div>
      <EditorialHeader user={user} />

      <main className="ev-dashboard-wrap">
        {/* Top Element: EnergyVoice.com Search */}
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
              onChange={(e) => setAuthorFilter(e.target.value)}
              placeholder="Filter by author (e.g. Erikka Askeland, Ryan Duff)..."
              className="ev-input"
            />
            <select
              aria-label="Filter Energy Voice coverage by category"
              value={categoryFilter}
              onChange={(e) => setCategoryFilter(e.target.value)}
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
        </section>

        {loading ? (
          <div className="ev-empty-box">Searching D1 archive...</div>
        ) : (
          <>
            {/* Block 1: EnergyVoice.com Coverage */}
            <section className="ev-section-panel" aria-label="EnergyVoice.com coverage results">
              <div className="ev-section-header">
                <h2 className="ev-section-title">EnergyVoice.com Coverage</h2>
                <span className="ev-count-pill">{filteredEvArticles.length}</span>
              </div>
              {filteredEvArticles.length === 0 ? (
                <div className="ev-empty-box">
                  No Energy Voice articles matched
                  {query.trim() ? ` "${query}"` : ""}
                  {authorFilter.trim() ? ` by author "${authorFilter}"` : ""}.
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
                            {art.publishedIso && (
                              <time className="tabular-nums">
                                {formatReportMonthDay(art.publishedIso)}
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
              )}
            </section>

            {/* Block 2: Radar Events */}
            <section className="ev-section-panel">
              <div className="ev-section-header">
                <h2 className="ev-section-title">Radar Events</h2>
                <span className="ev-count-pill">{radarMatches.length}</span>
              </div>
              {radarMatches.length === 0 ? (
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

            {/* Block 3: Reports & Filings */}
            <section className="ev-section-panel">
              <div className="ev-section-header">
                <h2 className="ev-section-title">Reports &amp; Filings</h2>
                <span className="ev-count-pill">{reportMatches.length}</span>
              </div>
              {reportMatches.length === 0 ? (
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
          </>
        )}
      </main>
    </div>
  );
}
