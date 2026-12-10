import { BoxIcon, CalendarIcon, LayoutGridIcon, ListIcon, PieChartIcon, TableIcon, UserCircleIcon, PageIcon } from "@/icons";
import type { NavItem } from "./types";

export const navItems: NavItem[] = [
  { icon: <LayoutGridIcon className="size-6" />, key: "overview", path: "/" },
  { icon: <BoxIcon className="size-6" />, key: "companies", path: "/companies", only: "sa" },
  { icon: <ListIcon className="size-6" />, key: "fleet", path: "/fleet", only: "sa" },
  { icon: <ListIcon className="size-6" />, key: "vehicles", path: "/vehicles", only: "co" },
  { icon: <CalendarIcon className="size-6" />, key: "bookings", path: "/bookings" },
  { icon: <UserCircleIcon className="size-6" />, key: "customers", path: "/customers" },
  { icon: <TableIcon className="size-6" />, key: "maintenance", path: "/maintenance", only: "co" },
  { icon: <PageIcon className="size-6" />, key: "ledger", path: "/ledger" },
  { icon: <PieChartIcon className="size-6" />, key: "finance", path: "/finance" },
];
export const othersItems: NavItem[] = [];
export const supportItems: NavItem[] = [];
