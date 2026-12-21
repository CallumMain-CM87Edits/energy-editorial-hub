"use client";

import React from "react";
import {
  EditorialHeader,
  isAdminRole,
  useEditorialSession,
} from "@/lib/editorial-hub";

export default function CostAndDataPage() {
  const { user, authChecked } = useEditorialSession();
  const allowed = isAdminRole(user);

  return (
    <div>
      <EditorialHeader user={user} />

      <main className="ev-dashboard-wrap">
        {!authChecked ? (
          <div className="ev-empty-box">Verifying ADMIN session permissions...</div>
        ) : !allowed ? (
          <div className="ev-error-box">
            Access restricted: Live Cost &amp; Data is available to ADMIN accounts only.
          </div>
        ) : (
          <section className="ev-section-panel">
            <div className="ev-section-header">
              <h1 className="ev-section-title">Live Cost &amp; Data Governance</h1>
              <span className="ev-user-badge">ADMIN</span>
            </div>
            <div className="ev-cards-grid-2">
              <article className="ev-radar-card">
                <div>
                  <span className="ev-pill">D1 Storage &amp; Sync</span>
                  <h2 className="ev-card-title">New-Only Ingestion Guardrails</h2>
                  <p className="ev-card-summary">
                    Scheduled worker runs every 30 minutes with ON CONFLICT DO NOTHING inserts and a daily 02:00 UTC Scottish Parliament scrape to minimize D1 rows_written.
                  </p>
                </div>
              </article>
              <article className="ev-radar-card">
                <div>
                  <span className="ev-pill">Workers AI</span>
                  <h2 className="ev-card-title">Opt-In Query Expansion Only</h2>
                  <p className="ev-card-summary">
                    Workers AI defaults to OFF and is capped at 140 max tokens with deterministic local fallback.
                  </p>
                </div>
              </article>
            </div>
          </section>
        )}
      </main>
    </div>
  );
}
