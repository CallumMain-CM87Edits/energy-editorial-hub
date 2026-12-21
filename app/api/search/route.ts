import { NextResponse } from "next/server";
import {
  getD1Binding,
  readEvArticlesFromD1,
  readPolicyReportsFromD1,
  readRadarEventsFromD1,
} from "@/lib/d1-store";
import type {
  ArchiveResultItem,
  EvArticleSearchItem,
  PolicyReportItem,
  RadarEventItem,
} from "@/lib/editorial-hub";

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

function sanitizeHttpsUrl(raw?: string | null): string | null {
  const s = String(raw || "").trim();
  if (!s) return null;
  try {
    const u = new URL(s);
    if (u.protocol === "https:" || u.protocol === "http:") return u.toString();
  } catch {
    return null;
  }
  return null;
}

async function fetchWithTimeout(
  url: string,
  init: RequestInit,
  timeoutMs = 6500
): Promise<Response | null> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { ...init, signal: controller.signal });
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

function extractWpThumbnail(post: Record<string, unknown>): string | null {
  const direct = sanitizeHttpsUrl(
    typeof post?.featured_image_url === "string" ? post.featured_image_url : null
  );
  if (direct) return direct;
  const yoast = post?.yoast_head_json as
    | { og_image?: Array<{ url?: string }> }
    | undefined;
  const ogUrl = yoast?.og_image?.[0]?.url;
  return sanitizeHttpsUrl(ogUrl);
}

function extractWpCategory(post: Record<string, unknown>, url: string, title: string): string {
  const yoast = post?.yoast_head_json as { articleSection?: unknown } | undefined;
  const sections = Array.isArray(yoast?.articleSection)
    ? yoast.articleSection.map((s) => decodeXmlEntities(String(s || ""))).filter(Boolean)
    : [];
  if (/\/podcast\//i.test(url) || sections.some((s) => /podcast/i.test(s)) || /\bpodcast\b/i.test(title)) {
    return "Podcast";
  }
  const preferred = sections.find((s) => !/^all news$/i.test(s));
  return preferred || sections[0] || "News";
}

// Approach 1: Live WordPress REST / Search fallback for older (>12m) Energy Voice coverage
async function searchEnergyVoiceOlderArchive(
  q: string,
  beforeIso?: string
): Promise<EvArticleSearchItem[]> {
  if (!q) return [];
  const results: EvArticleSearchItem[] = [];
  const seen = new Set<string>();

  const params = new URLSearchParams({
    search: q,
    per_page: "16",
    page: "1",
    order: "desc",
    orderby: "date",
    _fields: "id,date,link,url,title,excerpt,author_name,featured_image_url,yoast_head_json",
  });
  if (beforeIso && /^\d{4}-\d{2}-\d{2}/.test(beforeIso)) {
    params.set("before", beforeIso.includes("T") ? beforeIso : `${beforeIso}T23:59:59Z`);
  }

  const wpRes = await fetchWithTimeout(
    `https://www.energyvoice.com/wp-json/wp/v2/posts?${params.toString()}`,
    {
      headers: {
        Accept: "application/json",
        "User-Agent": "Mozilla/5.0 (compatible; EnergyEditorialHub/1.0)",
      },
    }
  );

  if (wpRes?.ok) {
    try {
      const data = await wpRes.json();
      if (Array.isArray(data)) {
        for (const row of data) {
          const rec = row as Record<string, unknown>;
          const url = sanitizeHttpsUrl(String(rec?.link || rec?.url || ""));
          const titleObj = rec?.title as { rendered?: string } | undefined;
          const excerptObj = rec?.excerpt as { rendered?: string } | undefined;
          const title = decodeXmlEntities(String(titleObj?.rendered || rec?.title || ""));
          if (!url || !title || seen.has(url)) continue;
          seen.add(url);
          results.push({
            url,
            title,
            publishedIso: String(rec?.date || "").slice(0, 10) || "Archive",
            excerpt: decodeXmlEntities(String(excerptObj?.rendered || "")).slice(0, 220),
            category: extractWpCategory(rec, url, title),
            source: "Energy Voice (Archive)",
            authorName: decodeXmlEntities(String(rec?.author_name || "")) || null,
            thumbnailUrl: extractWpThumbnail(rec),
          });
        }
      }
    } catch {
      // Fall through to /search fallback
    }
  }

  if (results.length < 6) {
    const sRes = await fetchWithTimeout(
      `https://www.energyvoice.com/wp-json/wp/v2/search?search=${encodeURIComponent(q)}&per_page=12`,
      {
        headers: {
          Accept: "application/json",
          "User-Agent": "Mozilla/5.0 (compatible; EnergyEditorialHub/1.0)",
        },
      }
    );
    if (sRes?.ok) {
      try {
        const data = await sRes.json();
        if (Array.isArray(data)) {
          for (const row of data) {
            const rec = row as Record<string, unknown>;
            const url = sanitizeHttpsUrl(String(rec?.url || ""));
            const title = decodeXmlEntities(String(rec?.title || ""));
            if (!url || !title || seen.has(url)) continue;
            seen.add(url);
            results.push({
              url,
              title,
              publishedIso: String(rec?.subtype || "Archive"),
              excerpt: "",
              category: /\/podcast\//i.test(url) ? "Podcast" : "News",
              source: "Energy Voice (Archive)",
              authorName: null,
              thumbnailUrl: null,
            });
          }
        }
      } catch {
        // Ignore fallback parse error
      }
    }
  }

  return results;
}

// Approach 4: On-demand historical Parliament & GOV.UK archive search
async function searchExternalParliamentAndGovArchive(
  q: string,
  fromDate?: string
): Promise<ArchiveResultItem[]> {
  if (!q) return [];
  const items: ArchiveResultItem[] = [];
  const seen = new Set<string>();
  const safeFromDate =
    fromDate && /^\d{4}-\d{2}-\d{2}$/.test(fromDate) ? fromDate : "2023-01-01";

  // 1. UK Parliament Committees API (historical events & publications)
  const [evRes, pubRes] = await Promise.all([
    fetchWithTimeout(
      `https://committees-api.parliament.uk/api/Events?FromDate=${safeFromDate}&take=40`,
      { headers: { Accept: "application/json" } }
    ),
    fetchWithTimeout(
      `https://committees-api.parliament.uk/api/Publications?take=50`,
      { headers: { Accept: "application/json" } }
    ),
  ]);

  const lowerQ = q.toLowerCase();

  if (evRes?.ok) {
    try {
      const json = (await evRes.json()) as { items?: Array<Record<string, unknown>> };
      for (const ev of Array.isArray(json?.items) ? json.items : []) {
        const title = decodeXmlEntities(String(ev?.title || ev?.name || ""));
        const comm = Array.isArray(ev?.committees)
          ? (ev.committees as Array<{ name?: string }>).map((c) => c?.name || "").join(", ")
          : "";
        const hay = `${title} ${comm}`.toLowerCase();
        if (!title || !hay.includes(lowerQ)) continue;
        const url = sanitizeHttpsUrl(
          ev?.id ? `https://committees.parliament.uk/event/${ev.id}/formal-meeting/` : null
        );
        if (!url || seen.has(url)) continue;
        seen.add(url);
        items.push({
          id: `arch-ev-${String(ev.id || items.length)}`,
          title: comm ? `${comm} — ${title}` : title,
          source: "UK Parliament (Archive)",
          kind: "radar",
          category: "Parliamentary Archive",
          publishedIso: String(ev?.startDate || safeFromDate).slice(0, 10),
          summary: `Historical committee event (${comm || "UK Parliament"}).`,
          url,
          docType: "Committee Event",
        });
      }
    } catch {
      // Ignore parse error
    }
  }

  if (pubRes?.ok) {
    try {
      const json = (await pubRes.json()) as { items?: Array<Record<string, unknown>> };
      for (const pub of Array.isArray(json?.items) ? json.items : []) {
        const title = decodeXmlEntities(String(pub?.description || pub?.title || ""));
        const comm = Array.isArray(pub?.committees)
          ? (pub.committees as Array<{ name?: string }>).map((c) => c?.name || "").join(", ")
          : "";
        const hay = `${title} ${comm}`.toLowerCase();
        if (!title || !hay.includes(lowerQ)) continue;
        const url = sanitizeHttpsUrl(
          pub?.id ? `https://committees.parliament.uk/publications/${pub.id}/documents/` : null
        );
        if (!url || seen.has(url)) continue;
        seen.add(url);
        items.push({
          id: `arch-pub-${String(pub.id || items.length)}`,
          title: comm ? `${comm}: ${title}` : title,
          source: "UK Parliament Committee (Archive)",
          kind: "report",
          category: "Parliamentary Archive",
          publishedIso: String(pub?.publicationStartDate || safeFromDate).slice(0, 10),
          summary: "Historical UK Parliament committee publication.",
          url,
          docType:
            (pub?.publicationType as { name?: string } | undefined)?.name || "Report",
        });
      }
    } catch {
      // Ignore parse error
    }
  }

  // 2. GOV.UK Search API (DESNZ & OPRED historical filings)
  const govParams = new URLSearchParams({
    q,
    count: "15",
    order: "-public_timestamp",
    fields: "title,link,description,public_timestamp,format",
  });
  govParams.append(
    "filter_any_organisations",
    "department-for-energy-security-and-net-zero"
  );
  govParams.append(
    "filter_any_organisations",
    "offshore-petroleum-regulator-for-environment-and-decommissioning"
  );

  const govRes = await fetchWithTimeout(
    `https://www.gov.uk/api/search.json?${govParams.toString()}`,
    { headers: { Accept: "application/json" } }
  );

  if (govRes?.ok) {
    try {
      const json = (await govRes.json()) as { results?: Array<Record<string, unknown>> };
      for (const r of Array.isArray(json?.results) ? json.results : []) {
        const title = decodeXmlEntities(String(r?.title || ""));
        const rawLink = String(r?.link || "");
        const url = sanitizeHttpsUrl(
          rawLink.startsWith("http") ? rawLink : `https://www.gov.uk${rawLink}`
        );
        if (!title || !url || seen.has(url)) continue;
        seen.add(url);
        items.push({
          id: `arch-gov-${items.length}-${title.slice(0, 16)}`,
          title,
          source: "GOV.UK (Archive)",
          kind: "report",
          category: "Policy & Regulation",
          publishedIso: String(r?.public_timestamp || "").slice(0, 10) || "Archive",
          summary: decodeXmlEntities(String(r?.description || "GOV.UK publication.")),
          url,
          docType: String(r?.format || "Publication"),
        });
      }
    } catch {
      // Ignore parse error
    }
  }

  return items.slice(0, 24);
}

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const q = (searchParams.get("q") || "").trim();
  const author = (searchParams.get("author") || "").trim();
  const category = (searchParams.get("category") || "ALL").trim();
  const includeOlder = searchParams.get("includeOlder") === "1";
  const includeArchive = searchParams.get("includeArchive") === "1";
  const beforeIso = (searchParams.get("before") || "").trim();
  const fromDate = (searchParams.get("fromDate") || "2023-01-01").trim();

  const hasActiveSearch =
    q.length > 0 || author.length > 0 || (category !== "" && category !== "ALL");

  const tokens = tokenizeSearchQuery(q);
  const externalSearchUrl = q
    ? `https://www.energyvoice.com/?s=${encodeURIComponent(q)}`
    : "https://www.energyvoice.com/";

  try {
    const db = getD1Binding();
    let evArticles: EvArticleSearchItem[] = [];
    let evSource = "d1";

    if (db) {
      try {
        evArticles = await readEvArticlesFromD1(db, q, tokens, 40);
        evSource = "d1";
      } catch {
        evArticles = [];
      }
    }

    let olderEvArticles: EvArticleSearchItem[] = [];
    if (includeOlder && q) {
      olderEvArticles = await searchEnergyVoiceOlderArchive(q, beforeIso || undefined);
      evSource = evArticles.length > 0 ? "d1+wp-archive" : "wp-archive";
    } else if (evArticles.length === 0 && q) {
      olderEvArticles = await searchEnergyVoiceOlderArchive(q);
      evSource = "wp-archive";
    }

    let radarMatches: RadarEventItem[] = [];
    let reportMatches: PolicyReportItem[] = [];

    // Default radar and policy reports to empty until a search/filter is carried out
    if (hasActiveSearch && db) {
      const [radar, reports] = await Promise.all([
        readRadarEventsFromD1(db, 250),
        readPolicyReportsFromD1(db, 250),
      ]);

      const matchRecord = (haystack: string) => {
        if (tokens.length === 0) return true;
        const lower = haystack.toLowerCase();
        return tokens.every((tok) => lower.includes(tok));
      };

      radarMatches = radar.filter((item) =>
        matchRecord(
          `${item.title} ${item.summary} ${item.source} ${item.category || ""} ${
            item.committeeOrBody || ""
          } ${item.dateIso}`
        )
      );

      reportMatches = reports.filter((item) =>
        matchRecord(
          `${item.title} ${item.summary} ${item.source} ${item.category || ""} ${
            item.docType || ""
          } ${item.publishedIso}`
        )
      );
    }

    let externalArchiveMatches: ArchiveResultItem[] = [];
    if (includeArchive && q) {
      externalArchiveMatches = await searchExternalParliamentAndGovArchive(q, fromDate);
    }

    return NextResponse.json({
      query: q,
      hasActiveSearch,
      tokens,
      evSource,
      evArticles,
      olderEvArticles,
      radarMatches,
      reportMatches,
      externalArchiveMatches,
      externalSearchUrl,
    });
  } catch (err) {
    return NextResponse.json(
      {
        error: err instanceof Error ? err.message : "Search failed.",
        hasActiveSearch,
        evSource: "error",
        evArticles: [],
        olderEvArticles: [],
        radarMatches: [],
        reportMatches: [],
        externalArchiveMatches: [],
        externalSearchUrl,
      },
      { status: 500 }
    );
  }
}
