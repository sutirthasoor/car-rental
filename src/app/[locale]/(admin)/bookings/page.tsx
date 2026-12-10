"use client";
import { useEffect, useState } from "react";
import { addDoc, arrayUnion, collection, doc, increment, updateDoc } from "firebase/firestore";
import { db } from "@/lib/firebase";
import { useAuth } from "@/context/auth-context";
import { bookingsOf, daysBetween, downloadCSV, inr, isSA, lastMonths, load, monthLabel, short, todayStr } from "@/lib/data";
import { Card, Chart, Empty, MetricCard, Pill, Table, Td, btn, btn2, inp } from "@/components/erp/kit";

/* ---------- constants ---------- */
const STATUSES = ["Confirmed", "Active", "Completed", "Cancelled"];
const COLORS: Record<string, string> = { Confirmed: "#465FFF", Active: "#12B76A", Completed: "#98A2B3", Cancelled: "#F04438" };
const PALETTE = ["#465FFF", "#12B76A", "#F79009", "#7A5AF8", "#0BA5EC", "#EE46BC", "#F04438", "#98A2B3"];
const MODES = ["Cash", "UPI", "Card", "Bank transfer"];
const BLANK = { vehicleId: "", customerId: "", start: "", end: "", discount: "0", taxPct: "12", deposit: "0", paid: "0", paidMode: "Cash", pickup: "", notes: "" };
const DAY = 864e5;

/* ---------- helpers ---------- */
const totalOf = (b: any): number => b.total ?? b.amount ?? 0;
const balanceOf = (b: any): number => (b.status === "Cancelled" ? 0 : Math.max(0, totalOf(b) - (b.paid || 0)));
const payState = (b: any) => (balanceOf(b) <= 0 ? "Paid" : (b.paid || 0) > 0 ? "Part paid" : "Unpaid");
const blocks = (b: any, vehicleId: string, start: string, end: string) => b.vehicleId === vehicleId && b.status !== "Cancelled" && b.status !== "Completed" && start <= b.end && end >= b.start;
const sum = (list: any[], fn: (x: any) => number) => list.reduce((s, x) => s + (fn(x) || 0), 0);
const addDays = (d: string, n: number) => new Date(Date.parse(d) + n * DAY).toISOString().slice(0, 10);
const escapeHtml = (s: any) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);
const waLink = (phone: string, text: string) => { const d = String(phone || "").replace(/\D/g, "").replace(/^0/, ""); return d.length >= 10 ? `https://wa.me/${d.length === 10 ? "91" + d : d}?text=${encodeURIComponent(text)}` : ""; };
const group = (list: any[], key: (b: any) => string, value: (b: any) => number = () => 1): [string, number][] => {
  const out: Record<string, number> = {};
  list.forEach((b) => { const k = key(b) || "Unknown"; out[k] = (out[k] || 0) + (value(b) || 0); });
  return Object.entries(out).sort((a, b) => b[1] - a[1]);
};

/* ---------- charts ---------- */
const base = (stacked = false) => ({ chart: { stacked, toolbar: { show: false }, fontFamily: "inherit", background: "transparent" }, dataLabels: { enabled: false }, legend: { position: "bottom" } });
const money = { labels: { formatter: (v: number) => short(v) } };
const count = { labels: { formatter: (v: number) => String(Math.round(v)) } };
const bars = (categories: string[], y: any = count, colors = PALETTE, stacked = false) => ({ ...base(stacked), colors, xaxis: { categories }, yaxis: y, plotOptions: { bar: { borderRadius: 4, columnWidth: "55%" } } });
const hbars = (categories: string[], color: string) => ({ ...base(), colors: [color], plotOptions: { bar: { horizontal: true, borderRadius: 4, barHeight: "55%" } }, xaxis: { categories, labels: { formatter: (v: any) => short(Number(v)) } } });
const donut = (labels: string[], colors = PALETTE) => ({ ...base(), dataLabels: { enabled: true }, labels, colors, plotOptions: { pie: { donut: { size: "68%" } } } });

function Viz({ title, desc, type, series, options, span = "xl:col-span-6" }: { title: string; desc?: string; type: string; series: any; options: any; span?: string }) {
  const has = (series as any[]).some((s) => (typeof s === "number" ? s !== 0 : s.data.some(Boolean)));
  return <Card className={`col-span-12 ${span}`} title={title} desc={desc}>{has ? <Chart type={type as any} height={290} series={series} options={options} /> : <Empty t="No data for this chart yet." />}</Card>;
}

const Icon = () => <svg viewBox="0 0 24 24" className="h-6 w-6 text-gray-800 dark:text-white/90" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M4 6h16v15H4zM4 10h16M8 3v5M16 3v5" /></svg>;

/* ---------- page ---------- */
export default function Bookings() {
  const { profile } = useAuth(), sa = isSA(profile), cid = profile?.companyId;
  const [data, setData] = useState<{ rows: any[]; veh: any[]; cus: any[]; cos: any[] } | null>(null);
  const [f, setF] = useState<any>(BLANK), [open, setOpen] = useState(false), [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [tab, setTab] = useState("Bookings");
  const [flt, setFlt] = useState("All"), [q, setQ] = useState(""), [type, setType] = useState("All"), [pay, setPay] = useState("All");
  const [from, setFrom] = useState(""), [to, setTo] = useState(""), [sort, setSort] = useState("createdAt"), [page, setPage] = useState(0);
  const [sel, setSel] = useState(""), [amountIn, setAmountIn] = useState(""), [mode, setMode] = useState("Cash"), [newEnd, setNewEnd] = useState("");
  const [month, setMonth] = useState(""); // timeline month, "" = current

  const refresh = async () => {
    try {
      const [rows, veh, cus, cos] = await Promise.all([bookingsOf(profile!), load("vehicles", sa ? null : cid), load("customers", cid), sa ? load("companies") : []]);
      setData({ rows, veh, cus, cos });
    } catch (x: any) {
      console.error(x);
      setMsg({ ok: false, text: "Could not load bookings. " + (x.message || x) });
    }
  };
  useEffect(() => { if (profile) refresh(); }, [profile]); // eslint-disable-line

  if (!data) return <p className={msg ? "text-error-500" : "text-gray-500"}>{msg ? msg.text : "Loading bookings…"}</p>;

  const { rows, cus, cos } = data;
  const today: string = todayStr();
  const companyName = (id: string) => cos.find((c) => c.id === id)?.name || "";
  // Only vehicles that can be booked: available, and not owned by a suspended company.
  const veh = data.veh.filter((v) => v.status === "Available" && cos.find((c) => c.id === v.companyId)?.status !== "Suspended");
  const customers = cus.filter((c) => c.status !== "Blacklisted");

  /* ---------- new booking quote ---------- */
  const v = veh.find((x) => x.id === f.vehicleId);
  const valid = !!(v && f.start && f.end && f.end >= f.start);
  const discount = Number(f.discount) || 0, taxPct = Number(f.taxPct) || 0, advance = Number(f.paid) || 0, deposit = Number(f.deposit) || 0;
  const days: number = valid ? daysBetween(f.start, f.end) : 0;
  const gross = valid ? days * v.rate : 0;
  const amount = Math.max(0, gross - discount), tax = Math.round((amount * taxPct) / 100), total = amount + tax;
  const pct = sa && v ? cos.find((c) => c.id === v.companyId)?.commissionPct ?? 10 : 0;
  const taken = (id: string) => !!(f.start && f.end && rows.some((b) => blocks(b, id, f.start, f.end)));
  const warnings = valid ? [
    ...(taken(v.id) ? ["This vehicle already has a booking on these dates."] : []),
    ...(v.insuranceExpiry && v.insuranceExpiry < f.end ? [`Insurance expires on ${v.insuranceExpiry}, before the return date.`] : []),
    ...(v.pucExpiry && v.pucExpiry < f.end ? [`PUC / fitness expires on ${v.pucExpiry}, before the return date.`] : []),
  ] : [];

  const set = (k: string) => (e: any) => setF({ ...f, [k]: e.target.value });
  const fail = (text: string) => setMsg({ ok: false, text });

  const save = async (e: any) => {
    e.preventDefault();
    const c = customers.find((x) => x.id === f.customerId);
    if (!valid || !c) return fail("Pick a vehicle, a customer and valid dates.");
    if ([discount, taxPct, advance, deposit].some((n) => n < 0)) return fail("Amounts cannot be negative.");
    if (discount > gross) return fail("The discount is larger than the rental charge.");
    if (advance > total) return fail("The advance is larger than the booking total.");
    setBusy(true); setMsg(null);
    try {
      const all = await load("bookings", v.companyId, "vehicleCompanyId");
      if (all.some((b: any) => blocks(b, v.id, f.start, f.end))) return fail("Vehicle already booked for these dates.");
      const now = Date.now(), invoiceNo = "INV-" + String(now).slice(-7);
      await addDoc(collection(db, "bookings"), {
        companyId: cid, type: sa ? "commission" : "own", vehicleId: v.id, vehicle: v.plate, vehicleCompanyId: v.companyId,
        customerId: c.id, customer: c.name, customerPhone: c.phone || "", start: f.start, end: f.end, days, rate: v.rate,
        discount, amount, taxPct, tax, total, deposit, pickup: f.pickup.trim(), notes: f.notes.trim(), paid: advance,
        payments: advance ? [{ amount: advance, mode: f.paidMode, at: now }] : [],
        commissionPct: pct, commission: Math.round((amount * pct) / 100), status: "Confirmed", invoiceNo, createdAt: now,
      });
      setF(BLANK); setOpen(false); setMsg({ ok: true, text: `Booking ${invoiceNo} confirmed.` });
      await refresh();
    } catch (x: any) { fail(x.message || String(x)); } finally { setBusy(false); }
  };

  /* ---------- actions on a booking ---------- */
  const upd = async (b: any, d: any, done: string) => {
    setBusy(true); setMsg(null);
    try {
      await updateDoc(doc(db, "bookings", b.id), d);
      setMsg({ ok: true, text: done });
      await refresh();
    } catch (x: any) { fail(x.message || String(x)); } finally { setBusy(false); }
  };
  const openDetails = (b: any) => { setSel(b.id); setAmountIn(String(balanceOf(b) || "")); setNewEnd(b.end); setMsg(null); };
  const cancel = (b: any) => {
    const note = (b.paid || 0) > 0 ? ` ${inr(b.paid)} has been paid and may need to be refunded.` : "";
    if (window.confirm(`Cancel booking ${b.invoiceNo || ""}?${note}`)) upd(b, { status: "Cancelled", cancelledAt: Date.now() }, "Booking cancelled.");
  };
  const addPayment = (b: any) => {
    const a = Number(amountIn);
    if (!(a > 0)) return fail("Enter a payment amount above zero.");
    if (a > balanceOf(b)) return fail(`The balance is only ${inr(balanceOf(b))}.`);
    setAmountIn("");
    upd(b, { paid: increment(a), payments: arrayUnion({ amount: a, mode, at: Date.now() }) }, `Payment of ${inr(a)} recorded.`);
  };
  const changeReturn = async (b: any) => {
    if (!newEnd || newEnd < b.start || newEnd === b.end) return fail("Choose a different return date, on or after pickup.");
    if (b.status === "Active" && newEnd < today) return fail("The new return date cannot be in the past.");
    const d: number = daysBetween(b.start, newEnd);
    const amt = Math.max(0, d * b.rate - (b.discount || 0)), tx = Math.round((amt * (b.taxPct || 0)) / 100);
    setBusy(true); setMsg(null);
    try {
      const all = await load("bookings", b.vehicleCompanyId, "vehicleCompanyId");
      if (all.some((o: any) => o.id !== b.id && blocks(o, b.vehicleId, b.start, newEnd))) return fail("Another booking overlaps the new dates.");
      const refund = (b.paid || 0) - (amt + tx);
      if (!window.confirm(`New total ${inr(amt + tx)} for ${d} day(s).${refund > 0 ? ` ${inr(refund)} would need to be refunded.` : ""} Save?`)) return;
      await upd(b, { end: newEnd, days: d, amount: amt, tax: tx, total: amt + tx, commission: Math.round((amt * (b.commissionPct || 0)) / 100) }, "Return date updated.");
    } catch (x: any) { fail(x.message || String(x)); } finally { setBusy(false); }
  };

  /* ---------- list ---------- */
  const needle = q.trim().toLowerCase();
  const shown = rows
    .filter((b) => (flt === "All" || b.status === flt) && (type === "All" || b.type === type) && (pay === "All" || (b.status !== "Cancelled" && payState(b) === pay)) && (!from || b.start >= from) && (!to || b.start <= to) && (!needle || [b.invoiceNo, b.vehicle, b.customer, b.customerPhone, b.pickup].some((x) => String(x || "").toLowerCase().includes(needle))))
    .sort((a, b) => (sort === "start" ? String(b.start).localeCompare(String(a.start)) : sort === "total" ? totalOf(b) - totalOf(a) : sort === "balance" ? balanceOf(b) - balanceOf(a) : (b.createdAt || 0) - (a.createdAt || 0)));
  const pages = Math.max(1, Math.ceil(shown.length / 20)), current = Math.min(page, pages - 1);
  const paged = shown.slice(current * 20, (current + 1) * 20);
  const picked = rows.find((b) => b.id === sel);
  const filtered = !!(needle || from || to || flt !== "All" || type !== "All" || pay !== "All");
  const filter = (setter: (v: string) => void) => (e: any) => { setter(e.target.value); setPage(0); };
  const exportCsv = () => downloadCSV("bookings", shown.map((b) => ({ ...b, total: totalOf(b), balance: balanceOf(b) })), [
    ["invoiceNo", "Invoice"], ["vehicle", "Vehicle"], ["customer", "Customer"], ["customerPhone", "Phone"], ["start", "Pickup"], ["end", "Return"], ["days", "Days"], ["type", "Type"], ["status", "Status"], ["amount", "Base"], ["tax", "GST"], ["total", "Total"], ["paid", "Paid"], ["balance", "Balance"], ["deposit", "Deposit"], ["commission", "Commission"], ["pickup", "Location"],
  ].map(([k, l]) => ({ k, l })));

  /* ---------- summary and schedule ---------- */
  const alive = rows.filter((b) => b.status !== "Cancelled");
  const mineOpen = rows.filter((b) => b.companyId === cid || b.vehicleCompanyId === cid);
  const pickupsDue = mineOpen.filter((b) => b.status === "Confirmed" && b.start <= today).sort((a, b) => a.start.localeCompare(b.start));
  const returnsToday = mineOpen.filter((b) => b.status === "Active" && b.end === today);
  const overdue = mineOpen.filter((b) => b.status === "Active" && b.end < today).sort((a, b) => a.end.localeCompare(b.end));
  const week = addDays(today, 7);
  const upcoming = mineOpen.filter((b) => b.status === "Confirmed" && b.start > today && b.start <= week).sort((a, b) => a.start.localeCompare(b.start));
  const owing = alive.filter((b) => b.end < today && balanceOf(b) > 0).sort((a, b) => balanceOf(b) - balanceOf(a));
  const cards: [string, any][] = [
    ["Total bookings", rows.length], ["On rent now", rows.filter((b) => b.status === "Active").length], ["Pickups due", pickupsDue.length], ["Overdue returns", overdue.length],
    ["Booking value (incl. GST)", inr(sum(alive, totalOf))], ["Collected", inr(sum(alive, (b) => b.paid || 0))], ["Balance due", inr(sum(alive, balanceOf))], [sa ? "Your commission" : "Platform fees", inr(sum(alive, (b) => b.commission || 0))],
  ];

  /* ---------- analytics ---------- */
  const months: string[] = lastMonths(12), labels: string[] = months.map(monthLabel);
  const inMonth = (list: any[], m: string) => list.filter((b) => b.start?.slice(0, 7) === m);
  const topVehicles = group(alive, (b) => b.vehicle, (b) => b.amount).slice(0, 8);
  const topCustomers = group(alive, (b) => b.customer, totalOf).slice(0, 8);
  const weekdays = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
  const bands: [string, number, number][] = [["1 day", 0, 1], ["2–3", 2, 3], ["4–7", 4, 7], ["8–14", 8, 14], ["15+", 15, Infinity]];
  const states = ["Paid", "Part paid", "Unpaid"];
  const types = group(alive, (b) => b.type);

  /* ---------- timeline ---------- */
  const shownMonth = month || today.slice(0, 7);
  const [y, m] = shownMonth.split("-").map(Number);
  const winStart = Date.UTC(y, m - 1, 1), winEnd = Date.UTC(y, m, 1);
  const shift = (n: number) => setMonth(new Date(Date.UTC(y, m - 1 + n, 1)).toISOString().slice(0, 7));
  const tl = alive
    .filter((b) => Date.parse(b.start) < winEnd && Date.parse(b.end) + DAY > winStart)
    .sort((a, b) => String(a.vehicle).localeCompare(String(b.vehicle)))
    .map((b) => ({ x: b.vehicle, y: [Math.max(winStart, Date.parse(b.start)), Math.min(winEnd, Date.parse(b.end) + DAY)], fillColor: COLORS[b.status], b }));
  const tlRows = new Set(tl.map((t) => t.x)).size;

  const chip = (on: boolean) => `rounded-lg px-3 py-1.5 text-sm font-medium transition ${on ? "bg-white text-gray-900 shadow-sm dark:bg-gray-800 dark:text-white" : "text-gray-500 hover:text-gray-700 dark:hover:text-gray-300"}`;
  const label = "text-xs text-gray-500";

  const actions = (b: any) => b.companyId === cid && <>
    {b.status === "Confirmed" && <button type="button" className={btn2} disabled={busy} onClick={() => upd(b, { status: "Active", pickedUpAt: Date.now() }, "Vehicle marked as picked up.")}>Pick up</button>}
    {b.status === "Active" && <button type="button" className={btn2} disabled={busy} onClick={() => window.confirm(`Mark ${b.vehicle} as returned?${balanceOf(b) ? ` Balance of ${inr(balanceOf(b))} is still due.` : ""}`) && upd(b, { status: "Completed", returnedAt: Date.now() }, "Vehicle marked as returned.")}>Return</button>}
    {balanceOf(b) > 0 && <button type="button" className={btn2} onClick={() => openDetails(b)}>Pay</button>}
    {(b.status === "Confirmed" || b.status === "Active") && <button type="button" className={btn2} disabled={busy} onClick={() => cancel(b)}>Cancel</button>}
  </>;

  const schedule = (title: string, list: any[], note: (b: any) => string, none: string) => (
    <Card className="col-span-12 xl:col-span-6" title={`${title} (${list.length})`}>
      {list.length === 0 ? <Empty t={none} /> : <div className="max-h-80 overflow-y-auto">{list.map((b) => (
        <div key={b.id} className="flex flex-wrap items-center justify-between gap-2 border-b border-gray-100 py-2 text-sm last:border-0 dark:border-gray-800">
          <button type="button" className="text-left text-gray-700 hover:underline dark:text-gray-300" onClick={() => { openDetails(b); setTab("Bookings"); }}><b>{b.vehicle}</b> · {b.customer}<span className="block text-xs text-gray-500">{note(b)}</span></button>
          <div className="flex gap-1">{actions(b)}</div>
        </div>))}</div>}
    </Card>
  );

  return (
    <div className="space-y-6">
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4 md:gap-6">
        {cards.map(([t, value]) => <MetricCard key={t} title={t} value={value} badge={<span />} />)}
      </div>

      <div className="flex w-fit flex-wrap gap-1 rounded-xl bg-gray-100 p-1 dark:bg-gray-900">
        {["Bookings", "Schedule", "Timeline", "Analytics"].map((x) => <button key={x} type="button" aria-pressed={tab === x} className={chip(tab === x)} onClick={() => setTab(x)}>{x}</button>)}
      </div>

      {msg && <p role="status" className={`text-sm ${msg.ok ? "text-success-600" : "text-error-500"}`}>{msg.text}</p>}

      {tab === "Bookings" && <>
        {picked && (() => {
          const bal = balanceOf(picked), mine = picked.companyId === cid, running = picked.status === "Confirmed" || picked.status === "Active";
          const reminder = waLink(picked.customerPhone, `Hello ${picked.customer}, this is about booking ${picked.invoiceNo || ""} for ${picked.vehicle} (${picked.start} to ${picked.end}).${bal ? ` Balance due: ${inr(bal)}.` : ""}`);
          const details: [string, any][] = [["Customer", picked.customer], ["Phone", picked.customerPhone], ["Pickup", picked.start], ["Return", picked.end], ["Days", picked.days], ["Rate per day", picked.rate !== undefined && inr(picked.rate)], ["Discount", inr(picked.discount || 0)], ["Base", inr(picked.amount || 0)], [`GST (${picked.taxPct || 0}%)`, inr(picked.tax || 0)], ["Total", inr(totalOf(picked))], ["Paid", inr(picked.paid || 0)], ["Balance", inr(bal)], ["Security deposit", inr(picked.deposit || 0)], ["Commission", `${inr(picked.commission || 0)} (${picked.commissionPct || 0}%)`], ["Location", picked.pickup], ["Notes", picked.notes]];
          return (
            <Card title={`${picked.invoiceNo || "Booking"} · ${picked.vehicle}`} desc={`${picked.status} · ${picked.type === "commission" ? "Commission booking" : "Own booking"}`}
              action={<div className="flex flex-wrap gap-2">
                {actions(picked)}
                {reminder && <a className={btn2} href={reminder} target="_blank" rel="noreferrer">WhatsApp</a>}
                <a className={btn2} href={`/invoice/${picked.id}`} target="_blank" rel="noreferrer">Invoice</a>
                <button type="button" className={btn2} onClick={() => setSel("")}>Close</button>
              </div>}>
              <dl className="grid gap-4 text-sm sm:grid-cols-2 lg:grid-cols-4">
                {details.map(([k, value]) => <div key={k}><dt className="text-gray-500">{k}</dt><dd className="font-medium text-gray-800 dark:text-white/90">{value || value === 0 ? value : "—"}</dd></div>)}
              </dl>

              {!!picked.payments?.length && <div className="mt-5"><p className="mb-1 text-sm font-medium text-gray-800 dark:text-white/90">Payment history</p>
                {picked.payments.map((p: any, i: number) => <p key={i} className="text-sm text-gray-500">{new Date(p.at).toLocaleDateString("en-IN")} · {p.mode} · {inr(p.amount)}</p>)}</div>}

              {mine && <div className="mt-5 flex flex-wrap items-end gap-6">
                {bal > 0 && <div className="flex flex-wrap items-end gap-2">
                  <label className={label}>Payment received ₹<input type="number" min={1} max={bal} className={inp + " mt-1"} value={amountIn} onChange={(e) => setAmountIn(e.target.value)} /></label>
                  <label className={label}>Mode<select className={inp + " mt-1"} value={mode} onChange={(e) => setMode(e.target.value)}>{MODES.map((o) => <option key={o}>{o}</option>)}</select></label>
                  <button type="button" className={btn} disabled={busy} onClick={() => addPayment(picked)}>Record payment</button>
                </div>}
                {running && picked.rate !== undefined && <div className="flex flex-wrap items-end gap-2">
                  <label className={label}>Change return date<input type="date" min={picked.start} className={inp + " mt-1"} value={newEnd} onChange={(e) => setNewEnd(e.target.value)} /></label>
                  <button type="button" className={btn2} disabled={busy || newEnd === picked.end} onClick={() => changeReturn(picked)}>Update dates</button>
                </div>}
                {!running && picked.deposit > 0 && (picked.depositReturnedAt
                  ? <p className="text-sm text-gray-500">Deposit returned on {new Date(picked.depositReturnedAt).toLocaleDateString("en-IN")}</p>
                  : <button type="button" className={btn2} disabled={busy} onClick={() => window.confirm(`Mark the ${inr(picked.deposit)} deposit as returned?`) && upd(picked, { depositReturnedAt: Date.now() }, "Deposit marked as returned.")}>Mark deposit returned</button>)}
              </div>}
            </Card>);
        })()}

        <Card title={sa ? "Commission bookings" : "Bookings"} desc={sa ? "Book customers onto any registered company's vehicle and earn commission" : "Rentals on your vehicles, including commission bookings made by the platform"}
          action={<div className="flex gap-2"><button type="button" className={btn2} onClick={exportCsv} disabled={!shown.length}>Export CSV</button><button type="button" className={btn} onClick={() => { setOpen(!open); setMsg(null); }}>{open ? "Close" : "New booking"}</button></div>}>
          {open && (
            <form onSubmit={save} className="mb-6 grid gap-3 rounded-xl bg-gray-50 p-4 sm:grid-cols-2 lg:grid-cols-4 dark:bg-white/5">
              <label className={label}>Pickup date<input className={inp + " mt-1"} type="date" min={today} required value={f.start} onChange={set("start")} /></label>
              <label className={label}>Return date<input className={inp + " mt-1"} type="date" min={f.start || today} required value={f.end} onChange={set("end")} /></label>
              <label className={label}>Vehicle<select className={inp + " mt-1"} required value={f.vehicleId} onChange={set("vehicleId")}><option value="">Select…</option>{veh.map((x) => <option key={x.id} value={x.id} disabled={taken(x.id)}>{x.plate} · {x.make} {x.model} · ₹{x.rate}/day{sa ? " · " + companyName(x.companyId) : ""}{taken(x.id) ? " (booked)" : ""}</option>)}</select></label>
              <label className={label}>Customer<select className={inp + " mt-1"} required value={f.customerId} onChange={set("customerId")}><option value="">Select…</option>{customers.map((x) => <option key={x.id} value={x.id}>{x.name} · {x.phone}</option>)}</select></label>
              <label className={label}>Discount ₹<input className={inp + " mt-1"} type="number" min={0} value={f.discount} onChange={set("discount")} /></label>
              <label className={label}>GST %<input className={inp + " mt-1"} type="number" min={0} step="any" value={f.taxPct} onChange={set("taxPct")} /></label>
              <label className={label}>Security deposit ₹<input className={inp + " mt-1"} type="number" min={0} value={f.deposit} onChange={set("deposit")} /></label>
              <label className={label}>Advance paid ₹<input className={inp + " mt-1"} type="number" min={0} value={f.paid} onChange={set("paid")} /></label>
              <label className={label}>Advance mode<select className={inp + " mt-1"} value={f.paidMode} onChange={set("paidMode")}>{MODES.map((o) => <option key={o}>{o}</option>)}</select></label>
              <label className={label}>Pickup / drop location<input className={inp + " mt-1"} value={f.pickup} onChange={set("pickup")} /></label>
              <label className={label + " sm:col-span-2"}>Notes<input className={inp + " mt-1"} value={f.notes} onChange={set("notes")} /></label>
              <div className="rounded-lg bg-white p-3 text-sm sm:col-span-2 lg:col-span-4 dark:bg-gray-900">
                <p>{days} day(s) · Base {inr(amount)} + GST {inr(tax)} = <b>{inr(total)}</b> · Balance after advance {inr(Math.max(0, total - advance))}</p>
                {sa && <p className="text-brand-500">Your commission ({pct}%): {inr(Math.round((amount * pct) / 100))}</p>}
                {warnings.map((w) => <p key={w} className="text-warning-600">{w}</p>)}
                <button className={btn + " mt-2"} disabled={busy}>{busy ? "Saving…" : "Confirm booking"}</button>
              </div>
            </form>)}

          <div className="mb-3 flex flex-wrap gap-2">{["All", ...STATUSES].map((s) => <button key={s} type="button" onClick={() => { setFlt(s); setPage(0); }} className={flt === s ? btn + " !h-8" : btn2}>{s} ({s === "All" ? rows.length : rows.filter((b) => b.status === s).length})</button>)}</div>
          <div className="mb-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            <label className={label}>Search<input type="search" className={inp + " mt-1"} placeholder="Invoice, vehicle, customer, phone" value={q} onChange={filter(setQ)} /></label>
            <label className={label}>Type<select className={inp + " mt-1"} value={type} onChange={filter(setType)}><option value="All">All</option><option value="own">Own</option><option value="commission">Commission</option></select></label>
            <label className={label}>Payment<select className={inp + " mt-1"} value={pay} onChange={filter(setPay)}>{["All", ...states].map((o) => <option key={o}>{o}</option>)}</select></label>
            <label className={label}>Pickup from<input type="date" className={inp + " mt-1"} value={from} onChange={filter(setFrom)} /></label>
            <label className={label}>Pickup to<input type="date" className={inp + " mt-1"} value={to} onChange={filter(setTo)} /></label>
            <label className={label}>Sort by<select className={inp + " mt-1"} value={sort} onChange={filter(setSort)}><option value="createdAt">Newest</option><option value="start">Pickup date</option><option value="total">Total</option><option value="balance">Balance due</option></select></label>
          </div>

          {shown.length === 0 ? <Empty t={filtered ? "No bookings match these filters." : undefined} /> : (
            <div className="overflow-x-auto">
              <Table head={["Invoice", "Vehicle", "Customer", "Dates", "Type", "Total", "Paid", sa ? "Commission" : "Platform fee", "Status", "Actions"]}>
                {paged.map((b) => <tr key={b.id}>
                  <Td><button type="button" className="font-medium text-brand-500 hover:underline" onClick={() => openDetails(b)}>{b.invoiceNo || "View"}</button></Td>
                  <Td>{b.vehicle}</Td><Td>{b.customer}</Td>
                  <Td className="whitespace-nowrap">{b.start} → {b.end}{b.status === "Active" && b.end < today && <span className="block text-xs text-error-500">Return overdue</span>}</Td>
                  <Td><Pill s={b.type} /></Td><Td>{inr(totalOf(b))}</Td>
                  <Td>{inr(b.paid || 0)}{balanceOf(b) > 0 && <span className="block text-xs text-error-500">Due {inr(balanceOf(b))}</span>}</Td>
                  <Td>{inr(b.commission || 0)} ({b.commissionPct || 0}%)</Td><Td><Pill s={b.status} /></Td>
                  <Td className="space-x-1 whitespace-nowrap">{actions(b)}<a className={btn2} href={`/invoice/${b.id}`} target="_blank" rel="noreferrer">Invoice</a></Td>
                </tr>)}
              </Table>
            </div>)}
          <div className="mt-3 flex flex-wrap items-center justify-between gap-3 text-xs text-gray-400">
            <p>{shown.length} booking(s) · Total {inr(sum(shown.filter((b) => b.status !== "Cancelled"), totalOf))} · Due {inr(sum(shown, balanceOf))}</p>
            <div className="flex items-center gap-2">
              <button type="button" className={btn2} disabled={current === 0} onClick={() => setPage(current - 1)}>Previous</button>
              <span>Page {current + 1} of {pages}</span>
              <button type="button" className={btn2} disabled={current >= pages - 1} onClick={() => setPage(current + 1)}>Next</button>
            </div>
          </div>
        </Card>
      </>}

      {tab === "Schedule" && <div className="grid grid-cols-12 gap-4 md:gap-6">
        {schedule("Overdue returns", overdue, (b) => `Was due ${b.end}`, "No overdue returns.")}
        {schedule("Returns today", returnsToday, (b) => `Due today${balanceOf(b) ? ` · ${inr(balanceOf(b))} unpaid` : ""}`, "No returns today.")}
        {schedule("Pickups due", pickupsDue, (b) => `Pickup ${b.start}${b.pickup ? ` · ${b.pickup}` : ""}`, "No pickups waiting.")}
        {schedule("Next 7 days", upcoming, (b) => `Pickup ${b.start}${b.pickup ? ` · ${b.pickup}` : ""}`, "Nothing booked for the coming week.")}
        {schedule("Unpaid after return date", owing, (b) => `${inr(balanceOf(b))} due since ${b.end}`, "No overdue payments.")}
      </div>}

      {tab === "Timeline" && (
        <Card title="Fleet timeline" desc="Blue confirmed, green active, grey completed. Cancelled bookings are left out."
          action={<div className="flex items-center gap-2"><button type="button" className={btn2} onClick={() => shift(-1)}>Previous</button><span className="text-sm text-gray-600 dark:text-gray-300">{new Date(winStart).toLocaleDateString("en-IN", { month: "long", year: "numeric", timeZone: "UTC" })}</span><button type="button" className={btn2} onClick={() => shift(1)}>Next</button></div>}>
          {tl.length === 0 ? <Empty t="No bookings in this month." /> : <Chart type={"rangeBar" as any} height={Math.max(220, tlRows * 40 + 60)} series={[{ data: tl }]}
            options={{ ...base(), plotOptions: { bar: { horizontal: true, barHeight: "60%", borderRadius: 4, rangeBarGroupRows: false } }, xaxis: { type: "datetime", min: winStart, max: winEnd }, legend: { show: false },
              tooltip: { custom: ({ dataPointIndex }: any) => { const b = tl[dataPointIndex].b; return `<div style="padding:8px"><b>${escapeHtml(b.vehicle)}</b> · ${escapeHtml(b.customer)}<br/>${escapeHtml(b.start)} to ${escapeHtml(b.end)} · ${escapeHtml(b.status)}</div>`; } } }} />}
        </Card>)}

      {tab === "Analytics" && <div className="grid grid-cols-12 gap-4 md:gap-6">
        <Viz span="xl:col-span-8" title="Bookings per month" desc="By pickup date, last 12 months" type="bar" series={STATUSES.map((s) => ({ name: s, data: months.map((k) => inMonth(rows, k).filter((b) => b.status === s).length) }))} options={bars(labels, count, STATUSES.map((s) => COLORS[s]), true)} />
        <Viz span="xl:col-span-4" title="Status share" desc="All time" type="donut" series={STATUSES.map((s) => rows.filter((b) => b.status === s).length)} options={donut(STATUSES, STATUSES.map((s) => COLORS[s]))} />
        <Viz title="Collected vs due" desc="By pickup month" type="bar" series={[{ name: "Collected", data: months.map((k) => Math.round(sum(inMonth(alive, k), (b) => b.paid || 0))) }, { name: "Due", data: months.map((k) => Math.round(sum(inMonth(alive, k), balanceOf))) }]} options={bars(labels, money, ["#12B76A", "#F79009"], true)} />
        <Viz title={sa ? "Commission per month" : "Platform fees per month"} type="area" series={[{ name: sa ? "Commission" : "Fees", data: months.map((k) => Math.round(sum(inMonth(alive, k), (b) => b.commission || 0))) }]} options={{ ...base(), colors: ["#7A5AF8"], xaxis: { categories: labels }, yaxis: money, stroke: { curve: "smooth", width: 2.5 } }} />
        <Viz title="Average booking value" desc="Per month, incl. GST" type="line" series={[{ name: "Average", data: months.map((k) => { const x = inMonth(alive, k); return x.length ? Math.round(sum(x, totalOf) / x.length) : 0; }) }]} options={{ ...base(), colors: ["#0BA5EC"], xaxis: { categories: labels }, yaxis: money, stroke: { curve: "smooth", width: 2.5 } }} />
        <Viz title="Rental length" desc="Days per booking" type="bar" series={[{ name: "Bookings", data: bands.map(([, lo, hi]) => alive.filter((b) => b.days >= lo && b.days <= hi).length) }]} options={bars(bands.map(([n]) => n))} />
        <Viz title="Pickup weekday" type="bar" series={[{ name: "Pickups", data: weekdays.map((_, i) => alive.filter((b) => (new Date(b.start).getUTCDay() + 6) % 7 === i).length) }]} options={bars(weekdays, count, ["#EE46BC"])} />
        <Viz span="md:col-span-6 xl:col-span-3" title="Payment status" type="donut" series={states.map((s) => alive.filter((b) => payState(b) === s).length)} options={donut(states, ["#12B76A", "#F79009", "#F04438"])} />
        <Viz span="md:col-span-6 xl:col-span-3" title="Booking type" type="donut" series={types.map(([, n]) => n)} options={donut(types.map(([k]) => k))} />
        <Viz title="Top vehicles" desc="Rental charge before GST" type="bar" series={[{ name: "Amount", data: topVehicles.map(([, n]) => Math.round(n)) }]} options={hbars(topVehicles.map(([k]) => k), "#465FFF")} />
        <Viz title="Top customers" desc="Total incl. GST" type="bar" series={[{ name: "Total", data: topCustomers.map(([, n]) => Math.round(n)) }]} options={hbars(topCustomers.map(([k]) => k), "#12B76A")} />
      </div>}
    </div>
  );
}