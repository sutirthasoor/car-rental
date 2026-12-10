"use client";
import CrudPage from "@/components/erp/crud";
import { VF } from "@/components/erp/fields";
import { useAuth } from "@/context/auth-context";
export default function Page() { const { profile } = useAuth(); return <CrudPage col="vehicles" title="Vehicles" desc="Your fleet, rates and document expiry dates" cid={profile!.companyId} fields={VF} defaults={{ status: "Available" }} />; }
