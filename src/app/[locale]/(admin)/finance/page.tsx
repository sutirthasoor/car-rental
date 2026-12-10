"use client";
import { useEffect, useState } from "react";
import { doc, getDoc, setDoc } from "firebase/firestore";
import { auth, db } from "@/lib/firebase";
import { useAuth } from "@/context/auth-context";
import { bookingsOf, cash, due, inr, isSA, lastMonths, live, load, monthLabel, rev, short, sumBy } from "@/lib/data";
import { Card, Chart, Empty, MetricCard, btn, btn2, inp } from "@/components/erp/kit";
import { Badge } from "@/components/ui/badge";

const BLUE = "#465FFF", GREEN = "#12B76A", RED = "#F04438", AMBER = "#F79009", PURPLE = "#7A5AF8";
const IN = [["cash", "Cash & bank balance"], ["payables", "Payables"], ["principalDue", "Loan principal due in 12m"], ["longDebt", "Long-term loans"], ["fixed", "Fixed assets (net)"], ["dep", "Depreciation"], ["interest", "Interest expense"], ["tax", "Tax"]];
const TONE: any = { Healthy: "success", Watch: "warning", Risk: "error", "—": "gray" };

const dv = (a: number, b: number) => (b ? a / b : null);
const rate = (v: number | null, g: number, w: number, hi = true) =>
  v == null ? "—" : (hi ? v >= g : v <= g) ? "Healthy" : (hi ? v >= w : v <= w) ? "Watch" : "Risk";
const x = (v: number | null) => (v == null ? "n/a" : v.toFixed(2));
const pc = (v: number | null) => (v == null ? "n/a" : (v * 100).toFixed(1) + "%");

const money = { labels: { formatter: (v: number) => short(v) } };
const opts = (categories: string[], colors: string[], y: any = money, extra: any = {}) => ({
  colors, xaxis: { categories }, yaxis: y, plotOptions: { bar: { borderRadius: 4, columnWidth: "55%" } }, ...extra,
});
const area = { fill: { type: "gradient", gradient: { opacityFrom: 0.4, opacityTo: 0.02 } } };

function Viz({ title, desc, type, series, options, span = "xl:col-span-6" }: any) {
  const has = series.some((s: any) => (typeof s === "number" ? s !== 0 : s.data.some((v: any) => v)));
  return (
    <Card className={`col-span-12 ${span}`} title={title} desc={desc}>
      {has ? <Chart type={type} height={290} series={series} options={options} /> : <Empty t="No data for this chart yet." />}
    </Card>
  );
}

export default function Finance() {
  const { profile } = useAuth(), sa = isSA(profile);
  const [data, setData] = useState<{ B: any[]; L: any[]; M: any[] } | null>(null);
  const [i, setI] = useState<any>({});
  const [tab, setTab] = useState("Overview");
  const [range, setRange] = useState(12);
  const [msg, setMsg] = useState("");
  const [ai, setAi] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!profile) return;
    (async () => {
      try {
        const id = profile.companyId;
        const [B, L, M, s] = await Promise.all([bookingsOf(profile), load("ledger", id), sa ? [] : load("maintenance", id), getDoc(doc(db, "financials", id))]);
        if (s.exists()) setI(s.data());
        setData({ B: B.filter(live), L, M });
      } catch (e) {
        console.error(e);
        setMsg("Could not load finance data. Please refresh the page.");
      }
    })();
  }, [profile, sa]);

  if (!data) return <p className="text-gray-500">{msg || "Loading finance…"}</p>;

  const { B, L, M } = data;
  const n = (k: string) => +i[k] || 0;
  const inc = L.filter((l) => l.kind === "Income"), expL = L.filter((l) => l.kind === "Expense");
  const other = sumBy(inc, (l: any) => l.amount);
  const exp = sumBy(expL, (l: any) => l.amount) + sumBy(M, (m: any) => m.cost);
  const revn = sumBy(B, (b: any) => rev(b, sa)) + other;
  const cashIn = sumBy(B, (b: any) => cash(b, sa)) + other;
  const recv = sumBy(B, (b: any) => due(b, sa));
  const ebitda = revn - exp, ebit = ebitda - n("dep"), net = ebit - n("interest") - n("tax");
  const CL = n("payables") + n("principalDue"), assets = n("cash") + recv + n("fixed"), liab = CL + n("longDebt"), eq = assets - liab;

  const cur = dv(n("cash") + recv, CL), cr = dv(n("cash"), CL), de = eq > 0 ? liab / eq : null;
  const ic = dv(ebit, n("interest")), ds = dv(ebitda, n("interest") + n("principalDue"));
  const nm = dv(net, revn), roa = dv(net, assets), roe = eq > 0 ? net / eq : null, rd = revn ? (recv / revn) * 365 : null;
  const R: [string, string, string, string][] = [
    ["Current ratio", x(cur), rate(cur, 1.5, 1), "Short-term liquidity (≥1.5 is comfortable)"],
    ["Cash ratio", x(cr), rate(cr, 0.5, 0.2), "Cash vs near-term obligations"],
    ["Debt-to-equity", x(de), eq < 0 ? "Risk" : rate(de, 1, 2, false), "Leverage (≤1 preferred by banks)"],
    ["Interest coverage", x(ic), rate(ic, 3, 1.5), "EBIT ÷ interest"],
    ["DSCR", x(ds), rate(ds, 1.25, 1), "Debt service coverage (banks look for ≥1.25)"],
    ["Net profit margin", pc(nm), rate(nm, 0.1, 0), "Net profit ÷ revenue"],
    ["ROA", pc(roa), rate(roa, 0.05, 0.01), "Net profit ÷ total assets"],
    ["ROE", pc(roe), eq < 0 ? "Risk" : rate(roe, 0.12, 0.05), "Net profit ÷ equity"],
    ["Receivable days", rd == null ? "n/a" : rd.toFixed(0), rate(rd, 30, 60, false), "How fast customers pay"],
  ];

  const months: string[] = lastMonths(12).slice(-range), labels = months.map(monthLabel);
  const inM = (list: any[], key: string, k: string) => list.filter((a) => a[key]?.slice(0, 7) === k);
  const mRev = months.map((k) => Math.round(sumBy(inM(B, "start", k), (b: any) => rev(b, sa)) + sumBy(inM(inc, "date", k), (l: any) => l.amount)));
  const mExp = months.map((k) => Math.round(sumBy(inM(expL, "date", k), (l: any) => l.amount) + sumBy(inM(M, "date", k), (m: any) => m.cost)));
  const mNet = mRev.map((v, j) => v - mExp[j]);
  let run = 0;
  const cum = mNet.map((v) => (run += v));
  const cat: Record<string, number> = {};
  expL.forEach((l) => { const k = l.category || "Uncategorised"; cat[k] = (cat[k] || 0) + (l.amount || 0); });
  if (M.length) cat.Maintenance = (cat.Maintenance || 0) + sumBy(M, (m: any) => m.cost);

  const save = async () => {
    try {
      await setDoc(doc(db, "financials", profile!.companyId), { ...i, companyId: profile!.companyId });
      setMsg("Inputs saved.");
    } catch (e) { console.error(e); setMsg("Could not save inputs."); }
  };

  const ask = async () => {
    setBusy(true);
    try {
      const idToken = await auth.currentUser!.getIdToken();
      const ratios = Object.fromEntries(R.map((r) => [r[0], r[1]]));
      const r = await fetch("/api/analyze", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ idToken, data: { revenue: revn, expenses: exp, netProfit: net, operatingCashFlow: cashIn - exp, receivables: recv, totalAssets: assets, totalLiabilities: liab, ratios, inputs: i } }) });
      const j = await r.json();
      setAi(j.text || j.error);
    } catch (e) { console.error(e); setAi("Analysis failed. Please try again."); }
    finally { setBusy(false); }
  };

  const chip = (on: boolean) => `rounded-lg px-3 py-1.5 text-sm font-medium transition ${on ? "bg-white text-gray-900 shadow-sm dark:bg-gray-800 dark:text-white" : "text-gray-500 hover:text-gray-700 dark:hover:text-gray-300"}`;
  const bar = "flex flex-wrap gap-1 rounded-xl bg-gray-100 p-1 dark:bg-gray-900";
  const kpis: [string, number][] = [["Revenue", revn], ["EBITDA", ebitda], ["Net profit", net], ["Operating cash flow", cashIn - exp], ["Expenses", exp], ["Receivables", recv], ["Total assets", assets], ["Equity", eq]];

  return (
    <div className="grid grid-cols-12 gap-4 md:gap-6">
      <div className="col-span-12 grid gap-4 sm:grid-cols-2 xl:grid-cols-4 md:gap-6">
        {kpis.map(([k, v]) => <MetricCard key={k} title={k} value={inr(Math.round(v))} badge={<span />} />)}
      </div>

      <div className="col-span-12 flex flex-wrap items-center justify-between gap-3">
        <div className={bar}>{["Overview", "Ratios", "Inputs", "AI analysis"].map((t) => <button key={t} type="button" className={chip(tab === t)} onClick={() => { setTab(t); setMsg(""); }}>{t}</button>)}</div>
        {tab === "Overview" && <div className={bar}>{[3, 6, 12].map((m) => <button key={m} type="button" className={chip(range === m)} onClick={() => setRange(m)}>{m}M</button>)}</div>}
      </div>

      {tab === "Overview" && <>
        <Viz span="xl:col-span-8" title="Revenue vs expenses" desc={`Last ${range} months`} type="area" series={[{ name: "Revenue", data: mRev }, { name: "Expenses", data: mExp }]} options={opts(labels, [BLUE, RED], money, area)} />
        <Viz span="xl:col-span-4" title="Expense mix" desc="All time" type="donut" series={Object.values(cat).map(Math.round)} options={{ labels: Object.keys(cat), plotOptions: { pie: { donut: { size: "68%" } } } }} />
        <Viz title="Cumulative cash position" desc="Running net for the period" type="area" series={[{ name: "Cumulative net", data: cum }]} options={opts(labels, [PURPLE], money, area)} />
        <Viz title="Net cash flow" desc="Per month" type="bar" series={[{ name: "Net", data: mNet }]} options={opts(labels, [GREEN], money, { plotOptions: { bar: { borderRadius: 4, columnWidth: "45%", colors: { ranges: [{ from: -1e12, to: -0.01, color: RED }] } } } })} />
        <Viz title="Profit margin" desc="Net as a share of revenue" type="line" series={[{ name: "Margin", data: mNet.map((v, j) => (mRev[j] ? Math.round((v / mRev[j]) * 100) : null)) }]} options={opts(labels, [GREEN], { labels: { formatter: (v: number) => Math.round(v) + "%" } })} />
        <Viz title="Collected vs pending" desc="By booking start month" type="bar" series={[{ name: "Collected", data: months.map((k) => Math.round(sumBy(inM(B, "start", k), (b: any) => cash(b, sa)))) }, { name: "Pending", data: months.map((k) => Math.round(sumBy(inM(B, "start", k), (b: any) => due(b, sa)))) }]} options={opts(labels, [GREEN, AMBER])} />
      </>}

      {tab === "Ratios" && <Card className="col-span-12" title="Bank & investor ratios" desc="From bookings, ledger, maintenance and balance-sheet inputs" action={<button type="button" className={btn2} onClick={() => window.print()}>Print report</button>}>
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {R.map(([k, v, s, d]) => <div key={k} className="rounded-xl border border-gray-200 p-4 dark:border-gray-800">
            <div className="flex items-center justify-between gap-2"><p className="text-sm text-gray-500">{k}</p><Badge color={TONE[s]} variant="light">{s}</Badge></div>
            <p className="mt-1 text-2xl font-bold text-gray-800 dark:text-white/90">{v}</p>
            <p className="text-xs text-gray-400">{d}</p>
          </div>)}
        </div>
      </Card>}

      {tab === "Inputs" && <Card className="col-span-12" title="Balance-sheet inputs" desc="Enter from your books. Receivables come from bookings automatically." action={<button type="button" className={btn} onClick={save}>Save</button>}>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {IN.map(([k, l]) => <label key={k} className="text-xs text-gray-500">{l}<input className={inp + " mt-1"} type="number" value={i[k] ?? ""} onChange={(e) => setI({ ...i, [k]: e.target.value })} /></label>)}
        </div>
        {msg && <p role="status" className="mt-3 text-sm text-gray-500">{msg}</p>}
      </Card>}

      {tab === "AI analysis" && <Card className="col-span-12" title="AI financial analysis" desc="Cash flow, liquidity and the view a bank or investor would take" action={<button type="button" className={btn} disabled={busy} onClick={ask}>{busy ? "Analysing…" : "Generate analysis"}</button>}>
        <pre className="font-sans text-sm whitespace-pre-wrap text-gray-700 dark:text-gray-300">{ai || "Click Generate analysis."}</pre>
      </Card>}
    </div>
  );
}