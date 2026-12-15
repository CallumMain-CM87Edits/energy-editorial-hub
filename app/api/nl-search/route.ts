import { NextRequest, NextResponse } from "next/server";

export const runtime = "edge";

interface CloudflareAiBinding {
  run: (model: string, input: Record<string, unknown>) => Promise<unknown>;
}

interface ParsedNlQuery {
  expandedTerms: string[];
  parliament: "ALL" | "UK_PARL" | "SCOT_PARL" | "WELSH_PARL";
  categoryHint: string;
  intentSummary: string;
  usedCloudflareAi: boolean;
}

const STOP_WORDS = new Set([
  "a",
  "an",
  "and",
  "are",
  "as",
  "at",
  "be",
  "by",
  "did",
  "do",
  "for",
  "from",
  "get",
  "has",
  "have",
  "how",
  "in",
  "into",
  "is",
  "it",
  "of",
  "on",
  "or",
  "our",
  "show",
  "find",
  "what",
  "when",
  "where",
  "which",
  "who",
  "with",
  "about",
  "sessions",
  "session",
  "events",
  "event",
  "articles",
  "article",
  "stories",
  "story",
  "any",
  "all",
  "the",
  "to",
]);

function inferParliament(
  text: string
): "ALL" | "UK_PARL" | "SCOT_PARL" | "WELSH_PARL" {
  const q = text.toLowerCase();
  if (
    q.includes("senedd") ||
    q.includes("welsh") ||
    q.includes("wales") ||
    q.includes("cardiff") ||
    q.includes("celtic sea")
  ) {
    return "WELSH_PARL";
  }
  if (
    q.includes("scotparl") ||
    q.includes("scottish parliament") ||
    q.includes("holyrood") ||
    q.includes("scotland") ||
    q.includes("aberdeen") ||
    q.includes("grangemouth") ||
    q.includes("project willow") ||
    q.includes("scotwind")
  ) {
    return "SCOT_PARL";
  }
  if (
    q.includes("uk parl") ||
    q.includes("uk parliament") ||
    q.includes("westminster") ||
    q.includes("commons") ||
    q.includes("lords") ||
    q.includes("neso") ||
    q.includes("ofgem") ||
    q.includes("desnz") ||
    q.includes("gb energy") ||
    q.includes("jackdaw")
  ) {
    return "UK_PARL";
  }
  return "ALL";
}

function inferCategory(text: string): string {
  const q = text.toLowerCase();
  if (
    q.includes("wind") ||
    q.includes("cfd") ||
    q.includes("scotwind") ||
    q.includes("celtic sea")
  ) {
    return "Offshore Wind";
  }
  if (
    q.includes("grid") ||
    q.includes("neso") ||
    q.includes("ofgem") ||
    q.includes("interconnector") ||
    q.includes("transmission")
  ) {
    return "Grid & Power";
  }
  if (
    q.includes("hydrogen") ||
    q.includes("ccs") ||
    q.includes("ccus") ||
    q.includes("acorn") ||
    q.includes("willow")
  ) {
    return "Hydrogen & CCS";
  }
  if (
    q.includes("jackdaw") ||
    q.includes("oil") ||
    q.includes("gas") ||
    q.includes("north sea") ||
    q.includes("nsta")
  ) {
    return "Oil & Gas";
  }
  return "All";
}

function localKeywordParser(rawQuery: string): ParsedNlQuery {
  const cleaned = rawQuery.replace(/[^a-zA-Z0-9\s-]/g, " ").trim();
  const words = cleaned
    .toLowerCase()
    .split(/\s+/)
    .filter((w) => w.length >= 2 && !STOP_WORDS.has(w));

  const terms = new Set<string>(words);
  const lower = rawQuery.toLowerCase();

  if (lower.includes("grangemouth") || lower.includes("willow")) {
    terms.add("grangemouth");
    terms.add("project willow");
    terms.add("decarbonisation");
    terms.add("heat networks");
  }
  if (lower.includes("jackdaw")) {
    terms.add("jackdaw");
    terms.add("north sea");
    terms.add("gas");
    terms.add("licensing");
  }
  if (
    lower.includes("grid") ||
    lower.includes("interconnector") ||
    lower.includes("neso")
  ) {
    terms.add("grid");
    terms.add("transmission");
    terms.add("neso");
    terms.add("ofgem");
  }
  if (lower.includes("wind") || lower.includes("celtic")) {
    terms.add("wind");
    terms.add("offshore");
    terms.add("celtic sea");
    terms.add("cfd");
  }

  const expandedList = Array.from(terms).slice(0, 8);
  return {
    expandedTerms: expandedList,
    parliament: inferParliament(rawQuery),
    categoryHint: inferCategory(rawQuery),
    intentSummary:
      expandedList.length > 0
        ? `Cloudflare AI assist ready · Terms: ${expandedList.join(", ")}`
        : "Showing matching energy items",
    usedCloudflareAi: false,
  };
}

function getCloudflareAiBinding(): CloudflareAiBinding | null {
  const g = globalThis as unknown as {
    env?: { AI?: CloudflareAiBinding };
    __env?: { AI?: CloudflareAiBinding };
  };
  const binding = g.env?.AI || g.__env?.AI;
  if (binding && typeof binding.run === "function") {
    return binding;
  }
  return null;
}

export async function POST(request: NextRequest) {
  let body: { query?: string; useAi?: boolean } = {};
  try {
    body = (await request.json()) as { query?: string; useAi?: boolean };
  } catch {
    return NextResponse.json({ error: "Invalid request body" }, { status: 400 });
  }

  const query = (body.query || "").trim().slice(0, 240);
  if (!query) {
    return NextResponse.json(
      {
        expandedTerms: [],
        parliament: "ALL",
        categoryHint: "All",
        intentSummary: "",
        usedCloudflareAi: false,
      },
      { status: 200 }
    );
  }

  const base = localKeywordParser(query);

  if (!body.useAi) {
    return NextResponse.json(base, { status: 200 });
  }

  const cfAi = getCloudflareAiBinding();
  if (!cfAi) {
    return NextResponse.json(
      {
        ...base,
        intentSummary: `${base.intentSummary} (Bind Cloudflare Workers AI as AI to run model inference)`,
        usedCloudflareAi: false,
      },
      { status: 200 }
    );
  }

  try {
    const prompt = [
      "Extract up to 6 concise UK energy/parliament search keywords (JSON only) from this newsroom query.",
      'Return ONLY valid JSON: {"keywords":["..."],"parliament":"ALL|UK_PARL|SCOT_PARL|WELSH_PARL","summary":"short phrase"}',
      `Query: ${query}`,
    ].join("\n");

    const aiResponse = await cfAi.run("@cf/meta/llama-3.1-8b-instruct", {
      messages: [
        {
          role: "system",
          content:
            "You extract concise search keywords for UK energy newsrooms. Reply strictly with valid JSON.",
        },
        { role: "user", content: prompt },
      ],
      max_tokens: 120,
      temperature: 0.1,
    });

    const rawText =
      typeof aiResponse === "object" &&
      aiResponse !== null &&
      "response" in aiResponse &&
      typeof (aiResponse as { response?: unknown }).response === "string"
        ? (aiResponse as { response: string }).response
        : "";

    const jsonMatch = rawText.match(/\{[\s\S]*\}/);
    if (jsonMatch) {
      const parsed = JSON.parse(jsonMatch[0]) as {
        keywords?: unknown;
        parliament?: unknown;
        summary?: unknown;
      };

      const aiKeywords = Array.isArray(parsed.keywords)
        ? parsed.keywords
            .filter((k): k is string => typeof k === "string")
            .map((k) => k.trim().toLowerCase())
            .filter((k) => k.length >= 2 && k.length <= 40)
        : [];

      const merged = Array.from(
        new Set([...base.expandedTerms, ...aiKeywords])
      ).slice(0, 8);

      const validParl =
        parsed.parliament === "UK_PARL" ||
        parsed.parliament === "SCOT_PARL" ||
        parsed.parliament === "WELSH_PARL" ||
        parsed.parliament === "ALL"
          ? parsed.parliament
          : base.parliament;

      return NextResponse.json(
        {
          expandedTerms: merged.length > 0 ? merged : base.expandedTerms,
          parliament: validParl,
          categoryHint: base.categoryHint,
          intentSummary:
            typeof parsed.summary === "string" && parsed.summary.trim()
              ? `Cloudflare AI: ${parsed.summary.trim().slice(0, 120)}`
              : `Cloudflare AI terms: ${merged.join(", ")}`,
          usedCloudflareAi: true,
        },
        { status: 200 }
      );
    }
  } catch {
    // Fallback to deterministic expansion without error
  }

  return NextResponse.json(base, { status: 200 });
}
