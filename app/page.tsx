"use client";

export const runtime = "edge";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  HubNavBar,
  INITIAL_RADAR_ITEMS,
  ParliamentFilterKey,
  RadarItem,
  WATCHLIST_STORAGE_KEY,
  WatchAssignment,
  addDaysToIsoDate,
  formatMonthYearUk,
  formatUkShortDate,
  getEndOfMonthIso,
  getGridClassForCount,
  getNextMonthRangeIso,
  getParliamentBucket,
  scoreRadarItemAgainstTerms,
  getUkTodayIsoDate,
  getWeekEndIsoUk,
  resolveReviewSourceUrl,
  triggerBrowserNotification,
  useEditorialSession,
} from "@/lib/editorial-hub";

export default function EditorialHubHomePage() {
  const { user, authChecked } = useEditorialSession();

  const [regionFilter, setRegionFilter] = useState<string>("All");
  const [categoryFilter, setCategoryFilter] = useState<string>("All");
  const [notificationBanner, setNotificationBanner] = useState<string | null>(
    null
  );
  const [radarItems, setRadarItems] = useState<RadarItem[]>(INITIAL_RADAR_ITEMS);

  useEffect(() => {
    let cancelled = false;
    const cacheKey = "ev-live-radar-cache-v1";
    const ttlMs = 10 * 60 * 1000;

    try {
      const raw = sessionStorage.getItem(cacheKey);
      if (raw) {
        const parsed = JSON.parse(raw) as { ts?: number; items?: RadarItem[] };
        if (parsed.ts && Date.now() - parsed.ts < ttlMs && Array.isArray(parsed.items)) {
          setRadarItems(parsed.items);
          return;
        }
      }
    } catch {
      // Ignore storage errors
    }

    fetch("/api/radar-feed", { credentials: "include" })
      .then((res) => (res.ok ? res.json() : null))
      .then((data: { items?: RadarItem[] } | null) => {
        if (cancelled || !Array.isArray(data?.items)) return;
        setRadarItems(data.items);
        try {
          sessionStorage.setItem(
            cacheKey,
            JSON.stringify({ ts: Date.now(), items: data.items })
          );
        } catch {
          // Ignore storage errors
        }
      })
      .catch(() => {
        // Keep current list on transient fetch failure
      });
    return () => {
      cancelled = true;
    };
  }, []);
  const [watchList, setWatchList] = useState<WatchAssignment[]>([]);
  const [selectedEvent, setSelectedEvent] = useState<RadarItem | null>(null);

  const [pastSearchQuery, setPastSearchQuery] = useState<string>("");
  const [parliamentFilter, setParliamentFilter] =
    useState<ParliamentFilterKey>("ALL");
  const [useAiNl, setUseAiNl] = useState<boolean>(true);
  const [nlExpandedTerms, setNlExpandedTerms] = useState<string[]>([]);
  const [nlIntentNote, setNlIntentNote] = useState<string | null>(null);
  const [nlLoading, setNlLoading] = useState<boolean>(false);

  const todayIso = getUkTodayIsoDate();
  const tomorrowIso = addDaysToIsoDate(todayIso, 1);
  const weekEndIso = getWeekEndIsoUk(todayIso);
  const endOfMonthIso = getEndOfMonthIso(todayIso);
  const nextMonthRange = getNextMonthRangeIso(todayIso);

  const persistWatchList = useCallback((next: WatchAssignment[]) => {
    setWatchList(next);
    try {
      localStorage.setItem(WATCHLIST_STORAGE_KEY, JSON.stringify(next));
    } catch {
      // Ignore storage errors
    }
  }, []);

  useEffect(() => {
    try {
      const saved = localStorage.getItem(WATCHLIST_STORAGE_KEY);
      if (saved) {
        const parsed = JSON.parse(saved) as WatchAssignment[];
        if (Array.isArray(parsed)) {
          const activeOnly = parsed.filter((entry) => {
            const expiry = entry.expiresOnDateIso || entry.itemDateIso;
            return !expiry || expiry >= todayIso;
          });
          setWatchList(activeOnly);
          if (activeOnly.length !== parsed.length) {
            localStorage.setItem(
              WATCHLIST_STORAGE_KEY,
              JSON.stringify(activeOnly)
            );
          }
        }
      }
    } catch {
      // Ignore storage errors
    }
  }, [todayIso]);

  const handleToggleSubscribe = async (item: RadarItem) => {
    if (!user) return;
    const existingIdx = watchList.findIndex(
      (w) => w.itemId === item.id && w.userId === user.id
    );
    if (existingIdx >= 0) {
      persistWatchList(watchList.filter((_, idx) => idx !== existingIdx));
      setNotificationBanner(`Unsubscribed from "${item.title}".`);
    } else {
      const entry: WatchAssignment = {
        id: `${item.id}-${user.id}`,
        itemId: item.id,
        itemTitle: item.title,
        itemDateIso: item.dateIso,
        itemSource: item.source,
        itemUrl: resolveReviewSourceUrl(item),
        userId: user.id,
        userName: user.name,
        userRole: user.role,
        subscribedAt: new Date().toISOString(),
        expiresOnDateIso: item.dateIso,
      };
      persistWatchList([entry, ...watchList]);
      await triggerBrowserNotification(
        `Subscribed: ${item.title}`,
        `${formatUkShortDate(item.dateIso)} · ${item.timeLabel} (${item.source})`
      );
      setNotificationBanner(
        `Subscribed to "${item.title}" — clears at end of day (${item.dateIso}).`
      );
    }
  };

  const handleRemoveWatchEntry = (watchId: string) => {
    persistWatchList(watchList.filter((w) => w.id !== watchId));
  };

  const categories = useMemo(() => {
    const set = new Set<string>(["All"]);
    for (const item of radarItems) {
      if (item.category) set.add(item.category);
    }
    return Array.from(set);
  }, [radarItems]);

  const filteredItems = useMemo(() => {
    return radarItems.filter((item) => {
      if (regionFilter !== "All" && (item.region || "UK") !== regionFilter) {
        return false;
      }
      if (categoryFilter !== "All" && item.category !== categoryFilter) {
        return false;
      }
      return true;
    });
  }, [radarItems, regionFilter, categoryFilter]);

  // Includes all items scheduled for today, including earlier in the day
  const todayItems = useMemo(
    () =>
      filteredItems
        .filter((i) => i.dateIso === todayIso)
        .sort((a, b) => a.timeLabel.localeCompare(b.timeLabel)),
    [filteredItems, todayIso]
  );

  const tomorrowItems = useMemo(
    () => filteredItems.filter((i) => i.dateIso === tomorrowIso),
    [filteredItems, tomorrowIso]
  );

  const restOfWeekItems = useMemo(
    () =>
      filteredItems.filter(
        (i) => i.dateIso > tomorrowIso && i.dateIso <= weekEndIso
      ),
    [filteredItems, tomorrowIso, weekEndIso]
  );

  const restOfMonthItems = useMemo(
    () =>
      filteredItems.filter(
        (i) => i.dateIso > weekEndIso && i.dateIso <= endOfMonthIso
      ),
    [filteredItems, weekEndIso, endOfMonthIso]
  );

  const nextMonthItems = useMemo(
    () =>
      filteredItems.filter(
        (i) =>
          i.dateIso >= nextMonthRange.startIso &&
          i.dateIso <= nextMonthRange.endIso
      ),
    [filteredItems, nextMonthRange]
  );

  const furtherMonthGroups = useMemo(() => {
    const later = filteredItems.filter((i) => i.dateIso > nextMonthRange.endIso);
    const map = new Map<string, RadarItem[]>();
    for (const item of later) {
      const ym = item.dateIso.slice(0, 7);
      const list = map.get(ym) || [];
      list.push(item);
      map.set(ym, list);
    }
    return Array.from(map.entries()).sort((a, b) => a[0].localeCompare(b[0]));
  }, [filteredItems, nextMonthRange.endIso]);

  useEffect(() => {
    const trimmed = pastSearchQuery.trim();
    if (trimmed.length < 2) {
      setNlExpandedTerms([]);
      setNlIntentNote(null);
      return;
    }

    let cancelled = false;
    const timer = setTimeout(() => {
      setNlLoading(true);
      fetch("/api/nl-search", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({ query: trimmed, useAi: useAiNl }),
      })
        .then((res) => (res.ok ? res.json() : null))
        .then(
          (
            data: {
              expandedTerms?: string[];
              parliament?: ParliamentFilterKey;
              intentSummary?: string;
            } | null
          ) => {
            if (cancelled || !data) return;
            setNlExpandedTerms(
              Array.isArray(data.expandedTerms) ? data.expandedTerms : []
            );
            setNlIntentNote(data.intentSummary || null);
            if (
              data.parliament &&
              data.parliament !== "ALL" &&
              parliamentFilter === "ALL"
            ) {
              setParliamentFilter(data.parliament);
            }
          }
        )
        .catch(() => {
          // Ignore network errors
        })
        .finally(() => {
          if (!cancelled) setNlLoading(false);
        });
    }, 220);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [pastSearchQuery, useAiNl, parliamentFilter]);

  const previousEventsFiltered = useMemo(() => {
    const tokens = pastSearchQuery
      .trim()
      .toLowerCase()
      .split(/\s+/)
      .filter(Boolean);

    const nowLondon = new Date();
    const currentHm = new Intl.DateTimeFormat("en-GB", {
      timeZone: "Europe/London",
      hour: "2-digit",
      minute: "2-digit",
      hour12: false,
    }).format(nowLondon);

    const hasQuery =
      pastSearchQuery.trim().length > 0 || nlExpandedTerms.length > 0;

    return radarItems
      .filter((item) => {
        if (item.dateIso < todayIso) return true;
        if (item.dateIso === todayIso) {
          const matchHm = item.timeLabel.match(/(\d{1,2}:\d{2})/);
          if (matchHm) {
            const hhmm = matchHm[1].padStart(5, "0");
            return hhmm <= currentHm;
          }
        }
        return false;
      })
      .filter((item) => {
        if (parliamentFilter !== "ALL") {
          return getParliamentBucket(item) === parliamentFilter;
        }
        return true;
      })
      .map((item) => ({
        item,
        score: scoreRadarItemAgainstTerms(item, pastSearchQuery, nlExpandedTerms),
      }))
      .filter(({ score }) => (!hasQuery ? true : score > 0))
      .sort((a, b) => {
        if (hasQuery && b.score !== a.score) return b.score - a.score;
        if (b.item.dateIso !== a.item.dateIso) {
          return b.item.dateIso.localeCompare(a.item.dateIso);
        }
        return b.item.timeLabel.localeCompare(a.item.timeLabel);
      })
      .map(({ item }) => item);
  }, [radarItems, todayIso, parliamentFilter, pastSearchQuery, nlExpandedTerms]);

  const renderEventCard = (item: RadarItem) => {
    const subscribers = watchList.filter((w) => w.itemId === item.id);
    const isSubscribedByMe = Boolean(
      user && subscribers.some((w) => w.userId === user.id)
    );
    const reviewHref = resolveReviewSourceUrl(item);
    const hasDirectStream = Boolean(item.liveStreamUrl);

    return (
      <article
        key={item.id}
        className="ev-radar-card"
        onClick={() => setSelectedEvent(item)}
        style={{ cursor: "pointer" }}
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
              {item.region && (
                <span
                  className="ev-action-btn"
                  style={{ padding: "2px 7px", fontSize: "10px" }}
                >
                  {item.region}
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
          {subscribers.length > 0 && (
            <div
              style={{
                fontSize: "11px",
                color: "var(--color-text-subtle)",
                fontWeight: 600,
              }}
            >
              Subscribed:{" "}
              <span style={{ color: "var(--color-text-main)" }}>
                {subscribers.map((w) => w.userName).join(", ")}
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
            onClick={(e) => e.stopPropagation()}
          >
            <button
              type="button"
              onClick={() => handleToggleSubscribe(item)}
              className={`ev-watch-btn ${
                isSubscribedByMe ? "ev-watch-btn-active" : ""
              }`}
            >
              {isSubscribedByMe
                ? `Subscribed (${subscribers.length})`
                : `Subscribe${
                    subscribers.length > 0 ? ` (${subscribers.length})` : ""
                  }`}
            </button>

            <a
              href={reviewHref}
              target="_blank"
              rel="noopener noreferrer"
              className="ev-source-link-btn"
            >
              {hasDirectStream ? "Watch Live Stream" : "Review Source"}
            </a>
          </div>
        </div>
      </article>
    );
  };

  const renderSectionBlock = (
    title: string,
    items: RadarItem[],
    emptyText: string,
    maxCols: 2 | 3 = 3
  ) => (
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
        <span>{title}</span>
        <span className="ev-user-badge tabular-nums">{items.length}</span>
      </h2>
      {items.length === 0 ? (
        <div
          style={{
            padding: "14px",
            borderRadius: "6px",
            border: "1px solid var(--color-border)",
            fontSize: "13px",
            color: "var(--color-text-subtle)",
          }}
        >
          {emptyText}
        </div>
      ) : (
        <div className={getGridClassForCount(items.length, maxCols)}>
          {items.map((item) => renderEventCard(item))}
        </div>
      )}
    </div>
  );

  return (
    <div style={{ minHeight: "100vh" }}>
      <HubNavBar user={user} activePage="radar" watchCount={watchList.length} />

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
              style={{ padding: "9px 16px", fontSize: "13px" }}
            >
              Go to EVBooking.link Login
            </a>
          </div>
        </main>
      ) : (
        <main className="ev-dashboard-wrap">
          {notificationBanner && (
            <div
              role="status"
              style={{
                padding: "10px 14px",
                borderRadius: "6px",
                backgroundColor: "var(--color-bg-card)",
                border: "1px solid var(--color-border-strong)",
                fontSize: "12px",
                fontWeight: 600,
                display: "flex",
                justifyContent: "space-between",
                alignItems: "center",
                gap: "10px",
              }}
            >
              <span>{notificationBanner}</span>
              <button
                type="button"
                onClick={() => setNotificationBanner(null)}
                className="ev-action-btn"
              >
                Dismiss
              </button>
            </div>
          )}

          {/* Shared Watch List Visible to All Users on Homepage (clears at end of day) */}
          <section
            id="desk-watch-list"
            aria-label="Subscribed Watch List"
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
                  Click <strong>Subscribe</strong> on any live event card for
                  browser alerts; items automatically clear at the end of their
                  event day.
                </p>
              </div>
              <span className="ev-user-badge tabular-nums">
                {watchList.length} Subscribed Event
                {watchList.length === 1 ? "" : "s"}
              </span>
            </div>

            {watchList.length > 0 && (
              <div className={getGridClassForCount(watchList.length, 3)}>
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
                        Stream / Source
                      </a>
                      {entry.userId === user.id && (
                        <button
                          type="button"
                          onClick={() => handleRemoveWatchEntry(entry.id)}
                          className="ev-action-btn"
                        >
                          Unsubscribe
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>

          {/* Editorial Radar Sections */}
          <section className="ev-section-panel" aria-label="Editorial Radar">
            <div
              style={{
                display: "flex",
                flexWrap: "wrap",
                alignItems: "center",
                justifyContent: "space-between",
                gap: "12px",
                marginBottom: "20px",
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
                  UK Clock ({todayIso}) · UK Parliament, Scottish Parliament
                  &amp; Welsh Parliament (Senedd)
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
                  aria-label="Filter by nation or parliament"
                  value={regionFilter}
                  onChange={(e) => setRegionFilter(e.target.value)}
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
                  <option value="All">All Parliaments</option>
                  <option value="UK">UK Parliament</option>
                  <option value="Scotland">Scottish Parliament</option>
                  <option value="Wales">Welsh Parliament (Senedd)</option>
                </select>

                <select
                  aria-label="Filter by topic"
                  value={categoryFilter}
                  onChange={(e) => setCategoryFilter(e.target.value)}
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
              </div>
            </div>

            <div
              style={{
                display: "flex",
                flexDirection: "column",
                gap: "24px",
              }}
            >
              {renderSectionBlock(
                `Today (${formatUkShortDate(todayIso)})`,
                todayItems,
                "No live parliamentary events scheduled for today."
              )}

              {renderSectionBlock(
                `Tomorrow (${formatUkShortDate(tomorrowIso)})`,
                tomorrowItems,
                "No live parliamentary events scheduled for tomorrow."
              )}

              {renderSectionBlock(
                "Rest of This Week",
                restOfWeekItems,
                "No additional live parliamentary events scheduled for the rest of this week."
              )}

              {renderSectionBlock(
                `Rest of ${formatMonthYearUk(todayIso.slice(0, 7))}`,
                restOfMonthItems,
                "No further live parliamentary events scheduled through the end of the current month."
              )}

              {renderSectionBlock(
                nextMonthRange.label,
                nextMonthItems,
                `No live parliamentary events scheduled yet for ${nextMonthRange.label}.`
              )}

              {furtherMonthGroups.map(([ym, items]) =>
                renderSectionBlock(
                  formatMonthYearUk(ym),
                  items,
                  `No live parliamentary events scheduled for ${formatMonthYearUk(ym)}.`
                )
              )}
            </div>
          </section>

          {/* Search Previous Events Section at Bottom with ScotParl / UK Parl / Wales Filters */}
          <section
            id="search-previous-events"
            aria-label="Search Previous Events"
            className="ev-section-panel"
          >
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
                <h2 style={{ fontSize: "18px", fontWeight: 700, margin: 0 }}>
                  Search Previous Events
                </h2>
                <p
                  style={{
                    fontSize: "13px",
                    color: "var(--color-text-subtle)",
                    margin: "3px 0 0",
                  }}
                >
                  Search past parliamentary sessions and earlier-day items,
                  filtered across ScotParl, UK Parl, and Wales.
                </p>
              </div>

              <div style={{ display: "flex", gap: "6px", flexWrap: "wrap" }}>
                {(
                  [
                    { id: "ALL", label: "All Previous" },
                    { id: "SCOT_PARL", label: "ScotParl" },
                    { id: "UK_PARL", label: "UK Parl" },
                    { id: "WELSH_PARL", label: "Wales" },
                  ] as { id: ParliamentFilterKey; label: string }[]
                ).map((pill) => (
                  <button
                    key={pill.id}
                    type="button"
                    onClick={() => setParliamentFilter(pill.id)}
                    className={`ev-nav-btn ${
                      parliamentFilter === pill.id ? "ev-nav-btn-active" : ""
                    }`}
                    style={{ border: "1px solid var(--color-border)" }}
                  >
                    {pill.label}
                  </button>
                ))}
              </div>
            </div>

            <div
              style={{
                display: "flex",
                flexDirection: "column",
                gap: "8px",
                marginBottom: "16px",
              }}
            >
              <div
                style={{
                  display: "flex",
                  gap: "10px",
                  flexWrap: "wrap",
                  alignItems: "center",
                }}
              >
                <input
                  type="search"
                  value={pastSearchQuery}
                  onChange={(e) => setPastSearchQuery(e.target.value)}
                  placeholder="Natural language or keyword search (e.g. 'grangemouth heat scrutiny' or 'jackdaw')..."
                  aria-label="Search previous events"
                  style={{
                    flex: "1 1 280px",
                    padding: "8px 12px",
                    borderRadius: "var(--radius-sm)",
                    border: "1px solid var(--color-border-strong)",
                    backgroundColor: "var(--color-bg-card)",
                    fontSize: "13px",
                  }}
                />
                <button
                  type="button"
                  onClick={() => setUseAiNl((prev) => !prev)}
                  className={`ev-watch-btn ${useAiNl ? "ev-watch-btn-active" : ""}`}
                >
                  {useAiNl ? "AI Assist: ON" : "AI Assist: OFF"}
                </button>
                {pastSearchQuery.trim() && (
                  <button
                    type="button"
                    onClick={() => {
                      setPastSearchQuery("");
                      setNlExpandedTerms([]);
                      setNlIntentNote(null);
                    }}
                    className="ev-action-btn"
                  >
                    Clear
                  </button>
                )}
              </div>

              {(nlLoading || nlIntentNote) && (
                <div
                  style={{
                    fontSize: "12px",
                    color: "var(--color-text-subtle)",
                  }}
                >
                  {nlLoading
                    ? "Interpreting natural language query..."
                    : nlIntentNote}
                </div>
              )}
            </div>

            {previousEventsFiltered.length === 0 ? (
              <div
                style={{
                  padding: "14px",
                  borderRadius: "6px",
                  border: "1px solid var(--color-border)",
                  fontSize: "13px",
                  color: "var(--color-text-subtle)",
                }}
              >
                No previous parliamentary events match the selected filter or
                search.
              </div>
            ) : (
              <div
                className={getGridClassForCount(previousEventsFiltered.length, 3)}
              >
                {previousEventsFiltered.map((item) => renderEventCard(item))}
              </div>
            )}
          </section>
        </main>
      )}

      {selectedEvent && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="event-detail-title"
          onClick={() => setSelectedEvent(null)}
          style={{
            position: "fixed",
            inset: 0,
            backgroundColor: "rgba(24, 24, 27, 0.55)",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            padding: "16px",
            zIndex: 200,
          }}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            style={{
              width: "100%",
              maxWidth: "620px",
              backgroundColor: "var(--color-bg-card)",
              border: "1px solid var(--color-border)",
              borderRadius: "var(--radius-md)",
              padding: "22px",
              display: "flex",
              flexDirection: "column",
              gap: "14px",
              boxShadow: "0 12px 32px rgba(0, 0, 0, 0.18)",
            }}
          >
            <div
              style={{
                display: "flex",
                justifyContent: "space-between",
                alignItems: "flex-start",
                gap: "12px",
              }}
            >
              <div>
                <div
                  style={{
                    display: "flex",
                    flexWrap: "wrap",
                    gap: "6px",
                    marginBottom: "8px",
                  }}
                >
                  {selectedEvent.region && (
                    <span className="ev-action-btn">
                      {selectedEvent.region}
                    </span>
                  )}
                  <span className="ev-user-badge">{selectedEvent.category}</span>
                  <span
                    className="tabular-nums"
                    style={{
                      fontSize: "12px",
                      fontWeight: 600,
                      color: "var(--color-text-subtle)",
                    }}
                  >
                    {formatUkShortDate(selectedEvent.dateIso)} ·{" "}
                    {selectedEvent.timeLabel}
                  </span>
                </div>
                <h2
                  id="event-detail-title"
                  style={{ fontSize: "18px", fontWeight: 700, margin: 0 }}
                >
                  {selectedEvent.title}
                </h2>
              </div>

              <button
                type="button"
                onClick={() => setSelectedEvent(null)}
                className="ev-action-btn"
              >
                Close
              </button>
            </div>

            <div
              style={{
                display: "grid",
                gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))",
                gap: "10px",
                padding: "12px",
                borderRadius: "6px",
                backgroundColor: "var(--color-bg-subtle)",
                border: "1px solid var(--color-border)",
                fontSize: "12px",
              }}
            >
              <div>
                <strong>Source:</strong> {selectedEvent.source}
              </div>
              <div>
                <strong>Body / Committee:</strong>{" "}
                {selectedEvent.committeeOrBody || selectedEvent.source}
              </div>
              <div>
                <strong>Location:</strong> {selectedEvent.location || "UK"}
              </div>
              <div className="tabular-nums">
                <strong>Date / Time:</strong> {selectedEvent.dateIso} (
                {selectedEvent.timeLabel})
              </div>
            </div>

            <p
              style={{
                fontSize: "14px",
                lineHeight: 1.55,
                margin: 0,
                color: "var(--color-text-main)",
              }}
            >
              {selectedEvent.summary}
            </p>

            {selectedEvent.briefingNotes &&
              selectedEvent.briefingNotes.length > 0 && (
                <div>
                  <div
                    style={{
                      fontSize: "12px",
                      fontWeight: 700,
                      marginBottom: "6px",
                    }}
                  >
                    Editorial Briefing Notes
                  </div>
                  <ul
                    style={{
                      margin: 0,
                      paddingLeft: "18px",
                      fontSize: "13px",
                      color: "var(--color-text-subtle)",
                      lineHeight: 1.5,
                    }}
                  >
                    {selectedEvent.briefingNotes.map((note, i) => (
                      <li key={i}>{note}</li>
                    ))}
                  </ul>
                </div>
              )}

            <div
              style={{
                display: "flex",
                flexWrap: "wrap",
                justifyContent: "space-between",
                alignItems: "center",
                gap: "10px",
                paddingTop: "12px",
                borderTop: "1px solid var(--color-border)",
              }}
            >
              {user && (
                <button
                  type="button"
                  onClick={() => handleToggleSubscribe(selectedEvent)}
                  className="ev-watch-btn ev-watch-btn-active"
                >
                  {watchList.some(
                    (w) => w.itemId === selectedEvent.id && w.userId === user.id
                  )
                    ? "Subscribed (Click to Unsubscribe)"
                    : "Subscribe for Browser Alert"}
                </button>
              )}

              <a
                href={resolveReviewSourceUrl(selectedEvent)}
                target="_blank"
                rel="noopener noreferrer"
                className="ev-source-link-btn"
              >
                {selectedEvent.liveStreamUrl
                  ? "Watch Live Stream"
                  : "Review Source"}
              </a>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
