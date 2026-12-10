import { cfg } from "@/lib/firebase";
export async function POST(req: Request) {
  const { idToken, data } = await req.json();
  const v = await fetch(`https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${cfg.apiKey}`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ idToken }) });
  if (!v.ok) return Response.json({ error: "Unauthorized" }, { status: 401 });
  if (!process.env.ANTHROPIC_API_KEY) return Response.json({ error: "Set ANTHROPIC_API_KEY in .env.local to enable AI analysis." });
  const r = await fetch("https://api.anthropic.com/v1/messages", {
    method: "POST", headers: { "x-api-key": process.env.ANTHROPIC_API_KEY, "anthropic-version": "2023-06-01", "content-type": "application/json" },
    body: JSON.stringify({ model: process.env.ANTHROPIC_MODEL || "claude-sonnet-4-6", max_tokens: 1000, messages: [{ role: "user", content: "You are a credit analyst reviewing a car rental company (INR). From these figures write a brief analysis (max 280 words) with headings: Cash flow, Liquidity, Profitability, Leverage & debt service, Bank/investor view, 3 recommended actions. Flag missing/zero inputs instead of guessing.\n" + JSON.stringify(data) }] }),
  });
  const j = await r.json();
  return Response.json({ text: j.content?.[0]?.text, error: j.error?.message });
}
