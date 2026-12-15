import { NextRequest, NextResponse } from "next/server";
import { getCachedOrFetch, matchesEnergyCriteria } from "@/lib/editorial-hub";
import { getD1Binding, queryRadarEventsFromD1 } from "@/lib/d1-store";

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
  committeeOrBody?: string;
  location?: string;
}

interface UkEventRecord {
  id?: number;
  startDate?: string;
  title?: string;
  committee?: { name?: string };
  committees?: Array<{ name?: string }>;
  location?: string | { name?: string };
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

  const fromDate = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000)
    .toISOString()
    .slice(0, 10);
  const ukApiUrl = `https://committees-api.parliament.uk/api/Events?FromDate=${fromDate}&take=100`;

  try {
    const res = await fetch(ukApiUrl, {
      headers: {
        Accept: "application/json",
        "User-Agent": "Mozilla/5.0 (compatible; EnergyEditorialHub/1.0)",
      },
    });
    if (res.ok) {
      const json = (await res.json()) as { items?: UkEventRecord[] };
      const list = Array.isArray(json.items) ? json.items : [];
      for (const ev of list) {
        const commName =
          (Array.isArray(ev.committees) && ev.committees.length > 0
            ? ev.committees.map((c) => c?.name).filter(Boolean).join(", ")
            : ev.committee?.name) || "UK Parliament Committee";
        const evTitle = ev.title
          ? `${commName} — ${ev.title}`
          : `${commName} — Committee Session`;
        const locStr =
          typeof ev.location === "string"
            ? ev.location
            : ev.location?.name || "";
        const hay = `${evTitle} ${commName} ${locStr}`;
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
          summary: locStr
            ? `Scheduled at ${locStr}.`
            : "UK Parliament committee event.",
          url: ev.id
            ? `https://committees.parliament.uk/event/${ev.id}/formal-meeting/`
            : "https://committees.parliament.uk",
          liveStreamUrl: "https://www.parliamentlive.tv/Commons",
          committeeOrBody: commName,
          location: locStr || "Westminster, London",
        });
      }
    }
  } catch {
    // Continue to RSS sources
  }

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

export async function GET(request: NextRequest) {
  try {
    const db = getD1Binding(request);
    if (db) {
      const rows = await queryRadarEventsFromD1(db, 120);
      if (rows.length > 0) {
        const mapped: LiveRadarFeedItem[] = rows.map((row) => ({
          id: row.id,
          title: row.title,
          source: row.source,
          region:
            row.region === "Scotland" || row.region === "Wales"
              ? row.region
              : "UK",
          parliament:
            row.parliament === "SCOT_PARL" || row.parliament === "WELSH_PARL"
              ? row.parliament
              : "UK_PARL",
          category: row.category || "Policy & Regulation",
          dateIso: row.date_iso,
          timeLabel: row.time_label,
          summary: row.summary,
          url: row.url,
          liveStreamUrl: row.live_stream_url || undefined,
          committeeOrBody: row.committee_or_body || undefined,
          location: row.location || undefined,
        }));

        return NextResponse.json(
          { items: mapped, source: "d1", d1Connected: true, cached: false },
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
      "live-radar-feed-v3",
      10 * 60 * 1000,
      fetchAllLiveRadarItems
    );

    return NextResponse.json(
      {
        items: Array.isArray(data) ? data : [],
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
      { items: [], source: "error", d1Connected: false, cached: false },
      { status: 200 }
    );
  }
}
