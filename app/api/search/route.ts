import { NextRequest, NextResponse } from "next/server";

export const runtime = "edge";

interface WpSearchItem {
  id?: number;
  title?: string;
  url?: string;
  subtype?: string;
}

function decodeHtmlEntities(input: string): string {
  return input
    .replace(/&#8217;|&#8216;/g, "'")
    .replace(/&#8220;|&#8221;/g, '"')
    .replace(/&#038;|&amp;/g, "&")
    .replace(/&quot;/g, '"')
    .replace(/&#039;/g, "'")
    .trim();
}

export async function GET(request: NextRequest) {
  const { searchParams } = new URL(request.url);
  const query = (searchParams.get("q") || "").trim();

  if (!query) {
    return NextResponse.json({ results: [] }, { status: 200 });
  }

  try {
    const wpUrl = `https://www.energyvoice.com/wp-json/wp/v2/search?search=${encodeURIComponent(
      query
    )}&per_page=30`;

    const res = await fetch(wpUrl, {
      headers: {
        Accept: "application/json",
        "User-Agent": "EnergyVoiceEditorialHub/1.0",
      },
    });

    if (res.ok) {
      const data = (await res.json()) as WpSearchItem[];
      const results = (Array.isArray(data) ? data : []).map((item, idx) => ({
        id: String(item.id ?? idx),
        title: decodeHtmlEntities(item.title || "Untitled Energy Voice Article"),
        url: item.url || "https://www.energyvoice.com",
        excerpt: item.subtype
          ? `EnergyVoice.com · ${item.subtype.toUpperCase()}`
          : "EnergyVoice.com Coverage",
        publishedAt: "",
        publishedTs: Number(item.id ?? 0),
      }));

      if (results.length > 0) {
        return NextResponse.json({ results }, { status: 200 });
      }
    }
  } catch {
    // Fall through to RSS search fallback
  }

  try {
    const rssUrl = `https://www.energyvoice.com/feed/?s=${encodeURIComponent(
      query
    )}`;
    const rssRes = await fetch(rssUrl, {
      headers: { "User-Agent": "EnergyVoiceEditorialHub/1.0" },
    });
    if (rssRes.ok) {
      const xml = await rssRes.text();
      const itemMatches = Array.from(
        xml.matchAll(/<item>([\s\S]*?)<\/item>/g)
      ).slice(0, 30);
      const results = itemMatches.map((match, idx) => {
        const block = match[1] || "";
        const rawTitle =
          block.match(/<title><!\[CDATA\[([\s\S]*?)\]\]><\/title>/)?.[1] ||
          block.match(/<title>([\s\S]*?)<\/title>/)?.[1] ||
          "Energy Voice Article";
        const link =
          block.match(/<link>([\s\S]*?)<\/link>/)?.[1]?.trim() ||
          "https://www.energyvoice.com";
        const pubDate =
          block.match(/<pubDate>([\s\S]*?)<\/pubDate>/)?.[1]?.trim() || "";
        const parsedTs = pubDate ? Date.parse(pubDate) : 0;
        return {
          id: `rss-${idx}`,
          title: decodeHtmlEntities(rawTitle),
          url: link,
          excerpt: "EnergyVoice.com Feed Coverage",
          publishedAt: pubDate,
          publishedTs: Number.isNaN(parsedTs) ? 0 : parsedTs,
        };
      });
      if (results.length > 0) {
        return NextResponse.json({ results }, { status: 200 });
      }
    }
  } catch {
    // Fall through to direct site link
  }

  return NextResponse.json(
    {
      results: [
        {
          id: "ev-direct",
          title: `Open "${query}" search results on EnergyVoice.com`,
          url: `https://www.energyvoice.com/?s=${encodeURIComponent(query)}`,
          excerpt: "View full EnergyVoice.com search results in a new tab.",
          publishedAt: "",
          publishedTs: 0,
        },
      ],
    },
    { status: 200 }
  );
}
