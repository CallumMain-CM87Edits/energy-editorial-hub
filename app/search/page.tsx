"use client";

export const runtime = "edge";

import React, { useMemo, useState } from "react";
import {
  HubNavBar,
  INITIAL_RADAR_ITEMS,
  SearchResultItem,
  formatUkShortDate,
  useEditorialSession,
} from "@/lib/editorial-hub";

const PAGE_SIZE = 10;

export default function DedicatedSearchPage() {
  const { user, authChecked } = useEditorialSession();

  const [query, setQuery] = useState("");
  const [sourceFilter, setSourceFilter] = useState<"all" | "ev" | "events">(
    "all"
  );
  const [evResults, setEvResults] = useState<SearchResultItem[]>([]);
  const [searching, setSearching] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [hasSearched, setHasSearched] = useState(false);
  const [page, setPage] = useState(1);

  const matchingEvents = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = q
      ? INITIAL_RADAR_ITEMS.filter(
          (item) =>
            item.title.toLowerCase().includes(q) ||
            item.summary.toLowerCase().includes(q) ||
            item.source.toLowerCase().includes(q) ||
            item.category.toLowerCase().includes(q) ||
            (item.region || "").toLowerCase().includes(q)
        )
      : [...INITIAL_RADAR_ITEMS];

    // Most recent published/scheduled date first
    return list.sort((a, b) => b.dateIso.localeCompare(a.dateIso));
  }, [query]);

  const combinedResults = useMemo(() => {
    const mappedEvents: SearchResultItem[] = matchingEvents.map((ev) => ({
      id: `event-${ev.id}`,
      title: ev.title,
      excerpt: `${formatUkShortDate(ev.dateIso)} · ${ev.source}${
        ev.region ? ` (${ev.region})` : ""
      } — ${ev.summary}`,
      url: ev.url,
      publishedAt: ev.dateIso,
      publishedTs: Date.parse(`${ev.dateIso}T00:00:00Z`) || 0,
    }));

    const sortedEv = [...evResults].sort(
      (a, b) => (b.publishedTs || 0) - (a.publishedTs || 0)
    );

    if (sourceFilter === "ev") return sortedEv;
    if (sourceFilter === "events") return mappedEvents;
    return [...sortedEv, ...mappedEvents].sort(
      (a, b) => (b.publishedTs || 0) - (a.publishedTs || 0)
    );
  }, [matchingEvents, evResults, sourceFilter]);

  const totalPages = Math.max(1, Math.ceil(combinedResults.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const paginatedItems = combinedResults.slice(
    (safePage - 1) * PAGE_SIZE,
    safePage * PAGE_SIZE
  );

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const q = query.trim();
    setHasSearched(true);
    setPage(1);
    setErrorMsg(null);

    if (!q || sourceFilter === "events") {
      setEvResults([]);
      return;
    }

    setSearching(true);
    try {
      const res = await fetch(`/api/search?q=${encodeURIComponent(q)}`, {
        credentials: "include",
      });
      if (!res.ok) {
        throw new Error(`Search request failed (${res.status})`);
      }
      const data = (await res.json()) as { results?: SearchResultItem[] };
      setEvResults(Array.isArray(data.results) ? data.results : []);
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : "Unable to search EnergyVoice.com."
      );
    } finally {
      setSearching(false);
    }
  };

  return (
    <div style={{ minHeight: "100vh" }}>
      <HubNavBar user={user} activePage="search" />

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
          <section className="ev-section-panel" aria-label="Search Page">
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
                  Search Coverage &amp; Events
                </h1>
                <p
                  style={{
                    fontSize: "13px",
                    color: "var(--color-text-subtle)",
                    margin: "3px 0 0",
                  }}
                >
                  Sorted most recent first · {PAGE_SIZE} results per page
                </p>
              </div>

              <div style={{ display: "flex", gap: "6px", flexWrap: "wrap" }}>
                {(
                  [
                    { id: "all", label: "All Results" },
                    { id: "ev", label: "EnergyVoice.com" },
                    { id: "events", label: "Past & Upcoming Events" },
                  ] as const
                ).map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => {
                      setSourceFilter(tab.id);
                      setPage(1);
                    }}
                    className={`ev-nav-btn ${
                      sourceFilter === tab.id ? "ev-nav-btn-active" : ""
                    }`}
                    style={{ border: "1px solid var(--color-border)" }}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>
            </div>

            <form
              onSubmit={handleSubmit}
              style={{ display: "flex", gap: "10px", flexWrap: "wrap" }}
            >
              <input
                type="search"
                value={query}
                onChange={(e) => {
                  setQuery(e.target.value);
                  setPage(1);
                }}
                placeholder="Search EnergyVoice.com stories or past/upcoming events..."
                aria-label="Search query"
                style={{
                  flex: "1 1 300px",
                  padding: "9px 12px",
                  borderRadius: "var(--radius-sm)",
                  border: "1px solid var(--color-border-strong)",
                  backgroundColor: "var(--color-bg-card)",
                  fontSize: "13px",
                }}
              />
              <button
                type="submit"
                disabled={searching}
                className="ev-booking-hub-btn"
                style={{ padding: "9px 18px", fontSize: "13px" }}
              >
                {searching ? "Searching..." : "Search"}
              </button>
            </form>

            {errorMsg && (
              <div
                role="alert"
                style={{
                  marginTop: "12px",
                  padding: "10px 14px",
                  borderRadius: "var(--radius-sm)",
                  backgroundColor: "var(--color-primary-light)",
                  color: "var(--color-primary)",
                  fontSize: "13px",
                  fontWeight: 600,
                }}
              >
                {errorMsg}
              </div>
            )}

            <div
              style={{
                marginTop: "16px",
                border: "1px solid var(--color-border)",
                borderRadius: "6px",
                overflow: "hidden",
              }}
            >
              {paginatedItems.length === 0 ? (
                <div
                  style={{
                    padding: "16px",
                    fontSize: "13px",
                    color: "var(--color-text-subtle)",
                  }}
                >
                  {hasSearched
                    ? "No matching items found."
                    : "Showing recent events — enter a term above to search EnergyVoice.com."}
                </div>
              ) : (
                paginatedItems.map((res, idx) => (
                  <div
                    key={res.id || idx}
                    style={{
                      padding: "12px 16px",
                      borderBottom:
                        idx === paginatedItems.length - 1
                          ? "none"
                          : "1px solid var(--color-border)",
                      display: "flex",
                      justifyContent: "space-between",
                      alignItems: "center",
                      gap: "12px",
                      flexWrap: "wrap",
                    }}
                  >
                    <div style={{ maxWidth: "820px" }}>
                      <a
                        href={res.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        style={{
                          fontSize: "14px",
                          fontWeight: 700,
                          color: "var(--color-primary)",
                          textDecoration: "underline",
                        }}
                      >
                        {res.title}
                      </a>
                      {res.publishedAt && (
                        <div
                          className="tabular-nums"
                          style={{
                            fontSize: "11px",
                            color: "var(--color-text-subtle)",
                            marginTop: "2px",
                          }}
                        >
                          Published: {res.publishedAt}
                        </div>
                      )}
                      {res.excerpt && (
                        <div
                          style={{
                            fontSize: "12px",
                            color: "var(--color-text-subtle)",
                            marginTop: "3px",
                          }}
                        >
                          {res.excerpt}
                        </div>
                      )}
                    </div>

                    <a
                      href={res.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="ev-action-btn"
                    >
                      Open Link
                    </a>
                  </div>
                ))
              )}
            </div>

            {combinedResults.length > PAGE_SIZE && (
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
                  Page {safePage} of {totalPages} ({combinedResults.length}{" "}
                  total)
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
