export type SharedAuthGroup = "EDITORIAL" | "EVENTS" | "ADMIN" | "AV_STAFF";

export type EditorialBeat =
  | "Oil, Gas & Decom"
  | "Offshore Wind & Renewables"
  | "Grid & Storage"
  | "Hydrogen & CCUS"
  | "Nuclear"
  | "Policy & Workforce";

export interface PastCoverageMatch {
  title: string;
  url: string;
  publishedAt: string;
  section: string;
}

export interface RadarItem {
  id: string;
  source: "UK_PARLIAMENT" | "SCOTTISH_PARLIAMENT";
  chamberOrBody: string;
  itemType:
    | "Debate"
    | "Committee"
    | "Bill"
    | "Oral Question"
    | "Written Question"
    | "Motion"
    | "Call for Evidence";
  title: string;
  detailSummary: string;
  beat: EditorialBeat;
  scheduledDate: string | null;
  timeWindow: string;
  deadlineDate?: string;
  isPastEvent: boolean;
  sourceUrl: string;
  transcriptOrBriefUrl?: string;
  transcriptLabel?: string;
  entities: string[];
  pastCoverage: PastCoverageMatch[];
}

export interface EvArticle {
  id: string;
  url: string;
  title: string;
  section: string;
  author: string;
  publishedAt: string;
  excerpt: string;
  entities: string[];
}

export interface JobBookingDraft {
  brand: "Energy Voice" | "E-FWD" | "Bunkered" | "Scots Mag";
  bookingType: "Event Coverage" | "Interview" | "Record and Edit" | "Podcast Recording";
  date: string;
  details: string;
}
