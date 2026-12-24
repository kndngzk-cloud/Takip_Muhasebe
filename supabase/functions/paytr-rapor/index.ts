// PayTR islem dokumu RAPORU (salt okunur): verilen tarih araligindaki basarili kart islemlerini PayTR'den okur, aylik toplar.
// Programa HICBIR kayit yazmaz (paytr_islemler'e eklenmez; tahsilat eslestirme ekranina eski islem dusmez).
//  POST { token, hesap: "PayTR" | "PayTR 2", bas: "YYYY-MM-DD", bit: "YYYY-MM-DD" }  (en fazla 45 gun; PayTR 3 gunluk parcalarla sorgulanir)
//  PayTR ayni anda birden cok sorguya 429 verir: tek tek cagirin (fonksiyon 429'da bekleyip tekrar dener).
//   -> { aylar: { "2026-01": { satis_adet, satis, iade_adet, iade, kesinti, net } }, parca, hata? }
// Yetki: sistem_ayar.yedek_token (sunucu tarafi). Magaza bilgileri entegrasyonlar.ayar'dan okunur, yanita konmaz.
const URL_ = Deno.env.get("SUPABASE_URL")!;
const KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const H = { apikey: KEY, Authorization: `Bearer ${KEY}`, "Content-Type": "application/json" };
const json = (o: unknown, status = 200) => new Response(JSON.stringify(o), { status, headers: { "Content-Type": "application/json" } });
async function rest(path: string) {
  const r = await fetch(`${URL_}/rest/v1/${path}`, { headers: H });
  const t = await r.text();
  if (!r.ok) throw new Error(`${path.split("?")[0]}: ${r.status} ${t.slice(0, 200)}`);
  return t ? JSON.parse(t) : null;
}
const ekle = (iso: string, n: number) => { const d = new Date(iso + "T12:00:00Z"); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
const sayi = (v: unknown) => { if (typeof v === "number") return v; const s = String(v ?? "").trim(); if (!s) return NaN; return Number(s.includes(",") ? s.replace(/\./g, "").replace(",", ".") : s); };
const tarihIso = (v: unknown) => {
  const s = String(v ?? "").trim();
  let m = /^(\d{2})[./-](\d{2})[./-](\d{4})/.exec(s); if (m) return `${m[3]}-${m[2]}-${m[1]}`;
  m = /^(\d{4})-(\d{2})-(\d{2})/.exec(s); if (m) return `${m[1]}-${m[2]}-${m[3]}`;
  return null;
};
const topla = (o: unknown, out: Record<string, unknown>[]) => {
  if (!o || typeof o !== "object") return;
  if (Array.isArray(o)) { o.forEach((x) => topla(x, out)); return; }
  const r = o as Record<string, unknown>;
  if ("islem_tipi" in r && ("islem_tutari" in r || "net_tutar" in r)) { out.push(r); return; }
  Object.values(r).forEach((v) => topla(v, out));
};

Deno.serve(async (req) => {
  try {
    const b = await req.json().catch(() => ({}));
    const [s] = await rest("sistem_ayar?select=deger&anahtar=eq.yedek_token");
    if (!s?.deger || b.token !== s.deger) return json({ hata: "Yetkisiz" }, 401);
    const hesap = b.hesap === "PayTR 2" ? "PayTR 2" : "PayTR";
    const re = /^\d{4}-\d{2}-\d{2}$/;
    if (!re.test(b.bas) || !re.test(b.bit) || b.bas > b.bit) return json({ hata: "bas / bit YYYY-MM-DD olmali" }, 400);
    if ((Date.parse(b.bit) - Date.parse(b.bas)) / 86400000 > 45) return json({ hata: "En fazla 45 gun" }, 400);
    const [e] = await rest(`entegrasyonlar?select=ayar&platform=eq.${encodeURIComponent(hesap)}`);
    const a = (e?.ayar || {}) as Record<string, string>;
    if (!a.merchant_id || !a.merchant_key || !a.merchant_salt) return json({ hata: `${hesap} magaza bilgileri eksik` }, 400);
    const tokenAl = async (msg: string) => {
      const k = await crypto.subtle.importKey("raw", new TextEncoder().encode(a.merchant_key), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
      return btoa(String.fromCharCode(...new Uint8Array(await crypto.subtle.sign("HMAC", k, new TextEncoder().encode(msg)))));
    };
    const aylar: Record<string, Record<string, number>> = {};
    let parca = 0;
    for (let bas = b.bas; bas <= b.bit; bas = ekle(bas, 3)) {
      const son = ekle(bas, 2) > b.bit ? b.bit : ekle(bas, 2);
      const sd = `${bas} 00:00:00`, ed = `${son} 23:59:59`;
      if (parca++) await new Promise((ok) => setTimeout(ok, 2500)); // PayTR art arda hizli istekleri engelliyor
      const alanlar = { merchant_id: a.merchant_id, start_date: sd, end_date: ed, paytr_token: await tokenAl(a.merchant_id + sd + ed + a.merchant_salt) };
      // PayTR hiz siniri (HTTP 429): bekleyip tekrar dene (en fazla 4 kez, 15 / 30 / 45 / 60 sn)
      let r!: Response, t = "";
      for (let d = 0; d < 5; d++) {
        r = await fetch("https://www.paytr.com/rapor/islem-dokumu", { method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded" }, body: new URLSearchParams(alanlar) });
        t = await r.text();
        if (r.status !== 429 || d === 4) break;
        await new Promise((ok) => setTimeout(ok, 15000 * (d + 1)));
      }
      if (!t.trim().startsWith("{")) {
        const fd = new FormData(); Object.entries(alanlar).forEach(([k, v]) => fd.append(k, v));
        r = await fetch("https://www.paytr.com/rapor/islem-dokumu", { method: "POST", body: fd });
        t = await r.text();
      }
      let j: Record<string, unknown>;
      try { j = JSON.parse(t); } catch { return json({ hata: `PayTR yaniti okunamadi (${sd}): HTTP ${r.status}`, aylar, parca }); }
      if (j.status === "error") {
        const m = `${j.err_no || ""} ${j.err_msg || ""}`.trim();
        if (/bulunamad|kayit yok|no record/i.test(m)) continue; // o aralikta islem yok
        return json({ hata: `PayTR (${sd}): ${m}`, aylar, parca });
      }
      const liste: Record<string, unknown>[] = [];
      if (j.status === "success") topla(j, liste);
      for (const x of liste) {
        const tarih = tarihIso(x.islem_tarihi); if (!tarih) continue;
        const ay = tarih.slice(0, 7);
        const m = (aylar[ay] ||= { satis_adet: 0, satis: 0, iade_adet: 0, iade: 0, kesinti: 0, net: 0 });
        const tutar = Math.abs(sayi(x.islem_tutari)) || 0;
        const kes = Math.abs(sayi(x.kesinti_tutari)) || 0, net = Math.abs(sayi(x.net_tutar)) || 0;
        if (String(x.islem_tipi).toUpperCase() === "I") { m.iade_adet++; m.iade += tutar; m.net -= net; }
        else { m.satis_adet++; m.satis += tutar; m.kesinti += kes; m.net += net; }
      }
    }
    for (const m of Object.values(aylar)) for (const k of Object.keys(m)) m[k] = Math.round(m[k] * 100) / 100;
    return json({ hesap, aylar, parca });
  } catch (err) {
    return json({ hata: err instanceof Error ? err.message : String(err) }, 500);
  }
});
