"use client";
import { useEffect, useState } from "react";
import { useParams } from "next/navigation";
import { doc, getDoc } from "firebase/firestore";
import { db } from "@/lib/firebase";
import { AuthShell } from "@/context/auth-context";
import { inr } from "@/lib/data";

function Invoice() {
  const { id } = useParams<{ id: string }>(); const [b, setB] = useState<any>(null), [co, setCo] = useState<any>(null), [cu, setCu] = useState<any>(null);
  useEffect(() => { (async () => { const s = await getDoc(doc(db, "bookings", id)); if (!s.exists()) return; const bk: any = { id: s.id, ...s.data() }; setB(bk);
    const c = await getDoc(doc(db, "companies", bk.vehicleCompanyId)).catch(() => null); setCo(c?.exists() ? c.data() : null);
    const u = await getDoc(doc(db, "customers", bk.customerId)).catch(() => null); setCu(u?.exists() ? u.data() : null); })(); }, [id]);
  if (!b) return <p className="p-10 text-gray-500">Loading invoice…</p>;
  const bal = (b.total ?? b.amount) - (b.paid || 0);
  return (
    <div className="mx-auto my-8 max-w-3xl rounded-2xl bg-white p-10 text-gray-800 shadow print:my-0 print:shadow-none">
      <div className="flex justify-between"><div><h1 className="text-3xl font-bold">INVOICE</h1><p className="text-gray-500">{b.invoiceNo}</p></div>
        <div className="text-right"><p className="text-lg font-semibold">{co?.name || "Rental company"}</p><p className="text-sm text-gray-500">{co?.address}</p><p className="text-sm text-gray-500">{co?.phone} {co?.gstin && `· GSTIN ${co.gstin}`}</p></div></div>
      <div className="mt-8 grid grid-cols-2 gap-6 text-sm"><div><p className="text-gray-500">Billed to</p><p className="font-medium">{b.customer}</p><p>{b.customerPhone}</p><p>{cu?.address}</p></div>
        <div className="text-right"><p className="text-gray-500">Vehicle</p><p className="font-medium">{b.vehicle}</p><p>{b.start} → {b.end} ({b.days} days)</p>{b.pickup && <p>{b.pickup}</p>}</div></div>
      <table className="mt-8 w-full text-sm"><thead><tr className="border-b text-left text-gray-500"><th className="py-2">Description</th><th>Qty</th><th>Rate</th><th className="text-right">Amount</th></tr></thead>
        <tbody><tr className="border-b"><td className="py-2">Vehicle rental</td><td>{b.days} days</td><td>{inr(b.rate)}</td><td className="text-right">{inr(b.days * b.rate)}</td></tr>
          {b.discount > 0 && <tr className="border-b"><td className="py-2">Discount</td><td /><td /><td className="text-right">−{inr(b.discount)}</td></tr>}
          <tr className="border-b"><td className="py-2">GST @ {b.taxPct}%</td><td /><td /><td className="text-right">{inr(b.tax)}</td></tr></tbody></table>
      <div className="mt-4 ml-auto w-64 space-y-1 text-sm"><p className="flex justify-between"><span>Total</span><b>{inr(b.total ?? b.amount)}</b></p><p className="flex justify-between"><span>Paid</span><span>{inr(b.paid)}</span></p>
        <p className="flex justify-between text-lg"><span>Balance due</span><b>{inr(bal)}</b></p>{b.deposit > 0 && <p className="flex justify-between text-gray-500"><span>Refundable deposit</span><span>{inr(b.deposit)}</span></p>}</div>
      <button onClick={() => window.print()} className="mt-8 rounded-lg bg-brand-500 px-4 py-2 text-white print:hidden">Print / Save PDF</button>
    </div>
  );
}
export default function Page() { return <AuthShell><Invoice /></AuthShell>; }
