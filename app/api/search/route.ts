import { NextRequest, NextResponse } from "next/server";
import {
  MIN_SEARCH_QUERY_LENGTH,
  parseNaturalLanguageSearch,
} from "@/lib/query-guards";
import { SEED_EV_ARTICLES } from "@/lib/seed-data";
import { EvArticle } from "@/types/editorial";

export const runtime = "edge";

function decodeXmlEntities(raw: string): string {
  return raw
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#039;|&#39;|&apos;/g, "'")
    .replace(/&#8217;|&#8216;/g, "'")
    .replace(/&#8220;|&#8221;/g, '"')
    .replace(/&#8211;|&#8212;/g, "-")
    .replace(/<[^>]+>/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function parseEnergyVoiceRss(xml: string): EvArticle[] {
  const items: EvArticle[] = [];
  const itemMatches = xml.match(/<item>([\s\S]*?)<\/item>/gi) || [];

  for (let i = 0; i < Math.min(itemMatches.length, 25); i++) {
    const block = itemMatches[i];
    const titleMatch = block.match(/<title>([\s\S]*?)<\/title>/i);
    const linkMatch = block.match(/<link>([\s\S]*?)<\/link>/i);
    const pubDateMatch = block.match(/<pubDate>([\s\S]*?)<\/pubDate>/i);
    const creatorMatch = block.match(/<dc:creator>([\s\S]*?)<\/dc:creator>/i);
    const categoryMatch = block.match(/<category>([\s\S]*?)<\/category>/i);
    const descMatch = block.match(/<description>([\s\S]*?)<\/description>/i);

    const title = titleMatch ? decodeXmlEntities(titleMatch[1]) : "";
    const url = linkMatch ? decodeXmlEntities(linkMatch[1]) : "";
    if (!title || !url || !url.startsWith("https://www.energyvoice.com/")) {
      continue;
    }

    let publishedAt = "Recent";
    if (pubDateMatch) {
      const parsedDate = new Date(decodeXmlEntities(pubDateMatch[1]));
      if (!Number.isNaN(parsedDate.getTime())) {
        publishedAt = parsedDate.toISOString().slice(0, 10);
      }
    }

    const section = categoryMatch
      ? decodeXmlEntities(categoryMatch[1])
      : "Energy Voice";
    const author = creatorMatch
      ? decodeXmlEntities(creatorMatch[1])
      : "Energy Voice Desk";
    const excerpt = descMatch
      ? decodeXmlEntities(descMatch[1]).slice(0, 260)
      : "Published on EnergyVoice.com";

    items.push({
      id: `live-ev-${i}-${url.slice(-24)}`,
      url,
      title,
      section,
      author,
      publishedAt,
      excerpt,
      entities: [],
    });
  }

  return items;
}

export async function GET(req: NextRequest) {
  const { searchParams } = new URL(req.url);
  const rawQ = (searchParams.get("q") || "").trim();
  const sectionFilter = (searchParams.get("section") || "ALL").trim();

  const parsed = parseNaturalLanguageSearch(rawQ);
  const searchTerms =
    parsed.terms.length > 0
      ? parsed.terms.join(" ")
      : parsed.cleanedQuery;

  // When no query is entered, return recent feed items
  const feedUrl =
    searchTerms.length >= MIN_SEARCH_QUERY_LENGTH
      ? `https://www.energyvoice.com/?s=${encodeURIComponent(searchTerms)}&feed=rss2`
      : "https://www.energyvoice.com/feed/";

  let liveArticles: EvArticle[] = [];
  let sourceMode: "live_rss" | "seed_fallback" = "live_rss";

  try {
    const res = await fetch(feedUrl, {
      headers: {
        "User-Agent": "EnergyEditorialHub/1.0 (+https://editorial.evbooking.link)",
        Accept: "application/rss+xml, application/xml, text/xml;q=0.9",
      },
      next: { revalidate: 300 },
    });

    if (res.ok) {
      const xml = await res.text();
      liveArticles = parseEnergyVoiceRss(xml);
    }
  } catch {
    // Fallback to seed index if upstream feed times out
  }

  if (liveArticles.length === 0 && searchTerms.length < MIN_SEARCH_QUERY_LENGTH) {
    sourceMode = "seed_fallback";
    liveArticles = SEED_EV_ARTICLES;
  } else if (liveArticles.length === 0) {
    // Check local fallback articles if live RSS returned 0
    const localMatches = SEED_EV_ARTICLES.filter((a) => {
      const hay = `${a.title} ${a.excerpt} ${a.entities.join(" ")}`.toLowerCase();
      return parsed.terms.every((t) => hay.includes(t.toLowerCase()));
    });
    if (localMatches.length > 0) {
      sourceMode = "seed_fallback";
      liveArticles = localMatches;
    }
  }

  const filtered =
    sectionFilter && sectionFilter !== "ALL"
      ? liveArticles.filter((a) =>
          a.section.toLowerCase().includes(sectionFilter.toLowerCase())
        )
      : liveArticles;

  return NextResponse.json(
    {
      articles: filtered,
      interpretedTerms: parsed.terms,
      isNaturalLanguage: parsed.isNaturalLanguage,
      sourceMode,
    },
    {
      status: 200,
      headers: {
        "Cache-Control": "public, s-maxage=180, stale-while-revalidate=300",
      },
    }
  );
}
