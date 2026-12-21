"use client";

import React, { useEffect, useState } from "react";
import {
  EditorialHeader,
  PolicyReportItem,
  RadarEventItem,
  getBeatPillClass,
  useEditorialSession,
} from "@/lib/editorial-hub";

export default function SearchPage() {
  const { user } = useEditorialSession();
  const [query, setQuery] = useState<string>("");
  const [aiAssist, setAiAssist] = useState<boolean>(false);
  const [loading, setLoading] = useState<boolean>(false);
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
        <section className="ev-section-panel">
          <div className="ev-section-header">
            <h1 className="ev-section-title">Archive &amp; Coverage Search</h1>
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
              Search on EnergyVoice.com
            </a>
          </form>
        </section>

        {loading ? (
          <div className="ev-empty-box">Searching D1 archive...</div>
        ) : (
          <>
            <section className="ev-section-panel">
              <div className="ev-section-header">
                <h2 className="ev-section-title">Matched Radar Events</h2>
                <span className="ev-count-pill">{radarMatches.length}</span>
              </div>
              {radarMatches.length === 0 ? (
                <div className="ev-empty-box">No radar events matched this query.</div>
              ) : (
                <div className="ev-cards-grid-3">
                  {radarMatches.slice(0, 18).map((ev) => (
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
                <h2 className="ev-section-title">Matched Reports &amp; Filings</h2>
                <span className="ev-count-pill">{reportMatches.length}</span>
              </div>
              {reportMatches.length === 0 ? (
                <div className="ev-empty-box">No reports matched this query.</div>
              ) : (
                <div className="ev-report-list">
                  {reportMatches.slice(0, 20).map((rep) => (
                    <article key={rep.id} className="ev-report-row">
                      <div className="ev-report-row-body">
                        <div className="ev-card-meta">
                          <span className={getBeatPillClass(rep.category)}>
                            {rep.category || "Policy & Regulation"}
                          </span>
                          {rep.docType && <span className="ev-pill">{rep.docType}</span>}
                          <time className="tabular-nums">{rep.publishedIso}</time>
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
