"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";

export interface PolicyReportItem {
  id: string;
  title: string;
  source: string;
  region?: string;
  parliament?: string;
  category?: string;
  publishedIso: string;
  summary: string;
  url: string;
  docType?: string;
  committeeOrBody?: string;
}

const REPORT_BEAT_CATEGORIES = [
  "All",
  "Oil & Gas",
  "Offshore Wind & Renewables",
  "Hydrogen & CCUS",
  "Grid & Power",
  "Nuclear",
  "Policy & Regulation",
] as const;

type ReportBeatCategory = (typeof REPORT_BEAT_CATEGORIES)[number];

const CATEGORY_BADGE_STYLES: Record<string, string> = {
  "Oil & Gas": "bg-amber-50 text-amber-800 border-amber-200",
  "Offshore Wind & Renewables": "bg-emerald-50 text-emerald-800 border-emerald-200",
  "Hydrogen & CCUS": "bg-cyan-50 text-cyan-800 border-cyan-200",
  "Grid & Power": "bg-indigo-50 text-indigo-800 border-indigo-200",
  Nuclear: "bg-purple-50 text-purple-800 border-purple-200",
  "Policy & Regulation": "bg-slate-100 text-slate-800 border-slate-200",
};

const PAGE_SIZE = 15;

export default function ReportsPage() {
  const [reports, setReports] = useState<PolicyReportItem[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);
  const [selectedCategory, setSelectedCategory] = useState<ReportBeatCategory>("All");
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
          : Array.isArray(data?.reports)
            ? data.reports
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
    for (const cat of REPORT_BEAT_CATEGORIES) {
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

  const handleSelectCategory = (cat: ReportBeatCategory) => {
    setSelectedCategory(cat);
    setPage(1);
  };

  return (
    <div className="min-h-screen bg-[#FAF8F5] text-stone-900">
      <header className="border-b border-stone-200 bg-white">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-4 px-4 py-4 sm:px-6">
          <div>
            <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-orange-700">
              <span>Energy Voice Editorial Hub</span>
              <span>•</span>
              <span>Policy &amp; Regulatory Filings</span>
            </div>
            <h1 className="mt-1 text-2xl font-bold tracking-tight text-stone-900">
              Latest Reports &amp; Filings
            </h1>
          </div>
          <nav className="flex items-center gap-3 text-sm font-medium">
            <Link
              href="/"
              className="rounded-lg border border-stone-200 bg-stone-50 px-3 py-1.5 text-stone-700 hover:bg-stone-100"
            >
              Editorial Radar
            </Link>
            <Link
              href="/search"
              className="rounded-lg border border-stone-200 bg-stone-50 px-3 py-1.5 text-stone-700 hover:bg-stone-100"
            >
              Archive Search
            </Link>
          </nav>
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-4 py-6 sm:px-6">
        {/* Category Filter Tabs */}
        <div className="mb-5 flex flex-col gap-3 rounded-xl border border-stone-200 bg-white p-4 shadow-sm">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div
              role="tablist"
              aria-label="Filter reports by energy beat category"
              className="flex flex-wrap items-center gap-2"
            >
              {REPORT_BEAT_CATEGORIES.map((cat) => {
                const isActive = selectedCategory === cat;
                const count = categoryCounts[cat] ?? 0;
                return (
                  <button
                    key={cat}
                    role="tab"
                    type="button"
                    aria-selected={isActive}
                    onClick={() => handleSelectCategory(cat)}
                    className={`inline-flex items-center gap-1.5 rounded-full border px-3.5 py-1.5 text-xs font-semibold transition ${
                      isActive
                        ? "border-orange-600 bg-orange-600 text-white shadow-sm"
                        : "border-stone-200 bg-stone-50 text-stone-700 hover:border-stone-300 hover:bg-stone-100"
                    }`}
                  >
                    <span>{cat}</span>
                    <span
                      className={`rounded-full px-1.5 py-0.5 text-[11px] ${
                        isActive
                          ? "bg-orange-700 text-orange-50"
                          : "bg-stone-200/80 text-stone-700"
                      }`}
                    >
                      {count}
                    </span>
                  </button>
                );
              })}
            </div>

            <div className="w-full sm:w-64">
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => {
                  setSearchQuery(e.target.value);
                  setPage(1);
                }}
                placeholder="Filter reports by keyword..."
                className="w-full rounded-lg border border-stone-200 bg-stone-50 px-3 py-1.5 text-sm text-stone-900 placeholder:text-stone-400 focus:border-orange-500 focus:bg-white focus:outline-none"
              />
            </div>
          </div>
        </div>

        {loading ? (
          <div className="rounded-xl border border-stone-200 bg-white p-8 text-center text-sm text-stone-500">
            Loading parliamentary reports &amp; regulatory filings...
          </div>
        ) : error ? (
          <div className="rounded-xl border border-red-200 bg-red-50 p-6 text-sm text-red-800">
            {error}
          </div>
        ) : paginatedReports.length === 0 ? (
          <div className="rounded-xl border border-stone-200 bg-white p-8 text-center text-sm text-stone-500">
            No reports match{" "}
            <span className="font-semibold text-stone-700">{selectedCategory}</span>
            {searchQuery ? ` for "${searchQuery}"` : ""}.
          </div>
        ) : (
          <div className="divide-y divide-stone-200 overflow-hidden rounded-xl border border-stone-200 bg-white shadow-sm">
            {paginatedReports.map((rep) => {
              const cat = rep.category || "Policy & Regulation";
              const badgeStyle =
                CATEGORY_BADGE_STYLES[cat] ||
                CATEGORY_BADGE_STYLES["Policy & Regulation"];
              return (
                <article
                  key={rep.id}
                  className="flex flex-col gap-2 p-4 transition hover:bg-stone-50/80 sm:flex-row sm:items-start sm:justify-between sm:gap-6 sm:p-5"
                >
                  <div className="min-w-0 flex-1 space-y-1.5">
                    <div className="flex flex-wrap items-center gap-2 text-xs">
                      <span
                        className={`inline-flex items-center rounded-md border px-2 py-0.5 font-medium ${badgeStyle}`}
                      >
                        {cat}
                      </span>
                      {rep.docType && (
                        <span className="rounded-md border border-stone-200 bg-stone-100 px-2 py-0.5 font-medium text-stone-700">
                          {rep.docType}
                        </span>
                      )}
                      <span className="font-medium text-stone-600">{rep.source}</span>
                      <span className="text-stone-400">•</span>
                      <time className="text-stone-500">{rep.publishedIso}</time>
                    </div>

                    <h2 className="text-base font-semibold leading-snug text-stone-900">
                      <a
                        href={rep.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="hover:text-orange-700 hover:underline"
                      >
                        {rep.title}
                      </a>
                    </h2>

                    {rep.summary && (
                      <p className="line-clamp-2 text-sm text-stone-600">{rep.summary}</p>
                    )}
                  </div>

                  <div className="shrink-0 pt-1">
                    <a
                      href={rep.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center rounded-lg border border-stone-200 bg-white px-3 py-1.5 text-xs font-semibold text-stone-800 shadow-xs hover:border-orange-500 hover:text-orange-700"
                    >
                      Open Document ↗
                    </a>
                  </div>
                </article>
              );
            })}
          </div>
        )}

        {/* Pagination */}
        {!loading && filteredReports.length > PAGE_SIZE && (
          <div className="mt-5 flex items-center justify-between text-xs text-stone-600">
            <span>
              Showing {(currentPage - 1) * PAGE_SIZE + 1}–
              {Math.min(currentPage * PAGE_SIZE, filteredReports.length)} of{" "}
              {filteredReports.length} reports
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={currentPage <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                className="rounded-lg border border-stone-200 bg-white px-3 py-1.5 font-medium text-stone-700 disabled:opacity-40"
              >
                Previous
              </button>
              <span className="font-medium text-stone-800">
                Page {currentPage} of {totalPages}
              </span>
              <button
                type="button"
                disabled={currentPage >= totalPages}
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                className="rounded-lg border border-stone-200 bg-white px-3 py-1.5 font-medium text-stone-700 disabled:opacity-40"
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
