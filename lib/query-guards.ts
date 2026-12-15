export const MIN_SEARCH_QUERY_LENGTH = 2;
export const MAX_RESULTS_PER_PAGE = 25;
export const DEFAULT_RESULTS_PER_PAGE = 12;

export function sanitizeSearchQuery(raw: string): string {
  return raw
    .trim()
    .replace(/[^\w\s&./-]/g, " ")
    .replace(/\s+/g, " ")
    .slice(0, 120);
}

export function parseNaturalLanguageSearch(rawQuery: string): {
  cleanedQuery: string;
  terms: string[];
  isNaturalLanguage: boolean;
  detectedBeat?: string;
  detectedParliament?: "UK_PARLIAMENT" | "SCOTTISH_PARLIAMENT";
  detectedSection?: string;
} {
  const cleaned = sanitizeSearchQuery(rawQuery);
  const lower = cleaned.toLowerCase();

  let detectedBeat: string | undefined;
  if (
    lower.includes("north sea") ||
    lower.includes("oil") ||
    lower.includes("gas") ||
    lower.includes("decom") ||
    lower.includes("bp") ||
    lower.includes("nsta")
  ) {
    detectedBeat = "Oil, Gas & Decom";
  } else if (
    lower.includes("wind") ||
    lower.includes("renewable") ||
    lower.includes("scotwind") ||
    lower.includes("cfd") ||
    lower.includes("sse")
  ) {
    detectedBeat = "Offshore Wind & Renewables";
  } else if (
    lower.includes("grid") ||
    lower.includes("neso") ||
    lower.includes("connection") ||
    lower.includes("storage") ||
    lower.includes("ofgem")
  ) {
    detectedBeat = "Grid & Storage";
  } else if (
    lower.includes("hydrogen") ||
    lower.includes("ccus") ||
    lower.includes("grangemouth") ||
    lower.includes("willow") ||
    lower.includes("acorn")
  ) {
    detectedBeat = "Hydrogen & CCUS";
  } else if (
    lower.includes("gb energy") ||
    lower.includes("energy independence") ||
    lower.includes("off-grid") ||
    lower.includes("heating oil")
  ) {
    detectedBeat = "Policy & Workforce";
  }

  let detectedParliament: "UK_PARLIAMENT" | "SCOTTISH_PARLIAMENT" | undefined;
  if (
    lower.includes("holyrood") ||
    lower.includes("scottish parliament") ||
    lower.includes("msp") ||
    lower.includes("spice")
  ) {
    detectedParliament = "SCOTTISH_PARLIAMENT";
  } else if (
    lower.includes("westminster") ||
    lower.includes("uk parliament") ||
    lower.includes("commons") ||
    lower.includes("lords") ||
    lower.includes("hansard")
  ) {
    detectedParliament = "UK_PARLIAMENT";
  }

  let detectedSection: string | undefined;
  if (lower.includes("transition") || lower.includes("wind") || lower.includes("hydrogen")) {
    detectedSection = "Energy Transition";
  } else if (lower.includes("north sea") || lower.includes("oil") || lower.includes("gas")) {
    detectedSection = "North Sea / E&P";
  } else if (lower.includes("policy") || lower.includes("bill") || lower.includes("grid")) {
    detectedSection = "Policy & Markets";
  }

  const stopWords = new Set([
    "show", "me", "find", "search", "for", "about", "on", "in", "the", "a",
    "an", "to", "of", "with", "what", "when", "where", "upcoming", "recent",
    "articles", "article", "debates", "debate", "meetings", "meeting",
    "sessions", "session", "parliament", "uk", "scottish", "any"
  ]);

  const tokens = cleaned
    .split(/\s+/)
    .map((t) => t.trim())
    .filter(Boolean);

  const terms = tokens.filter((token) => {
    const tLower = token.toLowerCase();
    if (/^[A-Z]{2,4}$/.test(token)) return true;
    return !stopWords.has(tLower) && tLower.length >= 2;
  });

  const isNaturalLanguage =
    tokens.length >= 4 ||
    /^(show|find|search|what|when|where|which|any)\b/i.test(cleaned);

  return {
    cleanedQuery: cleaned,
    terms,
    isNaturalLanguage,
    detectedBeat,
    detectedParliament,
    detectedSection,
  };
}

export function clampPageSize(requested?: number): number {
  if (!requested || Number.isNaN(requested)) return DEFAULT_RESULTS_PER_PAGE;
  return Math.max(1, Math.min(MAX_RESULTS_PER_PAGE, Math.floor(requested)));
}
