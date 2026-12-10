"use client";
import { useEffect, useState } from "react";
import { collection, doc, updateDoc, writeBatch } from "firebase/firestore";
import { createUserWithEmailAndPassword, deleteUser, getAuth, sendPasswordResetEmail, signOut } from "firebase/auth";
import { deleteApp, initializeApp } from "firebase/app";
import { cfg, db } from "@/lib/firebase";
import { useAuth } from "@/context/auth-context";
import { bookedNow, cash, due, inr, isSA, lastMonths, live, load, monthLabel, rev, short, sumBy, todayStr } from "@/lib/data";
import { Card, Chart, Empty, MetricCard, Pill, Table, Td, btn, btn2, inp } from "@/components/erp/kit";

/* ---------- constants ---------- */
const BLUE = "#465FFF", GREEN = "#12B76A", RED = "#F04438", AMBER = "#F79009", PURPLE = "#7A5AF8", CYAN = "#0BA5EC", PINK = "#EE46BC", GRAY = "#98A2B3";
const PALETTE = [BLUE, GREEN, AMBER, PURPLE, CYAN, PINK, RED, GRAY];
const PLANS = ["Free", "Basic", "Pro"];
const BLANK = { name: "", email: "", password: "", phone: "", gstin: "", address: "", plan: "Basic", fee: "0", commissionPct: "10" };
const SORTS: Record<string, string> = { com: "Commission", gmv: "GMV", n: "Bookings", veh: "Vehicles", fee: "Subscription", createdAt: "Newest", name: "Name" };

/* ---------- helpers ---------- */
const monthOf = (stamp: any) => (typeof stamp === "number" ? new Date(stamp).toISOString().slice(0, 7) : "");
const dateOf = (stamp: any) => (typeof stamp === "number" ? new Date(stamp).toLocaleDateString("en-IN") : "—");
const pct = (a: number, b: number) => (b ? Math.round((a / b) * 100) : 0);
const gmvOf = (list: any[]) => Math.round(sumBy(list, (b: any) => b.amount || 0));
const comOf = (list: any[]) => Math.round(sumBy(list, (b: any) => rev(b, true)));
const friendly = (x: any) =>
  x?.code === "auth/email-already-in-use" ? "That email already has a login. Use a different admin email."
    : x?.code === "auth/invalid-email" ? "That email address is not valid."
      : x?.code === "auth/weak-password" ? "The password needs at least 6 characters."
        : x?.message || "Something went wrong.";

function downloadCsv(name: string, rows: (string | number)[][]) {
  // Prefix formula-like text so spreadsheet apps do not execute it.
  const cell = (v: string | number) => { const s = String(v ?? ""); return `"${(typeof v === "string" && /^[=+\-@\t\r]/.test(s) ? "'" + s : s).replace(/"/g, '""')}"`; };
  const url = URL.createObjectURL(new Blob(["﻿" + rows.map((r) => r.map(cell).join(",")).join("\n")], { type: "text/csv;charset=utf-8" }));
  const a = document.createElement("a");
  a.href = url; a.download = name; a.click();
  URL.revokeObjectURL(url);
}

/* ---------- chart option builders ---------- */
const base = (stacked = false) => ({ chart: { stacked, toolbar: { show: false }, fontFamily: "inherit", background: "transparent" }, dataLabels: { enabled: false }, legend: { position: "bottom" } });
const money = { labels: { formatter: (v: number) => short(v) } };
const count = { labels: { formatter: (v: number) => String(Math.round(v)) } };
const percent = { labels: { formatter: (v: number) => Math.round(v) + "%" } };
const barOpts = (categories: string[], { y = money as any, colors = PALETTE, stacked = false } = {}) => ({ ...base(stacked), colors, xaxis: { categories }, yaxis: y, plotOptions: { bar: { borderRadius: 4, columnWidth: "55%" } } });
const hbarOpts = (categories: string[], color = BLUE) => ({ ...base(), colors: [color], plotOptions: { bar: { horizontal: true, borderRadius: 4, barHeight: "55%" } }, xaxis: { categories, labels: { formatter: (v: any) => short(Number(v)) } } });
const lineOpts = (categories: string[], { y = money as any, colors = PALETTE, area = false } = {}) => ({ ...base(), colors, xaxis: { categories }, yaxis: y, stroke: { curve: "smooth", width: 2.5 }, fill: area ? { type: "gradient", gradient: { opacityFrom: 0.45, opacityTo: 0.02 } } : { type: "solid", opacity: 1 } });
const donutOpts = (labels: string[], colors = PALETTE) => ({ ...base(), dataLabels: { enabled: true }, labels, colors, plotOptions: { pie: { donut: { size: "68%" } } } });

/* ---------- small components ---------- */
const Kpi = ({ title, value }: { title: string; value: any }) => <MetricCard title={title} value={value} badge={<span />} />;

function Viz({ title, desc, type, series, options, span = "xl:col-span-6", height = 290 }: { title: string; desc?: string; type: string; series: any; options: any; span?: string; height?: number }) {
  const hasData = (series as any[]).some((s) => (typeof s === "number" ? s !== 0 : s.data.some((p: any) => (typeof p === "number" ? p : p?.y))));
  return (
    <Card className={`col-span-12 ${span}`} title={title} desc={desc}>
      {hasData ? <Chart type={type as any} height={height} series={series} options={options} /> : <Empty t="No data for this chart yet." />}
    </Card>
  );
}

/* ---------- page ---------- */
export default function Companies() {
  const { profile } = useAuth(), sa = isSA(profile);
  const [data, setData] = useState<{ C: any[]; V: any[]; B0: any[] } | null>(null);
  const [form, setForm] = useState<any>(null); // null = closed, form.id set = editing
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [tab, setTab] = useState("Directory");
  const [range, setRange] = useState(0); // 0 = all time
  const [q, setQ] = useState("");
  const [status, setStatus] = useState("All");
  const [plan, setPlan] = useState("All");
  const [sort, setSort] = useState("com");
  const [selected, setSelected] = useState("");

  const refresh = async () => {
    try {
      const [C, V, B0] = await Promise.all([load("companies"), load("vehicles"), load("bookings")]);
      setData({ C, V, B0 });
    } catch (x: any) {
      console.error(x);
      setMsg({ ok: false, text: "Could not load companies. " + friendly(x) });
    }
  };
  useEffect(() => { if (sa) refresh(); }, [sa]);

  if (!sa) return <p>Platform owner only.</p>;
  if (!data) return msg ? <p className="text-error-500">{msg.text}</p> : <p className="text-gray-500">Loading companies…</p>;

  const { C, V, B0 } = data;
  const B = B0.filter(live);
  const t = todayStr();
  const periodMonths: string[] = range ? lastMonths(range) : [];
  const trendMonths: string[] = lastMonths(range || 12);
  const labels: string[] = trendMonths.map(monthLabel);
  const period = range ? `Last ${range} months` : "All time";
  const trendPeriod = `Last ${range || 12} months`;
  const BP = range ? B.filter((b: any) => periodMonths.includes(b.start?.slice(0, 7))) : B;
  const since30 = new Date(Date.parse(t) - 30 * 864e5).toISOString().slice(0, 10);

  const stats = C.map((c: any) => {
    const fleet = V.filter((v: any) => v.companyId === c.id);
    const all = B.filter((b: any) => b.vehicleCompanyId === c.id);
    const books = BP.filter((b: any) => b.vehicleCompanyId === c.id);
    const gmv = gmvOf(books);
    const lastBooking: string = all.reduce((m: string, b: any) => (b.start > m ? b.start : m), "");
    return {
      ...c, name: c.name || "Unnamed", fee: Number(c.fee) || 0, commissionPct: Number(c.commissionPct) || 0,
      veh: fleet.length, n: books.length, gmv, com: comOf(books),
      collected: Math.round(sumBy(books, (b: any) => cash(b, true))), pending: Math.round(sumBy(books, (b: any) => due(b, true))),
      avg: books.length ? Math.round(gmv / books.length) : 0,
      perVehicle: fleet.length ? +(books.length / fleet.length).toFixed(1) : 0,
      util: pct(fleet.filter((v: any) => bookedNow(B, v.id)).length, fleet.length),
      lastBooking,
    };
  });
  const names: string[] = stats.map((s) => s.name);
  const active = stats.filter((s) => s.status === "Active");
  const mrr = sumBy(active, (s: any) => s.fee);
  const gmv = sumBy(stats, (s: any) => s.gmv), com = sumBy(stats, (s: any) => s.com);
  const bookings = sumBy(stats, (s: any) => s.n);

  const shown = stats
    .filter((s) => (status === "All" || s.status === status) && (plan === "All" || s.plan === plan) && [s.name, s.adminEmail, s.phone, s.gstin].some((x) => String(x || "").toLowerCase().includes(q.trim().toLowerCase())))
    .sort((a: any, b: any) => (sort === "name" ? a.name.localeCompare(b.name) : (b[sort] || 0) - (a[sort] || 0)));
  const current = stats.find((s) => s.id === selected);

  const attention = active.flatMap((s) => [
    ...(s.veh === 0 ? [{ id: s.id, name: s.name, issue: "has no vehicles listed" }] : []),
    ...(s.veh > 0 && s.lastBooking < since30 ? [{ id: s.id, name: s.name, issue: s.lastBooking ? `has had no booking since ${s.lastBooking}` : "has never had a booking" }] : []),
    ...(s.plan !== "Free" && s.fee === 0 ? [{ id: s.id, name: s.name, issue: `is on ${s.plan} with a ₹0 subscription` }] : []),
  ]);

  /* ---------- actions ---------- */
  const set = (k: string) => (e: any) => setForm({ ...form, [k]: e.target.value });
  const openNew = () => { setMsg(null); setForm(form && !form.id ? null : { ...BLANK }); };
  const openEdit = (c: any) => {
    setMsg(null);
    setForm({ id: c.id, name: c.name, email: c.adminEmail || "", phone: c.phone || "", gstin: c.gstin || "", address: c.address || "", plan: c.plan || "Basic", fee: String(c.fee), commissionPct: String(c.commissionPct) });
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const save = async (e: any) => {
    e.preventDefault();
    const fee = Number(form.fee), commissionPct = Number(form.commissionPct);
    if (!form.name.trim()) return setMsg({ ok: false, text: "Enter a company name." });
    if (!(fee >= 0)) return setMsg({ ok: false, text: "Subscription cannot be negative." });
    if (!(commissionPct >= 0 && commissionPct <= 100)) return setMsg({ ok: false, text: "Commission must be between 0 and 100." });
    const fields = { name: form.name.trim(), phone: form.phone.trim(), gstin: form.gstin.trim().toUpperCase(), address: form.address.trim(), plan: form.plan, fee, commissionPct };
    setBusy(true); setMsg(null);
    try {
      if (form.id) {
        await updateDoc(doc(db, "companies", form.id), fields);
      } else {
        // A temporary second app creates the login without signing the owner out.
        const app = initializeApp(cfg, "sec" + Date.now()), auth = getAuth(app);
        try {
          const email = form.email.trim();
          const cred = await createUserWithEmailAndPassword(auth, email, form.password);
          try {
            const ref = doc(collection(db, "companies")), batch = writeBatch(db);
            batch.set(ref, { ...fields, adminEmail: email, status: "Active", companyId: ref.id, createdAt: Date.now() });
            batch.set(doc(db, "users", cred.user.uid), { email, role: "admin", companyId: ref.id });
            await batch.commit();
          } catch (x) {
            await deleteUser(cred.user).catch(console.error); // do not leave a login without a company
            throw x;
          }
        } finally {
          await signOut(auth).catch(console.error);
          await deleteApp(app).catch(console.error);
        }
      }
      setMsg({ ok: true, text: form.id ? `${fields.name} updated.` : `${fields.name} created with its admin login.` });
      setForm(null);
      await refresh();
    } catch (x: any) {
      setMsg({ ok: false, text: friendly(x) });
    } finally {
      setBusy(false);
    }
  };

  const toggle = async (c: any) => {
    const next = c.status === "Active" ? "Suspended" : "Active";
    if (next === "Suspended" && !window.confirm(`Suspend ${c.name}?`)) return;
    try {
      await updateDoc(doc(db, "companies", c.id), { status: next });
      setMsg({ ok: true, text: `${c.name} is now ${next.toLowerCase()}.` });
      await refresh();
    } catch (x: any) { setMsg({ ok: false, text: friendly(x) }); }
  };

  const resetPassword = async (c: any) => {
    if (!window.confirm(`Send a password reset email to ${c.adminEmail}?`)) return;
    try {
      await sendPasswordResetEmail(getAuth(db.app), c.adminEmail);
      setMsg({ ok: true, text: `Password reset email requested for ${c.adminEmail}.` });
    } catch (x: any) { setMsg({ ok: false, text: friendly(x) }); }
  };

  const exportCsv = () => downloadCsv(`companies-${t}.csv`, [
    ["Company", "Admin email", "Phone", "GSTIN", "Address", "Plan", "Status", "Fee per month", "Commission %", "Vehicles", "Bookings", "GMV", "Commission", "Commission collected", "Commission pending", "Joined"],
    ...shown.map((s) => [s.name, s.adminEmail || "", s.phone || "", s.gstin || "", s.address || "", s.plan || "", s.status || "", s.fee, s.commissionPct, s.veh, s.n, s.gmv, s.com, s.collected, s.pending, dateOf(s.createdAt)]),
  ]);

  /* ---------- analytics ---------- */
  const top = (key: "gmv" | "com" | "pending") => [...stats].filter((s: any) => s[key] > 0).sort((a: any, b: any) => b[key] - a[key]).slice(0, 8);
  const topGmv = top("gmv"), topPending = top("pending");
  const inMonth = (k: string, id?: string) => B.filter((b: any) => b.start?.slice(0, 7) === k && (!id || b.vehicleCompanyId === id));
  const gmvTrend = trendMonths.map((k) => gmvOf(inMonth(k)));
  const comTrend = trendMonths.map((k) => comOf(inMonth(k)));
  const countTrend = trendMonths.map((k) => inMonth(k).length);
  const activeTrend = trendMonths.map((k) => new Set(inMonth(k).map((b: any) => b.vehicleCompanyId)).size);
  const joined = trendMonths.map((k) => C.filter((c: any) => monthOf(c.createdAt) === k).length);
  const totalCompanies = trendMonths.map((k) => C.filter((c: any) => monthOf(c.createdAt) <= k).length);
  const leaders = topGmv.slice(0, 5).map((s) => ({ name: s.name, data: trendMonths.map((k) => gmvOf(inMonth(k, s.id))) }));
  const heat = topGmv.map((s) => ({ name: s.name, data: trendMonths.map((k) => ({ x: monthLabel(k), y: inMonth(k, s.id).length })) })).reverse();
  const plans: string[] = Array.from(new Set<string>([...PLANS, ...stats.map((s) => s.plan || "Unknown")]));
  const statuses: string[] = Array.from(new Set<string>(["Active", "Suspended", ...stats.map((s) => s.status || "Unknown")]));
  const ofPlan = (p: string) => stats.filter((s) => (s.plan || "Unknown") === p);

  const chip = (on: boolean) => `rounded-lg px-3 py-1.5 text-sm font-medium transition ${on ? "bg-white text-gray-900 shadow-sm dark:bg-gray-800 dark:text-white" : "text-gray-500 hover:text-gray-700 dark:hover:text-gray-300"}`;
  const label = "text-xs text-gray-500";

  return (
    <div className="grid grid-cols-12 gap-4 md:gap-6">
      <div className="col-span-12 grid gap-4 sm:grid-cols-2 xl:grid-cols-4 md:gap-6">
        <Kpi title="Rental companies" value={C.length} />
        <Kpi title="Active · other" value={`${active.length} · ${C.length - active.length}`} />
        <Kpi title="Subscriptions / month" value={inr(mrr)} />
        <Kpi title="Subscription run rate / year" value={inr(mrr * 12)} />
        <Kpi title={`GMV · ${period.toLowerCase()}`} value={inr(gmv)} />
        <Kpi title={`Commission · ${period.toLowerCase()}`} value={inr(com)} />
        <Kpi title="Commission pending" value={inr(sumBy(stats, (s: any) => s.pending))} />
        <Kpi title="Bookings · vehicles" value={`${bookings} · ${V.length}`} />
      </div>

      <div className="col-span-12 flex flex-wrap items-center justify-between gap-3">
        <div className="flex gap-1 rounded-xl bg-gray-100 p-1 dark:bg-gray-900">
          {["Directory", "Analytics"].map((x) => <button key={x} type="button" aria-pressed={tab === x} className={chip(tab === x)} onClick={() => setTab(x)}>{x}</button>)}
        </div>
        <div className="flex gap-1 rounded-xl bg-gray-100 p-1 dark:bg-gray-900">
          {[0, 12, 6, 3].map((n) => <button key={n} type="button" aria-pressed={range === n} className={chip(range === n)} onClick={() => setRange(n)}>{n ? `${n}M` : "All"}</button>)}
        </div>
      </div>

      {msg && <p role="status" className={`col-span-12 text-sm ${msg.ok ? "text-success-600" : "text-error-500"}`}>{msg.text}</p>}

      {tab === "Directory" && <>
        <Card className="col-span-12" title="Rental companies" desc="Onboard companies, set subscription and commission, suspend access"
          action={<div className="flex gap-2"><button type="button" className={btn2} onClick={exportCsv} disabled={!shown.length}>Export CSV</button><button type="button" className={btn} onClick={openNew}>{form && !form.id ? "Close" : "Add company"}</button></div>}>
          {form && (
            <form onSubmit={save} className="mb-6 grid gap-3 rounded-xl bg-gray-50 p-4 sm:grid-cols-2 lg:grid-cols-4 dark:bg-white/5">
              <p className="text-sm font-medium text-gray-800 sm:col-span-2 lg:col-span-4 dark:text-white/90">{form.id ? "Edit company" : "New company"}</p>
              <label className={label}>Company name<input className={inp + " mt-1"} required value={form.name} onChange={set("name")} /></label>
              <label className={label}>Admin email<input className={inp + " mt-1"} type="email" required disabled={!!form.id} value={form.email} onChange={set("email")} /></label>
              {!form.id && <label className={label}>Admin password<input className={inp + " mt-1"} type="password" required minLength={6} autoComplete="new-password" value={form.password} onChange={set("password")} /></label>}
              <label className={label}>Phone<input className={inp + " mt-1"} type="tel" value={form.phone} onChange={set("phone")} /></label>
              <label className={label}>GSTIN<input className={inp + " mt-1"} maxLength={15} value={form.gstin} onChange={set("gstin")} /></label>
              <label className={label}>Address<input className={inp + " mt-1"} value={form.address} onChange={set("address")} /></label>
              <label className={label}>Plan<select className={inp + " mt-1"} value={form.plan} onChange={set("plan")}>{PLANS.map((o) => <option key={o}>{o}</option>)}</select></label>
              <label className={label}>Subscription ₹/month<input className={inp + " mt-1"} type="number" min={0} required value={form.fee} onChange={set("fee")} /></label>
              <label className={label}>Commission %<input className={inp + " mt-1"} type="number" min={0} max={100} step="0.1" required value={form.commissionPct} onChange={set("commissionPct")} /></label>
              <div className="flex items-end gap-2">
                <button className={btn + " flex-1"} disabled={busy}>{busy ? "Saving…" : form.id ? "Save changes" : "Create company + admin login"}</button>
                <button type="button" className={btn2} disabled={busy} onClick={() => setForm(null)}>Cancel</button>
              </div>
            </form>)}

          <div className="mb-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <input className={inp} type="search" aria-label="Search companies" placeholder="Search name, email, phone, GSTIN" value={q} onChange={(e) => setQ(e.target.value)} />
            <select className={inp} aria-label="Filter by status" value={status} onChange={(e) => setStatus(e.target.value)}>{["All", ...statuses].map((o) => <option key={o} value={o}>{o === "All" ? "All statuses" : o}</option>)}</select>
            <select className={inp} aria-label="Filter by plan" value={plan} onChange={(e) => setPlan(e.target.value)}>{["All", ...plans].map((o) => <option key={o} value={o}>{o === "All" ? "All plans" : o}</option>)}</select>
            <select className={inp} aria-label="Sort by" value={sort} onChange={(e) => setSort(e.target.value)}>{Object.entries(SORTS).map(([k, v]) => <option key={k} value={k}>Sort: {v}</option>)}</select>
          </div>

          {shown.length === 0 ? <Empty t={C.length ? "No company matches these filters." : "No companies yet."} /> :
            <div className="overflow-x-auto">
              <Table head={["Company", "Plan", "Fee/mo", "Commission %", "Vehicles", "Bookings", "GMV", "Your commission", "Status", "Actions"]}>
                {shown.map((c) => <tr key={c.id}>
                  <Td><button type="button" className="text-left font-medium text-brand-500 hover:underline" onClick={() => setSelected(selected === c.id ? "" : c.id)}>{c.name}</button><div className="text-xs text-gray-500">{c.adminEmail}</div></Td>
                  <Td>{c.plan}</Td><Td>{inr(c.fee)}</Td><Td>{c.commissionPct}%</Td><Td>{c.veh}</Td><Td>{c.n}</Td><Td>{inr(c.gmv)}</Td><Td>{inr(c.com)}</Td><Td><Pill s={c.status} /></Td>
                  <Td className="space-x-1 whitespace-nowrap">
                    <button type="button" className={btn2} onClick={() => openEdit(c)}>Edit</button>
                    <button type="button" className={btn2} onClick={() => toggle(c)}>{c.status === "Active" ? "Suspend" : "Activate"}</button>
                  </Td>
                </tr>)}
              </Table>
            </div>}
        </Card>

        {current && (() => {
          const books = BP.filter((b: any) => b.vehicleCompanyId === current.id);
          const every = B0.filter((b: any) => b.vehicleCompanyId === current.id);
          const states: string[] = Array.from(new Set<string>(every.map((b: any) => b.status || "Unknown")));
          const byVehicle: Record<string, number> = {};
          books.forEach((b: any) => { const k = b.vehicle || "Unknown"; byVehicle[k] = (byVehicle[k] || 0) + (b.amount || 0); });
          const topV = Object.entries(byVehicle).sort((a, b) => b[1] - a[1]).slice(0, 6);
          const recent = [...every].sort((a: any, b: any) => (b.createdAt || 0) - (a.createdAt || 0)).slice(0, 6);
          return <>
            <Card className="col-span-12" title={current.name} desc={`Joined ${dateOf(current.createdAt)} · ${current.plan} plan`}
              action={<div className="flex gap-2">{current.adminEmail && <button type="button" className={btn2} onClick={() => resetPassword(current)}>Reset password</button>}<button type="button" className={btn2} onClick={() => setSelected("")}>Close</button></div>}>
              <dl className="grid gap-4 text-sm sm:grid-cols-2 lg:grid-cols-4">
                {[["Admin", current.adminEmail], ["Phone", current.phone], ["GSTIN", current.gstin], ["Address", current.address], ["GMV", inr(current.gmv)], ["Commission earned", inr(current.com)], ["Commission collected", inr(current.collected)], ["Commission pending", inr(current.pending)], ["Average booking", inr(current.avg)], ["Bookings per vehicle", current.perVehicle], ["On rent today", `${current.util}%`], ["Last booking start", current.lastBooking]].map(([k, v]: any) =>
                  <div key={k}><dt className="text-gray-500">{k}</dt><dd className="font-medium text-gray-800 dark:text-white/90">{v || v === 0 ? v : "—"}</dd></div>)}
              </dl>
            </Card>
            <Viz span="xl:col-span-8" title="Monthly GMV and commission" desc={trendPeriod} type="area" series={[{ name: "GMV", data: trendMonths.map((k) => gmvOf(inMonth(k, current.id))) }, { name: "Commission", data: trendMonths.map((k) => comOf(inMonth(k, current.id))) }]} options={lineOpts(labels, { colors: [BLUE, GREEN], area: true })} />
            <Viz span="xl:col-span-4" title="Bookings by status" desc="All time" type="donut" series={states.map((s) => every.filter((b: any) => (b.status || "Unknown") === s).length)} options={donutOpts(states)} />
            <Viz title="Top vehicles by GMV" desc={period} type="bar" series={[{ name: "GMV", data: topV.map(([, v]) => Math.round(v)) }]} options={hbarOpts(topV.map(([k]) => k))} />
            <Card className="col-span-12 xl:col-span-6" title="Recent bookings">
              {recent.length === 0 ? <Empty /> : <div className="overflow-x-auto"><Table head={["Vehicle", "Customer", "Start", "Amount", "Status"]}>{recent.map((b: any) => <tr key={b.id}><Td>{b.vehicle}</Td><Td>{b.customer}</Td><Td>{b.start}</Td><Td>{inr(b.amount)}</Td><Td><Pill s={b.status} /></Td></tr>)}</Table></div>}
            </Card>
          </>;
        })()}

        <Card className="col-span-12" title="Needs attention" desc="Active companies worth a follow-up">
          {attention.length === 0 ? <Empty t="Nothing to follow up." /> : <div className="max-h-64 space-y-2 overflow-y-auto text-sm">
            {attention.map((a) => <p key={a.id + a.issue} className="text-gray-700 dark:text-gray-300"><button type="button" className="font-medium text-brand-500 hover:underline" onClick={() => setSelected(a.id)}>{a.name}</button> {a.issue}</p>)}
          </div>}
        </Card>
      </>}

      {tab === "Analytics" && <>
        <Viz span="xl:col-span-12" height={320} title="Gross booking value vs your commission" desc={period} type="bar" series={[{ name: "GMV", data: stats.map((s) => s.gmv) }, { name: "Commission", data: stats.map((s) => s.com) }]} options={barOpts(names, { colors: [BLUE, GREEN] })} />
        <Viz title="Network GMV and commission" desc={trendPeriod} type="area" series={[{ name: "GMV", data: gmvTrend }, { name: "Commission", data: comTrend }]} options={lineOpts(labels, { colors: [BLUE, GREEN], area: true })} />
        <Viz title="Leading companies over time" desc="Monthly GMV, top 5" type="line" series={leaders} options={lineOpts(labels)} />
        <Viz title="Bookings per month" desc={trendPeriod} type="bar" series={[{ name: "Bookings", data: countTrend }]} options={barOpts(labels, { y: count, colors: [PURPLE] })} />
        <Viz title="Companies with bookings" desc="Per month" type="line" series={[{ name: "Companies", data: activeTrend }]} options={lineOpts(labels, { y: count, colors: [CYAN] })} />
        <Viz title="New companies onboarded" desc="Per month" type="bar" series={[{ name: "New", data: joined }]} options={barOpts(labels, { y: count, colors: [GREEN] })} />
        <Viz title="Total companies" desc="Cumulative, including suspended" type="area" series={[{ name: "Companies", data: totalCompanies }]} options={lineOpts(labels, { y: count, colors: [BLUE], area: true })} />
        <Viz span="md:col-span-6 xl:col-span-4" title="Companies by plan" type="donut" series={plans.map((p) => ofPlan(p).length)} options={donutOpts(plans)} />
        <Viz span="md:col-span-6 xl:col-span-4" title="Companies by status" type="donut" series={statuses.map((s) => stats.filter((c) => (c.status || "Unknown") === s).length)} options={donutOpts(statuses, [GREEN, RED, AMBER, GRAY])} />
        <Viz span="xl:col-span-4" title="Subscription income by plan" desc="Per month, active companies" type="donut" series={plans.map((p) => sumBy(ofPlan(p).filter((s) => s.status === "Active"), (s: any) => s.fee))} options={donutOpts(plans)} />
        <Viz title="GMV share" desc={period} type="treemap" series={[{ name: "GMV", data: stats.filter((s) => s.gmv > 0).map((s) => ({ x: s.name, y: s.gmv })) }]} options={{ ...base(), dataLabels: { enabled: true }, colors: [BLUE], legend: { show: false } }} />
        <Viz title="Commission collected vs pending" desc={period} type="bar" series={[{ name: "Collected", data: stats.map((s) => s.collected) }, { name: "Pending", data: stats.map((s) => s.pending) }]} options={barOpts(names, { colors: [GREEN, AMBER], stacked: true })} />
        <Viz title="Largest pending commission" desc={period} type="bar" series={[{ name: "Pending", data: topPending.map((s) => s.pending) }]} options={hbarOpts(topPending.map((s) => s.name), RED)} />
        <Viz title="Commission rate" desc="By company" type="bar" series={[{ name: "Commission %", data: stats.map((s) => s.commissionPct) }]} options={barOpts(names, { y: percent, colors: [PURPLE] })} />
        <Viz title="Fleet size" desc="Vehicles per company" type="bar" series={[{ name: "Vehicles", data: stats.map((s) => s.veh) }]} options={barOpts(names, { y: count, colors: [CYAN] })} />
        <Viz title="Utilisation" desc="Share of fleet on rent today" type="bar" series={[{ name: "On rent", data: stats.map((s) => s.util) }]} options={barOpts(names, { y: percent, colors: [GREEN] })} />
        <Viz title="Bookings per vehicle" desc={period} type="bar" series={[{ name: "Bookings per vehicle", data: stats.map((s) => s.perVehicle) }]} options={barOpts(names, { y: { labels: { formatter: (v: number) => v.toFixed(1) } }, colors: [PINK] })} />
        <Viz title="Average booking value" desc={period} type="bar" series={[{ name: "Average", data: stats.map((s) => s.avg) }]} options={barOpts(names, { colors: [AMBER] })} />
        <Viz title="Fleet size vs GMV" desc="One point per company" type="scatter" series={[{ name: "Companies", data: stats.filter((s) => s.veh > 0).map((s) => ({ x: s.veh, y: s.gmv })) }]}
          options={{ ...base(), colors: [BLUE], xaxis: { type: "numeric", title: { text: "Vehicles" }, labels: { formatter: (v: any) => String(Math.round(Number(v))) } }, yaxis: money, markers: { size: 6 } }} />
        <Viz title="Booking activity heatmap" desc="Top 8 companies by GMV" type="heatmap" series={heat} options={{ ...base(), colors: [BLUE], legend: { show: false } }} />
      </>}
    </div>
  );
}