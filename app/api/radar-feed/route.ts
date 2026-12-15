import { NextResponse } from "next/server";
import { getCachedOrFetch, matchesEnergyCriteria } from "@/lib/editorial-hub";

export const runtime = "edge";

interface LiveRadarFeedItem {
  id: string;
  title: string;
  source: string;
  region: "UK" | "Scotland" | "Wales";
  parliament: "UK_PARL" | "SCOT_PARL" | "WELSH_PARL";
  category: string;
  dateIso: string;
  timeLabel: string;
  summary: string;
  url: string;
  liveStreamUrl?: string;
}

interface UkEventRecord {
  id?: number;
  startDate?: string;
  endDate?: string;
  title?: string;
  committee?: { name?: string };
  location?: string;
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

function parseRssItems(
  xml: string,
  sourceLabel: string,
  region: "UK" | "Scotland" | "Wales",
  parliament: "UK_PARL" | "SCOT_PARL" | "WELSH_PARL",
  liveStreamUrl: string,
  prefix: string
): LiveRadarFeedItem[] {
  const out: LiveRadarFeedItem[] = [];
  const matches = Array.from(xml.matchAll(/<item>([\s\S]*?)<\/item>/g)).slice(
    0,
    30
  );

  for (let i = 0; i < matches.length; i++) {
    const block = matches[i][1] || "";
    const title = decodeXml(block.match(/<title>([\s\S]*?)<\/title>/)?.[1] || "");
    const desc = decodeXml(
      block.match(/<description>([\s\S]*?)<\/description>/)?.[1] || ""
    );
    const link = decodeXml(block.match(/<link>([\s\S]*?)<\/link>/)?.[1] || "");
    const pubRaw = decodeXml(
      block.match(/<pubDate>([\s\S]*?)<\/pubDate>/)?.[1] || ""
    );

    if (!title) continue;
    if (!matchesEnergyCriteria(`${title} ${desc}`)) continue;

    const parsedDate = pubRaw ? new Date(pubRaw) : new Date();
    const validDate = Number.isNaN(parsedDate.getTime()) ? new Date() : parsedDate;
    const dateIso = validDate.toISOString().slice(0, 10);
    const timeLabel = `${validDate.toISOString().slice(11, 16)} GMT`;

    out.push({
      id: `${prefix}-${i}-${dateIso}`,
      title,
      source: sourceLabel,
      region,
      parliament,
      category: "Policy & Regulation",
      dateIso,
      timeLabel,
      summary: desc || `${sourceLabel} live item.`,
      url: link || liveStreamUrl,
      liveStreamUrl,
    });
  }

  return out;
}

async function fetchAllLiveRadarItems(): Promise<LiveRadarFeedItem[]> {
  const items: LiveRadarFeedItem[] = [];

  // 1) UK Parliament Committees API — /api/Events and /api/CommitteeEvents
  const ukApiUrls = [
    "https://committees-api.parliament.uk/api/Events?take=30",
    "https://committees-api.parliament.uk/api/CommitteeEvents?take=30",
  ];

  for (const apiUrl of ukApiUrls) {
    try {
      const res = await fetch(apiUrl, {
        headers: {
          Accept: "application/json",
          "User-Agent": "Mozilla/5.0 (compatible; EnergyEditorialHub/1.0)",
        },
      });
      if (!res.ok) continue;
      const json = (await res.json()) as { items?: UkEventRecord[] };
      const list = Array.isArray(json.items) ? json.items : [];
      for (const ev of list) {
        const commName = ev.committee?.name || "UK Parliament Committee";
        const evTitle = ev.title ? `${commName} — ${ev.title}` : `${commName} — Committee Session`;
        const hay = `${evTitle} ${commName} ${ev.location || ""}`;
        if (!matchesEnergyCriteria(hay)) continue;
        if (!ev.startDate) continue;

        const dateIso = ev.startDate.slice(0, 10);
        const timePart = ev.startDate.includes("T")
          ? `${ev.startDate.slice(11, 16)} GMT`
          : "00:00 GMT";

        items.push({
          id: `uk-ev-${ev.id ?? dateIso}-${items.length}`,
          title: evTitle,
          source: "UK Parliament",
          region: "UK",
          parliament: "UK_PARL",
          category: "Policy & Regulation",
          dateIso,
          timeLabel: timePart,
          summary: ev.location
            ? `Scheduled at ${ev.location}.`
            : "UK Parliament committee event.",
          url: "https://committees.parliament.uk",
          liveStreamUrl: "https://www.parliamentlive.tv/Commons",
        });
      }
    } catch {
      // Continue to next source
    }
  }

  // 2) Live RSS feeds across UK Parliament, Scottish Parliament, and Senedd Cymru
  const feedConfigs: Array<{
    url: string;
    source: string;
    region: "UK" | "Scotland" | "Wales";
    parliament: "UK_PARL" | "SCOT_PARL" | "WELSH_PARL";
    stream: string;
    prefix: string;
  }> = [
    {
      url: "https://committees.parliament.uk/rss/",
      source: "UK Parliament",
      region: "UK",
      parliament: "UK_PARL",
      stream: "https://www.parliamentlive.tv/Commons",
      prefix: "uk-rss",
    },
    {
      url: "https://www.parliament.scot/rss/committees",
      source: "Scottish Parliament",
      region: "Scotland",
      parliament: "SCOT_PARL",
      stream: "https://www.scottishparliament.tv/",
      prefix: "scot-rss",
    },
    {
      url: "https://senedd.wales/rss/business/",
      source: "Senedd Cymru / Welsh Parliament",
      region: "Wales",
      parliament: "WELSH_PARL",
      stream: "https://senedd.wales/senedd-now/",
      prefix: "senedd-rss",
    },
  ];

  for (const cfg of feedConfigs) {
    try {
      const r = await fetch(cfg.url, {
        headers: {
          Accept: "application/rss+xml, application/xml, text/xml, */*",
          "User-Agent": "Mozilla/5.0 (compatible; EnergyEditorialHub/1.0)",
        },
      });
      if (r.ok) {
        const xml = await r.text();
        items.push(
          ...parseRssItems(
            xml,
            cfg.source,
            cfg.region,
            cfg.parliament,
            cfg.stream,
            cfg.prefix
          )
        );
      }
    } catch {
      // Ignore individual feed failures
    }
  }

  // Deduplicate by normalized URL + title
  const seen = new Set<string>();
  return items.filter((item) => {
    const k =
      item.url.trim().toLowerCase().replace(/\/+$/, "") +
      "::" +
      item.title.toLowerCase();
    if (seen.has(k)) return false;
    seen.add(k);
    return true;
  });
}

export async function GET() {
  try {
    const { data, cached } = await getCachedOrFetch(
      "live-radar-feed-v2",
      10 * 60 * 1000,
      fetchAllLiveRadarItems
    );

    return NextResponse.json(
      { items: Array.isArray(data) ? data : [], cached },
      {
        status: 200,
        headers: {
          "Cache-Control":
            "public, max-age=300, s-maxage=600, stale-while-revalidate=600",
        },
      }
    );
  } catch {
    return NextResponse.json({ items: [], cached: false }, { status: 200 });
  }
}
