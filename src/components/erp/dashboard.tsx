"use client";
import { useEffect, useState, type ReactNode } from "react";
import { useAuth } from "@/context/auth-context";
import { bookingsOf, bookedNow, cash, due, inr, isSA, live, load, lastMonths, monthLabel, rev, short, sumBy, todayStr } from "@/lib/data";
import { Card, Chart, Empty, MetricCard, Pill, Table, Td } from "./kit";

/* ---------- constants ---------- */
const BLUE = "#465FFF", GREEN = "#12B76A", RED = "#F04438", AMBER = "#F79009", PURPLE = "#7A5AF8", CYAN = "#0BA5EC", PINK = "#EE46BC", GRAY = "#98A2B3";
const PALETTE = [BLUE, GREEN, AMBER, PURPLE, CYAN, PINK, RED, GRAY];
const STATUS_COLORS: Record<string, string> = { Confirmed: BLUE, Active: GREEN, Completed: PURPLE, Cancelled: RED, Pending: AMBER };
const WEEKDAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
const DAY = 864e5;

/* ---------- helpers ---------- */
const ms = (d?: string) => (d ? Date.parse(d.slice(0, 10)) : NaN);
const addDays = (d: string, n: number) => new Date(ms(d) + n * DAY).toISOString().slice(0, 10);
const daysOf = (b: any) => Math.max(1, Math.round((ms(b.end || b.start) - ms(b.start)) / DAY) || 1);
const weekday = (d: string) => (new Date(ms(d)).getUTCDay() + 6) % 7; // Monday = 0
const pct = (a: number, b: number) => (b ? Math.round((a / b) * 100) : 0);
const total = (a: number[]) => a.reduce((s, x) => s + x, 0);
const addTo = (o: Record<string, number>, k: string, v: number) => { o[k] = (o[k] || 0) + v; };
const ranked = (o: Record<string, number>, n = 8): [string, number][] => Object.entries(o).filter(([, v]) => v > 0).sort((a, b) => b[1] - a[1]).slice(0, n);

/* ---------- chart option builders ---------- */
const base = (stacked = false) => ({ chart: { stacked, toolbar: { show: false }, fontFamily: "inherit", background: "transparent" }, dataLabels: { enabled: false }, legend: { position: "bottom" } });
const money = { labels: { formatter: (v: number) => short(v) } };
const count = { labels: { formatter: (v: number) => String(Math.round(v)) } };
const percent = { labels: { formatter: (v: number) => Math.round(v) + "%" } };

const barOpts = (categories: string[], { y = money as any, colors = PALETTE, stacked = false } = {}) => ({
  ...base(stacked), colors, xaxis: { categories }, yaxis: y,
  plotOptions: { bar: { borderRadius: 4, columnWidth: "55%" } },
});
const hbarOpts = (categories: string[], { fmt = (v: number) => short(v), color = BLUE } = {}) => ({
  ...base(), colors: [color], plotOptions: { bar: { horizontal: true, borderRadius: 4, barHeight: "55%" } },
  xaxis: { categories, labels: { formatter: (v: any) => fmt(Number(v)) } },
});
const lineOpts = (categories: string[], { y = money as any, colors = PALETTE, area = false } = {}) => ({
  ...base(), colors, xaxis: { categories, axisBorder: { show: false } }, yaxis: y,
  stroke: { curve: "smooth", width: 2.5 },
  fill: area ? { type: "gradient", gradient: { opacityFrom: 0.45, opacityTo: 0.02 } } : { type: "solid", opacity: 1 },
});
const donutOpts = (labels: string[], colors = PALETTE) => ({ ...base(), dataLabels: { enabled: true }, labels, colors, plotOptions: { pie: { donut: { size: "68%" } } } });

/* ---------- small components ---------- */

type VizProps = { title: string; desc?: string; type: string; series: any; options: any; span?: string; height?: number; empty?: boolean; children?: ReactNode };
function Viz({ title, desc, type, series, options, span = "xl:col-span-6", height = 290, empty, children }: VizProps) {
  // A chart is "empty" when no series holds a non-zero value.
  const hasData = (series as any[]).some((s) => (typeof s === "number" ? s !== 0 : s.data.some((p: any) => {
    const v = typeof p === "number" || p === null ? p : p.y;
    return v !== null && v !== 0;
  })));
  return (
    <Card className={`col-span-12 ${span}`} title={title} desc={desc}>
      {empty ?? !hasData ? <Empty t="No data for this chart yet." /> : <Chart type={type as any} height={height} series={series} options={options} />}
      {children}
    </Card>
  );
}

/* ---------- dashboard ---------- */
export default function Dashboard() {
  const { profile } = useAuth(), sa = isSA(profile);
  const [d, setD] = useState<any>(null);
  const [error, setError] = useState("");
  const [tab, setTab] = useState("Overview");
  const [range, setRange] = useState(12);

  useEffect(() => {
    if (!profile) return;
    let alive = true;
    setError("");
    (async () => {
      try {
        const [V, B0, L, M, C] = await Promise.all([load("vehicles", sa ? null : profile.companyId), bookingsOf(profile), load("ledger", profile.companyId), sa ? [] : load("maintenance", profile.companyId), sa ? load("companies") : []]);
        if (alive) setD({ V, B: B0.filter(live), B0, L, M, C });
      } catch (e) {
        console.error(e);
        if (alive) setError("Could not load the dashboard. Please refresh the page.");
      }
    })();
    return () => { alive = false; };
  }, [profile, sa]);

  if (error) return <p className="text-error-500">{error}</p>;
  if (!d) return <p className="text-gray-500">Loading dashboard…</p>;

  const { V, B, B0, L, M, C } = d;
  const t = todayStr();
  const word = sa ? "Commission" : "Revenue";
  const months: string[] = lastMonths(12).slice(-range);
  const labels: string[] = months.map(monthLabel);
  const period = `Last ${range} months`;
  const inMonth = (date: string | undefined, k: string) => date?.slice(0, 7) === k;
  const inPeriod = (date?: string) => months.includes(date?.slice(0, 7) ?? "");
  const BP = B.filter((b: any) => inPeriod(b.start)); // live bookings starting in the selected period
  const LP = L.filter((l: any) => inPeriod(l.date));
  const MP = M.filter((m: any) => inPeriod(m.date));

  /* lookups */
  const vmap: any = Object.fromEntries(V.map((v: any) => [v.id, v]));
  const nameById: any = {}; B0.forEach((b: any) => { if (b.vehicleId && b.vehicle) nameById[b.vehicleId] = b.vehicle; });
  const vName = (id: string, fallback?: string) => {
    const v = vmap[id], name = nameById[id] || v?.name || fallback;
    return name ? (v?.plate ? `${name} (${v.plate})` : name) : v?.plate || "Unknown";
  };

  /* monthly finance */
  const bookingRev = months.map((k) => Math.round(sumBy(B.filter((b: any) => inMonth(b.start, k)), (b: any) => rev(b, sa))));
  const otherInc = months.map((k) => Math.round(sumBy(L.filter((l: any) => l.kind === "Income" && inMonth(l.date, k)), (l: any) => l.amount)));
  const ledgerExp = months.map((k) => Math.round(sumBy(L.filter((l: any) => l.kind === "Expense" && inMonth(l.date, k)), (l: any) => l.amount)));
  const maintExp = months.map((k) => Math.round(sumBy(M.filter((m: any) => inMonth(m.date, k)), (m: any) => m.cost)));
  const revSeries = bookingRev.map((x, i) => x + otherInc[i]);
  const expSeries = ledgerExp.map((x, i) => x + maintExp[i]);
  const netSeries = revSeries.map((x, i) => x - expSeries[i]);
  const cumulative = (a: number[]) => a.map((_, i) => total(a.slice(0, i + 1)));
  const margin = revSeries.map((r, i) => (r ? Math.round((netSeries[i] / r) * 100) : null));
  const [fy, fm] = months[0].split("-").map(Number);
  const before = new Date(Date.UTC(fy, fm - 2, 1)).toISOString().slice(0, 7); // month preceding the selected period
  const beforeRev = sumBy(B.filter((b: any) => inMonth(b.start, before)), (b: any) => rev(b, sa)) + sumBy(L.filter((l: any) => l.kind === "Income" && inMonth(l.date, before)), (l: any) => l.amount);
  const growth = revSeries.map((r, i) => { const p = i ? revSeries[i - 1] : beforeRev; return p ? Math.round(((r - p) / p) * 100) : 0; });
  const collectedM = months.map((k) => Math.round(sumBy(B.filter((b: any) => inMonth(b.start, k)), (b: any) => cash(b, sa))));
  const dueM = months.map((k) => Math.round(sumBy(B.filter((b: any) => inMonth(b.start, k)), (b: any) => due(b, sa))));
  const expCat: Record<string, number> = {};
  LP.filter((l: any) => l.kind === "Expense").forEach((l: any) => addTo(expCat, l.category || "Uncategorised", l.amount || 0));
  if (MP.length) addTo(expCat, "Maintenance", sumBy(MP, (m: any) => m.cost));
  const expTop = ranked(expCat);

  /* headline numbers (all time) */
  const totalRev = sumBy(B, (b: any) => rev(b, sa)) + sumBy(L.filter((l: any) => l.kind === "Income"), (l: any) => l.amount);
  const net = totalRev - sumBy(L.filter((l: any) => l.kind === "Expense"), (l: any) => l.amount) - sumBy(M, (m: any) => m.cost);
  const receivable = sumBy(B, (b: any) => due(b, sa)), collected = sumBy(B, (b: any) => cash(b, sa));
  const avgValue = B.length ? sumBy(B, (b: any) => rev(b, sa)) / B.length : 0;
  const last = revSeries.length - 1;
  const chg = revSeries[last - 1] ? ((revSeries[last] - revSeries[last - 1]) / revSeries[last - 1]) * 100 : 0;

  /* bookings */
  const statuses: string[] = Array.from(new Set<string>(B0.map((b: any) => b.status || "Unknown")));
  const statusColors = statuses.map((s, i) => STATUS_COLORS[s] || PALETTE[(i + 4) % PALETTE.length]);
  const B0P = B0.filter((b: any) => inPeriod(b.start));
  const statusCount = statuses.map((s) => B0P.filter((b: any) => (b.status || "Unknown") === s).length);
  const statusByMonth = statuses.map((s) => ({ name: s, data: months.map((k) => B0P.filter((b: any) => inMonth(b.start, k) && (b.status || "Unknown") === s).length) }));
  const countM = months.map((k) => BP.filter((b: any) => inMonth(b.start, k)).length);
  const avgValueM = bookingRev.map((x, i) => (countM[i] ? Math.round(x / countM[i]) : 0));
  const cancelRate = months.map((k) => { const all = B0P.filter((b: any) => inMonth(b.start, k)); return pct(all.filter((b: any) => b.status === "Cancelled").length, all.length); });
  const avgDaysM = months.map((k) => { const x = BP.filter((b: any) => inMonth(b.start, k)); return x.length ? +(sumBy(x, daysOf) / x.length).toFixed(1) : 0; });

  const durationBands: [string, number, number][] = [["1 day", 1, 1], ["2–3 days", 2, 3], ["4–7 days", 4, 7], ["8–14 days", 8, 14], ["15–30 days", 15, 30], ["30+ days", 31, Infinity]];
  const durations = durationBands.map(([, lo, hi]) => BP.filter((b: any) => daysOf(b) >= lo && daysOf(b) <= hi).length);
  const valueBands: [string, number, number][] = [["Under 1K", 0, 1000], ["1K–2.5K", 1000, 2500], ["2.5K–5K", 2500, 5000], ["5K–10K", 5000, 10000], ["10K–25K", 10000, 25000], ["25K+", 25000, Infinity]];
  const values = valueBands.map(([, lo, hi]) => BP.filter((b: any) => { const x = b.total ?? b.amount ?? 0; return x >= lo && x < hi; }).length);
  const byDay = WEEKDAYS.map((_, i) => BP.filter((b: any) => weekday(b.start) === i).length);
  const revByDay = WEEKDAYS.map((_, i) => Math.round(sumBy(BP.filter((b: any) => weekday(b.start) === i), (b: any) => rev(b, sa))));
  const heat = WEEKDAYS.map((name, i) => ({ name, data: months.map((k) => ({ x: monthLabel(k), y: BP.filter((b: any) => inMonth(b.start, k) && weekday(b.start) === i).length })) })).reverse();

  /* fleet */
  const rented = V.filter((v: any) => bookedNow(B, v.id)).length;
  const maint = V.filter((v: any) => v.status === "Maintenance").length;
  const avail = Math.max(0, V.length - rented - maint);
  const util = pct(rented, V.length);
  const fleetB = B.filter((b: any) => vmap[b.vehicleId]);
  const occupancy = months.map((k) => {
    const [y, m] = k.split("-").map(Number);
    const from = Date.UTC(y, m - 1, 1), to = Date.UTC(y, m, 1);
    const booked = sumBy(fleetB, (b: any) => { const s = ms(b.start); return Math.max(0, Math.min(to, s + daysOf(b) * DAY) - Math.max(from, s)) / DAY || 0; });
    return pct(booked, V.length * ((to - from) / DAY));
  });
  const perV: Record<string, { id: string; name: string; plate: string; category: string; n: number; days: number; revenue: number; maint: number }> = {};
  const row = (id: string, fallback?: string) => (perV[id] ||= { id, name: vName(id, fallback), plate: vmap[id]?.plate || "—", category: vmap[id]?.category || "Other", n: 0, days: 0, revenue: 0, maint: 0 });
  V.forEach((v: any) => row(v.id));
  BP.forEach((b: any) => { const r = row(b.vehicleId || b.vehicle, b.vehicle); r.n++; r.days += daysOf(b); r.revenue += rev(b, sa); });
  MP.forEach((m: any) => { const id = m.vehicleId || m.vehicle; if (id) row(id, m.vehicle).maint += m.cost || 0; });
  const vehicles = Object.values(perV);
  const topV = [...vehicles].filter((v) => v.revenue > 0).sort((a, b) => b.revenue - a.revenue).slice(0, 8);
  const lowV = vehicles.filter((v) => vmap[v.id]).sort((a, b) => a.revenue - b.revenue).slice(0, 8);
  const daysV = [...vehicles].filter((v) => v.days > 0).sort((a, b) => b.days - a.days).slice(0, 8);
  const maintV = [...vehicles].filter((v) => v.maint > 0).sort((a, b) => b.maint - a.maint).slice(0, 8);
  const cats: string[] = Array.from(new Set<string>(vehicles.map((v) => v.category)));
  const catRev = cats.map((c) => Math.round(sumBy(vehicles.filter((v) => v.category === c), (v) => v.revenue)));
  const catFleet = cats.map((c) => V.filter((v: any) => (v.category || "Other") === c).length);
  const catRented = cats.map((c) => V.filter((v: any) => (v.category || "Other") === c && bookedNow(B, v.id)).length);
  const catPerVehicle = catRev.map((x, i) => (catFleet[i] ? Math.round(x / catFleet[i]) : 0));

  /* document expiry */
  const docs: [string, string][] = [["Insurance", "insuranceExpiry"], ["PUC / Fitness", "pucExpiry"]];
  const expiryBands: [string, string, string][] = [["Expired", "0000", addDays(t, -1)], ["0–30 days", t, addDays(t, 30)], ["31–60 days", addDays(t, 31), addDays(t, 60)], ["61–90 days", addDays(t, 61), addDays(t, 90)], ["90+ days", addDays(t, 91), "9999"]];
  const expirySeries = docs.map(([name, key]) => ({ name, data: expiryBands.map(([, lo, hi]) => V.filter((v: any) => v[key] && v[key] >= lo && v[key] <= hi).length) }));

  /* customers */
  const custRev: Record<string, number> = {}, custCount: Record<string, number> = {}, firstSeen: Record<string, string> = {};
  B.forEach((b: any) => { const c = b.customer || "Unknown"; if (!firstSeen[c] || b.start < firstSeen[c]) firstSeen[c] = b.start; });
  BP.forEach((b: any) => { const c = b.customer || "Unknown"; addTo(custRev, c, rev(b, sa)); addTo(custCount, c, 1); });
  const topCust = ranked(custRev), freqCust = ranked(custCount);
  const customersIn = (k: string) => Array.from(new Set<string>(BP.filter((b: any) => inMonth(b.start, k)).map((b: any) => b.customer || "Unknown")));
  const newCust = months.map((k) => customersIn(k).filter((c) => inMonth(firstSeen[c], k)).length);
  const retCust = months.map((k) => customersIn(k).filter((c) => !inMonth(firstSeen[c], k)).length);
  const loyalty = [["1 booking", 1, 1], ["2–3 bookings", 2, 3], ["4–6 bookings", 4, 6], ["7+ bookings", 7, Infinity]] as [string, number, number][];
  const loyaltyData = loyalty.map(([, lo, hi]) => Object.values(custCount).filter((n) => n >= lo && n <= hi).length);

  /* receivables */
  const payState = [
    BP.filter((b: any) => due(b, sa) <= 0).length,
    BP.filter((b: any) => due(b, sa) > 0 && cash(b, sa) > 0).length,
    BP.filter((b: any) => due(b, sa) > 0 && cash(b, sa) <= 0).length,
  ];
  const ageBands: [string, number, number][] = [["Not yet due", -Infinity, 0], ["1–30 days", 1, 30], ["31–60 days", 31, 60], ["61–90 days", 61, 90], ["90+ days", 91, Infinity]];
  const age = (b: any) => Math.round((ms(t) - ms(b.end || b.start)) / DAY);
  const ageing = ageBands.map(([, lo, hi]) => Math.round(sumBy(B.filter((b: any) => age(b) >= lo && age(b) <= hi), (b: any) => due(b, sa))));
  const debtor: Record<string, number> = {}; B.forEach((b: any) => addTo(debtor, b.customer || "Unknown", due(b, sa)));
  const debtors = ranked(debtor);

  /* companies (super admin) */
  const comp = C.map((c: any) => {
    const fleet = V.filter((v: any) => v.companyId === c.id), books = BP.filter((b: any) => b.vehicleCompanyId === c.id);
    return { id: c.id, n: c.name, status: c.status || "Unknown", com: Math.round(sumBy(books, (b: any) => rev(b, true))), fee: c.status === "Active" ? c.fee || 0 : 0, veh: fleet.length, books: books.length, util: pct(fleet.filter((v: any) => bookedNow(B, v.id)).length, fleet.length) };
  });
  const compNames: string[] = comp.map((c: any) => c.n);
  const compStatus: Record<string, number> = {}; comp.forEach((c: any) => addTo(compStatus, c.status, 1));
  const monthlyFees = sumBy(C.filter((c: any) => c.status === "Active"), (c: any) => c.fee || 0);

  /* lists */
  const soon = addDays(t, 30);
  const alerts = V.flatMap((v: any) => docs.map(([k, key]) => ({ v, k, x: v[key] })).filter((a) => a.x && a.x <= soon)).sort((a: any, b: any) => a.x.localeCompare(b.x));
  const overdue = B.filter((b: any) => b.end < t && (b.total ?? b.amount) - (b.paid || 0) > 0 && b.companyId === profile!.companyId);
  const returns = B.filter((b: any) => (b.status === "Active" || b.status === "Confirmed") && b.end >= t).sort((a: any, b: any) => a.end.localeCompare(b.end)).slice(0, 6);
  const recent = [...B0].sort((a: any, b: any) => (b.createdAt || 0) - (a.createdAt || 0)).slice(0, 8);

  const tabs = ["Overview", "Finance", "Bookings", "Fleet", "Customers", ...(sa ? ["Companies"] : [])];
  const third = "md:col-span-6 xl:col-span-4";
  const chip = (on: boolean) => `rounded-lg px-3 py-1.5 text-sm font-medium transition ${on ? "bg-white text-gray-900 shadow-sm dark:bg-gray-800 dark:text-white" : "text-gray-500 hover:text-gray-700 dark:hover:text-gray-300"}`;

  return (
    <div className="grid grid-cols-12 gap-4 md:gap-6">
      <div className="col-span-12 grid gap-4 sm:grid-cols-2 xl:grid-cols-4 md:gap-6">
        <MetricCard title={sa ? "Commission earned" : "Revenue"} value={inr(totalRev)} change={Math.abs(chg).toFixed(1) + "% vs last month"} direction={chg < 0 ? "down" : "up"} />
<MetricCard title="Net profit (all time)" value={inr(net)} badge={<span />} />
<MetricCard title={`${word} collected`} value={inr(collected)} badge={<span />} />
<MetricCard title="Receivables" value={inr(receivable)} badge={<span />} />
<MetricCard title="Fleet · on rent now" value={`${V.length} · ${rented}`} badge={<span />} />
<MetricCard title="Utilisation today" value={`${util}%`} badge={<span />} />
<MetricCard title={sa ? "Bookings (network)" : "Bookings"} value={B.length} badge={<span />} />
<MetricCard title={sa ? "Avg. commission / booking" : "Avg. booking value"} value={inr(Math.round(avgValue))} badge={<span />} />
{sa && <>
  <MetricCard title="Rental companies" value={C.length} badge={<span />} />
  <MetricCard title="Subscriptions / month" value={inr(monthlyFees)} badge={<span />} />
</>}
      </div>

      <div className="col-span-12 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap gap-1 rounded-xl bg-gray-100 p-1 dark:bg-gray-900">
          {tabs.map((x) => <button key={x} type="button" aria-pressed={tab === x} className={chip(tab === x)} onClick={() => setTab(x)}>{x}</button>)}
        </div>
        <div className="flex gap-1 rounded-xl bg-gray-100 p-1 dark:bg-gray-900">
          {[3, 6, 12].map((n) => <button key={n} type="button" aria-pressed={range === n} className={chip(range === n)} onClick={() => setRange(n)}>{n}M</button>)}
        </div>
      </div>

      {tab === "Overview" && <>
        <Viz span="xl:col-span-8" height={300} title={`${word} vs expenses`} desc={period} type="area" series={[{ name: word, data: revSeries }, { name: "Expenses", data: expSeries }]} options={lineOpts(labels, { colors: [BLUE, RED], area: true })} />
        <Viz span="xl:col-span-4" height={250} empty={!V.length} title="Fleet utilisation" desc="Vehicles on rent today" type="radialBar" series={[util]}
          options={{ labels: ["Utilisation"], colors: [BLUE], plotOptions: { radialBar: { startAngle: -90, endAngle: 90, hollow: { size: "68%" }, track: { background: "#E4E7EC" }, dataLabels: { name: { offsetY: 20 }, value: { offsetY: -30, fontSize: "34px", formatter: (v: number) => v + "%" } } } }, fill: { type: "gradient", gradient: { shade: "dark", gradientToColors: ["#7592FF"], type: "horizontal" } }, stroke: { lineCap: "round" } }}>
          <div className="grid grid-cols-3 text-center text-sm"><div><p className="text-gray-500">On rent</p><b>{rented}</b></div><div><p className="text-gray-500">Available</p><b>{avail}</b></div><div><p className="text-gray-500">In garage</p><b>{maint}</b></div></div>
        </Viz>
        <Viz span={third} height={260} title="Fleet status" desc="Today" type="donut" series={[rented, avail, maint]} options={donutOpts(["On rent", "Available", "Maintenance"], [BLUE, GREEN, AMBER])} />
        <Viz span={third} height={260} title={`${word} by category`} desc={period} type="donut" series={catRev} options={donutOpts(cats)} />
        <Viz span="xl:col-span-4" height={260} title="Bookings by status" desc={period} type="pie" series={statusCount} options={donutOpts(statuses, statusColors)} />
        {sa
          ? <Viz title="Commission & subscription by company" desc={period} type="bar" series={[{ name: "Commission", data: comp.map((c: any) => c.com) }, { name: "Subscription/mo", data: comp.map((c: any) => c.fee) }]} options={barOpts(compNames)} />
          : <Viz title="Top earning vehicles" desc={period} type="bar" series={[{ name: "Revenue", data: topV.map((v) => Math.round(v.revenue)) }]} options={hbarOpts(topV.map((v) => v.name))} />}
        <Viz title="Net cash flow" desc={`${word} − expenses per month`} type="bar" series={[{ name: "Net", data: netSeries }]}
          options={{ ...barOpts(labels, { colors: [GREEN] }), plotOptions: { bar: { borderRadius: 4, columnWidth: "45%", colors: { ranges: [{ from: -1e12, to: -0.01, color: RED }] } } } }} />

        <Card className="col-span-12 xl:col-span-7" title="Recent bookings">
          {recent.length === 0 ? <Empty /> : <Table head={["Vehicle", "Customer", "Dates", "Total", "Status"]}>{recent.map((b: any) => <tr key={b.id}><Td>{b.vehicle}</Td><Td>{b.customer}</Td><Td>{b.start} → {b.end}</Td><Td>{inr(b.total ?? b.amount)}</Td><Td><Pill s={b.status} /></Td></tr>)}</Table>}
        </Card>
        <div className="col-span-12 space-y-4 xl:col-span-5 md:space-y-6">
          <Card title="Upcoming returns">
            {returns.length === 0 ? <Empty t="No active rentals." /> : returns.map((b: any) => <div key={b.id} className="flex justify-between border-b border-gray-100 py-2 text-sm last:border-0 dark:border-gray-800"><span className="text-gray-700 dark:text-gray-300">{b.vehicle} · {b.customer}</span><span className="text-gray-500">{b.end}</span></div>)}
          </Card>
          <Card title="Alerts" desc="Expiring documents & overdue payments">
            {alerts.length + overdue.length === 0 ? <Empty t="All clear" /> : <div className="max-h-72 space-y-2 overflow-y-auto text-sm">
              {alerts.map((a: any) => <p key={a.v.id + a.k} className="text-warning-600"><b>{a.x < t ? "Expired" : "Expiring"}:</b> {a.v.plate}, {a.k} ({a.x})</p>)}
              {overdue.map((b: any) => <p key={b.id} className="text-error-500"><b>Overdue:</b> {b.customer} owes {inr((b.total ?? b.amount) - (b.paid || 0))} ({b.vehicle})</p>)}</div>}
          </Card>
        </div>
      </>}

      {tab === "Finance" && <>
        <Viz title="Cumulative performance" desc={period} type="line" series={[{ name: word, data: cumulative(revSeries) }, { name: "Expenses", data: cumulative(expSeries) }, { name: "Net", data: cumulative(netSeries) }]} options={lineOpts(labels, { colors: [BLUE, RED, GREEN] })} />
        <Viz title="Profit margin" desc="Net as a share of income, per month" type="line" series={[{ name: "Margin", data: margin }]} options={lineOpts(labels, { y: percent, colors: [GREEN] })} />
        <Viz title="Income sources" desc="Bookings vs other ledger income" type="bar" series={[{ name: "Bookings", data: bookingRev }, { name: "Other income", data: otherInc }]} options={barOpts(labels, { colors: [BLUE, CYAN], stacked: true })} />
        <Viz title="Expense mix over time" desc={sa ? "Ledger expenses" : "Ledger vs maintenance"} type="bar" series={[{ name: "Ledger", data: ledgerExp }, ...(sa ? [] : [{ name: "Maintenance", data: maintExp }])]} options={barOpts(labels, { colors: [RED, AMBER], stacked: true })} />
        <Viz span={third} title="Expenses by category" desc={period} type="donut" series={expTop.map(([, v]) => Math.round(v))} options={donutOpts(expTop.map(([k]) => k))} />
        <Viz span="md:col-span-6 xl:col-span-8" title={`${word}: collected vs pending`} desc="By booking start month" type="bar" series={[{ name: "Collected", data: collectedM }, { name: "Pending", data: dueM }]} options={barOpts(labels, { colors: [GREEN, AMBER], stacked: true })} />
        <Viz title="Month-on-month growth" desc="Change in income" type="bar" series={[{ name: "Growth", data: growth }]}
          options={{ ...barOpts(labels, { y: percent, colors: [GREEN] }), plotOptions: { bar: { borderRadius: 4, columnWidth: "45%", colors: { ranges: [{ from: -1e9, to: -0.01, color: RED }] } } } }} />
        <Viz title="Receivables ageing" desc="All time, by days since the rental ended" type="bar" series={[{ name: "Pending", data: ageing }]} options={barOpts(ageBands.map(([n]) => n), { colors: [AMBER] })} />
      </>}

      {tab === "Bookings" && <>
        <Viz span="xl:col-span-8" title="Bookings per month by status" desc={period} type="bar" series={statusByMonth} options={barOpts(labels, { y: count, colors: statusColors, stacked: true })} />
        <Viz span="xl:col-span-4" title="Status share" desc={period} type="donut" series={statusCount} options={donutOpts(statuses, statusColors)} />
        <Viz title={sa ? "Average commission per booking" : "Average booking value"} desc="Per month" type="line" series={[{ name: "Average", data: avgValueM }]} options={lineOpts(labels, { colors: [PURPLE] })} />
        <Viz title="Average rental length" desc="Days per booking" type="line" series={[{ name: "Days", data: avgDaysM }]} options={lineOpts(labels, { y: { labels: { formatter: (v: number) => v.toFixed(1) } }, colors: [CYAN] })} />
        <Viz title="Cancellation rate" desc="Share of bookings cancelled" type="area" series={[{ name: "Cancelled", data: cancelRate }]} options={lineOpts(labels, { y: percent, colors: [RED], area: true })} />
        <Viz title="Rental duration" desc="Number of bookings" type="bar" series={[{ name: "Bookings", data: durations }]} options={barOpts(durationBands.map(([n]) => n), { y: count, colors: [BLUE] })} />
        <Viz title="Booking size" desc="Number of bookings by total amount (₹)" type="bar" series={[{ name: "Bookings", data: values }]} options={barOpts(valueBands.map(([n]) => n), { y: count, colors: [PURPLE] })} />
        <Viz title="Pickups by weekday" desc={period} type="radar" series={[{ name: "Pickups", data: byDay }]} options={{ ...base(), colors: [BLUE], xaxis: { categories: WEEKDAYS }, yaxis: count, fill: { opacity: 0.2 } }} />
        <Viz span="xl:col-span-4" title={`${word} by pickup day`} desc={period} type="bar" series={[{ name: word, data: revByDay }]} options={barOpts(WEEKDAYS, { colors: [GREEN] })} />
        <Viz span="xl:col-span-8" title="Demand heatmap" desc="Pickups by weekday and month" type="heatmap" series={heat} options={{ ...base(), colors: [BLUE], legend: { show: false } }} />
      </>}

      {tab === "Fleet" && <>
        <Viz span="xl:col-span-12" title="Occupancy rate" desc="Booked vehicle-days as a share of available days (based on current fleet size)" type="area" series={[{ name: "Occupancy", data: occupancy }]} options={lineOpts(labels, { y: percent, colors: [BLUE], area: true })} />
        <Viz title="Top earning vehicles" desc={period} type="bar" series={[{ name: word, data: topV.map((v) => Math.round(v.revenue)) }]} options={hbarOpts(topV.map((v) => v.name))} />
        <Viz title="Lowest earning vehicles" desc={period} empty={!lowV.length} type="bar" series={[{ name: word, data: lowV.map((v) => Math.round(v.revenue)) }]} options={hbarOpts(lowV.map((v) => v.name), { color: AMBER })} />
        <Viz title="Most booked vehicles" desc="Days booked" type="bar" series={[{ name: "Days", data: daysV.map((v) => v.days) }]} options={hbarOpts(daysV.map((v) => v.name), { fmt: (v) => String(Math.round(v)), color: GREEN })} />
        <Viz title="Days booked vs earnings" desc="One point per vehicle" type="scatter" series={[{ name: "Vehicles", data: vehicles.filter((v) => v.days > 0).map((v) => ({ x: v.days, y: Math.round(v.revenue) })) }]}
          options={{ ...base(), colors: [PURPLE], xaxis: { type: "numeric", tickAmount: 6, title: { text: "Days booked" }, labels: { formatter: (v: any) => String(Math.round(Number(v))) } }, yaxis: money, markers: { size: 6 } }} />
        <Viz span={third} title="Fleet by category" desc="Vehicles" type="donut" series={catFleet} options={donutOpts(cats)} />
        <Viz span="md:col-span-6 xl:col-span-8" title="Category availability" desc="On rent vs not on rent, today" type="bar" series={[{ name: "On rent", data: catRented }, { name: "Not on rent", data: catFleet.map((n, i) => n - catRented[i]) }]} options={barOpts(cats, { y: count, colors: [BLUE, GRAY], stacked: true })} />
        <Viz title={`${word} per vehicle by category`} desc={period} type="bar" series={[{ name: "Per vehicle", data: catPerVehicle }]} options={barOpts(cats, { colors: [CYAN] })} />
        <Viz title="Document expiry timeline" desc="Vehicles by time left" type="bar" series={expirySeries} options={barOpts(expiryBands.map(([n]) => n), { y: count, colors: [BLUE, AMBER] })} />
        {!sa && <>
          <Viz title="Maintenance spend" desc="Per month" type="bar" series={[{ name: "Cost", data: maintExp }]} options={barOpts(labels, { colors: [AMBER] })} />
          <Viz title="Costliest vehicles to maintain" desc={period} type="bar" series={[{ name: "Cost", data: maintV.map((v) => Math.round(v.maint)) }]} options={hbarOpts(maintV.map((v) => v.name), { color: RED })} />
        </>}
        <Card className="col-span-12" title="Vehicle performance" desc={period}>
          {vehicles.length === 0 ? <Empty /> : <div className="max-h-96 overflow-auto"><Table head={["Vehicle", "Category", "Bookings", "Days booked", word, ...(sa ? [] : ["Maintenance"])]}>
            {[...vehicles].sort((a, b) => b.revenue - a.revenue).map((v) => <tr key={v.id}><Td>{v.name}</Td><Td>{v.category}</Td><Td>{v.n}</Td><Td>{v.days}</Td><Td>{inr(Math.round(v.revenue))}</Td>{!sa && <Td>{inr(Math.round(v.maint))}</Td>}</tr>)}
          </Table></div>}
        </Card>
      </>}

      {tab === "Customers" && <>
        <Viz span="xl:col-span-8" title="New vs returning customers" desc={period} type="bar" series={[{ name: "New", data: newCust }, { name: "Returning", data: retCust }]} options={barOpts(labels, { y: count, colors: [BLUE, GREEN], stacked: true })} />
        <Viz span="xl:col-span-4" title="Customer loyalty" desc="Customers by number of bookings" type="donut" series={loyaltyData} options={donutOpts(loyalty.map(([n]) => n))} />
        <Viz title={`Top customers by ${word.toLowerCase()}`} desc={period} type="bar" series={[{ name: word, data: topCust.map(([, v]) => Math.round(v)) }]} options={hbarOpts(topCust.map(([k]) => k))} />
        <Viz title="Most frequent customers" desc="Bookings" type="bar" series={[{ name: "Bookings", data: freqCust.map(([, v]) => v) }]} options={hbarOpts(freqCust.map(([k]) => k), { fmt: (v) => String(Math.round(v)), color: PURPLE })} />
        <Viz span="xl:col-span-4" title="Payment status" desc="Number of bookings" type="donut" series={payState} options={donutOpts(["Paid", "Part paid", "Unpaid"], [GREEN, AMBER, RED])} />
        <Viz span="xl:col-span-8" title="Largest outstanding balances" desc="All time" type="bar" series={[{ name: "Pending", data: debtors.map(([, v]) => Math.round(v)) }]} options={hbarOpts(debtors.map(([k]) => k), { color: RED })} />
      </>}

      {tab === "Companies" && sa && <>
        <Viz span="xl:col-span-8" title="Commission & subscription by company" desc={period} type="bar" series={[{ name: "Commission", data: comp.map((c: any) => c.com) }, { name: "Subscription/mo", data: comp.map((c: any) => c.fee) }]} options={barOpts(compNames)} />
        <Viz span="xl:col-span-4" title="Company status" type="donut" series={Object.values(compStatus)} options={donutOpts(Object.keys(compStatus))} />
        <Viz span="xl:col-span-12" title="Commission share" desc={period} type="treemap" series={[{ name: "Commission", data: comp.filter((c: any) => c.com > 0).map((c: any) => ({ x: c.n, y: c.com })) }]} options={{ ...base(), dataLabels: { enabled: true }, colors: [BLUE], legend: { show: false } }} />
        <Viz title="Fleet size by company" type="bar" series={[{ name: "Vehicles", data: comp.map((c: any) => c.veh) }]} options={barOpts(compNames, { y: count, colors: [CYAN] })} />
        <Viz title="Bookings by company" desc={period} type="bar" series={[{ name: "Bookings", data: comp.map((c: any) => c.books) }]} options={barOpts(compNames, { y: count, colors: [PURPLE] })} />
        <Viz span="xl:col-span-12" title="Utilisation by company" desc="Vehicles on rent today" type="bar" series={[{ name: "Utilisation", data: comp.map((c: any) => c.util) }]} options={barOpts(compNames, { y: percent, colors: [GREEN] })} />
      </>}
    </div>
  );
}