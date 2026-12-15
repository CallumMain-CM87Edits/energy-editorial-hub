"use client";

export const runtime = "edge";

import React, { useMemo, useState } from "react";
import {
  HubNavBar,
  INITIAL_REPORT_ITEMS,
  ParliamentFilterKey,
  ReportItem,
  formatUkShortDate,
  getGridClassForCount,
  getParliamentBucket,
  useEditorialSession,
} from "@/lib/editorial-hub";

export default function LatestReportsPage() {
  const { user, authChecked } = useEditorialSession();
  const [query, setQuery] = useState("");
  const [parliamentFilter, setParliamentFilter] =
    useState<ParliamentFilterKey>("ALL");

  const filteredReports = useMemo(() => {
    const tokens = query
      .trim()
      .toLowerCase()
      .split(/\s+/)
      .filter(Boolean);

    return [...INITIAL_REPORT_ITEMS]
      .filter((rep) => {
        if (parliamentFilter !== "ALL") {
          return getParliamentBucket(rep) === parliamentFilter;
        }
        return true;
      })
      .filter((rep) => {
        if (tokens.length === 0) return true;
        const hay =
          `${rep.title} ${rep.summary} ${rep.source} ${rep.category} ${rep.publishedIso}`.toLowerCase();
        return tokens.every((tok) => hay.includes(tok));
      })
      .sort((a, b) => b.publishedIso.localeCompare(a.publishedIso));
  }, [query, parliamentFilter]);

  const renderReportCard = (rep: ReportItem) => (
    <article key={rep.id} className="ev-radar-card">
      <div style={{ display: "flex", flexDirection: "column", gap: "8px" }}>
        <div
          style={{
            display: "flex",
            flexWrap: "wrap",
            justifyContent: "space-between",
            alignItems: "center",
            gap: "6px",
          }}
        >
          <div style={{ display: "flex", flexWrap: "wrap", gap: "6px" }}>
            <span
              className="ev-action-btn"
              style={{ padding: "2px 7px", fontSize: "10px" }}
            >
              {rep.region}
            </span>
            <span className="ev-user-badge">{rep.category}</span>
          </div>

          <span
            className="tabular-nums"
            style={{
              fontSize: "12px",
              fontWeight: 600,
              color: "var(--color-text-subtle)",
            }}
          >
            {formatUkShortDate(rep.publishedIso)}
          </span>
        </div>

        <h2
          style={{
            fontSize: "15px",
            fontWeight: 700,
            margin: 0,
            lineHeight: 1.35,
          }}
        >
          {rep.title}
        </h2>

        <div
          style={{
            fontSize: "12px",
            fontWeight: 600,
            color: "var(--color-text-subtle)",
          }}
        >
          Source: {rep.source}
        </div>

        <p
          style={{
            fontSize: "13px",
            color: "var(--color-text-subtle)",
            margin: 0,
            lineHeight: 1.45,
          }}
        >
          {rep.summary}
        </p>
      </div>

      <div
        style={{
          paddingTop: "10px",
          borderTop: "1px solid var(--color-border)",
          display: "flex",
          justifyContent: "flex-end",
        }}
      >
        <a
          href={rep.url}
          target="_blank"
          rel="noopener noreferrer"
          className="ev-source-link-btn"
        >
          Read Report
        </a>
      </div>
    </article>
  );

  return (
    <div style={{ minHeight: "100vh" }}>
      <HubNavBar user={user} activePage="reports" />

      {!authChecked ? (
        <main className="ev-dashboard-wrap">
          <div className="ev-section-panel" style={{ fontSize: "14px" }}>
            Checking session...
          </div>
        </main>
      ) : !user ? (
        <main className="ev-dashboard-wrap">
          <div
            className="ev-section-panel"
            style={{
              maxWidth: "540px",
              margin: "36px auto",
              textAlign: "center",
              padding: "28px",
            }}
          >
            <h1 style={{ fontSize: "20px", fontWeight: 700, margin: "0 0 8px" }}>
              Please log in via EVBooking.link
            </h1>
            <a
              href="https://evbooking.link/login"
              className="ev-booking-hub-btn"
              style={{ padding: "9px 16px", fontSize: "13px" }}
            >
              Go to EVBooking.link Login
            </a>
          </div>
        </main>
      ) : (
        <main className="ev-dashboard-wrap">
          <section className="ev-section-panel" aria-label="Latest Reports">
            <div
              style={{
                display: "flex",
                flexWrap: "wrap",
                justifyContent: "space-between",
                alignItems: "center",
                gap: "12px",
                marginBottom: "14px",
              }}
            >
              <div>
                <h1 style={{ fontSize: "21px", fontWeight: 700, margin: 0 }}>
                  Latest Reports
                </h1>
                <p
                  style={{
                    fontSize: "13px",
                    color: "var(--color-text-subtle)",
                    margin: "3px 0 0",
                  }}
                >
                  Published parliamentary, committee, and regulatory reports
                  across UK Parliament, Scottish Parliament, and Senedd Cymru.
                </p>
              </div>

              <div style={{ display: "flex", gap: "6px", flexWrap: "wrap" }}>
                {(
                  [
                    { id: "ALL", label: "All Reports" },
                    { id: "SCOT_PARL", label: "ScotParl" },
                    { id: "UK_PARL", label: "UK Parl" },
                    { id: "WELSH_PARL", label: "Wales" },
                  ] as { id: ParliamentFilterKey; label: string }[]
                ).map((pill) => (
                  <button
                    key={pill.id}
                    type="button"
                    onClick={() => setParliamentFilter(pill.id)}
                    className={`ev-nav-btn ${
                      parliamentFilter === pill.id ? "ev-nav-btn-active" : ""
                    }`}
                    style={{ border: "1px solid var(--color-border)" }}
                  >
                    {pill.label}
                  </button>
                ))}
              </div>
            </div>

            <div style={{ marginBottom: "16px" }}>
              <input
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Filter reports by keyword, committee, or topic..."
                aria-label="Filter reports"
                style={{
                  width: "100%",
                  padding: "8px 12px",
                  borderRadius: "var(--radius-sm)",
                  border: "1px solid var(--color-border-strong)",
                  backgroundColor: "var(--color-bg-card)",
                  fontSize: "13px",
                }}
              />
            </div>

            {filteredReports.length === 0 ? (
              <div
                style={{
                  padding: "14px",
                  borderRadius: "6px",
                  border: "1px solid var(--color-border)",
                  fontSize: "13px",
                  color: "var(--color-text-subtle)",
                }}
              >
                No published reports match the current filter.
              </div>
            ) : (
              <div className={getGridClassForCount(filteredReports.length, 3)}>
                {filteredReports.map((rep) => renderReportCard(rep))}
              </div>
            )}
          </section>
        </main>
      )}
    </div>
  );
}
