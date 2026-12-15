"use client";

export const runtime = "edge";

import React from "react";
import {
  HubNavBar,
  INITIAL_RADAR_ITEMS,
  useEditorialSession,
} from "@/lib/editorial-hub";

export default function LiveCostAndDataPage() {
  const { user, authChecked, isAdmin } = useEditorialSession();

  return (
    <div style={{ minHeight: "100vh" }}>
      <HubNavBar user={user} activePage="cost" />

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
                marginBottom: "14px",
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
                  Admin telemetry overview for {user.name} ({user.role})
                </p>
              </div>
              <span className="ev-user-badge">ADMIN ACCESS</span>
            </div>

            <div className="ev-cards-grid-3">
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
                  style={{ fontSize: "18px", fontWeight: 700, marginTop: "4px" }}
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
                  Shared .evbooking.link session + dedicated /search and
                  /cost-and-data routes.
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
                  Radar Coverage
                </div>
                <div
                  className="tabular-nums"
                  style={{ fontSize: "18px", fontWeight: 700, marginTop: "4px" }}
                >
                  {INITIAL_RADAR_ITEMS.length} Tracked Items
                </div>
                <div
                  style={{
                    fontSize: "12px",
                    color: "var(--color-text-subtle)",
                    marginTop: "4px",
                  }}
                >
                  Includes UK, Scottish Parliament, and Welsh Senedd energy
                  business.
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
                  Search &amp; Notifications
                </div>
                <div
                  style={{ fontSize: "18px", fontWeight: 700, marginTop: "4px" }}
                >
                  WP/RSS + Browser Alerts
                </div>
                <div
                  style={{
                    fontSize: "12px",
                    color: "var(--color-text-subtle)",
                    marginTop: "4px",
                  }}
                >
                  Zero paid third-party search APIs required.
                </div>
              </div>
            </div>
          </section>
        </main>
      )}
    </div>
  );
}
