// Templateku by Nexora - API (Netlify Function + Netlify Blobs sebagai database gratis)
import { getStore } from "@netlify/blobs";
import crypto from "node:crypto";

const SECRET = process.env.AUTH_SECRET || "ganti-AUTH_SECRET-di-netlify";
const db = () => getStore({ name: "templateku", consistency: "strong" });
const imgs = () => getStore({ name: "templateku-img", consistency: "strong" });
const MAX_FILE = 8 * 1024 * 1024; // batas aman webhook Discord
const MAX_IMG = 1.5 * 1024 * 1024;
const FORMATS = ["Illustrator", "Photoshop", "Canva", "CorelDRAW"];

const DEF = {
  users: [], templates: [], orders: [], withdrawals: [], reports: [],
  ads: [{ id: "a1", name: "Nexora Store", url: "https://nexorastore.netlify.app", on: true }],
  settings: {
    fee: 2500, minWithdraw: 50000, email: "support@nexora.id", wa: "6281200000000",
    discord: "https://discord.gg/nexora", address: "Alamat Nexora, Jl. Contoh No. 1, Depok, Jawa Barat",
  },
};
const load = async (k) => (await db().get(k, { type: "json" })) ?? structuredClone(DEF[k]);
const save = (k, v) => db().setJSON(k, v);

const J = (d, s = 200) => new Response(JSON.stringify(d), { status: s, headers: { "content-type": "application/json" } });
const E = (m, s = 400) => J({ error: m }, s);
const uid = () => crypto.randomBytes(4).toString("hex");
const str = (v, n = 200) => String(v ?? "").trim().slice(0, n);
const num = (v) => Math.max(0, Math.floor(Number(v) || 0));

// ---------- auth ----------
const hash = (pw, salt = crypto.randomBytes(8).toString("hex")) => salt + ":" + crypto.scryptSync(pw, salt, 32).toString("hex");
const safeEq = (a, b) => { const x = Buffer.from(String(a)), y = Buffer.from(String(b)); return x.length === y.length && crypto.timingSafeEqual(x, y); };
const check = (pw, h) => safeEq(hash(pw, h.split(":")[0]), h);
const mac = (b) => crypto.createHmac("sha256", SECRET).update(b).digest("base64url");
const sign = (o) => { const b = Buffer.from(JSON.stringify({ ...o, exp: Date.now() + 7 * 864e5 })).toString("base64url"); return b + "." + mac(b); };
const verify = (t) => {
  try { const [b, s] = t.split("."); if (!safeEq(s, mac(b))) return null; const o = JSON.parse(Buffer.from(b, "base64url")); return o.exp > Date.now() ? o : null; }
  catch { return null; }
};

// ---------- discord ----------
async function hook(kind, content, file) {
  const url = kind === "files" ? process.env.DISCORD_WEBHOOK_FILES : process.env.DISCORD_WEBHOOK_ORDERS || process.env.DISCORD_WEBHOOK_FILES;
  if (!url) { if (kind === "files") throw new Error("DISCORD_WEBHOOK_FILES belum diatur"); return null; }
  const fd = new FormData();
  fd.append("payload_json", JSON.stringify({ content: content.slice(0, 1900), allowed_mentions: { parse: [] } }));
  if (file) fd.append("files[0]", file, file.name);
  const r = await fetch(url + "?wait=true", { method: "POST", body: fd });
  if (!r.ok) throw new Error("Discord menolak (" + r.status + ")");
  return (await r.json()).id;
}
const notify = (c) => hook("orders", c).catch(() => null);

// ---------- helpers ----------
const live = (t, us) => { const c = us.find((x) => x.id === t.cid); return t.status === "aktif" && c && c.status === "aktif"; };
const pubT = (t, us) => ({
  id: t.id, name: t.name, format: t.format, category: t.category, desc: t.desc, price: t.price,
  free: t.price === 0 ? t.freeUrl : undefined, cid: t.cid, creator: us.find((x) => x.id === t.cid)?.name,
  downloads: t.sales || 0, likes: t.likes || 0, cover: t.cover ? "/api/img/" + t.cover : null,
});
const revenue = (id, T, O) => {
  const a = Array(6).fill(0), n = new Date();
  for (const o of O) {
    if (o.status !== "terkonfirmasi") continue;
    const t = T.find((x) => x.id === o.tid); if (!t || t.cid !== id) continue;
    const d = new Date(o.confirmedAt), k = (n.getFullYear() - d.getFullYear()) * 12 + n.getMonth() - d.getMonth();
    if (k >= 0 && k < 6) a[5 - k] += o.price;
  }
  return a;
};
const safeUser = (u, T, O) => ({
  id: u.id, name: u.name, email: u.email, portfolio: u.portfolio, status: u.status, warnings: u.warnings || 0,
  balance: u.balance || 0, createdAt: u.createdAt, rev: revenue(u.id, T, O),
});

// ---------- router ----------
export default async (req) => {
  const p = new URL(req.url).pathname.replace(/^\/api/, "") || "/", m = req.method;
  try { return await route(req, p, m); } catch (e) { console.error(e); return E(e.message || "Server error", 500); }
};
export const config = { path: "/api/*" };

async function route(req, p, m) {
  const body = () => req.json().catch(() => ({}));
  let r;

  // ===== publik =====
  if (m === "GET" && p === "/bootstrap") {
    const [T, us, settings, ads] = await Promise.all([load("templates"), load("users"), load("settings"), load("ads")]);
    return J({ templates: T.filter((t) => live(t, us)).map((t) => pubT(t, us)), settings, ads: ads.filter((a) => a.on) });
  }
  if (m === "GET" && (r = p.match(/^\/img\/(\w+)$/))) {
    const x = await imgs().getWithMetadata(r[1], { type: "arrayBuffer" });
    if (!x) return E("Tidak ada", 404);
    return new Response(x.data, { headers: { "content-type": x.metadata?.type || "image/png", "cache-control": "public,max-age=86400" } });
  }
  if (m === "POST" && (r = p.match(/^\/like\/(\w+)$/))) {
    const T = await load("templates"), t = T.find((x) => x.id === r[1]); if (!t) return E("Template tidak ada", 404);
    t.likes = (t.likes || 0) + 1; await save("templates", T); return J({ likes: t.likes });
  }
  if (m === "POST" && p === "/reports") {
    const b = await body(), [T, us, R] = await Promise.all([load("templates"), load("users"), load("reports")]);
    const t = T.find((x) => x.id === b.tid); if (!t) return E("Template tidak ada", 404);
    R.unshift({ id: "RP-" + uid(), tid: t.id, cid: t.cid, by: str(b.by, 60) || "Pembeli", reason: str(b.reason, 100), detail: str(b.detail, 500), status: "baru", at: Date.now() });
    await save("reports", R);
    notify(`⚑ Report baru: **${t.name}** (kreator ${us.find((x) => x.id === t.cid)?.name}) - ${str(b.reason, 100)}`);
    return J({ ok: true });
  }
  if (m === "POST" && p === "/orders") {
    const b = await body(), [T, us, O, S] = await Promise.all([load("templates"), load("users"), load("orders"), load("settings")]);
    const t = T.find((x) => x.id === b.tid);
    if (!t || !live(t, us) || t.price <= 0) return E("Template tidak tersedia");
    const name = str(b.name, 80), email = str(b.email, 120);
    if (!name || !/^\S+@\S+\.\S+$/.test(email)) return E("Nama dan email wajib valid");
    const channel = b.channel === "WhatsApp" ? "WhatsApp" : "Discord";
    const o = { id: "TK-" + (1043 + O.length), tid: t.id, name, email, channel, price: t.price, status: "menunggu", at: Date.now() };
    O.unshift(o); await save("orders", O);
    notify(`🛒 Pesanan **${o.id}** - ${t.name} (Rp${t.price.toLocaleString("id-ID")}) dari ${name} <${email}> via ${channel}`);
    return J({ order: o, links: { discord: S.discord, wa: "https://wa.me/" + String(S.wa).replace(/\D/g, "") + "?text=" + encodeURIComponent("Halo, saya mau bayar pesanan " + o.id) } });
  }
  if (m === "POST" && p === "/auth/register") {
    const b = await body(), us = await load("users");
    const email = str(b.email, 120).toLowerCase(), name = str(b.name, 60);
    if (!name || !/^\S+@\S+\.\S+$/.test(email) || str(b.password, 100).length < 6) return E("Isi nama, email valid, dan password minimal 6 karakter");
    if (us.some((x) => x.email === email)) return E("Email sudah terdaftar");
    us.push({ id: uid(), name, email, portfolio: str(b.portfolio, 200), pw: hash(String(b.password)), status: "menunggu", warnings: 0, balance: 0, createdAt: Date.now() });
    await save("users", us);
    notify(`🆕 Pendaftar kreator: **${name}** <${email}> - ${str(b.portfolio, 200)}`);
    return J({ ok: true });
  }
  if (m === "POST" && p === "/auth/login") {
    const b = await body(), email = str(b.email, 120).toLowerCase(), pw = String(b.password || "");
    if (process.env.ADMIN_EMAIL && safeEq(email, process.env.ADMIN_EMAIL.toLowerCase()) && safeEq(pw, process.env.ADMIN_PASSWORD || "")) return J({ token: sign({ role: "admin" }), role: "admin" });
    const u = (await load("users")).find((x) => x.email === email);
    if (!u || !check(pw, u.pw)) return E("Email atau password salah", 401);
    if (u.status === "banned") return E("Akun diblokir pengelola", 403);
    return J({ token: sign({ role: "creator", id: u.id }), role: "creator" });
  }

  // ===== kreator =====
  const au = verify((req.headers.get("authorization") || "").slice(7));
  if (p.startsWith("/me")) {
    if (au?.role !== "creator") return E("Sesi habis, silakan login", 401);
    const us = await load("users"), u = us.find((x) => x.id === au.id);
    if (!u || u.status === "banned") return E("Sesi habis, silakan login", 401);

    if (m === "GET" && p === "/me") {
      const [T, O, W, S] = await Promise.all([load("templates"), load("orders"), load("withdrawals"), load("settings")]);
      const mine = T.filter((t) => t.cid === u.id);
      const myO = O.filter((o) => mine.some((t) => t.id === o.tid)).map((o) => ({ ...o, tname: mine.find((t) => t.id === o.tid).name }));
      return J({ user: safeUser(u, T, O), templates: mine.map((t) => ({ ...pubT(t, us), status: t.status, discord: !!t.msg })), orders: myO.slice(0, 50), withdrawals: W.filter((w) => w.uid === u.id), fee: S.fee, minWithdraw: S.minWithdraw });
    }
    if (m === "POST" && p === "/me/templates") {
      if (u.status !== "aktif") return E("Akun belum aktif (menunggu persetujuan atau dibekukan)", 403);
      const f = await req.formData();
      const name = str(f.get("name"), 80), format = str(f.get("format"), 20), category = str(f.get("category"), 40), desc = str(f.get("desc"), 800), price = num(f.get("price"));
      if (!name || !FORMATS.includes(format) || !desc) return E("Lengkapi nama, format, dan deskripsi");
      const id = uid(), t = { id, cid: u.id, name, format, category, desc, price, status: "menunggu", sales: 0, likes: 0, createdAt: Date.now() };
      const file = f.get("file");
      if (price > 0) {
        if (!file || !file.size) return E("File template wajib untuk template berbayar");
        if (file.size > MAX_FILE) return E("File maksimal 8 MB. Untuk file besar gunakan tautan Drive lalu hubungi pengelola");
        t.msg = await hook("files", `📦 **Template baru** ${id}\n${name} · ${format} · Rp${price.toLocaleString("id-ID")}\nKreator: ${u.name} (${u.id})`, file);
      } else {
        t.freeUrl = str(f.get("freeUrl"), 300);
        if (!/^https?:\/\//.test(t.freeUrl)) return E("Template gratis wajib berisi tautan (Canva/Drive) berawalan https://");
        notify(`🆓 Template gratis baru ${id}: ${name} oleh ${u.name}`);
      }
      const im = f.get("image");
      if (im && im.size) {
        if (!["image/png", "image/jpeg", "image/webp"].includes(im.type) || im.size > MAX_IMG) return E("Gambar sampul PNG/JPG/WebP maksimal 1,5 MB");
        const iid = uid() + uid(); await imgs().set(iid, await im.arrayBuffer(), { metadata: { type: im.type } }); t.cover = iid;
      }
      const T = await load("templates"); T.push(t); await save("templates", T);
      return J({ ok: true, id });
    }
    if (m === "POST" && p === "/me/withdraw") {
      if (u.status !== "aktif") return E("Akun belum aktif", 403);
      const b = await body(), S = await load("settings"), amount = num(b.amount), account = str(b.account, 120);
      if (!account) return E("Isi rekening tujuan");
      if (amount < S.minWithdraw || amount <= S.fee) return E("Minimal penarikan Rp" + S.minWithdraw.toLocaleString("id-ID"));
      if (amount > u.balance) return E("Saldo tidak cukup");
      u.balance -= amount; await save("users", us);
      const W = await load("withdrawals"), w = { id: "TR-" + (31 + W.length), uid: u.id, amount, fee: S.fee, account, status: "diproses", at: Date.now(), deadline: Date.now() + 864e5 };
      W.unshift(w); await save("withdrawals", W);
      notify(`💸 Penarikan **${w.id}** ${u.name}: Rp${amount.toLocaleString("id-ID")} (transfer Rp${(amount - S.fee).toLocaleString("id-ID")}) ke ${account}`);
      return J({ ok: true, withdrawal: w });
    }
    return E("Tidak ditemukan", 404);
  }

  // ===== pengelola =====
  if (p.startsWith("/admin")) {
    if (au?.role !== "admin") return E("Sesi habis, silakan login", 401);
    if (m === "GET" && p === "/admin/all") {
      const [us, T, O, W, R, S, ads] = await Promise.all(["users", "templates", "orders", "withdrawals", "reports", "settings", "ads"].map(load));
      return J({ users: us.map((u) => safeUser(u, T, O)), templates: T.map((t) => ({ ...pubT(t, us), status: t.status, discord: !!t.msg })), orders: O, withdrawals: W, reports: R, settings: S, ads });
    }
    if (m === "POST" && (r = p.match(/^\/admin\/creators\/(\w+)\/(approve|warn|freeze|ban|unban)$/))) {
      const us = await load("users"), u = us.find((x) => x.id === r[1]); if (!u) return E("Tidak ada", 404);
      if (r[2] === "warn") u.warnings = (u.warnings || 0) + 1;
      else u.status = { approve: "aktif", freeze: "dibekukan", ban: "banned", unban: "aktif" }[r[2]];
      await save("users", us); return J({ ok: true });
    }
    if (m === "POST" && (r = p.match(/^\/admin\/templates\/(\w+)\/(approve|hide|delete)$/))) {
      let T = await load("templates"); const t = T.find((x) => x.id === r[1]); if (!t) return E("Tidak ada", 404);
      if (r[2] === "delete") T = T.filter((x) => x !== t); else t.status = r[2] === "approve" ? "aktif" : "disembunyikan";
      await save("templates", T); return J({ ok: true });
    }
    if (m === "POST" && (r = p.match(/^\/admin\/orders\/([\w-]+)\/confirm$/))) {
      const [O, T, us] = await Promise.all([load("orders"), load("templates"), load("users")]);
      const o = O.find((x) => x.id === r[1]); if (!o || o.status !== "menunggu") return E("Pesanan tidak bisa dikonfirmasi");
      const t = T.find((x) => x.id === o.tid), c = t && us.find((x) => x.id === t.cid);
      o.status = "terkonfirmasi"; o.confirmedAt = Date.now();
      if (t) t.sales = (t.sales || 0) + 1; if (c) c.balance = (c.balance || 0) + o.price;
      await Promise.all([save("orders", O), save("templates", T), save("users", us)]); return J({ ok: true });
    }
    if (m === "POST" && (r = p.match(/^\/admin\/orders\/([\w-]+)\/cancel$/))) {
      const O = await load("orders"), o = O.find((x) => x.id === r[1]); if (!o || o.status !== "menunggu") return E("Tidak bisa dibatalkan");
      o.status = "dibatalkan"; await save("orders", O); return J({ ok: true });
    }
    if (m === "POST" && (r = p.match(/^\/admin\/withdrawals\/([\w-]+)\/(done|reject)$/))) {
      const [W, us] = await Promise.all([load("withdrawals"), load("users")]);
      const w = W.find((x) => x.id === r[1]); if (!w || w.status !== "diproses") return E("Tidak bisa diproses");
      if (r[2] === "done") { w.status = "selesai"; w.doneAt = Date.now(); }
      else { w.status = "ditolak"; const c = us.find((x) => x.id === w.uid); if (c) c.balance += w.amount; }
      await Promise.all([save("withdrawals", W), save("users", us)]); return J({ ok: true });
    }
    if (m === "POST" && (r = p.match(/^\/admin\/reports\/([\w-]+)\/(resolve|dismiss)$/))) {
      const R = await load("reports"), x = R.find((y) => y.id === r[1]); if (!x) return E("Tidak ada", 404);
      x.status = r[2] === "resolve" ? "ditindak" : "ditolak"; await save("reports", R); return J({ ok: true });
    }
    if (m === "POST" && p === "/admin/settings") {
      const b = await body(), S = await load("settings");
      Object.assign(S, { fee: num(b.fee), minWithdraw: num(b.minWithdraw), email: str(b.email, 120), wa: str(b.wa, 30), discord: str(b.discord, 200), address: str(b.address, 300) });
      await save("settings", S); return J({ ok: true });
    }
    if (m === "POST" && p === "/admin/ads") {
      const b = await body(), ads = await load("ads");
      if (b.del) await save("ads", ads.filter((a) => a.id !== b.del));
      else if (b.toggle) { const a = ads.find((x) => x.id === b.toggle); if (a) a.on = !a.on; await save("ads", ads); }
      else { if (!/^https?:\/\//.test(str(b.url))) return E("URL harus diawali https://"); ads.push({ id: uid(), name: str(b.name, 60), url: str(b.url, 200), on: true }); await save("ads", ads); }
      return J({ ok: true });
    }
    return E("Tidak ditemukan", 404);
  }
  return E("Tidak ditemukan", 404);
}
