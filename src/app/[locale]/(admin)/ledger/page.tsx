"use client";
import CrudPage from "@/components/erp/crud";
import { useAuth } from "@/context/auth-context";
const F = [{ k: "date", l: "Date", t: "date" }, { k: "kind", l: "Type", o: ["Income", "Expense"] }, { k: "category", l: "Category", o: ["Fuel", "Salary", "Insurance", "EMI / Loan", "Rent", "Toll / Challan", "Marketing", "Fine collected", "Other"] }, { k: "amount", l: "Amount ₹", t: "number" }, { k: "note", l: "Note", opt: true }];
export default function Page() { const { profile } = useAuth(); return <CrudPage col="ledger" title="Income & expenses" desc="Manual entries feed the finance ratios (booking revenue is automatic)" cid={profile!.companyId} fields={F} />; }
