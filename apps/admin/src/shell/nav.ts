import { can } from "@kcom/permissions";
import type { Permission, UserRole } from "@kcom/permissions";

export interface NavItem {
  label: string;
  path: string;
  /** Permission needed to see and open the page. */
  permission: Permission;
}

const items = [
  { label: "Dashboard", path: "/", permission: "content:read" },
  { label: "Capsules", path: "/capsules", permission: "content:read" },
  { label: "Pages", path: "/pages", permission: "content:read" },
  { label: "Blog", path: "/blog", permission: "content:read" },
  { label: "Events", path: "/events", permission: "content:read" },
  { label: "Books", path: "/books", permission: "content:read" },
  { label: "Inbox", path: "/inbox", permission: "inbox:read" },
  { label: "Subscribers", path: "/subscribers", permission: "content:read" },
  { label: "Donations", path: "/donations", permission: "users:manage" },
  { label: "Users", path: "/users", permission: "users:manage" },
  { label: "Settings", path: "/settings", permission: "users:manage" },
] as const satisfies readonly NavItem[];

export const navItems: readonly NavItem[] = items;

/** The paths in the menu, so that a renamed one is a compile error wherever it is asked for. */
export type NavPath = (typeof items)[number]["path"];

export const navFor = (role: UserRole) => navItems.filter((item) => can(role, item.permission));

/** Whether the role may open the menu page at this path. */
export const canOpen = (role: UserRole, path: NavPath) =>
  navFor(role).some((item) => item.path === path);

/** The nav item whose path is this pathname or a parent of it. */
export const navItemFor = (pathname: string) =>
  navItems.find((i) =>
    i.path === "/" ? pathname === "/" : pathname === i.path || pathname.startsWith(`${i.path}/`),
  );
