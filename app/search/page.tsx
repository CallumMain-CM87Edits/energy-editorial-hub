"use client";

import React, { useEffect, useState } from "react";
import {
  EditorialHeader,
  PolicyReportItem,
  RadarEventItem,
  formatReportMonthDay,
  getBeatPillClass,
  useEditorialSession,
} from "@/lib/editorial-hub";

interface EnergyVoiceArticleItem {
  title: string;
  url: string;
  dateLabel: string;
  excerpt: string;
}

export default function SearchPage() {
  const { user } = useEditorialSession();
  const [query, setQuery] = useState<string>("");
  const [aiAssist, setAiAssist] = useState<boolean>(false);
  const [loading, setLoading] = useState<boolean>(false);
  const [evArticles, setEvArticles] = useState<EnergyVoiceArticleItem[]>([]);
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
    if (initialQ) {
      runSearch(initialQ);
    }
  }, []);

  return (
    <div>
      <EditorialHeader user={user} />

      <main className="ev-dashboard-wrap">
        {/* Top Element: EnergyVoice.com Search */}
        <section className="ev-section-panel" aria-label="Search Energy Voice website">
          <div className="ev-section-header">
            <h1 className="ev-section-title">Search EnergyVoice.com</h1>
            <button
              type="button"
              onClick={() => setAiAssist((v) => !v)}
              className={`ev-watch-btn ${aiAssist ? "ev-watch-btn-active" : ""}`}
            >
              {aiAssist ? "AI Assist: ON" : "AI Assist: OFF"}
            </button>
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
              placeholder="Search EnergyVoice.com coverage (e.g. Cambo, NESO, EPL, ScotWind, BP, SSE)..."
              className="ev-input"
            />
            <button type="submit" className="ev-source-link-btn">
              Search Energy Voice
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
          <div className="ev-empty-box">Searching EnergyVoice.com and Hub archive...</div>
        ) : (
          <>
            {/* EnergyVoice.com Results First */}
            <section className="ev-section-panel" aria-label="EnergyVoice.com coverage results">
              <div className="ev-section-header">
                <h2 className="ev-section-title">EnergyVoice.com Coverage</h2>
                <span className="ev-count-pill">{evArticles.length}</span>
              </div>
              {!query.trim() ? (
                <div className="ev-empty-box">
                  Enter a topic, company, or project above to search EnergyVoice.com articles.
                </div>
              ) : evArticles.length === 0 ? (
                <div className="ev-empty-box">
                  No direct API/RSS matches returned for "{query}". Use{" "}
                  <a
                    href={externalUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    style={{ color: "#f04c23", fontWeight: 700 }}
                  >
                    Open on EnergyVoice.com
                  </a>{" "}
                  to view full site results.
                </div>
              ) : (
                <div className="ev-report-list">
                  {evArticles.map((art) => (
                    <article key={art.url} className="ev-report-row">
                      <div className="ev-report-row-body">
                        <div className="ev-card-meta">
                          <span className="ev-pill">Energy Voice</span>
                          {art.dateLabel && (
                            <span className="tabular-nums">{art.dateLabel}</span>
                          )}
                        </div>
                        <h3 className="ev-card-title">{art.title}</h3>
                        {art.excerpt && (
                          <p className="ev-card-summary">{art.excerpt}</p>
                        )}
                      </div>
                      <div className="ev-report-row-action">
                        <a
                          href={art.url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="ev-source-link-btn"
                        >
                          Read Article
                        </a>
                      </div>
                    </article>
                  ))}
                </div>
              )}
            </section>

            {/* Secondary Hub Archive Matches */}
            {query.trim() && (
              <>
                <section className="ev-section-panel">
                  <div className="ev-section-header">
                    <h2 className="ev-section-title">Hub Radar Archive Matches</h2>
                    <span className="ev-count-pill">{radarMatches.length}</span>
                  </div>
                  {radarMatches.length === 0 ? (
                    <div className="ev-empty-box">No radar events matched "{query}".</div>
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
                    <h2 className="ev-section-title">Hub Reports &amp; Filings Matches</h2>
                    <span className="ev-count-pill">{reportMatches.length}</span>
                  </div>
                  {reportMatches.length === 0 ? (
                    <div className="ev-empty-box">No reports matched "{query}".</div>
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
          </>
        )}
      </main>
    </div>
  );
}
