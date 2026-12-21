"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";

export interface EditorialUser {
  id?: string;
  name?: string;
  email?: string;
  role?: string;
}

export interface RadarEventItem {
  id: string;
  title: string;
  source: string;
  region?: string;
  parliament?: string;
  category?: string;
  dateIso: string;
  timeLabel?: string;
  summary: string;
  url: string;
  liveStreamUrl?: string;
  committeeOrBody?: string;
  location?: string;
  eventType?: string;
  isHighAlert?: boolean;
}

export interface EvArticleSearchItem {
  url: string;
  title: string;
  publishedIso: string;
  publishedAt?: string | null;
  excerpt: string;
  category?: string;
  source?: string;
  authorName?: string | null;
  thumbnailUrl?: string | null;
}

export interface ArchiveResultItem {
  id: string;
  title: string;
  source: string;
  kind: "radar" | "report";
  category?: string;
  publishedIso: string;
  summary: string;
  url: string;
  docType?: string;
}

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

export const INITIAL_RADAR_ITEMS: RadarEventItem[] = [];
export const INITIAL_REPORT_ITEMS: PolicyReportItem[] = [];

export const BEAT_CATEGORIES = [
  "All",
  "Oil & Gas",
  "Offshore Wind & Renewables",
  "Hydrogen & CCUS",
  "Grid & Power",
  "Nuclear",
  "Policy & Regulation",
] as const;

export const SELECTABLE_BEAT_CATEGORIES = [
  "Oil & Gas",
  "Offshore Wind & Renewables",
  "Hydrogen & CCUS",
  "Grid & Power",
  "Nuclear",
  "Policy & Regulation",
] as const;

export type BeatCategory = (typeof BEAT_CATEGORIES)[number];

export const BEAT_PILL_CLASS: Record<string, string> = {
  "Oil & Gas": "ev-pill ev-pill--oil-gas",
  "Offshore Wind & Renewables": "ev-pill ev-pill--renewables",
  "Hydrogen & CCUS": "ev-pill ev-pill--hydrogen-ccus",
  "Grid & Power": "ev-pill ev-pill--grid-power",
  Nuclear: "ev-pill ev-pill--nuclear",
  "Policy & Regulation": "ev-pill ev-pill--policy",
};

export function getBeatPillClass(category?: string): string {
  return BEAT_PILL_CLASS[category || "Policy & Regulation"] || "ev-pill ev-pill--policy";
}

const ENERGY_CRITERIA_TERMS = [
  "energy",
  "gb energy",
  "great british energy",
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
  "ofgem",
  "neso",
  "nsta",
  "desnz",
  "opred",
  "cambo",
  "grangemouth",
  "scotwind",
  "cfd",
  "epl",
  "smr",
  "fmq",
  "pmq",
];

export function matchesEnergyCriteria(text: string): boolean {
  const hay = String(text || "").toLowerCase();
  if (
    /policing|police scotland|scottish police|chief constable|constable|primodos|windsor framework|gulf of mexico|low-energy computing|public notices?|heat pumps?|price cap|energy bills?|smart meters?|fuel poverty|warm home/i.test(
      hay
    )
  ) {
    return false;
  }
  return ENERGY_CRITERIA_TERMS.some((kw) => hay.includes(kw));
}

export function normalizeUserRole(user: EditorialUser | null | undefined): string {
  return String(user?.role || "").trim().toUpperCase();
}

export function isAdminRole(user: EditorialUser | null | undefined): boolean {
  return normalizeUserRole(user) === "ADMIN";
}

export function getUserStorageKey(user: EditorialUser | null | undefined): string {
  const raw = user?.id || user?.email || user?.name || "guest";
  return String(raw).trim().toLowerCase().replace(/[^a-z0-9@._-]+/g, "_");
}

export function getLondonTodayIso(): string {
  try {
    const parts = new Intl.DateTimeFormat("en-CA", {
      timeZone: "Europe/London",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).formatToParts(new Date());
    const year = parts.find((p) => p.type === "year")?.value || "2026";
    const month = parts.find((p) => p.type === "month")?.value || "12";
    const day = parts.find((p) => p.type === "day")?.value || "21";
    return `${year}-${month}-${day}`;
  } catch {
    return new Date().toISOString().slice(0, 10);
  }
}

export function addDaysIso(baseIso: string, deltaDays: number): string {
  const dt = new Date(`${baseIso}T12:00:00Z`);
  if (Number.isNaN(dt.getTime())) return baseIso;
  dt.setUTCDate(dt.getUTCDate() + deltaDays);
  return dt.toISOString().slice(0, 10);
}

export function formatReadableDate(iso: string): string {
  if (!iso) return "";
  const dt = new Date(`${iso.slice(0, 10)}T12:00:00Z`);
  if (Number.isNaN(dt.getTime())) return iso;
  return new Intl.DateTimeFormat("en-GB", {
    timeZone: "Europe/London",
    weekday: "short",
    day: "numeric",
    month: "short",
  }).format(dt);
}

export function formatReportMonthDay(iso: string): string {
  if (!iso) return "";
  const clean = iso.slice(0, 10);
  const dt = new Date(`${clean}T12:00:00Z`);
  if (Number.isNaN(dt.getTime())) return iso;
  const currentYear = getLondonTodayIso().slice(0, 4);
  const itemYear = clean.slice(0, 4);
  return new Intl.DateTimeFormat("en-US", {
    timeZone: "Europe/London",
    month: "long",
    day: "numeric",
    ...(itemYear !== currentYear ? { year: "numeric" } : {}),
  }).format(dt);
}

export function formatArticlePublishedLabel(
  publishedAt?: string | null,
  publishedIso?: string | null
): string {
  const raw = String(publishedAt || "").trim();
  if (raw && /T\d{2}:\d{2}/.test(raw)) {
    const dt = new Date(raw);
    if (!Number.isNaN(dt.getTime())) {
      const dateLabel = formatReportMonthDay(raw.slice(0, 10));
      const timeLabel = new Intl.DateTimeFormat("en-GB", {
        timeZone: "Europe/London",
        hour: "2-digit",
        minute: "2-digit",
      }).format(dt);
      return `${dateLabel} · ${timeLabel} GMT`;
    }
  }
  return formatReportMonthDay(publishedIso || raw || "");
}

export function deduplicateRadarAndReports(
  radar: RadarEventItem[],
  reports: PolicyReportItem[]
): { radar: RadarEventItem[]; reports: PolicyReportItem[] } {
  const radarKeys = new Set<string>();
  const dedupedRadar: RadarEventItem[] = [];
  for (const item of radar) {
    const normUrl = String(item.url || "").trim().toLowerCase().replace(/\/+$/, "");
    const key = `${normUrl}::${String(item.title || "").trim().toLowerCase()}`;
    if (radarKeys.has(key)) continue;
    radarKeys.add(key);
    dedupedRadar.push(item);
  }

  const reportKeys = new Set<string>();
  const dedupedReports: PolicyReportItem[] = [];
  for (const rep of reports) {
    const normUrl = String(rep.url || "").trim().toLowerCase().replace(/\/+$/, "");
    if (
      normUrl &&
      radarKeys.has(`${normUrl}::${String(rep.title || "").trim().toLowerCase()}`)
    ) {
      continue;
    }
    const key = normUrl || `${rep.id}::${String(rep.title || "").trim().toLowerCase()}`;
    if (reportKeys.has(key)) continue;
    reportKeys.add(key);
    dedupedReports.push(rep);
  }

  return { radar: dedupedRadar, reports: dedupedReports };
}

export function useEditorialSession() {
  const [user, setUser] = useState<EditorialUser | null>(null);
  const [authChecked, setAuthChecked] = useState<boolean>(false);

  useEffect(() => {
    let active = true;
    async function checkSession() {
      try {
        const res = await fetch("/api/auth/session", {
          credentials: "include",
          cache: "no-store",
        });
        if (!res.ok) {
          if (active) {
            setUser(null);
            setAuthChecked(true);
          }
          return;
        }
        const data = await res.json();
        const resolvedUser = data?.user || (data?.email || data?.role ? data : null);
        if (active) {
          setUser(resolvedUser);
          setAuthChecked(true);
        }
      } catch {
        if (active) {
          setUser(null);
          setAuthChecked(true);
        }
      }
    }
    checkSession();
    return () => {
      active = false;
    };
  }, []);

  return { user, authChecked };
}

export function EditorialHeader({ user }: { user: EditorialUser | null }) {
  const pathname = usePathname();
  const [mobileMenuOpen, setMobileMenuOpen] = useState<boolean>(false);
  const roleLabel = normalizeUserRole(user);
  const showAdmin = isAdminRole(user);

  const navItems = [
    { href: "/", label: "Editorial Radar" },
    { href: "/reports", label: "Latest Reports" },
    { href: "/search", label: "Archive Search" },
    ...(showAdmin ? [{ href: "/cost-and-data", label: "Live Cost & Data" }] : []),
  ];

  return (
    <header className="ev-header">
      <div className="ev-header-inner">
        <Link href="/" className="ev-brand-link">
          <img
            src="https://evbooking.link/brand-logo.svg"
            alt="Energy Voice"
            className="ev-brand-logo"
          />
          <span className="ev-brand-title">Editorial Hub</span>
        </Link>

        <div className="ev-desktop-area">
          <nav className="ev-desktop-nav" aria-label="Primary navigation">
            {navItems.map((item) => {
              const isActive = pathname === item.href;
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className={`ev-nav-btn ${isActive ? "ev-nav-btn-active" : ""}`}
                >
                  {item.label}
                </Link>
              );
            })}
            <a
              href="https://evbooking.link"
              className="ev-booking-hub-btn"
              target="_blank"
              rel="noopener noreferrer"
            >
              Video Booking Hub
            </a>
          </nav>

          <div className="ev-utility-group">
            {roleLabel && <span className="ev-user-badge">{roleLabel}</span>}
            <a href="https://evbooking.link/login" className="ev-action-btn">
              {user ? "Switch Account" : "Sign In"}
            </a>
          </div>
        </div>

        <div className="ev-mobile-controls">
          {roleLabel && <span className="ev-user-badge">{roleLabel}</span>}
          <button
            type="button"
            className="ev-hamburger-btn"
            aria-label={mobileMenuOpen ? "Close menu" : "Open menu"}
            aria-expanded={mobileMenuOpen}
            aria-controls="ev-mobile-drawer"
            onClick={() => setMobileMenuOpen((open) => !open)}
          >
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
              {mobileMenuOpen ? (
                <>
                  <line x1="18" y1="6" x2="6" y2="18" />
                  <line x1="6" y1="6" x2="18" y2="18" />
                </>
              ) : (
                <>
                  <line x1="3" y1="6" x2="21" y2="6" />
                  <line x1="3" y1="12" x2="21" y2="12" />
                  <line x1="3" y1="18" x2="21" y2="18" />
                </>
              )}
            </svg>
          </button>
        </div>
      </div>

      {mobileMenuOpen && (
        <div id="ev-mobile-drawer" className="ev-mobile-drawer">
          <nav className="ev-mobile-nav-list" aria-label="Mobile navigation">
            {navItems.map((item) => {
              const isActive = pathname === item.href;
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className={`ev-mobile-nav-btn ${
                    isActive ? "ev-mobile-nav-btn-active" : ""
                  }`}
                  onClick={() => setMobileMenuOpen(false)}
                >
                  {item.label}
                </Link>
              );
            })}
            <a
              href="https://evbooking.link"
              className="ev-mobile-booking-link"
              target="_blank"
              rel="noopener noreferrer"
              onClick={() => setMobileMenuOpen(false)}
            >
              Video Booking Hub
            </a>
          </nav>

          <div className="ev-mobile-account-footer">
            <span className="ev-user-badge">
              {user?.name || user?.email || "Guest"}
              {roleLabel ? ` (${roleLabel})` : ""}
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

export function buildSearchHref(opts: {
  q?: string;
  author?: string;
  category?: string;
}): string {
  const params = new URLSearchParams();
  if (opts.q && opts.q.trim()) params.set("q", opts.q.trim());
  if (opts.author && opts.author.trim()) params.set("author", opts.author.trim());
  if (opts.category && opts.category.trim() && opts.category !== "ALL") {
    params.set("category", opts.category.trim());
  }
  const qs = params.toString();
  return qs ? `/search?${qs}` : "/search";
}

const KNOWN_ENTITY_PATTERNS: Array<{ label: string; re: RegExp }> = [
  { label: "BP", re: /\bBP\b/i },
  { label: "SSE", re: /\bSSE\b/i },
  { label: "NSTA", re: /\bNSTA\b/i },
  { label: "NESO", re: /\bNESO\b/i },
  { label: "EPL", re: /\bEPL\b/i },
  { label: "CCS", re: /\bCCS\b/i },
  { label: "CCUS", re: /\bCCUS\b/i },
  { label: "SMR", re: /\bSMR\b/i },
  { label: "AR7", re: /\bAR7\b/i },
  { label: "UKCS", re: /\bUKCS\b/i },
  { label: "GB Energy", re: /\bGB Energy\b/i },
  { label: "Ofgem", re: /\bOfgem\b/i },
  { label: "DESNZ", re: /\bDESNZ\b/i },
  { label: "Grangemouth", re: /\bGrangemouth\b/i },
];

export function extractEntityChips(text: string): string[] {
  const hay = String(text || "");
  const out: string[] = [];
  for (const item of KNOWN_ENTITY_PATTERNS) {
    if (item.re.test(hay)) out.push(item.label);
  }
  return out.slice(0, 4);
}
