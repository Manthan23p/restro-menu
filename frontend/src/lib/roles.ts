import type { Role } from "./types";

/** Where each role lands after opening its sign-in link. */
export const ROLE_HOME: Record<Role, string> = {
  Admin: "/admin",
  Cashier: "/cashier",
  Kitchen: "/kitchen",
  Waiter: "/waiter",
};

export const ROLE_LABEL: Record<Role, string> = {
  Admin: "Admin",
  Cashier: "Cashier",
  Kitchen: "Kitchen",
  Waiter: "Waiter",
};

export function isRole(value: unknown): value is Role {
  return typeof value === "string" && value in ROLE_HOME;
}

/** Fired on window after the admin sets or removes a staff screen's token, so the sidebar can update its links. */
export const STAFF_CHANGED_EVENT = "rm-staff-changed";
