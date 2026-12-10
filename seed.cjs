// node seed-enterprise.cjs [yourCompanyId]   -> seed
// node seed-enterprise.cjs --clean           -> delete seeded data
const { initializeApp, cert } = require("firebase-admin/app");
const { getFirestore, FieldPath } = require("firebase-admin/firestore");

initializeApp({ credential: cert(require("./serviceAccount.json")) });
const db = getFirestore();
const arg = process.argv[2];

let s = 42; // fixed random seed, so reruns give the same data pattern
const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647;
const int = (a, b) => a + Math.floor(rnd() * (b - a + 1));
const pick = (a) => a[int(0, a.length - 1)];
const day = (n) => new Date(Date.now() + n * 864e5).toISOString().slice(0, 10);

const COMPANIES = ["Utkal Wheels", "Kalinga Rentals", "Jagannath Travels", "Chilika Cabs", "Konark Car Hire", "Mahanadi Motors", "Temple City Drives", "Eastern Fleet Co"];
const MODELS = [["Swift", "Hatchback", 1500], ["Baleno", "Hatchback", 1700], ["Dzire", "Sedan", 1800], ["City", "Sedan", 2400], ["Creta", "SUV", 3000], ["Thar", "SUV", 3800], ["Ertiga", "MUV", 2600], ["Innova", "MUV", 3500], ["Traveller", "Van", 5500], ["Fortuner", "Luxury", 7000]];
const FIRST = ["Amit", "Priya", "Rakesh", "Sneha", "Vikram", "Anita", "Suresh", "Pooja", "Rahul", "Kavita", "Deepak", "Smita", "Manoj", "Ritu", "Arjun"];
const LAST = ["Das", "Sahu", "Nayak", "Mohanty", "Rao", "Patra", "Jena", "Behera", "Mishra", "Panda"];
const EXPENSES = [["Salary", 120000], ["Rent", 35000], ["Fuel", 45000], ["Insurance", 18000], ["Marketing", 12000], ["Utilities", 8000]];

async function clean() {
  for (const col of ["companies", "vehicles", "bookings", "customers", "ledger", "maintenance", "financials"]) {
    const snap = await db.collection(col).orderBy(FieldPath.documentId()).startAt("seed-").endAt("seed-\uf8ff").get();
    const w = db.bulkWriter();
    snap.forEach((d) => w.delete(d.ref));
    await w.close();
    console.log(col, "deleted", snap.size);
  }
}

async function seed() {
  const w = db.bulkWriter();
  let total = 0;
  const put = (col, id, data) => { total++; w.set(db.collection(col).doc(id), data); };

  for (let c = 0; c < COMPANIES.length; c++) {
    const own = c === 0 && arg; // first slot goes to your existing company
    const cid = own ? arg : `seed-co-${c}`;
    const commissionPct = int(8, 15);
    if (!own) {
      const plan = pick(["Free", "Basic", "Pro"]);
      put("companies", cid, { companyId: cid, name: COMPANIES[c], adminEmail: `admin${c}@example.com`, phone: `90000000${10 + c}`, gstin: "", address: pick(["Bhubaneswar", "Cuttack", "Puri"]), plan, fee: { Free: 0, Basic: 1999, Pro: 4999 }[plan], commissionPct, status: c === 7 ? "Suspended" : "Active", createdAt: Date.now() - int(60, 720) * 864e5 });
    }
    const id = (x) => `seed-${cid}-${x}`;

    const customers = Array.from({ length: 150 }, (_, i) => {
      const name = `${pick(FIRST)} ${pick(LAST)} ${i + 1}`;
      put("customers", id(`c${i}`), { companyId: cid, name, phone: `9${int(100000000, 999999999)}`, email: `customer${c}.${i}@example.com`, licence: `OD02${int(10000000, 99999999)}`, address: pick(["Bhubaneswar", "Cuttack", "Puri", "Rourkela"]), status: i % 40 === 39 ? "Blacklisted" : "Active", createdAt: Date.now() - int(1, 720) * 864e5 });
      return { id: id(`c${i}`), name };
    });

    const fleet = int(22, 28);
    let b = 0;
    for (let v = 0; v < fleet; v++) {
      const [name, category, rate] = pick(MODELS);
      const vid = id(`v${v}`), plate = `OD${int(2, 33)}${pick(["AB", "CD", "EF"])}${int(1000, 9999)}`;
      put("vehicles", vid, { companyId: cid, name, category, rate, plate, status: v % 14 === 13 ? "Maintenance" : "Available", insuranceExpiry: day(int(-20, 300)), pucExpiry: day(int(-15, 180)) });

      // sequential timeline per vehicle, so bookings never overlap
      for (let from = -730 + int(0, 20); from < 30; ) {
        const len = pick([1, 1, 2, 2, 3, 4, 5, 7, 10]);
        const amount = rate * len, cancelled = rnd() < 0.07;
        const status = cancelled ? "Cancelled" : from + len < 0 ? "Completed" : from <= 0 ? "Active" : "Confirmed";
        const r = rnd();
        const paid = cancelled ? 0 : r < 0.82 ? amount : r < 0.93 ? Math.round(amount / 2) : 0;
        const cu = customers[Math.floor(rnd() * rnd() * customers.length)]; // some repeat more
        put("bookings", id(`b${b++}`), { companyId: cid, vehicleCompanyId: cid, vehicleId: vid, vehicle: name, customerId: cu.id, customer: cu.name, start: day(from), end: day(from + len), amount, total: amount, paid, commission: Math.round(amount * commissionPct / 100), status, createdAt: Date.now() + (from - int(0, 10)) * 864e5 });
        from += len + int(0, 24);
      }
    }

    for (let m = 0; m < 24; m++) {
      const date = day(-m * 30 - int(0, 5));
      EXPENSES.forEach(([category, base]) => put("ledger", id(`e${m}-${category}`), { companyId: cid, kind: "Expense", category, amount: Math.round(base * (0.8 + rnd() * 0.4)), date }));
      ["Driver charges", "Late fees"].forEach((category, k) => put("ledger", id(`i${m}-${k}`), { companyId: cid, kind: "Income", category, amount: int(5000, 30000), date }));
      for (let k = 0; k < 6; k++) {
        const v = int(0, fleet - 1);
        put("maintenance", id(`m${m}-${k}`), { companyId: cid, vehicleId: id(`v${v}`), vehicle: `Vehicle ${v + 1}`, type: pick(["Service", "Tyres", "Repair", "Battery"]), cost: int(1500, 12000), date });
      }
    }

    const fin = db.collection("financials").doc(cid);
    if (!(await fin.get()).exists) put("financials", cid, { companyId: cid, cash: 900000, payables: 150000, principalDue: 400000, longDebt: 2500000, fixed: 9000000, dep: 900000, interest: 280000, tax: 150000 });
  }

  await w.close();
  console.log("Written documents:", total);
}

(arg === "--clean" ? clean() : seed()).catch((e) => { console.error(e); process.exit(1); });