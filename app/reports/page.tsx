"use client";

import React, { useEffect, useMemo, useState } from "react";
import {
  BEAT_CATEGORIES,
  BeatCategory,
  EditorialHeader,
  INITIAL_REPORT_ITEMS,
  PolicyReportItem,
  getBeatPillClass,
  useEditorialSession,
} from "@/lib/editorial-hub";

const PAGE_SIZE = 15;

export default function ReportsPage() {
  const { user } = useEditorialSession();
  const [reports, setReports] = useState<PolicyReportItem[]>(INITIAL_REPORT_ITEMS);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);
  const [selectedCategory, setSelectedCategory] = useState<BeatCategory>("All");
  const [searchQuery, setSearchQuery] = useState<string>("");
  const [page, setPage] = useState<number>(1);

  useEffect(() => {
    let active = true;
    async function loadReports() {
      try {
        setLoading(true);
        const res = await fetch("/api/reports-feed", { cache: "no-store" });
        if (!res.ok) {
          throw new Error(`Failed to fetch reports (${res.status})`);
        }
        const data = await res.json();
        const items: PolicyReportItem[] = Array.isArray(data?.items)
          ? data.items
          : [];
        if (active) {
          setReports(items);
          setError(null);
        }
      } catch (err) {
        if (active) {
          setError(err instanceof Error ? err.message : "Unable to load reports.");
        }
      } finally {
        if (active) setLoading(false);
      }
    }
    loadReports();
    return () => {
      active = false;
    };
  }, []);

  const categoryCounts = useMemo(() => {
    const counts: Record<string, number> = { All: reports.length };
    for (const cat of BEAT_CATEGORIES) {
      if (cat !== "All") counts[cat] = 0;
    }
    for (const item of reports) {
      const cat = item.category || "Policy & Regulation";
      counts[cat] = (counts[cat] || 0) + 1;
    }
    return counts;
  }, [reports]);

  const filteredReports = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return reports.filter((item) => {
      const itemCat = item.category || "Policy & Regulation";
      if (selectedCategory !== "All" && itemCat !== selectedCategory) {
        return false;
      }
      if (!q) return true;
      const hay = `${item.title || ""} ${item.summary || ""} ${item.source || ""} ${
        item.docType || ""
      } ${itemCat}`.toLowerCase();
      return hay.includes(q);
    });
  }, [reports, selectedCategory, searchQuery]);

  const totalPages = Math.max(1, Math.ceil(filteredReports.length / PAGE_SIZE));
  const currentPage = Math.min(page, totalPages);
  const paginatedReports = useMemo(() => {
    const start = (currentPage - 1) * PAGE_SIZE;
    return filteredReports.slice(start, start + PAGE_SIZE);
  }, [filteredReports, currentPage]);

  const handleSelectCategory = (cat: BeatCategory) => {
    setSelectedCategory(cat);
    setPage(1);
  };

  return (
    <div>
      <EditorialHeader user={user} />

      <main className="ev-dashboard-wrap">
        <section className="ev-section-panel" aria-label="Reports and regulatory filings">
          <div className="ev-section-header">
            <h1 className="ev-section-title">Latest Reports &amp; Regulatory Filings</h1>
            <span className="ev-count-pill">{filteredReports.length} documents</span>
          </div>

          <div
            role="tablist"
            aria-label="Filter reports by energy beat category"
            className="ev-beat-tabs"
          >
            {BEAT_CATEGORIES.map((cat) => {
              const isActive = selectedCategory === cat;
              const count = categoryCounts[cat] ?? 0;
              return (
                <button
                  key={cat}
                  role="tab"
                  type="button"
                  aria-selected={isActive}
                  onClick={() => handleSelectCategory(cat)}
                  className={`ev-beat-tab ${isActive ? "is-active" : ""}`}
                >
                  <span>{cat}</span>
                  <span className="ev-beat-tab-count">{count}</span>
                </button>
              );
            })}
          </div>

          <div className="ev-toolbar-row" style={{ marginTop: "12px" }}>
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => {
                setSearchQuery(e.target.value);
                setPage(1);
              }}
              placeholder="Filter reports by keyword, committee, or OPRED filing..."
              className="ev-input"
            />
          </div>
        </section>

        {loading ? (
          <div className="ev-empty-box">Loading parliamentary reports &amp; regulatory filings...</div>
        ) : error ? (
          <div className="ev-error-box">{error}</div>
        ) : paginatedReports.length === 0 ? (
          <div className="ev-empty-box">
            No reports match <strong>{selectedCategory}</strong>
            {searchQuery ? ` for "${searchQuery}"` : ""}.
          </div>
        ) : (
          <div className="ev-report-list">
            {paginatedReports.map((rep) => {
              const cat = rep.category || "Policy & Regulation";
              return (
                <article key={rep.id} className="ev-report-row">
                  <div className="ev-report-row-body">
                    <div className="ev-card-meta">
                      <span className={getBeatPillClass(cat)}>{cat}</span>
                      {rep.docType && <span className="ev-pill">{rep.docType}</span>}
                      <span>{rep.source}</span>
                      <time className="tabular-nums">{rep.publishedIso}</time>
                    </div>

                    <h2 className="ev-card-title">{rep.title}</h2>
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

        {!loading && filteredReports.length > PAGE_SIZE && (
          <div className="ev-pagination-bar">
            <span>
              Showing {(currentPage - 1) * PAGE_SIZE + 1}-
              {Math.min(currentPage * PAGE_SIZE, filteredReports.length)} of{" "}
              {filteredReports.length} reports
            </span>
            <div className="ev-pagination-controls">
              <button
                type="button"
                disabled={currentPage <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                className="ev-action-btn"
              >
                Previous
              </button>
              <span>
                Page {currentPage} of {totalPages}
              </span>
              <button
                type="button"
                disabled={currentPage >= totalPages}
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                className="ev-action-btn"
              >
                Next
              </button>
            </div>
          </div>
        )}
      </main>
    </div>
  );
}
