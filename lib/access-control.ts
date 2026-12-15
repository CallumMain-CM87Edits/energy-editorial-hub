import { SharedAuthGroup } from "@/types/editorial";

export const SHARED_AUTH_GROUPS: SharedAuthGroup[] = [
  "EDITORIAL",
  "EVENTS",
  "ADMIN",
  "AV_STAFF",
];

export function canAccessEditorialHub(group: SharedAuthGroup): boolean {
  return group === "EDITORIAL" || group === "ADMIN" || group === "AV_STAFF";
}

export function canAccessLiveCostData(group: SharedAuthGroup): boolean {
  return group === "ADMIN" || group === "AV_STAFF";
}

export function canSeeEventArchiveAndMemberHub(group: SharedAuthGroup): boolean {
  return group === "ADMIN" || group === "AV_STAFF";
}

export function canBookEditorialJob(group: SharedAuthGroup): boolean {
  return group === "EDITORIAL" || group === "ADMIN" || group === "AV_STAFF";
}
