"use client";

export const runtime = "edge";

import React, { useCallback, useEffect, useState } from "react";
import {
  HubNavBar,
  SearchResultItem,
  useEditorialSession,
} from "@/lib/editorial-hub";

function cleanResultText(raw: string | undefined): string {
  if (!raw) return "";
  return raw
    .replace(/\bPOST\b/gi, "")
    .replace(/energyvoice\.com\s*[·\-–—|]?\s*/gi, "")
    .replace(/\s+/g, " ")
    .trim();
}

export default function EnergyVoiceSearchPage() {
  const { user, authChecked } = useEditorialSession();

  const [query, setQuery] = useState("");
  const [useAiNl, setUseAiNl] = useState(true);
  const [nlSummary, setNlSummary] = useState<string | null>(null);
  const [articles, setArticles] = useState<SearchResultItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const loadArticles = useCallback(
    async (rawQ: string, enableAi: boolean) => {
      setLoading(true);
      setErrorMsg(null);
      setNlSummary(null);

      try {
        const trimmedRaw = rawQ.trim();
        let effectiveQuery = trimmedRaw;

        if (trimmedRaw.length >= 2) {
          const nlRes = await fetch("/api/nl-search", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            credentials: "include",
            body: JSON.stringify({ query: trimmedRaw, useAi: enableAi }),
          });

          if (nlRes.ok) {
            const nlData = (await nlRes.json()) as {
              expandedTerms?: string[];
              intentSummary?: string;
            };
            if (nlData.intentSummary) {
              setNlSummary(nlData.intentSummary);
            }

            const cleanedWords = trimmedRaw
              .toLowerCase()
              .replace(/[^a-z0-9\s-]/g, " ")
              .split(/\s+/)
              .filter(
                (w) =>
                  w.length >= 2 &&
                  ![
                    "articles",
                    "article",
                    "stories",
                    "story",
                    "about",
                    "recent",
                    "latest",
                    "what",
                    "when",
                    "where",
                    "which",
                    "with",
                    "from",
                    "on",
                    "in",
                    "the",
                    "of",
                    "for",
                    "show",
                    "find",
                  ].includes(w)
              );

            if (cleanedWords.length > 0) {
              effectiveQuery = cleanedWords.slice(0, 4).join(" ");
            } else if (
              Array.isArray(nlData.expandedTerms) &&
              nlData.expandedTerms.length > 0
            ) {
              effectiveQuery = nlData.expandedTerms.slice(0, 3).join(" ");
            }
          }
        }

        const endpoint = effectiveQuery
          ? `/api/search?q=${encodeURIComponent(effectiveQuery)}`
          : "/api/search";
        const res = await fetch(endpoint, { credentials: "include" });
        if (!res.ok) {
          throw new Error(`Search request returned ${res.status}`);
        }
        const data = (await res.json()) as { results?: SearchResultItem[] };
        const list = Array.isArray(data.results)
          ? data.results.slice(0, 10)
          : [];
        setArticles(list);
      } catch (err) {
        setErrorMsg(
          err instanceof Error ? err.message : "Unable to load articles."
        );
      } finally {
        setLoading(false);
      }
    },
    []
  );

  useEffect(() => {
    if (user) {
      loadArticles("", true);
    }
  }, [user, loadArticles]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    loadArticles(query, useAiNl);
  };

  return (
    <div style={{ minHeight: "100vh" }}>
      <HubNavBar user={user} activePage="search" />

      {!authChecked ? (
        <main className="ev-dashboard-wrap">
          <div className="ev-section-panel" style={{ fontSize: "14px" }}>
            Checking session...
          </div>
        </main>
      ) : !user ? (
        <main className="ev-dashboard-wrap">
          <div
            className="ev-section-panel"
            style={{
              maxWidth: "540px",
              margin: "36px auto",
              textAlign: "center",
              padding: "28px",
            }}
          >
            <h1 style={{ fontSize: "20px", fontWeight: 700, margin: "0 0 8px" }}>
              Please log in via EVBooking.link
            </h1>
            <a
              href="https://evbooking.link/login"
              className="ev-booking-hub-btn"
              style={{ padding: "9px 16px", fontSize: "13px" }}
            >
              Go to EVBooking.link Login
            </a>
          </div>
        </main>
      ) : (
        <main className="ev-dashboard-wrap">
          <section className="ev-section-panel" aria-label="Latest Articles">
            <div style={{ marginBottom: "14px" }}>
              <h1 style={{ fontSize: "21px", fontWeight: 700, margin: 0 }}>
                Latest Published Articles
              </h1>
              <p
                style={{
                  fontSize: "13px",
                  color: "var(--color-text-subtle)",
                  margin: "3px 0 0",
                }}
              >
                Live published articles from Energy Voice — supports natural
                language queries and optional AI keyword expansion.
              </p>
            </div>

            <form
              onSubmit={handleSubmit}
              style={{
                display: "flex",
                gap: "10px",
                flexWrap: "wrap",
                alignItems: "center",
              }}
            >
              <input
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Ask in natural language (e.g. 'stories about floating wind in Wales' or 'Hornsea 3')..."
                aria-label="Search articles"
                style={{
                  flex: "1 1 300px",
                  padding: "9px 12px",
                  borderRadius: "var(--radius-sm)",
                  border: "1px solid var(--color-border-strong)",
                  backgroundColor: "var(--color-bg-card)",
                  fontSize: "13px",
                }}
              />
              <button
                type="button"
                onClick={() => setUseAiNl((prev) => !prev)}
                className={`ev-watch-btn ${useAiNl ? "ev-watch-btn-active" : ""}`}
              >
                {useAiNl ? "AI Assist: ON" : "AI Assist: OFF"}
              </button>
              <button
                type="submit"
                disabled={loading}
                className="ev-booking-hub-btn"
                style={{ padding: "9px 18px", fontSize: "13px" }}
              >
                {loading ? "Loading..." : "Search"}
              </button>
              {query.trim() && (
                <button
                  type="button"
                  onClick={() => {
                    setQuery("");
                    setNlSummary(null);
                    loadArticles("", useAiNl);
                  }}
                  className="ev-action-btn"
                >
                  Latest 10
                </button>
              )}
            </form>

            {nlSummary && (
              <div
                style={{
                  marginTop: "10px",
                  fontSize: "12px",
                  color: "var(--color-text-subtle)",
                }}
              >
                {nlSummary}
              </div>
            )}

            {errorMsg && (
              <div
                role="alert"
                style={{
                  marginTop: "12px",
                  padding: "10px 14px",
                  borderRadius: "var(--radius-sm)",
                  backgroundColor: "var(--color-primary-light)",
                  color: "var(--color-primary)",
                  fontSize: "13px",
                  fontWeight: 600,
                }}
              >
                {errorMsg}
              </div>
            )}

            <div
              style={{
                marginTop: "16px",
                border: "1px solid var(--color-border)",
                borderRadius: "6px",
                overflow: "hidden",
              }}
            >
              {loading ? (
                <div
                  style={{
                    padding: "16px",
                    fontSize: "13px",
                    color: "var(--color-text-subtle)",
                  }}
                >
                  Loading articles...
                </div>
              ) : articles.length === 0 ? (
                <div
                  style={{
                    padding: "16px",
                    fontSize: "13px",
                    color: "var(--color-text-subtle)",
                  }}
                >
                  No live articles returned from Energy Voice for this query.
                </div>
              ) : (
                articles.slice(0, 10).map((art, idx) => {
                  const cleanTitle = cleanResultText(art.title);
                  const cleanAuthor = cleanResultText(art.author);
                  const cleanExcerpt = cleanResultText(art.excerpt);
                  const cleanDate = cleanResultText(art.publishedAt);

                  return (
                    <div
                      key={art.id || art.url || idx}
                      style={{
                        padding: "14px 16px",
                        borderBottom:
                          idx === Math.min(articles.length, 10) - 1
                            ? "none"
                            : "1px solid var(--color-border)",
                        display: "flex",
                        justifyContent: "space-between",
                        alignItems: "flex-start",
                        gap: "14px",
                        flexWrap: "wrap",
                      }}
                    >
                      <div style={{ maxWidth: "820px" }}>
                        <a
                          href={art.url}
                          target="_blank"
                          rel="noopener noreferrer"
                          style={{
                            fontSize: "15px",
                            fontWeight: 700,
                            color: "var(--color-primary)",
                            textDecoration: "underline",
                          }}
                        >
                          {cleanTitle}
                        </a>

                        {(cleanAuthor || cleanDate) && (
                          <div
                            className="tabular-nums"
                            style={{
                              fontSize: "12px",
                              fontWeight: 600,
                              color: "var(--color-text-subtle)",
                              marginTop: "3px",
                            }}
                          >
                            {cleanAuthor ? `By ${cleanAuthor}` : ""}
                            {cleanAuthor && cleanDate ? " · " : ""}
                            {cleanDate || ""}
                          </div>
                        )}

                        {cleanExcerpt && (
                          <p
                            style={{
                              fontSize: "13px",
                              color: "var(--color-text-subtle)",
                              margin: "6px 0 0",
                              lineHeight: 1.45,
                            }}
                          >
                            {cleanExcerpt}
                          </p>
                        )}
                      </div>

                      <a
                        href={art.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="ev-source-link-btn"
                      >
                        Read Article
                      </a>
                    </div>
                  );
                })
              )}
            </div>
          </section>
        </main>
      )}
    </div>
  );
}
