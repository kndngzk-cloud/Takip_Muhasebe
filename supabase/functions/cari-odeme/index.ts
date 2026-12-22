// Musteri odeme linki (PayTR Linkle Odeme API) — herkese acik, kendi dogrulamasini yapar.
//  POST JSON {islem:"bilgi", t}          -> link bilgisi (firma, cari unvan, istenirse bakiye, max taksit, onceki odemeler)
//  POST JSON {islem:"ode", t, tutar, taksit} -> PayTR'de tek kullanimlik odeme linki acar, {url, cb} doner
// Komisyon: link "Firma" ise musteri yazdigi tutari oder (taksitler pesin fiyatina, komisyon firmadan).
// "Müşteri" ise musteri taksit sayisini bizim sayfada secer; tutar o taksitin komisyonuyla brutlenir
// (odenecek = tutar / (1 - oran)), cariye yine musterinin yazdigi tutar duser.
// "Cariden" ise musteri yazdigi tutari oder (komisyonu firma oder) ama cariye secilen taksitin komisyonu dusulmus tutar
// tahsilat olarak yazilir (tutar * (1 - oran)); tahsilat aciklamasina not duser (paytr_link_odendi).
// komisyonsuz_taksit (Müşteri / Cariden linklerinde): o taksit sayisina kadar oran 0 (komisyonu firma oder), sonrasi kurala gore.
//  POST JSON {islem:"durum", t, cb}      -> o odeme denemesinin durumu (odendiyse makbuz bilgisiyle)
//  POST JSON {islem:"makbuz_pdf", t, no, pdf} -> makbuz PDF'i kaydedilir, 30 gunluk indirme baglantisi doner (sadece bu linkin makbuzu)
//  POST form (PayTR bildirimi)           -> hash dogrulanir, basariliysa tahsilat cariye duser, "OK" doner
// PayTR magaza bilgileri entegrasyonlar tablosundaki "PayTR" (487386) kaydindan okunur.

const URL_ = Deno.env.get("SUPABASE_URL")!;
const KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const H = { apikey: KEY, Authorization: `Bearer ${KEY}`, "Content-Type": "application/json" };
const HESAP = "PayTR";
const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const json = (o: unknown, status = 200) => new Response(JSON.stringify(o), { status, headers: { ...CORS, "Content-Type": "application/json" } });
const duz = (t: string, status = 200) => new Response(t, { status, headers: { "Content-Type": "text/plain" } });

async function rest(path: string, init: RequestInit = {}) {
  const r = await fetch(`${URL_}/rest/v1/${path}`, { ...init, headers: { ...H, ...(init.headers || {}) } });
  const t = await r.text();
  if (!r.ok) throw new Error(`${path.split("?")[0]}: ${r.status} ${t}`);
  return t ? JSON.parse(t) : null;
}
async function hmac(key: string, msg: string) {
  const k = await crypto.subtle.importKey("raw", new TextEncoder().encode(key), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  return btoa(String.fromCharCode(...new Uint8Array(await crypto.subtle.sign("HMAC", k, new TextEncoder().encode(msg)))));
}
async function magaza(): Promise<Record<string, string>> {
  const [e] = await rest(`entegrasyonlar?select=ayar&platform=eq.${encodeURIComponent(HESAP)}`);
  const a = e?.ayar || {};
  if (!a.merchant_id || !a.merchant_key || !a.merchant_salt) throw new Error("PayTR mağaza bilgileri eksik");
  return a;
}
const rastgele = () => Array.from(crypto.getRandomValues(new Uint8Array(16)), (b) => b.toString(16).padStart(2, "0")).join("");
// Istanbul saatiyle "YYYY-MM-DD HH:MM:SS"
const istanbul = (d: Date) => {
  const p = Object.fromEntries(new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/Istanbul", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", second: "2-digit", hour12: false }).formatToParts(d).map((x) => [x.type, x.value]));
  return `${p.year}-${p.month}-${p.day} ${p.hour === "24" ? "00" : p.hour}:${p.minute}:${p.second}`;
};

async function linkGetir(t: unknown) {
  if (typeof t !== "string" || !/^[a-f0-9]{32,64}$/.test(t)) return null;
  const [l] = await rest(`odeme_linkleri?select=*&token=eq.${t}`);
  return l || null;
}

// Musteriye gosterilen makbuz bilgisi (kart no maskeli; PayTR islem dokumu gelince kart/taksit dolar)
const ODEME_SEC = "callback_id,durum,tutar,toplam,taksit,makbuz_no,odeme_zamani,merchant_oid,paytr_islemler(kart_marka,kart_no,taksit)";
const makbuzBilgi = (o: Record<string, any>) => {
  const p = o.paytr_islemler || {};
  return { no: o.makbuz_no, zaman: o.odeme_zamani, tutar: Number(o.tutar), toplam: Number(o.toplam ?? o.tutar), taksit: p.taksit ?? o.taksit ?? null,
    kart: [p.kart_marka, p.kart_no].filter(Boolean).join(" · "), siparis: o.merchant_oid || "" };
};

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

/* ---------------- PayTR bildirimi ---------------- */
async function bildirim(req: Request) {
  const f = Object.fromEntries((await req.formData()).entries()) as Record<string, string>;
  const a = await magaza();
  const beklenen = await hmac(a.merchant_key, `${f.callback_id ?? ""}${f.merchant_oid ?? ""}${a.merchant_salt}${f.status ?? ""}${f.total_amount ?? ""}`);
  if (!f.hash || beklenen !== f.hash) return duz("PAYTR notification failed: bad hash", 400);
  if (f.status !== "success") return duz("OK");
  const [o] = await rest(`odeme_link_odemeleri?select=id,tutar,durum&callback_id=eq.${encodeURIComponent(f.callback_id)}`);
  if (!o) return duz("OK"); // bu sistemin olusturmadigi link
  if (o.durum === "Ödendi") return duz("OK"); // tekrar gelen bildirim
  const kurus = (v: string | undefined) => (v && /^\d+$/.test(v) ? Number(v) / 100 : null);
  const odenen = kurus(f.payment_amount), toplam = kurus(f.total_amount);
  const { hash: _h, ...ham } = f;
  await rest("rpc/paytr_link_odendi", {
    method: "POST",
    body: JSON.stringify({ p_callback_id: f.callback_id, p_merchant_oid: f.merchant_oid, p_tutar: odenen, p_toplam: toplam, p_odeme_tipi: f.payment_type || "card", p_ham: { ...ham, kaynak: "Ödeme linki" } }),
  });
  // PayTR bildirimi kart ve taksit bilgisini gondermez; islem dokumu odeme aninda arka planda cekilir
  // (paytr_link_birlestir tetikleyicisi kart / taksit / kesintiyi bu kayda isler). Gelmezse saatlik cekim yine yakalar.
  const dokumCek = async () => {
    const [s] = await rest("sistem_ayar?select=deger&anahtar=eq.yedek_token");
    if (!s?.deger) return;
    for (const sn of [10, 35, 70]) {
      await new Promise((ok) => setTimeout(ok, sn * 1000));
      await fetch(`${URL_}/functions/v1/platform-odemeler`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ token: s.deger, platform: HESAP, islem_gun: 3 }) }).catch(() => {});
      const [p] = await rest(`paytr_islemler?select=taksit&hesap=eq.${encodeURIComponent(HESAP)}&siparis_no=eq.${encodeURIComponent(f.merchant_oid)}`).catch(() => [null]);
      if (p && p.taksit !== null && p.taksit !== undefined) return;
    }
  };
  // @ts-ignore: Supabase Edge Runtime
  EdgeRuntime.waitUntil(dokumCek().catch((e) => console.error("islem dokumu", e)));
  // PayTR tarafindaki linki kapat (tek kullanimlik; hata onemsiz)
  try {
    const [od] = await rest(`odeme_link_odemeleri?select=paytr_link_id&callback_id=eq.${encodeURIComponent(f.callback_id)}`);
    if (od?.paytr_link_id) {
      const tk = await hmac(a.merchant_key, od.paytr_link_id + a.merchant_id + a.merchant_salt);
      await fetch("https://www.paytr.com/odeme/api/link/delete", { method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded" }, body: new URLSearchParams({ merchant_id: a.merchant_id, id: od.paytr_link_id, paytr_token: tk }) });
    }
  } catch { /* */ }
  return duz("OK");
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  if (req.method !== "POST") return json({ hata: "Geçersiz istek" }, 405);
  const ct = req.headers.get("content-type") || "";
  if (/form-urlencoded|multipart\/form-data/i.test(ct)) {
    try { return await bildirim(req); } catch (e) { console.error("bildirim", e); return duz("HATA", 500); } // PayTR OK gelmezse tekrar dener
  }
  try {
    const body = await req.json().catch(() => ({}));
    const l = await linkGetir(body.t);
    if (!l) return json({ hata: "Ödeme linki bulunamadı. Linki size gönderen firmayla iletişime geçin." }, 404);
    if (!l.aktif && body.islem !== "durum" && body.islem !== "makbuz_pdf") return json({ hata: "Bu ödeme linki kapatılmış. Yeni link için firmayla iletişime geçin." }, 410);
    const [c] = await rest(`v_cariler?select=unvan,eposta,bakiye_r,bakiye_gr,bakiye_gradde,bakiye_lama&id=eq.${l.cari_id}`);
    const [ay] = await rest("ayarlar?select=firma_adi,odeme_link&id=eq.1").catch(() => [null]);
    const firma = (ay?.firma_adi || "").trim();
    const ol = (ay?.odeme_link || {}) as Record<string, any>;
    // komisyonsuz_taksit: bu taksit sayisina kadar komisyonu firma oder (oran 0); sonrasi linkin komisyon kuralina gore (Müşteri / Cariden)
    const ucretsiz = Math.max(0, Math.min(12, Math.round(Number(l.komisyonsuz_taksit) || 0)));
    const oran = (k: number) => { if (k <= ucretsiz) return 0; const v = Number(ol.oranlar?.[String(k)]); return isFinite(v) && v >= 0 && v < 50 ? v : null; };
    const musteri = l.komisyon === "Müşteri", cariden = l.komisyon === "Cariden";
    // musteri oduyorsa / cariden dusulecekse secilebilecek taksitler (orani tanimli olanlar)
    const secenek = musteri || cariden ? Array.from({ length: l.max_taksit }, (_, i) => i + 1).filter((k) => oran(k) !== null).map((k) => ({ taksit: k, oran: oran(k) })) : [];

    if (body.islem === "bilgi") {
      // bayi portali linki: musteri tek cari gorur, bakiye ve bekleyen siparisler R + GR birlesik (odeme yine linkin hesabina, GR'ye duser)
      // LAMA / GRADDE: portal linki o grubun bakiyesini (R + GR birlesik) gosterir
      const birlesik = String(l.ad || "").startsWith("Bayi portalı #");
      const grup = l.hesap_grubu === "LAMA" ? "LAMA" : "GRADDE";
      const bakiye = l.bakiye_goster ? (birlesik ? Math.round((Number(grup === "LAMA" ? c?.bakiye_lama : c?.bakiye_gradde) || 0) * 100) / 100 : Number(l.fatura_tipi === "GR" ? c?.bakiye_gr : c?.bakiye_r) || 0) : null;
      const odenen = await rest(`odeme_link_odemeleri?select=${ODEME_SEC}&link_id=eq.${l.id}&durum=eq.${encodeURIComponent("Ödendi")}&order=odeme_zamani.desc&limit=20`).catch(() => []);
      // sevk bekleyen siparisler: henuz bakiyeye girmedi; musteri on odeme yapabilsin diye tutari gosterilir (bakiye gosteriliyorsa)
      let bekleyen: { toplam: number; siparisler: { fis: number | null; tarih: string; tutar: number }[] } | null = null;
      if (l.bakiye_goster) {
        const h = await rest(`${birlesik ? "v_cari_ekstre_grup" : "v_cari_ekstre"}?select=siparis_id,borc,alacak&cari_id=eq.${l.cari_id}${birlesik ? `&hesap_grubu=eq.${grup}` : `&fatura_tipi=eq.${l.fatura_tipi === "GR" ? "GR" : "R"}`}&sevk_bekliyor=is.true&siparis_id=not.is.null&limit=2000`).catch(() => []);
        const net = new Map<number, number>();
        for (const x of h as Record<string, any>[]) net.set(x.siparis_id, (net.get(x.siparis_id) || 0) + (Number(x.borc) || 0) - (Number(x.alacak) || 0));
        const ids = [...net.entries()].filter(([, v]) => v > 0.005).map(([k]) => k);
        const sip = ids.length ? await rest(`siparisler?select=id,fis_no,tarih&id=in.(${ids.join(",")})&order=tarih.asc`).catch(() => []) : [];
        const liste = (sip as Record<string, any>[]).map((x) => ({ fis: x.fis_no ?? null, tarih: x.tarih, tutar: Math.round((net.get(x.id) || 0) * 100) / 100 }));
        bekleyen = { toplam: Math.round(liste.reduce((t, x) => t + x.tutar, 0) * 100) / 100, siparisler: liste };
      }
      return json({ firma, unvan: c?.unvan || "", bakiye, bekleyen, grup: birlesik && (grup === "LAMA" || Math.abs(Number(c?.bakiye_lama) || 0) > 0.005) ? grup : null, odemeler: odenen.map(makbuzBilgi), max_taksit: l.max_taksit, aciklama: l.aciklama || "", komisyon: musteri ? "Müşteri" : cariden ? "Cariden" : "Firma", komisyonsuz: musteri || cariden ? Math.min(ucretsiz, l.max_taksit) : 0, secenek,
        iletisim: { web: ol.web || "", telefon: ol.telefon || "", eposta: ol.eposta || "" } });
    }

    if (body.islem === "durum") {
      if (typeof body.cb !== "string" || !/^[a-f0-9]{32}$/.test(body.cb)) return json({ hata: "Geçersiz istek" }, 400);
      const [o] = await rest(`odeme_link_odemeleri?select=${ODEME_SEC}&link_id=eq.${l.id}&callback_id=eq.${body.cb}`);
      if (!o) return json({ durum: "Yok" });
      return json({ durum: o.durum, ...(o.durum === "Ödendi" ? { makbuz: makbuzBilgi(o), firma, unvan: c?.unvan || "" } : {}) });
    }

    if (body.islem === "makbuz_pdf") {
      const no = Math.round(Number(body.no) || 0);
      const [o] = no > 0 ? await rest(`odeme_link_odemeleri?select=id&link_id=eq.${l.id}&makbuz_no=eq.${no}&durum=eq.${encodeURIComponent("Ödendi")}`) : [];
      if (!o) return json({ hata: "Makbuz bulunamadı." }, 404);
      try { return json({ url: await makbuzPdfKaydet(`${l.cari_id}/Makbuz-${no}.pdf`, `Makbuz-${no}.pdf`, body.pdf) }); }
      catch (e) { console.error("makbuz_pdf", e); return json({ hata: "Makbuz kaydedilemedi." }, 400); }
    }

    if (body.islem === "ode") {
      const tutar = Math.round(Number(body.tutar) * 100) / 100;
      if (!isFinite(tutar) || tutar < 1) return json({ hata: "Geçerli bir tutar girin (en az 1 TL)." }, 400);
      if (tutar > 1000000) return json({ hata: "Tek seferde en fazla 1.000.000 TL ödenebilir." }, 400);
      // kotu niyetli cok sayida link acilmasin: link basina saatte 15 deneme
      const son = await rest(`odeme_link_odemeleri?select=id&link_id=eq.${l.id}&olusturma=gte.${new Date(Date.now() - 3600e3).toISOString()}`);
      if (son.length >= 15) return json({ hata: "Çok fazla deneme yapıldı. Lütfen biraz sonra tekrar deneyin." }, 429);
      let taksit: number | null = null, odenecek = tutar, maxTk = l.max_taksit, cariTutar = tutar;
      if (cariden) {
        // musteri yazdigi tutari oder; cariye komisyonu dusulmus tutar yazilir
        taksit = Math.round(Number(body.taksit) || 1);
        const s = secenek.find((x) => x.taksit === taksit);
        if (!s) return json({ hata: "Lütfen geçerli bir ödeme seçeneği seçin." }, 400);
        cariTutar = Math.floor(tutar * (1 - s.oran! / 100) * 100) / 100;
        maxTk = taksit;
      } else if (musteri) {
        taksit = Math.round(Number(body.taksit) || 1);
        const s = secenek.find((x) => x.taksit === taksit);
        if (!s) return json({ hata: "Lütfen geçerli bir ödeme seçeneği seçin." }, 400);
        odenecek = Math.ceil((tutar / (1 - s.oran! / 100)) * 100) / 100;
        maxTk = taksit;
      }
      const a = await magaza();
      const callback_id = rastgele();
      const [od] = await rest("odeme_link_odemeleri", { method: "POST", headers: { Prefer: "return=representation" }, body: JSON.stringify({ link_id: l.id, callback_id, tutar: cariTutar, odenecek, taksit, hizmet_bedeli: Math.round((odenecek - cariTutar) * 100) / 100 }) });
      let name = `${firma || "Cari"} cari hesap ödemesi`.replace(/\s+/g, " ").slice(0, 190);
      if (name.length < 4) name = "Cari hesap ödemesi";
      // "collection" (cari tahsilat) linki: PayTR sayfasinda adet secimi ve teslimat adresi formu cikmaz, tutar degistirilemez
      const epostaOk = (e: unknown) => typeof e === "string" && e.length <= 100 && /^[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}$/.test(e.trim());
      const email = epostaOk(c?.eposta) ? c.eposta.trim() : epostaOk(ol.eposta) ? String(ol.eposta).trim() : `cari${l.cari_id}@example.com`;
      const price = String(Math.round(odenecek * 100)), currency = "TL", max_installment = String(maxTk), link_type = "collection", lang = "tr";
      const paytr_token = await hmac(a.merchant_key, name + price + currency + max_installment + link_type + lang + email + a.merchant_salt);
      const r = await fetch("https://www.paytr.com/odeme/api/link/create", {
        method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded" },
        body: new URLSearchParams({
          merchant_id: a.merchant_id, name, price, currency, max_installment, link_type, lang, email,
          expiry_date: istanbul(new Date(Date.now() + 2 * 3600e3)), callback_link: `${URL_}/functions/v1/cari-odeme`, callback_id, debug_on: "0", paytr_token,
          // taksitler PayTR'de pesin fiyatina: PayTR ayrica vade farki eklemez (musteri komisyonu zaten tutara eklendi)
          ...(maxTk > 1 ? { pft: String(maxTk) } : {}),
        }),
      });
      const t = await r.text();
      let j: Record<string, unknown> = {}; try { j = JSON.parse(t); } catch { /* */ }
      if (j.status !== "success" || !j.link) {
        await rest(`odeme_link_odemeleri?id=eq.${od.id}`, { method: "DELETE" }).catch(() => {});
        console.error("paytr create", t.slice(0, 300));
        return json({ hata: "Ödeme sayfası açılamadı, lütfen tekrar deneyin." }, 502);
      }
      await rest(`odeme_link_odemeleri?id=eq.${od.id}`, { method: "PATCH", body: JSON.stringify({ paytr_link_id: String(j.id), paytr_url: String(j.link) }) });
      return json({ url: j.link, cb: callback_id });
    }
    return json({ hata: "Geçersiz istek" }, 400);
  } catch (e) {
    console.error(e);
    return json({ hata: "Bir hata oluştu, lütfen tekrar deneyin." }, 500);
  }
});
