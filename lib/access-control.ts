import { UserRole } from "@/types/editorial";

export const USER_ROLES: UserRole[] = [
  "EDITORIAL",
  "BOOKING",
  "ADMIN",
  "AV_STAFF",
];

export function canAccessEditorialHub(role: UserRole): boolean {
  return role === "EDITORIAL" || role === "ADMIN" || role === "AV_STAFF";
}

export function canAccessLiveCostData(role: UserRole): boolean {
  return role === "ADMIN" || role === "AV_STAFF";
}

export function canSeeEventArchiveAndMemberHub(role: UserRole): boolean {
  return role === "ADMIN" || role === "AV_STAFF";
}
