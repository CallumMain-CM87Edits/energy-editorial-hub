"use client";

export const runtime = "edge";

import React, { useEffect, useMemo, useState } from "react";
import {
  HubNavBar,
  ParliamentFilterKey,
  ReportItem,
  formatUkShortDate,
  getParliamentBucket,
  useEditorialSession,
} from "@/lib/editorial-hub";

const PAGE_SIZE = 10;
const CLIENT_REPORTS_CACHE_KEY = "ev-live-reports-cache-v1";
const CLIENT_REPORTS_TTL_MS = 10 * 60 * 1000;

export default function LatestReportsPage() {
  const { user, authChecked } = useEditorialSession();
  const [reports, setReports] = useState<ReportItem[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [query, setQuery] = useState("");
  const [parliamentFilter, setParliamentFilter] =
    useState<ParliamentFilterKey>("ALL");
  const [page, setPage] = useState(1);

  useEffect(() => {
    if (!user) return;
    let cancelled = false;

    try {
      const cachedRaw = sessionStorage.getItem(CLIENT_REPORTS_CACHE_KEY);
      if (cachedRaw) {
        const parsed = JSON.parse(cachedRaw) as {
          ts?: number;
          items?: ReportItem[];
        };
        if (
          parsed.ts &&
          Date.now() - parsed.ts < CLIENT_REPORTS_TTL_MS &&
          Array.isArray(parsed.items)
        ) {
          setReports(parsed.items);
          setLoading(false);
          return;
        }
      }
    } catch {
      // Ignore storage errors
    }

    setLoading(true);
    fetch("/api/reports-feed", { credentials: "include" })
      .then((res) => (res.ok ? res.json() : null))
      .then((data: { reports?: ReportItem[] } | null) => {
        if (cancelled) return;
        const list = Array.isArray(data?.reports) ? data.reports : [];
        setReports(list);
        try {
          sessionStorage.setItem(
            CLIENT_REPORTS_CACHE_KEY,
            JSON.stringify({ ts: Date.now(), items: list })
          );
        } catch {
          // Ignore storage errors
        }
      })
      .catch(() => {
        if (!cancelled) setReports([]);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [user]);

  const filteredReports = useMemo(() => {
    const tokens = query
      .trim()
      .toLowerCase()
      .split(/\s+/)
      .filter(Boolean);

    return [...reports]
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
  }, [reports, query, parliamentFilter]);

  const totalPages = Math.max(1, Math.ceil(filteredReports.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const paginatedReports = filteredReports.slice(
    (safePage - 1) * PAGE_SIZE,
    safePage * PAGE_SIZE
  );

  const renderReportRow = (rep: ReportItem, idx: number) => (
    <li
      key={rep.id}
      style={{
        padding: "14px 16px",
        borderBottom:
          idx === paginatedReports.length - 1
            ? "none"
            : "1px solid var(--color-border)",
        display: "flex",
        justifyContent: "space-between",
        alignItems: "flex-start",
        gap: "14px",
        flexWrap: "wrap",
        backgroundColor: "var(--color-bg-card)",
      }}
    >
      <div
        style={{
          maxWidth: "820px",
          display: "flex",
          flexDirection: "column",
          gap: "6px",
        }}
      >
        <div
          style={{
            display: "flex",
            flexWrap: "wrap",
            gap: "6px",
            alignItems: "center",
          }}
        >
          <span
            className="ev-action-btn"
            style={{ padding: "2px 7px", fontSize: "10px" }}
          >
            {rep.region}
          </span>
          <span className="ev-user-badge">{rep.category}</span>
          <span
            className="tabular-nums"
            style={{
              fontSize: "12px",
              fontWeight: 600,
              color: "var(--color-text-subtle)",
            }}
          >
            {formatUkShortDate(rep.publishedIso)} · {rep.source}
          </span>
        </div>

        <h2
          style={{ fontSize: "15px", fontWeight: 700, margin: 0, lineHeight: 1.35 }}
        >
          {rep.title}
        </h2>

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

      <a
        href={rep.url}
        target="_blank"
        rel="noopener noreferrer"
        className="ev-source-link-btn"
      >
        Read Report
      </a>
    </li>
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
                  className="tabular-nums"
                  style={{
                    fontSize: "13px",
                    color: "var(--color-text-subtle)",
                    margin: "3px 0 0",
                  }}
                >
                  {loading
                    ? "Loading live reports..."
                    : `${filteredReports.length} live report${
                        filteredReports.length === 1 ? "" : "s"
                      } · Showing ${PAGE_SIZE} per page`}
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
                    onClick={() => {
                      setParliamentFilter(pill.id);
                      setPage(1);
                    }}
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
                onChange={(e) => {
                  setQuery(e.target.value);
                  setPage(1);
                }}
                placeholder="Filter live reports by keyword, committee, or topic..."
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

            {loading ? (
              <div
                style={{
                  padding: "14px",
                  borderRadius: "6px",
                  border: "1px solid var(--color-border)",
                  fontSize: "13px",
                  color: "var(--color-text-subtle)",
                }}
              >
                Fetching live reports...
              </div>
            ) : paginatedReports.length === 0 ? (
              <div
                style={{
                  padding: "14px",
                  borderRadius: "6px",
                  border: "1px solid var(--color-border)",
                  fontSize: "13px",
                  color: "var(--color-text-subtle)",
                }}
              >
                No live reports currently available for this filter.
              </div>
            ) : (
              <ul
                style={{
                  listStyle: "none",
                  margin: 0,
                  padding: 0,
                  border: "1px solid var(--color-border)",
                  borderRadius: "6px",
                  overflow: "hidden",
                }}
              >
                {paginatedReports.map((rep, idx) => renderReportRow(rep, idx))}
              </ul>
            )}

            {filteredReports.length > PAGE_SIZE && (
              <div
                className="tabular-nums"
                style={{
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "center",
                  marginTop: "14px",
                  fontSize: "13px",
                }}
              >
                <span>
                  Page {safePage} of {totalPages} ({filteredReports.length} total)
                </span>
                <div style={{ display: "flex", gap: "8px" }}>
                  <button
                    type="button"
                    disabled={safePage <= 1}
                    onClick={() => setPage((p) => Math.max(1, p - 1))}
                    className="ev-action-btn"
                  >
                    Previous
                  </button>
                  <button
                    type="button"
                    disabled={safePage >= totalPages}
                    onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                    className="ev-action-btn"
                  >
                    Next
                  </button>
                </div>
              </div>
            )}
          </section>
        </main>
      )}
    </div>
  );
}
