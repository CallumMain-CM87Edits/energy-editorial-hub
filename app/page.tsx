"use client";

import React, { useEffect, useMemo, useState } from "react";
import {
  canAccessEditorialHub,
  canAccessLiveCostData,
  canBookEditorialJob,
  SHARED_AUTH_GROUPS,
} from "@/lib/access-control";
import {
  MIN_SEARCH_QUERY_LENGTH,
  parseNaturalLanguageSearch,
} from "@/lib/query-guards";
import { SEED_EV_ARTICLES, SEED_RADAR_ITEMS } from "@/lib/seed-data";
import {
  EditorialBeat,
  JobBookingDraft,
  RadarItem,
  SharedAuthGroup,
} from "@/types/editorial";

export const runtime = "edge";

type ActiveTab = "radar" | "search" | "costs";
type RadarMode = "feed" | "calendar" | "past";

export default function EditorialHubPage() {
  const [authGroup, setAuthGroup] = useState<SharedAuthGroup>("EDITORIAL");
  const [activeTab, setActiveTab] = useState<ActiveTab>("radar");
  const [radarMode, setRadarMode] = useState<RadarMode>("feed");

  const [radarQuery, setRadarQuery] = useState("");
  const [debouncedRadarQuery, setDebouncedRadarQuery] = useState("");
  const [parliamentFilter, setParliamentFilter] = useState<string>("ALL");
  const [beatFilter, setBeatFilter] = useState<string>("ALL");
  const [selectedCalendarDate, setSelectedCalendarDate] = useState<string>("2026-12-16");
  const [watchedIds, setWatchedIds] = useState<string[]>(["uk-2026-12-16-gb-energy"]);
  const [alertLog, setAlertLog] = useState<string[]>([
    "Watch enabled: Work of GB Energy — Oral Evidence Session (2026-12-16 09:15 GMT)",
  ]);

  const [evQuery, setEvQuery] = useState("");
  const [debouncedEvQuery, setDebouncedEvQuery] = useState("");
  const [evSection, setEvSection] = useState<string>("ALL");

  const [indexedArticlesCount, setIndexedArticlesCount] = useState<number>(12500);
  const [cronRunsPerDay, setCronRunsPerDay] = useState<number>(8);
  const [unchangedSkipRate, setUnchangedSkipRate] = useState<number>(92);

  const [jobModalOpen, setJobModalOpen] = useState(false);
  const [queuedJobs, setQueuedJobs] = useState<
    Array<{ reference: string; brand: string; bookingType: string; date: string; details: string }>
  >([]);
  const [jobDraft, setJobDraft] = useState<JobBookingDraft>({
    brand: "Energy Voice",
    bookingType: "Event Coverage",
    date: "2026-12-16",
    details: "",
  });

  const [toastMessage, setToastMessage] = useState<string | null>(null);

  useEffect(() => {
    const t = setTimeout(() => setDebouncedRadarQuery(radarQuery), 250);
    return () => clearTimeout(t);
  }, [radarQuery]);

  useEffect(() => {
    const t = setTimeout(() => setDebouncedEvQuery(evQuery), 250);
    return () => clearTimeout(t);
  }, [evQuery]);

  useEffect(() => {
    if (!toastMessage) return;
    const t = setTimeout(() => setToastMessage(null), 3200);
    return () => clearTimeout(t);
  }, [toastMessage]);

  const hasHubAccess = canAccessEditorialHub(authGroup);
  const hasCostAccess = canAccessLiveCostData(authGroup);
  const canBookJob = canBookEditorialJob(authGroup);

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

  const filteredEvArticles = useMemo(() => {
    return SEED_EV_ARTICLES.filter((article) => {
      const activeSection =
        evSection !== "ALL" ? evSection : evParsed.detectedSection;
      if (activeSection && article.section !== activeSection) return false;

      if (evParsed.cleanedQuery.length >= MIN_SEARCH_QUERY_LENGTH) {
        const haystack = [
          article.title,
          article.excerpt,
          article.section,
          article.author,
          ...article.entities,
        ]
          .join(" ")
          .toLowerCase();

        const termsToMatch =
          evParsed.terms.length > 0
            ? evParsed.terms
            : [evParsed.cleanedQuery.toLowerCase()];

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
  }, [evSection, evParsed]);

  const toggleWatchItem = async (item: RadarItem) => {
    const alreadyWatching = watchedIds.includes(item.id);
    if (alreadyWatching) {
      setWatchedIds((prev) => prev.filter((id) => id !== item.id));
      setToastMessage(`Removed alert watch: ${item.title}`);
      return;
    }

    setWatchedIds((prev) => [...prev, item.id]);
    const msg = `Alert set: ${item.title} (${item.scheduledDate || "Rolling"}) — ${item.chamberOrBody}`;
    setAlertLog((prev) => [msg, ...prev.slice(0, 9)]);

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
        // Fallback to in-app alert log when browser blocks notifications
      }
    }

    setToastMessage(`Notification armed for ${item.title}`);
  };

  const openJobModal = (prefillTitle = "", prefillBeat = "") => {
    setJobDraft((prev) => ({
      ...prev,
      details: prefillTitle
        ? `${prefillTitle}${prefillBeat ? ` (${prefillBeat})` : ""}`
        : prev.details,
    }));
    setJobModalOpen(true);
  };

  const handleQueueJob = (e: React.FormEvent) => {
    e.preventDefault();
    const prefix =
      jobDraft.brand === "E-FWD"
        ? "EFWD"
        : jobDraft.brand === "Bunkered"
        ? "BUNK"
        : jobDraft.brand === "Scots Mag"
        ? "SM"
        : "EV";
    const ref = `${prefix}-20261215-${Math.random().toString(36).slice(2, 6).toUpperCase()}`;
    setQueuedJobs((prev) => [
      {
        reference: ref,
        brand: jobDraft.brand,
        bookingType: jobDraft.bookingType,
        date: jobDraft.date,
        details: jobDraft.details,
      },
      ...prev,
    ]);
    setJobModalOpen(false);
    setJobDraft((prev) => ({ ...prev, details: "" }));
    setToastMessage(`Queued job draft ${ref} for evbooking.link`);
  };

  const estimatedStorageMb = (indexedArticlesCount * 1.1) / 1024;
  const dailyWrites = Math.round(
    cronRunsPerDay * 40 * (1 - unchangedSkipRate / 100)
  );
  const dailyReads = cronRunsPerDay * 250 + 420;

  const calendarDays = [
    "2026-12-14",
    "2026-12-15",
    "2026-12-16",
    "2026-12-17",
    "2026-12-18",
    "2026-12-19",
    "2026-12-20",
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
            <div>
              <div className="flex items-center gap-2">
                <h1 className="font-display-ev text-xl font-bold tracking-tight text-[#18181b]">
                  Energy Editorial Hub
                </h1>
                <span className="rounded bg-[#f6f5f2] px-2 py-0.5 text-[11px] font-semibold text-[#52525b] border border-[#e5e2dc]">
                  editorial.evbooking.link
                </span>
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {hasHubAccess && (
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

            <label className="flex items-center gap-1.5 rounded-md border border-[#e5e2dc] bg-[#f6f5f2] px-2 py-1 text-[11px] font-semibold text-[#18181b]">
              <span>Role:</span>
              <select
                value={authGroup}
                onChange={(e) => {
                  const nextGroup = e.target.value as SharedAuthGroup;
                  setAuthGroup(nextGroup);
                  if (
                    activeTab === "costs" &&
                    !canAccessLiveCostData(nextGroup)
                  ) {
                    setActiveTab("radar");
                  }
                }}
                className="bg-transparent font-bold text-[#f04c23] focus:outline-none"
              >
                {SHARED_AUTH_GROUPS.map((g) => (
                  <option key={g} value={g}>
                    {g}
                  </option>
                ))}
              </select>
            </label>

            {canBookJob && (
              <button
                type="button"
                onClick={() => openJobModal()}
                className="rounded-md bg-[#18181b] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#27272a]"
              >
                + Book a Job
              </button>
            )}
          </div>
        </div>

        <div className="border-t border-[#e5e2dc] bg-[#faf9f6] px-4 py-1.5 text-[11px] text-[#52525b] sm:px-6">
          <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-2">
            <span>
              Shared <code>.evbooking.link</code> session scope:{" "}
              <strong className="text-[#18181b]">{authGroup}</strong>
              {authGroup === "EDITORIAL" &&
                " — Event Archive & Member Hub hidden; Book a Job active."}
              {authGroup === "EVENTS" &&
                " — Editorial Hub hidden for EVENTS users."}
              {(authGroup === "ADMIN" || authGroup === "AV_STAFF") &&
                " — Full Editorial Hub & Live Cost & Data access."}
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
        {!hasHubAccess ? (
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
                    onChange={(e) => setParliamentFilter(e.target.value)}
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
                    onChange={(e) => setBeatFilter(e.target.value)}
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
                    December 2026 Schedule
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
                      No seeded items on this date. Select 2026-12-15 or 2026-12-16 to inspect sessions.
                    </p>
                  ) : (
                    itemsForSelectedDate.map((item) => (
                      <div
                        key={item.id}
                        className="rounded-lg border border-[#e5e2dc] bg-[#faf9f6] p-3.5 space-y-2"
                      >
                        <div className="flex items-center justify-between gap-2 text-[11px]">
                          <span className="font-bold text-[#f04c23]">{item.chamberOrBody}</span>
                          <span className="text-[#52525b]">{item.timeWindow}</span>
                        </div>
                        <div className="text-sm font-bold text-[#18181b]">{item.title}</div>
                        <p className="text-xs text-[#52525b]">{item.detailSummary}</p>
                      </div>
                    ))
                  )}
                </div>
              </div>
            ) : (
              <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
                <div className="lg:col-span-2 space-y-3">
                  {filteredRadarItems.length === 0 ? (
                    <div className="rounded-xl border border-[#e5e2dc] bg-white p-6 text-xs text-[#52525b]">
                      No matching parliamentary items found for current filters.
                    </div>
                  ) : (
                    filteredRadarItems.map((item) => {
                      const isWatched = watchedIds.includes(item.id);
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

                          <h3 className="text-base font-bold text-[#18181b]">{item.title}</h3>
                          <p className="text-xs text-[#52525b]">{item.detailSummary}</p>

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
                              {canBookJob && (
                                <button
                                  type="button"
                                  onClick={() => openJobModal(item.title, item.beat)}
                                  className="rounded border border-[#e5e2dc] bg-[#f6f5f2] px-2.5 py-1 text-[11px] font-semibold text-[#18181b] hover:bg-[#eae7e1]"
                                >
                                  Book Coverage
                                </button>
                              )}
                              <button
                                type="button"
                                onClick={() => toggleWatchItem(item)}
                                className={`rounded px-2.5 py-1 text-[11px] font-semibold ${
                                  isWatched
                                    ? "bg-[#18181b] text-white"
                                    : "border border-[#e5e2dc] bg-white text-[#18181b]"
                                }`}
                              >
                                {isWatched ? "Watching Alert" : "Watch Alert"}
                              </button>
                            </div>
                          </div>
                        </article>
                      );
                    })
                  )}
                </div>

                <aside className="rounded-xl border border-[#e5e2dc] bg-white p-4 h-fit space-y-2.5">
                  <h3 className="text-xs font-bold uppercase tracking-wider text-[#18181b]">
                    Reporter Alert Log
                  </h3>
                  <p className="text-[11px] text-[#52525b]">
                    Uses browser notifications when permitted and records alerts here.
                  </p>
                  <ul className="space-y-2 text-[11px]">
                    {alertLog.map((entry, idx) => (
                      <li
                        key={`${idx}-${entry}`}
                        className="rounded-md bg-[#f6f5f2] p-2 text-[#18181b]"
                      >
                        {entry}
                      </li>
                    ))}
                  </ul>
                </aside>
              </div>
            )}
          </section>
        ) : activeTab === "search" ? (
          <section className="space-y-5">
            <div>
              <h2 className="font-display-ev text-2xl font-bold text-[#18181b]">
                EnergyVoice.com Search
              </h2>
              <p className="text-xs text-[#52525b]">
                Natural-language and keyword search across EnergyVoice.com coverage, including 2-character tickers such as <code>BP</code>.
              </p>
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
                  placeholder='Try "BP", "SSE", "NESO grid delays", or "Grangemouth transition"'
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
                  <option value="North Sea / E&P">North Sea / E&amp;P</option>
                  <option value="Energy Transition">Energy Transition</option>
                  <option value="Policy & Markets">Policy &amp; Markets</option>
                </select>
              </div>
            </div>

            <div className="space-y-3">
              {filteredEvArticles.map((article) => (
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
              ))}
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
          </section>
        )}

        {queuedJobs.length > 0 && (
          <section className="mt-6 rounded-xl border border-[#e5e2dc] bg-white p-4 space-y-2">
            <h3 className="text-xs font-bold uppercase tracking-wider text-[#18181b]">
              Queued Editorial Job Drafts ({queuedJobs.length})
            </h3>
            <ul className="space-y-1.5 text-xs">
              {queuedJobs.map((j) => (
                <li
                  key={j.reference}
                  className="flex flex-wrap items-center justify-between gap-2 rounded bg-[#f6f5f2] px-3 py-2"
                >
                  <span>
                    <strong className="text-[#f04c23]">{j.reference}</strong> &bull; {j.brand} &bull;{" "}
                    {j.bookingType} ({j.date}) — {j.details}
                  </span>
                </li>
              ))}
            </ul>
          </section>
        )}
      </main>

      {jobModalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
        >
          <div className="w-full max-w-md rounded-xl border border-[#e5e2dc] bg-white p-5 space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="font-display-ev text-xl font-bold text-[#18181b]">
                Book an Editorial Job
              </h2>
              <button
                type="button"
                onClick={() => setJobModalOpen(false)}
                className="rounded border border-[#e5e2dc] px-2 py-1 text-xs font-semibold"
              >
                Close
              </button>
            </div>

            <form onSubmit={handleQueueJob} className="space-y-3 text-xs">
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block font-semibold mb-1">Brand</label>
                  <select
                    value={jobDraft.brand}
                    onChange={(e) =>
                      setJobDraft((prev) => ({
                        ...prev,
                        brand: e.target.value as JobBookingDraft["brand"],
                      }))
                    }
                    className="w-full rounded border border-[#e5e2dc] bg-[#f6f5f2] px-2.5 py-2"
                  >
                    <option value="Energy Voice">Energy Voice (EV-)</option>
                    <option value="E-FWD">E-FWD (EFWD-)</option>
                    <option value="Bunkered">Bunkered (BUNK-)</option>
                    <option value="Scots Mag">Scots Mag (SM-)</option>
                  </select>
                </div>
                <div>
                  <label className="block font-semibold mb-1">Date</label>
                  <input
                    type="date"
                    required
                    value={jobDraft.date}
                    onChange={(e) =>
                      setJobDraft((prev) => ({ ...prev, date: e.target.value }))
                    }
                    className="w-full rounded border border-[#e5e2dc] bg-[#f6f5f2] px-2.5 py-2"
                  />
                </div>
              </div>

              <div>
                <label className="block font-semibold mb-1">Booking Type</label>
                <select
                  value={jobDraft.bookingType}
                  onChange={(e) =>
                    setJobDraft((prev) => ({
                      ...prev,
                      bookingType: e.target.value as JobBookingDraft["bookingType"],
                    }))
                  }
                  className="w-full rounded border border-[#e5e2dc] bg-[#f6f5f2] px-2.5 py-2"
                >
                  <option value="Event Coverage">Event Coverage</option>
                  <option value="Interview">Interview</option>
                  <option value="Record and Edit">Record and Edit</option>
                  <option value="Podcast Recording">Podcast Recording</option>
                </select>
              </div>

              <div>
                <label className="block font-semibold mb-1">Brief / Topic</label>
                <textarea
                  rows={3}
                  required
                  value={jobDraft.details}
                  onChange={(e) =>
                    setJobDraft((prev) => ({ ...prev, details: e.target.value }))
                  }
                  className="w-full rounded border border-[#e5e2dc] bg-[#f6f5f2] px-2.5 py-2"
                />
              </div>

              <div className="flex justify-end gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setJobModalOpen(false)}
                  className="rounded border border-[#e5e2dc] px-3 py-1.5 font-semibold"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="rounded bg-[#f04c23] px-3.5 py-1.5 font-bold text-white"
                >
                  Queue Job
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
