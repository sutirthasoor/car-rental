"use client";
import { useEffect, useState } from "react";
import { doc, updateDoc } from "firebase/firestore";
import CrudPage from "@/components/erp/crud";
import { useAuth } from "@/context/auth-context";
import { db } from "@/lib/firebase";
import { bookingsOf, inr } from "@/lib/data";
import { Card, Empty, Pill, Table, Td, btn2 } from "@/components/erp/kit";

const SEGMENTS = ["No bookings", "One-time", "Repeat", "Frequent"];

const F = [
  { k: "name", l: "Name" }, { k: "phone", l: "Phone", t: "tel", unique: true }, { k: "altPhone", l: "Alternate phone", t: "tel", opt: true, hide: true },
  { k: "email", l: "Email", t: "email", opt: true, hide: true },
  { k: "licenseNo", l: "Driving licence no.", unique: true }, { k: "licenseExpiry", l: "Licence expiry", t: "date", opt: true, expiry: true },
  { k: "idProof", l: "ID proof (passport no. or Aadhaar last 4)", opt: true, hide: true, mask: true },
  { k: "address", l: "Address", opt: true, hide: true }, { k: "city", l: "City", opt: true, hide: true },
  { k: "emergencyName", l: "Emergency contact name", opt: true, hide: true }, { k: "emergencyPhone", l: "Emergency contact phone", t: "tel", opt: true, hide: true },
  { k: "status", l: "Status", o: ["Active", "Blacklisted"] }, { k: "blacklistReason", l: "Blacklist reason", opt: true, hide: true },
  // Worked out from bookings.
  { k: "trips", l: "Bookings", t: "number", computed: true }, { k: "total", l: "Total billed", t: "number", computed: true },
  { k: "balance", l: "Balance due", t: "number", computed: true }, { k: "lastBooking", l: "Last booking", t: "date", computed: true },
  { k: "segment", l: "Segment", o: SEGMENTS, computed: true },
  { k: "dob", l: "Date of birth", t: "date", opt: true, hide: true }, { k: "notes", l: "Notes", t: "textarea", opt: true, hide: true },
];

const totalOf = (b: any): number => b.total ?? b.amount ?? 0;
const dueOf = (b: any): number => (b.status === "Cancelled" ? 0 : Math.max(0, totalOf(b) - (b.paid || 0)));

function statsFor(list: any[]) {
  const kept = list.filter((b) => b.status !== "Cancelled");
  const trips = kept.length;
  return {
    trips,
    total: kept.reduce((s, b) => s + totalOf(b), 0),
    balance: kept.reduce((s, b) => s + dueOf(b), 0),
    lastBooking: kept.reduce((m: string, b) => (b.start > m ? b.start : m), ""),
    segment: SEGMENTS[trips === 0 ? 0 : trips === 1 ? 1 : trips < 5 ? 2 : 3],
  };
}

const waLink = (phone: string) => {
  const d = String(phone || "").replace(/\D/g, "").replace(/^0/, "");
  return d.length >= 10 ? `https://wa.me/${d.length === 10 ? "91" + d : d}` : "";
};

export default function Page() {
  const { profile } = useAuth();
  const [bookings, setBookings] = useState<any[] | null>(null);
  const [selected, setSelected] = useState<any>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!profile) return;
    Promise.resolve(bookingsOf(profile)).then(setBookings).catch((x: any) => { console.error(x); setError("Booking history could not be loaded."); });
  }, [profile]);

  if (!profile) return <p className="text-gray-500">Loading…</p>;

  const byCustomer: Record<string, any[]> = {};
  (bookings ?? []).forEach((b) => { if (b.customerId) (byCustomer[b.customerId] ||= []).push(b); });

  const toggleBlacklist = async (c: any, refresh: () => void) => {
    const blocking = c.status !== "Blacklisted";
    const reason = blocking ? window.prompt(`Why are you blacklisting ${c.name}?`) : "";
    if (blocking ? reason === null : !window.confirm(`Remove ${c.name} from the blacklist?`)) return;
    try {
      await updateDoc(doc(db, "customers", c.id), { status: blocking ? "Blacklisted" : "Active", blacklistReason: reason?.trim() || "" });
      setError(""); setSelected(null);
      await refresh();
    } catch (x: any) { setError(x.message || String(x)); }
  };

  const history = selected ? [...(byCustomer[selected.id] ?? [])].sort((a, b) => String(b.start).localeCompare(String(a.start))) : [];
  const s = statsFor(history);
  const chat = selected ? waLink(selected.phone) : "";

  const top = (
    <>
      {error && <p role="alert" className="text-sm text-error-500">{error}</p>}
      {selected && (
        <Card title={selected.name} desc={[selected.phone, selected.email, selected.status === "Blacklisted" && `Blacklisted${selected.blacklistReason ? `: ${selected.blacklistReason}` : ""}`].filter(Boolean).join(" · ")}
          action={<div className="flex gap-2">
            {chat && <a className={btn2} href={chat} target="_blank" rel="noreferrer">WhatsApp</a>}
            <a className={btn2} href={`tel:${selected.phone}`}>Call</a>
            <button type="button" className={btn2} onClick={() => setSelected(null)}>Close</button>
          </div>}>
          <dl className="mb-4 grid gap-4 text-sm sm:grid-cols-2 lg:grid-cols-4">
            {[["Bookings", s.trips], ["Total billed", inr(s.total)], ["Balance due", inr(s.balance)], ["Cancelled", history.length - s.trips]].map(([k, v]) =>
              <div key={k}><dt className="text-gray-500">{k}</dt><dd className="font-medium text-gray-800 dark:text-white/90">{v}</dd></div>)}
          </dl>
          {history.length === 0 ? <Empty t={bookings ? "No bookings yet." : "Booking history is not available."} /> : (
            <div className="max-h-80 overflow-auto">
              <Table head={["Invoice", "Vehicle", "Dates", "Total", "Due", "Status"]}>
                {history.map((b) => <tr key={b.id}>
                  <Td><a className="text-brand-500 hover:underline" href={`/invoice/${b.id}`} target="_blank" rel="noreferrer">{b.invoiceNo || "View"}</a></Td>
                  <Td>{b.vehicle}</Td><Td>{b.start} → {b.end}</Td><Td>{inr(totalOf(b))}</Td><Td>{inr(dueOf(b))}</Td><Td><Pill s={b.status} /></Td>
                </tr>)}
              </Table>
            </div>)}
        </Card>)}
    </>
  );

  return <CrudPage col="customers" title="Customers" desc="Renter KYC, booking history and blacklist" cid={profile.companyId} fields={F} defaults={{ status: "Active" }} groupBy={["city"]}
    top={top}
    derive={bookings ? (c: any) => statsFor(byCustomer[c.id] ?? []) : undefined}
    deleteNote={(ids: string[]) => (ids.some((id) => byCustomer[id]?.length) ? "Booking records for these customers will remain, without a customer profile." : "")}
    extra={(c: any, refresh: () => void) => <>
      <button type="button" className={btn2} onClick={() => { setSelected(c); window.scrollTo({ top: 0, behavior: "smooth" }); }}>History</button>
      <button type="button" className={btn2} onClick={() => toggleBlacklist(c, refresh)}>{c.status === "Blacklisted" ? "Unblock" : "Blacklist"}</button>
    </>} />;
}