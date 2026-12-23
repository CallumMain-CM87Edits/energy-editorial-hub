"use client";
import React from "react";
import { feedLabel, type FeedState } from "./maintenance-search";

const labels = { ev_articles: "Energy Voice index", radar_events: "Editorial radar", policy_reports: "Policy reports" };
export function FeedStatusStrip({ states }: { states: FeedState[] }) {
  return <div className="ev-feed-strip" aria-label="Source update status">
    {states.length === 0 ? <span className="ev-feed-chip" data-state="unknown">Source update status unavailable</span> : states.map(item =>
      <span key={item.key} className="ev-feed-chip" data-state={item.state}>
        <strong>{labels[item.key]}: {feedLabel(item.state)}</strong>
        {item.lastRecordedAt && <span>Recorded {new Intl.DateTimeFormat("en-GB", { dateStyle: "medium", timeStyle: "short", timeZone: "Europe/London" }).format(new Date(item.lastRecordedAt))} UK</span>}
      </span>)}
  </div>;
}
export function CopilotLaunch() {
  const raw = process.env.NEXT_PUBLIC_EV_COPILOT_URL;
  if (!raw) return null;
  let url: URL;
  try { url = new URL(raw); } catch { return null; }
  if (url.protocol !== "https:" || url.username || url.password) return null;
  return <a href={url.href} className="ev-action-btn" target="_blank" rel="noopener noreferrer">Open Energy Voice Copilot</a>;
}
