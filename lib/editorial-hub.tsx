"use client";

import React, { useEffect, useState } from "react";

export type EditorialRole = "ADMIN" | "AV_STAFF" | "BOOKING" | "EDITORIAL";

export interface SessionUser {
  id: string;
  email: string;
  name: string;
  role: EditorialRole;
}

export interface SessionApiResponse {
  authenticated?: boolean;
  user?: SessionUser | null;
}

export type ParliamentFilterKey = "ALL" | "UK_PARL" | "SCOT_PARL" | "WELSH_PARL";

export interface RadarItem {
  id: string;
  title: string;
  source: string;
  region?: "UK" | "Scotland" | "Wales";
  parliament?: "UK_PARL" | "SCOT_PARL" | "WELSH_PARL" | "OTHER";
  category: string;
  dateIso: string; // YYYY-MM-DD
  timeLabel: string;
  summary: string;
  url: string;
  liveStreamUrl?: string;
  committeeOrBody?: string;
  location?: string;
  briefingNotes?: string[];
  alertLevel?: "HIGH" | "WATCH" | "NORMAL";
  alertNote?: string;
}

export interface ReportItem {
  id: string;
  title: string;
  source: string;
  region: "UK" | "Scotland" | "Wales";
  parliament: "UK_PARL" | "SCOT_PARL" | "WELSH_PARL" | "OTHER";
  category: string;
  publishedIso: string; // YYYY-MM-DD
  summary: string;
  url: string;
}

export interface WatchAssignment {
  id: string;
  itemId: string;
  itemTitle: string;
  itemDateIso: string;
  itemSource: string;
  itemUrl: string;
  userId: string;
  userName: string;
  userRole: string;
  subscribedAt: string;
  expiresOnDateIso: string;
}

export interface SearchResultItem {
  id: string;
  title: string;
  author?: string;
  excerpt: string;
  url: string;
  publishedAt?: string;
  publishedTs?: number;
}

export const WATCHLIST_STORAGE_KEY = "ev-editorial-shared-watchlist-v3";

// Live parliamentary items across UK Parliament, Scottish Parliament, and Welsh Parliament (Senedd Cymru)
export const INITIAL_RADAR_ITEMS: RadarItem[] = [
  {
    id: "scot-2026-12-15-am",
    title: "Economy, Tourism and Energy Committee — Grangemouth, Project Willow & Heat Networks",
    source: "Scottish Parliament",
    region: "Scotland",
    parliament: "SCOT_PARL",
    category: "Policy & Regulation",
    dateIso: "2026-12-15",
    timeLabel: "09:30 GMT",
    committeeOrBody: "Economy, Tourism and Energy Committee (Session 7)",
    location: "Scottish Parliament, Edinburgh",
    summary:
      "Committee scrutiny covering Grangemouth and Project Willow, Non-Domestic Rates, and pre-legislative approach for heat networks and buildings energy performance.",
    briefingNotes: [
      "Earlier today's session at 09:30 GMT — remains in Today's list and feeds recent session context.",
      "Tracks industrial transition at Grangemouth and heat network legislative scrutiny.",
    ],
    url: "https://www.parliament.scot/chamber-and-committees",
    liveStreamUrl: "https://www.scottishparliament.tv/",
  },
  {
    id: "uk-2026-12-15-pm",
    title: "Commons Energy & Grid Scrutiny — North Sea Offshore Wind & Transmission",
    source: "UK Parliament",
    region: "UK",
    parliament: "UK_PARL",
    category: "Offshore Wind",
    dateIso: "2026-12-15",
    timeLabel: "17:00 GMT",
    committeeOrBody: "UK Parliament / Energy Scrutiny",
    location: "Palace of Westminster, London",
    summary:
      "Westminster scrutiny on grid reinforcement timelines, offshore wind connection queues, and auction round readiness.",
    briefingNotes: [
      "Covers transmission buildout and offshore wind delivery.",
    ],
    url: "https://committees.parliament.uk",
    liveStreamUrl: "https://www.parliamentlive.tv/Commons",
  },
  {
    id: "uk-2026-12-16-gbe-neso",
    title: "Energy Security and Net Zero Committee — Work of GB Energy & NESO",
    source: "UK Parliament",
    region: "UK",
    parliament: "UK_PARL",
    category: "Grid & Power",
    dateIso: "2026-12-16",
    timeLabel: "09:15 GMT",
    committeeOrBody: "Energy Security and Net Zero Committee",
    location: "The Wilson Room, Portcullis House",
    summary:
      "Oral evidence with GB Energy leadership (09:15 GMT) followed by NESO leadership (10:45 GMT) on system operation, clean power, and energy security.",
    briefingNotes: [
      "Back-to-back morning evidence panels scrutinising GB Energy and NESO.",
    ],
    url: "https://committees.parliament.uk",
    liveStreamUrl: "https://www.parliamentlive.tv/Commons",
  },
  {
    id: "senedd-2026-12-16-eec",
    title: "Economy, Energy and Connectivity Committee — Welsh Grid & Energy Scrutiny",
    source: "Senedd Cymru / Welsh Parliament",
    region: "Wales",
    parliament: "WELSH_PARL",
    category: "Policy & Regulation",
    dateIso: "2026-12-16",
    timeLabel: "11:00 GMT",
    committeeOrBody: "Economy, Energy and Connectivity Committee",
    location: "Senedd, Cardiff Bay",
    summary:
      "Senedd committee session on energy policy, grid connections, and economic/connectivity priorities across Wales.",
    briefingNotes: [
      "Tracks Welsh energy infrastructure, grid connections, and committee evidence.",
    ],
    url: "https://senedd.wales/senedd-business/senedd-timetable/",
    liveStreamUrl: "https://senedd.wales/senedd-now/",
  },
  {
    id: "senedd-2026-12-21-celtic",
    title: "Senedd Business — Celtic Sea Floating Wind & Grid Readiness",
    source: "Senedd Cymru / Welsh Parliament",
    region: "Wales",
    parliament: "WELSH_PARL",
    category: "Offshore Wind",
    dateIso: "2026-12-21",
    timeLabel: "10:00 GMT",
    committeeOrBody: "Senedd Cymru",
    location: "Cardiff Bay",
    summary:
      "Senedd scrutiny on Celtic Sea floating wind development, port infrastructure, and grid connections.",
    url: "https://senedd.wales/senedd-business/",
    liveStreamUrl: "https://senedd.wales/senedd-now/",
  },
  {
    id: "uk-2027-01-12-session",
    title: "UK Parliament — New Year Energy Scrutiny & Bills Timetable",
    source: "UK Parliament",
    region: "UK",
    parliament: "UK_PARL",
    category: "Policy & Regulation",
    dateIso: "2027-01-12",
    timeLabel: "14:30 GMT",
    committeeOrBody: "UK Parliament",
    location: "Westminster, London",
    summary:
      "Opening 2027 parliamentary business covering energy inquiries, legislation, and written/oral questions.",
    url: "https://www.parliament.uk",
    liveStreamUrl: "https://www.parliamentlive.tv/Commons",
  },
  {
    id: "senedd-2026-12-09-past",
    title: "Senedd Committee Evidence Session — Draft Budget & Energy Priorities",
    source: "Senedd Cymru / Welsh Parliament",
    region: "Wales",
    parliament: "WELSH_PARL",
    category: "Policy & Regulation",
    dateIso: "2026-12-09",
    timeLabel: "09:45 GMT",
    committeeOrBody: "Senedd Cymru Committee",
    location: "Cardiff Bay",
    summary:
      "Previous Welsh Parliament committee evidence session reviewing budget allocations and energy/connectivity policy.",
    url: "https://opensenedd.com/record/16453",
    liveStreamUrl: "https://senedd.wales/senedd-now/",
  },
  {
    id: "scot-2026-12-01-past",
    title: "Economy, Tourism and Energy Committee — Grangemouth & Project Willow Evidence",
    source: "Scottish Parliament",
    region: "Scotland",
    parliament: "SCOT_PARL",
    category: "Hydrogen & CCS",
    dateIso: "2026-12-01",
    timeLabel: "09:30 GMT",
    committeeOrBody: "Economy, Tourism and Energy Committee",
    location: "Scottish Parliament, Edinburgh",
    summary:
      "Previous Scottish Parliament evidence session on Grangemouth industrial transition and Project Willow.",
    url: "https://www.parliament.scot/chamber-and-committees",
    liveStreamUrl: "https://www.scottishparliament.tv/",
  },
  {
    id: "uk-2026-12-04-jackdaw",
    title: "UK Parliament Energy Security & Net Zero Committee — Jackdaw & North Sea Gas",
    source: "UK Parliament",
    region: "UK",
    parliament: "UK_PARL",
    category: "Oil & Gas",
    dateIso: "2026-12-04",
    timeLabel: "14:30 GMT",
    committeeOrBody: "Energy Security and Net Zero Committee",
    location: "House of Commons, London",
    summary:
      "Previous Westminster committee oral evidence examining the Jackdaw gas field, environmental assessments, UKCS licensing, and North Sea gas security.",
    url: "https://committees.parliament.uk",
    liveStreamUrl: "https://www.parliamentlive.tv/Commons",
  },
];

// Published reports from UK Parliament, Scottish Parliament, and Welsh Parliament (Senedd)
export const INITIAL_REPORT_ITEMS: ReportItem[] = [
  {
    id: "rep-uk-esnz-fair-system",
    title: "Delivering a Fair and Efficient Energy System — Inquiry Launch & Papers",
    source: "UK Parliament",
    region: "UK",
    parliament: "UK_PARL",
    category: "Policy & Regulation",
    publishedIso: "2026-12-11",
    summary:
      "Energy Security and Net Zero Committee inquiry terms of reference and call for evidence on energy system fairness and efficiency.",
    url: "https://committees.parliament.uk",
  },
  {
    id: "rep-scot-nzetc-climate-plan",
    title: "Net Zero, Energy and Transport Committee — Draft Climate Change Plan Scrutiny",
    source: "Scottish Parliament",
    region: "Scotland",
    parliament: "SCOT_PARL",
    category: "Grid & Power",
    publishedIso: "2026-12-08",
    summary:
      "Scottish Parliament committee scrutiny and evidence on emissions pathways, energy supply, and net-zero delivery.",
    url: "https://www.parliament.scot/chamber-and-committees",
  },
  {
    id: "rep-senedd-business-report",
    title: "Senedd Business & Committee Scrutiny Update",
    source: "Senedd Cymru / Welsh Parliament",
    region: "Wales",
    parliament: "WELSH_PARL",
    category: "Policy & Regulation",
    publishedIso: "2026-12-05",
    summary:
      "Welsh Parliament business and committee records covering energy, grid connections, and regional infrastructure.",
    url: "https://senedd.wales/senedd-business/",
  },
];

export const ENERGY_PARLIAMENT_KEYWORDS = [
  "energy",
  "grid",
  "wind",
  "offshore",
  "hydrogen",
  "carbon",
  "ccs",
  "ccus",
  "net zero",
  "decarbonisation",
  "decarbonization",
  "north sea",
  "ukcs",
  "oil",
  "gas",
  "nuclear",
  "interconnector",
  "interconnectors",
  "heat network",
  "heat networks",
  "ofgem",
  "neso",
  "nsta",
  "desnz",
  "gb energy",
  "grangemouth",
  "celtic sea",
  "scotwind",
  "intog",
  "cfd",
  "allocation round",
  "ar7",
  "ar8",
  "floating wind",
  "crown estate",
  "subsea",
  "cables",
  "ports",
  "harbour",
  "decommissioning",
  "licensing",
  "opred",
  "oeuk",
  "jackdaw",
  "rosebank",
  "windfall",
  "epl",
  "energy profits levy",
  "drilling",
  "rigs",
  "wells",
  "transmission",
  "ssen",
  "national grid",
  "battery",
  "bess",
  "curtailment",
  "zonal",
  "locational",
  "pumped hydro",
  "acorn",
  "hynet",
  "viking",
  "east coast cluster",
  "industrial strategy",
  "electrification",
  "smr",
  "sizewell",
  "welsh public energy",
  "draft budget",
  "just transition",
];

export function matchesEnergyCriteria(text: string): boolean {
  const hay = text.toLowerCase();
  return ENERGY_PARLIAMENT_KEYWORDS.some((kw) => hay.includes(kw));
}

export function normalizeUrlForDedup(rawUrl: string): string {
  return rawUrl
    .trim()
    .toLowerCase()
    .replace(/^https?:\/\//, "")
    .replace(/\/+$/, "");
}

export function deduplicateRadarAndReports(
  radar: RadarItem[],
  reports: ReportItem[]
): { radar: RadarItem[]; reports: ReportItem[] } {
  const seenRadarIds = new Set<string>();
  const uniqueRadar: RadarItem[] = [];
  for (const item of radar) {
    const idKey = item.id.trim().toLowerCase();
    if (!seenRadarIds.has(idKey)) {
      seenRadarIds.add(idKey);
      uniqueRadar.push(item);
    }
  }

  const seenReportKeys = new Set<string>();
  const uniqueReports: ReportItem[] = [];
  for (const rep of reports) {
    const key = `${rep.id}::${normalizeUrlForDedup(rep.url)}`;
    if (!seenReportKeys.has(key)) {
      seenReportKeys.add(key);
      uniqueReports.push(rep);
    }
  }

  return { radar: uniqueRadar, reports: uniqueReports };
}

export function resolveReviewSourceUrl(item: {
  liveStreamUrl?: string;
  url?: string;
}): string {
  const candidate = (item.liveStreamUrl || item.url || "").trim();
  if (!candidate) return "https://www.energyvoice.com";
  return /^https?:\/\//i.test(candidate) ? candidate : `https://${candidate}`;
}

export function getParliamentBucket(item: {
  parliament?: "UK_PARL" | "SCOT_PARL" | "WELSH_PARL" | "OTHER";
  source: string;
  title: string;
  region?: string;
}): "UK_PARL" | "SCOT_PARL" | "WELSH_PARL" | "OTHER" {
  if (item.parliament) return item.parliament;
  const hay = `${item.source} ${item.title} ${item.region || ""}`.toLowerCase();
  if (hay.includes("senedd") || hay.includes("welsh") || hay.includes("wales")) {
    return "WELSH_PARL";
  }
  if (
    hay.includes("scottish parliament") ||
    hay.includes("holyrood") ||
    hay.includes("scotland")
  ) {
    return "SCOT_PARL";
  }
  if (
    hay.includes("uk parliament") ||
    hay.includes("westminster") ||
    hay.includes("commons") ||
    hay.includes("lords")
  ) {
    return "UK_PARL";
  }
  return "OTHER";
}

export function getUkTodayIsoDate(now: Date = new Date()): string {
  const formatter = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Europe/London",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  });
  return formatter.format(now);
}

export function addDaysToIsoDate(isoDate: string, days: number): string {
  const [y, m, d] = isoDate.split("-").map((n) => parseInt(n, 10));
  const utcDate = new Date(Date.UTC(y, (m || 1) - 1, (d || 1) + days));
  return utcDate.toISOString().slice(0, 10);
}

export function formatUkShortDate(isoDate: string): string {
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

export function getEndOfMonthIso(isoDate: string): string {
  const [y, m] = isoDate.split("-").map((n) => parseInt(n, 10));
  const lastDayUtc = new Date(Date.UTC(y, m, 0));
  return lastDayUtc.toISOString().slice(0, 10);
}

export function getNextMonthRangeIso(isoDate: string): {
  startIso: string;
  endIso: string;
  label: string;
} {
  const [y, m] = isoDate.split("-").map((n) => parseInt(n, 10));
  const startUtc = new Date(Date.UTC(y, m, 1));
  const endUtc = new Date(Date.UTC(y, m + 1, 0));
  const label = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Europe/London",
    month: "long",
    year: "numeric",
  }).format(startUtc);
  return {
    startIso: startUtc.toISOString().slice(0, 10),
    endIso: endUtc.toISOString().slice(0, 10),
    label,
  };
}

export function getWeekEndIsoUk(todayIso: string): string {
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
  return sundayThisWeek.toISOString().slice(0, 10);
}

export function formatMonthYearUk(yearMonth: string): string {
  const [y, m] = yearMonth.split("-").map((n) => parseInt(n, 10));
  if (!y || !m) return yearMonth;
  const dt = new Date(Date.UTC(y, m - 1, 1));
  return new Intl.DateTimeFormat("en-GB", {
    timeZone: "Europe/London",
    month: "long",
    year: "numeric",
  }).format(dt);
}

export function getGridClassForCount(count: number, maxCols: 2 | 3 = 3): string {
  if (count <= 2) return "ev-cards-grid-2";
  return maxCols === 2 ? "ev-cards-grid-2" : "ev-cards-grid-3";
}

export async function triggerBrowserNotification(title: string, body: string) {
  if (typeof window === "undefined" || !("Notification" in window)) {
    return;
  }
  try {
    if (Notification.permission === "default") {
      await Notification.requestPermission();
    }
    if (Notification.permission === "granted") {
      new Notification(title, { body });
    }
  } catch {
    // Ignore notification errors in restricted browsers
  }
}

export function useEditorialSession() {
  const [user, setUser] = useState<SessionUser | null>(null);
  const [authChecked, setAuthChecked] = useState(false);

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

  const isAdmin = String(user?.role || "").toUpperCase() === "ADMIN";
  return { user, authChecked, isAdmin };
}

interface HubNavBarProps {
  user: SessionUser | null;
  activePage: "radar" | "reports" | "search" | "cost";
  watchCount?: number;
}

export function HubNavBar({
  user,
  activePage,
  watchCount = 0,
}: HubNavBarProps) {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const isAdmin = String(user?.role || "").toUpperCase() === "ADMIN";

  return (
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
                href="/"
                className={`ev-nav-btn ${
                  activePage === "radar" ? "ev-nav-btn-active" : ""
                }`}
              >
                Editorial Radar{watchCount > 0 ? ` (${watchCount})` : ""}
              </a>
              <a
                href="/reports"
                className={`ev-nav-btn ${
                  activePage === "reports" ? "ev-nav-btn-active" : ""
                }`}
              >
                Latest Reports
              </a>
              <a
                href="/search"
                className={`ev-nav-btn ${
                  activePage === "search" ? "ev-nav-btn-active" : ""
                }`}
              >
                Search
              </a>
              {isAdmin && (
                <>
                  <a
                    href="/cost-and-data"
                    className={`ev-nav-btn ${
                      activePage === "cost" ? "ev-nav-btn-active" : ""
                    }`}
                  >
                    Live Cost &amp; Data
                  </a>
                  <a
                    href="https://evbooking.link/users"
                    className="ev-nav-btn"
                  >
                    Manage Users
                  </a>
                </>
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
              href="/"
              onClick={() => setMobileMenuOpen(false)}
              className={`ev-mobile-nav-btn ${
                activePage === "radar" ? "ev-mobile-nav-btn-active" : ""
              }`}
            >
              Editorial Radar{watchCount > 0 ? ` (${watchCount})` : ""}
            </a>
            <a
              href="/reports"
              onClick={() => setMobileMenuOpen(false)}
              className={`ev-mobile-nav-btn ${
                activePage === "reports" ? "ev-mobile-nav-btn-active" : ""
              }`}
            >
              Latest Reports
            </a>
            <a
              href="/search"
              onClick={() => setMobileMenuOpen(false)}
              className={`ev-mobile-nav-btn ${
                activePage === "search" ? "ev-mobile-nav-btn-active" : ""
              }`}
            >
              Search
            </a>
            {isAdmin && (
              <>
                <a
                  href="/cost-and-data"
                  onClick={() => setMobileMenuOpen(false)}
                  className={`ev-mobile-nav-btn ${
                    activePage === "cost" ? "ev-mobile-nav-btn-active" : ""
                  }`}
                >
                  Live Cost &amp; Data
                </a>
                <a
                  href="https://evbooking.link/users"
                  onClick={() => setMobileMenuOpen(false)}
                  className="ev-mobile-nav-btn"
                >
                  Manage Users
                </a>
              </>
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
  );
}


export function scoreRadarItemAgainstTerms(
  item: RadarItem,
  rawQuery: string,
  expandedTerms: string[] = []
): number {
  const q = rawQuery.trim().toLowerCase();
  const terms = Array.from(
    new Set([
      ...(q ? q.split(/\s+/).filter((t) => t.length >= 2) : []),
      ...expandedTerms.map((t) => t.toLowerCase().trim()).filter(Boolean),
    ])
  );

  if (!q && terms.length === 0) return 1;

  const hay = `${item.title} ${item.summary} ${item.source} ${
    item.category
  } ${item.committeeOrBody || ""} ${item.location || ""} ${
    (item.briefingNotes || []).join(" ")
  } ${item.dateIso}`.toLowerCase();

  let score = 0;
  if (q && hay.includes(q)) score += 10;
  for (const term of terms) {
    if (hay.includes(term)) score += 3;
  }
  return score;
}
