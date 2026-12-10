"use client";
import { useEffect, useRef, useState } from "react";
import { addDoc, collection, deleteDoc, doc, setDoc } from "firebase/firestore";
import { db } from "@/lib/firebase";
import { downloadCSV, inr, lastMonths, load, monthLabel, short, todayStr } from "@/lib/data";
import { Card, Chart, Table, Td, Pill, Empty, MetricCard, inp, btn, btn2 } from "./kit";

export type Opt = string | { v: string; l: string };
export type F = {
  k: string; l: string; t?: string; o?: Opt[]; opt?: boolean; hide?: boolean;
  min?: number; max?: number;
  unique?: boolean; // no two records of one company may share this value
  expiry?: boolean; // date that gets expired / expiring warnings
};

const PALETTE = ["#465FFF", "#12B76A", "#F79009", "#7A5AF8", "#0BA5EC", "#EE46BC", "#F04438", "#98A2B3"];
const MONEY = /^(rate|amount|cost|total|paid|fee|deposit)$/i;
const SUMMABLE = /^(amount|cost|total|paid|fee|deposit)$/i;
const DAY = 864e5;

const optValue = (o: Opt) => (typeof o === "string" ? o : o.v);
const optLabel = (x: F, v: any): string => { const o = x.o?.find((o) => optValue(o) === v); return o && typeof o !== "string" ? o.l : String(v ?? ""); };
const norm = (v: any) => String(v ?? "").replace(/\s+/g, "").toLowerCase();
const average = (a: number[]) => (a.length ? a.reduce((s, x) => s + x, 0) / a.length : 0);
const numbers = (rows: any[], k: string) => rows.filter((r) => r[k] !== undefined && r[k] !== "").map((r) => Number(r[k])).filter(Number.isFinite);

const chartBase = { chart: { toolbar: { show: false }, fontFamily: "inherit", background: "transparent" }, dataLabels: { enabled: false }, legend: { position: "bottom" } };


/** Donut for a few groups, horizontal bar for many. */
function Breakdown({ title, desc, data, fmt = (v: number) => String(Math.round(v)), bar }: { title: string; desc?: string; data: [string, number][]; fmt?: (v: number) => string; bar?: boolean }) {
  const top = [...data].filter(([, v]) => v > 0).sort((a, b) => b[1] - a[1]).slice(0, 10);
  const asBar = bar || top.length > 6;
  return (
    <Card className="col-span-12 xl:col-span-6" title={title} desc={desc}>
      {top.length === 0 ? <Empty t="No data for this chart yet." /> : asBar
        ? <Chart type="bar" height={290} series={[{ name: title, data: top.map(([, v]) => Math.round(v)) }]} options={{ ...chartBase, colors: [PALETTE[0]], plotOptions: { bar: { horizontal: true, borderRadius: 4, barHeight: "55%" } }, xaxis: { categories: top.map(([k]) => k), labels: { formatter: (v: any) => fmt(Number(v)) } } }} />
        : <Chart type="donut" height={290} series={top.map(([, v]) => Math.round(v))} options={{ ...chartBase, dataLabels: { enabled: true }, colors: PALETTE, labels: top.map(([k]) => k), plotOptions: { pie: { donut: { size: "68%" } } } }} />}
    </Card>
  );
}

export default function CrudPage({ col, title, desc, fields, cid, all, ro, cell = {}, extra, before, defaults = {}, top, derive, groupBy = [] }: any) {
  const F_: F[] = fields;
  const [rows, setRows] = useState<any[]>([]), [companies, setCompanies] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(true), [busy, setBusy] = useState(false), [error, setError] = useState(""), [formError, setFormError] = useState("");
  const [f, setF] = useState<any>(defaults), [open, setOpen] = useState(false), [edit, setEdit] = useState<string | null>(null);
  const [q, setQ] = useState(""), [filters, setFilters] = useState<Record<string, string>>({}), [from, setFrom] = useState(""), [to, setTo] = useState("");
  const [sort, setSort] = useState("createdAt"), [asc, setAsc] = useState(false), [page, setPage] = useState(0), [size, setSize] = useState(25);
  const [sel, setSel] = useState<string[]>([]), [view, setView] = useState(""), [tab, setTab] = useState("Records");
  const [visible, setVisible] = useState<string[]>(() => F_.filter((x) => !x.hide).map((x) => x.k));
  const request = useRef(0);

  const refresh = async () => {
    const id = ++request.current;
    try {
      const [r, c] = await Promise.all([load(col, all ? null : cid), all ? Promise.resolve(load("companies")).catch(() => []) : []]);
      if (id !== request.current) return; // a newer refresh has started
      setRows(r);
      setCompanies(Object.fromEntries((c as any[]).map((x) => [x.id, x.name])));
      setError("");
    } catch (x: any) {
      console.error(x);
      if (id === request.current) setError("Could not load records. " + (x.message || x));
    } finally {
      if (id === request.current) setLoading(false);
    }
  };
  useEffect(() => { refresh(); }, [col, cid, all]); // eslint-disable-line

  const today: string = todayStr();
  const soon = new Date(Date.parse(today) + 30 * DAY).toISOString().slice(0, 10);
  const companyOf = (r: any): string => r.companyName || companies[r.companyId] || r.companyId || "—";
  const data: any[] = derive ? rows.map((r) => ({ ...r, ...derive(r) })) : rows;

  const cols = F_.filter((x) => visible.includes(x.k));
  const optionFields = F_.filter((x) => x.o || x.k === "status" || x.k === "kind");
  const choices = (x: F): string[] => Array.from(new Set<string>([...(x.o ?? []).map(optValue), ...data.map((r) => r[x.k]).filter(Boolean).map(String)]));
  const dateField = F_.find((x) => x.t === "date" && !x.expiry);
  const expiryFields = F_.filter((x) => x.expiry);
  const numberFields = F_.filter((x) => x.t === "number");

  const needle = q.trim().toLowerCase();
  const matches = (r: any) =>
    (!needle || [...Object.values(r), companyOf(r), ...F_.filter((x) => x.o).map((x) => optLabel(x, r[x.k]))].some((v) => String(v ?? "").toLowerCase().includes(needle))) &&
    Object.entries(filters).every(([k, v]) => !v || (k === "__company" ? r.companyId === v : String(r[k] ?? "") === v)) &&
    (!dateField || ((!from || (r[dateField.k] || "") >= from) && (!to || (!!r[dateField.k] && r[dateField.k] <= to))));
  const sortKey = (r: any) => { if (sort === "__company") return companyOf(r); const x = F_.find((x) => x.k === sort); return x?.o ? optLabel(x, r[sort]) : r[sort]; };
  const shown = data.filter(matches).sort((a, b) => {
    const x = sortKey(a), y = sortKey(b);
    const result = typeof x === "number" && typeof y === "number" ? x - y : String(x ?? "").localeCompare(String(y ?? ""), undefined, { numeric: true });
    return asc ? result : -result;
  });
  const pages = Math.max(1, Math.ceil(shown.length / size)), current = Math.min(page, pages - 1);
  const paged = shown.slice(current * size, (current + 1) * size);
  const picked = shown.filter((r) => sel.includes(r.id)); // never act on rows hidden by a filter
  const viewed = data.find((r) => r.id === view);
  const filtered = !!(needle || from || to || Object.values(filters).some(Boolean));

  const reset = () => { setQ(""); setFilters({}); setFrom(""); setTo(""); setPage(0); };
  const close = () => { setOpen(false); setEdit(null); setF(defaults); setFormError(""); };
  const startAdd = (values: any = defaults) => { setEdit(null); setF(values); setFormError(""); setOpen(true); window.scrollTo({ top: 0, behavior: "smooth" }); };
  const startEdit = (id: string) => { setF(rows.find((r) => r.id === id)); setEdit(id); setFormError(""); setOpen(true); window.scrollTo({ top: 0, behavior: "smooth" }); };
  const duplicate = (r: any) => startAdd({ ...defaults, ...Object.fromEntries(F_.filter((x) => !x.unique && r[x.k] !== undefined).map((x) => [x.k, rows.find((o) => o.id === r.id)?.[x.k]])) });

  const save = async (e: any) => {
    e.preventDefault();
    setBusy(true); setFormError("");
    try {
      let d: any = { ...f, companyId: edit ? f.companyId : cid };
      for (const x of F_) {
        if (d[x.k] === undefined) continue;
        if (x.t === "number") d[x.k] = Number(d[x.k]);
        else if (typeof d[x.k] === "string") d[x.k] = d[x.k].trim();
        if (!x.opt && d[x.k] === "") throw new Error(`${x.l} is required.`);
      }
      for (const x of F_.filter((x) => x.unique && d[x.k])) {
        if (rows.some((r) => r.id !== edit && r.companyId === d.companyId && norm(r[x.k]) === norm(d[x.k]))) throw new Error(`Another record already has this ${x.l.toLowerCase()}.`);
      }
      if (before) d = await before(d, rows);
      const { id: _id, ...out } = d;
      if (edit && out.companyId === undefined) delete out.companyId;
      if (edit) await setDoc(doc(db, col, edit), out, { merge: true }); else await addDoc(collection(db, col), { ...out, createdAt: Date.now() });
      close();
      await refresh();
    } catch (x: any) {
      setFormError(x.message || String(x));
    } finally {
      setBusy(false);
    }
  };

  const remove = async (ids: string[]) => {
    if (!window.confirm(ids.length === 1 ? "Delete this record?" : `Delete ${ids.length} records? This cannot be undone.`)) return;
    const results = await Promise.allSettled(ids.map((id) => deleteDoc(doc(db, col, id))));
    const failed = results.filter((r) => r.status === "rejected").length;
    setSel([]);
    if (edit && ids.includes(edit)) close();
    await refresh();
    if (failed) setError(`${failed} of ${ids.length} records could not be deleted.`);
  };

  const exportCsv = () => {
    const list = picked.length ? picked : shown;
    downloadCSV(col, list.map((r) => ({ ...r, ...(all ? { companyName: companyOf(r) } : {}) })), all ? [{ k: "companyName", l: "Company" }, ...F_] : F_);
  };

  const display = (x: F, r: any) => {
    if (cell[x.k]) return cell[x.k](r);
    const v = r[x.k];
    if (v === undefined || v === null || v === "") return "—";
    if (x.k === "status" || x.k === "kind" || x.k === "availability") return <Pill s={v} />;
    if (x.expiry) return <span className={v < today ? "font-medium text-error-500" : v <= soon ? "font-medium text-warning-600" : ""}>{v}{v < today ? " (expired)" : v <= soon ? " (due soon)" : ""}</span>;
    if (x.o) return optLabel(x, v);
    if (x.t === "number" && MONEY.test(x.k)) return inr(Number(v));
    return String(v);
  };

  /* summary cards follow the current filters */
  const cards: [string, any][] = [[filtered ? "Matching records" : "Total records", shown.length], ["Added in last 30 days", shown.filter((r) => (r.createdAt || 0) > Date.now() - 30 * DAY).length]];
  if (all) cards.push(["Companies", new Set(shown.map((r) => r.companyId)).size]);
  for (const x of numberFields.filter((x) => MONEY.test(x.k)).slice(0, 2)) {
    const values = numbers(shown, x.k), sum = SUMMABLE.test(x.k);
    cards.push([`${sum ? "Total" : "Average"} ${x.l}`, inr(Math.round(sum ? values.reduce((s, v) => s + v, 0) : average(values)))]);
  }
  if (expiryFields.length) {
    const has = (test: (d: string) => boolean) => shown.filter((r) => expiryFields.some((x) => r[x.k] && test(r[x.k]))).length;
    cards.push(["With expired documents", has((d) => d < today)], ["Documents due in 30 days", has((d) => d >= today && d <= soon)]);
  }
  const statusField = optionFields.find((x) => x.k === "availability" || x.k === "status" || x.k === "kind");
  if (statusField) for (const s of choices(statusField).slice(0, 3)) cards.push([s, shown.filter((r) => r[statusField.k] === s).length]);

  /* insights */
  const tally = (key: (r: any) => string): [string, number][] => {
    const out: Record<string, number> = {};
    shown.forEach((r) => { const k = key(r); if (k) out[k] = (out[k] || 0) + 1; });
    return Object.entries(out);
  };
  const months: string[] = lastMonths(12);
  const monthOf = (r: any): string => (dateField ? r[dateField.k]?.slice(0, 7) : typeof r.createdAt === "number" ? new Date(r.createdAt).toISOString().slice(0, 7) : "");
  const sumField = numberFields.find((x) => SUMMABLE.test(x.k));
  const trend = months.map((m) => shown.filter((r) => monthOf(r) === m));
  const category = optionFields.find((x) => x.k !== "status" && x.k !== "availability");
  const rateField = numberFields.find((x) => MONEY.test(x.k)) ?? numberFields.find((x) => x.k !== "year");

  const label = "text-xs text-gray-500";
  const chip = (on: boolean) => `rounded-lg px-3 py-1.5 text-sm font-medium transition ${on ? "bg-white text-gray-900 shadow-sm dark:bg-gray-800 dark:text-white" : "text-gray-500 hover:text-gray-700 dark:hover:text-gray-300"}`;

  return (
    <div className="space-y-6">
      {top}
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4 md:gap-6">
        {cards.map(([t, v]) => <MetricCard key={t} title={t} value={v} badge={<span />} />)}
      </div>

      <div className="flex w-fit gap-1 rounded-xl bg-gray-100 p-1 dark:bg-gray-900">
        {["Records", "Insights"].map((x) => <button key={x} type="button" aria-pressed={tab === x} className={chip(tab === x)} onClick={() => setTab(x)}>{x}</button>)}
      </div>

      {error && <p role="alert" className="text-sm text-error-500">{error}</p>}

      <Card title={title} desc={desc} action={
        <div className="flex flex-wrap gap-2">
          <input className={inp + " !h-10 w-56"} type="search" aria-label="Search records" placeholder="Search…" value={q} onChange={(e) => { setQ(e.target.value); setPage(0); }} />
          <button type="button" className={btn2 + " !h-10"} onClick={() => { setLoading(true); refresh(); }}>Refresh</button>
          <button type="button" className={btn2 + " !h-10"} onClick={exportCsv} disabled={!shown.length}>{picked.length ? `Export ${picked.length} selected` : "Export CSV"}</button>
          {!ro && <button type="button" className={btn} onClick={() => (open ? close() : startAdd())}>{open ? "Close" : "Add new"}</button>}
        </div>}>

        {open && !ro && (
          <form onSubmit={save} className="mb-6 grid gap-3 rounded-xl bg-gray-50 p-4 sm:grid-cols-2 lg:grid-cols-4 dark:bg-white/5">
            <p className="text-sm font-medium text-gray-800 sm:col-span-2 lg:col-span-4 dark:text-white/90">{edit ? "Edit record" : "New record"}</p>
            {F_.map((x) => (
              <label key={x.k} className={label + (x.t === "textarea" ? " sm:col-span-2 lg:col-span-4" : "")}>{x.l}{x.opt ? " (optional)" : ""}
                {x.o ? (
                  <select className={inp + " mt-1"} required={!x.opt} value={f[x.k] ?? ""} onChange={(e) => setF({ ...f, [x.k]: e.target.value })}>
                    <option value="">Select…</option>
                    {x.o.map((o) => <option key={optValue(o)} value={optValue(o)}>{typeof o === "string" ? o : o.l}</option>)}
                    {f[x.k] && !x.o.some((o) => optValue(o) === f[x.k]) && <option value={f[x.k]}>{f[x.k]}</option>}
                  </select>
                ) : x.t === "textarea" ? (
                  <textarea className={inp + " mt-1 !h-20 py-2"} required={!x.opt} value={f[x.k] ?? ""} onChange={(e) => setF({ ...f, [x.k]: e.target.value })} />
                ) : (
                  <input className={inp + " mt-1"} required={!x.opt} type={x.t || "text"} min={x.min} max={x.max} step={x.t === "number" ? "any" : undefined} value={f[x.k] ?? ""} onChange={(e) => setF({ ...f, [x.k]: e.target.value })} />
                )}
              </label>
            ))}
            <div className="flex items-end gap-2">
              <button className={btn + " flex-1"} disabled={busy}>{busy ? "Saving…" : edit ? "Update" : "Save"}</button>
              <button type="button" className={btn2} disabled={busy} onClick={close}>Cancel</button>
            </div>
            {formError && <p role="alert" className="text-xs text-error-500 sm:col-span-2 lg:col-span-4">{formError}</p>}
          </form>)}

        <div className="mb-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {all && <label className={label}>Company<select className={inp + " mt-1"} value={filters.__company ?? ""} onChange={(e) => { setFilters({ ...filters, __company: e.target.value }); setPage(0); }}>
            <option value="">All</option>
            {Array.from(new Map(data.map((r) => [r.companyId, companyOf(r)])).entries()).filter(([id]) => id).map(([id, name]) => <option key={id} value={id}>{name}</option>)}
          </select></label>}
          {optionFields.map((x) => <label key={x.k} className={label}>{x.l}<select className={inp + " mt-1"} value={filters[x.k] ?? ""} onChange={(e) => { setFilters({ ...filters, [x.k]: e.target.value }); setPage(0); }}>
            <option value="">All</option>
            {choices(x).map((v) => <option key={v} value={v}>{optLabel(x, v)}</option>)}
          </select></label>)}
          {dateField && <>
            <label className={label}>{dateField.l} from<input type="date" className={inp + " mt-1"} value={from} onChange={(e) => { setFrom(e.target.value); setPage(0); }} /></label>
            <label className={label}>{dateField.l} to<input type="date" className={inp + " mt-1"} value={to} onChange={(e) => { setTo(e.target.value); setPage(0); }} /></label>
          </>}
          <label className={label}>Sort by<select className={inp + " mt-1"} value={sort} onChange={(e) => setSort(e.target.value)}>
            <option value="createdAt">Date added</option>
            {all && <option value="__company">Company</option>}
            {F_.map((x) => <option key={x.k} value={x.k}>{x.l}</option>)}
          </select></label>
          <div className="flex items-end gap-2">
            <button type="button" className={btn2} onClick={() => setAsc(!asc)}>{asc ? "Ascending" : "Descending"}</button>
            {filtered && <button type="button" className={btn2} onClick={reset}>Clear filters</button>}
          </div>
        </div>

        {tab === "Records" && <>
          <div className="mb-3 flex flex-wrap items-center gap-2 text-sm">
            <details className="relative">
              <summary className={btn2 + " cursor-pointer list-none"}>Columns</summary>
              <div className="absolute z-20 mt-1 max-h-64 w-56 space-y-1 overflow-y-auto rounded-xl border border-gray-200 bg-white p-3 shadow-lg dark:border-gray-800 dark:bg-gray-900">
                {F_.map((x) => <label key={x.k} className="flex items-center gap-2 text-gray-700 dark:text-gray-300"><input type="checkbox" checked={visible.includes(x.k)} onChange={() => setVisible(visible.includes(x.k) ? visible.filter((k) => k !== x.k) : [...visible, x.k])} />{x.l}</label>)}
              </div>
            </details>
            {!!paged.length && <button type="button" className={btn2} onClick={() => setSel(Array.from(new Set([...sel, ...paged.map((r) => r.id)])))}>Select page</button>}
            {!!picked.length && <>
              <button type="button" className={btn2} onClick={() => setSel([])}>Clear selection</button>
              {!ro && <button type="button" className={btn2 + " text-error-500"} onClick={() => remove(picked.map((r) => r.id))}>Delete {picked.length} selected</button>}
            </>}
          </div>

          {loading ? <p className="text-sm text-gray-500">Loading…</p> : shown.length === 0 ? <Empty t={filtered ? "No records match these filters." : undefined} /> : (
            <div className="overflow-x-auto">
              <Table head={["Select", ...(all ? ["Company"] : []), ...cols.map((x) => x.l), "Actions"]}>
                {paged.map((r) => (
                  <tr key={r.id}>
                    <Td><input type="checkbox" aria-label="Select record" checked={sel.includes(r.id)} onChange={() => setSel(sel.includes(r.id) ? sel.filter((i) => i !== r.id) : [...sel, r.id])} /></Td>
                    {all && <Td>{companyOf(r)}</Td>}
                    {cols.map((x) => <Td key={x.k}>{display(x, r)}</Td>)}
                    <Td className="space-x-2 whitespace-nowrap text-end">
                      {extra?.(rows.find((o) => o.id === r.id), refresh)}
                      <button type="button" className={btn2} onClick={() => setView(view === r.id ? "" : r.id)}>View</button>
                      {!ro && <>
                        <button type="button" className={btn2} onClick={() => startEdit(r.id)}>Edit</button>
                        <button type="button" className={btn2} onClick={() => duplicate(r)}>Copy</button>
                        <button type="button" className={btn2} onClick={() => remove([r.id])}>Delete</button>
                      </>}
                    </Td>
                  </tr>))}
              </Table>
            </div>)}

          <div className="mt-3 flex flex-wrap items-center justify-between gap-3 text-xs text-gray-400">
            <p>{shown.length} of {data.length} record(s){picked.length ? ` · ${picked.length} selected` : ""}</p>
            <div className="flex items-center gap-2">
              <select className={inp + " !h-9 !w-auto"} aria-label="Rows per page" value={size} onChange={(e) => { setSize(+e.target.value); setPage(0); }}>{[10, 25, 50, 100].map((n) => <option key={n} value={n}>{n} per page</option>)}</select>
              <button type="button" className={btn2} disabled={current === 0} onClick={() => setPage(current - 1)}>Previous</button>
              <span>Page {current + 1} of {pages}</span>
              <button type="button" className={btn2} disabled={current >= pages - 1} onClick={() => setPage(current + 1)}>Next</button>
            </div>
          </div>
        </>}
      </Card>

      {tab === "Records" && viewed && (
        <Card title="Record details" desc={typeof viewed.createdAt === "number" ? `Added ${new Date(viewed.createdAt).toLocaleDateString("en-IN")}` : undefined}
          action={<button type="button" className={btn2} onClick={() => setView("")}>Close</button>}>
          <dl className="grid gap-4 text-sm sm:grid-cols-2 lg:grid-cols-4">
            {all && <div><dt className="text-gray-500">Company</dt><dd className="font-medium text-gray-800 dark:text-white/90">{companyOf(viewed)}</dd></div>}
            {F_.map((x) => <div key={x.k}><dt className="text-gray-500">{x.l}</dt><dd className="font-medium text-gray-800 dark:text-white/90">{display(x, viewed)}</dd></div>)}
          </dl>
        </Card>)}

      {tab === "Insights" && (
        <div className="grid grid-cols-12 gap-4 md:gap-6">
          {all && <Breakdown title="By company" data={tally(companyOf)} bar />}
          {optionFields.map((x) => <Breakdown key={x.k} title={`By ${x.l.toLowerCase()}`} data={tally((r) => optLabel(x, r[x.k]))} />)}
          {(groupBy as string[]).map((k) => F_.find((x) => x.k === k)).filter(Boolean).map((x: any) => <Breakdown key={x.k} title={`By ${x.l.toLowerCase()}`} data={tally((r) => String(r[x.k] ?? "").trim())} bar />)}
          {category && rateField && <Breakdown title={`Average ${rateField.l} by ${category.l.toLowerCase()}`} data={choices(category).map((c) => [optLabel(category, c), average(numbers(shown.filter((r) => r[category.k] === c), rateField.k))])} fmt={(v) => short(v)} bar />}
          <Card className="col-span-12 xl:col-span-6" title={dateField ? `Records by ${dateField.l.toLowerCase()}` : "Records added"} desc="Last 12 months">
            <Chart type="bar" height={290} series={[{ name: "Records", data: trend.map((t) => t.length) }]} options={{ ...chartBase, colors: [PALETTE[3]], xaxis: { categories: months.map(monthLabel) }, yaxis: { labels: { formatter: (v: number) => String(Math.round(v)) } } }} />
          </Card>
          {sumField && <Card className="col-span-12 xl:col-span-6" title={`${sumField.l} per month`} desc="Last 12 months">
            <Chart type="area" height={290} series={[{ name: sumField.l, data: trend.map((t) => Math.round(numbers(t, sumField.k).reduce((s, v) => s + v, 0))) }]} options={{ ...chartBase, colors: [PALETTE[1]], xaxis: { categories: months.map(monthLabel) }, yaxis: { labels: { formatter: (v: number) => short(v) } }, stroke: { curve: "smooth", width: 2.5 } }} />
          </Card>}
          {numberFields.length > 0 && <Card className="col-span-12" title="Number summary">
            <div className="overflow-x-auto"><Table head={["Field", "Records", "Lowest", "Average", "Highest"]}>
              {numberFields.map((x) => { const v = numbers(shown, x.k); const show = (n: number) => (!v.length ? "—" : MONEY.test(x.k) ? inr(Math.round(n)) : String(Math.round(n))); return <tr key={x.k}><Td>{x.l}</Td><Td>{v.length}</Td><Td>{show(Math.min(...v))}</Td><Td>{show(average(v))}</Td><Td>{show(Math.max(...v))}</Td></tr>; })}
            </Table></div>
          </Card>}
        </div>)}
    </div>
  );
}