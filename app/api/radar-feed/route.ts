import { NextResponse } from "next/server";

export const runtime = "edge";

interface LiveRadarFeedItem {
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
}

interface UkCommitteeEvent {
  id?: number;
  startDate?: string;
  endDate?: string;
  committee?: { name?: string };
  location?: string;
}

export async function GET() {
  const items: LiveRadarFeedItem[] = [];

  // Fetch upcoming/recent UK Parliament committee events from official Committees API
  try {
    const res = await fetch(
      "https://committees-api.parliament.uk/api/CommitteeEvents?take=15",
      {
        headers: {
          Accept: "application/json",
          "User-Agent": "EnergyVoiceEditorialHub/1.0",
        },
      }
    );

    if (res.ok) {
      const json = (await res.json()) as { items?: UkCommitteeEvent[] };
      const list = Array.isArray(json.items) ? json.items : [];
      for (const ev of list) {
        const commName = ev.committee?.name || "UK Parliament Committee";
        const hay = `${commName} ${ev.location || ""}`.toLowerCase();
        const isEnergyRelated =
          hay.includes("energy") ||
          hay.includes("net zero") ||
          hay.includes("scottish") ||
          hay.includes("welsh") ||
          hay.includes("climate") ||
          hay.includes("environment") ||
          hay.includes("science");

        if (!isEnergyRelated || !ev.startDate) continue;

        const dateIso = ev.startDate.slice(0, 10);
        const timePart = ev.startDate.includes("T")
          ? `${ev.startDate.slice(11, 16)} GMT`
          : "00:00 GMT";

        items.push({
          id: `uk-comm-${ev.id ?? dateIso}-${items.length}`,
          title: `${commName} — Committee Session`,
          source: "UK Parliament",
          region: "UK",
          parliament: "UK_PARL",
          category: "Policy & Regulation",
          dateIso,
          timeLabel: timePart,
          summary: ev.location
            ? `Scheduled at ${ev.location}.`
            : "UK Parliament committee session.",
          url: "https://committees.parliament.uk",
          liveStreamUrl: "https://www.parliamentlive.tv/Commons",
        });
      }
    }
  } catch {
    // Ignore transient upstream feed issues
  }

  return NextResponse.json({ items }, { status: 200 });
}
