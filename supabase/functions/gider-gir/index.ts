// GİZEM EV PLANLAMA PROGRAMI (harcama.html) ve kisiye ozel giris linki (gider.html#token) — herkese acik, token ile dogrular.
//  POST {islem:"giris", kullanici, sifre}        -> { t } (gider programi girisi; t cihazda saklanir)
//  POST {islem:"bilgi", t}                       -> { ad, firma, kategoriler, son: [...] } (sadece bu linkle girilenler)
//  POST {islem:"ekle", t, tarih, tutar, kategori, aciklama, faturali, odeme_sekli}
//  POST {islem:"sil", t, id}                     -> bu linkle son 24 saatte girilmis kaydi siler (yanlis giris icin)
//  POST {islem:"ihtiyac_liste" | "ihtiyac_ekle" {liste, metin, aciklama} | "ihtiyac_isaretle" {id, tamam} | "ihtiyac_sil" {id}, t}
//       -> Ev ihtiyaclari (Yapılacak / Mutfak / Ev): ortak listeler, ev programi kullanicilari ve yonetici birlikte kullanir
//  POST {islem:"ihtiyac_liste_ekle" {ad} | "ihtiyac_liste_sil" {ad}, t} -> kullanicinin kendi adlandirdigi ek listeler (ev_ihtiyac_listeleri)
//  POST {islem:"ihtiyac_gorsel_ekle" {id, veri(base64), tur, ad} | "ihtiyac_gorsel_sil" {id, yol}, t} -> maddeye gorsel (ev-gorsel kovasi, 15 MB, madde basina 6)
//       ihtiyac_ekle yeni maddenin id'sini de doner; liste cevabinda her gorselin 1 saatlik imzali adresi (url) gelir
// Kisi kasa, cari ya da baska veri goremez. Link icin kasa secildiyse gider o kasadan duser.
const URL_ = Deno.env.get("SUPABASE_URL")!;
const KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const H = { apikey: KEY, Authorization: `Bearer ${KEY}`, "Content-Type": "application/json" };
const CORS = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type", "Access-Control-Allow-Methods": "POST, OPTIONS" };
const json = (o: unknown, status = 200) => new Response(JSON.stringify(o), { status, headers: { ...CORS, "Content-Type": "application/json" } });
async function rest(path: string, init: RequestInit = {}) {
  const r = await fetch(`${URL_}/rest/v1/${path}`, { ...init, headers: { ...H, ...(init.headers || {}) } });
  const t = await r.text();
  if (!r.ok) throw new Error(`${path.split("?")[0]}: ${r.status} ${t.slice(0, 200)}`);
  return t ? JSON.parse(t) : null;
}
// GİZEM EV PLANLAMA PROGRAMI: ev harcamasi kategorileri
const KAT = ["Market / gıda", "Fatura (elektrik, su, doğalgaz)", "İnternet / telefon", "Kira / aidat", "Ulaşım / yakıt", "Sağlık", "Eğitim", "Giyim", "Ev eşyası / temizlik", "Dışarıda yemek / eğlence", "Çocuk", "Diğer"];
const planKat = (k: string) => (k === "Kira / aidat" ? "Kira" : ["Fatura (elektrik, su, doğalgaz)", "İnternet / telefon"].includes(k) ? "Fatura / abonelik" : "Diğer");
const OS = ["Nakit", "Kredi kartı", "Havale / EFT", "Diğer"];
const bugun = () => new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Istanbul", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());
// ev ihtiyaclari gorselleri: ozel kova, sadece bu fonksiyon yukler / siler
const KOVA = "ev-gorsel";
async function depo(method: string, yol: string, body?: BodyInit, headers: Record<string, string> = {}) {
  const r = await fetch(`${URL_}/storage/v1/${yol}`, { method, headers: { apikey: KEY, Authorization: `Bearer ${KEY}`, ...headers }, body });
  const t = await r.text();
  if (!r.ok) throw new Error(`depo ${r.status} ${t.slice(0, 200)}`);
  return t ? JSON.parse(t) : null;
}
const UZANTI: Record<string, string> = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp", "image/gif": "gif", "image/heic": "heic", "image/heif": "heif", "image/avif": "avif", "image/bmp": "bmp", "image/tiff": "tif", "image/svg+xml": "svg" };
async function imzala(liste: Record<string, any>[]) {
  const yollar = liste.flatMap((x) => (Array.isArray(x.gorseller) ? x.gorseller : []).map((g: { yol: string }) => g.yol)).filter(Boolean);
  if (!yollar.length) return liste;
  const r = await depo("POST", `object/sign/${KOVA}`, JSON.stringify({ expiresIn: 3600, paths: yollar }), { "Content-Type": "application/json" }).catch(() => []);
  const m: Record<string, string> = {};
  (r || []).forEach((x: { path: string; signedURL: string }) => { if (x.signedURL) m[x.path] = `${URL_}/storage/v1${x.signedURL}`; });
  return liste.map((x) => ({ ...x, gorseller: (x.gorseller || []).map((g: Record<string, unknown>) => ({ ...g, url: m[g.yol as string] || "" })) }));
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  if (req.method !== "POST") return json({ hata: "Geçersiz istek" }, 405);
  try {
    const b = await req.json().catch(() => ({}));
    if (b.islem === "giris") {
      const k = String(b.kullanici || "").trim(), s = String(b.sifre || "");
      if (!k || !s) return json({ hata: "Kullanıcı adı ve şifreyi girin." }, 400);
      const t = await rest("rpc/gider_giris", { method: "POST", body: JSON.stringify({ p_kullanici: k, p_sifre: s }) });
      if (!t) { await new Promise((r) => setTimeout(r, 1200)); return json({ hata: "Kullanıcı adı ya da şifre hatalı." }, 401); }
      return json({ t });
    }
    if (typeof b.t !== "string" || !/^[a-f0-9]{32}$/.test(b.t)) return json({ hata: "Oturum bulunamadı. Tekrar giriş yapın." }, 404);
    const [l] = await rest(`gider_linkleri?select=*&token=eq.${b.t}`);
    if (!l) return json({ hata: "Oturumunuz sona erdi (şifre değişmiş olabilir). Tekrar giriş yapın." }, 404);
    if (!l.aktif) return json({ hata: "Hesabınız kapatılmış. Yöneticinizle iletişime geçin." }, 410);

    if (b.islem === "bilgi") {
      const [ay] = await rest("ayarlar?select=firma_adi&id=eq.1").catch(() => [null]);
      const son = await rest(`odeme_plani?select=id,odeme_tarihi,tutar,gider_kategori,aciklama,faturali,odeme_sekli,olusturma&gider_link_id=eq.${l.id}&order=olusturma.desc&limit=200`);
      const sinir = Date.now() - 24 * 3600e3;
      return json({ ad: l.ad, kasa: !!l.kasa_id, firma: (ay?.firma_adi || "").trim(), kategoriler: KAT, odeme_sekilleri: OS,
        son: son.map((x: Record<string, any>) => ({ id: x.id, tarih: x.odeme_tarihi, tutar: Number(x.tutar), kategori: x.gider_kategori, aciklama: x.aciklama || "", faturali: !!x.faturali, odeme_sekli: x.odeme_sekli, silinebilir: new Date(x.olusturma).getTime() > sinir })) });
    }

    if (b.islem === "ekle") {
      const tutar = Math.round(Number(b.tutar) * 100) / 100;
      if (!isFinite(tutar) || tutar <= 0) return json({ hata: "Tutarı girin." }, 400);
      if (tutar > 1000000) return json({ hata: "Tutar çok yüksek, kontrol edin." }, 400);
      const kat = KAT.includes(b.kategori) ? b.kategori : null;
      if (!kat) return json({ hata: "Kategori seçin." }, 400);
      let tarih = /^\d{4}-\d{2}-\d{2}$/.test(String(b.tarih)) ? String(b.tarih) : bugun();
      if (tarih > bugun()) tarih = bugun();
      const os = OS.includes(b.odeme_sekli) ? b.odeme_sekli : "Nakit";
      const aciklama = String(b.aciklama || "").trim().slice(0, 200) || null;
      // kotu niyetli / hatali cok giris olmasin: link basina saatte 60
      const son = await rest(`odeme_plani?select=id&gider_link_id=eq.${l.id}&olusturma=gte.${new Date(Date.now() - 3600e3).toISOString()}`);
      if (son.length >= 60) return json({ hata: "Çok fazla giriş yapıldı, biraz sonra tekrar deneyin." }, 429);
      let khId: number | null = null;
      if (l.kasa_id) {
        const [k] = await rest(`kasa?select=id,para_birimi&id=eq.${l.kasa_id}`);
        if (k && k.para_birimi === "TRY") {
          const [h] = await rest("kasa_hareketleri", { method: "POST", headers: { Prefer: "return=representation" }, body: JSON.stringify({ kasa_id: k.id, tarih, tutar: -tutar, aciklama: `Ev harcaması · ${kat}${aciklama ? " · " + aciklama : ""} · ${l.ad}`, kaynak: "gider" }) });
          khId = h?.id ?? null;
        }
      }
      try {
        const [p] = await rest("odeme_plani", { method: "POST", headers: { Prefer: "return=representation" }, body: JSON.stringify({
          yon: "Ödeme", kategori: planKat(kat), gider_kategori: kat, aciklama, tetik: "Tarih", vade_tarihi: tarih, tutar, para_birimi: "TRY", kaynak: "Gider",
          faturali: !!b.faturali, odendi: true, odeme_tarihi: tarih, odeme_sekli: os, kasa_hareket_id: khId, gider_link_id: l.id }) });
        return json({ ok: true, id: p.id });
      } catch (e) {
        if (khId) await rest(`kasa_hareketleri?id=eq.${khId}`, { method: "DELETE" }).catch(() => {});
        throw e;
      }
    }

    if (String(b.islem || "").startsWith("ihtiyac_")) {
      const SABIT = ["Yapılacak", "Mutfak", "Ev"];
      let yeniId: number | null = null;
      const ozelAdlar = async () => (await rest("ev_ihtiyac_listeleri?select=ad&order=olusturma.asc")).map((x: { ad: string }) => x.ad);
      if (b.islem === "ihtiyac_liste_ekle") {
        const ad = String(b.ad || "").trim().replace(/\s+/g, " ").slice(0, 40);
        if (!ad) return json({ hata: "Listeye bir ad verin." }, 400);
        const mevcut = [...SABIT, "Yapılacaklar", "Mutfak Eksikleri", "Ev Eksikleri", ...(await ozelAdlar())].map((x) => x.toLocaleLowerCase("tr"));
        if (mevcut.includes(ad.toLocaleLowerCase("tr"))) return json({ hata: "Bu adda bir liste zaten var." }, 400);
        if (mevcut.length >= 36) return json({ hata: "En fazla 30 liste eklenebilir." }, 400);
        await rest("ev_ihtiyac_listeleri", { method: "POST", headers: { Prefer: "return=minimal" }, body: JSON.stringify({ ad, ekleyen: l.ad }) });
      } else if (b.islem === "ihtiyac_liste_sil") {
        const ad = String(b.ad || "");
        if (!(await ozelAdlar()).includes(ad)) return json({ hata: "Liste bulunamadı." }, 404);
        const gs = await rest(`ev_ihtiyaclari?select=gorseller&liste=eq.${encodeURIComponent(ad)}`);
        const yl = gs.flatMap((x: { gorseller: { yol: string }[] }) => (x.gorseller || []).map((g) => g.yol)).filter(Boolean);
        if (yl.length) await depo("DELETE", `object/${KOVA}`, JSON.stringify({ prefixes: yl }), { "Content-Type": "application/json" }).catch(() => {});
        await rest(`ev_ihtiyaclari?liste=eq.${encodeURIComponent(ad)}`, { method: "DELETE" });
        await rest(`ev_ihtiyac_listeleri?ad=eq.${encodeURIComponent(ad)}`, { method: "DELETE" });
      } else if (b.islem === "ihtiyac_ekle") {
        const LISTE = [...SABIT, ...(await ozelAdlar())];
        const liste = LISTE.includes(b.liste) ? b.liste : null, metin = String(b.metin || "").trim().slice(0, 200);
        if (!liste || !metin) return json({ hata: "Yazın ve listeyi seçin." }, 400);
        const [y] = await rest("ev_ihtiyaclari", { method: "POST", headers: { Prefer: "return=representation" }, body: JSON.stringify({ liste, metin, aciklama: String(b.aciklama || "").trim().slice(0, 300) || null, gider_link_id: l.id, ekleyen: l.ad }) });
        yeniId = y?.id ?? null;
      } else if (b.islem === "ihtiyac_gorsel_ekle") {
        const id = Number(b.id), [m] = await rest(`ev_ihtiyaclari?select=id,gorseller&id=eq.${id}`);
        if (!m) return json({ hata: "Madde bulunamadı." }, 404);
        const g = Array.isArray(m.gorseller) ? m.gorseller : [];
        if (g.length >= 6) return json({ hata: "Bir maddeye en fazla 6 görsel eklenebilir." }, 400);
        const tur = String(b.tur || "").toLowerCase();
        if (!/^image\//.test(tur)) return json({ hata: "Sadece görsel dosyası eklenebilir." }, 400);
        let bayt: Uint8Array;
        try { bayt = Uint8Array.from(atob(String(b.veri || "").replace(/^data:[^,]*,/, "")), (c) => c.charCodeAt(0)); } catch { return json({ hata: "Görsel okunamadı." }, 400); }
        if (!bayt.length) return json({ hata: "Görsel boş." }, 400);
        if (bayt.length > 15 * 1024 * 1024) return json({ hata: "Görsel en fazla 15 MB olabilir." }, 400);
        const yol = `${id}/${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${UZANTI[tur] || "img"}`;
        await depo("POST", `object/${KOVA}/${yol}`, bayt, { "Content-Type": tur, "x-upsert": "false", "cache-control": "86400" });
        await rest(`ev_ihtiyaclari?id=eq.${id}`, { method: "PATCH", body: JSON.stringify({ gorseller: [...g, { yol, tur, boyut: bayt.length, ad: String(b.ad || "").slice(0, 80), ekleyen: l.ad, zaman: new Date().toISOString() }] }) });
      } else if (b.islem === "ihtiyac_gorsel_sil") {
        const id = Number(b.id), [m] = await rest(`ev_ihtiyaclari?select=id,gorseller&id=eq.${id}`);
        if (!m) return json({ hata: "Madde bulunamadı." }, 404);
        const yol = String(b.yol || ""), g = (m.gorseller || []) as { yol: string }[];
        if (!g.some((x) => x.yol === yol)) return json({ hata: "Görsel bulunamadı." }, 404);
        await depo("DELETE", `object/${KOVA}`, JSON.stringify({ prefixes: [yol] }), { "Content-Type": "application/json" }).catch(() => {});
        await rest(`ev_ihtiyaclari?id=eq.${id}`, { method: "PATCH", body: JSON.stringify({ gorseller: g.filter((x) => x.yol !== yol) }) });
      } else if (b.islem === "ihtiyac_isaretle") {
        const tamam = !!b.tamam;
        await rest(`ev_ihtiyaclari?id=eq.${Number(b.id)}`, { method: "PATCH", body: JSON.stringify({ tamam, tamam_zamani: tamam ? new Date().toISOString() : null }) });
      } else if (b.islem === "ihtiyac_sil") {
        const [m] = await rest(`ev_ihtiyaclari?select=gorseller&id=eq.${Number(b.id)}`);
        const yollar = ((m?.gorseller || []) as { yol: string }[]).map((x) => x.yol).filter(Boolean);
        if (yollar.length) await depo("DELETE", `object/${KOVA}`, JSON.stringify({ prefixes: yollar }), { "Content-Type": "application/json" }).catch(() => {});
        await rest(`ev_ihtiyaclari?id=eq.${Number(b.id)}`, { method: "DELETE" });
      }
      // tamamlananlar 30 gun gorunur
      const liste = await rest(`ev_ihtiyaclari?select=id,liste,metin,aciklama,tamam,tamam_zamani,ekleyen,olusturma,gorseller&or=${encodeURIComponent(`(tamam.is.false,tamam_zamani.gte.${new Date(Date.now() - 30 * 86400e3).toISOString()})`)}&order=olusturma.desc&limit=500`);
      return json({ liste: await imzala(liste), listeler: await ozelAdlar(), yeni_id: yeniId });
    }

    if (b.islem === "sil") {
      const id = Number(b.id);
      const [p] = await rest(`odeme_plani?select=id,olusturma&id=eq.${id}&gider_link_id=eq.${l.id}`);
      if (!p) return json({ hata: "Kayıt bulunamadı." }, 404);
      if (new Date(p.olusturma).getTime() < Date.now() - 24 * 3600e3) return json({ hata: "24 saatten eski kayıtlar silinemez; düzeltme için yöneticinize yazın." }, 403);
      await rest(`odeme_plani?id=eq.${id}`, { method: "DELETE" }); // kasa hareketi tetikleyiciyle geri alinir
      return json({ ok: true });
    }
    return json({ hata: "Geçersiz istek" }, 400);
  } catch (e) {
    console.error(e);
    return json({ hata: "Bir hata oluştu, lütfen tekrar deneyin." }, 500);
  }
});
