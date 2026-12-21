import { NextResponse } from "next/server";
import {
  getD1Binding,
  readPolicyReportsFromD1,
  readRadarEventsFromD1,
} from "@/lib/d1-store";

export const runtime = "edge";

const SHORT_INDUSTRY_TERMS = new Set([
  "bp",
  "sse",
  "nsta",
  "neso",
  "epl",
  "ccs",
  "ccus",
  "smr",
  "ar7",
  "ar8",
  "cfd",
  "fmq",
  "pmq",
  "ukcs",
]);

function tokenizeSearchQuery(raw: string): string[] {
  return raw
    .toLowerCase()
    .split(/[^a-z0-9-]+/)
    .map((t) => t.trim())
    .filter((t) => t.length >= 3 || SHORT_INDUSTRY_TERMS.has(t));
}

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const q = (searchParams.get("q") || "").trim();
  const tokens = tokenizeSearchQuery(q);

  try {
    const db = getD1Binding();
    if (!db) {
      return NextResponse.json({
        query: q,
        tokens,
        radarMatches: [],
        reportMatches: [],
        externalSearchUrl: `https://www.energyvoice.com/?s=${encodeURIComponent(q)}`,
      });
    }

    const [radar, reports] = await Promise.all([
      readRadarEventsFromD1(db, 250),
      readPolicyReportsFromD1(db, 250),
    ]);

    const matchRecord = (haystack: string) => {
      if (tokens.length === 0) return true;
      const lower = haystack.toLowerCase();
      return tokens.every((tok) => lower.includes(tok));
    };

    const radarMatches = radar.filter((item) =>
      matchRecord(
        `${item.title} ${item.summary} ${item.source} ${item.category || ""} ${
          item.committeeOrBody || ""
        } ${item.dateIso}`
      )
    );

    const reportMatches = reports.filter((item) =>
      matchRecord(
        `${item.title} ${item.summary} ${item.source} ${item.category || ""} ${
          item.docType || ""
        } ${item.publishedIso}`
      )
    );

    return NextResponse.json({
      query: q,
      tokens,
      radarMatches,
      reportMatches,
      externalSearchUrl: `https://www.energyvoice.com/?s=${encodeURIComponent(q)}`,
    });
  } catch (err) {
    return NextResponse.json(
      {
        error: err instanceof Error ? err.message : "Search failed.",
        radarMatches: [],
        reportMatches: [],
      },
      { status: 500 }
    );
  }
}
