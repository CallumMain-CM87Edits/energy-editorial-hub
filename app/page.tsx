"use client";

import React, { useEffect, useMemo, useState } from "react";
import {
  canAccessEditorialHub,
  canAccessLiveCostData,
} from "@/lib/access-control";
import {
  MIN_SEARCH_QUERY_LENGTH,
  parseNaturalLanguageSearch,
} from "@/lib/query-guards";
import { SEED_EV_ARTICLES, SEED_RADAR_ITEMS } from "@/lib/seed-data";
import {
  EditorialBeat,
  EditorialSessionUser,
  EvArticle,
  RadarItem,
  WatchLogEntry,
} from "@/types/editorial";

export const runtime = "edge";

type ActiveTab = "radar" | "search" | "costs";
type RadarMode = "feed" | "calendar" | "past";
type HorizonBucketKey = "today" | "tomorrow" | "restOfWeek" | "nextWeek";

const ITEMS_PER_PAGE = 10;

function getUkIsoDateOffset(daysOffset = 0): string {
  const target = new Date(Date.now() + daysOffset * 24 * 60 * 60 * 1000);
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Europe/London",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(target);
  const y = parts.find((p) => p.type === "year")?.value || "2026";
  const m = parts.find((p) => p.type === "month")?.value || "12";
  const d = parts.find((p) => p.type === "day")?.value || "15";
  return `${y}-${m}-${d}`;
}

function getEndOfCurrentWeekIso(todayIso: string): string {
  const [y, m, d] = todayIso.split("-").map(Number);
  const utcDate = new Date(Date.UTC(y, m - 1, d));
  const dayOfWeek = utcDate.getUTCDay(); // 0 = Sun, 1 = Mon ... 6 = Sat
  const daysUntilSunday = dayOfWeek === 0 ? 0 : 7 - dayOfWeek;
  utcDate.setUTCDate(utcDate.getUTCDate() + daysUntilSunday);
  return utcDate.toISOString().slice(0, 10);
}

export default function EditorialHubPage() {
  const [authLoading, setAuthLoading] = useState(true);
  const [sessionUser, setSessionUser] = useState<EditorialSessionUser | null>(null);
  const [authConfigured, setAuthConfigured] = useState(true);

  const [activeTab, setActiveTab] = useState<ActiveTab>("radar");
  const [radarMode, setRadarMode] = useState<RadarMode>("feed");

  const [radarQuery, setRadarQuery] = useState("");
  const [debouncedRadarQuery, setDebouncedRadarQuery] = useState("");
  const [parliamentFilter, setParliamentFilter] = useState<string>("ALL");
  const [beatFilter, setBeatFilter] = useState<string>("ALL");
  const [selectedCalendarDate, setSelectedCalendarDate] = useState<string>(() =>
    getUkIsoDateOffset(1)
  );
  const [sectionPages, setSectionPages] = useState<Record<HorizonBucketKey, number>>({
    today: 1,
    tomorrow: 1,
    restOfWeek: 1,
    nextWeek: 1,
  });

  const [watchLog, setWatchLog] = useState<WatchLogEntry[]>([
    {
      id: "watch-seed-1",
      itemId: "uk-2026-12-16-gb-energy",
      itemTitle: "Work of GB Energy — Oral Evidence Session",
      scheduledDate: "2026-12-16",
      chamberOrBody: "Energy Security and Net Zero Committee",
      staffName: "Callum Main",
      staffEmail: "callum.main@dctmedia.co.uk",
      watchedAt: "Today 09:05",
    },
  ]);

  // Live EnergyVoice.com search state
  const [evQuery, setEvQuery] = useState("");
  const [debouncedEvQuery, setDebouncedEvQuery] = useState("");
  const [evSection, setEvSection] = useState<string>("ALL");
  const [evResults, setEvResults] = useState<EvArticle[]>(SEED_EV_ARTICLES);
  const [evLoading, setEvLoading] = useState<boolean>(false);
  const [evSourceMode, setEvSourceMode] = useState<string>("live_rss");

  // Cost guardrails (ADMIN / AV_STAFF only)
  const [indexedArticlesCount, setIndexedArticlesCount] = useState<number>(12500);
  const [cronRunsPerDay, setCronRunsPerDay] = useState<number>(8);
  const [unchangedSkipRate, setUnchangedSkipRate] = useState<number>(92);

  const [toastMessage, setToastMessage] = useState<string | null>(null);

  // Load shared .evbooking.link session cookie on mount
  useEffect(() => {
    let active = true;
    fetch("/api/auth/session")
      .then((res) => res.json())
      .then((data: { authenticated?: boolean; authConfigured?: boolean; user?: EditorialSessionUser | null }) => {
        if (!active) return;
        setAuthConfigured(data.authConfigured !== false);
        setSessionUser(data.user || null);
        setAuthLoading(false);
      })
      .catch(() => {
        if (!active) return;
        setAuthLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    const t = setTimeout(() => {
      setDebouncedRadarQuery(radarQuery);
      setSectionPages({ today: 1, tomorrow: 1, restOfWeek: 1, nextWeek: 1 });
    }, 250);
    return () => clearTimeout(t);
  }, [radarQuery]);

  useEffect(() => {
    const t = setTimeout(() => setDebouncedEvQuery(evQuery), 300);
    return () => clearTimeout(t);
  }, [evQuery]);

  // Query live EnergyVoice.com RSS/search endpoint whenever query or section changes
  useEffect(() => {
    let cancelled = false;
    const trimmed = debouncedEvQuery.trim();
    if (trimmed.length > 0 && trimmed.length < MIN_SEARCH_QUERY_LENGTH) {
      return;
    }

    setEvLoading(true);
    const params = new URLSearchParams();
    if (trimmed.length >= MIN_SEARCH_QUERY_LENGTH) {
      params.set("q", trimmed);
    }
    if (evSection !== "ALL") {
      params.set("section", evSection);
    }

    fetch(`/api/search?${params.toString()}`)
      .then((res) => res.json())
      .then((data: { articles?: EvArticle[]; sourceMode?: string }) => {
        if (cancelled) return;
        setEvResults(Array.isArray(data.articles) ? data.articles : []);
        setEvSourceMode(data.sourceMode || "live_rss");
        setEvLoading(false);
      })
      .catch(() => {
        if (cancelled) return;
        setEvLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [debouncedEvQuery, evSection]);

  useEffect(() => {
    if (!toastMessage) return;
    const t = setTimeout(() => setToastMessage(null), 3200);
    return () => clearTimeout(t);
  }, [toastMessage]);

  const currentRole = sessionUser?.role || null;
  const hasHubAccess = currentRole ? canAccessEditorialHub(currentRole) : false;
  const hasCostAccess = currentRole ? canAccessLiveCostData(currentRole) : false;

  const radarParsed = useMemo(
    () => parseNaturalLanguageSearch(debouncedRadarQuery),
    [debouncedRadarQuery]
  );

  const evParsed = useMemo(
    () => parseNaturalLanguageSearch(debouncedEvQuery),
    [debouncedEvQuery]
  );

  const filteredRadarItems = useMemo(() => {
    const isPastMode = radarMode === "past";
    return SEED_RADAR_ITEMS.filter((item) => {
      if (isPastMode && !item.isPastEvent) return false;
      if (!isPastMode && item.isPastEvent) return false;

      const activeParliament =
        parliamentFilter !== "ALL" ? parliamentFilter : radarParsed.detectedParliament;
      if (activeParliament && item.source !== activeParliament) return false;

      const activeBeat = beatFilter !== "ALL" ? beatFilter : radarParsed.detectedBeat;
      if (activeBeat && item.beat !== activeBeat) return false;

      if (radarParsed.cleanedQuery.length >= MIN_SEARCH_QUERY_LENGTH) {
        const haystack = [
          item.title,
          item.detailSummary,
          item.chamberOrBody,
          item.beat,
          ...item.entities,
        ]
          .join(" ")
          .toLowerCase();

        const termsToMatch =
          radarParsed.terms.length > 0
            ? radarParsed.terms
            : [radarParsed.cleanedQuery.toLowerCase()];

        const matchesAll = termsToMatch.every((term) => {
          const cleanTerm = term.toLowerCase();
          if (/^[a-z0-9]{2,4}$/i.test(cleanTerm)) {
            const escaped = cleanTerm.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
            return new RegExp(`\\b${escaped}\\b`, "i").test(haystack);
          }
          return haystack.includes(cleanTerm);
        });

        if (!matchesAll) return false;
      }

      return true;
    });
  }, [radarMode, parliamentFilter, beatFilter, radarParsed]);

  const todayIso = getUkIsoDateOffset(0);
  const tomorrowIso = getUkIsoDateOffset(1);
  const endOfThisWeekIso = getEndOfCurrentWeekIso(todayIso);

  const horizonBuckets = useMemo(() => {
    const today: RadarItem[] = [];
    const tomorrow: RadarItem[] = [];
    const restOfWeek: RadarItem[] = [];
    const nextWeek: RadarItem[] = [];

    for (const item of filteredRadarItems) {
      const d = item.scheduledDate;
      if (!d) {
        nextWeek.push(item);
      } else if (d <= todayIso) {
        today.push(item);
      } else if (d === tomorrowIso) {
        tomorrow.push(item);
      } else if (d <= endOfThisWeekIso) {
        restOfWeek.push(item);
      } else {
        nextWeek.push(item);
      }
    }

    return { today, tomorrow, restOfWeek, nextWeek };
  }, [filteredRadarItems, todayIso, tomorrowIso, endOfThisWeekIso]);

  const toggleWatchItem = async (item: RadarItem) => {
    if (!sessionUser) return;
    const existingIdx = watchLog.findIndex(
      (w) => w.itemId === item.id && w.staffEmail === sessionUser.email
    );

    if (existingIdx !== -1) {
      setWatchLog((prev) => prev.filter((_, i) => i !== existingIdx));
      setToastMessage(`Removed watch alert for ${item.title}`);
      return;
    }

    const nowTime = new Intl.DateTimeFormat("en-GB", {
      timeZone: "Europe/London",
      hour: "2-digit",
      minute: "2-digit",
    }).format(new Date());

    const newEntry: WatchLogEntry = {
      id: `watch-${Date.now()}`,
      itemId: item.id,
      itemTitle: item.title,
      scheduledDate: item.scheduledDate,
      chamberOrBody: item.chamberOrBody,
      staffName: sessionUser.name,
      staffEmail: sessionUser.email,
      watchedAt: `Today ${nowTime}`,
    };

    setWatchLog((prev) => [newEntry, ...prev]);

    if (typeof window !== "undefined" && "Notification" in window) {
      try {
        let permission = Notification.permission;
        if (permission === "default") {
          permission = await Notification.requestPermission();
        }
        if (permission === "granted") {
          new Notification("Energy Editorial Hub Alert", {
            body: `${item.chamberOrBody}: ${item.title}`,
          });
        }
      } catch {
        // Fallback silently when browser blocks notifications
      }
    }

    setToastMessage(`${sessionUser.name} is now watching: ${item.title}`);
  };

  const estimatedStorageMb = (indexedArticlesCount * 1.1) / 1024;
  const dailyWrites = Math.round(
    cronRunsPerDay * 40 * (1 - unchangedSkipRate / 100)
  );
  const dailyReads = cronRunsPerDay * 250 + 420;

  const calendarDays = [
    todayIso,
    tomorrowIso,
    getUkIsoDateOffset(2),
    getUkIsoDateOffset(3),
    getUkIsoDateOffset(4),
    getUkIsoDateOffset(7),
  ];

  const itemsForSelectedDate = SEED_RADAR_ITEMS.filter(
    (item) => item.scheduledDate === selectedCalendarDate
  );

  const beats: EditorialBeat[] = [
    "Oil, Gas & Decom",
    "Offshore Wind & Renewables",
    "Grid & Storage",
    "Hydrogen & CCUS",
    "Nuclear",
    "Policy & Workforce",
  ];

  const renderRadarCard = (item: RadarItem) => {
    const watchersForItem = watchLog.filter((w) => w.itemId === item.id);
    const isWatchedByMe = sessionUser
      ? watchersForItem.some((w) => w.staffEmail === sessionUser.email)
      : false;

    return (
      <article
        key={item.id}
        className="rounded-xl border border-[#e5e2dc] bg-white p-4 space-y-2.5"
      >
        <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
          <span className="font-bold text-[#f04c23]">
            {item.chamberOrBody} &bull; {item.itemType}
          </span>
          <span className="font-semibold text-[#52525b]">
            {item.scheduledDate || "Rolling"} ({item.timeWindow})
          </span>
        </div>

        <h4 className="text-base font-bold text-[#18181b]">{item.title}</h4>
        <p className="text-xs text-[#52525b]">{item.detailSummary}</p>

        {watchersForItem.length > 0 && (
          <div className="text-[11px] text-[#52525b]">
            Watched by:{" "}
            <strong className="text-[#18181b]">
              {watchersForItem.map((w) => w.staffName).join(", ")}
            </strong>
          </div>
        )}

        {item.pastCoverage.length > 0 && (
          <div className="rounded-lg bg-[#f6f5f2] p-2.5 text-[11px]">
            <div className="font-bold text-[#18181b] mb-1">
              Related EnergyVoice.com Coverage
            </div>
            <ul className="space-y-1">
              {item.pastCoverage.map((cov) => (
                <li key={cov.url}>
                  <a
                    href={cov.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="font-semibold text-[#f04c23] hover:underline"
                  >
                    {cov.title}
                  </a>{" "}
                  <span className="text-[#52525b]">({cov.publishedAt})</span>
                </li>
              ))}
            </ul>
          </div>
        )}

        <div className="flex flex-wrap items-center justify-between gap-2 pt-1 text-xs">
          <div className="flex flex-wrap items-center gap-3">
            <a
              href={item.sourceUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="font-semibold text-[#18181b] underline"
            >
              Official Source
            </a>
            {item.transcriptOrBriefUrl && (
              <a
                href={item.transcriptOrBriefUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="font-semibold text-[#52525b] underline"
              >
                {item.transcriptLabel || "Transcript / Briefing"}
              </a>
            )}
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => toggleWatchItem(item)}
              className={`rounded px-2.5 py-1 text-[11px] font-semibold ${
                isWatchedByMe
                  ? "bg-[#18181b] text-white"
                  : "border border-[#e5e2dc] bg-white text-[#18181b]"
              }`}
            >
              {isWatchedByMe ? "Watching Alert" : "Watch Alert"}
            </button>
          </div>
        </div>
      </article>
    );
  };

  const renderPaginatedHorizonSection = (
    key: HorizonBucketKey,
    heading: string,
    subtitle: string,
    items: RadarItem[]
  ) => {
    const totalPages = Math.max(1, Math.ceil(items.length / ITEMS_PER_PAGE));
    const currentPage = Math.min(sectionPages[key], totalPages);
    const startIdx = (currentPage - 1) * ITEMS_PER_PAGE;
    const visibleItems = items.slice(startIdx, startIdx + ITEMS_PER_PAGE);

    return (
      <div className="space-y-3">
        <div className="flex flex-wrap items-baseline justify-between gap-2 border-b border-[#e5e2dc] pb-1.5">
          <div>
            <h3 className="font-display-ev text-lg font-bold uppercase tracking-wide text-[#18181b]">
              {heading}{" "}
              <span className="ml-1 rounded bg-[#f6f5f2] px-2 py-0.5 text-xs font-semibold text-[#52525b] border border-[#e5e2dc]">
                {items.length}
              </span>
            </h3>
            <p className="text-[11px] text-[#52525b]">{subtitle}</p>
          </div>
          {totalPages > 1 && (
            <div className="flex items-center gap-1.5 text-[11px]">
              <button
                type="button"
                disabled={currentPage <= 1}
                onClick={() =>
                  setSectionPages((prev) => ({ ...prev, [key]: currentPage - 1 }))
                }
                className="rounded border border-[#e5e2dc] bg-white px-2 py-0.5 font-semibold disabled:opacity-40"
              >
                Prev
              </button>
              <span className="font-semibold text-[#52525b]">
                Page {currentPage} of {totalPages}
              </span>
              <button
                type="button"
                disabled={currentPage >= totalPages}
                onClick={() =>
                  setSectionPages((prev) => ({ ...prev, [key]: currentPage + 1 }))
                }
                className="rounded border border-[#e5e2dc] bg-white px-2 py-0.5 font-semibold disabled:opacity-40"
              >
                Next
              </button>
            </div>
          )}
        </div>

        {visibleItems.length === 0 ? (
          <div className="rounded-xl border border-[#e5e2dc] bg-white p-4 text-xs text-[#52525b]">
            No matching parliamentary items scheduled in this window.
          </div>
        ) : (
          <div className="space-y-3">{visibleItems.map(renderRadarCard)}</div>
        )}
      </div>
    );
  };

  return (
    <div className="min-h-screen flex flex-col">
      {toastMessage && (
        <div
          role="status"
          className="fixed bottom-5 right-5 z-50 rounded-lg bg-[#18181b] px-4 py-2.5 text-xs font-semibold text-white shadow-lg"
        >
          {toastMessage}
        </div>
      )}

      <header className="sticky top-0 z-30 border-b border-[#e5e2dc] bg-white">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-6">
          <div className="flex items-center gap-3">
            <span className="inline-flex h-8 w-8 items-center justify-center rounded-md bg-[#f04c23] font-display-ev text-lg font-extrabold text-white">
              EV
            </span>
            <div className="flex items-center gap-2">
              <h1 className="font-display-ev text-xl font-bold tracking-tight text-[#18181b]">
                Energy Editorial Hub
              </h1>
              <span className="rounded bg-[#f6f5f2] px-2 py-0.5 text-[11px] font-semibold text-[#52525b] border border-[#e5e2dc]">
                editorial.evbooking.link
              </span>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {sessionUser && hasHubAccess && (
              <nav aria-label="Editorial Hub sections" className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => setActiveTab("radar")}
                  className={`rounded-md px-3 py-1.5 text-xs font-semibold ${
                    activeTab === "radar"
                      ? "bg-[#f04c23] text-white"
                      : "bg-[#f6f5f2] text-[#18181b] hover:bg-[#eae7e1]"
                  }`}
                >
                  Parliamentary Radar
                </button>
                <button
                  type="button"
                  onClick={() => setActiveTab("search")}
                  className={`rounded-md px-3 py-1.5 text-xs font-semibold ${
                    activeTab === "search"
                      ? "bg-[#f04c23] text-white"
                      : "bg-[#f6f5f2] text-[#18181b] hover:bg-[#eae7e1]"
                  }`}
                >
                  Energy Voice Search
                </button>
                {hasCostAccess && (
                  <button
                    type="button"
                    onClick={() => setActiveTab("costs")}
                    className={`rounded-md px-3 py-1.5 text-xs font-semibold ${
                      activeTab === "costs"
                        ? "bg-[#f04c23] text-white"
                        : "bg-[#f6f5f2] text-[#18181b] hover:bg-[#eae7e1]"
                    }`}
                  >
                    Live Cost &amp; Data
                  </button>
                )}
              </nav>
            )}

            {sessionUser && (
              <span className="rounded-md border border-[#e5e2dc] bg-[#f6f5f2] px-2.5 py-1 text-[11px] font-semibold text-[#18181b]">
                {sessionUser.name} ({sessionUser.role})
              </span>
            )}
          </div>
        </div>

        <div className="border-t border-[#e5e2dc] bg-[#faf9f6] px-4 py-1.5 text-[11px] text-[#52525b] sm:px-6">
          <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-2">
            <span>
              {sessionUser ? (
                <>
                  Signed in via shared <code>.evbooking.link</code> session as{" "}
                  <strong className="text-[#18181b]">{sessionUser.name}</strong> (
                  <code>{sessionUser.role}</code>)
                  {sessionUser.role === "EDITORIAL" &&
                    " — Event Archive & Member Hub hidden on evbooking.link."}
                </>
              ) : (
                "Shared .evbooking.link session required."
              )}
            </span>
            <a
              href="https://evbooking.link"
              className="font-semibold text-[#f04c23] hover:underline"
            >
              Return to evbooking.link
            </a>
          </div>
        </div>
      </header>

      <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-6 sm:px-6">
        {authLoading ? (
          <section className="rounded-xl border border-[#e5e2dc] bg-white p-8 text-center text-sm text-[#52525b]">
            Verifying shared <code>.evbooking.link</code> session...
          </section>
        ) : !sessionUser ? (
          <section className="rounded-xl border border-[#e5e2dc] bg-white p-8 text-center shadow-sm space-y-3">
            <h2 className="font-display-ev text-2xl font-bold text-[#18181b]">
              Sign In Required (Shared .evbooking.link Session)
            </h2>
            <p className="mx-auto max-w-xl text-sm text-[#52525b]">
              Sign in with your Energy Voice production account on{" "}
              <code>evbooking.link</code>. Once authenticated, your{" "}
              <code>.evbooking.link</code> session carries across automatically to{" "}
              <code>editorial.evbooking.link</code>.
            </p>
            {!authConfigured && (
              <p className="mx-auto max-w-xl rounded-md bg-[#fff8c5] border border-[#d4a72c] px-3 py-2 text-xs text-[#4d3800]">
                Setup note: Add the matching <code>AUTH_SECRET</code> environment secret in Cloudflare Pages for <code>energy-editorial-hub</code> to verify <code>.evbooking.link</code> cookies.
              </p>
            )}
            <a
              href="https://evbooking.link/login"
              className="mt-2 inline-block rounded-md bg-[#f04c23] px-4 py-2 text-xs font-bold text-white hover:bg-[#d63e18]"
            >
              Sign In on evbooking.link
            </a>
          </section>
        ) : !hasHubAccess ? (
          <section className="rounded-xl border border-[#e5e2dc] bg-white p-8 text-center shadow-sm">
            <h2 className="font-display-ev text-2xl font-bold text-[#18181b]">
              Editorial Hub Restricted for EVENTS Role
            </h2>
            <p className="mx-auto mt-2 max-w-xl text-sm text-[#52525b]">
              Users assigned to the <code>EVENTS</code> group do not have access to{" "}
              <code>editorial.evbooking.link</code>. Use the main production hub on{" "}
              <code>evbooking.link</code> for events and shoot bookings.
            </p>
            <a
              href="https://evbooking.link"
              className="mt-4 inline-block rounded-md bg-[#f04c23] px-4 py-2 text-xs font-bold text-white"
            >
              Go to evbooking.link
            </a>
          </section>
        ) : activeTab === "radar" ? (
          <section className="space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="font-display-ev text-2xl font-bold text-[#18181b]">
                  Parliamentary &amp; Regulatory Radar
                </h2>
                <p className="text-xs text-[#52525b]">
                  Supports keyword and natural-language search across UK &amp; Scottish Parliament business.
                </p>
              </div>
              <div className="flex items-center gap-1 rounded-lg border border-[#e5e2dc] bg-white p-1">
                <button
                  type="button"
                  onClick={() => setRadarMode("feed")}
                  className={`rounded px-2.5 py-1 text-xs font-semibold ${
                    radarMode === "feed"
                      ? "bg-[#18181b] text-white"
                      : "text-[#52525b] hover:text-[#18181b]"
                  }`}
                >
                  Upcoming Feed
                </button>
                <button
                  type="button"
                  onClick={() => setRadarMode("calendar")}
                  className={`rounded px-2.5 py-1 text-xs font-semibold ${
                    radarMode === "calendar"
                      ? "bg-[#18181b] text-white"
                      : "text-[#52525b] hover:text-[#18181b]"
                  }`}
                >
                  Calendar View
                </button>
                <button
                  type="button"
                  onClick={() => setRadarMode("past")}
                  className={`rounded px-2.5 py-1 text-xs font-semibold ${
                    radarMode === "past"
                      ? "bg-[#18181b] text-white"
                      : "text-[#52525b] hover:text-[#18181b]"
                  }`}
                >
                  Past Events Search
                </button>
              </div>
            </div>

            <div className="rounded-xl border border-[#e5e2dc] bg-white p-4 space-y-3">
              <div className="grid grid-cols-1 gap-3 md:grid-cols-4">
                <div className="md:col-span-2">
                  <label htmlFor="radar-search" className="block text-[11px] font-semibold text-[#18181b] mb-1">
                    Keyword or Natural-Language Search (min {MIN_SEARCH_QUERY_LENGTH} chars)
                  </label>
                  <input
                    id="radar-search"
                    type="text"
                    value={radarQuery}
                    onChange={(e) => setRadarQuery(e.target.value)}
                    placeholder='Try "NESO grid sessions" or "Grangemouth Project Willow"'
                    className="w-full rounded-md border border-[#e5e2dc] bg-[#f6f5f2] px-3 py-2 text-xs text-[#18181b]"
                  />
                </div>
                <div>
                  <label htmlFor="radar-parliament" className="block text-[11px] font-semibold text-[#18181b] mb-1">
                    Parliament
                  </label>
                  <select
                    id="radar-parliament"
                    value={parliamentFilter}
                    onChange={(e) => {
                      setParliamentFilter(e.target.value);
                      setSectionPages({ today: 1, tomorrow: 1, restOfWeek: 1, nextWeek: 1 });
                    }}
                    className="w-full rounded-md border border-[#e5e2dc] bg-[#f6f5f2] px-3 py-2 text-xs text-[#18181b]"
                  >
                    <option value="ALL">All Parliaments</option>
                    <option value="UK_PARLIAMENT">UK Parliament</option>
                    <option value="SCOTTISH_PARLIAMENT">Scottish Parliament</option>
                  </select>
                </div>
                <div>
                  <label htmlFor="radar-beat" className="block text-[11px] font-semibold text-[#18181b] mb-1">
                    Editorial Beat
                  </label>
                  <select
                    id="radar-beat"
                    value={beatFilter}
                    onChange={(e) => {
                      setBeatFilter(e.target.value);
                      setSectionPages({ today: 1, tomorrow: 1, restOfWeek: 1, nextWeek: 1 });
                    }}
                    className="w-full rounded-md border border-[#e5e2dc] bg-[#f6f5f2] px-3 py-2 text-xs text-[#18181b]"
                  >
                    <option value="ALL">All Beats</option>
                    {beats.map((b) => (
                      <option key={b} value={b}>
                        {b}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {radarParsed.isNaturalLanguage && radarParsed.cleanedQuery.length >= MIN_SEARCH_QUERY_LENGTH && (
                <div className="rounded-md bg-[#f6f5f2] px-3 py-2 text-[11px] text-[#52525b]">
                  Natural-language filter active: terms{" "}
                  <strong className="text-[#18181b]">
                    {radarParsed.terms.join(", ") || radarParsed.cleanedQuery}
                  </strong>
                  {radarParsed.detectedBeat ? ` • Beat: ${radarParsed.detectedBeat}` : ""}
                  {radarParsed.detectedParliament
                    ? ` • Body: ${radarParsed.detectedParliament}`
                    : ""}
                </div>
              )}
            </div>

            {radarMode === "calendar" ? (
              <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
                <div className="rounded-xl border border-[#e5e2dc] bg-white p-4">
                  <h3 className="text-xs font-bold uppercase tracking-wider text-[#52525b] mb-3">
                    Upcoming Schedule Dates
                  </h3>
                  <div className="grid grid-cols-2 gap-2">
                    {calendarDays.map((day) => {
                      const count = SEED_RADAR_ITEMS.filter(
                        (i) => i.scheduledDate === day
                      ).length;
                      const active = day === selectedCalendarDate;
                      return (
                        <button
                          key={day}
                          type="button"
                          onClick={() => setSelectedCalendarDate(day)}
                          className={`rounded-lg border p-2.5 text-left text-xs ${
                            active
                              ? "border-[#f04c23] bg-[#fff5f2] text-[#18181b]"
                              : "border-[#e5e2dc] bg-[#f6f5f2] text-[#18181b]"
                          }`}
                        >
                          <div className="font-bold">{day}</div>
                          <div className="text-[11px] text-[#52525b]">
                            {count} {count === 1 ? "item" : "items"}
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="lg:col-span-2 rounded-xl border border-[#e5e2dc] bg-white p-4 space-y-3">
                  <h3 className="font-display-ev text-xl font-bold text-[#18181b]">
                    Items on {selectedCalendarDate}
                  </h3>
                  {itemsForSelectedDate.length === 0 ? (
                    <p className="text-xs text-[#52525b]">
                      No items scheduled on this date.
                    </p>
                  ) : (
                    itemsForSelectedDate.map(renderRadarCard)
                  )}
                </div>
              </div>
            ) : (
              <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
                <div className="lg:col-span-2 space-y-6">
                  {radarMode === "past" ? (
                    filteredRadarItems.length === 0 ? (
                      <div className="rounded-xl border border-[#e5e2dc] bg-white p-6 text-xs text-[#52525b]">
                        No matching past parliamentary events found.
                      </div>
                    ) : (
                      <div className="space-y-3">
                        {filteredRadarItems.map(renderRadarCard)}
                      </div>
                    )
                  ) : (
                    <>
                      {renderPaginatedHorizonSection(
                        "today",
                        "What's On Today",
                        `UK date: ${todayIso}`,
                        horizonBuckets.today
                      )}
                      {renderPaginatedHorizonSection(
                        "tomorrow",
                        "What's On Tomorrow",
                        `UK date: ${tomorrowIso}`,
                        horizonBuckets.tomorrow
                      )}
                      {renderPaginatedHorizonSection(
                        "restOfWeek",
                        "Rest of This Week",
                        `Through Sunday ${endOfThisWeekIso}`,
                        horizonBuckets.restOfWeek
                      )}
                      {renderPaginatedHorizonSection(
                        "nextWeek",
                        "Next Week & Upcoming Deadlines",
                        `From Monday after ${endOfThisWeekIso} & open inquiry cutoffs`,
                        horizonBuckets.nextWeek
                      )}
                    </>
                  )}
                </div>

                <aside className="rounded-xl border border-[#e5e2dc] bg-white p-4 h-fit space-y-2.5">
                  <h3 className="text-xs font-bold uppercase tracking-wider text-[#18181b]">
                    Desk Watch Activity
                  </h3>
                  <p className="text-[11px] text-[#52525b]">
                    Shows which team members have armed alerts on parliamentary items.
                  </p>
                  <ul className="space-y-2 text-[11px]">
                    {watchLog.map((entry) => (
                      <li
                        key={entry.id}
                        className="rounded-md bg-[#f6f5f2] p-2.5 text-[#18181b] space-y-0.5"
                      >
                        <div className="font-bold text-[#f04c23]">
                          {entry.staffName} &bull; {entry.watchedAt}
                        </div>
                        <div className="font-semibold">{entry.itemTitle}</div>
                        <div className="text-[#52525b]">
                          {entry.chamberOrBody} ({entry.scheduledDate || "Rolling"})
                        </div>
                      </li>
                    ))}
                  </ul>
                </aside>
              </div>
            )}
          </section>
        ) : activeTab === "search" ? (
          <section className="space-y-5">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <div>
                <h2 className="font-display-ev text-2xl font-bold text-[#18181b]">
                  EnergyVoice.com Search
                </h2>
                <p className="text-xs text-[#52525b]">
                  Searches live EnergyVoice.com coverage via natural-language or keyword lookup (including 2-character tickers such as <code>BP</code>).
                </p>
              </div>
              <span className="text-[11px] font-semibold text-[#52525b]">
                {evLoading
                  ? "Searching EnergyVoice.com..."
                  : evSourceMode === "live_rss"
                  ? `Live EnergyVoice.com feed (${evResults.length} results)`
                  : `Fallback index (${evResults.length} results)`}
              </span>
            </div>

            <div className="rounded-xl border border-[#e5e2dc] bg-white p-4 grid grid-cols-1 gap-3 md:grid-cols-3">
              <div className="md:col-span-2">
                <label htmlFor="ev-search" className="block text-[11px] font-semibold text-[#18181b] mb-1">
                  Search Query (min {MIN_SEARCH_QUERY_LENGTH} characters)
                </label>
                <input
                  id="ev-search"
                  type="text"
                  value={evQuery}
                  onChange={(e) => setEvQuery(e.target.value)}
                  placeholder='Try "BP", "Rosebank", "NESO grid delays", or "Grangemouth"'
                  className="w-full rounded-md border border-[#e5e2dc] bg-[#f6f5f2] px-3 py-2 text-xs text-[#18181b]"
                />
              </div>
              <div>
                <label htmlFor="ev-section" className="block text-[11px] font-semibold text-[#18181b] mb-1">
                  Section
                </label>
                <select
                  id="ev-section"
                  value={evSection}
                  onChange={(e) => setEvSection(e.target.value)}
                  className="w-full rounded-md border border-[#e5e2dc] bg-[#f6f5f2] px-3 py-2 text-xs text-[#18181b]"
                >
                  <option value="ALL">All Sections</option>
                  <option value="Oil & Gas">Oil &amp; Gas / North Sea</option>
                  <option value="Renewables">Renewables / Energy Transition</option>
                  <option value="Policy">Policy &amp; Markets</option>
                </select>
              </div>
            </div>

            {evParsed.isNaturalLanguage && evParsed.cleanedQuery.length >= MIN_SEARCH_QUERY_LENGTH && (
              <div className="rounded-md border border-[#e5e2dc] bg-white px-3 py-2 text-[11px] text-[#52525b]">
                Natural-language query parsed to search terms:{" "}
                <strong className="text-[#18181b]">
                  {evParsed.terms.join(", ") || evParsed.cleanedQuery}
                </strong>
              </div>
            )}

            <div className="space-y-3">
              {evResults.length === 0 && !evLoading ? (
                <div className="rounded-xl border border-[#e5e2dc] bg-white p-6 text-xs text-[#52525b]">
                  No matching EnergyVoice.com articles returned for &ldquo;{debouncedEvQuery}&rdquo;. Try shorter entity keywords (for example <code>BP</code>, <code>Shell</code>, <code>Grangemouth</code>, or <code>NESO</code>).
                </div>
              ) : (
                evResults.map((article) => (
                  <article
                    key={article.id}
                    className="rounded-xl border border-[#e5e2dc] bg-white p-4 space-y-2"
                  >
                    <div className="flex items-center justify-between text-[11px] text-[#52525b]">
                      <span className="font-bold text-[#f04c23]">{article.section}</span>
                      <span>{article.publishedAt}</span>
                    </div>
                    <h3 className="text-base font-bold text-[#18181b]">
                      <a
                        href={article.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="hover:underline"
                      >
                        {article.title}
                      </a>
                    </h3>
                    <p className="text-xs text-[#52525b]">{article.excerpt}</p>
                  </article>
                ))
              )}
            </div>
          </section>
        ) : (
          <section className="space-y-5">
            <div>
              <h2 className="font-display-ev text-2xl font-bold text-[#18181b]">
                Live Cost &amp; Data Guardrails (ADMIN / AV_STAFF)
              </h2>
              <p className="text-xs text-[#52525b]">
                Monitors D1 row scan/write discipline, unchanged-item write skipping, and estimated index size.
              </p>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
              <div className="rounded-xl border border-[#e5e2dc] bg-white p-4">
                <div className="text-[11px] font-semibold text-[#52525b]">Estimated D1 Index Size</div>
                <div className="mt-1 font-display-ev text-2xl font-bold text-[#18181b]">
                  {estimatedStorageMb.toFixed(1)} MB
                </div>
              </div>
              <div className="rounded-xl border border-[#e5e2dc] bg-white p-4">
                <div className="text-[11px] font-semibold text-[#52525b]">Est. Daily D1 Row Reads</div>
                <div className="mt-1 font-display-ev text-2xl font-bold text-[#18181b]">
                  {dailyReads.toLocaleString()}
                </div>
              </div>
              <div className="rounded-xl border border-[#e5e2dc] bg-white p-4">
                <div className="text-[11px] font-semibold text-[#52525b]">Est. Daily D1 Row Writes</div>
                <div className="mt-1 font-display-ev text-2xl font-bold text-[#f04c23]">
                  {dailyWrites.toLocaleString()}
                </div>
              </div>
            </div>

            <div className="rounded-xl border border-[#e5e2dc] bg-white p-4 grid grid-cols-1 gap-4 md:grid-cols-3 text-xs">
              <div>
                <label className="block font-semibold text-[#18181b] mb-1">
                  Indexed Articles ({indexedArticlesCount.toLocaleString()})
                </label>
                <input
                  type="range"
                  min={1000}
                  max={100000}
                  step={1000}
                  value={indexedArticlesCount}
                  onChange={(e) => setIndexedArticlesCount(Number(e.target.value))}
                  className="w-full"
                />
              </div>
              <div>
                <label className="block font-semibold text-[#18181b] mb-1">
                  Cron Runs / Day ({cronRunsPerDay})
                </label>
                <input
                  type="range"
                  min={2}
                  max={24}
                  step={1}
                  value={cronRunsPerDay}
                  onChange={(e) => setCronRunsPerDay(Number(e.target.value))}
                  className="w-full"
                />
              </div>
              <div>
                <label className="block font-semibold text-[#18181b] mb-1">
                  Unchanged Write Skip Rate ({unchangedSkipRate}%)
                </label>
                <input
                  type="range"
                  min={0}
                  max={99}
                  step={1}
                  value={unchangedSkipRate}
                  onChange={(e) => setUnchangedSkipRate(Number(e.target.value))}
                  className="w-full"
                />
              </div>
            </div>
      </main>
    </div>
  );
}
