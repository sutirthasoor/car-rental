"use client";
import { useEffect, useState } from "react";
import CrudPage from "@/components/erp/crud";
import { VF } from "@/components/erp/fields";
import { bookedNow, live, load } from "@/lib/data";

// Owner-only details that the network view does not show.
const PRIVATE = ["odometer", "pucExpiry", "insuranceExpiry", "chassisNo", "engineNo", "permitExpiry", "taxExpiry", "notes"];

export default function Page() {
  const [bookings, setBookings] = useState<any[] | null>(null);
  useEffect(() => {
    // If this login may not read network bookings, the page falls back to the vehicle's own status.
    Promise.resolve(load("bookings")).then((b: any[]) => setBookings(b.filter(live))).catch(() => setBookings(null));
  }, []);

  const shared = VF.filter((f) => !PRIVATE.includes(f.k));
  const fields = bookings
    ? [...shared.filter((f) => f.k !== "status"), { k: "availability", l: "Availability today", o: ["Available", "On rent", "Maintenance"] }]
    : shared;
  const derive = bookings
    ? (v: any) => ({ availability: v.status === "Maintenance" ? "Maintenance" : bookedNow(bookings, v.id) ? "On rent" : "Available" })
    : undefined;

  // The key remounts the table once availability arrives, so its column shows.
  return <CrudPage key={bookings ? "live" : "basic"} col="vehicles" all ro title="All fleet (network)" desc="Every vehicle across registered companies, available for commission bookings"
    fields={fields} derive={derive} groupBy={["make", "model", "year", "seats"]} />;
}