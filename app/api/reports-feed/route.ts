import { NextResponse } from "next/server";
import { getD1Binding, readPolicyReportsFromD1, readFeedStatesFromD1 } from "@/lib/d1-store";
export const runtime = "edge";
const headers = { "Cache-Control": "no-store" };
export async function GET() {
  try {
    const db = getD1Binding();
    if (!db) return NextResponse.json({ source: "unavailable", error: "Reports database unavailable.", items: [] }, { status: 503, headers });
    const items = await readPolicyReportsFromD1(db, 200);
    const feedStates = await readFeedStatesFromD1(db);
    return NextResponse.json({ source: "d1", count: items.length, items, feedStates }, { headers });
  } catch {
    return NextResponse.json({ source: "error", error: "Could not load reports data.", items: [] }, { status: 500, headers });
  }
}
