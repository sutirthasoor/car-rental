"use client";
import dynamic from "next/dynamic";
import { useTheme } from "@/context/theme-context";
import { Badge } from "@/components/ui/badge";
import MetricCard from "@/components/main/dashboard/ecommerce/metrics/metric-card";
export { MetricCard };
const Apex: any = dynamic(() => import("react-apexcharts"), { ssr: false });
export const PAL = ["#465FFF", "#12B76A", "#F79009", "#F04438", "#7A5AF8", "#0BA5EC"];
export const inp = "h-11 w-full rounded-lg border border-gray-300 bg-transparent px-4 text-sm text-gray-800 shadow-theme-xs placeholder:text-gray-400 focus:border-brand-300 focus:ring-3 focus:ring-brand-500/10 focus:outline-hidden dark:border-gray-700 dark:bg-gray-900 dark:text-white/90";
export const btn = "inline-flex h-10 items-center justify-center gap-2 rounded-lg bg-brand-500 px-4 text-sm font-medium text-white shadow-theme-xs hover:bg-brand-600 disabled:opacity-50";
export const btn2 = "inline-flex h-8 items-center justify-center rounded-lg border border-gray-300 px-3 text-xs font-medium text-gray-700 hover:bg-gray-50 dark:border-gray-700 dark:text-gray-300 dark:hover:bg-white/5";

export function Chart({ type, series, options = {}, height = 280 }: any) {
  const { theme } = useTheme();
  const dark = theme === "dark";
  const base: any = {
    chart: { fontFamily: "Outfit, sans-serif", toolbar: { show: false }, foreColor: dark ? "#94A3B8" : "#667085", background: "transparent" },
    grid: { borderColor: dark ? "#1E2640" : "#F3F4F6" }, colors: PAL, dataLabels: { enabled: false },
    legend: { position: "bottom", fontFamily: "Outfit, sans-serif" }, stroke: { curve: "smooth", width: 2 },
    theme: { mode: dark ? "dark" : "light" }, tooltip: { theme: dark ? "dark" : "light" },
  };
  return <Apex options={{ ...base, ...options, chart: { ...base.chart, ...options.chart } }} series={series} type={type} height={height} />;
}

export function Card({ title, desc, action, children, className = "" }: any) {
  return (
    <div className={`rounded-2xl border border-gray-200 bg-white p-5 sm:p-6 dark:border-gray-800 dark:bg-white/3 ${className}`}>
      {(title || action) && (
        <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
          <div>
            <h3 className="text-lg font-semibold text-gray-800 dark:text-white/90">{title}</h3>
            {desc && <p className="mt-1 text-sm text-gray-500 dark:text-gray-400">{desc}</p>}
          </div>
          {action}
        </div>
      )}
      {children}
    </div>
  );
}

const TONE: any = { Available: "success", Active: "success", Completed: "success", Paid: "success", Confirmed: "primary", Maintenance: "warning", Suspended: "warning", Pending: "warning", Cancelled: "error", Blacklisted: "error", Overdue: "error", Income: "success", Expense: "error", commission: "info", own: "gray" };
export const Pill = ({ s }: { s: string }) => <Badge color={TONE[s] || "gray"} variant="light">{s}</Badge>;

export const Th = ({ children }: any) => <th className="px-3 py-3 text-start text-xs font-medium whitespace-nowrap text-gray-500 dark:text-gray-400">{children}</th>;
export const Td = ({ children, className = "" }: any) => <td className={`px-3 py-3 text-sm whitespace-nowrap text-gray-700 dark:text-gray-300 ${className}`}>{children}</td>;
export const Table = ({ head, children }: any) => (
  <div className="max-w-full overflow-x-auto">
    <table className="min-w-full"><thead className="border-b border-gray-100 dark:border-gray-800"><tr>{head.map((h: string) => <Th key={h}>{h}</Th>)}</tr></thead>
      <tbody className="divide-y divide-gray-100 dark:divide-gray-800">{children}</tbody></table>
  </div>
);
export const Empty = ({ t = "Nothing here yet." }: any) => <p className="py-8 text-center text-sm text-gray-500">{t}</p>;
export const Emoji = ({ e }: { e: string }) => <span className="text-xl">{e}</span>;
