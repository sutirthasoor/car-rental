import { collection, getDocs, query, where } from "firebase/firestore";
import { db } from "./firebase";
export type Profile = { uid: string; email: string; role: "superadmin" | "admin"; companyId: string };
export const isSA = (p?: Profile | null) => p?.role === "superadmin";
export const load = async (c: string, v?: string | null, f = "companyId"): Promise<any[]> =>
  (await getDocs(v ? query(collection(db, c), where(f, "==", v)) : collection(db, c))).docs.map((d) => ({ id: d.id, ...d.data() }));
// platform sees its own bookings; companies see every booking on their vehicles
export const bookingsOf = (p: Profile) => load("bookings", p.companyId, isSA(p) ? "companyId" : "vehicleCompanyId");
export const share = (b: any, sa: boolean) => (b.type !== "commission" ? 1 : sa ? (b.commissionPct || 0) / 100 : 1 - (b.commissionPct || 0) / 100);
export const live = (b: any) => b.status !== "Cancelled";
export const rev = (b: any, sa: boolean) => (b.amount || 0) * share(b, sa);
export const cash = (b: any, sa: boolean) => (b.paid || 0) * share(b, sa);
export const due = (b: any, sa: boolean) => Math.max(0, (b.total ?? b.amount ?? 0) - (b.paid || 0)) * share(b, sa);
export const inr = (n: number) => "₹" + Math.round(n || 0).toLocaleString("en-IN");
export const short = (n: number) => (Math.abs(n) >= 1e7 ? (n / 1e7).toFixed(1) + "Cr" : Math.abs(n) >= 1e5 ? (n / 1e5).toFixed(1) + "L" : Math.abs(n) >= 1e3 ? (n / 1e3).toFixed(1) + "k" : String(Math.round(n)));
export const todayStr = () => new Date().toISOString().slice(0, 10);
export const daysBetween = (a: string, b: string) => Math.max(1, Math.round((+new Date(b) - +new Date(a)) / 864e5) + 1);
export const lastMonths = (n: number) => {
  const out: string[] = [], d = new Date();
  for (let i = n - 1; i >= 0; i--) { const x = new Date(d.getFullYear(), d.getMonth() - i, 1); out.push(x.getFullYear() + "-" + String(x.getMonth() + 1).padStart(2, "0")); }
  return out;
};
export const monthLabel = (k: string) => new Date(k + "-01").toLocaleString("en", { month: "short" });
export const sumBy = (a: any[], f: (x: any) => number) => a.reduce((t, x) => t + (f(x) || 0), 0);
export const bookedNow = (B: any[], vid: string, t = todayStr()) => B.some((b) => b.vehicleId === vid && (b.status === "Active" || b.status === "Confirmed") && b.start <= t && b.end >= t);
export function downloadCSV(name: string, rows: any[], cols: { k: string; l: string }[]) {
  const e = (v: any) => '"' + String(v ?? "").replace(/"/g, '""') + '"';
  const csv = [cols.map((c) => e(c.l)).join(","), ...rows.map((r) => cols.map((c) => e(r[c.k])).join(","))].join("\n");
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([csv], { type: "text/csv" }));
  a.download = name + ".csv"; a.click();
}
