import { NextResponse } from "next/server";
import { getCachedOrFetch, matchesEnergyCriteria } from "@/lib/editorial-hub";

export const runtime = "edge";

interface LiveReportFeedItem {
  id: string;
  title: string;
  source: string;
  region: "UK" | "Scotland" | "Wales";
  parliament: "UK_PARL" | "SCOT_PARL" | "WELSH_PARL" | "OTHER";
  category: string;
  publishedIso: string;
  summary: string;
  url: string;
}

function decodeXml(raw: string): string {
  return raw
    .replace(/<!\[CDATA\[|\]\]>/g, "")
    .replace(/&#8217;|&#8216;/g, "'")
    .replace(/&#8220;|&#8221;/g, '"')
    .replace(/&#038;|&amp;/g, "&")
    .replace(/<[^>]+>/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

async function fetchLiveReports(): Promise<LiveReportFeedItem[]> {
  const reports: LiveReportFeedItem[] = [];
  const endpoints: Array<{
    url: string;
    source: string;
    region: "UK" | "Scotland" | "Wales";
    parliament: "UK_PARL" | "SCOT_PARL" | "WELSH_PARL" | "OTHER";
    prefix: string;
  }> = [
    {
      url: "https://committees.parliament.uk/rss/",
      source: "UK Parliament",
      region: "UK",
      parliament: "UK_PARL",
      prefix: "rep-uk",
    },
    {
      url: "https://www.parliament.scot/rss/committees",
      source: "Scottish Parliament",
      region: "Scotland",
      parliament: "SCOT_PARL",
      prefix: "rep-scot",
    },
    {
      url: "https://senedd.wales/rss/business/",
      source: "Senedd Cymru / Welsh Parliament",
      region: "Wales",
      parliament: "WELSH_PARL",
      prefix: "rep-wales",
    },
  ];

  for (const ep of endpoints) {
    try {
      const res = await fetch(ep.url, {
        headers: {
          Accept: "application/rss+xml, application/xml, text/xml, */*",
          "User-Agent": "EnergyVoiceEditorialHub/1.0",
        },
      });
      if (!res.ok) continue;
      const xml = await res.text();
      const matches = Array.from(
        xml.matchAll(/<item>([\s\S]*?)<\/item>/g)
      ).slice(0, 35);

      for (let i = 0; i < matches.length; i++) {
        const block = matches[i][1] || "";
        const title = decodeXml(
          block.match(/<title>([\s\S]*?)<\/title>/)?.[1] || ""
        );
        const desc = decodeXml(
          block.match(/<description>([\s\S]*?)<\/description>/)?.[1] || ""
        );
        const link = decodeXml(
          block.match(/<link>([\s\S]*?)<\/link>/)?.[1] || ""
        );
        const pubRaw = decodeXml(
          block.match(/<pubDate>([\s\S]*?)<\/pubDate>/)?.[1] || ""
        );

        if (!title || !matchesEnergyCriteria(`${title} ${desc}`)) continue;

        const dt = pubRaw ? new Date(pubRaw) : new Date();
        const validDt = Number.isNaN(dt.getTime()) ? new Date() : dt;
        const publishedIso = validDt.toISOString().slice(0, 10);

        reports.push({
          id: `${ep.prefix}-${i}-${publishedIso}`,
          title,
          source: ep.source,
          region: ep.region,
          parliament: ep.parliament,
          category: "Policy & Regulation",
          publishedIso,
          summary: desc || `${ep.source} publication.`,
          url: link || "https://www.parliament.uk",
        });
      }
    } catch {
      // Ignore individual endpoint failures
    }
  }

  return reports.sort((a, b) => b.publishedIso.localeCompare(a.publishedIso));
}

export async function GET() {
  const { data, cached } = await getCachedOrFetch(
    "live-reports-feed-v1",
    15 * 60 * 1000, // 15-minute cache TTL
    fetchLiveReports
  );

  return NextResponse.json(
    { reports: data, cached },
    {
      status: 200,
      headers: {
        "Cache-Control": "public, max-age=600, s-maxage=900, stale-while-revalidate=900",
      },
    }
  );
}
