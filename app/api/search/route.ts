import { NextRequest, NextResponse } from "next/server";
import { getCachedOrFetch } from "@/lib/editorial-hub";

export const runtime = "edge";

interface WpPostItem {
  id?: number;
  title?: { rendered?: string } | string;
  excerpt?: { rendered?: string } | string;
  link?: string;
  url?: string;
  date?: string;
  _embedded?: {
    author?: Array<{ name?: string }>;
  };
}

function decodeHtmlEntities(input: string): string {
  return input
    .replace(/&#8217;|&#8216;/g, "'")
    .replace(/&#8220;|&#8221;/g, '"')
    .replace(/&#038;|&amp;/g, "&")
    .replace(/&quot;/g, '"')
    .replace(/&#039;/g, "'")
    .replace(/&nbsp;/g, " ")
    .trim();
}

function stripHtml(html: string): string {
  return decodeHtmlEntities(
    html
      .replace(/<[^>]+>/g, " ")
      .replace(/\[&hellip;\]|&hellip;/g, "…")
      .replace(/\s+/g, " ")
  );
}

export async function GET(request: NextRequest) {
  const { searchParams } = new URL(request.url);
  const query = (searchParams.get("q") || "").trim();
  const cacheKey = `ev-search:${query.toLowerCase() || "__latest__"}`;

  const { data: results, cached } = await getCachedOrFetch(
    cacheKey,
    5 * 60 * 1000,
    async () => {

  // 1) RSS search/latest feed includes author (<dc:creator>), excerpt (<description>), and pubDate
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
          const rawCreator =
            block.match(
              /<dc:creator><!\[CDATA\[([\s\S]*?)\]\]><\/dc:creator>/
            )?.[1] ||
            block.match(/<dc:creator>([\s\S]*?)<\/dc:creator>/)?.[1] ||
            "";
          const rawDesc =
            block.match(
              /<description><!\[CDATA\[([\s\S]*?)\]\]><\/description>/
            )?.[1] ||
            block.match(/<description>([\s\S]*?)<\/description>/)?.[1] ||
            "";

          const parsedTs = pubDate ? Date.parse(pubDate) : 0;

          return {
            id: `ev-rss-${idx}`,
            title: stripHtml(rawTitle),
            author: stripHtml(rawCreator),
            excerpt: stripHtml(rawDesc),
            url: link,
            publishedAt: pubDate,
            publishedTs: Number.isNaN(parsedTs) ? 0 : parsedTs,
          };
        });

        results.sort((a, b) => (b.publishedTs || 0) - (a.publishedTs || 0));
        return NextResponse.json(
          { results: results.slice(0, 10) },
          { status: 200 }
        );
      }
    }
  } catch {
    // Fall through to WordPress posts endpoint
  }

  // 2) Fallback to WordPress /wp/v2/posts with _embed for author & excerpt
  try {
    const wpUrl = query
      ? `https://www.energyvoice.com/wp-json/wp/v2/posts?search=${encodeURIComponent(
          query
        )}&per_page=10&_embed=author`
      : "https://www.energyvoice.com/wp-json/wp/v2/posts?per_page=10&_embed=author";

    const res = await fetch(wpUrl, {
      headers: {
        Accept: "application/json",
        "User-Agent": "EnergyVoiceEditorialHub/1.0",
      },
    });

    if (res.ok) {
      const data = (await res.json()) as WpPostItem[];
      const results = (Array.isArray(data) ? data : [])
        .slice(0, 10)
        .map((item, idx) => {
          const rawTitle =
            typeof item.title === "string"
              ? item.title
              : item.title?.rendered || "Energy Voice Article";
          const rawExcerpt =
            typeof item.excerpt === "string"
              ? item.excerpt
              : item.excerpt?.rendered || "";
          const authorName = item._embedded?.author?.[0]?.name || "";
          const link = item.link || item.url || "https://www.energyvoice.com";
          const pubDate = item.date || "";
          const parsedTs = pubDate ? Date.parse(pubDate) : Number(item.id ?? 0);

          return {
            id: String(item.id ?? idx),
            title: stripHtml(rawTitle),
            author: stripHtml(authorName),
            excerpt: stripHtml(rawExcerpt),
            url: link,
            publishedAt: pubDate,
            publishedTs: Number.isNaN(parsedTs) ? 0 : parsedTs,
          };
        });

      results.sort((a, b) => (b.publishedTs || 0) - (a.publishedTs || 0));
      return NextResponse.json({ results }, { status: 200 });
    }
  } catch {
    // Fall through
  }

        return [];
    }
  );

  return NextResponse.json(
    { results, cached },
    {
      status: 200,
      headers: {
        "Cache-Control": "public, max-age=180, s-maxage=300, stale-while-revalidate=300",
      },
    }
  );
}
