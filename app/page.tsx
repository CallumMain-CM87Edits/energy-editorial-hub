"use client";

export const runtime = "edge";

import React, { useCallback, useEffect, useMemo, useState } from "react";

type EditorialRole = "ADMIN" | "AV_STAFF" | "BOOKING" | "EDITORIAL";

interface SessionUser {
  id: string;
  email: string;
  name: string;
  role: EditorialRole;
}

interface SessionApiResponse {
  authenticated?: boolean;
  user?: SessionUser | null;
}

type EditorialTab = "radar" | "watch" | "search" | "telemetry";
type RadarHorizon = "today" | "tomorrow" | "this_week" | "next_week";

interface RadarItem {
  id: string;
  title: string;
  source: string;
  category: string;
  dateIso: string;
  timeLabel: string;
  summary: string;
  url?: string;
}

interface WatchLogEntry {
  id: string;
  title: string;
  source: string;
  dateIso: string;
  notes: string;
  addedAt: string;
}

interface SearchResultItem {
  id: string;
  title: string;
  excerpt: string;
  url: string;
  publishedAt?: string;
}

const RADAR_PAGE_SIZE = 10;

const INITIAL_RADAR_ITEMS: RadarItem[] = [
  {
    id: "rad-1",
    title: "North Sea Offshore Wind Leasing & Grid Connection Update",
    source: "UK Parliament / DESNZ",
    category: "Offshore Wind",
    dateIso: "2026-12-15",
    timeLabel: "17:00 GMT",
    summary:
      "Committee session reviewing grid reinforcement timelines and auction round readiness.",
    url: "https://www.energyvoice.com",
  },
  {
    id: "rad-2",
    title: "Scottish Parliament Net Zero & Energy Committee Evidence",
    source: "Scottish Parliament",
    category: "Policy & Regulation",
    dateIso: "2026-12-16",
    timeLabel: "09:30 GMT",
    summary:
      "Witness testimony on industrial decarbonisation, carbon capture, and regional skills.",
    url: "https://www.energyvoice.com",
  },
  {
    id: "rad-3",
    title: "Floating Wind Supply Chain & Port Infrastructure Briefing",
    source: "Industry Desk",
    category: "Supply Chain",
    dateIso: "2026-12-17",
    timeLabel: "11:00 GMT",
    summary:
      "Harbour investment updates across Scottish and UK east coast fabrication yards.",
    url: "https://www.energyvoice.com",
  },
  {
    id: "rad-4",
    title: "UKCS Decommissioning & Subsea Field Outlook",
    source: "NSTA / Market Wire",
    category: "Oil & Gas",
    dateIso: "2026-12-21",
    timeLabel: "10:00 GMT",
    summary:
      "Upcoming decommissioning schedules, well plug-and-abandonment activity, and operator updates.",
    url: "https://www.energyvoice.com",
  },
];

function getUkTodayIsoDate(now: Date = new Date()): string {
  const formatter = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Europe/London",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  });
  return formatter.format(now);
}

function addDaysToIsoDate(isoDate: string, days: number): string {
  const [y, m, d] = isoDate.split("-").map((n) => parseInt(n, 10));
  const utcDate = new Date(Date.UTC(y, (m || 1) - 1, (d || 1) + days));
  return utcDate.toISOString().slice(0, 10);
}

function formatUkShortDate(isoDate: string): string {
  const [y, m, d] = isoDate.split("-").map((n) => parseInt(n, 10));
  if (!y || !m || !d) return isoDate;
  const date = new Date(Date.UTC(y, m - 1, d));
  return new Intl.DateTimeFormat("en-GB", {
    timeZone: "Europe/London",
    weekday: "short",
    day: "2-digit",
    month: "short",
  }).format(date);
}

function getWeekBoundsUk(todayIso: string): {
  weekEndIso: string;
  nextWeekStartIso: string;
  nextWeekEndIso: string;
} {
  const [y, m, d] = todayIso.split("-").map((n) => parseInt(n, 10));
  const dateUtc = new Date(Date.UTC(y, (m || 1) - 1, d || 1));
  const dayOfWeek = (dateUtc.getUTCDay() + 6) % 7;
  const mondayThisWeek = new Date(
    Date.UTC(y, (m || 1) - 1, (d || 1) - dayOfWeek)
  );
  const sundayThisWeek = new Date(
    Date.UTC(
      mondayThisWeek.getUTCFullYear(),
      mondayThisWeek.getUTCMonth(),
      mondayThisWeek.getUTCDate() + 6
    )
  );
  const mondayNextWeek = new Date(
    Date.UTC(
      mondayThisWeek.getUTCFullYear(),
      mondayThisWeek.getUTCMonth(),
      mondayThisWeek.getUTCDate() + 7
    )
  );
  const sundayNextWeek = new Date(
    Date.UTC(
      mondayNextWeek.getUTCFullYear(),
      mondayNextWeek.getUTCMonth(),
      mondayNextWeek.getUTCDate() + 6
    )
  );

  return {
    weekEndIso: sundayThisWeek.toISOString().slice(0, 10),
    nextWeekStartIso: mondayNextWeek.toISOString().slice(0, 10),
    nextWeekEndIso: sundayNextWeek.toISOString().slice(0, 10),
  };
}

export default function EditorialHubPage() {
  const [user, setUser] = useState<SessionUser | null>(null);
  const [authChecked, setAuthChecked] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [activeTab, setActiveTab] = useState<EditorialTab>("radar");

  const [horizon, setHorizon] = useState<RadarHorizon>("today");
  const [radarCategory, setRadarCategory] = useState<string>("All");
  const [radarPage, setRadarPage] = useState<number>(1);
  const [radarItems] = useState<RadarItem[]>(INITIAL_RADAR_ITEMS);

  const [watchEntries, setWatchEntries] = useState<WatchLogEntry[]>([]);
  const [watchTitle, setWatchTitle] = useState("");
  const [watchSource, setWatchSource] = useState("UK Parliament");
  const [watchNotes, setWatchNotes] = useState("");

  const [searchQuery, setSearchQuery] = useState("");
  const [searchResults, setSearchResults] = useState<SearchResultItem[]>([]);
  const [searching, setSearching] = useState(false);
  const [searchError, setSearchError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    fetch("/api/auth/session", { credentials: "include" })
      .then((res) => (res.ok ? res.json() : null))
      .then((data: SessionApiResponse | null) => {
        if (cancelled) return;
        if (data?.authenticated && data.user) {
          setUser(data.user);
        } else {
          setUser(null);
        }
        setAuthChecked(true);
      })
      .catch(() => {
        if (!cancelled) {
          setUser(null);
          setAuthChecked(true);
        }
      });
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    try {
      const saved = localStorage.getItem("ev-editorial-watch-log");
      if (saved) {
        const parsed = JSON.parse(saved) as WatchLogEntry[];
        if (Array.isArray(parsed)) setWatchEntries(parsed);
      }
    } catch {
      // Ignore storage errors
    }
  }, []);

  const persistWatchLog = useCallback((next: WatchLogEntry[]) => {
    setWatchEntries(next);
    try {
      localStorage.setItem("ev-editorial-watch-log", JSON.stringify(next));
    } catch {
      // Ignore storage errors
    }
  }, []);

  const handleAddWatchEntry = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanTitle = watchTitle.trim();
    if (!cleanTitle) return;
    const entry: WatchLogEntry = {
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      title: cleanTitle,
      source: watchSource.trim() || "Desk Watch",
      dateIso: getUkTodayIsoDate(),
      notes: watchNotes.trim(),
      addedAt: new Date().toISOString(),
    };
    persistWatchLog([entry, ...watchEntries]);
    setWatchTitle("");
    setWatchNotes("");
  };

  const handleRemoveWatchEntry = (id: string) => {
    persistWatchLog(watchEntries.filter((item) => item.id !== id));
  };

  const handleSearchSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const q = searchQuery.trim();
    if (!q) return;
    setSearching(true);
    setSearchError(null);
    try {
      const res = await fetch(`/api/search?q=${encodeURIComponent(q)}`, {
        credentials: "include",
      });
      if (!res.ok) {
        throw new Error(`Search request failed (${res.status})`);
      }
      const data = (await res.json()) as {
        results?: SearchResultItem[];
        items?: SearchResultItem[];
      };
      setSearchResults(data.results || data.items || []);
    } catch (err) {
      setSearchError(
        err instanceof Error ? err.message : "Unable to search EnergyVoice.com."
      );
    } finally {
      setSearching(false);
    }
  };

  const todayIso = getUkTodayIsoDate();
  const tomorrowIso = addDaysToIsoDate(todayIso, 1);
  const { weekEndIso, nextWeekStartIso, nextWeekEndIso } =
    getWeekBoundsUk(todayIso);

  const canViewTelemetry =
    user?.role === "ADMIN" || user?.role === "AV_STAFF";

  const categories = useMemo(() => {
    const set = new Set<string>(["All"]);
    for (const item of radarItems) {
      if (item.category) set.add(item.category);
    }
    return Array.from(set);
  }, [radarItems]);

  const filteredRadarItems = useMemo(() => {
    return radarItems.filter((item) => {
      if (radarCategory !== "All" && item.category !== radarCategory) {
        return false;
      }
      const d = item.dateIso;
      if (horizon === "today") return d === todayIso;
      if (horizon === "tomorrow") return d === tomorrowIso;
      if (horizon === "this_week") return d >= todayIso && d <= weekEndIso;
      if (horizon === "next_week") {
        return d >= nextWeekStartIso && d <= nextWeekEndIso;
      }
      return true;
    });
  }, [
    radarItems,
    radarCategory,
    horizon,
    todayIso,
    tomorrowIso,
    weekEndIso,
    nextWeekStartIso,
    nextWeekEndIso,
  ]);

  const totalPages = Math.max(
    1,
    Math.ceil(filteredRadarItems.length / RADAR_PAGE_SIZE)
  );
  const safePage = Math.min(radarPage, totalPages);
  const paginatedRadar = filteredRadarItems.slice(
    (safePage - 1) * RADAR_PAGE_SIZE,
    safePage * RADAR_PAGE_SIZE
  );

  return (
    <div style={{ minHeight: "100vh" }}>
      <header className="ev-header">
        <div className="ev-header-inner">
          <a
            href="/"
            aria-label="Energy Editorial Hub — Home"
            className="ev-brand-link"
          >
            <img
              src="https://evbooking.link/brand-logo.svg"
              alt=""
              aria-hidden="true"
              className="ev-brand-logo"
            />
            <span className="ev-brand-title">Energy Editorial Hub</span>
          </a>

          <div className="ev-desktop-area">
            {user && (
              <nav aria-label="Primary navigation" className="ev-desktop-nav">
                <button
                  type="button"
                  onClick={() => setActiveTab("radar")}
                  className={`ev-nav-btn ${
                    activeTab === "radar" ? "ev-nav-btn-active" : ""
                  }`}
                >
                  Editorial Radar
                </button>
                <button
                  type="button"
                  onClick={() => setActiveTab("watch")}
                  className={`ev-nav-btn ${
                    activeTab === "watch" ? "ev-nav-btn-active" : ""
                  }`}
                >
                  Desk Watch Log
                </button>
                <button
                  type="button"
                  onClick={() => setActiveTab("search")}
                  className={`ev-nav-btn ${
                    activeTab === "search" ? "ev-nav-btn-active" : ""
                  }`}
                >
                  EnergyVoice.com Search
                </button>
                {canViewTelemetry && (
                  <button
                    type="button"
                    onClick={() => setActiveTab("telemetry")}
                    className={`ev-nav-btn ${
                      activeTab === "telemetry" ? "ev-nav-btn-active" : ""
                    }`}
                  >
                    Live Cost &amp; Data
                  </button>
                )}
                <a href="https://evbooking.link" className="ev-booking-hub-btn">
                  Video Booking Hub
                </a>
              </nav>
            )}

            {user ? (
              <div className="ev-utility-group">
                <span className="ev-user-badge">
                  {user.name} ({user.role.replace("_", " ")})
                </span>
                <a href="https://evbooking.link/login" className="ev-action-btn">
                  Switch Account
                </a>
              </div>
            ) : (
              <div className="ev-utility-group">
                <a
                  href="https://evbooking.link/login"
                  className="ev-booking-hub-btn"
                >
                  Log in via EVBooking.link
                </a>
              </div>
            )}
          </div>

          {user && (
            <div className="ev-mobile-controls">
              <button
                type="button"
                aria-expanded={mobileMenuOpen}
                aria-controls="editorial-mobile-nav"
                aria-label={
                  mobileMenuOpen
                    ? "Close navigation menu"
                    : "Open navigation menu"
                }
                onClick={() => setMobileMenuOpen((prev) => !prev)}
                className="ev-hamburger-btn"
              >
                {mobileMenuOpen ? (
                  <svg
                    width="20"
                    height="20"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2.2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    aria-hidden="true"
                  >
                    <line x1="18" y1="6" x2="6" y2="18" />
                    <line x1="6" y1="6" x2="18" y2="18" />
                  </svg>
                ) : (
                  <svg
                    width="20"
                    height="20"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2.2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    aria-hidden="true"
                  >
                    <line x1="3" y1="6" x2="21" y2="6" />
                    <line x1="3" y1="12" x2="21" y2="12" />
                    <line x1="3" y1="18" x2="21" y2="18" />
                  </svg>
                )}
              </button>
            </div>
          )}
        </div>

        {user && mobileMenuOpen && (
          <div id="editorial-mobile-nav" className="ev-mobile-drawer">
            <nav aria-label="Mobile navigation" className="ev-mobile-nav-list">
              <button
                type="button"
                onClick={() => {
                  setActiveTab("radar");
                  setMobileMenuOpen(false);
                }}
                className={`ev-mobile-nav-btn ${
                  activeTab === "radar" ? "ev-mobile-nav-btn-active" : ""
                }`}
              >
                Editorial Radar
              </button>
              <button
                type="button"
                onClick={() => {
                  setActiveTab("watch");
                  setMobileMenuOpen(false);
                }}
                className={`ev-mobile-nav-btn ${
                  activeTab === "watch" ? "ev-mobile-nav-btn-active" : ""
                }`}
              >
                Desk Watch Log
              </button>
              <button
                type="button"
                onClick={() => {
                  setActiveTab("search");
                  setMobileMenuOpen(false);
                }}
                className={`ev-mobile-nav-btn ${
                  activeTab === "search" ? "ev-mobile-nav-btn-active" : ""
                }`}
              >
                EnergyVoice.com Search
              </button>
              {canViewTelemetry && (
                <button
                  type="button"
                  onClick={() => {
                    setActiveTab("telemetry");
                    setMobileMenuOpen(false);
                  }}
                  className={`ev-mobile-nav-btn ${
                    activeTab === "telemetry" ? "ev-mobile-nav-btn-active" : ""
                  }`}
                >
                  Live Cost &amp; Data
                </button>
              )}
              <a
                href="https://evbooking.link"
                onClick={() => setMobileMenuOpen(false)}
                className="ev-mobile-booking-link"
              >
                Video Booking Hub
              </a>
            </nav>

            <div className="ev-mobile-account-footer">
              <span className="ev-user-badge">
                {user.name} ({user.role.replace("_", " ")})
              </span>
              <a href="https://evbooking.link/login" className="ev-action-btn">
                Switch Account
              </a>
            </div>
          </div>
        )}
      </header>

      <main
        style={{
          maxWidth: "1260px",
          margin: "24px auto",
          padding: "0 20px 48px",
        }}
      >
        {!authChecked ? (
          <div
            style={{
              backgroundColor: "var(--color-bg-card)",
              border: "1px solid var(--color-border)",
              borderRadius: "var(--radius-md)",
              padding: "28px",
              fontSize: "14px",
              color: "var(--color-text-subtle)",
            }}
          >
            Checking session...
          </div>
        ) : !user ? (
          <div
            style={{
              maxWidth: "540px",
              margin: "36px auto",
              backgroundColor: "var(--color-bg-card)",
              border: "1px solid var(--color-border)",
              borderRadius: "var(--radius-md)",
              padding: "28px",
              textAlign: "center",
            }}
          >
            <h1
              style={{
                fontSize: "20px",
                fontWeight: 700,
                margin: "0 0 8px",
              }}
            >
              Please log in via EVBooking.link
            </h1>
            <p
              style={{
                fontSize: "14px",
                color: "var(--color-text-subtle)",
                margin: "0 0 20px",
              }}
            >
              Sign in with your Energy Voice account on EVBooking.link to access
              the Editorial Hub.
            </p>
            <a
              href="https://evbooking.link/login"
              className="ev-booking-hub-btn"
              style={{
                display: "inline-flex",
                alignItems: "center",
                padding: "9px 16px",
                fontSize: "13px",
              }}
            >
              Go to EVBooking.link Login
            </a>
          </div>
        ) : activeTab === "radar" ? (
          <section aria-label="Editorial Radar">
            <div
              style={{
                display: "flex",
                flexWrap: "wrap",
                alignItems: "center",
                justifyContent: "space-between",
                gap: "12px",
                marginBottom: "16px",
              }}
            >
              <div>
                <h1 style={{ fontSize: "22px", fontWeight: 700, margin: 0 }}>
                  Editorial Radar
                </h1>
                <p
                  className="tabular-nums"
                  style={{
                    fontSize: "13px",
                    color: "var(--color-text-subtle)",
                    margin: "4px 0 0",
                  }}
                >
                  UK Clock ({todayIso}) · Showing {filteredRadarItems.length}{" "}
                  item{filteredRadarItems.length === 1 ? "" : "s"}
                </p>
              </div>

              <div
                style={{
                  display: "flex",
                  flexWrap: "wrap",
                  gap: "8px",
                  alignItems: "center",
                }}
              >
                {(
                  [
                    { id: "today", label: "Today" },
                    { id: "tomorrow", label: "Tomorrow" },
                    { id: "this_week", label: "Rest of This Week" },
                    { id: "next_week", label: "Next Week" },
                  ] as { id: RadarHorizon; label: string }[]
                ).map((h) => (
                  <button
                    key={h.id}
                    type="button"
                    onClick={() => {
                      setHorizon(h.id);
                      setRadarPage(1);
                    }}
                    className={`ev-nav-btn ${
                      horizon === h.id ? "ev-nav-btn-active" : ""
                    }`}
                    style={{
                      border: "1px solid var(--color-border)",
                      backgroundColor:
                        horizon === h.id
                          ? "var(--color-primary-light)"
                          : "var(--color-bg-card)",
                    }}
                  >
                    {h.label}
                  </button>
                ))}

                <select
                  aria-label="Filter by topic"
                  value={radarCategory}
                  onChange={(e) => {
                    setRadarCategory(e.target.value);
                    setRadarPage(1);
                  }}
                  style={{
                    padding: "6px 10px",
                    borderRadius: "var(--radius-sm)",
                    border: "1px solid var(--color-border)",
                    backgroundColor: "var(--color-bg-card)",
                    color: "var(--color-text-main)",
                    fontSize: "13px",
                  }}
                >
                  {categories.map((cat) => (
                    <option key={cat} value={cat}>
                      {cat}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div
              style={{
                backgroundColor: "var(--color-bg-card)",
                border: "1px solid var(--color-border)",
                borderRadius: "var(--radius-md)",
                overflow: "hidden",
              }}
            >
              {paginatedRadar.length === 0 ? (
                <div
                  style={{
                    padding: "24px",
                    fontSize: "13px",
                    color: "var(--color-text-subtle)",
                  }}
                >
                  No editorial items scheduled for this window and filter.
                </div>
              ) : (
                paginatedRadar.map((item, idx) => (
                  <div
                    key={item.id}
                    style={{
                      padding: "14px 18px",
                      borderBottom:
                        idx === paginatedRadar.length - 1
                          ? "none"
                          : "1px solid var(--color-border)",
                      display: "flex",
                      flexDirection: "column",
                      gap: "6px",
                    }}
                  >
                    <div
                      style={{
                        display: "flex",
                        flexWrap: "wrap",
                        justifyContent: "space-between",
                        gap: "8px",
                        alignItems: "center",
                      }}
                    >
                      <span className="ev-user-badge">
                        {item.category} · {item.source}
                      </span>
                      <span
                        className="tabular-nums"
                        style={{
                          fontSize: "12px",
                          fontWeight: 600,
                          color: "var(--color-text-subtle)",
                        }}
                      >
                        {formatUkShortDate(item.dateIso)} · {item.timeLabel}
                      </span>
                    </div>
                    <div style={{ fontSize: "15px", fontWeight: 700 }}>
                      {item.title}
                    </div>
                    <div
                      style={{
                        fontSize: "13px",
                        color: "var(--color-text-subtle)",
                      }}
                    >
                      {item.summary}
                    </div>
                  </div>
                ))
              )}
            </div>

            {totalPages > 1 && (
              <div
                className="tabular-nums"
                style={{
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "center",
                  marginTop: "12px",
                  fontSize: "13px",
                }}
              >
                <span>
                  Page {safePage} of {totalPages}
                </span>
                <div style={{ display: "flex", gap: "8px" }}>
                  <button
                    type="button"
                    disabled={safePage <= 1}
                    onClick={() => setRadarPage((p) => Math.max(1, p - 1))}
                    className="ev-action-btn"
                  >
                    Previous
                  </button>
                  <button
                    type="button"
                    disabled={safePage >= totalPages}
                    onClick={() =>
                      setRadarPage((p) => Math.min(totalPages, p + 1))
                    }
                    className="ev-action-btn"
                  >
                    Next
                  </button>
                </div>
              </div>
            )}
          </section>
        ) : activeTab === "watch" ? (
          <section aria-label="Desk Watch Log">
            <h1
              style={{
                fontSize: "22px",
                fontWeight: 700,
                margin: "0 0 14px",
              }}
            >
              Desk Watch Log
            </h1>

            <form
              onSubmit={handleAddWatchEntry}
              style={{
                backgroundColor: "var(--color-bg-card)",
                border: "1px solid var(--color-border)",
                borderRadius: "var(--radius-md)",
                padding: "16px",
                marginBottom: "16px",
                display: "grid",
                gridTemplateColumns: "repeat(auto-fit, minmax(200px, 1fr))",
                gap: "10px",
                alignItems: "end",
              }}
            >
              <div>
                <label
                  htmlFor="watch-title"
                  style={{
                    display: "block",
                    fontSize: "12px",
                    fontWeight: 600,
                    marginBottom: "4px",
                  }}
                >
                  Story or Alert Headline
                </label>
                <input
                  id="watch-title"
                  type="text"
                  value={watchTitle}
                  onChange={(e) => setWatchTitle(e.target.value)}
                  placeholder="Enter item to track..."
                  style={{
                    width: "100%",
                    padding: "8px 10px",
                    borderRadius: "var(--radius-sm)",
                    border: "1px solid var(--color-border-strong)",
                    fontSize: "13px",
                  }}
                />
              </div>

              <div>
                <label
                  htmlFor="watch-source"
                  style={{
                    display: "block",
                    fontSize: "12px",
                    fontWeight: 600,
                    marginBottom: "4px",
                  }}
                >
                  Source
                </label>
                <input
                  id="watch-source"
                  type="text"
                  value={watchSource}
                  onChange={(e) => setWatchSource(e.target.value)}
                  style={{
                    width: "100%",
                    padding: "8px 10px",
                    borderRadius: "var(--radius-sm)",
                    border: "1px solid var(--color-border-strong)",
                    fontSize: "13px",
                  }}
                />
              </div>

              <div>
                <label
                  htmlFor="watch-notes"
                  style={{
                    display: "block",
                    fontSize: "12px",
                    fontWeight: 600,
                    marginBottom: "4px",
                  }}
                >
                  Desk Notes
                </label>
                <input
                  id="watch-notes"
                  type="text"
                  value={watchNotes}
                  onChange={(e) => setWatchNotes(e.target.value)}
                  placeholder="Optional context..."
                  style={{
                    width: "100%",
                    padding: "8px 10px",
                    borderRadius: "var(--radius-sm)",
                    border: "1px solid var(--color-border-strong)",
                    fontSize: "13px",
                  }}
                />
              </div>

              <div>
                <button
                  type="submit"
                  className="ev-booking-hub-btn"
                  style={{
                    border: "none",
                    padding: "9px 14px",
                    cursor: "pointer",
                  }}
                >
                  Add to Watch Log
                </button>
              </div>
            </form>

            <div
              style={{
                backgroundColor: "var(--color-bg-card)",
                border: "1px solid var(--color-border)",
                borderRadius: "var(--radius-md)",
                overflow: "hidden",
              }}
            >
              {watchEntries.length === 0 ? (
                <div
                  style={{
                    padding: "20px",
                    fontSize: "13px",
                    color: "var(--color-text-subtle)",
                  }}
                >
                  No watched items logged yet.
                </div>
              ) : (
                watchEntries.map((entry, idx) => (
                  <div
                    key={entry.id}
                    style={{
                      padding: "12px 16px",
                      borderBottom:
                        idx === watchEntries.length - 1
                          ? "none"
                          : "1px solid var(--color-border)",
                      display: "flex",
                      justifyContent: "space-between",
                      alignItems: "center",
                      gap: "12px",
                    }}
                  >
                    <div>
                      <div style={{ fontSize: "14px", fontWeight: 700 }}>
                        {entry.title}
                      </div>
                      <div
                        className="tabular-nums"
                        style={{
                          fontSize: "12px",
                          color: "var(--color-text-subtle)",
                        }}
                      >
                        {entry.source} · {entry.dateIso}
                        {entry.notes ? ` · ${entry.notes}` : ""}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleRemoveWatchEntry(entry.id)}
                      className="ev-action-btn"
                    >
                      Remove
                    </button>
                  </div>
                ))
              )}
            </div>
          </section>
        ) : activeTab === "search" ? (
          <section aria-label="EnergyVoice.com Search">
            <h1
              style={{
                fontSize: "22px",
                fontWeight: 700,
                margin: "0 0 14px",
              }}
            >
              EnergyVoice.com Search
            </h1>

            <form
              onSubmit={handleSearchSubmit}
              style={{
                display: "flex",
                gap: "10px",
                marginBottom: "16px",
                flexWrap: "wrap",
              }}
            >
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search EnergyVoice.com coverage..."
                aria-label="Search EnergyVoice.com coverage"
                style={{
                  flex: "1 1 280px",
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
                style={{
                  border: "none",
                  padding: "9px 16px",
                  cursor: searching ? "not-allowed" : "pointer",
                }}
              >
                {searching ? "Searching..." : "Search"}
              </button>
            </form>

            {searchError && (
              <div
                role="alert"
                style={{
                  padding: "12px 14px",
                  borderRadius: "var(--radius-sm)",
                  backgroundColor: "var(--color-primary-light)",
                  color: "var(--color-primary)",
                  fontSize: "13px",
                  marginBottom: "14px",
                }}
              >
                {searchError}
              </div>
            )}

            <div
              style={{
                backgroundColor: "var(--color-bg-card)",
                border: "1px solid var(--color-border)",
                borderRadius: "var(--radius-md)",
                overflow: "hidden",
              }}
            >
              {searchResults.length === 0 ? (
                <div
                  style={{
                    padding: "20px",
                    fontSize: "13px",
                    color: "var(--color-text-subtle)",
                  }}
                >
                  Enter a topic, company, or policy term to search articles.
                </div>
              ) : (
                searchResults.map((res, idx) => (
                  <div
                    key={res.id || res.url || idx}
                    style={{
                      padding: "14px 18px",
                      borderBottom:
                        idx === searchResults.length - 1
                          ? "none"
                          : "1px solid var(--color-border)",
                    }}
                  >
                    <a
                      href={res.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      style={{
                        fontSize: "15px",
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
                        {res.publishedAt}
                      </div>
                    )}
                    {res.excerpt && (
                      <p
                        style={{
                          fontSize: "13px",
                          color: "var(--color-text-subtle)",
                          margin: "6px 0 0",
                        }}
                      >
                        {res.excerpt}
                      </p>
                    )}
                  </div>
                ))
              )}
            </div>
          </section>
        ) : (
          <section aria-label="Live Cost & Data">
            <h1
              style={{
                fontSize: "22px",
                fontWeight: 700,
                margin: "0 0 14px",
              }}
            >
              Live Cost &amp; Data
            </h1>
            <div
              style={{
                backgroundColor: "var(--color-bg-card)",
                border: "1px solid var(--color-border)",
                borderRadius: "var(--radius-md)",
                padding: "20px",
                fontSize: "13px",
                color: "var(--color-text-subtle)",
              }}
            >
              Role-restricted telemetry view for {user.role.replace("_", " ")}{" "}
              accounts.
            </div>
          </section>
        )}
      </main>
    </div>
  );
}
