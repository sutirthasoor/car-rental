"use client";
import { useEffect, useState } from "react";
import CrudPage from "@/components/erp/crud";
import { useAuth } from "@/context/auth-context";
import { inr, load } from "@/lib/data";
export default function Page() {
  const { profile } = useAuth(); const [V, setV] = useState<any[]>([]);
  useEffect(() => { load("vehicles", profile!.companyId).then(setV); }, [profile]);
  const F = [{ k: "vehicleId", l: "Vehicle", o: V.map((v) => ({ v: v.id, l: v.plate })) }, { k: "type", l: "Type", o: ["Service", "Repair", "Tyres", "Insurance renewal", "Accident", "Other"] },
    { k: "date", l: "Date", t: "date" }, { k: "cost", l: "Cost ₹", t: "number" }, { k: "nextDue", l: "Next due", t: "date", opt: true }, { k: "note", l: "Note", opt: true }];
  return <CrudPage col="maintenance" title="Maintenance & service log" desc="Costs here are counted as expenses in Finance" cid={profile!.companyId} fields={F}
    before={(d: any) => ({ ...d, vehicle: V.find((v) => v.id === d.vehicleId)?.plate })} cell={{ vehicleId: (r: any) => r.vehicle, cost: (r: any) => inr(r.cost) }} />;
}
