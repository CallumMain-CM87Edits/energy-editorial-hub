import { NextRequest, NextResponse } from "next/server";
import { matchesEnergyCriteria } from "@/lib/editorial-hub";
import {
  getD1Binding,
  recordFeedSyncState,
  upsertPolicyReportsToD1,
  upsertRadarEventsToD1,
} from "@/lib/d1-store";

export const runtime = "edge";

interface UkEventRecord {
  id?: number;
  startDate?: string;
  title?: string;
  committee?: { name?: string };
  location?: string;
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

function isPolicyPaperItem(title: string, summary: string, link: string): boolean {
  const hay = `${title} ${summary} ${link}`.toLowerCase();
  const excludedNonPolicy =
    hay.includes("press release") ||
    hay.includes("news story") ||
    hay.includes("open consultation") ||
    hay.includes("closed consultation") ||
    hay.includes("transparency") ||
    hay.includes("freedom of information") ||
    hay.includes("official statistics") ||
    hay.includes("national statistics");

  if (excludedNonPolicy && !hay.includes("policy paper")) return false;
  return (
    hay.includes("policy paper") ||
    hay.includes("policy-paper") ||
    hay.includes("policy update") ||
    hay.includes("strategy") ||
    hay.includes("framework") ||
    hay.includes("action plan") ||
    hay.includes("roadmap") ||
    hay.includes("/government/publications/") ||
    hay.includes("policy")
  );
}

export async function GET(request: NextRequest) {
  try {
    const db = getD1Binding(request);
    const radarToUpsert: Array<{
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
    }> = [];

    const reportsToUpsert: Array<{
      id: string;
      title: string;
      source: string;
      region: "UK" | "Scotland" | "Wales";
      parliament: "UK_PARL" | "SCOT_PARL" | "WELSH_PARL";
      category: string;
      publishedIso: string;
      summary: string;
      url: string;
      docType?: string;
    }> = [];

    // 1) UK Parliament committee events (/api/Events and /api/CommitteeEvents)
    for (const apiUrl of [
      "https://committees-api.parliament.uk/api/Events?take=30",
      "https://committees-api.parliament.uk/api/CommitteeEvents?take=30",
    ]) {
      try {
        const res = await fetch(apiUrl, {
          headers: {
            Accept: "application/json",
            "User-Agent": "Mozilla/5.0 (compatible; EnergyEditorialHub/1.0)",
          },
        });
        if (res.ok) {
          const json = (await res.json()) as { items?: UkEventRecord[] };
          const list = Array.isArray(json.items) ? json.items : [];
          for (const ev of list) {
            const commName = ev.committee?.name || "UK Parliament Committee";
            const title = ev.title
              ? `${commName} — ${ev.title}`
              : `${commName} — Committee Session`;
            if (
              !matchesEnergyCriteria(`${title} ${ev.location || ""}`) ||
              !ev.startDate
            ) {
              continue;
            }
            const dateIso = ev.startDate.slice(0, 10);
            const timeLabel = ev.startDate.includes("T")
              ? `${ev.startDate.slice(11, 16)} GMT`
              : "00:00 GMT";

            radarToUpsert.push({
              id: `uk-ev-${ev.id ?? dateIso}-${radarToUpsert.length}`,
              title,
              source: "UK Parliament",
              region: "UK",
              parliament: "UK_PARL",
              category: "Policy & Regulation",
              dateIso,
              timeLabel,
              summary: ev.location
                ? `Scheduled at ${ev.location}.`
                : "UK Parliament committee event.",
              url: "https://committees.parliament.uk",
              liveStreamUrl: "https://www.parliamentlive.tv/Commons",
              committeeOrBody: commName,
              location: ev.location || "Westminster, London",
            });
          }
        }
      } catch {
        // Continue
      }
    }

    // 2) DESNZ policy papers feed
    try {
      const desnzRes = await fetch(
        "https://www.gov.uk/government/organisations/department-for-energy-security-and-net-zero.atom",
        {
          headers: {
            Accept: "application/atom+xml, application/xml, text/xml, */*",
            "User-Agent": "Mozilla/5.0 (compatible; EnergyEditorialHub/1.0)",
          },
        }
      );
      if (desnzRes.ok) {
        const xml = await desnzRes.text();
        const entries = Array.from(
          xml.matchAll(/<entry>([\s\S]*?)<\/entry>/g)
        ).slice(0, 35);

        for (let i = 0; i < entries.length; i++) {
          const block = entries[i][1] || "";
          const title = decodeXml(
            block.match(/<title>([\s\S]*?)<\/title>/)?.[1] || ""
          );
          const summary = decodeXml(
            block.match(/<summary>([\s\S]*?)<\/summary>/)?.[1] ||
              block.match(/<content>([\s\S]*?)<\/content>/)?.[1] ||
              ""
          );
          const link = decodeXml(
            block.match(/<link[^>]*href=["']([^"']+)["']/)?.[1] || ""
          );
          const updatedRaw = decodeXml(
            block.match(/<updated>([\s\S]*?)<\/updated>/)?.[1] || ""
          );

          if (!title) continue;
          if (!matchesEnergyCriteria(`${title} ${summary}`)) continue;
          if (!isPolicyPaperItem(title, summary, link)) continue;

          const dt = updatedRaw ? new Date(updatedRaw) : new Date();
          const publishedIso = (Number.isNaN(dt.getTime()) ? new Date() : dt)
            .toISOString()
            .slice(0, 10);

          reportsToUpsert.push({
            id: `desnz-${i}-${publishedIso}`,
            title,
            source: "DESNZ (Policy Paper)",
            region: "UK",
            parliament: "UK_PARL",
            category: "Policy & Regulation",
            publishedIso,
            summary: summary || "DESNZ policy paper.",
            url:
              link ||
              "https://www.gov.uk/government/organisations/department-for-energy-security-and-net-zero",
            docType: "Policy paper",
          });
        }
      }
    } catch {
      // Continue
    }

    let radarSaved = 0;
    let reportsSaved = 0;

    if (db) {
      radarSaved = await upsertRadarEventsToD1(db, radarToUpsert);
      reportsSaved = await upsertPolicyReportsToD1(db, reportsToUpsert);
      await recordFeedSyncState(
        db,
        "radar_events",
        radarSaved,
        radarSaved > 0 ? "ok" : "empty"
      );
      await recordFeedSyncState(
        db,
        "policy_reports",
        reportsSaved,
        reportsSaved > 0 ? "ok" : "empty"
      );
    }

    return NextResponse.json(
      {
        d1Connected: Boolean(db),
        radarFetched: radarToUpsert.length,
        radarSaved,
        reportsFetched: reportsToUpsert.length,
        reportsSaved,
      },
      { status: 200 }
    );
  } catch {
    return NextResponse.json(
      { d1Connected: false, radarSaved: 0, reportsSaved: 0 },
      { status: 200 }
    );
  }
}
