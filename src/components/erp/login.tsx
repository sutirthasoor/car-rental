"use client";
import { useEffect, useState } from "react";
import { createUserWithEmailAndPassword, signInWithEmailAndPassword, signOut } from "firebase/auth";
import { auth } from "@/lib/firebase";
import { useRouter } from "@/i18n/navigation";
import { inp, btn } from "./kit";

export default function Login() {
  const [e, setE] = useState(""), [w, setW] = useState(""), [m, setM] = useState(""), router = useRouter();
  useEffect(() => { signOut(auth); }, []);
  const go = (reg: boolean) => async () => {
    try { await (reg ? createUserWithEmailAndPassword : signInWithEmailAndPassword)(auth, e, w); router.push("/"); } catch (x: any) { setM(x.message); }
  };
  return (
    <div className="grid min-h-screen w-full lg:grid-cols-2">
      {/* Left: branding */}
      <div className="hidden flex-col justify-between bg-linear-to-br from-brand-950 via-brand-900 to-brand-600 p-12 text-white lg:flex">
        <h2 className="text-2xl font-bold">RentOps ERP</h2>
        <div>
          <h1 className="text-4xl leading-tight font-bold">One platform for every<br />car rental business.</h1>
          <ul className="mt-6 space-y-3 text-brand-100">
            <li>• Separate dashboard for each rental company</li>
            <li>• Fleet, bookings, customers and invoices</li>
            <li>• Commission rentals across the whole network</li>
            <li>• Bank-ready financial ratios with AI analysis</li>
          </ul>
        </div>
        <p className="text-sm text-brand-200">© {new Date().getFullYear()} RentOps ERP</p>
      </div>

      {/* Right: login form */}
      <div className="flex min-h-screen items-center justify-center bg-white p-6 sm:p-12 dark:bg-gray-900">
        <div className="w-full max-w-md space-y-4">
          <div>
            <h1 className="text-3xl font-bold text-gray-800 dark:text-white/90">Welcome back</h1>
            <p className="mt-1 text-sm text-gray-500">Sign in to manage your fleet and bookings</p>
          </div>
          <input className={inp} placeholder="Email" value={e} onChange={(x) => setE(x.target.value)} />
          <input className={inp} type="password" placeholder="Password" value={w} onChange={(x) => setW(x.target.value)} onKeyDown={(x) => x.key === "Enter" && go(false)()} />
          <button className={btn + " w-full"} onClick={go(false)}>Sign in</button>
          <button className="w-full text-sm text-brand-500" onClick={go(true)}>Register platform owner account</button>
          {m && <p className="text-xs text-error-500">{m}</p>}
        </div>
      </div>
    </div>
  );
}