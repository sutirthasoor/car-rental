"use client";
import { createContext, useContext, useEffect, useState } from "react";
import { onAuthStateChanged, signOut, User } from "firebase/auth";
import { doc, getDoc, setDoc } from "firebase/firestore";
import { auth, db } from "@/lib/firebase";
import { useRouter } from "@/i18n/navigation";
import type { Profile } from "@/lib/data";

type Ctx = { user: User | null; profile: Profile | null; company: any; ready: boolean };
const C = createContext<Ctx>({ user: null, profile: null, company: null, ready: false });
export const useAuth = () => useContext(C);

export function AuthShell({ children }: { children: React.ReactNode }) {
  const [s, setS] = useState<Ctx>({ user: null, profile: null, company: null, ready: false });
  const router = useRouter();
  useEffect(() => onAuthStateChanged(auth, async (u) => {
    if (!u) return setS({ user: null, profile: null, company: null, ready: true });
    const r = doc(db, "users", u.uid);
    let snap = await getDoc(r).catch((err) => { console.error("PROFILE READ FAILED", err); alert("Profile read failed: " + err.message); return null; });
    if (snap && !snap.exists() && u.email === process.env.NEXT_PUBLIC_SUPER_ADMIN_EMAIL) {
      await setDoc(r, { email: u.email, role: "superadmin", companyId: "platform" });
      snap = await getDoc(r);
    }
    const profile = snap?.exists() ? ({ uid: u.uid, ...snap.data() } as Profile) : null;
    let company: any = null;
    if (profile && profile.role === "admin") { const c = await getDoc(doc(db, "companies", profile.companyId)).catch(() => null); company = c?.exists() ? { id: c.id, ...c.data() } : null; }
    setS({ user: u, profile, company, ready: true });
  }), []);
  useEffect(() => { if (s.ready && !s.user) router.replace("/signin"); }, [s.ready, s.user, router]);
  if (!s.ready || !s.user) return <div className="p-10 text-gray-500">Loading…</div>;
  if (!s.profile) return (
    <div className="mx-auto mt-24 max-w-md rounded-2xl border border-gray-200 bg-white p-8 text-center dark:border-gray-800 dark:bg-white/3">
      <p className="mb-4 text-gray-700 dark:text-gray-300">No ERP profile for this account (or the company is suspended). Ask the platform owner for access.</p>
      <button className="rounded-lg bg-brand-500 px-4 py-2 text-white" onClick={() => signOut(auth)}>Sign out</button>
    </div>);
  return <C.Provider value={s}>{children}</C.Provider>;
}
