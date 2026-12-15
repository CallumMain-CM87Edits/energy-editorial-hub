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

export interface SearchArticleResult {
  id: string;
  title: string;
  author?: string;
  excerpt: string;
  url: string;
  publishedAt?: string;
  publishedTs?: number;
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

function matchesQuery(item: SearchArticleResult, query: string): boolean {
  const q = query.trim().toLowerCase();
  if (!q) return true;
  const tokens = q.split(/\s+/).filter((t) => t.length >= 2);
  const hay = `${item.title} ${item.excerpt} ${item.author || ""} ${item.url}`.toLowerCase();
  if (hay.includes(q)) return true;
  return tokens.some((tok) => hay.includes(tok));
}

async function fetchFromRss(rssUrl: string): Promise<SearchArticleResult[]> {
  const rssRes = await fetch(rssUrl, {
    headers: {
      Accept: "application/rss+xml, application/xml, text/xml, */*",
      "User-Agent": "Mozilla/5.0 (compatible; EnergyEditorialHub/1.0)",
    },
  });
  if (!rssRes.ok) return [];

  const xml = await rssRes.text();
  const itemMatches = Array.from(xml.matchAll(/<item>([\s\S]*?)<\/item>/g)).slice(
    0,
    25
  );

  return itemMatches.map((match, idx) => {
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
      block.match(/<dc:creator><!\[CDATA\[([\s\S]*?)\]\]><\/dc:creator>/)?.[1] ||
      block.match(/<dc:creator>([\s\S]*?)<\/dc:creator>/)?.[1] ||
      "";
    const rawDesc =
      block.match(/<description><!\[CDATA\[([\s\S]*?)\]\]><\/description>/)?.[1] ||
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
}

async function fetchFromWpPosts(wpUrl: string): Promise<SearchArticleResult[]> {
  const res = await fetch(wpUrl, {
    headers: {
      Accept: "application/json",
      "User-Agent": "Mozilla/5.0 (compatible; EnergyEditorialHub/1.0)",
    },
  });
  if (!res.ok) return [];

  const data = (await res.json()) as WpPostItem[];
  return (Array.isArray(data) ? data : []).slice(0, 25).map((item, idx) => {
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
}

async function fetchLiveSearchResults(query: string): Promise<SearchArticleResult[]> {
  const candidates: SearchArticleResult[] = [];

  // 1) Try RSS search feed when query is non-empty, plus main live RSS feed
  if (query) {
    try {
      const searchRss = await fetchFromRss(
        `https://www.energyvoice.com/feed/?s=${encodeURIComponent(query)}`
      );
      candidates.push(...searchRss);
    } catch {
      // Continue
    }
  }

  try {
    const mainRss = await fetchFromRss("https://www.energyvoice.com/feed/");
    candidates.push(...mainRss);
  } catch {
    // Continue
  }

  // 2) Try WordPress REST API (query-specific if provided, then latest posts)
  if (query) {
    try {
      const wpSearch = await fetchFromWpPosts(
        `https://www.energyvoice.com/wp-json/wp/v2/posts?search=${encodeURIComponent(
          query
        )}&per_page=20&_embed=author`
      );
      candidates.push(...wpSearch);
    } catch {
      // Continue
    }
  }

  if (candidates.length === 0) {
    try {
      const wpLatest = await fetchFromWpPosts(
        "https://www.energyvoice.com/wp-json/wp/v2/posts?per_page=20&_embed=author"
      );
      candidates.push(...wpLatest);
    } catch {
      // Continue
    }
  }

  // Deduplicate by URL/title
  const seen = new Set<string>();
  const unique = candidates.filter((item) => {
    const key = `${item.url.toLowerCase()}::${item.title.toLowerCase()}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });

  const filtered = query
    ? unique.filter((item) => matchesQuery(item, query))
    : unique;

  filtered.sort((a, b) => (b.publishedTs || 0) - (a.publishedTs || 0));
  return filtered.slice(0, 10);
}

export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const query = (searchParams.get("q") || "").trim();

    if (!query) {
      const { data: results, cached } = await getCachedOrFetch(
        "ev-search-v4:__latest__",
        3 * 60 * 1000,
        () => fetchLiveSearchResults("")
      );
      const safe = Array.isArray(results) ? results : [];
      return NextResponse.json(
        { results: safe, cached },
        {
          status: 200,
          headers: {
            "Cache-Control":
              safe.length > 0
                ? "public, max-age=120, s-maxage=180, stale-while-revalidate=180"
                : "no-store",
          },
        }
      );
    }

    // Live query search: do not cache empty results
    const results = await fetchLiveSearchResults(query);
    return NextResponse.json(
      { results, cached: false },
      {
        status: 200,
        headers: {
          "Cache-Control":
            results.length > 0
              ? "public, max-age=60, s-maxage=120, stale-while-revalidate=120"
              : "no-store",
        },
      }
    );
  } catch {
    return NextResponse.json({ results: [], cached: false }, { status: 200 });
  }
}
