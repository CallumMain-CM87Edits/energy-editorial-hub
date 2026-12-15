import { NextRequest, NextResponse } from "next/server";

export const runtime = "edge";

interface WpSearchItem {
  id?: number;
  title?: string;
  url?: string;
  subtype?: string;
  date?: string;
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

  // Fetch recent EnergyVoice articles via RSS feed (has exact pubDate & description)
  try {
    const rssUrl = query
      ? `https://www.energyvoice.com/feed/?s=${encodeURIComponent(query)}`
      : "https://www.energyvoice.com/feed/";

    const rssRes = await fetch(rssUrl, {
      headers: {
        Accept: "application/rss+xml, application/xml, text/xml, */*",
        "User-Agent": "EnergyVoiceEditorialHub/1.0",
      },
    });

    if (rssRes.ok) {
      const xml = await rssRes.text();
      const itemMatches = Array.from(
        xml.matchAll(/<item>([\s\S]*?)<\/item>/g)
      ).slice(0, 10);

      if (itemMatches.length > 0) {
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
          const rawDesc =
            block.match(
              /<description><!\[CDATA\[([\s\S]*?)\]\]><\/description>/
            )?.[1] ||
            block.match(/<description>([\s\S]*?)<\/description>/)?.[1] ||
            "";
          const cleanDesc = decodeHtmlEntities(
            rawDesc.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ")
          );
          const parsedTs = pubDate ? Date.parse(pubDate) : 0;

          return {
            id: `ev-rss-${idx}`,
            title: decodeHtmlEntities(rawTitle),
            url: link,
            excerpt: cleanDesc || "EnergyVoice.com",
            publishedAt: pubDate,
            publishedTs: Number.isNaN(parsedTs) ? 0 : parsedTs,
          };
        });

        results.sort((a, b) => (b.publishedTs || 0) - (a.publishedTs || 0));
        return NextResponse.json({ results: results.slice(0, 10) }, { status: 200 });
      }
    }
  } catch {
    // Fall through to WordPress REST search API
  }

  // Fallback to WordPress REST search API (up to 10 items)
  try {
    const wpUrl = query
      ? `https://www.energyvoice.com/wp-json/wp/v2/search?search=${encodeURIComponent(
          query
        )}&per_page=10`
      : "https://www.energyvoice.com/wp-json/wp/v2/search?per_page=10";

    const res = await fetch(wpUrl, {
      headers: {
        Accept: "application/json",
        "User-Agent": "EnergyVoiceEditorialHub/1.0",
      },
    });

    if (res.ok) {
      const data = (await res.json()) as WpSearchItem[];
      const results = (Array.isArray(data) ? data : [])
        .slice(0, 10)
        .map((item, idx) => ({
          id: String(item.id ?? idx),
          title: decodeHtmlEntities(item.title || "Untitled Energy Voice Article"),
          url: item.url || "https://www.energyvoice.com",
          excerpt: item.subtype
            ? `EnergyVoice.com · ${item.subtype.toUpperCase()}`
            : "EnergyVoice.com Coverage",
          publishedAt: item.date || "",
          publishedTs: item.date ? Date.parse(item.date) || Number(item.id ?? 0) : Number(item.id ?? 0),
        }));

      results.sort((a, b) => (b.publishedTs || 0) - (a.publishedTs || 0));
      return NextResponse.json({ results }, { status: 200 });
    }
  } catch {
    // Fall through
  }

  return NextResponse.json({ results: [] }, { status: 200 });
}
