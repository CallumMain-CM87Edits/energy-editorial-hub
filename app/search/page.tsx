"use client";

import React, { useEffect, useState } from "react";
import {
  EditorialHeader,
  EvArticleSearchItem,
  PolicyReportItem,
  RadarEventItem,
  formatReportMonthDay,
  getBeatPillClass,
  useEditorialSession,
} from "@/lib/editorial-hub";

export default function SearchPage() {
  const { user } = useEditorialSession();
  const [query, setQuery] = useState<string>("");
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
    setQuery(initialQ);
    runSearch(initialQ);
  }, []);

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
            {/* Block 1: EnergyVoice.com Coverage (Restyled 2-col card grid with thumbnails) */}
            <section className="ev-section-panel" aria-label="EnergyVoice.com coverage results">
              <div className="ev-section-header">
                <h2 className="ev-section-title">EnergyVoice.com Coverage</h2>
                <span className="ev-count-pill">{evArticles.length}</span>
              </div>
              {evArticles.length === 0 ? (
                <div className="ev-empty-box">
                  No Energy Voice articles matched{query.trim() ? ` "${query}"` : ""}.
                </div>
              ) : (
                <div className="ev-coverage-grid">
                  {evArticles.map((art) => (
                    <article key={art.url} className="ev-coverage-card">
                      <div className="ev-coverage-thumb-wrap">
                        {art.thumbnailUrl ? (
                          <img
                            src={art.thumbnailUrl}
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
                              href={art.url}
                              target="_blank"
                              rel="noopener noreferrer"
                            >
                              {art.title}
                            </a>
                          </h3>
                          {art.excerpt && (
                            <p className="ev-coverage-excerpt">{art.excerpt}</p>
                          )}
                        </div>

                        <div className="ev-coverage-footer">
                          <a
                            href={art.url}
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
