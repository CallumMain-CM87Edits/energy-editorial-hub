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
  /** Cleared automatically once the UK calendar day passes itemDateIso */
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

export function resolveReviewSourceUrl(item: RadarItem): string {
  const candidate = (item.liveStreamUrl || item.url || "").trim();
  if (!candidate) return "https://www.energyvoice.com";
  return /^https?:\/\//i.test(candidate) ? candidate : `https://${candidate}`;
}

export function getParliamentBucket(
  item: RadarItem
): "UK_PARL" | "SCOT_PARL" | "WELSH_PARL" | "OTHER" {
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

export const INITIAL_RADAR_ITEMS: RadarItem[] = [
  {
    id: "rad-1",
    title: "North Sea Offshore Wind Leasing & Grid Connection Update",
    source: "UK Parliament / DESNZ",
    region: "UK",
    parliament: "UK_PARL",
    category: "Offshore Wind",
    dateIso: "2026-12-15",
    timeLabel: "17:00 GMT",
    committeeOrBody: "House of Commons / DESNZ",
    location: "Palace of Westminster, London",
    summary:
      "Committee session reviewing grid reinforcement timelines, transmission charges, and auction round readiness.",
    briefingNotes: [
      "Focus on offshore transmission network reinforcement (OTNR) and connection queues.",
      "Watch for commentary on upcoming auction round timetable and supply chain bottlenecks.",
    ],
    url: "https://committees.parliament.uk",
    liveStreamUrl: "https://www.parliamentlive.tv/Commons",
  },
  {
    id: "rad-2",
    title: "Ofgem Winter System Operability & Interconnector Briefing",
    source: "Ofgem / NESO",
    region: "UK",
    parliament: "OTHER",
    category: "Grid & Power",
    dateIso: "2026-12-15",
    timeLabel: "18:30 GMT",
    committeeOrBody: "National Energy System Operator & Ofgem",
    location: "GB Electricity Control / Briefing",
    summary:
      "Technical margin outlook across GB wind generation and North Sea interconnectors.",
    briefingNotes: [
      "Reviews winter peak generation margins, wind output variability, and interconnector imports.",
    ],
    url: "https://www.ofgem.gov.uk",
  },
  {
    id: "rad-3",
    title: "Scottish Parliament Net Zero & Energy Committee Evidence",
    source: "Scottish Parliament",
    region: "Scotland",
    parliament: "SCOT_PARL",
    category: "Policy & Regulation",
    dateIso: "2026-12-16",
    timeLabel: "09:30 GMT",
    committeeOrBody: "Net Zero, Energy and Transport Committee",
    location: "Edinburgh (Holyrood)",
    summary:
      "Witness testimony on industrial decarbonisation, Acorn CCS, and Aberdeen/NE Scotland supply chain skills.",
    briefingNotes: [
      "Tracks Scottish carbon capture deployment, grid investment in the North East, and skills pipeline.",
    ],
    url: "https://www.parliament.scot",
    liveStreamUrl: "https://www.scottishparliament.tv/",
  },
  {
    id: "rad-4",
    title: "Senedd Economy, Energy and Connectivity Committee Session",
    source: "Senedd Cymru / Welsh Parliament",
    region: "Wales",
    parliament: "WELSH_PARL",
    category: "Policy & Regulation",
    dateIso: "2026-12-16",
    timeLabel: "11:00 GMT",
    committeeOrBody: "Economy, Energy and Connectivity Committee",
    location: "Cardiff Bay (Senedd)",
    summary:
      "Welsh Parliament scrutiny on grid connections, onshore/offshore wind delivery, and Welsh public energy ambitions.",
    briefingNotes: [
      "Covers Welsh grid constraints, Celtic Sea/onshore wind delivery, and devolved energy policy.",
    ],
    url: "https://senedd.wales/senedd-business/senedd-timetable/",
    liveStreamUrl: "https://senedd.wales/senedd-now/",
  },
  {
    id: "rad-5",
    title: "Floating Wind Supply Chain & Port Infrastructure Briefing",
    source: "Crown Estate Scotland",
    region: "Scotland",
    parliament: "SCOT_PARL",
    category: "Supply Chain",
    dateIso: "2026-12-18",
    timeLabel: "11:00 GMT",
    committeeOrBody: "Crown Estate Scotland / Scottish Ports",
    location: "Scotland",
    summary:
      "Harbour investment updates across Scottish and UK east coast fabrication yards.",
    briefingNotes: [
      "Examines port quay upgrades, marshalling capacity, and domestic fabrication content.",
    ],
    url: "https://www.crownestatescotland.com",
  },
  {
    id: "rad-6",
    title: "Celtic Sea Floating Wind & Welsh Ports Grid Readiness",
    source: "Senedd Cymru / Celtic Sea Cluster",
    region: "Wales",
    parliament: "WELSH_PARL",
    category: "Offshore Wind",
    dateIso: "2026-12-21",
    timeLabel: "10:00 GMT",
    committeeOrBody: "Senedd Cymru / Celtic Sea Stakeholders",
    location: "South Wales / Celtic Sea",
    summary:
      "Review of South Wales port upgrades, Celtic Sea leasing milestones, and regional transmission links.",
    briefingNotes: [
      "Focuses on port readiness and grid reinforcement needed for Celtic Sea floating wind.",
    ],
    url: "https://senedd.wales/senedd-business/",
    liveStreamUrl: "https://senedd.wales/senedd-now/",
  },
  {
    id: "rad-7",
    title: "Contracts for Difference (CfD) Allocation Round Parameter Notice",
    source: "DESNZ / UK Parliament",
    region: "UK",
    parliament: "UK_PARL",
    category: "Offshore Wind",
    dateIso: "2026-12-28",
    timeLabel: "12:00 GMT",
    committeeOrBody: "Department for Energy Security and Net Zero",
    location: "UK",
    summary:
      "Administrative strike price and budget guidance ahead of the next renewable auction window.",
    briefingNotes: [
      "Key reference for offshore wind strike prices, budgets, and auction eligibility rules.",
    ],
    url: "https://www.gov.uk/government/organisations/department-for-energy-security-and-net-zero",
    liveStreamUrl: "https://www.parliamentlive.tv/Commons",
  },
  {
    id: "rad-8",
    title: "January 2027 Senedd & Westminster Energy Scrutiny Kickoff",
    source: "Senedd Cymru / Welsh Parliament",
    region: "Wales",
    parliament: "WELSH_PARL",
    category: "Grid & Power",
    dateIso: "2027-01-12",
    timeLabel: "09:45 GMT",
    committeeOrBody: "Senedd Cymru / UK Parliament",
    location: "Cardiff & London",
    summary:
      "Opening 2027 committee and plenary timetable across energy networks, decarbonisation, and industrial policy.",
    briefingNotes: [
      "Sets out early 2027 inquiry dates and ministerial appearances.",
    ],
    url: "https://senedd.wales/senedd-business/senedd-timetable/weekly-timetable/",
    liveStreamUrl: "https://senedd.wales/senedd-now/",
  },
  {
    id: "rad-9",
    title: "February 2027 North Sea & Hydrogen Policy Round",
    source: "Industry & Policy Desk",
    region: "UK",
    parliament: "OTHER",
    category: "Hydrogen & CCS",
    dateIso: "2027-02-10",
    timeLabel: "10:30 GMT",
    committeeOrBody: "North Sea & Hydrogen Desk",
    location: "UK / North Sea",
    summary:
      "Early Q1 2027 policy checkpoints covering hydrogen transport corridors and carbon capture milestones.",
    briefingNotes: [
      "Tracks cluster development updates and regulatory milestones in Q1 2027.",
    ],
    url: "https://www.energyvoice.com",
  },
  {
    id: "rad-past-1",
    title: "Senedd Climate Change & Energy Committee Evidence (Dec 2026)",
    source: "Senedd Cymru / Welsh Parliament",
    region: "Wales",
    parliament: "WELSH_PARL",
    category: "Policy & Regulation",
    dateIso: "2026-12-09",
    timeLabel: "09:45 GMT",
    committeeOrBody: "Senedd Cymru Committee",
    location: "Cardiff Bay",
    summary:
      "Previous Welsh Parliament evidence session on Draft Budget 2027-28 and energy/connectivity priorities.",
    briefingNotes: [
      "Archived session reviewing Welsh budget allocations and energy/transport scrutiny.",
    ],
    url: "https://opensenedd.com/record/16453",
    liveStreamUrl: "https://senedd.wales/senedd-now/",
  },
  {
    id: "rad-past-2",
    title: "Scottish Parliament Net Zero Committee Grid Connection Session",
    source: "Scottish Parliament",
    region: "Scotland",
    parliament: "SCOT_PARL",
    category: "Grid & Power",
    dateIso: "2026-12-07",
    timeLabel: "10:00 GMT",
    committeeOrBody: "Scottish Parliament Net Zero Committee",
    location: "Edinburgh",
    summary:
      "Previous Holyrood committee evidence on north-of-Scotland transmission upgrades and connection queues.",
    briefingNotes: [
      "Covered transmission network expansion and connection delays across Scotland.",
    ],
    url: "https://www.parliament.scot",
    liveStreamUrl: "https://www.scottishparliament.tv/",
  },
  {
    id: "rad-past-3",
    title: "UK Parliament Energy Security & Net Zero Committee — Jackdaw & North Sea Gas Inquiry",
    source: "UK Parliament",
    region: "UK",
    parliament: "UK_PARL",
    category: "Oil & Gas",
    dateIso: "2026-12-04",
    timeLabel: "14:30 GMT",
    committeeOrBody: "Energy Security and Net Zero Committee",
    location: "House of Commons, London",
    summary:
      "Previous Westminster committee oral evidence examining the Jackdaw gas field, environmental assessments, UKCS licensing, and energy security.",
    briefingNotes: [
      "Includes scrutiny around the Jackdaw North Sea gas development, emissions/climate assessments, and offshore licensing.",
    ],
    url: "https://committees.parliament.uk",
    liveStreamUrl: "https://www.parliamentlive.tv/Commons",
  },
  {
    id: "rad-past-4",
    title: "UK Parliament Briefing: Jackdaw Gas Field & Offshore Emissions Scrutiny",
    source: "UK Parliament / DESNZ & OPRED",
    region: "UK",
    parliament: "UK_PARL",
    category: "Oil & Gas",
    dateIso: "2026-11-26",
    timeLabel: "10:15 GMT",
    committeeOrBody: "House of Commons Library / Offshore Scrutiny",
    location: "Westminster, London",
    summary:
      "Previous parliamentary briefing covering Jackdaw gas field status, scope 3 emissions context, and North Sea gas supply.",
    briefingNotes: [
      "Useful background reference when reporting on Jackdaw or UK North Sea gas approvals.",
    ],
    url: "https://www.parliament.uk",
  },
];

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
  activePage: "radar" | "search" | "cost";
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
