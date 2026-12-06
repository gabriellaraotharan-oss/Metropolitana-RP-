const crypto = require("crypto");
const hits = new Map();
const T = {
  news:    { a: 1, c: 0xe7b84b, t: "📰 Nova reportagem", w: "main" },
  penalty: { a: 1, c: 0xe0675c, t: "⚖️ Nova penalidade", w: "main" },
  wanted:  { a: 1, c: 0xe0675c, t: "🚨 Novo procurado", w: "main" },
  event:   { a: 1, c: 0x5865f2, t: "📅 Novo evento", w: "main" },
  cand:    { a: 0, c: 0x6fcf97, t: "📝 Nova candidatura", w: "staff" },
  chat:    { a: 0, c: 0xe7b84b, t: "💬 Mensagem no atendimento", w: "staff" }
};
const cut = (v, n) => String(v == null ? "" : v).slice(0, n);
const same = (a, b) => {
  const x = Buffer.from(String(a)), y = Buffer.from(String(b));
  return x.length === y.length && crypto.timingSafeEqual(x, y);
};

module.exports = async (req, res) => {
  res.setHeader("Cache-Control", "no-store");
  const KEY = process.env.ADMIN_KEY;
  const MAIN = process.env.DISCORD_WEBHOOK_URL;
  const STAFF = process.env.DISCORD_WEBHOOK_STAFF || MAIN;

  if (req.method === "GET") return res.status(200).json({ ok: true, webhook: !!MAIN });
  if (req.method !== "POST") return res.status(405).json({ ok: false });

  try {
    const o = req.headers.origin;
    if (o && new URL(o).host !== req.headers.host) return res.status(403).json({ ok: false });
  } catch (e) { return res.status(403).json({ ok: false }); }

  const b = req.body || {};
  if (b.type === "auth") {
    return KEY && same(b.key || "", KEY) ? res.status(200).json({ ok: true }) : res.status(401).json({ ok: false });
  }

  const t = T[b.type];
  if (!t) return res.status(400).json({ ok: false });

  const admin = !!KEY && same(req.headers["x-admin-key"] || "", KEY);
  if (t.a && !admin) return res.status(401).json({ ok: false });

  if (!t.a) {
    const ip = cut(req.headers["x-forwarded-for"], 60).split(",")[0];
    const now = Date.now();
    if (hits.size > 500) hits.clear();
    const l = (hits.get(ip) || []).filter(x => now - x < 60000);
    if (l.length >= 4) return res.status(429).json({ ok: false });
    l.push(now); hits.set(ip, l);
  }

  const url = t.w === "staff" ? STAFF : MAIN;
  if (!url) return res.status(500).json({ ok: false });

  const d = b.data && typeof b.data === "object" ? b.data : {};
  const fields = Object.keys(d).slice(0, 6).map(k => ({ name: cut(k, 40) || "-", value: cut(d[k], 400) || "-" }));
  const r = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      allowed_mentions: { parse: [] },
      embeds: [{ title: t.t, color: t.c, fields, footer: { text: "Metropolitana RP" }, timestamp: new Date().toISOString() }]
    })
  });
  return res.status(r.ok ? 200 : 502).json({ ok: r.ok });
};
