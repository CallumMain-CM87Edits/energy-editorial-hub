"use client";

export const runtime = "edge";

import React, { useEffect, useState } from "react";
import {
  HubNavBar,
  INITIAL_RADAR_ITEMS,
  WATCHLIST_STORAGE_KEY,
  WatchAssignment,
  getParliamentBucket,
  getUkTodayIsoDate,
  useEditorialSession,
} from "@/lib/editorial-hub";

const DAILY_NEURON_QUOTA = 10000;
const NEURONS_STORAGE_KEY = "ev-cf-ai-neurons-v1";

export default function LiveCostAndDataPage() {
  const { user, authChecked, isAdmin } = useEditorialSession();
  const [watchCount, setWatchCount] = useState(0);
  const [evArticleCount, setEvArticleCount] = useState<number | null>(null);
  const [evStatusLabel, setEvStatusLabel] = useState("Checking feed...");
  const [neuronsUsedToday, setNeuronsUsedToday] = useState<number>(0);

  const todayIso = getUkTodayIsoDate();

  useEffect(() => {
    try {
      const saved = localStorage.getItem(WATCHLIST_STORAGE_KEY);
      if (saved) {
        const parsed = JSON.parse(saved) as WatchAssignment[];
        if (Array.isArray(parsed)) setWatchCount(parsed.length);
      }
    } catch {
      // Ignore storage errors
    }
  }, []);

  useEffect(() => {
    try {
      const raw = localStorage.getItem(NEURONS_STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as { dateIso?: string; used?: number };
        if (parsed.dateIso === todayIso && typeof parsed.used === "number") {
          setNeuronsUsedToday(Math.max(0, Math.min(DAILY_NEURON_QUOTA, parsed.used)));
        } else {
          setNeuronsUsedToday(0);
        }
      }
    } catch {
      // Ignore storage errors
    }
  }, [todayIso]);

  useEffect(() => {
    if (!isAdmin) return;
    let cancelled = false;
    fetch("/api/search", { credentials: "include" })
      .then((res) => (res.ok ? res.json() : null))
      .then((data: { results?: unknown[] } | null) => {
        if (cancelled) return;
        const count = Array.isArray(data?.results) ? data.results.length : 0;
        setEvArticleCount(count);
        setEvStatusLabel(count > 0 ? "Live Feed Connected" : "Feed Ready");
      })
      .catch(() => {
        if (!cancelled) {
          setEvArticleCount(0);
          setEvStatusLabel("Fallback Ready");
        }
      });
    return () => {
      cancelled = true;
    };
  }, [isAdmin]);

  const neuronsRemaining = Math.max(0, DAILY_NEURON_QUOTA - neuronsUsedToday);
  const ukCount = INITIAL_RADAR_ITEMS.filter(
    (i) => getParliamentBucket(i) === "UK_PARL"
  ).length;
  const scotCount = INITIAL_RADAR_ITEMS.filter(
    (i) => getParliamentBucket(i) === "SCOT_PARL"
  ).length;
  const welshCount = INITIAL_RADAR_ITEMS.filter(
    (i) => getParliamentBucket(i) === "WELSH_PARL"
  ).length;
  const streamCount = INITIAL_RADAR_ITEMS.filter((i) =>
    Boolean(i.liveStreamUrl)
  ).length;

  return (
    <div style={{ minHeight: "100vh" }}>
      <HubNavBar user={user} activePage="cost" watchCount={watchCount} />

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
      ) : !isAdmin ? (
        <main className="ev-dashboard-wrap">
          <div className="ev-section-panel">
            <h1 style={{ fontSize: "20px", fontWeight: 700, margin: "0 0 8px" }}>
              Admin Access Required
            </h1>
            <p
              style={{
                fontSize: "13px",
                color: "var(--color-text-subtle)",
                margin: 0,
              }}
            >
              Live Cost &amp; Data is restricted to ADMIN accounts. Your current
              role is {user.role}.
            </p>
          </div>
        </main>
      ) : (
        <main className="ev-dashboard-wrap">
          <section className="ev-section-panel" aria-label="Live Cost and Data">
            <div
              style={{
                display: "flex",
                justifyContent: "space-between",
                alignItems: "center",
                flexWrap: "wrap",
                gap: "8px",
                marginBottom: "16px",
              }}
            >
              <div>
                <h1 style={{ fontSize: "21px", fontWeight: 700, margin: 0 }}>
                  Live Cost &amp; Data
                </h1>
                <p
                  style={{
                    fontSize: "13px",
                    color: "var(--color-text-subtle)",
                    margin: "3px 0 0",
                  }}
                >
                  Live hub telemetry &amp; Cloudflare Workers AI allocation for{" "}
                  {user.name} ({user.role})
                </p>
              </div>
              <span className="ev-user-badge">ADMIN ACCESS</span>
            </div>

            <div className="ev-cards-grid-3" style={{ marginBottom: "18px" }}>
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
                  Cloudflare Neurons Remaining (Daily)
                </div>
                <div
                  className="tabular-nums"
                  style={{ fontSize: "20px", fontWeight: 700, marginTop: "4px" }}
                >
                  {neuronsRemaining.toLocaleString()} /{" "}
                  {DAILY_NEURON_QUOTA.toLocaleString()}
                </div>
                <div
                  className="tabular-nums"
                  style={{
                    fontSize: "12px",
                    color: "var(--color-text-subtle)",
                    marginTop: "4px",
                  }}
                >
                  {neuronsUsedToday.toLocaleString()} tracked used today (
                  {todayIso}). Exact live quota balance is not exposed in
                  Workers runtime; view exact billing metrics in the Cloudflare
                  Dashboard.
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
                  EnergyVoice Live Feed Status
                </div>
                <div
                  className="tabular-nums"
                  style={{ fontSize: "20px", fontWeight: 700, marginTop: "4px" }}
                >
                  {evStatusLabel}
                </div>
                <div
                  className="tabular-nums"
                  style={{
                    fontSize: "12px",
                    color: "var(--color-text-subtle)",
                    marginTop: "4px",
                  }}
                >
                  {evArticleCount === null
                    ? "Fetching latest articles..."
                    : `${evArticleCount} latest article${
                        evArticleCount === 1 ? "" : "s"
                      } loaded (capped at 10)`}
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
                  Radar &amp; Subscriptions
                </div>
                <div
                  className="tabular-nums"
                  style={{ fontSize: "20px", fontWeight: 700, marginTop: "4px" }}
                >
                  {INITIAL_RADAR_ITEMS.length} Events · {watchCount} Watched
                </div>
                <div
                  className="tabular-nums"
                  style={{
                    fontSize: "12px",
                    color: "var(--color-text-subtle)",
                    marginTop: "4px",
                  }}
                >
                  {streamCount} event{streamCount === 1 ? "" : "s"} with live
                  stream links
                </div>
              </div>
            </div>

            <div className="ev-cards-grid-3">
              <div
                style={{
                  padding: "12px 14px",
                  borderRadius: "6px",
                  border: "1px solid var(--color-border)",
                }}
              >
                <div style={{ fontSize: "12px", fontWeight: 700 }}>
                  UK Parliament / Westminster
                </div>
                <div
                  className="tabular-nums"
                  style={{
                    fontSize: "18px",
                    fontWeight: 700,
                    color: "var(--color-primary)",
                    marginTop: "2px",
                  }}
                >
                  {ukCount} event{ukCount === 1 ? "" : "s"}
                </div>
              </div>

              <div
                style={{
                  padding: "12px 14px",
                  borderRadius: "6px",
                  border: "1px solid var(--color-border)",
                }}
              >
                <div style={{ fontSize: "12px", fontWeight: 700 }}>
                  Scottish Parliament (ScotParl)
                </div>
                <div
                  className="tabular-nums"
                  style={{
                    fontSize: "18px",
                    fontWeight: 700,
                    color: "var(--color-primary)",
                    marginTop: "2px",
                  }}
                >
                  {scotCount} event{scotCount === 1 ? "" : "s"}
                </div>
              </div>

              <div
                style={{
                  padding: "12px 14px",
                  borderRadius: "6px",
                  border: "1px solid var(--color-border)",
                }}
              >
                <div style={{ fontSize: "12px", fontWeight: 700 }}>
                  Welsh Parliament (Senedd)
                </div>
                <div
                  className="tabular-nums"
                  style={{
                    fontSize: "18px",
                    fontWeight: 700,
                    color: "var(--color-primary)",
                    marginTop: "2px",
                  }}
                >
                  {welshCount} event{welshCount === 1 ? "" : "s"}
                </div>
              </div>
            </div>
          </section>
        </main>
      )}
    </div>
  );
}
