import { NextResponse } from "next/server";
import { getD1Binding, readPolicyReportsFromD1 } from "@/lib/d1-store";
import { INITIAL_REPORT_ITEMS } from "@/lib/editorial-hub";

export const runtime = "edge";

export async function GET() {
  try {
    const db = getD1Binding();
    if (db) {
      const items = await readPolicyReportsFromD1(db, 200);
      if (items.length > 0) {
        return NextResponse.json(
          { source: "d1", count: items.length, items },
          { headers: { "Cache-Control": "no-store" } }
        );
      }
    }
    return NextResponse.json(
      { source: "empty", count: INITIAL_REPORT_ITEMS.length, items: INITIAL_REPORT_ITEMS },
      { headers: { "Cache-Control": "no-store" } }
    );
  } catch (err) {
    return NextResponse.json(
      {
        source: "error",
        error: err instanceof Error ? err.message : "Failed to load reports feed.",
        items: INITIAL_REPORT_ITEMS,
      },
      { status: 500, headers: { "Cache-Control": "no-store" } }
    );
  }
}
