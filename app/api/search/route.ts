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

export interface EnergyVoiceArticleItem {
  title: string;
  url: string;
  dateLabel: string;
  excerpt: string;
}

function decodeXmlEntities(raw: string): string {
  return raw
    .replace(/<!\[CDATA\[|\]\]>/g, "")
    .replace(/&#8217;|&#8216;|&#x2019;|&#x2018;/g, "'")
    .replace(/&#8220;|&#8221;|&#x201c;|&#x201d;/g, '"')
    .replace(/&#8211;|&#8213;|&#x2014;|&ndash;|&mdash;/g, "-")
    .replace(/&#038;|&amp;/g, "&")
    .replace(/<[^>]+>/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

async function searchEnergyVoiceLive(q: string): Promise<EnergyVoiceArticleItem[]> {
  if (!q) return [];
  const results: EnergyVoiceArticleItem[] = [];
  const seen = new Set<string>();

  // 1. Try WordPress REST Search API
  try {
    const wpRes = await fetch(
      `https://www.energyvoice.com/wp-json/wp/v2/search?search=${encodeURIComponent(q)}&per_page=12`,
      {
        headers: {
          Accept: "application/json",
          "User-Agent": "Mozilla/5.0 (compatible; EnergyEditorialHub/1.0)",
        },
      }
    );
    if (wpRes.ok) {
      const data = await wpRes.json();
      if (Array.isArray(data)) {
        for (const row of data) {
          const title = decodeXmlEntities(String(row?.title || ""));
          const url = String(row?.url || "").trim();
          if (!title || !url || seen.has(url)) continue;
          seen.add(url);
          results.push({
            title,
            url,
            dateLabel: String(row?.subtype || "Article"),
            excerpt: "",
          });
        }
      }
    }
  } catch {
    // Fallback to RSS feed below
  }

  // 2. Fallback / supplement via WordPress RSS search feed
  if (results.length < 6) {
    try {
      const rssRes = await fetch(
        `https://www.energyvoice.com/feed/?s=${encodeURIComponent(q)}`,
        {
          headers: {
            Accept: "application/rss+xml, application/xml, text/xml, */*",
            "User-Agent": "Mozilla/5.0 (compatible; EnergyEditorialHub/1.0)",
          },
        }
      );
      if (rssRes.ok) {
        const xml = await rssRes.text();
        const items = Array.from(xml.matchAll(/<item>([\s\S]*?)<\/item>/g)).slice(0, 12);
        for (const m of items) {
          const block = m[1] || "";
          const title = decodeXmlEntities(block.match(/<title>([\s\S]*?)<\/title>/)?.[1] || "");
          const url = decodeXmlEntities(block.match(/<link>([\s\S]*?)<\/link>/)?.[1] || "");
          const pubDate = decodeXmlEntities(block.match(/<pubDate>([\s\S]*?)<\/pubDate>/)?.[1] || "");
          const desc = decodeXmlEntities(block.match(/<description>([\s\S]*?)<\/description>/)?.[1] || "");
          if (!title || !url || seen.has(url)) continue;
          seen.add(url);
          results.push({
            title,
            url,
            dateLabel: pubDate ? pubDate.slice(0, 16) : "Energy Voice",
            excerpt: desc.slice(0, 180),
          });
        }
      }
    } catch {
      // Return whatever we gathered plus direct site search URL
    }
  }

  return results;
}

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const q = (searchParams.get("q") || "").trim();
  const tokens = tokenizeSearchQuery(q);
  const externalSearchUrl = q
    ? `https://www.energyvoice.com/?s=${encodeURIComponent(q)}`
    : "https://www.energyvoice.com/";

  try {
    const db = getD1Binding();
    const [evArticles, radar, reports] = await Promise.all([
      searchEnergyVoiceLive(q),
      db ? readRadarEventsFromD1(db, 250) : Promise.resolve([]),
      db ? readPolicyReportsFromD1(db, 250) : Promise.resolve([]),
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
      evArticles,
      radarMatches,
      reportMatches,
      externalSearchUrl,
    });
  } catch (err) {
    return NextResponse.json(
      {
        error: err instanceof Error ? err.message : "Search failed.",
        evArticles: [],
        radarMatches: [],
        reportMatches: [],
        externalSearchUrl,
      },
      { status: 500 }
    );
  }
}
