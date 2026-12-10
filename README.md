# RentOps — Car Rental ERP (Next.js 16 + Firebase, TailAdmin UI)
1. `cp .env.example .env.local` → set NEXT_PUBLIC_SUPER_ADMIN_EMAIL (+ ANTHROPIC_API_KEY for AI analysis).
2. Firebase console: enable Email/Password auth + Firestore; paste `firestore.rules` (replace CHANGE_ME@example.com with the owner email).
3. `npm install` then `npm run dev` → open http://localhost:3000 → "Register platform owner account" with the owner email.
4. Companies → add CIV Rent Car Co etc. Each gets its own login and dashboard.
