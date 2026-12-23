// Logo Isbasi: programdaki siparisten e-Fatura / e-Arsiv fatura keser.
// Uygulamadan (yonetici) cagrilir. Eylemler:
//   { eylem: "test" }                     -> Isbasi'na giris yapmayi dener
//   { eylem: "onizle", siparis_id: 123 }  -> Isbasi'na gidecek fatura govdesini hazirlar, GONDERMEZ (kesmeden once kontrol)
//   { eylem: "kes", siparis_id: 123 }     -> siparisin faturasini keser, isbasi_faturalar'a yazar.
//        Isbasi faturayi olusturur ama IMZALAMAZ; imza / GIB gonderimi Isbasi'nda elle yapilir (07.12.2026, INT2026000000001).
//        Durum Isbasi'ndaki kayittan okunur: eGovernmentInvoice.isSended / description ("İMZALANDI").
//   { eylem: "serbest_onizle" | "serbest_kes", serbest: {cari_id, belge?, aciklama?, kdv_dahil, cariye_isle, hesap_grubu?, satirlar:[{ad, miktar, birim?, fiyat, kdv}]} }
//        -> SIPARISSIZ fatura (orn. Hepsiburada fatura talepleri: kampanya katki payi, hizmet bedeli). Alici cari kartindan;
//        satirlar elle. Ayni belge no ile ikinci kez kesilmez. cariye_isle ise kesilince cariye "Borç kaydı" yazilir (fatura no ile).
//   { eylem: "durum", fatura_id: 6 }      -> faturanin Isbasi'ndaki imza / GIB durumunu okuyup kayda yazar
//   { eylem: "pdf", fatura_id: 6 }        -> GIB'e gidip imzalanmis faturanin PDF'ini Isbasi'ndan indirir, 'faturalar' deposuna yazar,
//        30 gun gecerli imzali baglanti doner ({ ok, url, ad, eposta, telefon }). Logo destek (08.12.2026): PDF, GIB gonderimi
//        "imzalandi / basariyla tamamlandi" olduktan sonra alinabilir; API e-posta GONDERMEZ (musteriye baglanti programdan gider).
//        Yol (Logo gelistirici belgesi): GET /api/v1.0/einvoices/DocumentDatawithuuid?uuid={ETTN}&fileFormat=PDF -> data.content base64 PDF.
//   { eylem: "eposta", fatura_id: 6, adres? } -> imzalanmis faturanin PDF'ini Brevo ile musteriye e-postalar (ek olarak); sonuc eposta_* alanlarina
//   { eylem: "eposta_test" }              -> Brevo ayarini dener: gonderen adrese deneme e-postasi
//   { eylem: "oto_eposta" }               -> (cron, 5 dk) Brevo 'aktif' ise: son 3 gunde CANLI kesilmis, imzalanmis ve henuz e-postalanmamis faturalari gonderir
//        Brevo ayarlari entegrasyonlar.platform='Brevo': api_key, gonderen_eposta (Brevo'da dogrulanmis), gonderen_ad
//   { eylem: "gib_gonder", fatura_id: 6, govde?: {...} } -> Isbasi'nda olusmus faturayi GIB'e gonderir
//        (Logo: POST /api/v1.0/einvoices/eInvoiceWithJson?invoiceId=..., UserId / UserEmail / UserName basliklariyla)
//        Sonuc faturanin kendi satirina yazilir (gib_durum: Gönderildi / Hata). Gonderilmis fatura tekrar gonderilmez.
//        Once Isbasi'ndaki duruma bakar; zaten gonderilmisse tekrar gondermez (yedek yol; normalde Isbasi kendisi gonderir).
// Otomatik gonderim: entegrasyonlar 'İşbaşı' satirinda aktif=true ise CANLI ortamda kesilen ve Isbasi'nin gondermedigi fatura GIB'e gonderilir.
// Ayarlar entegrasyonlar.platform='İşbaşı' satirinda: api_key, kullanici, sifre, sunucu, kargo_vkn, site, proxy (sabit IP icin)
//   { eylem: "ip", proxy?, giris? }       -> Isbasi isteklerinin cikis IP'si (proxy denemesi); giris:true ise Isbasi girisini de dener
// Isbasi musterinin TCKN/VKN'sine bakip mukellefse e-Fatura, degilse e-Arsiv keser (API kagit faturaya izin vermez).
const URL_ = Deno.env.get("SUPABASE_URL")!;
const KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const H = { apikey: KEY, Authorization: `Bearer ${KEY}`, "Content-Type": "application/json" };
const CORS = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type", "Access-Control-Allow-Methods": "POST, OPTIONS" };
const json = (o: unknown, status = 200) => new Response(JSON.stringify(o), { status, headers: { ...CORS, "Content-Type": "application/json" } });
async function rest(path: string, init: RequestInit = {}) {
  const r = await fetch(`${URL_}/rest/v1/${path}`, { ...init, headers: { ...H, ...(init.headers || {}) } });
  const t = await r.text();
  if (!r.ok) throw new Error(`${path.slice(0, 60)}: ${r.status} ${t.slice(0, 300)}`);
  return t ? JSON.parse(t) : null;
}
async function yetkili(req: Request, body: Record<string, unknown>) {
  if (typeof body.token === "string" && body.token) { const [r] = await rest("sistem_ayar?select=deger&anahtar=eq.yedek_token"); if (r && r.deger === body.token) return true; }
  const jwt = (req.headers.get("Authorization") || "").replace(/^Bearer\s+/i, ""); if (!jwt) return false;
  const u = await fetch(`${URL_}/auth/v1/user`, { headers: { apikey: KEY, Authorization: `Bearer ${jwt}` } }); if (!u.ok) return false;
  const user = await u.json(); if (!user?.id) return false;
  const [p] = await rest(`profiller?select=rol&id=eq.${user.id}`); return p?.rol === "admin";
}
const num = (v: unknown) => { const n = Number(v); return isNaN(n) ? 0 : n; };
const r2 = (n: number) => Math.round(n * 100) / 100;
const r4 = (n: number) => Math.round(n * 10000) / 10000;
const TEST_SUNUCU = "https://soho-isbasi-mwv2-test.logo-paas.com";
// Isbasi'na giden platform siparisleri: bunlarin faturasini pazaryeri ya da baska yer kesiyor
const HARIC = ["Hepsiburada", "Trendyol", "Koçtaş", "N11"];
// Ticimax OdemeTipi -> Isbasi e-Arsiv odeme tipi (Logo destek: 0 kredi/banka karti, 1 EFT/havale, 2 kapida odeme, 3 odeme araci, 4 diger)
const ODEME: Record<string, number> = { "0": 0, "1": 1, "2": 2 };
// Faturasi programdan kesilen pazaryeri siparisleri (entegrasyon yok, ekran goruntusunden elle acilir): e-Arsiv'de satis sitesi ve odeme araci pazaryeri
const PAZARYERI: Record<string, { site: string; arac: string }> = { Pazarama: { site: "www.pazarama.com", arac: "Pazarama" } };
const SURE = 40000; // Isbasi istegi en fazla 40 sn beklenir

// Logo canli API'si yalniz tanimli sabit IP'den gelen istegi kabul ediyor (10.12.2026). Supabase'in cikis IP'si sabit degil;
// bu yuzden Isbasi istekleri ayar.proxy (http://kullanici:sifre@IP:port) uzerinden gider: Hetzner "gradde-fatura", 178.105.229.66 (tinyproxy).
// proxy bos ise istekler eskisi gibi dogrudan gider.
let PROXY: Deno.HttpClient | null = null, PROXY_URL = "";
function proxyKur(u0: unknown) {
  const u = String(u0 || "").trim();
  if (u === PROXY_URL) return;
  try { PROXY?.close(); } catch { /* */ }
  PROXY = null; PROXY_URL = u;
  if (!u) return;
  const p = new URL(u);
  PROXY = Deno.createHttpClient({ proxy: { url: `${p.protocol}//${p.host}`, ...(p.username ? { basicAuth: { username: decodeURIComponent(p.username), password: decodeURIComponent(p.password) } } : {}) } });
}
// Isbasi'na giden her istek bununla yapilir (proxy varsa onun uzerinden)
// deno-lint-ignore no-explicit-any
const ifetch = (url: string, init: RequestInit = {}) => fetch(url, (PROXY ? { ...init, client: PROXY } : init) as any);

// yanit nesnesinde adi verilen alanlardan ilk dolu olani bulur (buyuk/kucuk harf duyarsiz, ic ice)
function ara(o: unknown, adlar: string[], derin = 0): string | null {
  if (!o || typeof o !== "object" || derin > 4) return null;
  const k = Object.keys(o as Record<string, unknown>);
  for (const ad of adlar) { const x = k.find((y) => y.toLowerCase() === ad.toLowerCase()); const v = x ? (o as Record<string, unknown>)[x] : null; if (v != null && v !== "" && typeof v !== "object") return String(v); }
  for (const y of k) { const r = ara((o as Record<string, unknown>)[y], adlar, derin + 1); if (r) return r; }
  return null;
}

type Oturum = { base: string; token: string; tenant: string; apiKey: string; userId: string; email: string; ham: Record<string, unknown> };
async function giris(a: Record<string, string>): Promise<Oturum> {
  for (const k of ["api_key", "kullanici", "sifre"]) if (!a[k]) throw new Error(`İşbaşı ${({ api_key: "API anahtarı", kullanici: "kullanıcı (e-posta)", sifre: "şifre" } as Record<string, string>)[k]} girilmemiş`);
  const sunucu = String(a.sunucu || TEST_SUNUCU).trim().replace(/\/+$/, "").replace(/\/api\/.*$/, "");
  const r = await ifetch(`${sunucu}/api/v1.0/user/integrationLogin`, { signal: AbortSignal.timeout(SURE), method: "POST", headers: { apiKey: a.api_key.trim(), "Content-Type": "application/json" }, body: JSON.stringify({ username: a.kullanici.trim(), password: a.sifre }) });
  const t = await r.text(); let j: Record<string, unknown> = {}; try { j = JSON.parse(t); } catch { /* */ }
  if (!r.ok || j.isError === true) throw new Error(`İşbaşı girişi başarısız (${r.status}): ${String(j.message || t).slice(0, 200)}`);
  const token = ara(j, ["accessToken", "access_token", "token"]);
  const tenant = ara(j, ["tenantId", "tenant_id", "tenant"]);
  if (!token) throw new Error(`İşbaşı girişi: yanıtta erişim anahtarı yok (alanlar: ${Object.keys((j.data as Record<string, unknown>) || j).join(", ")})`);
  let base = ara(j, ["baseUrl", "base_url", "serviceUrl", "apiUrl"]) || sunucu;
  base = base.replace(/\/+$/, "").replace(/\/api\/.*$/, ""); if (!/^https?:\/\//.test(base)) base = `https://${base}`;
  // yanittan gizli olmayan alan adlarini teshis icin sakla
  const ham = Object.fromEntries(Object.entries((j.data as Record<string, unknown>) || {}).map(([k, v]) => [k, /token|key|pass|sifre/i.test(k) ? "***" : typeof v === "object" ? "{…}" : v]));
  return { base, token, tenant: tenant || "", apiKey: a.api_key.trim(), userId: ara(j, ["userId", "user_id"]) || "", email: a.kullanici.trim(), ham };
}
async function isbasi(o: Oturum, yol: string, init: RequestInit = {}) {
  const r = await ifetch(`${o.base}${yol}`, { signal: AbortSignal.timeout(SURE), ...init, headers: { Authorization: `Bearer ${o.token}`, tenantId: o.tenant, apiKey: o.apiKey, "Content-Type": "application/json; charset=utf-8", lang: "tr-TR", ...(init.headers || {}) } });
  const t = await r.text(); let j: any = null; try { j = JSON.parse(t); } catch { /* */ }
  return { ok: r.ok && j?.isError !== true, status: r.status, j, t };
}

// il plaka sirasi: posta kodu bilinmiyorsa il merkezinin genel kodu (plaka + "000") gonderilir
const ILLER = "Adana,Adıyaman,Afyonkarahisar,Ağrı,Amasya,Ankara,Antalya,Artvin,Aydın,Balıkesir,Bilecik,Bingöl,Bitlis,Bolu,Burdur,Bursa,Çanakkale,Çankırı,Çorum,Denizli,Diyarbakır,Edirne,Elazığ,Erzincan,Erzurum,Eskişehir,Gaziantep,Giresun,Gümüşhane,Hakkari,Hatay,Isparta,Mersin,İstanbul,İzmir,Kars,Kastamonu,Kayseri,Kırklareli,Kırşehir,Kocaeli,Konya,Kütahya,Malatya,Manisa,Kahramanmaraş,Mardin,Muğla,Muş,Nevşehir,Niğde,Ordu,Rize,Sakarya,Samsun,Siirt,Sinop,Sivas,Tekirdağ,Tokat,Trabzon,Tunceli,Şanlıurfa,Uşak,Van,Yozgat,Zonguldak,Aksaray,Bayburt,Karaman,Kırıkkale,Batman,Şırnak,Bartın,Ardahan,Iğdır,Yalova,Karabük,Kilis,Osmaniye,Düzce".split(",");
const BUYUKSEHIR = "Adana,Ankara,Antalya,Aydın,Balıkesir,Bursa,Denizli,Diyarbakır,Erzurum,Eskişehir,Gaziantep,Hatay,İstanbul,İzmir,Kahramanmaraş,Kayseri,Kocaeli,Konya,Malatya,Manisa,Mardin,Mersin,Muğla,Ordu,Sakarya,Samsun,Şanlıurfa,Tekirdağ,Trabzon,Van".split(",");
const kucuk = (v: string) => v.toLocaleLowerCase("tr-TR").replace(/[^a-zçğıöşü0-9]/g, "");
const ilBul = (v: string) => { const k = kucuk(v); if (!k) return -1; let i = ILLER.findIndex((x) => kucuk(x) === k); if (i < 0) i = ILLER.findIndex((x) => k.endsWith(kucuk(x))); return i; };
// adresten ilce: "…, Yüregir/Adana" ya da "… Selçuklu Konya" bicimleri
function ilceBul(adres: string, sehir: string) {
  const a = adres.replace(/\s+/g, " ").trim(); const sk = kucuk(sehir);
  const m = /([A-Za-zÇĞİÖŞÜçğıöşü.]+)\s*\/\s*([A-Za-zÇĞİÖŞÜçğıöşü.]+)/.exec(a);
  if (m && (!sk || kucuk(m[2]) === sk)) return m[1];
  const w = a.split(/[\s,]+/).filter(Boolean);
  for (let i = w.length - 1; i > 0; i--) if (kucuk(w[i]) === sk && kucuk(w[i - 1]) !== sk && !/^\d/.test(w[i - 1])) return w[i - 1];
  return "Merkez";
}
const posta = (adres: string, il: number) => /\b(\d{5})\b/.exec(adres)?.[1] || (il >= 0 ? String((il + 1) * 1000).padStart(5, "0") : "00000");
const bolAd = (ad: string) => { const p = ad.trim().split(/\s+/); return p.length > 1 ? { firstName: p.slice(0, -1).join(" "), lastName: p[p.length - 1] } : { firstName: ad.trim(), lastName: "." }; };
const tarihSaat = (d: Date) => new Date(d.getTime() + 3 * 3600000).toISOString().slice(0, 19).replace("T", " "); // Istanbul saati
// Logo ornegi: gonderim tarihi "yyyy-MM-ddT00:00:00" biciminde (bosluklu bicim bos sayiliyor)
const gunT = (d: Date) => `${tarihSaat(d).slice(0, 10)}T00:00:00`;
// Logo destek (02.12.2026): e-Arsiv odeme tarihi sadece gun olarak gonderilmeli: "eArchivePaymentDate": "2024-12-26"
const gun = (d: Date) => tarihSaat(d).slice(0, 10);

// Isbasi'nda olusmus faturayi imzalatip GIB'e gonderir; sonucu faturanin satirina yazar
async function gibGonder(fid: number, a: Record<string, string>, govdeEl: unknown = null, o0: Oturum | null = null) {
  const [f] = await rest(`isbasi_faturalar?select=id,siparis_id,isbasi_id,ortam,durum,gib_durum,istek&id=eq.${fid}`);
  if (!f?.isbasi_id || f.durum !== "Kesildi") return { ok: false, hata: "İşbaşı'nda oluşmuş fatura bulunamadı" };
  if (f.gib_durum === "Gönderildi") return { ok: true, zaten: true };
  const o = o0 || await giris(a);
  // Isbasi faturayi olustururken genellikle kendisi imzalayip gonderir: once durumuna bak, gitmisse tekrar gonderme
  const d0 = await isbasi(o, `/api/v1.0/invoices/${encodeURIComponent(f.isbasi_id)}`).catch(() => null);
  if (d0?.ok && d0.j?.data?.eGovernmentInvoice?.isSended === true) {
    const g = gibDurumu(d0.j.data);
    await rest(`isbasi_faturalar?id=eq.${f.id}`, { method: "PATCH", body: JSON.stringify({ gib_durum: g.gib_durum, gib_hata: null, gib_zaman: g.gib_zaman }) }).catch(() => {});
    return { ok: true, zaten: true };
  }
  const govde = govdeEl && typeof govdeEl === "object" ? govdeEl : (f.istek || {});
  let r: Awaited<ReturnType<typeof isbasi>>;
  try {
    r = await isbasi(o, `/api/v1.0/einvoices/eInvoiceWithJson?invoiceId=${encodeURIComponent(f.isbasi_id)}`, {
      method: "POST", body: JSON.stringify(govde), headers: { UserId: o.userId, UserEmail: o.email, UserName: o.email } });
  } catch (err) { r = { ok: false, status: 0, j: null, t: err instanceof Error ? err.message : String(err) }; }
  let hata = r.ok ? null : String(r.j?.message || r.t || `HTTP ${r.status}`).slice(0, 500);
  await rest("isbasi_faturalar", { method: "POST", body: JSON.stringify({ siparis_id: f.siparis_id, ortam: f.ortam, durum: "Teshis", hata: `GİB gönder · fatura ${f.isbasi_id}`, istek: govde, yanit: { ok: r.ok, status: r.status, yanit: r.j ?? r.t.slice(0, 2000) } }) }).catch(() => {});
  // Isbasi gonderimi kabul edip imza / GIB sonucunu beklerken "Sonuç bekliyor" (HTTP 400) doner; bu bir hata degil (07.12.2026, INT2026000000002:
  // bu yanittan ~10 sn sonra fatura "gönderildi" oldu). Birkac kez durumuna bakilir.
  // 16.12.2026: Isbasi ayni durumda "İşlendi" (HTTP 400) da donuyor; fatura ~20-30 sn sonra "gönderildi" oluyor (INT2026000000005)
  const bekliyor = !r.ok && /sonu[çc] bekliyor|[İIi]şlendi|islendi/i.test(hata || "");
  let gitti = r.ok;
  if (r.ok || bekliyor) {
    for (let i = 0; i < 8; i++) { // ~40 sn
      await new Promise((ok) => setTimeout(ok, 5000));
      const d = await isbasi(o, `/api/v1.0/invoices/${encodeURIComponent(f.isbasi_id)}`).catch(() => null);
      if (d?.ok && d.j?.data?.eGovernmentInvoice?.isSended === true) { gitti = true; break; }
    }
    if (bekliyor) hata = gitti ? null : "GİB sonucu bekleniyor";
  }
  const durum = gitti ? "Gönderildi" : bekliyor || r.ok ? "Bekliyor" : "Hata";
  await rest(`isbasi_faturalar?id=eq.${f.id}`, { method: "PATCH", body: JSON.stringify({ gib_durum: durum, gib_hata: gitti ? null : hata, gib_zaman: new Date().toISOString() }) }).catch(() => {});
  return { ok: gitti || bekliyor || r.ok, gib_durum: durum, bekliyor: !gitti && (bekliyor || r.ok), hata: gitti ? null : hata, status: r.status, yanit: r.j ?? r.t.slice(0, 1000) };
}

// Isbasi'ndaki fatura kaydindan imza / GIB durumu
function gibDurumu(data: any) {
  const eg = data?.eGovernmentInvoice || {};
  const gitti = eg.isSended === true;
  return { gib_durum: gitti ? "Gönderildi" : "Bekliyor", gib_hata: gitti ? null : (eg.description || eg.rejectNote || null), gib_zaman: new Date().toISOString(), gib_aciklama: eg.description || null, eposta: eg.email || data?.firm?.emailAddress || null };
}
// ---- Fatura PDF'i ----
const PDF_SH = () => ({ apikey: KEY, Authorization: `Bearer ${KEY}` });
async function pdfImzaliUrl(yol: string) {
  const sg = await fetch(`${URL_}/storage/v1/object/sign/faturalar/${yol}`, { method: "POST", headers: { ...PDF_SH(), "Content-Type": "application/json" }, body: JSON.stringify({ expiresIn: 30 * 86400 }) });
  const j = await sg.json().catch(() => ({}));
  if (!sg.ok || !j.signedURL) throw new Error(`PDF bağlantısı oluşturulamadı (${sg.status})`);
  return `${URL_}/storage/v1${j.signedURL}`;
}
const pdfMi = (b: Uint8Array) => b.length > 4 && b[0] === 0x25 && b[1] === 0x50 && b[2] === 0x44 && b[3] === 0x46; // %PDF
const b64Bytes = (s: string) => { const bin = atob(s.replace(/\s/g, "")); const u = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i); return u; };
// JSON yanit icinde base64 PDF ("JVBER" ile baslar) ya da PDF baglantisi arar
function jsonPdfBul(o: unknown, d = 0): { b64?: string; url?: string } | null {
  if (o == null || d > 5) return null;
  if (typeof o === "string") { if (o.startsWith("JVBER")) return { b64: o }; if (/^https?:\/\/\S+/i.test(o) && /pdf|download|document|print|view/i.test(o)) return { url: o }; return null; }
  if (typeof o !== "object") return null;
  for (const v of Object.values(o as Record<string, unknown>)) { const r = jsonPdfBul(v, d + 1); if (r) return r; }
  return null;
}
async function pdfAl(fid: number, a: Record<string, string>) {
  const [f] = await rest(`isbasi_faturalar?select=id,siparis_id,cari_id,isbasi_id,ettn,fatura_no,durum,gib_durum,pdf_yol,ortam&id=eq.${fid}`);
  if (!f?.isbasi_id || f.durum !== "Kesildi") return { ok: false, hata: "İşbaşı'nda oluşmuş fatura bulunamadı" };
  const ad = `Fatura-${f.fatura_no || f.isbasi_id}.pdf`;
  const iletisim = async () => {
    if (!f.siparis_id) { // siparissiz fatura: alici cari karti
      const [c] = f.cari_id ? await rest(`cariler?select=unvan,eposta,telefon&id=eq.${f.cari_id}`).catch(() => []) : [];
      return { unvan: c?.unvan || "", eposta: c?.eposta || "", telefon: c?.telefon || "" };
    }
    const [s] = await rest(`v_siparisler?select=cari_unvan,cari_id&id=eq.${f.siparis_id}`).catch(() => []);
    const [c] = s?.cari_id ? await rest(`cariler?select=eposta,telefon&id=eq.${s.cari_id}`).catch(() => []) : [];
    // site siparisinde musteri e-postasi / telefonu platform siparisindedir (faturaya giden e-posta oradan)
    const [p] = await rest(`platform_siparisler?select=eposta,telefon&siparis_id=eq.${f.siparis_id}&limit=1`).catch(() => []);
    return { unvan: s?.cari_unvan || "", eposta: p?.eposta || c?.eposta || "", telefon: p?.telefon || c?.telefon || "" };
  };
  if (f.pdf_yol) return { ok: true, url: await pdfImzaliUrl(f.pdf_yol), ad, fatura_no: f.fatura_no, ...(await iletisim()) };
  const o = await giris(a);
  // once imza / GIB durumu: Logo'ya gore PDF ancak imzalandiktan sonra alinir
  const d = await isbasi(o, `/api/v1.0/invoices/${encodeURIComponent(f.isbasi_id)}`).catch(() => null);
  const g = d?.ok ? gibDurumu(d.j?.data) : null;
  if (g) await rest(`isbasi_faturalar?id=eq.${f.id}`, { method: "PATCH", body: JSON.stringify({ gib_durum: g.gib_durum, gib_hata: g.gib_hata, gib_zaman: g.gib_zaman }) }).catch(() => {});
  if (g && g.gib_durum !== "Gönderildi") return { ok: false, bekle: true, hata: `Fatura henüz GİB'e gönderilip imzalanmadı${g.gib_aciklama ? ` (${g.gib_aciklama})` : ""}. PDF, imzalandıktan sonra alınabilir.` };
  // Logo belgesi (Satis Faturasi PDF Goruntuleme): GET /api/v1.0/einvoices/DocumentDatawithuuid?uuid={ETTN}&fileFormat=PDF
  // basliklar: accept: text/plain, Content-Type: application/json-patch+json; yanit JSON: data.content = base64 PDF
  const ettn = f.ettn || ara(d?.j?.data, ["guid", "uuid", "ettn"]);
  if (!ettn) return { ok: false, hata: "Faturanın ETTN'si bulunamadı; PDF ETTN ile alınır" };
  if (!f.ettn) await rest(`isbasi_faturalar?id=eq.${f.id}`, { method: "PATCH", body: JSON.stringify({ ettn }) }).catch(() => {});
  const yolPdf = `/api/v1.0/einvoices/DocumentDatawithuuid?uuid=${encodeURIComponent(ettn)}&fileFormat=PDF`;
  let bytes: Uint8Array | null = null, kayit: Record<string, unknown> = { yol: yolPdf };
  try {
    const r = await ifetch(`${o.base}${yolPdf}`, { signal: AbortSignal.timeout(SURE), headers: { Authorization: `Bearer ${o.token}`, tenantId: o.tenant, apiKey: o.apiKey, lang: "tr-TR", accept: "text/plain", "Content-Type": "application/json-patch+json" } });
    const t = await r.text(); let j: any = null; try { j = JSON.parse(t); } catch { /* */ }
    kayit = { ...kayit, status: r.status, ct: r.headers.get("content-type"), code: j?.code, message: j?.message, isError: j?.isError, ad: j?.data?.name, tip: j?.data?.type, boyut: String(j?.data?.content || "").length };
    const b64 = typeof j?.data?.content === "string" ? j.data.content : jsonPdfBul(j)?.b64;
    if (b64) { const pb = b64Bytes(b64); if (pdfMi(pb)) bytes = pb; }
  } catch (e) { kayit.hata = String(e).slice(0, 200); }
  if (!bytes) {
    await rest("isbasi_faturalar", { method: "POST", body: JSON.stringify({ siparis_id: f.siparis_id, ortam: f.ortam, durum: "Teshis", hata: `PDF al · fatura ${f.isbasi_id} · alınamadı`, yanit: kayit }) }).catch(() => {});
    return { ok: false, hata: `Faturanın PDF'i İşbaşı'ndan alınamadı${kayit.message ? `: ${kayit.message}` : kayit.status ? ` (HTTP ${kayit.status})` : ""}` };
  }
  const bulunan = { bytes, yol: yolPdf };
  const yol = `${f.ortam}/${f.id}-${String(f.fatura_no || f.isbasi_id).replace(/[^\w-]/g, "")}.pdf`;
  const up = await fetch(`${URL_}/storage/v1/object/faturalar/${yol}`, { method: "POST", headers: { ...PDF_SH(), "Content-Type": "application/pdf", "x-upsert": "true" }, body: bulunan.bytes });
  if (!up.ok) return { ok: false, hata: `PDF kaydedilemedi (${up.status})` };
  await rest(`isbasi_faturalar?id=eq.${f.id}`, { method: "PATCH", body: JSON.stringify({ pdf_yol: yol }) });
  return { ok: true, url: await pdfImzaliUrl(yol), ad, fatura_no: f.fatura_no, ...(await iletisim()) };
}

// ---- Fatura e-postasi (Brevo) ----
async function brevoAyar() {
  const [b] = await rest(`entegrasyonlar?select=ayar,aktif&platform=eq.Brevo`).catch(() => []);
  const a = (b?.ayar || {}) as Record<string, string>;
  return { aktif: !!b?.aktif, key: String(a.api_key || "").trim(), eposta: String(a.gonderen_eposta || "").trim(), ad: String(a.gonderen_ad || "").trim() };
}
const epostaOk = (e: string) => /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(e);
const htmlEsc = (v: unknown) => String(v ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]!));
async function brevoGonder(b: Awaited<ReturnType<typeof brevoAyar>>, mesaj: Record<string, unknown>) {
  const r = await fetch("https://api.brevo.com/v3/smtp/email", { method: "POST", signal: AbortSignal.timeout(30000),
    headers: { "api-key": b.key, "Content-Type": "application/json", accept: "application/json" },
    body: JSON.stringify({ sender: { email: b.eposta, name: b.ad || "GRADDE" }, ...mesaj }) });
  const t = await r.text(); let j: any = null; try { j = JSON.parse(t); } catch { /* */ }
  return { ok: r.ok, status: r.status, id: j?.messageId || null, hata: r.ok ? null : String(j?.message || t || `HTTP ${r.status}`).slice(0, 300) };
}
async function faturaEposta(fid: number, a: Record<string, string>, adresEl = "") {
  const b = await brevoAyar();
  if (!b.key || !epostaOk(b.eposta)) return { ok: false, hata: "E-posta gönderimi kurulmamış: Ayarlar → Brevo (API anahtarı ve gönderen e-posta)" };
  const p = await pdfAl(fid, a);
  if (!p.ok) return p; // imzalanmamis ya da PDF alinamadi
  const adres = String(adresEl || p.eposta || "").trim();
  const [f] = await rest(`isbasi_faturalar?select=id,fatura_no,pdf_yol,tutar&id=eq.${fid}`);
  if (!epostaOk(adres)) {
    await rest(`isbasi_faturalar?id=eq.${fid}`, { method: "PATCH", body: JSON.stringify({ eposta_durum: "Adres yok", eposta_zaman: new Date().toISOString(), eposta_hata: "Müşterinin e-posta adresi yok" }) }).catch(() => {});
    return { ok: false, adres_yok: true, hata: "Müşterinin e-posta adresi yok; cari kartına ekleyip tekrar gönderin" };
  }
  const dl = await fetch(`${URL_}/storage/v1/object/faturalar/${f.pdf_yol}`, { headers: PDF_SH() });
  if (!dl.ok) return { ok: false, hata: `PDF okunamadı (${dl.status})` };
  const by = new Uint8Array(await dl.arrayBuffer()); let bin = ""; for (let i = 0; i < by.length; i += 0x8000) bin += String.fromCharCode(...by.subarray(i, i + 0x8000));
  const [ay] = await rest("ayarlar?select=firma_adi&id=eq.1").catch(() => []);
  const firma = String(ay?.firma_adi || b.ad || "GRADDE").trim();
  const no = f.fatura_no || "";
  const r = await brevoGonder(b, {
    to: [{ email: adres, name: p.unvan || adres }],
    subject: `${firma} · Faturanız${no ? ` ${no}` : ""}`,
    htmlContent: `<p>Sayın ${htmlEsc(p.unvan || "Müşterimiz")},</p><p>${no ? `<b>${htmlEsc(no)}</b> numaralı ` : ""}faturanız ektedir.</p><p>Bizi tercih ettiğiniz için teşekkür ederiz.<br>${htmlEsc(firma)}</p>`,
    attachment: [{ name: `Fatura-${no || fid}.pdf`, content: btoa(bin) }],
  });
  await rest(`isbasi_faturalar?id=eq.${fid}`, { method: "PATCH", body: JSON.stringify({ eposta_durum: r.ok ? "Gönderildi" : "Hata", eposta_adres: adres, eposta_zaman: new Date().toISOString(), eposta_hata: r.ok ? null : r.hata }) }).catch(() => {});
  return r.ok ? { ok: true, adres } : { ok: false, hata: `E-posta gönderilemedi: ${r.hata}` };
}
// cron: imzalanmis ve henuz gonderilmemis (son 3 gun) canli SIPARIS faturalari (siparissiz faturalar otomatik e-postalanmaz); Brevo 'Otomatik' acik olmali
async function otoEposta(a: Record<string, string>) {
  const b = await brevoAyar();
  if (!b.aktif || !b.key) return { ok: true, atlandi: "otomatik kapalı" };
  const L = await rest(`isbasi_faturalar?select=id&ortam=eq.canli&durum=eq.Kesildi&eposta_durum=is.null&siparis_id=not.is.null&olusturma=gte.${new Date(Date.now() - 3 * 86400e3).toISOString()}&order=id.asc&limit=5`);
  const sonuc: Record<string, unknown>[] = [];
  for (const x of L) { try { const r = await faturaEposta(x.id, a); sonuc.push({ id: x.id, ok: r.ok, ...(r.ok ? {} : { hata: (r as any).hata, bekle: (r as any).bekle }) }); } catch (e) { sonuc.push({ id: x.id, hata: String(e).slice(0, 150) }); } }
  return { ok: true, sonuc };
}

async function durumOku(fid: number, a: Record<string, string>) {
  const [f] = await rest(`isbasi_faturalar?select=id,isbasi_id,durum&id=eq.${fid}`);
  if (!f?.isbasi_id || f.durum !== "Kesildi") return { ok: false, hata: "İşbaşı'nda oluşmuş fatura bulunamadı" };
  const o = await giris(a);
  const d = await isbasi(o, `/api/v1.0/invoices/${encodeURIComponent(f.isbasi_id)}`);
  if (!d.ok) return { ok: false, hata: String(d.j?.message || `HTTP ${d.status}`) };
  const g = gibDurumu(d.j?.data);
  await rest(`isbasi_faturalar?id=eq.${f.id}`, { method: "PATCH", body: JSON.stringify({ gib_durum: g.gib_durum, gib_hata: g.gib_hata, gib_zaman: g.gib_zaman }) });
  return { ok: true, ...g };
}

async function govdeHazirla(siparisId: number, a: Record<string, string>, ek: Record<string, any> | null = null) {
  const ortam = String(a.sunucu || TEST_SUNUCU).includes("-test.") ? "test" : "canli";
  const [s] = await rest(`siparisler?select=*&id=eq.${siparisId}`);
  if (!s) throw new Error("Sipariş bulunamadı");
  if (s.fatura_tipi !== "R") throw new Error("Sadece R (faturalı) siparişlere fatura kesilir");
  if (s.durum === "İptal") throw new Error("İptal edilmiş siparişe fatura kesilmez");
  const onceki = await rest(`isbasi_faturalar?select=id,fatura_no&siparis_id=eq.${siparisId}&ortam=eq.${ortam}&durum=eq.Kesildi`);
  if (onceki.length) throw new Error(`Bu siparişin faturası zaten kesilmiş${onceki[0].fatura_no ? ` (${onceki[0].fatura_no})` : ""}`);
  const [c] = await rest(`cariler?select=*&id=eq.${s.cari_id}`);
  const kal = await rest(`siparis_kalemleri?select=*,urunler(kod,ad,birim)&siparis_id=eq.${siparisId}&order=id.asc`);
  if (!kal.length) throw new Error("Siparişte ürün yok");
  const [p] = await rest(`platform_siparisler?select=*&siparis_id=eq.${siparisId}&order=id.desc&limit=1`);
  if (p && HARIC.includes(p.platform)) throw new Error(`${p.platform} siparişinin faturası programdan kesilmiyor`);
  const site = !!p; // gradde.com.tr / eviyeshop.com: e-Arsiv internet satisi
  const kdv = Math.round(num(s.kdv_orani) * 100);
  const doviz = s.para_birimi && s.para_birimi !== "TRY";

  // musteri: site siparisinde fatura adresi, digerlerinde cari karti
  const fa = (p?.ham as any)?.fatura || {};
  const ad = String((site ? fa.firma || p.musteri || p.alici : c?.unvan) || "").trim();
  if (!ad) throw new Error("Müşteri adı yok");
  let vkn = String((site ? fa.vergi_no || p.vergi_no : c?.vergi_no) || "").replace(/\D/g, "");
  if (!site && !vkn) throw new Error(`${ad} carisinde vergi no / TC kimlik no yok. Cari kartına ekleyip tekrar deneyin.`);
  if (vkn && vkn.length !== 10 && vkn.length !== 11) throw new Error(`Vergi no / TCKN hatalı: ${vkn} (VKN 10, TCKN 11 hane olmalı)`);
  if (!vkn) vkn = "11111111111"; // bireysel, TCKN bilinmiyor (GIB kurali)
  const sahis = vkn.length === 11;
  const adres = String((site ? fa.adres || p.adres : c?.adres) || "").trim();
  let sehir = String((site ? p.sehir : c?.sehir) || "").trim();
  if (!sehir) { const w = adres.split(/[\s,/]+/).filter(Boolean); sehir = w.reverse().find((x) => ilBul(x) >= 0) || ""; }
  const il = ilBul(sehir);
  if (il >= 0) sehir = ILLER[il];
  if (!adres || !sehir) throw new Error(`${ad}: fatura için adres ve şehir gerekli${site ? "" : " (cari kartına ekleyin)"}`);
  // ilce: cari kartindaki ilce alani; yoksa adresten tahmin. Buyuksehirlerde "Merkez" ilce yok, Isbasi reddeder (08.12.2026, Izmir)
  const ilce = String((!site && c?.ilce) || "").trim() || ilceBul(adres, sehir);
  if (kucuk(ilce) === "merkez" && BUYUKSEHIR.includes(sehir)) throw new Error(`${ad}: ${sehir} için ilçe gerekli (büyükşehirde "Merkez" ilçe yok). ${site ? "Sipariş adresine" : "Cari kartındaki İlçe alanına"} ilçeyi yazıp tekrar deneyin.`);
  // e-posta: Isbasi musteri kartinda "emailAddress" alanini okur ("email" yok sayiliyordu); e-Arsiv'de ayrica eGovernmentInvoice.email
  const eposta = String((site ? p.eposta : c?.eposta) || "").trim();
  const customer: Record<string, unknown> = {
    code: "", isPerson: sahis, name: ad, tcknVkn: vkn, taxOffice: String((site ? fa.vergi_dairesi : c?.vergi_dairesi) || ""), // cari kartindaki vergi dairesi (08.12.2026'dan beri)
    country: "Türkiye", city: sehir, district: ilce, postalCode: posta(adres, il), address: adres,
    email: eposta, emailAddress: eposta, phone: String((site ? fa.telefon || p.telefon : c?.telefon) || ""),
    ...(sahis ? bolAd(ad) : {})
  };

  // satirlar: programdaki birim fiyatlar KDV haric; siparis iskontosu satirlara oranla dagitilir
  const brut = kal.reduce((t: number, k: any) => t + num(k.tutar), 0);
  const iskOran = brut > 0 && num(s.iskonto_tutar) > 0 ? r4((num(s.iskonto_tutar) / brut) * 100) : 0;
  const salesInvoiceDetails = kal.map((k: any) => ({
    quantity: num(k.miktar),
    price: doviz && k.doviz_fiyat != null ? r4(num(k.doviz_fiyat)) : r4(num(k.birim_fiyat)),
    taxRate: kdv,
    ...(iskOran ? { discountRate: iskOran } : {}),
    productDetail: { itemCode: k.urunler?.kod || `U${k.urun_id}`, name: k.urunler?.ad || "Ürün", vat: kdv, unit: k.urunler?.birim || "Adet", itemType: 1 }
  }));

  const simdi = new Date();
  const body: Record<string, unknown> = {
    invoiceId: 0,
    invoiceDate: tarihSaat(simdi),
    currency: doviz ? s.para_birimi : "TL",
    exchangeRate: doviz ? num(s.kur) || 1 : 1,
    vatIncluded: false,
    description: [site ? `${p.platform} sipariş no ${p.siparis_no}` : null, `Fiş ${s.fis_no}`].filter(Boolean).join(" · "),
    customer,
    salesInvoiceDetails
  };
  if (site) {
    // e-Arsiv internet satisi: odeme sekli/tarihi, web sitesi ve kargo (tasiyici) bilgisi zorunlu
    const odm = ((p.ham as any)?.odemeler || [])[0] || {};
    const kargoVkn = String(a.kargo_vkn || "").replace(/\D/g, "");
    if (kargoVkn.length !== 10) throw new Error("İnternet satışı faturası için kargo firmasının VKN'si gerekli: Ayarlar → İşbaşı → Kargo firması VKN");
    body.sendingDate = gunT(p.sevk_tarihi ? new Date(p.sevk_tarihi) : simdi);
    // odeme tarihi: Isbasi bazi surumlerde fatura kokunde (paymentDate), bazilarinda eGovernmentInvoice icinde arar; ikisine de yazilir
    const odemeT = gun(new Date(odm.tarih ? `${odm.tarih}+03:00` : p.tarih || simdi));
    body.paymentDate = odemeT;
    body.eArchivePaymentDate = odemeT;
    const odTip = ODEME[String((p.ham as any)?.odeme_tipi ?? odm.tip ?? "0")] ?? 4;
    body.eGovernmentInvoice = {
      invoiceTypeForEinvoice: 3,
      eArchivePaymentType: odTip,
      eArchivePaymentDate: odemeT,
      ...(odTip === 0 ? { eArchivePaymentAgent: String(PAZARYERI[p.platform]?.arac || a.odeme_araci || "PayTR") } : {}),
      website: String(PAZARYERI[p.platform]?.site || a.site || `www.${p.platform}`),
      ...(eposta ? { email: eposta } : {})
    };
    body.shipmentAgentItem = { firmType: 1, identifier: kargoVkn, title: String(a.kargo_ad || (/aras/i.test(p.kargo_firma || "") ? "ARAS KARGO YURT İÇİ YURT DIŞI TAŞIMACILIK A.Ş." : p.kargo_firma) || "Kargo").trim() };
  }

  // teshis: istege ek alanlar (sadece yonetici/token ile, deneme icin)
  if (ek && typeof ek === "object") for (const [k, v] of Object.entries(ek)) body[k] = v && typeof v === "object" && !Array.isArray(v) && body[k] && typeof body[k] === "object" ? { ...(body[k] as Record<string, unknown>), ...v } : v;
  return { body, ortam, site, toplam: r2(num(s.genel_toplam)) };
}

// ---- Siparissiz (serbest) fatura ----
// cari kartindan alici (siparis faturasindaki site disi yol ile ayni kurallar)
function aliciCari(c: Record<string, any>) {
  const ad = String(c?.unvan || "").trim();
  if (!ad) throw new Error("Cari bulunamadı");
  const vkn = String(c.vergi_no || "").replace(/\D/g, "");
  if (!vkn) throw new Error(`${ad} carisinde vergi no / TC kimlik no yok. Cari kartına ekleyip tekrar deneyin.`);
  if (vkn.length !== 10 && vkn.length !== 11) throw new Error(`Vergi no / TCKN hatalı: ${vkn} (VKN 10, TCKN 11 hane olmalı)`);
  const sahis = vkn.length === 11;
  const adres = String(c.adres || "").trim();
  let sehir = String(c.sehir || "").trim();
  if (!sehir) { const w = adres.split(/[\s,/]+/).filter(Boolean); sehir = w.reverse().find((x) => ilBul(x) >= 0) || ""; }
  const il = ilBul(sehir);
  if (il >= 0) sehir = ILLER[il];
  if (!adres || !sehir) throw new Error(`${ad}: fatura için adres ve şehir gerekli (cari kartına ekleyin)`);
  const ilce = String(c.ilce || "").trim() || ilceBul(adres, sehir);
  if (kucuk(ilce) === "merkez" && BUYUKSEHIR.includes(sehir)) throw new Error(`${ad}: ${sehir} için ilçe gerekli (büyükşehirde "Merkez" ilçe yok). Cari kartındaki İlçe alanına ilçeyi yazıp tekrar deneyin.`);
  const eposta = String(c.eposta || "").trim();
  return { code: "", isPerson: sahis, name: ad, tcknVkn: vkn, taxOffice: String(c.vergi_dairesi || ""), country: "Türkiye", city: sehir, district: ilce,
    postalCode: posta(adres, il), address: adres, email: eposta, emailAddress: eposta, phone: String(c.telefon || ""), ...(sahis ? bolAd(ad) : {}) };
}
type Serbest = { cari_id: number; belge: string; aciklama: string; kdv_dahil: boolean; cariye_isle: boolean; hesap_grubu: string; satirlar: { ad: string; miktar: number; birim: string; fiyat: number; kdv: number }[] };
function serbestOku(x: any): Serbest {
  if (!x || typeof x !== "object") throw new Error("Fatura bilgisi yok");
  const cari_id = Math.round(num(x.cari_id)); if (!cari_id) throw new Error("Alıcı cari seçilmedi");
  const satirlar = (Array.isArray(x.satirlar) ? x.satirlar : []).map((r: any) => ({
    ad: String(r?.ad || "").trim().slice(0, 200), miktar: r4(num(r?.miktar) || 1), birim: String(r?.birim || "Adet").trim().slice(0, 20) || "Adet",
    fiyat: r4(num(r?.fiyat)), kdv: Math.round(num(r?.kdv)) })).filter((r: any) => r.ad || r.fiyat);
  if (!satirlar.length) throw new Error("En az bir satır girin");
  for (const r of satirlar) {
    if (!r.ad) throw new Error("Her satıra açıklama (hizmet / ürün adı) yazın");
    if (!(r.fiyat > 0)) throw new Error(`${r.ad}: tutar girin`);
    if (!(r.miktar > 0)) throw new Error(`${r.ad}: miktar hatalı`);
    if (![0, 1, 10, 20].includes(r.kdv)) throw new Error(`${r.ad}: KDV oranı %0, %1, %10 ya da %20 olmalı`);
  }
  return { cari_id, belge: String(x.belge || "").trim().slice(0, 100), aciklama: String(x.aciklama || "").trim().slice(0, 500), kdv_dahil: !!x.kdv_dahil,
    cariye_isle: x.cariye_isle !== false, hesap_grubu: x.hesap_grubu === "LAMA" ? "LAMA" : "GRADDE", satirlar };
}
async function serbestHazirla(x: unknown, a: Record<string, string>) {
  const ortam = String(a.sunucu || TEST_SUNUCU).includes("-test.") ? "test" : "canli";
  const g = serbestOku(x);
  const [c] = await rest(`cariler?select=*&id=eq.${g.cari_id}`);
  if (!c) throw new Error("Cari bulunamadı");
  if (g.belge) {
    const once = await rest(`isbasi_faturalar?select=id,fatura_no&cari_id=eq.${g.cari_id}&ortam=eq.${ortam}&durum=eq.Kesildi&serbest->>belge=eq.${encodeURIComponent(g.belge)}`);
    if (once.length) throw new Error(`${g.belge} için fatura zaten kesilmiş${once[0].fatura_no ? ` (${once[0].fatura_no})` : ""}`);
  }
  // birim fiyat KDV haric gider; "KDV dahil" girildiyse ayrilir
  const salesInvoiceDetails = g.satirlar.map((r, i) => ({
    quantity: r.miktar, price: g.kdv_dahil ? r4(r.fiyat / (1 + r.kdv / 100)) : r.fiyat, taxRate: r.kdv,
    productDetail: { itemCode: `HZM${String(i + 1).padStart(2, "0")}`, name: r.ad, vat: r.kdv, unit: r.birim, itemType: 1 } }));
  const toplam = r2(salesInvoiceDetails.reduce((t, d) => { const net = r2(d.quantity * d.price); return t + net + r2(net * d.taxRate / 100); }, 0));
  const body: Record<string, unknown> = {
    invoiceId: 0, invoiceDate: tarihSaat(new Date()), currency: "TL", exchangeRate: 1, vatIncluded: false,
    description: [g.belge, g.aciklama].filter(Boolean).join(" · "), customer: aliciCari(c), salesInvoiceDetails };
  return { body, ortam, g, c, toplam };
}
async function serbestKes(x: unknown, a: Record<string, string>, otoGib = false) {
  const { body, ortam, g, c, toplam } = await serbestHazirla(x, a);
  const o = await giris(a);
  const r = await isbasi(o, "/api/v1.0/invoices/integrationInvoices", { method: "POST", body: JSON.stringify(body) });
  const isbasiId = r.ok ? ara(r.j?.data ?? r.j, ["invoiceId", "id"]) : null;
  const kayit: Record<string, unknown> = {
    siparis_id: null, cari_id: g.cari_id, serbest: g, ortam, durum: r.ok ? "Kesildi" : "Hata", isbasi_id: isbasiId, tur: "Siparişsiz",
    tutar: toplam, hata: r.ok ? null : String(r.j?.message || r.t || `HTTP ${r.status}`).slice(0, 500), istek: body, yanit: r.j ?? { ham: r.t.slice(0, 2000), status: r.status } };
  if (r.ok && isbasiId) {
    const d = await isbasi(o, `/api/v1.0/invoices/${encodeURIComponent(isbasiId)}`).catch(() => null);
    if (d?.ok) {
      kayit.fatura_no = ara(d.j?.data, ["number", "invoiceNumber", "einvoiceNumber", "documentNumber"]); kayit.ettn = ara(d.j?.data, ["guid", "uuid", "ettn"]);
      const gd = gibDurumu(d.j?.data); kayit.gib_durum = gd.gib_durum; kayit.gib_hata = gd.gib_hata; kayit.gib_zaman = gd.gib_zaman;
    }
  }
  const [yaz] = await rest("isbasi_faturalar", { method: "POST", headers: { Prefer: "return=representation" }, body: JSON.stringify(kayit) });
  // cariye borc: faturanin KDV dahil toplami (R hesabi)
  let cari: string | null = null;
  if (r.ok && g.cariye_isle && toplam > 0) {
    try {
      const [h] = await rest("cari_hareketler", { method: "POST", headers: { Prefer: "return=representation" }, body: JSON.stringify({
        tarih: tarihSaat(new Date()).slice(0, 10), cari_id: g.cari_id, islem: "Borç kaydı", fatura_tipi: "R", hesap_grubu: g.hesap_grubu, borc: toplam, alacak: 0,
        para_birimi: "TRY", kur: 1, belge_no: yaz.fatura_no || g.belge || null,
        aciklama: ["Siparişsiz fatura", yaz.fatura_no, g.belge, g.aciklama || g.satirlar.map((s) => s.ad).join(", ")].filter(Boolean).join(" · ").slice(0, 500) }) });
      await rest(`isbasi_faturalar?id=eq.${yaz.id}`, { method: "PATCH", body: JSON.stringify({ cari_hareket_id: h.id }) });
      cari = "işlendi";
    } catch (err) { cari = `işlenemedi: ${err instanceof Error ? err.message : String(err)}`.slice(0, 200); }
  }
  let gib: Record<string, unknown> | null = null;
  if (r.ok && ortam === "canli" && otoGib && yaz.gib_durum !== "Gönderildi") gib = await gibGonder(yaz.id, a, null, o).catch((err) => ({ ok: false, hata: err instanceof Error ? err.message : String(err) }));
  return { ok: r.ok, hata: kayit.hata, unvan: c.unvan, fatura: { id: yaz.id, durum: yaz.durum, fatura_no: yaz.fatura_no, ettn: yaz.ettn, hata: yaz.hata, ortam }, cari, gib };
}

async function faturaKes(siparisId: number, a: Record<string, string>, ek: Record<string, any> | null = null, otoGib = false) {
  const { body, ortam, site, toplam } = await govdeHazirla(siparisId, a, ek);
  const o = await giris(a);
  const r = await isbasi(o, "/api/v1.0/invoices/integrationInvoices", { method: "POST", body: JSON.stringify(body) });
  const isbasiId = r.ok ? ara(r.j?.data ?? r.j, ["invoiceId", "id"]) : null;
  const kayit: Record<string, unknown> = {
    siparis_id: siparisId, ortam, durum: r.ok ? "Kesildi" : "Hata", isbasi_id: isbasiId, tur: site ? "e-Arşiv internet" : "e-Fatura / e-Arşiv",
    tutar: toplam, hata: r.ok ? null : String(r.j?.message || r.t || `HTTP ${r.status}`).slice(0, 500), istek: body, yanit: r.j ?? { ham: r.t.slice(0, 2000), status: r.status }
  };
  // fatura numarasi ve ETTN: kesilen faturayi sorgula
  if (r.ok && isbasiId) {
    const d = await isbasi(o, `/api/v1.0/invoices/${encodeURIComponent(isbasiId)}`).catch(() => null);
    if (d?.ok) {
      kayit.fatura_no = ara(d.j?.data, ["number", "invoiceNumber", "einvoiceNumber", "documentNumber"]); kayit.ettn = ara(d.j?.data, ["guid", "uuid", "ettn"]);
      const g = gibDurumu(d.j?.data); kayit.gib_durum = g.gib_durum; kayit.gib_hata = g.gib_hata; kayit.gib_zaman = g.gib_zaman;
    }
  }
  const [yaz] = await rest("isbasi_faturalar", { method: "POST", headers: { Prefer: "return=representation" }, body: JSON.stringify(kayit) });
  // canlida ve otomatik gonderim aciksa: hemen imzala / GIB'e gonder (hata olursa fatura kesilmis kalir, karttan tekrar denenir)
  let gib: Record<string, unknown> | null = null;
  if (r.ok && ortam === "canli" && otoGib && yaz.gib_durum !== "Gönderildi") gib = await gibGonder(yaz.id, a, null, o).catch((err) => ({ ok: false, hata: err instanceof Error ? err.message : String(err) }));
  return { ok: r.ok, fatura: { id: yaz.id, durum: yaz.durum, fatura_no: yaz.fatura_no, ettn: yaz.ettn, hata: yaz.hata, ortam }, gib };
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  try {
    const body = await req.json().catch(() => ({}));
    if (!(await yetkili(req, body))) return json({ hata: "Yetkisiz" }, 401);
    const [e] = await rest(`entegrasyonlar?select=ayar,aktif,son_yanit&platform=eq.${encodeURIComponent("İşbaşı")}`);
    const a = (e?.ayar || {}) as Record<string, string>;
    // ip: Isbasi'na giden isteklerin hangi IP'den ciktigini gosterir; body.proxy verilirse o proxy ile dener (kaydetmeden)
    if (body.eylem === "ip") {
      try {
        proxyKur(typeof body.proxy === "string" ? body.proxy : a.proxy);
        const r = await ifetch("https://api.ipify.org?format=json", { signal: AbortSignal.timeout(20000) });
        const j = await r.json().catch(() => ({}));
        let giris_ok: boolean | null = null, giris_hata: string | null = null;
        if (body.giris) { try { await giris(a); giris_ok = true; } catch (err) { giris_ok = false; giris_hata = err instanceof Error ? err.message : String(err); } }
        return json({ ok: r.ok, ip: j.ip || null, proxy: !!PROXY, giris_ok, giris_hata });
      } catch (err) { return json({ ok: false, proxy: !!PROXY, hata: err instanceof Error ? err.message : String(err) }); }
    }
    proxyKur(a.proxy);
    const durumYaz = (durum: string, ek: Record<string, unknown> = {}) => rest(`entegrasyonlar?platform=eq.${encodeURIComponent("İşbaşı")}`, { method: "PATCH", body: JSON.stringify({ son_calisma: new Date().toISOString(), son_durum: durum, son_yanit: { ...(e?.son_yanit || {}), ...ek } }) }).catch(() => {});
    if (body.eylem === "test") {
      try {
        const o = await giris(a);
        await durumYaz("Tamam · giriş başarılı", { giris: { zaman: new Date().toISOString(), base: o.base, tenant: !!o.tenant, alanlar: o.ham } });
        return json({ ok: true, mesaj: `İşbaşı girişi başarılı${String(a.sunucu || TEST_SUNUCU).includes("-test.") ? " (test ortamı)" : ""}` });
      } catch (err) { const m = err instanceof Error ? err.message : String(err); await durumYaz(`Hata: ${m}`); return json({ ok: false, hata: m }); }
    }
    if (body.eylem === "onizle") {
      const id = Number(body.siparis_id); if (!id) return json({ hata: "siparis_id gerekli" }, 400);
      try {
        const onceki = await rest(`isbasi_faturalar?select=id&siparis_id=eq.${id}&durum=eq.Kesildi&ortam=eq.${String(a.sunucu || TEST_SUNUCU).includes("-test.") ? "test" : "canli"}`);
        if (onceki.length) return json({ ok: false, hata: "Bu siparişin faturası zaten kesilmiş" });
        const h = await govdeHazirla(id, a, null); return json({ ok: true, govde: h.body, ortam: h.ortam, tur: h.site ? "e-Arşiv internet" : "e-Fatura / e-Arşiv", toplam: h.toplam });
      } catch (err) { return json({ ok: false, hata: err instanceof Error ? err.message : String(err) }); }
    }
    if (body.eylem === "durum") {
      try { return json(await durumOku(Number(body.fatura_id) || 0, a)); }
      catch (err) { return json({ ok: false, hata: err instanceof Error ? err.message : String(err) }); }
    }
    if (body.eylem === "pdf") {
      try { return json(await pdfAl(Number(body.fatura_id) || 0, a)); }
      catch (err) { return json({ ok: false, hata: err instanceof Error ? err.message : String(err) }); }
    }
    if (body.eylem === "eposta") {
      try { return json(await faturaEposta(Number(body.fatura_id) || 0, a, String(body.adres || ""))); }
      catch (err) { return json({ ok: false, hata: err instanceof Error ? err.message : String(err) }); }
    }
    if (body.eylem === "eposta_test") {
      const b = await brevoAyar();
      if (!b.key || !epostaOk(b.eposta)) return json({ ok: false, hata: "Brevo API anahtarı ve gönderen e-posta girilmeli" });
      const r = await brevoGonder(b, { to: [{ email: b.eposta }], subject: "Deneme · fatura e-postası", htmlContent: "<p>Programdan fatura e-postası gönderimi çalışıyor.</p>" });
      return json(r.ok ? { ok: true, mesaj: `Deneme e-postası ${b.eposta} adresine gönderildi` } : { ok: false, hata: r.hata });
    }
    if (body.eylem === "oto_eposta") {
      try { return json(await otoEposta(a)); }
      catch (err) { return json({ ok: false, hata: err instanceof Error ? err.message : String(err) }); }
    }
    if (body.eylem === "gib_gonder") {
      try { return json(await gibGonder(Number(body.fatura_id) || 0, a, body.govde)); }
      catch (err) { return json({ ok: false, hata: err instanceof Error ? err.message : String(err) }); }
    }
    // teshis: Isbasi API'sine Logo orneklerindeki basliklarla istek (yalniz yonetici / token)
    if (body.eylem === "istek") {
      const yol = String(body.yol || ""); if (!/^\/api\/v1\.0\/[\w\-/?=&.]+$/.test(yol)) return json({ hata: "Geçersiz yol" }, 400);
      const metod = ["GET", "POST", "PUT"].includes(String(body.metod)) ? String(body.metod) : "GET";
      const o = await giris(a);
      const r = await isbasi(o, yol, { method: metod, ...(metod === "GET" ? {} : { body: JSON.stringify(body.govde ?? {}) }), headers: { UserId: o.userId, UserEmail: o.email, UserName: o.email, DeviceType: "WEB" } });
      await rest("isbasi_faturalar", { method: "POST", body: JSON.stringify({ siparis_id: Number(body.siparis_id) || null, ortam: String(a.sunucu || TEST_SUNUCU).includes("-test.") ? "test" : "canli", durum: "Teshis", hata: `${metod} ${yol}`.slice(0, 200), istek: body.govde ?? null, yanit: { ok: r.ok, status: r.status, yanit: r.j ?? r.t.slice(0, 3000) } }) }).catch(() => {});
      return json({ ok: r.ok, status: r.status, yanit: r.j ?? r.t.slice(0, 3000) });
    }
    if (body.eylem === "serbest_onizle") {
      try { const h = await serbestHazirla(body.serbest, a); return json({ ok: true, govde: h.body, ortam: h.ortam, tur: "Siparişsiz", toplam: h.toplam }); }
      catch (err) { return json({ ok: false, hata: err instanceof Error ? err.message : String(err) }); }
    }
    if (body.eylem === "serbest_kes") {
      try { return json(await serbestKes(body.serbest, a, !!e?.aktif)); }
      catch (err) { return json({ ok: false, hata: err instanceof Error ? err.message : String(err) }); }
    }
    if (body.eylem === "kes") {
      const id = Number(body.siparis_id); if (!id) return json({ hata: "siparis_id gerekli" }, 400);
      try { const r = await faturaKes(id, a, body.ek && typeof body.ek === "object" ? body.ek : null, !!e?.aktif); return json(r); }
      catch (err) { return json({ ok: false, hata: err instanceof Error ? err.message : String(err) }); }
    }
    return json({ hata: "Bilinmeyen eylem" }, 400);
  } catch (err) { return json({ hata: err instanceof Error ? err.message : String(err) }, 500); }
});
