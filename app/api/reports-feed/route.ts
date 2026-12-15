import { NextRequest, NextResponse } from "next/server";
import { getCachedOrFetch, matchesEnergyCriteria } from "@/lib/editorial-hub";
import { getD1Binding, queryPolicyReportsFromD1 } from "@/lib/d1-store";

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
  docType?: string;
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

function isPolicyPaperItem(title: string, summary: string, link: string): boolean {
  const hay = `${title} ${summary} ${link}`.toLowerCase();
  const isDesnzOrPolicy =
    hay.includes("policy paper") ||
    hay.includes("policy-paper") ||
    hay.includes("policy update") ||
    hay.includes("strategy") ||
    hay.includes("framework") ||
    hay.includes("action plan") ||
    hay.includes("roadmap") ||
    hay.includes("/government/publications/");

  const excludedNonPolicy =
    hay.includes("press release") ||
    hay.includes("news story") ||
    hay.includes("open consultation") ||
    hay.includes("closed consultation") ||
    hay.includes("transparency") ||
    hay.includes("freedom of information") ||
    hay.includes("official statistics") ||
    hay.includes("national statistics");

  if (excludedNonPolicy && !hay.includes("policy paper")) return false;
  return isDesnzOrPolicy || hay.includes("policy");
}

async function fetchLiveReports(): Promise<LiveReportFeedItem[]> {
  const reports: LiveReportFeedItem[] = [];

  try {
    const desnzRes = await fetch(
      "https://www.gov.uk/government/organisations/department-for-energy-security-and-net-zero.atom",
      {
        headers: {
          Accept: "application/atom+xml, application/xml, text/xml, */*",
          "User-Agent": "EnergyVoiceEditorialHub/1.0",
        },
      }
    );
    if (desnzRes.ok) {
      const atomXml = await desnzRes.text();
      const entries = Array.from(
        atomXml.matchAll(/<entry>([\s\S]*?)<\/entry>/g)
      ).slice(0, 60);

      for (let i = 0; i < entries.length; i++) {
        const block = entries[i][1] || "";
        const title = decodeXml(
          block.match(/<title>([\s\S]*?)<\/title>/)?.[1] || ""
        );
        const summary = decodeXml(
          block.match(/<summary>([\s\S]*?)<\/summary>/)?.[1] ||
            block.match(/<content>([\s\S]*?)<\/content>/)?.[1] ||
            ""
        );
        const link = decodeXml(
          block.match(/<link[^>]*href=["']([^"']+)["']/)?.[1] || ""
        );
        const updatedRaw = decodeXml(
          block.match(/<updated>([\s\S]*?)<\/updated>/)?.[1] ||
            block.match(/<published>([\s\S]*?)<\/published>/)?.[1] ||
            ""
        );

        if (!title) continue;
        if (!matchesEnergyCriteria(`${title} ${summary}`)) continue;
        if (!isPolicyPaperItem(title, summary, link)) continue;

        const dt = updatedRaw ? new Date(updatedRaw) : new Date();
        const validDt = Number.isNaN(dt.getTime()) ? new Date() : dt;
        const publishedIso = validDt.toISOString().slice(0, 10);

        reports.push({
          id: `rep-desnz-policy-${i}-${publishedIso}`,
          title,
          source: "DESNZ (Policy Paper)",
          region: "UK",
          parliament: "UK_PARL",
          category: "Policy & Regulation",
          publishedIso,
          summary: summary || "DESNZ policy paper.",
          url:
            link ||
            "https://www.gov.uk/government/organisations/department-for-energy-security-and-net-zero",
          docType: "Policy paper",
        });
      }
    }
  } catch {
    // Ignore DESNZ feed errors
  }

  const endpoints: Array<{
    url: string;
    source: string;
    region: "UK" | "Scotland" | "Wales";
    parliament: "UK_PARL" | "SCOT_PARL" | "WELSH_PARL";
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

export async function GET(request: NextRequest) {
  try {
    const db = getD1Binding(request);
    if (db) {
      const rows = await queryPolicyReportsFromD1(db, 120);
      if (rows.length > 0) {
        const mapped: LiveReportFeedItem[] = rows.map((row) => ({
          id: row.id,
          title: row.title,
          source: row.source,
          region:
            row.region === "Scotland" || row.region === "Wales"
              ? row.region
              : "UK",
          parliament:
            row.parliament === "SCOT_PARL" ||
            row.parliament === "WELSH_PARL" ||
            row.parliament === "OTHER"
              ? row.parliament
              : "UK_PARL",
          category: row.category || "Policy & Regulation",
          publishedIso: row.published_iso,
          summary: row.summary,
          url: row.url,
          docType: row.doc_type || undefined,
        }));

        return NextResponse.json(
          { reports: mapped, source: "d1", d1Connected: true, cached: false },
          {
            status: 200,
            headers: {
              "Cache-Control": "no-store",
            },
          }
        );
      }
    }

    const { data, cached } = await getCachedOrFetch(
      "live-reports-feed-v3",
      15 * 60 * 1000,
      fetchLiveReports
    );

    return NextResponse.json(
      {
        reports: Array.isArray(data) ? data : [],
        source: "live",
        d1Connected: Boolean(db),
        cached,
      },
      {
        status: 200,
        headers: {
          "Cache-Control": "no-store",
        },
      }
    );
  } catch {
    return NextResponse.json(
      { reports: [], source: "error", d1Connected: false, cached: false },
      { status: 200 }
    );
  }
}
