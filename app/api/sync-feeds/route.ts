import { NextResponse } from "next/server";
import {
  getD1Binding,
  readPolicyReportsFromD1,
  readRadarEventsFromD1,
  recordFeedSyncState,
  upsertPolicyReportsToD1,
  upsertRadarEventsToD1,
} from "@/lib/d1-store";
import {
  matchesEnergyCriteria,
  type PolicyReportItem,
  type RadarEventItem,
} from "@/lib/editorial-hub";

export const runtime = "edge";

export async function GET() {
  try {
    const db = getD1Binding();
    if (!db) {
      return NextResponse.json(
        { ok: false, d1Connected: false, error: "D1 binding DB is not available." },
        { status: 503 }
      );
    }

    const [radar, reports] = await Promise.all([
      readRadarEventsFromD1(db, 200),
      readPolicyReportsFromD1(db, 200),
    ]);

    const filteredRadar: RadarEventItem[] = radar.filter((item) =>
      matchesEnergyCriteria(`${item.title} ${item.summary} ${item.category || ""}`)
    );
    const filteredReports: PolicyReportItem[] = reports.filter((item) =>
      matchesEnergyCriteria(`${item.title} ${item.summary} ${item.category || ""}`)
    );

    const radarSynced = await upsertRadarEventsToD1(db, filteredRadar);
    const reportsSynced = await upsertPolicyReportsToD1(db, filteredReports);

    await Promise.all([
      recordFeedSyncState(db, "radar_events", radarSynced, "ok"),
      recordFeedSyncState(db, "policy_reports", reportsSynced, "ok"),
    ]);

    return NextResponse.json({
      ok: true,
      d1Connected: true,
      radarCount: filteredRadar.length,
      reportsCount: filteredReports.length,
      radarSynced,
      reportsSynced,
    });
  } catch (err) {
    return NextResponse.json(
      {
        ok: false,
        error: err instanceof Error ? err.message : "Sync check failed.",
      },
      { status: 500 }
    );
  }
}
