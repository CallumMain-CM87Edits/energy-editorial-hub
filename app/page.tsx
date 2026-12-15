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

interface RadarItem {
  id: string;
  title: string;
  source: string;
  category: string;
  dateIso: string;
  timeLabel: string;
  summary: string;
  url: string;
  alertLevel?: "HIGH" | "WATCH" | "NORMAL";
  alertNote?: string;
}

interface WatchAssignment {
  id: string;
  itemId: string;
  itemTitle: string;
  itemDateIso: string;
  itemSource: string;
  itemUrl: string;
  userId: string;
  userName: string;
  userRole: string;
  watchedAt: string;
}

interface SearchResultItem {
  id: string;
  title: string;
  excerpt: string;
  url: string;
  publishedAt?: string;
}

const WATCHLIST_STORAGE_KEY = "ev-editorial-shared-watchlist-v1";

const INITIAL_RADAR_ITEMS: RadarItem[] = [
  {
    id: "rad-1",
    title: "North Sea Offshore Wind Leasing & Grid Connection Update",
    source: "UK Parliament / DESNZ",
    category: "Offshore Wind",
    dateIso: "2026-12-15",
    timeLabel: "17:00 GMT",
    summary:
      "Committee session reviewing grid reinforcement timelines, transmission charges, and auction round readiness.",
    url: "https://committees.parliament.uk",
    alertLevel: "HIGH",
    alertNote: "Live ministerial evidence due today at 17:00 GMT",
  },
  {
    id: "rad-2",
    title: "Ofgem Winter System Operability & Interconnector Briefing",
    source: "Ofgem / NESO",
    category: "Grid & Power",
    dateIso: "2026-12-15",
    timeLabel: "18:30 GMT",
    summary:
      "Technical margin outlook across GB wind generation and North Sea interconnectors.",
    url: "https://www.ofgem.gov.uk",
    alertLevel: "WATCH",
    alertNote: "Tight wind margin notice issued for evening peak",
  },
  {
    id: "rad-3",
    title: "Scottish Parliament Net Zero & Energy Committee Evidence",
    source: "Scottish Parliament",
    category: "Policy & Regulation",
    dateIso: "2026-12-16",
    timeLabel: "09:30 GMT",
    summary:
      "Witness testimony on industrial decarbonisation, Acorn CCS, and Aberdeen/NE Scotland supply chain skills.",
    url: "https://www.parliament.scot",
    alertLevel: "HIGH",
    alertNote: "Key Scottish CCS & just transition witness panel",
  },
  {
    id: "rad-4",
    title: "UKCS Fiscal Regime & Windfall Levy Industry Roundtable",
    source: "HM Treasury / OEUK",
    category: "Oil & Gas",
    dateIso: "2026-12-16",
    timeLabel: "14:00 GMT",
    summary:
      "Operator briefing on capital allowances, North Sea investment confidence, and field sanction timelines.",
    url: "https://oeuk.org.uk",
    alertLevel: "NORMAL",
  },
  {
    id: "rad-5",
    title: "Floating Wind Supply Chain & Port Infrastructure Briefing",
    source: "Crown Estate Scotland",
    category: "Supply Chain",
    dateIso: "2026-12-17",
    timeLabel: "11:00 GMT",
    summary:
      "Harbour investment updates across Scottish and UK east coast fabrication yards.",
    url: "https://www.crownestatescotland.com",
    alertLevel: "WATCH",
    alertNote: "Port funding milestone announcement expected",
  },
  {
    id: "rad-6",
    title: "European Hydrogen Backbone & North Sea Pipeline Update",
    source: "ENTSO-G / Brussels Desk",
    category: "Hydrogen & CCS",
    dateIso: "2026-12-18",
    timeLabel: "10:30 GMT",
    summary:
      "Cross-border hydrogen transport corridor consultation and UK-EU interconnection study.",
    url: "https://www.energyvoice.com",
    alertLevel: "NORMAL",
  },
  {
    id: "rad-7",
    title: "UKCS Decommissioning & Subsea Field Outlook",
    source: "NSTA / Market Wire",
    category: "Oil & Gas",
    dateIso: "2026-12-21",
    timeLabel: "10:00 GMT",
    summary:
      "Upcoming decommissioning schedules, well plug-and-abandonment activity, and operator updates.",
    url: "https://www.nstauthority.co.uk",
    alertLevel: "NORMAL",
  },
  {
    id: "rad-8",
    title: "Contracts for Difference (CfD) Allocation Round Parameter Notice",
    source: "DESNZ",
    category: "Offshore Wind",
    dateIso: "2026-12-22",
    timeLabel: "12:00 GMT",
    summary:
      "Administrative strike price and budget guidance ahead of the next renewable auction window.",
    url: "https://www.gov.uk/government/organisations/department-for-energy-security-and-net-zero",
    alertLevel: "HIGH",
    alertNote: "Strike price publication triggers immediate desk coverage",
  },
  {
    id: "rad-past-1",
    title: "NSTA North Sea Production & Licensing Round Tranche Update",
    source: "NSTA",
    category: "Oil & Gas",
    dateIso: "2026-12-10",
    timeLabel: "09:00 GMT",
    summary:
      "Completed licensing award tranche and production efficiency benchmark report for UK Continental Shelf operators.",
    url: "https://www.nstauthority.co.uk",
    alertLevel: "NORMAL",
  },
  {
    id: "rad-past-2",
    title: "Aberdeen Energy Transition Zone & Harbour Hydrogen Hub Briefing",
    source: "ETZ Ltd / Port of Aberdeen",
    category: "Hydrogen & CCS",
    dateIso: "2026-12-08",
    timeLabel: "11:30 GMT",
    summary:
      "Previous briefing on green hydrogen refuelling infrastructure and offshore wind marshalling quays.",
    url: "https://www.energyvoice.com",
    alertLevel: "NORMAL",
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

  // Section 1: Editorial Radar + its own Radar/Past Events search
  const [radarSearchQuery, setRadarSearchQuery] = useState<string>("");
  const [radarCategory, setRadarCategory] = useState<string>("All");
  const [showAlertsOnly, setShowAlertsOnly] = useState<boolean>(false);
  const [showPastEvents, setShowPastEvents] = useState<boolean>(false);
  const [radarItems] = useState<RadarItem[]>(INITIAL_RADAR_ITEMS);

  // Shared Team Watch List visible on homepage to all users
  const [watchList, setWatchList] = useState<WatchAssignment[]>([]);

  // Section 2: Dedicated EnergyVoice.com Website Search
  const [evSearchQuery, setEvSearchQuery] = useState<string>("");
  const [evSearchResults, setEvSearchResults] = useState<SearchResultItem[]>([]);
  const [evSearching, setEvSearching] = useState<boolean>(false);
  const [evSearchError, setEvSearchError] = useState<string | null>(null);
  const [evHasSearched, setEvHasSearched] = useState<boolean>(false);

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
      const saved = localStorage.getItem(WATCHLIST_STORAGE_KEY);
      if (saved) {
        const parsed = JSON.parse(saved) as WatchAssignment[];
        if (Array.isArray(parsed)) setWatchList(parsed);
      }
    } catch {
      // Ignore storage errors
    }
  }, []);

  const persistWatchList = useCallback((next: WatchAssignment[]) => {
    setWatchList(next);
    try {
      localStorage.setItem(WATCHLIST_STORAGE_KEY, JSON.stringify(next));
    } catch {
      // Ignore storage errors
    }
  }, []);

  const handleToggleWatchItem = (item: RadarItem) => {
    if (!user) return;
    const existingIdx = watchList.findIndex(
      (w) => w.itemId === item.id && w.userId === user.id
    );
    if (existingIdx >= 0) {
      persistWatchList(watchList.filter((_, idx) => idx !== existingIdx));
    } else {
      const entry: WatchAssignment = {
        id: `${item.id}-${user.id}`,
        itemId: item.id,
        itemTitle: item.title,
        itemDateIso: item.dateIso,
        itemSource: item.source,
        itemUrl: item.url,
        userId: user.id,
        userName: user.name,
        userRole: user.role,
        watchedAt: new Date().toISOString(),
      };
      persistWatchList([entry, ...watchList]);
    }
  };

  const handleRemoveWatchEntry = (watchId: string) => {
    persistWatchList(watchList.filter((w) => w.id !== watchId));
  };

  const handleEvSearchSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const q = evSearchQuery.trim();
    if (!q) return;
    setEvHasSearched(true);
    setEvSearching(true);
    setEvSearchError(null);
    try {
      const res = await fetch(`/api/search?q=${encodeURIComponent(q)}`, {
        credentials: "include",
      });
      if (!res.ok) {
        throw new Error(`EnergyVoice.com search returned ${res.status}`);
      }
      const data = (await res.json()) as { results?: SearchResultItem[] };
      setEvSearchResults(Array.isArray(data.results) ? data.results : []);
    } catch (err) {
      setEvSearchError(
        err instanceof Error
          ? err.message
          : "Unable to search EnergyVoice.com."
      );
    } finally {
      setEvSearching(false);
    }
  };

  const todayIso = getUkTodayIsoDate();
  const tomorrowIso = addDaysToIsoDate(todayIso, 1);
  const { weekEndIso, nextWeekStartIso, nextWeekEndIso } =
    getWeekBoundsUk(todayIso);

  const isAdmin = String(user?.role || "").toUpperCase() === "ADMIN";

  const categories = useMemo(() => {
    const set = new Set<string>(["All"]);
    for (const item of radarItems) {
      if (item.category) set.add(item.category);
    }
    return Array.from(set);
  }, [radarItems]);

  const filteredRadarItems = useMemo(() => {
    const q = radarSearchQuery.trim().toLowerCase();
    return radarItems.filter((item) => {
      if (radarCategory !== "All" && item.category !== radarCategory) {
        return false;
      }
      if (
        showAlertsOnly &&
        item.alertLevel !== "HIGH" &&
        item.alertLevel !== "WATCH"
      ) {
        return false;
      }
      if (q) {
        const hay =
          `${item.title} ${item.summary} ${item.source} ${item.category} ${item.dateIso}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [radarItems, radarCategory, showAlertsOnly, radarSearchQuery]);

  const todayItems = useMemo(
    () => filteredRadarItems.filter((i) => i.dateIso === todayIso),
    [filteredRadarItems, todayIso]
  );

  const tomorrowItems = useMemo(
    () => filteredRadarItems.filter((i) => i.dateIso === tomorrowIso),
    [filteredRadarItems, tomorrowIso]
  );

  const restOfWeekItems = useMemo(
    () =>
      filteredRadarItems.filter(
        (i) => i.dateIso > tomorrowIso && i.dateIso <= weekEndIso
      ),
    [filteredRadarItems, tomorrowIso, weekEndIso]
  );

  const nextWeekItems = useMemo(
    () =>
      filteredRadarItems.filter(
        (i) => i.dateIso >= nextWeekStartIso && i.dateIso <= nextWeekEndIso
      ),
    [filteredRadarItems, nextWeekStartIso, nextWeekEndIso]
  );

  const previousItems = useMemo(
    () =>
      filteredRadarItems
        .filter((i) => i.dateIso < todayIso)
        .sort((a, b) => b.dateIso.localeCompare(a.dateIso)),
    [filteredRadarItems, todayIso]
  );

  const activeAlerts = useMemo(
    () =>
      radarItems.filter(
        (i) =>
          i.dateIso >= todayIso &&
          (i.alertLevel === "HIGH" || i.alertLevel === "WATCH")
      ),
    [radarItems, todayIso]
  );

  const renderRadarCard = (item: RadarItem, isPast = false) => {
    const watchers = watchList.filter((w) => w.itemId === item.id);
    const isWatchedByMe = Boolean(
      user && watchers.some((w) => w.userId === user.id)
    );
    const isHighAlert = item.alertLevel === "HIGH";
    const isWatchAlert = item.alertLevel === "WATCH";

    return (
      <article
        key={item.id}
        className={`ev-radar-card ${
          isHighAlert || isWatchAlert ? "ev-radar-card-alert" : ""
        }`}
      >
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
              {isHighAlert && (
                <span className="ev-alert-pill">High Alert</span>
              )}
              {isWatchAlert && (
                <span
                  className="ev-alert-pill"
                  style={{
                    backgroundColor: "#fffbeb",
                    borderColor: "#fde68a",
                    color: "#92400e",
                  }}
                >
                  Desk Alert
                </span>
              )}
              <span className="ev-user-badge">{item.category}</span>
            </div>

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

          <h3
            style={{
              fontSize: "15px",
              fontWeight: 700,
              margin: 0,
              lineHeight: 1.35,
            }}
          >
            {item.title}
          </h3>

          <div
            style={{
              fontSize: "12px",
              fontWeight: 600,
              color: "var(--color-text-subtle)",
            }}
          >
            Source: {item.source}
          </div>

          {item.alertNote && !isPast && (
            <div
              style={{
                fontSize: "12px",
                fontWeight: 600,
                color: "var(--color-primary)",
                backgroundColor: "var(--color-primary-light)",
                padding: "5px 8px",
                borderRadius: "4px",
              }}
            >
              Alert: {item.alertNote}
            </div>
          )}

          <p
            style={{
              fontSize: "13px",
              color: "var(--color-text-subtle)",
              margin: 0,
              lineHeight: 1.45,
            }}
          >
            {item.summary}
          </p>
        </div>

        <div
          style={{
            display: "flex",
            flexDirection: "column",
            gap: "8px",
            paddingTop: "10px",
            borderTop: "1px solid var(--color-border)",
          }}
        >
          {watchers.length > 0 && (
            <div
              style={{
                fontSize: "11px",
                color: "var(--color-text-subtle)",
                fontWeight: 600,
              }}
            >
              Watched by:{" "}
              <span style={{ color: "var(--color-text-main)" }}>
                {watchers.map((w) => w.userName).join(", ")}
              </span>
            </div>
          )}

          <div
            style={{
              display: "flex",
              flexWrap: "wrap",
              alignItems: "center",
              justifyContent: "space-between",
              gap: "8px",
            }}
          >
            <button
              type="button"
              onClick={() => handleToggleWatchItem(item)}
              className={`ev-watch-btn ${
                isWatchedByMe ? "ev-watch-btn-active" : ""
              }`}
            >
              {isWatchedByMe
                ? `Watching (${watchers.length})`
                : `+ Watch Event${
                    watchers.length > 0 ? ` (${watchers.length})` : ""
                  }`}
            </button>

            <a
              href={item.url}
              target="_blank"
              rel="noopener noreferrer"
              className="ev-source-link-btn"
            >
              Review Source
            </a>
          </div>
        </div>
      </article>
    );
  };

  const hasRadarQuery = radarSearchQuery.trim().length > 0;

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
                <a
                  href="#editorial-radar"
                  className="ev-nav-btn ev-nav-btn-active"
                  style={{ textDecoration: "none" }}
                >
                  Editorial Radar
                </a>
                <a
                  href="#ev-website-search"
                  className="ev-nav-btn"
                  style={{ textDecoration: "none" }}
                >
                  EnergyVoice.com Search
                </a>
                <a
                  href="#desk-watch-list"
                  className="ev-nav-btn"
                  style={{ textDecoration: "none" }}
                >
                  Watch List ({watchList.length})
                </a>
                {isAdmin && (
                  <a
                    href="#admin-telemetry"
                    className="ev-nav-btn"
                    style={{ textDecoration: "none" }}
                  >
                    Live Cost &amp; Data
                  </a>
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
              <a
                href="#editorial-radar"
                onClick={() => setMobileMenuOpen(false)}
                className="ev-mobile-nav-btn ev-mobile-nav-btn-active"
                style={{ textDecoration: "none" }}
              >
                Editorial Radar
              </a>
              <a
                href="#ev-website-search"
                onClick={() => setMobileMenuOpen(false)}
                className="ev-mobile-nav-btn"
                style={{ textDecoration: "none" }}
              >
                EnergyVoice.com Search
              </a>
              <a
                href="#desk-watch-list"
                onClick={() => setMobileMenuOpen(false)}
                className="ev-mobile-nav-btn"
                style={{ textDecoration: "none" }}
              >
                Watch List ({watchList.length})
              </a>
              {isAdmin && (
                <a
                  href="#admin-telemetry"
                  onClick={() => setMobileMenuOpen(false)}
                  className="ev-mobile-nav-btn"
                  style={{ textDecoration: "none" }}
                >
                  Live Cost &amp; Data
                </a>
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
        </main>
      ) : (
        <main className="ev-dashboard-wrap">
          {/* Active Alerts Bar */}
          {activeAlerts.length > 0 && (
            <section
              aria-label="Active Editorial Alerts"
              style={{
                backgroundColor: "var(--color-primary-light)",
                border: "1px solid var(--color-primary-border)",
                borderRadius: "var(--radius-md)",
                padding: "14px 18px",
                display: "flex",
                flexWrap: "wrap",
                alignItems: "center",
                justifyContent: "space-between",
                gap: "12px",
              }}
            >
              <div
                style={{
                  display: "flex",
                  flexWrap: "wrap",
                  alignItems: "center",
                  gap: "10px",
                }}
              >
                <span className="ev-alert-pill">
                  {activeAlerts.length} Active Alert
                  {activeAlerts.length === 1 ? "" : "s"}
                </span>
                <span style={{ fontSize: "13px", fontWeight: 700 }}>
                  {activeAlerts[0].title}
                </span>
                {activeAlerts[0].alertNote && (
                  <span
                    style={{
                      fontSize: "12px",
                      color: "var(--color-text-subtle)",
                    }}
                  >
                    — {activeAlerts[0].alertNote}
                  </span>
                )}
              </div>

              <button
                type="button"
                onClick={() => setShowAlertsOnly((prev) => !prev)}
                className={
                  showAlertsOnly ? "ev-booking-hub-btn" : "ev-action-btn"
                }
                style={{ border: showAlertsOnly ? "none" : undefined }}
              >
                {showAlertsOnly
                  ? "Showing Alerts Only (Clear)"
                  : "Filter Radar to Alerts Only"}
              </button>
            </section>
          )}

          {/* Shared Team Watch List visible on homepage to all users */}
          <section
            id="desk-watch-list"
            aria-label="Desk Watch List"
            className="ev-section-panel"
          >
            <div
              style={{
                display: "flex",
                flexWrap: "wrap",
                justifyContent: "space-between",
                alignItems: "center",
                gap: "8px",
                marginBottom: watchList.length > 0 ? "12px" : "0",
              }}
            >
              <div>
                <h2 style={{ fontSize: "16px", fontWeight: 700, margin: 0 }}>
                  Desk Watch List — Who Is Watching What
                </h2>
                <p
                  style={{
                    fontSize: "12px",
                    color: "var(--color-text-subtle)",
                    margin: "2px 0 0",
                  }}
                >
                  Click <strong>+ Watch Event</strong> on any radar card to
                  claim coverage visibility for the whole desk.
                </p>
              </div>
              <span className="ev-user-badge tabular-nums">
                {watchList.length} Watched Event
                {watchList.length === 1 ? "" : "s"}
              </span>
            </div>

            {watchList.length > 0 && (
              <div className="ev-cards-grid" style={{ gap: "10px" }}>
                {watchList.map((entry) => (
                  <div
                    key={entry.id}
                    style={{
                      padding: "10px 12px",
                      borderRadius: "6px",
                      backgroundColor: "var(--color-bg-subtle)",
                      border: "1px solid var(--color-border)",
                      display: "flex",
                      justifyContent: "space-between",
                      alignItems: "center",
                      gap: "10px",
                    }}
                  >
                    <div style={{ minWidth: 0 }}>
                      <div
                        style={{
                          fontSize: "11px",
                          fontWeight: 700,
                          color: "var(--color-primary)",
                          marginBottom: "2px",
                        }}
                      >
                        {entry.userName} is watching
                      </div>
                      <div
                        style={{
                          fontSize: "13px",
                          fontWeight: 700,
                          overflow: "hidden",
                          textOverflow: "ellipsis",
                          whiteSpace: "nowrap",
                        }}
                      >
                        {entry.itemTitle}
                      </div>
                      <div
                        className="tabular-nums"
                        style={{
                          fontSize: "11px",
                          color: "var(--color-text-subtle)",
                        }}
                      >
                        {formatUkShortDate(entry.itemDateIso)} ·{" "}
                        {entry.itemSource}
                      </div>
                    </div>

                    <div
                      style={{
                        display: "flex",
                        alignItems: "center",
                        gap: "6px",
                        flexShrink: 0,
                      }}
                    >
                      <a
                        href={entry.itemUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="ev-action-btn"
                      >
                        Source
                      </a>
                      {entry.userId === user.id && (
                        <button
                          type="button"
                          onClick={() => handleRemoveWatchEntry(entry.id)}
                          className="ev-action-btn"
                        >
                          Unwatch
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>

          {/* SECTION 1: EDITORIAL RADAR (With its own Radar & Past Events Search) */}
          <section
            id="editorial-radar"
            aria-label="Editorial Radar"
            className="ev-section-panel"
          >
            <div
              style={{
                display: "flex",
                flexWrap: "wrap",
                alignItems: "center",
                justifyContent: "space-between",
                gap: "12px",
                marginBottom: "14px",
              }}
            >
              <div>
                <h1 style={{ fontSize: "21px", fontWeight: 700, margin: 0 }}>
                  Editorial Radar
                </h1>
                <p
                  className="tabular-nums"
                  style={{
                    fontSize: "13px",
                    color: "var(--color-text-subtle)",
                    margin: "3px 0 0",
                  }}
                >
                  UK Clock ({todayIso}) · All horizon sections visible on one
                  screen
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
                <select
                  aria-label="Filter radar by topic"
                  value={radarCategory}
                  onChange={(e) => setRadarCategory(e.target.value)}
                  style={{
                    padding: "6px 10px",
                    borderRadius: "var(--radius-sm)",
                    border: "1px solid var(--color-border)",
                    backgroundColor: "var(--color-bg-card)",
                    color: "var(--color-text-main)",
                    fontSize: "13px",
                    fontWeight: 600,
                  }}
                >
                  {categories.map((cat) => (
                    <option key={cat} value={cat}>
                      {cat}
                    </option>
                  ))}
                </select>

                <button
                  type="button"
                  onClick={() => setShowPastEvents((prev) => !prev)}
                  className={
                    showPastEvents ? "ev-booking-hub-btn" : "ev-action-btn"
                  }
                  style={{ border: showPastEvents ? "none" : undefined }}
                >
                  {showPastEvents
                    ? `Hide Previous Events (${previousItems.length})`
                    : `Show Previous Events (${previousItems.length})`}
                </button>
              </div>
            </div>

            {/* Radar's Own Search Box (searches upcoming + previous radar events) */}
            <div
              style={{
                display: "flex",
                gap: "10px",
                flexWrap: "wrap",
                marginBottom: "20px",
                padding: "12px",
                borderRadius: "6px",
                backgroundColor: "var(--color-bg-subtle)",
                border: "1px solid var(--color-border)",
              }}
            >
              <input
                type="search"
                value={radarSearchQuery}
                onChange={(e) => setRadarSearchQuery(e.target.value)}
                placeholder="Radar Search: filter upcoming & previous events (e.g. Parliament, NSTA, CfD, Acorn, Wind)..."
                aria-label="Search Radar and previous events"
                style={{
                  flex: "1 1 280px",
                  padding: "8px 12px",
                  borderRadius: "var(--radius-sm)",
                  border: "1px solid var(--color-border-strong)",
                  backgroundColor: "var(--color-bg-card)",
                  fontSize: "13px",
                }}
              />
              {hasRadarQuery && (
                <button
                  type="button"
                  onClick={() => setRadarSearchQuery("")}
                  className="ev-action-btn"
                >
                  Clear Radar Search
                </button>
              )}
            </div>

            {/* All Radar Sections Broken Out in 2-3 Wide Responsive Grids */}
            <div
              style={{
                display: "flex",
                flexDirection: "column",
                gap: "24px",
              }}
            >
              {/* Today */}
              <div>
                <h2
                  style={{
                    fontSize: "15px",
                    fontWeight: 700,
                    margin: "0 0 10px",
                    display: "flex",
                    alignItems: "center",
                    gap: "8px",
                  }}
                >
                  <span>Today ({formatUkShortDate(todayIso)})</span>
                  <span className="ev-user-badge tabular-nums">
                    {todayItems.length}
                  </span>
                </h2>
                {todayItems.length === 0 ? (
                  <div
                    style={{
                      padding: "14px",
                      borderRadius: "6px",
                      border: "1px solid var(--color-border)",
                      fontSize: "13px",
                      color: "var(--color-text-subtle)",
                    }}
                  >
                    No radar events scheduled for today under the current filter.
                  </div>
                ) : (
                  <div className="ev-cards-grid">
                    {todayItems.map((item) => renderRadarCard(item))}
                  </div>
                )}
              </div>

              {/* Tomorrow */}
              <div>
                <h2
                  style={{
                    fontSize: "15px",
                    fontWeight: 700,
                    margin: "0 0 10px",
                    display: "flex",
                    alignItems: "center",
                    gap: "8px",
                  }}
                >
                  <span>Tomorrow ({formatUkShortDate(tomorrowIso)})</span>
                  <span className="ev-user-badge tabular-nums">
                    {tomorrowItems.length}
                  </span>
                </h2>
                {tomorrowItems.length === 0 ? (
                  <div
                    style={{
                      padding: "14px",
                      borderRadius: "6px",
                      border: "1px solid var(--color-border)",
                      fontSize: "13px",
                      color: "var(--color-text-subtle)",
                    }}
                  >
                    No radar events scheduled for tomorrow under the current
                    filter.
                  </div>
                ) : (
                  <div className="ev-cards-grid">
                    {tomorrowItems.map((item) => renderRadarCard(item))}
                  </div>
                )}
              </div>

              {/* Rest of This Week */}
              <div>
                <h2
                  style={{
                    fontSize: "15px",
                    fontWeight: 700,
                    margin: "0 0 10px",
                    display: "flex",
                    alignItems: "center",
                    gap: "8px",
                  }}
                >
                  <span>Rest of This Week</span>
                  <span className="ev-user-badge tabular-nums">
                    {restOfWeekItems.length}
                  </span>
                </h2>
                {restOfWeekItems.length === 0 ? (
                  <div
                    style={{
                      padding: "14px",
                      borderRadius: "6px",
                      border: "1px solid var(--color-border)",
                      fontSize: "13px",
                      color: "var(--color-text-subtle)",
                    }}
                  >
                    No additional events scheduled later this week.
                  </div>
                ) : (
                  <div className="ev-cards-grid">
                    {restOfWeekItems.map((item) => renderRadarCard(item))}
                  </div>
                )}
              </div>

              {/* Next Week */}
              <div>
                <h2
                  style={{
                    fontSize: "15px",
                    fontWeight: 700,
                    margin: "0 0 10px",
                    display: "flex",
                    alignItems: "center",
                    gap: "8px",
                  }}
                >
                  <span>Next Week</span>
                  <span className="ev-user-badge tabular-nums">
                    {nextWeekItems.length}
                  </span>
                </h2>
                {nextWeekItems.length === 0 ? (
                  <div
                    style={{
                      padding: "14px",
                      borderRadius: "6px",
                      border: "1px solid var(--color-border)",
                      fontSize: "13px",
                      color: "var(--color-text-subtle)",
                    }}
                  >
                    No events scheduled for next week under the current filter.
                  </div>
                ) : (
                  <div className="ev-cards-grid">
                    {nextWeekItems.map((item) => renderRadarCard(item))}
                  </div>
                )}
              </div>

              {/* Previous / Past Events (shown when toggled or when searching radar/previous events) */}
              {(showPastEvents || hasRadarQuery) && (
                <div>
                  <h2
                    style={{
                      fontSize: "15px",
                      fontWeight: 700,
                      margin: "0 0 10px",
                      display: "flex",
                      alignItems: "center",
                      gap: "8px",
                    }}
                  >
                    <span>Previous Events</span>
                    <span className="ev-user-badge tabular-nums">
                      {previousItems.length}
                    </span>
                  </h2>
                  {previousItems.length === 0 ? (
                    <div
                      style={{
                        padding: "14px",
                        borderRadius: "6px",
                        border: "1px solid var(--color-border)",
                        fontSize: "13px",
                        color: "var(--color-text-subtle)",
                      }}
                    >
                      No previous events match the current filter.
                    </div>
                  ) : (
                    <div className="ev-cards-grid">
                      {previousItems.map((item) =>
                        renderRadarCard(item, true)
                      )}
                    </div>
                  )}
                </div>
              )}
            </div>
          </section>

          {/* SECTION 2: ENERGYVOICE.COM WEBSITE SEARCH (Its own dedicated section & search bar) */}
          <section
            id="ev-website-search"
            aria-label="EnergyVoice.com Website Search"
            className="ev-section-panel"
          >
            <div style={{ marginBottom: "12px" }}>
              <h2 style={{ fontSize: "18px", fontWeight: 700, margin: 0 }}>
                EnergyVoice.com Search
              </h2>
              <p
                style={{
                  fontSize: "13px",
                  color: "var(--color-text-subtle)",
                  margin: "3px 0 0",
                }}
              >
                Dedicated search across published EnergyVoice.com articles and
                coverage.
              </p>
            </div>

            <form
              onSubmit={handleEvSearchSubmit}
              style={{
                display: "flex",
                gap: "10px",
                flexWrap: "wrap",
              }}
            >
              <input
                type="search"
                value={evSearchQuery}
                onChange={(e) => {
                  setEvSearchQuery(e.target.value);
                  if (!e.target.value.trim()) {
                    setEvHasSearched(false);
                    setEvSearchResults([]);
                  }
                }}
                placeholder="Search EnergyVoice.com articles (e.g. offshore wind, Equinor, Aberdeen, CCS)..."
                aria-label="Search EnergyVoice.com articles"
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
                disabled={evSearching}
                className="ev-booking-hub-btn"
                style={{
                  border: "none",
                  padding: "9px 18px",
                  cursor: evSearching ? "not-allowed" : "pointer",
                }}
              >
                {evSearching ? "Searching..." : "Search EnergyVoice.com"}
              </button>
            </form>

            {evSearchError && (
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
                {evSearchError}
              </div>
            )}

            {evHasSearched && !evSearching && (
              <div
                style={{
                  marginTop: "14px",
                  border: "1px solid var(--color-border)",
                  borderRadius: "6px",
                  overflow: "hidden",
                }}
              >
                {evSearchResults.length === 0 ? (
                  <div
                    style={{
                      padding: "14px 16px",
                      fontSize: "13px",
                      color: "var(--color-text-subtle)",
                    }}
                  >
                    No EnergyVoice.com articles returned for &ldquo;
                    {evSearchQuery.trim()}&rdquo;.
                  </div>
                ) : (
                  evSearchResults.map((res, idx) => (
                    <div
                      key={res.id || res.url || idx}
                      style={{
                        padding: "12px 16px",
                        borderBottom:
                          idx === evSearchResults.length - 1
                            ? "none"
                            : "1px solid var(--color-border)",
                        display: "flex",
                        justifyContent: "space-between",
                        alignItems: "center",
                        gap: "12px",
                        flexWrap: "wrap",
                      }}
                    >
                      <div>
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
                        {res.excerpt && (
                          <div
                            style={{
                              fontSize: "12px",
                              color: "var(--color-text-subtle)",
                              marginTop: "2px",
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
                        Open Article
                      </a>
                    </div>
                  ))
                )}
              </div>
            )}
          </section>

          {/* SECTION 3: LIVE COST & DATA (Admin Only) */}
          {isAdmin && (
            <section
              id="admin-telemetry"
              aria-label="Live Cost and Data"
              className="ev-section-panel"
            >
              <div
                style={{
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "center",
                  flexWrap: "wrap",
                  gap: "8px",
                  marginBottom: "12px",
                }}
              >
                <div>
                  <h2 style={{ fontSize: "18px", fontWeight: 700, margin: 0 }}>
                    Live Cost &amp; Data
                  </h2>
                  <p
                    style={{
                      fontSize: "12px",
                      color: "var(--color-text-subtle)",
                      margin: "2px 0 0",
                    }}
                  >
                    Admin telemetry overview for {user.name} ({user.role})
                  </p>
                </div>
                <span className="ev-user-badge">ADMIN ACCESS</span>
              </div>

              <div className="ev-cards-grid">
                <div
                  style={{
                    padding: "14px",
                    borderRadius: "6px",
                    backgroundColor: "var(--color-bg-subtle)",
                    border: "1px solid var(--color-border)",
                  }}
                >
                  <div
                    style={{
                      fontSize: "11px",
                      fontWeight: 700,
                      color: "var(--color-text-subtle)",
                      textTransform: "uppercase",
                    }}
                  >
                    Cloudflare Pages &amp; Workers
                  </div>
                  <div
                    className="tabular-nums"
                    style={{
                      fontSize: "18px",
                      fontWeight: 700,
                      marginTop: "4px",
                    }}
                  >
                    Edge Runtime Active
                  </div>
                  <div
                    style={{
                      fontSize: "12px",
                      color: "var(--color-text-subtle)",
                      marginTop: "4px",
                    }}
                  >
                    Shared session cookie (.evbooking.link) + WordPress/RSS
                    search proxy.
                  </div>
                </div>

                <div
                  style={{
                    padding: "14px",
                    borderRadius: "6px",
                    backgroundColor: "var(--color-bg-subtle)",
                    border: "1px solid var(--color-border)",
                  }}
                >
                  <div
                    style={{
                      fontSize: "11px",
                      fontWeight: 700,
                      color: "var(--color-text-subtle)",
                      textTransform: "uppercase",
                    }}
                  >
                    Radar &amp; Watch Activity
                  </div>
                  <div
                    className="tabular-nums"
                    style={{
                      fontSize: "18px",
                      fontWeight: 700,
                      marginTop: "4px",
                    }}
                  >
                    {radarItems.length} Events · {watchList.length} Watched
                  </div>
                  <div
                    style={{
                      fontSize: "12px",
                      color: "var(--color-text-subtle)",
                      marginTop: "4px",
                    }}
                  >
                    {activeAlerts.length} active alert item
                    {activeAlerts.length === 1 ? "" : "s"} currently flagged.
                  </div>
                </div>

                <div
                  style={{
                    padding: "14px",
                    borderRadius: "6px",
                    backgroundColor: "var(--color-bg-subtle)",
                    border: "1px solid var(--color-border)",
                  }}
                >
                  <div
                    style={{
                      fontSize: "11px",
                      fontWeight: 700,
                      color: "var(--color-text-subtle)",
                      textTransform: "uppercase",
                    }}
                  >
                    Search &amp; External Feeds
                  </div>
                  <div
                    style={{
                      fontSize: "18px",
                      fontWeight: 700,
                      marginTop: "4px",
                    }}
                  >
                    WP Search + RSS Fallback
                  </div>
                  <div
                    style={{
                      fontSize: "12px",
                      color: "var(--color-text-subtle)",
                      marginTop: "4px",
                    }}
                  >
                    Zero paid third-party scraping APIs required for article
                    lookup.
                  </div>
                </div>
              </div>
            </section>
          )}
        </main>
      )}
    </div>
  );
}
