// Hatirlatma bildirimindeki butonlar (Tamamla / 10 dk ertele). Giris gerektirmez; bildirime konan notun kendi anahtari (islem_token) ile dogrulanir.
//  POST {id, token, islem: "tamam" | "ertele", dk?}
const URL_ = Deno.env.get("SUPABASE_URL")!;
const KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const H = { apikey: KEY, Authorization: `Bearer ${KEY}`, "Content-Type": "application/json" };
const CORS = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type", "Access-Control-Allow-Methods": "POST, OPTIONS" };
const json = (o: unknown, status = 200) => new Response(JSON.stringify(o), { status, headers: { ...CORS, "Content-Type": "application/json" } });
async function rest(p: string, init: RequestInit = {}) { const r = await fetch(`${URL_}/rest/v1/${p}`, { ...init, headers: { ...H, ...(init.headers || {}) } }); const t = await r.text(); if (!r.ok) throw new Error(`${r.status} ${t.slice(0, 200)}`); return t ? JSON.parse(t) : null; }
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// tekrarlayan hatirlatmanin simdiden sonraki ilk zamani (Istanbul saatine gore gun / ay ilerletir)
function sonraki(iso: string, tekrar: string): string {
  const TZ = 3 * 3600e3; // Turkiye UTC+3 (yaz saati yok)
  const d = new Date(new Date(iso).getTime() + TZ); const simdi = Date.now() + TZ;
  const ilerle = () => {
    if (tekrar === "gun") d.setUTCDate(d.getUTCDate() + 1);
    else if (tekrar === "hafta_ici") { do d.setUTCDate(d.getUTCDate() + 1); while (d.getUTCDay() === 0 || d.getUTCDay() === 6); }
    else if (tekrar === "hafta") d.setUTCDate(d.getUTCDate() + 7);
    else if (tekrar === "ay") { const g = d.getUTCDate(); d.setUTCDate(1); d.setUTCMonth(d.getUTCMonth() + 1); d.setUTCDate(Math.min(g, new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0)).getUTCDate())); }
    else if (tekrar === "yil") d.setUTCFullYear(d.getUTCFullYear() + 1);
    else d.setUTCDate(d.getUTCDate() + 1);
  };
  let i = 0; do { ilerle(); i++; } while (d.getTime() <= simdi && i < 1000);
  return new Date(d.getTime() - TZ).toISOString();
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  if (req.method !== "POST") return json({ hata: "Geçersiz istek" }, 405);
  try {
    const b = await req.json().catch(() => ({}));
    const id = Math.round(Number(b.id));
    if (!(id > 0) || typeof b.token !== "string" || !UUID.test(b.token)) return json({ hata: "Geçersiz istek" }, 400);
    const [x] = await rest(`ajanda?select=id,hatirlat,tekrar,tamam,liste&id=eq.${id}&islem_token=eq.${b.token}`);
    if (!x) return json({ hata: "Not bulunamadı" }, 404);
    const simdi = new Date().toISOString();
    let deg: Record<string, unknown>;
    if (b.islem === "tamam") {
      if (x.tamam) return json({ ok: true, durum: "zaten tamam" });
      deg = x.tekrar && x.hatirlat
        ? { hatirlat: sonraki(x.hatirlat, x.tekrar), bildirildi: null, liste: (x.liste || []).map((i: Record<string, unknown>) => ({ ...i, ok: false })) }
        : { tamam: true, tamam_zaman: simdi };
    } else if (b.islem === "ertele") {
      const dk = Math.min(1440, Math.max(5, Math.round(Number(b.dk) || 10)));
      deg = { hatirlat: new Date(Date.now() + dk * 60e3).toISOString(), bildirildi: null };
    } else return json({ hata: "Geçersiz işlem" }, 400);
    await rest(`ajanda?id=eq.${id}`, { method: "PATCH", body: JSON.stringify({ ...deg, guncelleme: simdi }) });
    return json({ ok: true, ...deg });
  } catch (e) {
    console.error(e);
    return json({ hata: "Bir hata oluştu" }, 500);
  }
});
