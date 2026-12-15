"use client";

export const runtime = "edge";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  HubNavBar,
  INITIAL_RADAR_ITEMS,
  RadarItem,
  WATCHLIST_STORAGE_KEY,
  WatchAssignment,
  addDaysToIsoDate,
  formatMonthYearUk,
  formatUkShortDate,
  getEndOfMonthIso,
  getGridClassForCount,
  getNextMonthRangeIso,
  getUkTodayIsoDate,
  getWeekEndIsoUk,
  triggerBrowserNotification,
  useEditorialSession,
} from "@/lib/editorial-hub";

export default function EditorialHubHomePage() {
  const { user, authChecked } = useEditorialSession();

  const [regionFilter, setRegionFilter] = useState<string>("All");
  const [categoryFilter, setCategoryFilter] = useState<string>("All");
  const [showAlertsOnly, setShowAlertsOnly] = useState<boolean>(false);
  const [notificationBanner, setNotificationBanner] = useState<string | null>(
    null
  );
  const [radarItems] = useState<RadarItem[]>(INITIAL_RADAR_ITEMS);
  const [watchList, setWatchList] = useState<WatchAssignment[]>([]);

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
        itemUrl: item.url,
        userId: user.id,
        userName: user.name,
        userRole: user.role,
        subscribedAt: new Date().toISOString(),
      };
      persistWatchList([entry, ...watchList]);
      await triggerBrowserNotification(
        `Subscribed: ${item.title}`,
        `${formatUkShortDate(item.dateIso)} · ${item.timeLabel} (${item.source})`
      );
      setNotificationBanner(
        `Subscribed to "${item.title}" — browser alert enabled.`
      );
    }
  };

  const handleRemoveWatchEntry = (watchId: string) => {
    persistWatchList(watchList.filter((w) => w.id !== watchId));
  };

  const todayIso = getUkTodayIsoDate();
  const tomorrowIso = addDaysToIsoDate(todayIso, 1);
  const weekEndIso = getWeekEndIsoUk(todayIso);
  const endOfMonthIso = getEndOfMonthIso(todayIso);
  const nextMonthRange = getNextMonthRangeIso(todayIso);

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
      if (
        showAlertsOnly &&
        item.alertLevel !== "HIGH" &&
        item.alertLevel !== "WATCH"
      ) {
        return false;
      }
      return true;
    });
  }, [radarItems, regionFilter, categoryFilter, showAlertsOnly]);

  const todayItems = useMemo(
    () => filteredItems.filter((i) => i.dateIso === todayIso),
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
      const ym = item.dateIso.slice(0, 7); // YYYY-MM
      const list = map.get(ym) || [];
      list.push(item);
      map.set(ym, list);
    }
    return Array.from(map.entries()).sort((a, b) => a[0].localeCompare(b[0]));
  }, [filteredItems, nextMonthRange.endIso]);

  const activeAlerts = useMemo(
    () =>
      radarItems.filter(
        (i) =>
          i.dateIso >= todayIso &&
          (i.alertLevel === "HIGH" || i.alertLevel === "WATCH")
      ),
    [radarItems, todayIso]
  );

  const renderEventCard = (item: RadarItem) => {
    const subscribers = watchList.filter((w) => w.itemId === item.id);
    const isSubscribedByMe = Boolean(
      user && subscribers.some((w) => w.userId === user.id)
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
              {item.region && (
                <span className="ev-action-btn" style={{ padding: "2px 7px", fontSize: "10px" }}>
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

          {item.alertNote && (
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
      <HubNavBar
        user={user}
        activePage="radar"
        watchCount={watchList.length}
      />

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

          {/* Active Alerts Bar: highlights upcoming HIGH / WATCH priority items */}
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
              >
                {showAlertsOnly
                  ? "Showing Alerts Only (Clear)"
                  : "Filter to Alerts Only"}
              </button>
            </section>
          )}

          {/* Shared Watch List Visible to All Users on Homepage */}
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
                  Click <strong>Subscribe</strong> on any event card to enable
                  browser alerts and share your watch status with the desk.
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
                        Source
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
                  UK Clock ({todayIso}) · UK, Scotland &amp; Wales (Senedd)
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
                  <option value="All">All Regions</option>
                  <option value="UK">UK / Westminster</option>
                  <option value="Scotland">Scotland / Holyrood</option>
                  <option value="Wales">Wales / Senedd</option>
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
                "No radar events scheduled for today under the current filter."
              )}

              {renderSectionBlock(
                `Tomorrow (${formatUkShortDate(tomorrowIso)})`,
                tomorrowItems,
                "No radar events scheduled for tomorrow under the current filter."
              )}

              {renderSectionBlock(
                "Rest of This Week",
                restOfWeekItems,
                "No additional events scheduled for the rest of this week."
              )}

              {renderSectionBlock(
                `Rest of ${formatMonthYearUk(todayIso.slice(0, 7))}`,
                restOfMonthItems,
                "No further events scheduled through the end of the current month."
              )}

              {renderSectionBlock(
                nextMonthRange.label,
                nextMonthItems,
                `No events scheduled yet for ${nextMonthRange.label}.`
              )}

              {furtherMonthGroups.map(([ym, items]) =>
                renderSectionBlock(
                  formatMonthYearUk(ym),
                  items,
                  `No events scheduled for ${formatMonthYearUk(ym)}.`
                )
              )}
            </div>
          </section>
        </main>
      )}
    </div>
  );
}
