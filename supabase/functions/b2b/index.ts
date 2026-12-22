// B2B BAYİ PORTALI (bayi.html) — herkese acik, kullanici adi + sifre ile girilen oturum anahtariyla (t) dogrular.
// Musteri sadece kendi carisinin verisini gorur; ne yapabilecegini yonetici b2b_kullanicilari.yetkiler ile secer.
// R/GR: portal musteriye hicbir yerde R/GR ayrimi gostermez. Portaldan verilen siparisler GR (faturasiz, KDV'siz) acilir,
// kartla odemeler GR hesabina duser. Ekstre, bakiye ve siparis gecmisi R ve GR BIRLESIK tek cari olarak gelir
// (bakiye = R + GR); cevaplarda fatura_tipi alani yoktur.
// LAMA / GRADDE: musteri iki hesabi AYRI gorur (urun gruplari). bilgi -> gruplar {GRADDE, LAMA} bakiyeleri (R + GR birlesik);
// ekstre {grup} -> o grubun hareketleri (karisik siparis payina gore bolunmus) ve grup ici yuruyen bakiye; odeme {grup} -> o gruba odeme linki.
//  POST {islem:"giris", kullanici, sifre}            -> { t }
//  POST {islem:"bilgi", t}                           -> kullanici, cari, yetkiler, bakiye (yetkiye gore), gonderim secenekleri
//  POST {islem:"urunler", t}                         -> musteriye ozel fiyatli urunler (yetki varsa liste fiyatli diger urunler), stok durumu
//                                                       (urun secimi aciksa sadece secilenler; fiyati olmayan secili urun fiyat: null ile gelir)
//  POST {islem:"siparis_ver", t, kalemler:[{urun_id, miktar}], gonderim_sekli, aciklama}
//       -> fiyatlar SUNUCUDA musteriye ozel fiyattan hesaplanir (istemciden gelen fiyat kullanilmaz). Talep "Onay bekliyor" olur;
//          otomatik onay yetkisi varsa (ve risk limiti asilmiyorsa) hemen gercek siparis acilir.
//  POST {islem:"siparislerim", t}                    -> talepler + siparisler (durum, sevk tarihi, gonderim)
//  POST {islem:"siparis_detay", t, id} | {islem:"talep_detay", t, id}
//  POST {islem:"talep_iptal", t, id}                 -> onay bekleyen talebini iptal eder
//  POST {islem:"ekstre", t}                         -> cari hareketleri (R + GR birlesik), birlesik yuruyen bakiye
//  POST {islem:"odeme", t}                          -> kartla odeme sayfasi (odeme.html) anahtari (odeme GR hesabina duser)
//  POST {islem:"makbuzlar", t}                     -> portaldan kartla yapilan odemelerin makbuz bilgileri (son 30; PayTR'den donuste makbuz)
//  POST {islem:"hata", t?, sayfa, kaynak, mesaj, yigin, adres} -> musteri ekranindaki hatayi istemci_hatalari'na yazar (oturum gerekmez;
//       saatte en fazla 100 kayit). Ayni hata 6 saat icinde ilk kez geliyorsa yoneticiye anlik bildirim gider.
//  POST {islem:"makbuz_pdf", t, no, pdf}            -> makbuz PDF'i (base64) kaydedilir, 30 gunluk indirme baglantisi doner (sadece kendi makbuzu)
//  POST {islem:"sifre", t, eski, yeni}               -> { t } (yeni oturum anahtari)
const URL_ = Deno.env.get("SUPABASE_URL")!;
const KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const H = { apikey: KEY, Authorization: `Bearer ${KEY}`, "Content-Type": "application/json" };
const CORS = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type", "Access-Control-Allow-Methods": "POST, OPTIONS" };
const json = (o: unknown, status = 200) => new Response(JSON.stringify(o), { status, headers: { ...CORS, "Content-Type": "application/json" } });
class Kullanici extends Error {}
async function rest(path: string, init: RequestInit = {}) {
  const r = await fetch(`${URL_}/rest/v1/${path}`, { ...init, headers: { ...H, ...(init.headers || {}) } });
  const t = await r.text();
  if (!r.ok) {
    // veritabanindaki "raise exception" mesajlari (Türkçe, kullaniciya yonelik) aynen gosterilir
    try { const j = JSON.parse(t); if (j.code === "P0001" && j.message) throw new Kullanici(j.message); } catch (e) { if (e instanceof Kullanici) throw e; }
    throw new Error(`${path.split("?")[0]}: ${r.status} ${t.slice(0, 300)}`);
  }
  return t ? JSON.parse(t) : null;
}
const n = (v: unknown) => { const x = Number(v); return isFinite(x) ? x : 0; };
const r2 = (v: number) => Math.round(v * 100) / 100;
const VARS = { siparis: true, oto_onay: false, tum_urunler: false, stok: true, siparislerim: true, ekstre_r: true, ekstre_gr: false, kart_odeme: false, odeme_tipi: "R", max_taksit: 1, komisyon: "Firma", komisyonsuz_taksit: 0, fatura: "R" };
type Yetki = typeof VARS;
const yetki = (y: Record<string, unknown>): Yetki => {
  const v = { ...VARS, ...(y || {}) } as Yetki;
  // portal her zaman GR: eski kayitlardaki R / "ikisi" secimleri yok sayilir; ekstre yetkisi tek (R ya da GR isaretliyse acik)
  v.fatura = "GR"; v.odeme_tipi = "GR";
  v.ekstre_gr = !!(v.ekstre_r || v.ekstre_gr); v.ekstre_r = false;
  v.max_taksit = Math.min(12, Math.max(1, Math.round(n(v.max_taksit) || 1)));
  // kart komisyonunu kim oder (odeme linki ile ayni): Firma = biz oderiz, Cariden = biz oderiz cariden dusulur, Müşteri = musteri oder
  if (!["Firma", "Cariden", "Müşteri"].includes(v.komisyon)) v.komisyon = "Firma";
  // komisyonsuz taksit: Cariden / Müşteri iken bu taksit sayisina kadar komisyonu biz oderiz, sonrasi kurala gore (0 = hepsi kurala tabi)
  v.komisyonsuz_taksit = v.komisyon === "Firma" ? 0 : Math.min(v.max_taksit, Math.max(0, Math.round(n(v.komisyonsuz_taksit))));
  return v;
};
const faturalar = (y: Yetki) => (y.fatura === "ikisi" ? ["R", "GR"] : [y.fatura]);
// musterinin gorebilecegi fatura tipleri (siparis gecmisi ve bakiye icin)
const gorulen = (_y: Yetki) => ["R", "GR"]; // siparis gecmisi: R ve GR birlikte (etiketsiz)
const birlesikBakiye = (c: Record<string, any>) => r2(n(c.bakiye_r) + n(c.bakiye_gr));
const GRUPLAR = ["GRADDE", "LAMA"];
const grupAl = (v: unknown) => (typeof v === "string" && GRUPLAR.includes(v) ? v : null);

async function ayar() {
  const [a] = await rest("ayarlar?select=firma_adi,kdv_orani,gonderim_sekilleri,doviz_kur,odeme_link&id=eq.1").catch(() => [null]);
  return a || {};
}
// Musteriye fiyat: musteriye ozel fiyat (doviz ise guncel kurla TL), yetki varsa diger urunler icin liste fiyati.
// Yonetici bu cari icin urun secimi yaptiysa (b2b_urun_secimi.aktif) SADECE secilen urunler gorunur; ozel fiyati yoksa liste fiyatiyla.
// Secilen urunun hic fiyati yoksa (ya da doviz kuru yoksa) FIYATSIZ gorunur (fiyat: null); siparis verilebilir, fiyati yonetici onayda girer.
async function katalog(cariId: number, y: Yetki, a: Record<string, any>) {
  // gecerli musteri fiyatlari: ozel fiyatlar + cariye bagli fiyat listesi (19.12.2026)
  const mf = await rest(`v_cari_fiyatlari?select=urun_id,fiyat,para_birimi,odeme_kosulu&cari_id=eq.${cariId}`);
  const [sec] = await rest(`b2b_urun_secimi?select=aktif,urunler&cari_id=eq.${cariId}`).catch(() => []);
  const secili: Set<number> | null = sec?.aktif ? new Set((sec.urunler || []).map(Number)) : null;
  const urun = await rest(`v_stok?select=id,kod,ad,kategori,birim,satis_fiyati,min_stok,sevk_sonrasi_stok,yolda,stok_takibi&aktif=is.true&order=ad.asc&limit=5000`);
  const kur = (pb: string) => (pb === "TRY" ? 1 : n(a.doviz_kur?.[pb]));
  const M = new Map(mf.map((x: Record<string, any>) => [x.urun_id, x]));
  const liste: Record<string, any>[] = [];
  for (const u of urun) {
    if (secili && !secili.has(u.id)) continue;
    const m = M.get(u.id) as Record<string, any> | undefined;
    let fiyat: number | null = null, pb = "TRY", doviz: number | null = null, k = 1, ozel = false;
    if (m && n(m.fiyat) > 0) {
      pb = m.para_birimi || "TRY"; k = kur(pb);
      if (!(k > 0)) { if (!secili) continue; k = 1; pb = "TRY"; } // kur yoksa fiyat verilemez (secimde fiyatsiz gorunur)
      else { doviz = pb === "TRY" ? null : n(m.fiyat); fiyat = r2(n(m.fiyat) * k); ozel = true; }
    } else if ((secili || y.tum_urunler) && n(u.satis_fiyati) > 0) fiyat = r2(n(u.satis_fiyati));
    if (fiyat === null && !secili) continue;
    const s = n(u.sevk_sonrasi_stok);
    const stok = !y.stok || u.stok_takibi === false ? null : s > Math.max(0, n(u.min_stok)) ? "Var" : s > 0 ? "Az" : n(u.yolda) > 0 ? "Yolda" : "Yok";
    liste.push({ id: u.id, kod: u.kod || "", ad: u.ad, kategori: u.kategori || "", birim: u.birim || "Adet", fiyat, pb, doviz_fiyat: doviz, kur: pb === "TRY" ? null : k, ozel, kosul: m?.odeme_kosulu || "", stok });
  }
  return liste;
}

// Musteri makbuz PDF'i (telefonda uretilir) depoya yazilir; musteriye gercek bir https baglantisi verilir
// (iPhone / WhatsApp ici tarayicida blob baglantilari ve paylasim penceresi acilmayabildigi icin).
async function makbuzPdfKaydet(yol: string, ad: string, b64: unknown): Promise<string> {
  if (typeof b64 !== "string" || b64.length > 4_000_000 || !/^[A-Za-z0-9+/=]+$/.test(b64)) throw new Error("gecersiz pdf");
  const bin = atob(b64), bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  if (!(bytes[0] === 0x25 && bytes[1] === 0x50 && bytes[2] === 0x44 && bytes[3] === 0x46)) throw new Error("gecersiz pdf"); // %PDF
  const SH = { apikey: KEY, Authorization: `Bearer ${KEY}` };
  const up = await fetch(`${URL_}/storage/v1/object/makbuzlar/${yol}`, { method: "POST", headers: { ...SH, "Content-Type": "application/pdf", "x-upsert": "true", "cache-control": "no-cache" }, body: bytes });
  if (!up.ok) throw new Error(`depo: ${up.status} ${(await up.text()).slice(0, 200)}`);
  const sg = await fetch(`${URL_}/storage/v1/object/sign/makbuzlar/${yol}`, { method: "POST", headers: { ...SH, "Content-Type": "application/json" }, body: JSON.stringify({ expiresIn: 30 * 86400 }) });
  const j = await sg.json().catch(() => ({}));
  if (!sg.ok || !j.signedURL) throw new Error(`imza: ${sg.status}`);
  return `${URL_}/storage/v1${j.signedURL}`;
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  if (req.method !== "POST") return json({ hata: "Geçersiz istek" }, 405);
  try {
    const b = await req.json().catch(() => ({}));
    if (b.islem === "giris") {
      const k = String(b.kullanici || "").trim(), s = String(b.sifre || "");
      if (!k || !s) return json({ hata: "Kullanıcı adı ve şifreyi girin." }, 400);
      const t = await rest("rpc/b2b_giris", { method: "POST", body: JSON.stringify({ p_kullanici: k, p_sifre: s }) });
      if (!t) { await new Promise((r) => setTimeout(r, 1200)); return json({ hata: "Kullanıcı adı ya da şifre hatalı." }, 401); }
      return json({ t });
    }
    if (b.islem === "hata") {
      const kes = (v: unknown, n: number) => String(v ?? "").slice(0, n);
      const son = await rest(`istemci_hatalari?select=id&zaman=gte.${new Date(Date.now() - 3600e3).toISOString()}&limit=101`);
      if (son.length > 100) return json({ ok: true });
      let cari: number | null = null, kul: string | null = null;
      if (typeof b.t === "string" && /^[a-f0-9]{32}$/.test(b.t)) {
        const [x] = await rest(`b2b_kullanicilari?select=cari_id,kullanici&token=eq.${b.t}`).catch(() => []);
        if (x) { cari = x.cari_id; kul = x.kullanici; }
      }
      const kayit = { sayfa: kes(b.sayfa, 30), kaynak: kes(b.kaynak, 100), mesaj: kes(b.mesaj, 500), yigin: kes(b.yigin, 2000), adres: kes(b.adres, 300),
        ua: kes(req.headers.get("user-agent"), 300), cari_id: cari, kullanici: kul };
      const once = await rest(`istemci_hatalari?select=id&kaynak=eq.${encodeURIComponent(kayit.kaynak)}&mesaj=eq.${encodeURIComponent(kayit.mesaj)}&zaman=gte.${new Date(Date.now() - 6 * 3600e3).toISOString()}&limit=1`).catch(() => [1]);
      await rest("istemci_hatalari", { method: "POST", body: JSON.stringify(kayit) });
      if (!once.length) {
        const cihaz = /iPhone|iPad/.test(kayit.ua) ? "iPhone/iPad" : /Android/.test(kayit.ua) ? "Android" : "bilgisayar";
        await fetch(`${URL_}/functions/v1/bildirim`, { method: "POST", headers: { Authorization: `Bearer ${KEY}`, "Content-Type": "application/json" }, body: JSON.stringify({
          konu: "b2b_siparis", etiket: `hata-${kayit.kaynak}`, baslik: "⚠️ Müşteri ekranında hata",
          metin: `${kayit.sayfa === "odeme" ? "Ödeme sayfası" : "Bayi portalı"}${kul ? ` · ${kul}` : ""} (${cihaz}): ${kayit.kaynak} — ${kayit.mesaj}`.slice(0, 300), url: "#/" }) }).catch(() => {});
      }
      return json({ ok: true });
    }
    if (typeof b.t !== "string" || !/^[a-f0-9]{32}$/.test(b.t)) return json({ hata: "Oturum bulunamadı. Tekrar giriş yapın." }, 404);
    const [u] = await rest(`b2b_kullanicilari?select=id,cari_id,ad,kullanici,aktif,yetkiler,odeme_link_id&token=eq.${b.t}`);
    if (!u) return json({ hata: "Oturumunuz sona erdi (şifre değişmiş olabilir). Tekrar giriş yapın." }, 404);
    if (!u.aktif) return json({ hata: "Hesabınız kapatılmış. Firmayla iletişime geçin." }, 410);
    const y = yetki(u.yetkiler);
    const [c] = await rest(`v_cariler?select=id,kod,unvan,sehir,adres,telefon,eposta,bakiye_r,bakiye_gr,bakiye_gradde,bakiye_lama,sevk_bekleyen,risk_limiti,risk_toplam,aktif&id=eq.${u.cari_id}`);
    if (!c) return json({ hata: "Cari hesabınız bulunamadı. Firmayla iletişime geçin." }, 410);
    const yok = () => json({ hata: "Bu işlem için yetkiniz yok." }, 403);

    if (b.islem === "bilgi") {
      const a = await ayar();
      const bek = await rest(`b2b_talepler?select=id&cari_id=eq.${c.id}&durum=eq.${encodeURIComponent("Onay bekliyor")}`).catch(() => []);
      const ol = (a.odeme_link || {}) as Record<string, string>;
      // LAMA hesabi: hic hareketi yoksa musteriye gosterilmez (sadece GRADDE alan musteri tek hesap gorur)
      const lamaVar = Math.abs(n(c.bakiye_lama)) > 0.005 || (await rest(`v_cari_ekstre_grup?select=id&cari_id=eq.${c.id}&hesap_grubu=eq.LAMA&limit=1`).catch(() => [])).length > 0;
      return json({
        ad: u.ad, kullanici: u.kullanici, firma: (a.firma_adi || "").trim(), cari: { kod: c.kod, unvan: c.unvan, sehir: c.sehir || "" },
        yetkiler: { siparis: y.siparis, tum_urunler: y.tum_urunler, stok: y.stok, siparislerim: y.siparislerim, ekstre: y.ekstre_gr, kart_odeme: y.kart_odeme, max_taksit: y.max_taksit },
        gonderimler: Array.isArray(a.gonderim_sekilleri) ? a.gonderim_sekilleri : [],
        bakiye: y.ekstre_gr ? birlesikBakiye(c) : null,
        gruplar: y.ekstre_gr ? { GRADDE: r2(n(c.bakiye_gradde)), LAMA: r2(n(c.bakiye_lama)) } : null, lama_var: lamaVar,
        onay_bekleyen: bek.length, iletisim: { web: ol.web || "", telefon: ol.telefon || "", eposta: ol.eposta || "" },
      });
    }

    if (b.islem === "urunler") {
      if (!y.siparis) return yok();
      return json({ urunler: await katalog(c.id, y, await ayar()) });
    }

    if (b.islem === "siparis_ver") {
      if (!y.siparis) return yok();
      const ft = "GR"; // portal siparisleri her zaman GR
      const gel = Array.isArray(b.kalemler) ? b.kalemler : [];
      if (!gel.length) return json({ hata: "Siparişe en az bir ürün ekleyin." }, 400);
      if (gel.length > 200) return json({ hata: "Bir siparişte en fazla 200 kalem olabilir." }, 400);
      const son = await rest(`b2b_talepler?select=id&kullanici_id=eq.${u.id}&olusturma=gte.${new Date(Date.now() - 3600e3).toISOString()}`);
      if (son.length >= 20) return json({ hata: "Çok fazla sipariş gönderildi, biraz sonra tekrar deneyin." }, 429);
      const a = await ayar();
      const K = new Map((await katalog(c.id, y, a)).map((x) => [x.id, x]));
      const birles = new Map<number, number>();
      for (const k of gel) {
        const id = Math.round(n(k?.urun_id)), m = r2(n(k?.miktar));
        if (!K.has(id)) return json({ hata: "Listede olmayan bir ürün seçildi. Sayfayı yenileyip tekrar deneyin." }, 400);
        if (!(m > 0) || m > 100000) return json({ hata: `${K.get(id)!.ad}: miktarı kontrol edin.` }, 400);
        birles.set(id, r2((birles.get(id) || 0) + m));
      }
      const kalemler = Array.from(birles, ([id, miktar]) => {
        const x = K.get(id)!;
        return { urun_id: id, kod: x.kod, ad: x.ad, birim: x.birim, miktar, birim_fiyat: x.fiyat, pb: x.pb, doviz_fiyat: x.doviz_fiyat, kur: x.kur };
      });
      const fiyatsiz = kalemler.filter((k) => k.birim_fiyat === null).length;
      const ara = r2(kalemler.reduce((t, k) => t + r2(k.miktar * n(k.birim_fiyat)), 0));
      const kdvO = ft === "R" ? n(a.kdv_orani) : 0, kdv = r2(ara * kdvO), genel = r2(ara + kdv);
      const gonderimler: string[] = Array.isArray(a.gonderim_sekilleri) ? a.gonderim_sekilleri : [];
      const gon = gonderimler.includes(b.gonderim_sekli) ? b.gonderim_sekli : null;
      const aciklama = String(b.aciklama || "").trim().slice(0, 500) || null;
      // otomatik onay: risk limiti tanimliysa ve bu siparisle asiliyorsa onaya duser
      const riskAsim = c.risk_limiti !== null && n(c.risk_toplam) + genel > n(c.risk_limiti) + 0.005;
      const oto = !!y.oto_onay && !riskAsim && !fiyatsiz; // fiyatsiz kalem varsa fiyati yonetici girer: hep onaya duser
      const [t] = await rest("b2b_talepler", { method: "POST", headers: { Prefer: "return=representation" }, body: JSON.stringify({
        cari_id: c.id, kullanici_id: u.id, kullanici_ad: u.ad, kalemler, fatura_tipi: ft, gonderim_sekli: gon, aciklama,
        ara_toplam: ara, kdv_orani: kdvO, kdv_tutari: kdv, genel_toplam: genel, oto }) });
      if (oto) {
        try {
          const r = await rest("rpc/b2b_talep_onayla", { method: "POST", body: JSON.stringify({ p_id: t.id }) });
          return json({ ok: true, id: t.id, durum: "Onaylandı", fis_no: r?.fis_no, genel_toplam: n(r?.genel_toplam) || genel });
        } catch (e) {
          console.error("oto onay", e);
          await rest(`b2b_talepler?id=eq.${t.id}`, { method: "PATCH", body: JSON.stringify({ oto: false }) }).catch(() => {});
        }
      }
      return json({ ok: true, id: t.id, durum: "Onay bekliyor", genel_toplam: genel, fiyatsiz, risk: riskAsim && !!y.oto_onay });
    }

    if (b.islem === "siparislerim") {
      if (!y.siparislerim && !y.siparis) return yok();
      const talep = await rest(`b2b_talepler?select=id,olusturma,durum,fatura_tipi,genel_toplam,kalemler,red_nedeni,siparis_id,kullanici_ad,gonderim_sekli&cari_id=eq.${c.id}&order=olusturma.desc&limit=100`);
      const tipler = gorulen(y);
      let sip: Record<string, any>[] = [];
      if (y.siparislerim && tipler.length) {
        sip = await rest(`v_siparisler?select=id,fis_no,tarih,durum,fatura_tipi,genel_toplam,para_birimi,doviz_toplam,sevk_tarihi,gonderim_sekli,urun_ozet,kalem_sayisi&cari_id=eq.${c.id}&fatura_tipi=in.(${tipler.join(",")})&order=tarih.desc,id.desc&limit=200`);
      }
      return json({
        talepler: talep.filter((x: Record<string, any>) => x.durum !== "Onaylandı" || !y.siparislerim).map((x: Record<string, any>) => ({ id: x.id, zaman: x.olusturma, durum: x.durum, genel_toplam: n(x.genel_toplam), kalem: x.kalemler?.length || 0,
          ozet: (x.kalemler || []).slice(0, 3).map((k: Record<string, any>) => `${k.ad} × ${k.miktar}`).join(", "), red_nedeni: x.red_nedeni || "", kim: x.kullanici_ad || "", siparis_id: x.siparis_id,
          fiyatsiz: (x.kalemler || []).some((k: Record<string, any>) => k.birim_fiyat === null) })),
        siparisler: sip.map((s) => ({ id: s.id, fis_no: s.fis_no, tarih: s.tarih, durum: s.durum, genel_toplam: n(s.genel_toplam), para_birimi: s.para_birimi, doviz_toplam: s.doviz_toplam,
          sevk_tarihi: s.sevk_tarihi, gonderim: s.gonderim_sekli || "", ozet: s.urun_ozet || "", kalem: s.kalem_sayisi })),
      });
    }

    if (b.islem === "talep_detay") {
      const [x] = await rest(`b2b_talepler?select=*&id=eq.${Math.round(n(b.id))}&cari_id=eq.${c.id}`);
      if (!x) return json({ hata: "Sipariş bulunamadı." }, 404);
      return json({ id: x.id, zaman: x.olusturma, durum: x.durum, gonderim: x.gonderim_sekli || "", aciklama: x.aciklama || "", red_nedeni: x.red_nedeni || "", kim: x.kullanici_ad || "",
        kalemler: (x.kalemler || []).map((k: Record<string, any>) => ({ urun_id: k.urun_id, kod: k.kod, ad: k.ad, birim: k.birim, miktar: n(k.miktar), birim_fiyat: k.birim_fiyat === null ? null : n(k.birim_fiyat), tutar: k.birim_fiyat === null ? null : r2(n(k.miktar) * n(k.birim_fiyat)), pb: k.pb, doviz_fiyat: k.doviz_fiyat })),
        ara_toplam: n(x.ara_toplam), kdv_tutari: n(x.kdv_tutari), genel_toplam: n(x.genel_toplam), siparis_id: x.siparis_id });
    }

    if (b.islem === "siparis_detay") {
      if (!y.siparislerim) return yok();
      const tipler = gorulen(y);
      const [s] = await rest(`v_siparisler?select=id,fis_no,tarih,durum,fatura_tipi,genel_toplam,ara_toplam,kdv_tutari,kdv_orani,iskonto_tutar,nakliye_tutar,para_birimi,kur,doviz_toplam,sevk_tarihi,gonderim_sekli&id=eq.${Math.round(n(b.id))}&cari_id=eq.${c.id}`);
      if (!s || !tipler.includes(s.fatura_tipi)) return json({ hata: "Sipariş bulunamadı." }, 404);
      const kal = await rest(`siparis_kalemleri?select=urun_id,miktar,birim_fiyat,tutar,doviz_fiyat,urunler(kod,ad,birim)&siparis_id=eq.${s.id}&order=id.asc`);
      const { fatura_tipi: _ft, kdv_orani: _ko, ...sd } = s;
      return json({ ...sd,
        kalemler: kal.map((k: Record<string, any>) => ({ urun_id: k.urun_id, kod: k.urunler?.kod || "", ad: k.urunler?.ad || "", birim: k.urunler?.birim || "", miktar: n(k.miktar), birim_fiyat: n(k.birim_fiyat), tutar: n(k.tutar), doviz_fiyat: k.doviz_fiyat })) });
    }

    if (b.islem === "talep_iptal") {
      const r = await rest(`b2b_talepler?id=eq.${Math.round(n(b.id))}&cari_id=eq.${c.id}&durum=eq.${encodeURIComponent("Onay bekliyor")}`, { method: "PATCH", headers: { Prefer: "return=representation" }, body: JSON.stringify({ durum: "İptal", karar_zamani: new Date().toISOString() }) });
      if (!r?.length) return json({ hata: "Bu sipariş artık iptal edilemez (onaylanmış olabilir). Firmayla iletişime geçin." }, 409);
      return json({ ok: true });
    }

    if (b.islem === "ekstre") {
      if (!y.ekstre_gr) return yok();
      // R ve GR hareketleri tek listede; birlesik yuruyen bakiye = o ana kadarki R bakiyesi + GR bakiyesi
      // grup verilirse (GRADDE / LAMA) o grubun hareketleri: karisik siparis satiri grubun payiyla gelir, yuruyen bakiye grup icinde
      const grup = grupAl(b.grup);
      const h = await rest(`${grup ? "v_cari_ekstre_grup" : "v_cari_ekstre"}?select=id,tarih,islem,belge_no,borc,alacak,odeme_sekli,aciklama,fatura_tipi,hesap_grubu,yuruyen_bakiye_tip,sevk_bekliyor,ithalat_bekliyor,para_birimi,kur,doviz_tutar,siparis_id&cari_id=eq.${c.id}${grup ? `&hesap_grubu=eq.${grup}` : ""}&order=tarih.asc,id.asc&limit=10000`);
      const son: Record<string, number> = { R: 0, GR: 0 };
      return json({ grup, bakiye: grup ? r2(n(grup === "LAMA" ? c.bakiye_lama : c.bakiye_gradde)) : birlesikBakiye(c), hareketler: h.map((x: Record<string, any>) => {
        son[x.fatura_tipi === "GR" ? "GR" : "R"] = n(x.yuruyen_bakiye_tip);
        return {
        tarih: x.tarih, islem: x.islem, belge: x.belge_no || "", borc: n(x.borc), alacak: n(x.alacak), odeme_sekli: x.odeme_sekli || "", aciklama: x.aciklama || "",
        bakiye: r2(son.R + son.GR), bekliyor: !!x.sevk_bekliyor, ithalat: !!x.ithalat_bekliyor, grup: x.hesap_grubu || "GRADDE",
        doviz: x.para_birimi && x.para_birimi !== "TRY" && x.doviz_tutar !== null ? { pb: x.para_birimi, tutar: n(x.doviz_tutar), kur: n(x.kur) } : null, siparis_id: x.siparis_id };
      }) });
    }

    if (b.islem === "odeme") {
      if (!y.kart_odeme) return yok();
      // portal odemeleri her zaman GR hesabina duser (R/GR sorulmaz); LAMA / GRADDE grubunu musteri secer (her gruba ayri link)
      const tip = "GR";
      const grup = grupAl(b.grup) || "GRADDE";
      const ist = { cari_id: c.id, fatura_tipi: tip, hesap_grubu: grup, max_taksit: y.max_taksit, komisyon: y.komisyon, komisyonsuz_taksit: y.komisyonsuz_taksit, bakiye_goster: y.ekstre_gr, aktif: true };
      const isaret = `Bayi portalı #${u.id} · ${tip}${grup === "LAMA" ? " · LAMA" : ""}`; // linkin adi (yonetici odeme linkleri listesinde gorur; musteriye gosterilmez)
      const SEC = "id,token,fatura_tipi,hesap_grubu,max_taksit,komisyon,komisyonsuz_taksit,bakiye_goster,aktif,cari_id";
      let [l] = await rest(`odeme_linkleri?select=${SEC}&cari_id=eq.${c.id}&ad=eq.${encodeURIComponent(isaret)}&order=id.desc&limit=1`);
      if (!l && u.odeme_link_id && grup === "GRADDE") { // ilk surumde acilan link (tek hesap)
        const [e] = await rest(`odeme_linkleri?select=${SEC}&id=eq.${u.odeme_link_id}`);
        if (e && e.cari_id === c.id && e.fatura_tipi === tip && (e.hesap_grubu || "GRADDE") === grup) { l = e; await rest(`odeme_linkleri?id=eq.${e.id}`, { method: "PATCH", body: JSON.stringify({ ad: isaret }) }); }
      }
      if (!l) {
        [l] = await rest("odeme_linkleri", { method: "POST", headers: { Prefer: "return=representation" }, body: JSON.stringify({ ...ist, ad: isaret, aciklama: "Bayi portalından kartla ödeme" }) });
        if (!u.odeme_link_id && grup === "GRADDE") await rest(`b2b_kullanicilari?id=eq.${u.id}`, { method: "PATCH", body: JSON.stringify({ odeme_link_id: l.id }) });
      } else if (l.max_taksit !== ist.max_taksit || l.komisyon !== ist.komisyon || l.komisyonsuz_taksit !== ist.komisyonsuz_taksit || l.bakiye_goster !== ist.bakiye_goster || !l.aktif) {
        await rest(`odeme_linkleri?id=eq.${l.id}`, { method: "PATCH", body: JSON.stringify({ max_taksit: ist.max_taksit, komisyon: ist.komisyon, komisyonsuz_taksit: ist.komisyonsuz_taksit, bakiye_goster: ist.bakiye_goster, aktif: true }) });
      }
      return json({ token: l.token });
    }

    if (b.islem === "makbuzlar") {
      if (!y.kart_odeme) return yok();
      // PayTR link odemesinden sonra musteri bizim sayfaya donmez; makbuzlar portalda gosterilir
      const ls = await rest(`odeme_linkleri?select=id&cari_id=eq.${c.id}&ad=like.${encodeURIComponent("Bayi portalı #*")}`);
      const ids = ls.map((x: Record<string, any>) => x.id);
      const od = ids.length ? await rest(`odeme_link_odemeleri?select=callback_id,tutar,toplam,taksit,makbuz_no,odeme_zamani,merchant_oid,paytr_islemler(kart_marka,kart_no,taksit)&link_id=in.(${ids.join(",")})&durum=eq.${encodeURIComponent("Ödendi")}&order=odeme_zamani.desc&limit=30`) : [];
      const a = await ayar();
      return json({ firma: (a.firma_adi || "").trim(), unvan: c.unvan, makbuzlar: od.map((o: Record<string, any>) => {
        const p = o.paytr_islemler || {};
        return { no: o.makbuz_no, zaman: o.odeme_zamani, tutar: n(o.tutar), toplam: n(o.toplam ?? o.tutar), taksit: p.taksit ?? o.taksit ?? null, kart: [p.kart_marka, p.kart_no].filter(Boolean).join(" · "), siparis: o.merchant_oid || "" };
      }) });
    }

    if (b.islem === "makbuz_pdf") {
      const no = Math.round(n(b.no));
      const ls = await rest(`odeme_linkleri?select=id&cari_id=eq.${c.id}`);
      const ids = ls.map((x: Record<string, any>) => x.id);
      const [o] = ids.length && no > 0 ? await rest(`odeme_link_odemeleri?select=id&link_id=in.(${ids.join(",")})&makbuz_no=eq.${no}&durum=eq.${encodeURIComponent("Ödendi")}`) : [];
      if (!o) return yok();
      try { return json({ url: await makbuzPdfKaydet(`${c.id}/Makbuz-${no}.pdf`, `Makbuz-${no}.pdf`, b.pdf) }); }
      catch (e) { console.error("makbuz_pdf", e); return json({ hata: "Makbuz kaydedilemedi." }, 400); }
    }

    if (b.islem === "sifre") {
      const t = await rest("rpc/b2b_sifre_degistir", { method: "POST", body: JSON.stringify({ p_token: b.t, p_eski: String(b.eski || ""), p_yeni: String(b.yeni || "") }) });
      if (!t) return json({ hata: "Mevcut şifreniz hatalı." }, 400);
      return json({ t });
    }
    return json({ hata: "Geçersiz istek" }, 400);
  } catch (e) {
    if (e instanceof Kullanici) return json({ hata: e.message }, 400);
    console.error(e);
    return json({ hata: "Bir hata oluştu, lütfen tekrar deneyin." }, 500);
  }
});
