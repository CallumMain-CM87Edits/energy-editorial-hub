"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { FeedStatusStrip } from "@/lib/research-maintenance";
import type { FeedState } from "@/lib/maintenance-search";
import {
  buildSearchHref,
  EditorialHeader,
  PolicyReportItem,
  SELECTABLE_BEAT_CATEGORIES,
  formatReportMonthDay,
  getBeatPillClass,
  getUserStorageKey,
  useEditorialSession,
} from "@/lib/editorial-hub";

const PAGE_SIZE = 15;

export default function ReportsPage() {
  const { user } = useEditorialSession();
  const [reports, setReports] = useState<PolicyReportItem[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [feedStates, setFeedStates] = useState<FeedState[]>([]);
  const [error, setError] = useState<string | null>(null);

  const [selectedCategories, setSelectedCategories] = useState<string[]>([]);
  const [categoryMenuOpen, setCategoryMenuOpen] = useState<boolean>(false);
  const [selectedSource, setSelectedSource] = useState<string>("ALL");
  const [searchQuery, setSearchQuery] = useState<string>("");
  const [page, setPage] = useState<number>(1);

  const [newReportIds, setNewReportIds] = useState<Set<string>>(new Set());
  const [readReportIds, setReadReportIds] = useState<Set<string>>(new Set());

  const dropdownRef = useRef<HTMLDivElement | null>(null);
  const userKey = getUserStorageKey(user);

  useEffect(() => {
    const handleOutsideClick = (event: MouseEvent) => {
      if (
        dropdownRef.current &&
        !dropdownRef.current.contains(event.target as Node)
      ) {
        setCategoryMenuOpen(false);
      }
    };
    document.addEventListener("mousedown", handleOutsideClick);
    return () => document.removeEventListener("mousedown", handleOutsideClick);
  }, []);

  // Load per-user read report IDs
  useEffect(() => {
    try {
      const saved = window.localStorage.getItem(`ev_reports_read_${userKey}`);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed)) {
          setReadReportIds(new Set(parsed.map(String)));
          return;
        }
      }
      setReadReportIds(new Set());
    } catch {
      setReadReportIds(new Set());
    }
  }, [userKey]);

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
        if (!Array.isArray(data?.items)) throw new Error("Reports returned invalid data.");
        const rawItems: PolicyReportItem[] = Array.isArray(data?.items)
          ? data.items
          : [];
        // Exclude OPRED public notices on client as a second safeguard
        const items = rawItems.filter(
          (rep) =>
            !/public\s+notices?/i.test(`${rep.title || ""} ${rep.summary || ""}`)
        );

        if (active) {
          setReports(items);
          setFeedStates(Array.isArray(data.feedStates) ? data.feedStates.filter((item: FeedState) => item.key === "policy_reports") : []);
          setError(null);

          // Highlight reports that are unseen by this user on first load of this screen
          try {
            const seenStorageKey = `ev_reports_seen_${userKey}`;
            const rawSeen = window.localStorage.getItem(seenStorageKey);
            const seenSet = new Set<string>(
              rawSeen ? (JSON.parse(rawSeen) as string[]) : []
            );
            const freshIds = new Set<string>();
            for (const rep of items) {
              if (rep.id && !seenSet.has(rep.id)) {
                freshIds.add(rep.id);
                seenSet.add(rep.id);
              }
            }
            setNewReportIds(freshIds);
            window.localStorage.setItem(
              seenStorageKey,
              JSON.stringify(Array.from(seenSet))
            );
          } catch {
            // Ignore storage errors
          }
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
  }, [userKey]);

  const markReportAsRead = (reportId: string) => {
    if (!reportId) return;
    setReadReportIds((prev) => {
      if (prev.has(reportId)) return prev;
      const next = new Set(prev);
      next.add(reportId);
      try {
        window.localStorage.setItem(
          `ev_reports_read_${userKey}`,
          JSON.stringify(Array.from(next))
        );
      } catch {
        // Ignore storage errors
      }
      return next;
    });
  };

  const categoryCounts = useMemo(() => {
    const counts: Record<string, number> = {};
    for (const cat of SELECTABLE_BEAT_CATEGORIES) {
      counts[cat] = 0;
    }
    for (const item of reports) {
      const cat = item.category || "Policy & Regulation";
      counts[cat] = (counts[cat] || 0) + 1;
    }
    return counts;
  }, [reports]);

  const availableSources = useMemo(() => {
    const set = new Set<string>();
    for (const item of reports) {
      if (item.source) set.add(item.source);
    }
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [reports]);

  const filteredReports = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return reports.filter((item) => {
      const itemCat = item.category || "Policy & Regulation";
      if (
        selectedCategories.length > 0 &&
        !selectedCategories.includes(itemCat)
      ) {
        return false;
      }
      if (selectedSource !== "ALL" && (item.source || "") !== selectedSource) {
        return false;
      }
      if (!q) return true;
      const hay = `${item.title || ""} ${item.summary || ""} ${item.source || ""} ${
        item.docType || ""
      } ${itemCat}`.toLowerCase();
      return hay.includes(q);
    });
  }, [reports, selectedCategories, selectedSource, searchQuery]);

  const totalPages = Math.max(1, Math.ceil(filteredReports.length / PAGE_SIZE));
  const currentPage = Math.min(page, totalPages);
  const paginatedReports = useMemo(() => {
    const start = (currentPage - 1) * PAGE_SIZE;
    return filteredReports.slice(start, start + PAGE_SIZE);
  }, [filteredReports, currentPage]);

  const toggleCategory = (cat: string) => {
    setSelectedCategories((prev) =>
      prev.includes(cat) ? prev.filter((c) => c !== cat) : [...prev, cat]
    );
    setPage(1);
  };

  const categoryButtonLabel =
    selectedCategories.length === 0
      ? "Categories: All"
      : selectedCategories.length === 1
        ? `Category: ${selectedCategories[0]}`
        : `Categories (${selectedCategories.length} selected)`;

  return (
    <div>
      <EditorialHeader user={user} />

      <main className="ev-dashboard-wrap">
        <FeedStatusStrip states={feedStates} />
        <section className="ev-section-panel" aria-label="Reports and regulatory filings">
          <div className="ev-section-header">
            <h1 className="ev-section-title">Latest Reports &amp; Regulatory Filings</h1>
            <span className="ev-count-pill">{filteredReports.length} documents</span>
          </div>

          <div className="ev-toolbar-row">
            {/* Multi-select Checkbox Dropdown for Beat Categories */}
            <div className="ev-dropdown-wrap" ref={dropdownRef}>
              <button
                type="button"
                aria-expanded={categoryMenuOpen}
                aria-haspopup="listbox"
                onClick={() => setCategoryMenuOpen((open) => !open)}
                className={`ev-dropdown-trigger ${
                  selectedCategories.length > 0 ? "is-filtered" : ""
                }`}
              >
                <span>{categoryButtonLabel}</span>
                <span aria-hidden="true">{categoryMenuOpen ? "▲" : "▼"}</span>
              </button>

              {categoryMenuOpen && (
                <div
                  className="ev-dropdown-menu"
                  role="listbox"
                  aria-label="Filter by beat categories"
                >
                  <div className="ev-dropdown-header">
                    <span>Filter by Beat</span>
                    {selectedCategories.length > 0 && (
                      <button
                        type="button"
                        className="ev-dropdown-clear"
                        onClick={() => {
                          setSelectedCategories([]);
                          setPage(1);
                        }}
                      >
                        Clear all
                      </button>
                    )}
                  </div>
                  {SELECTABLE_BEAT_CATEGORIES.map((cat) => {
                    const checked = selectedCategories.includes(cat);
                    return (
                      <label key={cat} className="ev-checkbox-option">
                        <span className="ev-checkbox-label-left">
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={() => toggleCategory(cat)}
                          />
                          <span>{cat}</span>
                        </span>
                        <span className="ev-pill tabular-nums">
                          {categoryCounts[cat] ?? 0}
                        </span>
                      </label>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Filter by Source */}
            <select
              aria-label="Filter reports by source"
              value={selectedSource}
              onChange={(e) => {
                setSelectedSource(e.target.value);
                setPage(1);
              }}
              className="ev-select"
            >
              <option value="ALL">All Sources ({availableSources.length})</option>
              {availableSources.map((src) => (
                <option key={src} value={src}>
                  {src}
                </option>
              ))}
            </select>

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
            No reports match your selected filters
            {searchQuery ? ` for "${searchQuery}"` : ""}.
          </div>
        ) : (
          <div className="ev-report-list">
            {paginatedReports.map((rep) => {
              const cat = rep.category || "Policy & Regulation";
              const isNew = newReportIds.has(rep.id);
              const isRead = readReportIds.has(rep.id);

              return (
                <article
                  key={rep.id}
                  className={`ev-report-row ${isNew ? "ev-report-row-new" : ""} ${
                    isRead ? "ev-report-row-read" : ""
                  }`}
                >
                  <div className="ev-report-row-body">
                    <div className="ev-card-meta">
                      {isNew && <span className="ev-pill-new">New</span>}
                      {isRead && <span className="ev-pill-read">Read</span>}
                      <span className={getBeatPillClass(cat)}>{cat}</span>
                      {rep.docType && <span className="ev-pill">{rep.docType}</span>}
                      <Link href={buildSearchHref({ q: rep.source })} className="ev-pill">{rep.source}</Link>
                      <time className="tabular-nums">
                        {formatReportMonthDay(rep.publishedIso)}
                      </time>
                    </div>

                    <h2 className="ev-card-title">{rep.title}</h2>
                    {rep.summary && <p className="ev-card-summary">{rep.summary}</p>}
                  </div>

                  <div className="ev-report-row-action">
                    <a
                      href={rep.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      onClick={() => markReportAsRead(rep.id)}
                      className="ev-source-link-btn"
                    >
                      {isRead ? "Open Again" : "Open Document"}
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
