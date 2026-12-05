/* =====================================================================
   SIPARIS • STOK • CARI  —  tek dosyalik, kutuphanesiz web uygulamasi
   Veri tabani: Supabase (PostgreSQL). Butun hesaplar veri tabanindaki
   gorunum ve fonksiyonlarda yapilir; bu dosya sadece ekranlari cizer.
   ===================================================================== */
'use strict';

const CFG = window.APP_CONFIG;

/* ------------------------------------------------------------------ */
/* Yardimcilar                                                         */
/* ------------------------------------------------------------------ */
const $ = (sel, root = document) => root.querySelector(sel);
const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));
const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const num = (v) => (v === null || v === undefined || v === '' ? 0 : Number(v));
const fmt2 = (v) => num(v).toLocaleString('tr-TR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const PB = { TRY: '₺', USD: '$', EUR: '€', GBP: '£' };
const PB_AD = { TRY: 'TL', USD: 'USD $', EUR: 'EUR €', GBP: 'GBP £' };
const fmtPB = (v, pb) => (!pb || pb === 'TRY' ? fmtTL(v) : num(v).toLocaleString('tr-TR', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + ' ' + PB[pb]);
const tcmbKur = (pb) => num(state?.ayarlar?.doviz_kur?.[pb]) || 0; // TCMB doviz satis, gunde iki kez guncellenir
const sonKur = (pb) => { let v = ''; try { v = JSON.parse(localStorage.getItem('ssc_kur') || '{}')[pb] || ''; } catch {} return v || tcmbKur(pb) || ''; };
const guncelKur = (pb) => tcmbKur(pb) || num(sonKur(pb)) || 0; // tahminlerde once guncel TCMB kuru
const kurHatirla = (pb, k) => { try { const o = JSON.parse(localStorage.getItem('ssc_kur') || '{}'); o[pb] = k; localStorage.setItem('ssc_kur', JSON.stringify(o)); } catch {} };
/* Para birimi + kur alanlari. pb TRY iken kur kapali (1). */
function dovizHtml(id, pb = 'TRY', kur = '') {
  return `<div class="grid2">
    <div class="field"><label>Para birimi</label><select class="input" id="${id}-pb">${Object.keys(PB).map((k) => `<option value="${k}" ${k === pb ? 'selected' : ''}>${PB_AD[k]}</option>`).join('')}</select></div>
    <div class="field"><label id="${id}-kl">Kur (1 ${pb === 'TRY' ? 'birim' : pb} = ? ₺)</label><input class="input" id="${id}-kur" inputmode="decimal" value="${pb === 'TRY' ? '' : (kur === '' ? '' : fmtN(kur))}" placeholder="${pb === 'TRY' ? 'TL için gerekmez' : 'örn. 41,25'}" ${pb === 'TRY' ? 'disabled' : ''}><div class="hint" id="${id}-th"></div></div>
  </div>
  <label class="check" id="${id}-tw" style="margin:-4px 0 10px;${pb === 'TRY' ? 'display:none' : ''}"><input type="checkbox" id="${id}-tcmb" ${kurOto() ? 'checked' : ''}> <span>Kuru her zaman TCMB'den otomatik getir <span class="tiny">(döviz satış kuru)</span></span></label>`;
}
/* "kuru TCMB'den otomatik getir" tercihi cihazda saklanir; acikken doviz secilince kur TCMB'den gelir */
const fmtK = (v) => num(v).toLocaleString('tr-TR', { maximumFractionDigits: 4 }); // kur: TCMB 4 basamak verir
const kurOto = () => { try { return localStorage.getItem('ssc_kur_tcmb') === '1'; } catch { return false; } };
const kurOtoAyarla = (v) => { try { localStorage.setItem('ssc_kur_tcmb', v ? '1' : '0'); } catch {} };
/* TCMB kurunu tazeleyip dondurur (ayarlar gunde iki kez guncellenir; uygulama uzun suredir aciksa yeniden okunur) */
async function tcmbKurTaze(pb) { try { await cache.ayarlar(true); } catch {} return tcmbKur(pb); }
/* get(): {pb, kur} ; kur TRY icin 1, gecersizse NaN */
function bindDoviz(root, id, onChange = () => {}) {
  const sel = $(`#${id}-pb`, root), inp = $(`#${id}-kur`, root), lab = $(`#${id}-kl`, root);
  const get = () => { const pb = sel.value; return { pb, kur: pb === 'TRY' ? 1 : parseNum(inp.value) }; };
  let onceki = get();
  const tw = $(`#${id}-tw`, root), cb = $(`#${id}-tcmb`, root), th = $(`#${id}-th`, root);
  // kur alaninin altinda guncel TCMB kuru ve tek dokunusla kullanma baglantisi
  const ipucu = () => {
    if (!th) return; const pb = sel.value, k = tcmbKur(pb), t = state?.ayarlar?.doviz_kur?.tarih;
    th.innerHTML = pb === 'TRY' || !k ? '' : `TCMB${t ? ' ' + esc(String(t).includes('-') ? fmtD(t) : t) : ''}: <b>${fmtK(k)}</b> ${Math.abs(parseNum(inp.value) - k) < 0.00005 ? '' : '· <a href="#" data-tk>bu kuru kullan</a>'}`;
    const a = th.querySelector('[data-tk]'); if (a) a.onclick = (e) => { e.preventDefault(); tcmbYaz(); };
  };
  const tcmbYaz = async () => {
    const pb = sel.value; if (pb === 'TRY') return;
    const k = await tcmbKurTaze(pb);
    if (sel.value !== pb) return;
    if (!k) { toast('TCMB kuru henüz alınamadı, kuru elle girin', 'err'); return; }
    inp.value = fmtK(k); const yeni = get(); onChange(yeni, onceki); onceki = yeni; ipucu();
  };
  sel.onchange = () => {
    const pb = sel.value;
    inp.disabled = pb === 'TRY'; inp.placeholder = pb === 'TRY' ? 'TL için gerekmez' : 'örn. 41,25';
    inp.value = pb === 'TRY' ? '' : (kurOto() && tcmbKur(pb) ? fmtK(tcmbKur(pb)) : sonKur(pb) ? fmtK(sonKur(pb)) : '');
    lab.textContent = `Kur (1 ${pb === 'TRY' ? 'birim' : pb} = ? ₺)`;
    if (tw) tw.style.display = pb === 'TRY' ? 'none' : '';
    const yeni = get(); onChange(yeni, onceki); onceki = yeni; ipucu();
    if (pb !== 'TRY' && kurOto()) tcmbYaz(); // en guncel kur sunucudan tazelenir
    else if (pb !== 'TRY' && !inp.value) inp.focus();
  };
  inp.oninput = () => { const yeni = get(); onChange(yeni, onceki); onceki = yeni; ipucu(); };
  if (cb) cb.onchange = () => { kurOtoAyarla(cb.checked); if (cb.checked) tcmbYaz(); };
  ipucu();
  // yeni kayitta (kur bos) tercih aciksa TCMB kuru hemen gelir; kayitli kur degistirilmez
  if (kurOto() && sel.value !== 'TRY' && !inp.value.trim()) tcmbYaz();
  return { get, check() { const d = get(); if (d.pb !== 'TRY' && !(d.kur > 0)) { toast(`${d.pb} için kur girin`, 'err'); inp.focus(); return null; } if (d.pb !== 'TRY') kurHatirla(d.pb, d.kur); return d; } };
}
const fmtTL = (v) => num(v).toLocaleString('tr-TR', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + ' ₺';
const fmtN = (v) => num(v).toLocaleString('tr-TR', { maximumFractionDigits: 3 });
const fmtD = (iso) => { if (!iso) return '–'; const [y, m, d] = String(iso).slice(0, 10).split('-'); return `${d}.${m}.${y}`; };
const today = () => { const d = new Date(); d.setMinutes(d.getMinutes() - d.getTimezoneOffset()); return d.toISOString().slice(0, 10); };
const monthStart = () => today().slice(0, 8) + '01';
const norm = (s) => String(s ?? '').toLocaleLowerCase('tr-TR').replace(/ı/g, 'i').normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[-./_#]/g, ''); // aramada "CN1003" = "CN-1003"
/* Turkce sayi okuma: "74.340" = 74340 (nokta binlik), "1.250,50" = 1250.5, "41,5" = 41.5; tek nokta ve 3'ten farkli basamak ("41.5") ondalik sayilir */
const parseNum = (s) => {
  if (s === null || s === undefined) return NaN;
  s = String(s).trim().replace(/\s/g, '').replace(/[₺$€£]/g, '');
  if (!s) return NaN;
  if (s.includes(',')) s = s.replace(/\./g, '').replace(',', '.');
  else if (/^-?\d{1,3}(\.\d{3})+$/.test(s)) s = s.replace(/\./g, '');
  return Number(s);
};
const eq = (v) => 'eq.' + encodeURIComponent(v);
const balCls = (v) => (num(v) > 0.005 ? 'pos' : num(v) < -0.005 ? 'neg' : 'zero');

const ICON = {
  alert: '<path d="M10.3 3.9 1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0z"/><path d="M12 9v4M12 17h.01"/>',
  calc: '<rect x="5" y="2" width="14" height="20" rx="2"/><path d="M8 6h8M8 11h.01M12 11h.01M16 11h.01M8 15h.01M12 15h.01M16 15h.01M8 18h8"/>',
  home: '<path d="M3 10.5 12 3l9 7.5V20a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z"/>',
  order: '<path d="M6 2h9l5 5v14a1 1 0 0 1-1 1H6a1 1 0 0 1-1-1V3a1 1 0 0 1 1-1z"/><path d="M14 2v6h6M9 13h6M9 17h6"/>',
  box: '<path d="M21 8 12 3 3 8v8l9 5 9-5z"/><path d="m3 8 9 5 9-5M12 13v8"/>',
  users: '<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20c.8-3.5 3.4-5.5 6.5-5.5s5.7 2 6.5 5.5"/><circle cx="17" cy="9" r="2.5"/><path d="M16.5 14.6c2.4.2 4.2 1.9 5 4.9"/>',
  chart: '<path d="M4 20V10M10 20V4M16 20v-7M22 20H2"/>',
  gear: '<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/>',
  more: '<circle cx="5" cy="12" r="1.6"/><circle cx="12" cy="12" r="1.6"/><circle cx="19" cy="12" r="1.6"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  back: '<path d="m15 18-6-6 6-6"/>',
  search: '<circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/>',
  truck: '<path d="M1 4h14v12H1zM15 9h4l3 3v4h-7"/><circle cx="5.5" cy="18.5" r="2"/><circle cx="18.5" cy="18.5" r="2"/>',
  cash: '<rect x="2" y="6" width="20" height="12" rx="2"/><circle cx="12" cy="12" r="2.5"/><path d="M6 12h.01M18 12h.01"/>',
  card: '<rect x="2" y="5" width="20" height="14" rx="2"/><path d="M2 10h20M6 15h4"/>',
  inbox: '<path d="M22 12h-6l-2 3h-4l-2-3H2"/><path d="M5.5 5h13L22 12v6a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2v-6z"/>',
  lock: '<rect x="4" y="11" width="16" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/>',
  trash: '<path d="M3 6h18M8 6V4h8v2M19 6l-1 14H6L5 6"/>',
  x: '<path d="M18 6 6 18M6 6l12 12"/>',
  print: '<path d="M6 9V2h12v7M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2"/><rect x="6" y="14" width="12" height="8"/>',
  edit: '<path d="M12 20h9M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z"/>',
  download: '<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4M7 10l5 5 5-5M12 15V3"/>',
  logout: '<path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4M16 17l5-5-5-5M21 12H9"/>',
  list: '<path d="M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01"/>',
  ship: '<path d="M2 20c2 1.2 4 1.2 6 0s4-1.2 6 0 4 1.2 6 0"/><path d="M4.5 17 3 12h18l-1.5 5"/><path d="M6 12V7h9v5M10 7V4h2"/>',
  cal: '<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18M8 3v4M16 3v4"/>',
  factory: '<path d="M3 21V10l6 4V10l6 4V6l6-3v18z"/><path d="M7 17h2M12 17h2M17 17h1"/>'
};
ICON.soru = '<path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/><path d="M9.5 8.5a2.5 2.5 0 1 1 3.5 2.3c-.6.3-1 .8-1 1.5v.2M12 15.5h.01"/>';
ICON.tel = '<path d="M22 16.9v3a2 2 0 0 1-2.2 2 19.8 19.8 0 0 1-8.6-3.1 19.5 19.5 0 0 1-6-6A19.8 19.8 0 0 1 2.1 4.2 2 2 0 0 1 4.1 2h3a2 2 0 0 1 2 1.7c.1.9.4 1.8.7 2.7a2 2 0 0 1-.5 2.1L8 9.8a16 16 0 0 0 6 6l1.3-1.3a2 2 0 0 1 2.1-.4c.9.3 1.8.6 2.7.7a2 2 0 0 1 1.7 2z"/>';
ICON.gider = '<path d="M20 7V5a1 1 0 0 0-1-1H5a2 2 0 0 0 0 4h15a1 1 0 0 1 1 1v4"/><path d="M3 6v12a2 2 0 0 0 2 2h15a1 1 0 0 0 1-1v-4"/><path d="M21 12h-4a2 2 0 0 0 0 4h4z"/>';
ICON.yenile = '<path d="M21 12a9 9 0 1 1-2.64-6.36"/><path d="M21 3v6h-6"/>';
/* ------------------------------------------------------------------ */
/* Ozel notlar: her kayda kendiniz icin not (ekstre / fis / ciktilarda yok) */
/* ------------------------------------------------------------------ */
ICON.not = '<path d="M15 3H5a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V9z"/><path d="M15 3v6h6"/><path d="M7 13h8M7 17h5"/>';
const notAl = (t, id) => (state.notlar && state.notlar[`${t}:${id}`]) || '';
const notKisa = (m, n = 70) => (m.length > n ? m.slice(0, n - 1) + '…' : m);
// satirlarda tiklanabilir kucuk not dugmesi (bos ise silik ikon)
function notIk(t, id) {
  if (!id) return '';
  const m = notAl(t, id);
  return `<button type="button" class="not-ik ${m ? 'var' : ''}" data-notk="${t}:${id}" data-notv="ik" data-notd="${t}:${id}" title="${m ? esc(m) : 'Not ekle (yalnız siz görürsünüz)'}">${icon('not')}${m ? `<span>${esc(notKisa(m))}</span>` : ''}</button>`;
}
// listelerde salt okunur not satiri (varsa)
function notSatir(t, id) {
  const m = notAl(t, id);
  return `<span data-notk="${t}:${id}" data-notv="satir">${m ? `<div class="not-satir">${icon('not')}<span>${esc(notKisa(m, 120))}</span></div>` : ''}</span>`;
}
// detay sayfalarinda not kutusu
function notKart(t, id) {
  const m = notAl(t, id);
  return `<div data-notk="${t}:${id}" data-notv="kart">${m
    ? `<div class="card not-kart"><div class="nk-h">${icon('not')}<b>Notum</b><span class="tiny">yalnız siz görürsünüz · çıktılarda yok</span><a href="#" data-notd="${t}:${id}">Düzenle</a></div><div class="nk-m">${esc(m)}</div></div>`
    : `<div class="not-ekle"><a href="#" data-notd="${t}:${id}">${icon('not')}Not ekle</a> <span class="tiny">yalnız siz görürsünüz; ekstre, fiş ve çıktılarda yer almaz</span></div>`}</div>`;
}
// formlarda not alani
function notAlan(elId, t, id) {
  return `<div class="field"><label>Notum <span class="tiny" style="font-weight:500">yalnız siz görürsünüz; ekstre, fiş ve çıktılarda yer almaz</span></label><textarea class="input" id="${elId}" rows="2" placeholder="Kendiniz için not">${esc(id ? notAl(t, id) : '')}</textarea></div>`;
}
function notDomYenile(t, id) {
  $$(`[data-notk="${t}:${id}"]`).forEach((el) => {
    const v = el.dataset.notv;
    const html = v === 'kart' ? notKart(t, id) : v === 'satir' ? notSatir(t, id) : notIk(t, id);
    el.outerHTML = html;
  });
}
async function notKaydet(t, id, metin) {
  if (!id) return;
  metin = String(metin || '').trim();
  const k = `${t}:${id}`, eski = notAl(t, id);
  if (metin === eski) return;
  state.notlar ||= {};
  if (!metin) {
    await api.del('notlar', `tablo=eq.${encodeURIComponent(t)}&kayit_id=eq.${id}`);
    delete state.notlar[k];
  } else {
    await api.insert('notlar', [{ tablo: t, kayit_id: +id, metin, olusturan: api.session?.user?.id, guncelleme: new Date().toISOString() }], { upsert: true, onConflict: 'olusturan,tablo,kayit_id' });
    state.notlar[k] = metin;
  }
  notDomYenile(t, id);
}
function notDuzenle(t, id) {
  const m0 = notAl(t, id);
  modal({
    title: m0 ? 'Notu düzenle' : 'Not ekle',
    body: `<p class="tiny" style="margin-top:0">Bu not yalnız sizin hesabınızda görünür. Müşteriye giden ekstre, fiş, makbuz ve çıktılarda yer almaz.</p>
      <textarea class="input" id="nt-m" rows="5" placeholder="Notunuz…">${esc(m0)}</textarea>`,
    foot: `${m0 ? `<button class="btn red" id="nt-sil">${icon('trash')}Sil</button>` : ''}<button class="btn" data-close>Vazgeç</button><button class="btn primary" id="nt-ok">Kaydet</button>`,
    onMount: (m) => {
      setTimeout(() => $('#nt-m', m.el).focus(), 60);
      $('#nt-ok', m.el).onclick = async (e) => { try { await busy(e.currentTarget, () => notKaydet(t, id, $('#nt-m', m.el).value)); m.close(); toast('Not kaydedildi', 'ok'); } catch (err) { fail(err); } };
      $('#nt-sil', m.el)?.addEventListener('click', async (e) => { try { await busy(e.currentTarget, () => notKaydet(t, id, '')); m.close(); toast('Not silindi', 'ok'); } catch (err) { fail(err); } });
    }
  });
}
// not dugmeleri satirin kendi tiklamasini tetiklemesin: yakalama asamasinda karsila
document.addEventListener('click', (e) => {
  const b = e.target.closest?.('[data-notd]'); if (!b) return;
  e.preventDefault(); e.stopPropagation();
  const [t, id] = b.dataset.notd.split(':'); notDuzenle(t, +id);
}, true);
const icon = (n) => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${ICON[n] || ''}</svg>`;

/* Gorunum ve dil (cihaza ozel, Ayarlar > Gorunum ve dil) */
const yerelAl = (k, v) => { try { return localStorage.getItem(k) || v; } catch { return v; } };
const yerelYaz = (k, v) => { try { v ? localStorage.setItem(k, v) : localStorage.removeItem(k); } catch { /* */ } };
const dilEn = () => yerelAl('ssc_dil', 'tr') === 'en';
function temaUygula() {
  const t = yerelAl('ssc_tema', 'acik');
  const koyu = t === 'koyu' || (t === 'sistem' && window.matchMedia('(prefers-color-scheme: dark)').matches);
  document.documentElement.classList.toggle('koyu', koyu);
}
temaUygula();
try { window.matchMedia('(prefers-color-scheme: dark)').addEventListener('change', temaUygula); } catch {}

/* Ingilizce arayuz: ekrana yazilan Turkce metinler (ceviri-en.js sozlugu) yerinde Ingilizceye cevrilir.
   Tam eslesme once, sonra icinde sayi/isim gecen kaliplar. Kullanici verisi (urun, cari adi, notlar) ve
   musteriye giden ciktilar (canvas ile cizilen fis/ekstre) degismez. */
const CEV = (() => {
  if (!dilEn() || !window.CEVIRI_EN) return null;
  document.documentElement.lang = 'en';
  return { d: new Map(Object.entries(window.CEVIRI_EN.d)), p: window.CEVIRI_EN.p.map(([re, en, lit]) => [new RegExp('^' + re + '$'), en, lit]) };
})();
const HARF_RE = /[A-Za-zÇĞİÖŞÜçğıöşü]{2}/;
function cevir(t) {
  if (!CEV || !t) return t;
  const k = t.trim(); if (!k || !HARF_RE.test(k)) return t;
  let r = CEV.d.get(k);
  if (r === undefined) {
    for (const [re, en, lit] of CEV.p) {
      if (lit && !k.includes(lit)) continue;
      const m = re.exec(k);
      if (m) { r = en.replace(/\{(\d+)\}/g, (_, i) => { const g = m[+i + 1] ?? ''; return CEV.d.get(g.trim()) ?? cevir(g); }); break; }
    }
  }
  if (r === undefined && !cevir._ic) {
    // " · " ile birlesmis parcalar tek tek; tarihlerdeki ay / gun adlari
    cevir._ic = true;
    try {
      if (k.includes(' · ')) { const y = k.split(' · ').map((x) => cevir(x)).join(' · '); if (y !== k) r = y; }
      if (r === undefined) { const m = /^(.+?)\s(\(.+\))$/.exec(k); if (m) { const y = `${cevir(m[1])} ${cevir(m[2])}`; if (y !== k) r = y; } }
      if (r === undefined) { const m = /^([·:,;]\s*)?(.+?)(\s*[·:,;])?$/.exec(k); if (m && (m[1] || m[3])) { const y = cevir(m[2]); if (y !== m[2]) r = (m[1] || '') + y + (m[3] || ''); } }
      if (r === undefined && /\d/.test(k)) { const y = k.replace(AY_GUN_RE, (w) => AY_GUN[w] || w); if (y !== k) r = y; }
    } finally { cevir._ic = false; }
  }
  return r === undefined ? t : t.replace(k, r);
}
const AY_GUN = { Ocak: 'January', Şubat: 'February', Mart: 'March', Nisan: 'April', Mayıs: 'May', Haziran: 'June', Temmuz: 'July', Ağustos: 'August', Eylül: 'September', Ekim: 'October', Kasım: 'November', Aralık: 'December',
  Oca: 'Jan', Şub: 'Feb', Mar: 'Mar', Nis: 'Apr', May: 'May', Haz: 'Jun', Tem: 'Jul', Ağu: 'Aug', Eyl: 'Sep', Eki: 'Oct', Kas: 'Nov', Ara: 'Dec',
  Pazartesi: 'Monday', Salı: 'Tuesday', Çarşamba: 'Wednesday', Perşembe: 'Thursday', Cuma: 'Friday', Cumartesi: 'Saturday', Pazar: 'Sunday', Pzt: 'Mon', Sal: 'Tue', Çar: 'Wed', Per: 'Thu', Cum: 'Fri', Cmt: 'Sat', Paz: 'Sun' };
const AY_GUN_RE = new RegExp(`(?<![\\wçğıöşüÇĞİÖŞÜ])(${Object.keys(AY_GUN).sort((a, b) => b.length - a.length).join('|')})(?![\\wçğıöşüÇĞİÖŞÜ])`, 'g');
const CEV_ATR = ['placeholder', 'title', 'aria-label'];
function cevirAgac(kok) {
  if (!CEV || !kok) return;
  if (kok.nodeType === 3) { const p = kok.parentNode; if (p && !/^(SCRIPT|STYLE|TEXTAREA)$/.test(p.nodeName) && !p.closest?.('[data-cevirme]')) { const v = cevir(kok.data); if (v !== kok.data) kok.data = v; } return; }
  if (kok.nodeType !== 1 || /^(SCRIPT|STYLE)$/.test(kok.nodeName) || kok.closest('[data-cevirme]')) return;
  const elle = (el) => { for (const a of CEV_ATR) { const v = el.getAttribute(a); if (v) { const y = cevir(v); if (y !== v) el.setAttribute(a, y); } } };
  const w = document.createTreeWalker(kok, NodeFilter.SHOW_TEXT | NodeFilter.SHOW_ELEMENT, { acceptNode: (n) => { if (n.nodeType !== 1) return NodeFilter.FILTER_ACCEPT; if (n.hasAttribute('data-cevirme') || /^(SCRIPT|STYLE)$/.test(n.nodeName)) return NodeFilter.FILTER_REJECT; if (n.nodeName === 'TEXTAREA') { elle(n); return NodeFilter.FILTER_REJECT; } return NodeFilter.FILTER_ACCEPT; } });
  elle(kok);
  for (let n = w.nextNode(); n; n = w.nextNode()) {
    if (n.nodeType === 3) { const v = cevir(n.data); if (v !== n.data) n.data = v; } else elle(n);
  }
}
if (CEV) {
  const baslat = () => {
    cevirAgac(document.body);
    new MutationObserver((ms) => {
      for (const m of ms) {
        if (m.type === 'characterData') cevirAgac(m.target);
        else if (m.type === 'attributes') { const v = m.target.getAttribute(m.attributeName); if (v) { const y = cevir(v); if (y !== v) m.target.setAttribute(m.attributeName, y); } }
        else m.addedNodes.forEach(cevirAgac);
      }
    }).observe(document.body, { childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: CEV_ATR });
    const tt = () => { const y = cevir(document.title); if (y !== document.title) document.title = y; };
    tt(); new MutationObserver(tt).observe(document.querySelector('title'), { childList: true });
  };
  document.body ? baslat() : document.addEventListener('DOMContentLoaded', baslat);
}

/* ------------------------------------------------------------------ */
/* Cevrimdisi calisma: okunan veriler bu cihazda saklanir (IndexedDB), internet yokken oradan gosterilir.
   Internet yokken yapilan degisiklikler sirayla kuyruga yazilir; baglanti gelince kullaniciya sorulur ve onaylarsa
   ayni sirayla sunucuya gonderilir. Cevrimdisi olusan kayitlara gecici (eksi) numara verilir; gonderirken gercek
   numarayla degistirilir, bu yuzden ayni kayda bagli sonraki islemler de dogru kayda gider. */
/* ------------------------------------------------------------------ */
const OKUMA_RPC = new Set(['cin_maliyet', 'entegrasyon_alanlar', 'kar_raporu', 'panel_ozet', 'sermaye_ozet', 'siparis_maliyet', 'yedek_tam']);
const GECICI_RE = /-1\d{9}/g; // gecici numaralar: -1000000001, -1000000002 ...
const cevrim = {
  _db: null, cevrimdisi: !navigator.onLine,
  idb() {
    return this._db ||= new Promise((ok, no) => { const r = indexedDB.open('ssc_cevrimdisi', 1); r.onupgradeneeded = () => r.result.createObjectStore('veri'); r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); });
  },
  async sakla(k, v) { try { const db = await this.idb(); db.transaction('veri', 'readwrite').objectStore('veri').put({ v, t: Date.now() }, k); } catch {} },
  async getir(k) { try { const db = await this.idb(); return await new Promise((ok) => { const r = db.transaction('veri').objectStore('veri').get(k); r.onsuccess = () => ok(r.result || null); r.onerror = () => ok(null); }); } catch { return null; } },
  kuyruk() { try { return JSON.parse(localStorage.getItem('ssc_kuyruk') || '[]'); } catch { return []; } },
  kuyrukYaz(q) { try { q.length ? localStorage.setItem('ssc_kuyruk', JSON.stringify(q)) : localStorage.removeItem('ssc_kuyruk'); } catch {} cevrimSerit(); },
  gecici() { let n = 0; try { n = +(localStorage.getItem('ssc_gecici_no') || 0) + 1; localStorage.setItem('ssc_gecici_no', n); } catch { n = Date.now() % 1e6; } return -(1000000000 + (n % 999999999)); },
  durum(cevrimdisi) { if (this.cevrimdisi !== cevrimdisi) { this.cevrimdisi = cevrimdisi; cevrimSerit(); if (!cevrimdisi) setTimeout(cevrimOnay, 300); } },
  ekle(method, path, opts) {
    const q = this.kuyruk(), it = { method, path, body: opts.body, prefer: opts.prefer, t: Date.now() };
    let sonuc;
    if (method === 'POST' && !path.startsWith('rpc/')) {
      const rows = Array.isArray(opts.body) ? opts.body : [opts.body];
      it.gecici = rows.map((r) => (r && r.id != null ? null : this.gecici()));
      sonuc = rows.map((r, i) => ({ ...r, id: r && r.id != null ? r.id : it.gecici[i] }));
    } else if (method === 'PATCH') {
      const id = /(?:^|[?&])id=eq\.(-?\d+)/.exec(path)?.[1];
      sonuc = [{ ...(opts.body || {}), ...(id ? { id: +id } : {}) }];
    } else if (method === 'DELETE') sonuc = [];
    else { it.gecici = [this.gecici()]; sonuc = { id: it.gecici[0], fis_no: '—', cevrimdisi: true }; }
    q.push(it); this.kuyrukYaz(q);
    if (!this._uyarildi || Date.now() - this._uyarildi > 15000) { this._uyarildi = Date.now(); setTimeout(() => toast(this.cevrimdisi ? 'İnternet yok: değişiklik bu cihazda saklandı. Bağlantı gelince kaydetmeniz sorulacak.' : 'Bekleyen çevrimdışı değişiklikler var: bu değişiklik de onlarla birlikte kaydedilecek.', 'ok'), 50); }
    return sonuc;
  },
  async gonder() {
    const q = this.kuyruk(); let es = {}; try { es = JSON.parse(localStorage.getItem('ssc_gecici_es') || '{}'); } catch {}
    const deg = (x) => x.replace(GECICI_RE, (m) => (es[m] != null ? String(es[m]) : m));
    while (q.length) {
      const it = q[0];
      if (GECICI_RE.test(deg(it.path)) && (GECICI_RE.lastIndex = 0, true)) { GECICI_RE.lastIndex = 0; throw new Error('Bağlı olduğu kayıt kaydedilemediği için bu değişiklik gönderilemiyor.'); }
      GECICI_RE.lastIndex = 0;
      const body = it.body === undefined ? undefined : JSON.parse(deg(JSON.stringify(it.body)));
      const r = await api.req(it.method, deg(it.path), { body, prefer: it.prefer, _gonder: true });
      if (it.gecici) {
        if (it.path.startsWith('rpc/')) { const gid = r && typeof r === 'object' ? r.id : typeof r === 'number' ? r : null; if (gid != null) es[it.gecici[0]] = gid; }
        else (Array.isArray(r) ? r : []).forEach((row, i) => { if (it.gecici[i] != null && row?.id != null) es[it.gecici[i]] = row.id; });
      }
      q.shift(); this.kuyrukYaz(q); try { localStorage.setItem('ssc_gecici_es', JSON.stringify(es)); } catch {}
    }
    try { localStorage.removeItem('ssc_gecici_es'); } catch {}
  }
};
const TABLO_AD = { siparisler: 'Sipariş', siparis_kalemleri: 'Sipariş kalemi', cari_hareketler: 'Cari hareketi', cariler: 'Cari', urunler: 'Ürün', stok_hareketleri: 'Stok hareketi', kasa: 'Kasa', kasa_hareketleri: 'Kasa hareketi', nakit_girisleri: 'Çek / ödeme', odeme_plani: 'Ödeme planı', cin_siparisler: 'İthalat siparişi', cin_kalemler: 'İthalat kalemi', musteri_fiyatlari: 'Müşteri fiyatı', notlar: 'Not', fabrikalar: 'Fabrika', platform_siparisler: 'Platform siparişi', ayarlar: 'Ayarlar' };
const RPC_AD = { siparis_kaydet: 'Yeni sipariş', siparis_guncelle: 'Sipariş düzenleme', siparis_sevk: 'Sipariş sevki', siparis_iptal: 'Sipariş iptali', siparis_iskonto: 'Sipariş iskontosu', siparis_doviz: 'Sipariş döviz bilgisi', taksit_tahsil: 'Taksit tahsilatı', platform_urun_sec: 'Platform ürün eşleştirme', platform_siparis_aktar: 'Platform siparişi aktarma', platform_siparis_bagla: 'Platform siparişi bağlama', platform_siparis_bagla_kaldir: 'Platform bağlantısı kaldırma', platform_iade_teslim: 'İade teslim alma', paytr_eslestir: 'PayTR eşleştirme', paytr_eslesme_kaldir: 'PayTR eşleşme kaldırma', entegrasyon_kaydet: 'Entegrasyon ayarı' };
function kuyrukAciklama(it) {
  if (it.path.startsWith('rpc/')) return RPC_AD[it.path.slice(4)] || it.path.slice(4);
  const t = it.path.split('?')[0], ad = TABLO_AD[t] || t;
  return `${ad} · ${it.method === 'POST' ? 'yeni kayıt' : it.method === 'PATCH' ? 'değişiklik' : 'silme'}`;
}
function cevrimSerit() {
  let el = document.getElementById('cv-serit');
  const n = cevrim.kuyruk().length;
  if (!cevrim.cevrimdisi && !n) { el?.remove(); return; }
  if (!el) { el = document.createElement('div'); el.id = 'cv-serit'; document.body.appendChild(el); }
  el.className = cevrim.cevrimdisi ? 'off' : 'bek';
  el.innerHTML = cevrim.cevrimdisi ? `<b>Çevrimdışı</b> · son kaydedilen verilerle çalışıyorsunuz${n ? ` · <b>${n}</b> değişiklik bu cihazda bekliyor` : ''}`
    : `<b>${n}</b> çevrimdışı değişiklik kaydedilmeyi bekliyor <button type="button" class="btn sm" id="cv-bak">Gözden geçir</button>`;
  el.querySelector('#cv-bak')?.addEventListener('click', () => cevrimOnay(true));
}
function cevrimOnay(elle = false) {
  const q = cevrim.kuyruk();
  if (!q.length || cevrim.cevrimdisi || document.getElementById('cv-ok') || !api.session) return;
  if (!elle && document.querySelector('#modal-root .overlay')) { setTimeout(cevrimOnay, 4000); return; } // acik bir pencere varsa kapanmasini bekle
  modal({
    title: 'İnternet geri geldi',
    body: `<p style="margin-top:0">Çevrimdışıyken bu cihazda <b>${q.length}</b> değişiklik yaptınız. Sunucuya kaydedilsin mi?</p>
      <div class="table-wrap" style="max-height:44vh;overflow:auto"><table class="tbl"><tbody>${q.map((it, i) => `<tr><td class="tiny" style="white-space:nowrap">${i + 1}. ${new Date(it.t).toLocaleString(dilEn() ? 'en-GB' : 'tr-TR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })}</td><td>${esc(kuyrukAciklama(it))}</td></tr>`).join('')}</tbody></table></div>
      <p class="tiny">Değişiklikler yaptığınız sırayla gönderilir. Bu arada başka cihazdan aynı kayıtlar değiştirildiyse son gönderilen geçerli olur.</p>`,
    foot: `<button class="btn red" id="cv-sil" style="margin-right:auto">${icon('trash')}Vazgeç, sil</button><button class="btn" data-close>Sonra</button><button class="btn primary" id="cv-ok">Kaydet</button>`,
    onMount: (m) => {
      $('#cv-ok', m.el).onclick = async (e) => {
        try { await busy(e.currentTarget, () => cevrim.gonder()); m.close(); cache.dirty('ayarlar', 'urunler', 'cariler', 'notlar'); toast('Çevrimdışı değişiklikler kaydedildi', 'ok'); render(); }
        catch (err) {
          const k = cevrim.kuyruk(); cevrimSerit();
          m.close();
          if (await confirmBox('Bir değişiklik kaydedilemedi', `<b>${esc(k[0] ? kuyrukAciklama(k[0]) : '')}</b>: ${esc(err.message)}<br><br>${k.length} değişiklik bekliyor. Bu değişikliği atlayıp kalanları göndermek ister misiniz?`, 'Bunu atla')) { k.shift(); cevrim.kuyrukYaz(k); cevrimOnay(true); }
        }
      };
      $('#cv-sil', m.el).onclick = async () => {
        if (!await confirmBox('Değişiklikler silinsin mi?', `Çevrimdışıyken yapılan ${q.length} değişiklik sunucuya gönderilmeden silinecek. Bu geri alınamaz.`, 'Sil', true)) return;
        cevrim.kuyrukYaz([]); try { localStorage.removeItem('ssc_gecici_es'); } catch {} m.close(); toast('Bekleyen değişiklikler silindi', 'ok'); render();
      };
    }
  });
}
window.addEventListener('online', () => { cevrim.durum(false); });
window.addEventListener('offline', () => { cevrim.durum(true); });
// tarayicinin "cevrimici" bildirimi her zaman dogru degil: bekleyen degisiklik varken arada sunucuyu yokla
setInterval(() => { if (cevrim.kuyruk().length && cevrim.cevrimdisi && navigator.onLine) fetch(`${CFG.url}/rest/v1/`, { method: 'HEAD', headers: { apikey: CFG.key } }).then(() => cevrim.durum(false)).catch(() => {}); }, 20000);

/* ------------------------------------------------------------------ */
/* Supabase istemcisi (kutuphanesiz)                                    */
/* ------------------------------------------------------------------ */
const api = {
  session: null,
  load() { try { this.session = JSON.parse(localStorage.getItem('ssc_session') || 'null'); } catch { this.session = null; } },
  save(s) {
    this.session = s;
    try { s ? localStorage.setItem('ssc_session', JSON.stringify(s)) : localStorage.removeItem('ssc_session'); } catch {}
  },
  async auth(path, body) {
    const r = await fetch(`${CFG.url}/auth/v1/${path}`, {
      method: 'POST', headers: { apikey: CFG.key, 'Content-Type': 'application/json' }, body: JSON.stringify(body)
    });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(trAuthErr(j.error_description || j.msg || j.message || j.error || 'Giriş yapılamadı'));
    return j;
  },
  keep(j) {
    if (!j.access_token) return false;
    this.save({ access_token: j.access_token, refresh_token: j.refresh_token, expires_at: Date.now() + (j.expires_in || 3600) * 1000, user: j.user });
    return true;
  },
  async login(email, password) { this.keep(await this.auth('token?grant_type=password', { email, password })); },
  async signup(email, password, ad) { const j = await this.auth('signup', { email, password, data: { ad } }); return this.keep(j); },
  async refresh() {
    if (!this.session?.refresh_token) throw new Error('Oturum süresi doldu');
    if (!this._ref) this._ref = this.auth('token?grant_type=refresh_token', { refresh_token: this.session.refresh_token })
      .then((j) => { this.keep(j); }).finally(() => { this._ref = null; });
    return this._ref;
  },
  async logout() {
    const t = this.session?.access_token;
    this.save(null);
    if (t) fetch(`${CFG.url}/auth/v1/logout`, { method: 'POST', headers: { apikey: CFG.key, Authorization: `Bearer ${t}` } }).catch(() => {});
  },
  async req(method, path, { body, prefer, _gonder } = {}, retried = false) {
    const okuma = method === 'GET' || (method === 'POST' && path.startsWith('rpc/') && OKUMA_RPC.has(path.slice(4).split('?')[0]));
    const anahtar = `${method} ${path}${method === 'GET' ? '' : ' ' + JSON.stringify(body ?? null)}`;
    const cevrimdisi = async () => {
      cevrim.durum(true);
      if (okuma) { const c = await cevrim.getir(anahtar); if (c) return c.v; throw new Error('İnternet yok ve bu bilgi bu cihazda daha önce açılmamış. Bağlantı gelince tekrar deneyin.'); }
      return cevrim.ekle(method, path, { body, prefer });
    };
    if (!okuma && !_gonder && cevrim.kuyruk().length) return cevrim.ekle(method, path, { body, prefer }); // sira bozulmasin
    if (!navigator.onLine) return cevrimdisi();
    if (this.session && this.session.expires_at - Date.now() < 60000) {
      try { await this.refresh(); }
      catch (e) { if (e instanceof TypeError || !navigator.onLine) return cevrimdisi(); this.save(null); location.hash = '#/'; render(); throw new Error('Oturum süresi doldu, tekrar giriş yapın'); }
    }
    const headers = { apikey: CFG.key, 'Content-Type': 'application/json' };
    if (this.session) headers.Authorization = `Bearer ${this.session.access_token}`;
    if (prefer) headers.Prefer = prefer;
    let r;
    try { r = await fetch(`${CFG.url}/rest/v1/${path}`, { method, headers, body: body === undefined ? undefined : JSON.stringify(body) }); }
    catch { if (_gonder) throw new Error('Sunucuya ulaşılamadı. İnternet bağlantınızı kontrol edin.'); return cevrimdisi(); }
    if (r.status === 401 && !retried && this.session) { await this.refresh().catch(() => {}); return this.req(method, path, { body, prefer, _gonder }, true); }
    const txt = await r.text();
    const j = txt ? JSON.parse(txt) : null;
    if (!r.ok) throw new Error(trDbErr(j));
    if (cevrim.cevrimdisi) cevrim.durum(false);
    if (okuma) cevrim.sakla(anahtar, j);
    return j;
  },
  get(table, query = 'select=*') { return this.req('GET', `${table}?${query}`); },
  /* Storage / Edge Function istekleri (oturum anahtariyla) */
  async raw(path, opts = {}) {
    if (this.session && this.session.expires_at - Date.now() < 60000) await this.refresh().catch(() => {});
    const headers = { apikey: CFG.key, ...(opts.headers || {}) };
    if (this.session) headers.Authorization = `Bearer ${this.session.access_token}`;
    let r;
    if (!navigator.onLine) { cevrim.durum(true); throw new Error('Bu işlem için internet gerekli.'); }
    try { r = await fetch(`${CFG.url}/${path}`, { ...opts, headers }); } catch { throw new Error('Sunucuya ulaşılamadı. Bu işlem için internet gerekli.'); }
    if (!r.ok) { const t = await r.text(); let m = t; try { const j = JSON.parse(t); m = j.hata || j.message || j.error || t; } catch {} throw new Error(m || `Hata ${r.status}`); }
    return r;
  },
  insert(table, rows, { upsert = false, onConflict = '' } = {}) {
    const q = onConflict ? `?on_conflict=${onConflict}` : '';
    return this.req('POST', table + q, { body: rows, prefer: 'return=representation' + (upsert ? ',resolution=merge-duplicates' : '') });
  },
  update(table, match, patch) { return this.req('PATCH', `${table}?${match}`, { body: patch, prefer: 'return=representation' }); },
  del(table, match) { return this.req('DELETE', `${table}?${match}`, { prefer: 'return=representation' }); },
  rpc(fn, args = {}) { return this.req('POST', `rpc/${fn}`, { body: args }); }
};

function trAuthErr(m) {
  if (/invalid login credentials/i.test(m)) return 'E-posta veya şifre hatalı.';
  if (/email not confirmed/i.test(m)) return 'E-posta adresi henüz onaylanmamış. Gelen kutunuzdaki onay bağlantısına tıklayın.';
  if (/already registered/i.test(m)) return 'Bu e-posta ile zaten bir hesap var. Giriş yapın.';
  if (/password should be at least/i.test(m)) return 'Şifre en az 6 karakter olmalı.';
  if (/signups not allowed/i.test(m)) return 'Yeni kayıt kapalı. Yöneticinizden hesap isteyin.';
  return m;
}
function trDbErr(j) {
  const m = j?.message || 'İşlem yapılamadı';
  if (j?.code === '23505') return 'Bu isim/kod ile zaten bir kayıt var.';
  if (j?.code === '23503') return 'Bu kayıt başka kayıtlarda kullanıldığı için silinemez.';
  if (j?.code === '42501' || /row-level security/i.test(m)) return 'Bu işlem için yetkiniz yok.';
  if (j?.code === '23514') return 'Girilen değer geçersiz (negatif ya da izin verilmeyen bir değer).';
  return m;
}

/* ------------------------------------------------------------------ */
/* Uygulama durumu ve onbellek                                          */
/* ------------------------------------------------------------------ */
const state = { profil: null, ayarlar: null, urunler: null, cariler: null, notlar: null, ui: {} };
const cache = {
  async ayarlar(force) { if (force || !state.ayarlar) state.ayarlar = (await api.get('ayarlar', 'select=*&id=eq.1'))[0]; return state.ayarlar; },
  async urunler(force) { if (force || !state.urunler) state.urunler = await api.get('v_stok', 'select=*&order=ad.asc&limit=10000'); return state.urunler; },
  async cariler(force) { if (force || !state.cariler) state.cariler = await api.get('v_cariler', 'select=*&order=unvan.asc&limit=10000'); return state.cariler; },
  async notlar(force) { if (force || !state.notlar) { try { const r = await api.get('notlar', 'select=tablo,kayit_id,metin&limit=50000'); state.notlar = Object.fromEntries(r.map((n) => [`${n.tablo}:${n.kayit_id}`, n.metin])); } catch { state.notlar = {}; } } return state.notlar; },
  dirty(...k) { k.forEach((x) => { state[x] = null; }); }
};
const isAdmin = () => state.profil?.rol === 'admin';

/* ------------------------------------------------------------------ */
/* Bildirim, modal, onay                                                */
/* ------------------------------------------------------------------ */
function toast(msg, type = '') {
  const el = document.createElement('div');
  el.className = 'toast ' + type; el.textContent = msg;
  $('#toast-root').appendChild(el);
  setTimeout(() => el.remove(), type === 'err' ? 5000 : 2800);
}
function fail(e) { console.error(e); toast(e.message || String(e), 'err'); }

function modal({ title, body, foot = '', onMount, onClose, wide = false }) {
  const ov = document.createElement('div');
  ov.className = 'overlay';
  // pencere disina tiklamak kapatmaz (yazilanlar kaybolmasin); alt tarafta Vazgec/Kapat varsa ustteki X de gizlenir
  const altKapat = /data-close/.test(foot);
  ov.innerHTML = `<div class="sheet" style="${wide ? 'max-width:900px' : ''}">
      <div class="sh-head"><h3>${esc(title)}</h3>${altKapat ? '' : `<button class="icon-btn" data-close>${icon('x')}</button>`}</div>
      <div class="sh-body">${body}</div>${foot ? `<div class="sh-foot">${foot}</div>` : ''}</div>`;
  const close = () => { ov.remove(); if (!$('#modal-root .overlay')) document.body.style.overflow = ''; onClose && onClose(); };
  ov.addEventListener('click', (e) => { if (e.target.closest('[data-close]')) close(); });
  $('#modal-root').appendChild(ov);
  document.body.style.overflow = 'hidden';
  const ctx = { el: ov, close };
  onMount && onMount(ctx);
  const f = $('input:not([type=hidden]):not([readonly]), select, textarea', ov);
  if (f && window.matchMedia('(min-width: 700px)').matches) setTimeout(() => f.focus(), 60);
  return ctx;
}
function confirmBox(title, text, okText = 'Onayla', danger = false) {
  return new Promise((res) => {
    modal({
      title, body: `<p style="margin:0 0 6px">${text}</p>`,
      foot: `<button class="btn" data-close>Vazgeç</button><button class="btn ${danger ? 'red' : 'primary'}" id="cfm-ok">${esc(okText)}</button>`,
      onMount: (m) => {
        $('#cfm-ok', m.el).onclick = () => { m.close(); res(true); };
        m.el.addEventListener('click', (e) => { if (e.target.closest('[data-close]')) res(false); });
      }
    });
  });
}
async function busy(btn, fn) {
  if (!btn) return fn(); // e.currentTarget bir await'ten sonra null olur; buton yoksa sadece isi yap
  const t = btn.innerHTML; btn.disabled = true; btn.innerHTML = 'Kaydediliyor…';
  try { return await fn(); } finally { btn.disabled = false; btn.innerHTML = t; }
}

/* Otomatik tamamlama (cari / urun secici) */
function picker(input, { items, label, sub, onPick, onAdd, addText = 'Yeni ekle', max = 40 }) {
  const wrap = input.closest('.picker');
  let dd = null, hl = -1, list = [];
  const close = () => { dd?.remove(); dd = null; hl = -1; };
  const open = () => {
    const q = norm(input.value);
    const all = typeof items === 'function' ? items() : items;
    list = (q ? all.filter((it) => norm(label(it) + ' ' + (sub ? sub(it) : '')).includes(q)) : all).slice(0, max);
    close();
    dd = document.createElement('div'); dd.className = 'dd';
    dd.innerHTML = list.map((it, i) => `<div class="opt" data-i="${i}"><div class="o1">${esc(label(it))}</div>${sub ? `<div class="o2">${sub(it)}</div>` : ''}</div>`).join('')
      + (onAdd ? `<div class="opt add" data-add>＋ ${esc(addText)}${input.value ? `: “${esc(input.value)}”` : ''}</div>` : '')
      + (!list.length && !onAdd ? '<div class="opt tiny">Sonuç yok</div>' : '');
    dd.addEventListener('mousedown', (e) => e.preventDefault());
    dd.addEventListener('click', (e) => {
      const o = e.target.closest('.opt'); if (!o) return;
      if (o.hasAttribute('data-add')) { const v = input.value; close(); onAdd(v); return; }
      if (o.dataset.i !== undefined) { const it = list[+o.dataset.i]; close(); onPick(it); }
    });
    wrap.appendChild(dd);
  };
  input.addEventListener('focus', open);
  input.addEventListener('input', open);
  input.addEventListener('blur', () => setTimeout(close, 150));
  input.addEventListener('keydown', (e) => {
    if (!dd) return;
    const opts = $$('.opt[data-i]', dd);
    if (e.key === 'ArrowDown') { hl = Math.min(hl + 1, opts.length - 1); }
    else if (e.key === 'ArrowUp') { hl = Math.max(hl - 1, 0); }
    else if (e.key === 'Enter') { e.preventDefault(); if (hl >= 0) { const it = list[hl]; close(); onPick(it); } return; }
    else if (e.key === 'Escape') { close(); return; }
    else return;
    e.preventDefault(); opts.forEach((o, i) => o.classList.toggle('hl', i === hl)); opts[hl]?.scrollIntoView({ block: 'nearest' });
  });
}

/* ------------------------------------------------------------------ */
/* Iskelet, menu, yonlendirme                                           */
/* ------------------------------------------------------------------ */
const NAV = [
  { h: '#/', k: 'home', t: 'Ana Sayfa', i: 'home' },
  { h: '#/ajanda', k: 'ajanda', t: 'Notlar & Hatırlatmalar', i: 'bell', side: true },
  { h: '#/siparisler', k: 'siparis', t: 'Siparişler', i: 'order' },
  { h: '#/sorular', k: 'soru', t: 'Müşteri soruları', i: 'soru', side: true, sub: true },
  { h: '#/stok', k: 'stok', t: 'Stok', i: 'box' },
  { h: '#/cariler', k: 'cari', t: 'Cariler', i: 'users' },
  { h: '#/b2b', k: 'b2b', t: 'Bayi portalı', i: 'users', side: true, sub: true },
  { h: '#/fiyat-listeleri', k: 'fiyat', t: 'Fiyat listeleri', i: 'list', side: true },
  { h: '#/cin', k: 'cin', t: 'İthalat', i: 'ship', side: true },
  { h: '#/vergi-simulator', k: 'vsim', t: 'Vergi simülatörü', i: 'calc', side: true, sub: true },
  { h: '#/gtip', k: 'gtip', t: 'GTİP / vergi oranları', i: 'list', side: true, sub: true },
  { h: '#/odemeler', k: 'odeme', t: 'Ödemeler', i: 'cash', side: true },
  { h: '#/paytr', k: 'paytr', t: 'PayTR tahsilatları', i: 'card', side: true, sub: true },
  { h: '#/giderler', k: 'gider', t: 'Gelir / Gider', i: 'gider', side: true },
  { h: '#/raporlar', k: 'rapor', t: 'Raporlar', i: 'chart', side: true },
  { h: '#/ayarlar', k: 'ayar', t: 'Ayarlar', i: 'gear', side: true },
  { h: '#/daha', k: 'daha', t: 'Daha', i: 'more', bottom: true }
];
const ROUTES = [
  [/^#\/?$/, 'home', viewHome],
  [/^#\/siparisler$/, 'siparis', viewSiparisler],
  [/^#\/siparis\/yeni\?cin=(\d+)$/, 'siparis', (cid) => viewSiparisYeni(null, null, cid)],
  [/^#\/siparis\/yeni(?:\?cari=(\d+))?$/, 'siparis', viewSiparisYeni],
  [/^#\/siparis\/(\d+)\/duzenle$/, 'siparis', viewSiparisDuzenle],
  [/^#\/siparis\/(\d+)$/, 'siparis', viewSiparisDetay],
  [/^#\/platform-siparisler$/, 'siparis', viewPlatformSiparisler],
  [/^#\/faturalar$/, 'siparis', viewFaturalar],
  [/^#\/sorular$/, 'soru', viewSorular],
  [/^#\/stok$/, 'stok', viewStok],
  [/^#\/stok\/hareketler$/, 'stok', viewStokHareketleri],
  [/^#\/alis\/yeni(?:\?urun=(\d+))?$/, 'stok', viewMalAlisi],
  [/^#\/urun\/(\d+)$/, 'stok', viewUrunDetay],
  [/^#\/cariler$/, 'cari', viewCariler],
  [/^#\/cari\/(\d+)$/, 'cari', viewCariDetay],
  [/^#\/b2b$/, 'b2b', viewB2B],
  [/^#\/raporlar$/, 'rapor', viewRaporlar],
  [/^#\/ayarlar$/, 'ayar', viewAyarlar],
  [/^#\/daha$/, 'daha', viewDaha],
  [/^#\/cin$/, 'cin', viewCinListe],
  [/^#\/cin\/yeni$/, 'cin', () => viewCinForm(null)],
  [/^#\/cin\/(\d+)\/duzenle$/, 'cin', viewCinForm],
  [/^#\/cin\/(\d+)$/, 'cin', viewCinDetay],
  [/^#\/odemeler$/, 'odeme', viewOdemeTakvimi],
  [/^#\/paytr$/, 'paytr', viewPaytr],
  [/^#\/giderler$/, 'gider', viewGiderler],
  [/^#\/ev-planlama$/, 'gider', viewEvPlan],
  [/^#\/tahsilatlar$/, 'odeme', viewOdemeTakvimi],
  [/^#\/fabrikalar$/, 'cin', viewFabrikalar],
  [/^#\/gtip$/, 'gtip', viewGtip],
  [/^#\/fiyat-listeleri$/, 'fiyat', viewFiyatListeleri],
  [/^#\/fiyat-listesi\/(\d+)$/, 'fiyat', viewFiyatListesi],
  [/^#\/vergi-simulator$/, 'vsim', viewVergiSim],
  [/^#\/ajanda(?:\?(.*))?$/, 'ajanda', viewAjanda]
];

function shell(active) {
  const who = state.profil ? `${esc(state.profil.ad || '')} · ${state.profil.rol === 'admin' ? 'Yönetici' : 'Personel'}` : '';
  $('#app').innerHTML = `
    <div class="shell">
      <nav class="sidebar">
        <div class="brand">${esc(state.ayarlar?.firma_adi || 'Firmam')}<small>Sipariş • Stok • Cari</small></div>
        ${NAV.filter((n) => !n.bottom).map((n) => `<a href="${n.h}" class="${n.k === active ? 'active' : ''}${n.sub ? ' sub' : ''}">${icon(n.i)}${n.t}</a>`).join('')}
        <div class="spacer"></div><div class="who">${who}</div>
      </nav>
      <div class="main">
        <header class="topbar" id="topbar"></header>
        <main class="view" id="view"><div class="loading"><div class="spinner"></div>Yükleniyor…</div></main>
      </div>
      <nav class="bottomnav">
        ${NAV.filter((n) => !n.side).map((n) => `<a href="${n.h}" class="${n.k === active || (n.k === 'daha' && ['rapor', 'ayar', 'cin', 'gtip', 'odeme', 'paytr', 'gider', 'ev', 'vsim', 'fiyat', 'soru', 'ajanda'].includes(active)) ? 'active' : ''}">${icon(n.i)}${n.t}</a>`).join('')}
      </nav>
    </div>`;
}
function topbar(title, { back = false, actions = '' } = {}) {
  $('#topbar').innerHTML = `${back ? `<button class="back" data-fn="geriGit">${icon('back')}</button>` : ''}<h1>${esc(title)}</h1>${actions}`;
  document.title = `${title} · ${state.ayarlar?.firma_adi || 'Stok Cari'}`;
}

let renderSeq = 0;
async function render() {
  const seq = ++renderSeq;
  $('#modal-root').innerHTML = ''; document.body.style.overflow = '';
  if (!api.session) return viewLogin();
  try {
    if (!state.profil) {
      const uid = api.session.user?.id;
      state.profil = (await api.get('profiller', `select=*&id=eq.${uid}`))[0] || { rol: 'personel' };
      await cache.ayarlar();
    }
  } catch (e) { if (!api.session) return viewLogin(); fail(e); }
  if (!state.notlar) await cache.notlar();
  const h = location.hash || '#/';
  cevrimSerit();
  if (/\/-1\d{9}(?:$|[/?])/.test(h)) {
    shell(''); topbar('Çevrimdışı kayıt', { back: true });
    $('#view').innerHTML = `<div class="card empty">Bu kayıt internet yokken oluşturuldu ve henüz sunucuya gönderilmedi.<br>Bağlantı gelince kaydetmeniz istenecek; ardından burada açılır.<br><br><button class="btn" data-nav="#/">Ana sayfa</button></div>`;
    return;
  }
  const r = ROUTES.find(([re]) => re.test(h)) || ROUTES[0];
  const m = h.match(r[0]) || [];
  shell(r[1]);
  try { await r[2](...m.slice(1)); ajRozet(); if ($('#h-ajanda')) ajandaAnaSayfa(); if ($('#h-soru')) soruAnaSayfa(); if ($('#h-yedek')) cihazYedek(); if ($('#h-risk')) riskAnaSayfa(); }
  catch (e) { if (seq === renderSeq) { $('#view').innerHTML = `<div class="card empty">Bir hata oluştu: ${esc(e.message)}<br><br><button class="btn" data-fn="render">Tekrar dene</button></div>`; } fail(e); }
  window.scrollTo(0, 0);
}
window.addEventListener('hashchange', render);
// uygulama ici gezinme yigini: geri tusu uygulamadan cikmasin, kaydet/sil sonrasi forma donulmesin
const yigin = [location.hash || '#/'];
window.addEventListener('hashchange', () => { const h = location.hash || '#/'; if (yigin.length > 1 && yigin[yigin.length - 2] === h) yigin.pop(); else if (yigin[yigin.length - 1] !== h) yigin.push(h); });
const go = (h, yerine = false) => {
  if (location.hash === h) { render(); return; }
  if (yerine) {
    if (yigin.length > 1 && yigin[yigin.length - 2] === h) { history.back(); return; } // hedef zaten bir onceki sayfa: ona don
    history.replaceState(null, '', h); yigin[yigin.length - 1] = h; render(); return;
  }
  location.hash = h;
};

/* ------------------------------------------------------------------ */
/* GIRIS                                                               */
/* ------------------------------------------------------------------ */
function viewLogin() {
  let mode = 'login';
  const draw = () => {
    $('#app').innerHTML = `
    <div class="login"><form class="box" id="lf">
      <img class="logo" src="icons/icon-192-v4.png" alt="">
      <h1>${esc(CFG.appName)}</h1>
      <p class="sub">${mode === 'login' ? 'Devam etmek için giriş yapın' : 'İlk kurulum: hesabınızı oluşturun'}</p>
      ${mode === 'signup' ? `<div class="field"><label>Adınız</label><input class="input" name="ad" required autocomplete="name"></div>` : ''}
      <div class="field"><label>E-posta</label><input class="input" name="email" type="email" required autocomplete="email" autocapitalize="off"></div>
      <div class="field"><label>Şifre</label><input class="input" name="password" type="password" required minlength="6" autocomplete="${mode === 'login' ? 'current-password' : 'new-password'}"></div>
      <button class="btn primary block" id="lbtn">${mode === 'login' ? 'Giriş yap' : 'Hesap oluştur'}</button>
      <p class="tiny" style="text-align:center;margin-top:16px">
        ${mode === 'login' ? 'Hesabınız yok mu? <a href="#" id="sw">Hesap oluştur</a>' : 'Hesabınız var mı? <a href="#" id="sw">Giriş yap</a>'}
      </p>
      ${mode === 'signup' ? '<p class="tiny" style="text-align:center">Programa ilk kaydolan kişi otomatik olarak yönetici olur.</p>' : ''}
    </form></div>`;
    $('#sw').onclick = (e) => { e.preventDefault(); mode = mode === 'login' ? 'signup' : 'login'; draw(); };
    $('#lf').onsubmit = async (e) => {
      e.preventDefault();
      const f = new FormData(e.target);
      const btn = $('#lbtn');
      try {
        await busy(btn, async () => {
          if (mode === 'login') await api.login(f.get('email').trim(), f.get('password'));
          else {
            const ok = await api.signup(f.get('email').trim(), f.get('password'), f.get('ad').trim());
            if (!ok) { toast('Hesap oluşturuldu. E-postanıza gelen onay bağlantısına tıklayıp giriş yapın.', 'ok'); mode = 'login'; draw(); return; }
          }
        });
        if (api.session) { state.profil = null; location.hash = '#/'; render(); }
      } catch (err) { fail(err); }
    };
  };
  draw();
}

/* ------------------------------------------------------------------ */
/* ANA SAYFA                                                           */
/* ------------------------------------------------------------------ */
async function viewHome() {
  topbar(state.ayarlar?.firma_adi || 'Ana Sayfa', { actions: `<button class="tb-btn" id="yenile" aria-label="Yenile" title="Yenile">${icon('yenile')}Yenile</button>` });
  const [oz, bek, urun, alacakli, plan14, cinAktif, nakit14, plSon] = await Promise.all([
    api.rpc('panel_ozet'),
    api.get('v_siparisler', `select=*&durum=${eq('Beklemede')}&order=tarih.asc,fis_no.asc&limit=300`),
    cache.urunler(true),
    api.get('v_cariler', 'select=*&bakiye=gt.0.005&aktif=is.true&order=bakiye.desc&limit=10'),
    [], // yaklasan odemeler / tahsilatlar ana sayfadan kaldirildi (Odemeler ekraninda)
    api.get('v_cin_siparisler', `select=*&durum=not.in.(${encodeURIComponent('"Teslim Alındı","İptal"')})&order=tahmini_varis.asc.nullslast&limit=30`).catch(() => []),
    [],
    api.get('v_platform_siparisler', `select=*&or=(durum.in.(${encodeURIComponent('Bekliyor,Onay bekliyor,Eşleşmedi,Hata')}),iade_durum.eq.${encodeURIComponent('Talep bekliyor')},and(iade_durum.eq.${encodeURIComponent('İade talebi')},iade_teslim.is.null),and(hata.not.is.null,iade_islendi.is.true,iade_durum.eq.${encodeURIComponent('Kabul edildi')}))&order=tarih.asc&limit=30`).catch(() => [])
  ]);
  const eksi = urun.filter((u) => u.aktif && u.stok_takibi !== false && (num(u.sevk_sonrasi_stok) < 0 || num(u.real_stok) < 0));
  const bekSt = bek.filter((s) => !yoldaMi(s)), bekYl = bek.filter(yoldaMi);
  const bekTop = (a) => fmtTL(a.reduce((t, s) => t + num(s.genel_toplam), 0));
  const alacak10 = alacakli.filter((c) => num(c.bakiye) > 0.005).sort((a, b) => num(b.bakiye) - num(a.bakiye)).slice(0, 10);
  $('#view').innerHTML = `
    <div id="h-b2b"></div>
    <div class="quick">
      <button class="q-blue" data-nav="#/siparis/yeni">${icon('order')}Yeni Sipariş</button>
      <button class="q-green" data-fn="malAlisi">${icon('inbox')}Mal Alışı</button>
      <button class="q-orange" data-fn="tahsilat">${icon('cash')}Tahsilat</button>
      <button class="q-purple" data-nav="#/stok">${icon('box')}Stok Durumu</button>
      <button class="q-teal" data-nav="#/ajanda">${icon('note')}Notlar</button>
    </div>
    <div class="section-title">Bekleyen siparişler</div>
    <div class="kpis kpis-2">
      <a class="kpi purple" href="#h-bek-st" data-kay="h-bek-st"><div class="l">Sevk bekleyen (stoktan)</div><div class="v num">${bekSt.length}</div><div class="s">${bekTop(bekSt)} · depodan gönderilecek</div></a>
      <a class="kpi" style="border-top-color:var(--accent)" href="#h-bek-yl" data-kay="h-bek-yl"><div class="l">İthalat bekleyen (yolda)</div><div class="v num">${bekYl.length}</div><div class="s">${bekTop(bekYl)} · mal gelince sevk edilecek</div></a>
    </div>
    <div class="section-title">Özet</div>
    <div class="kpis">
      <div class="kpi"><div class="l">Bu ay satış</div><div class="v num">${fmtTL(oz.bu_ay_satis)}</div><div class="s">KDV dahil, iptaller hariç</div></div>
      <div class="kpi orange"><div class="l">Açık alacak</div><div class="v num">${fmtTL(oz.acik_alacak)}</div><div class="s">R ${fmtTL(oz.acik_alacak_r)} · GR ${fmtTL(oz.acik_alacak_gr)}</div></div>
      <div class="kpi purple"><div class="l">Yoldaki ithalat</div><div class="v num">${cinAktif.length}</div><div class="s">aktif ithalat siparişi</div></div>
      <div class="kpi ${eksi.length ? 'red' : 'green'}"><div class="l">Eksi stok</div><div class="v num">${eksi.length}</div><div class="s">ürün</div></div>
    </div>
    <div id="h-ajanda"></div>
    <div id="h-risk"></div>
    <div id="h-yedek"></div>
    <div id="h-soru"></div>
    ${plSon.length ? `<div class="section-title" style="color:var(--red)">Sizden işlem bekleyen platform siparişleri <a href="#/platform-siparisler">Tümü</a></div>
    <div class="list" id="h-pl">${plSon.map(plRow).join('')}</div>` : ''}
    ${(() => { const st = bekSt, yl = bekYl, top = bekTop;
      return `<div class="section-title" id="h-bek-st">Sevk bekleyen siparişler (stoktan) <span class="tiny" style="text-transform:none;letter-spacing:0;font-weight:500">· ${st.length} sipariş · ${top(st)}</span> <a href="#/siparisler" data-sipf="Beklemede">Tümü</a></div>
    <div class="list">${st.length ? st.slice(0, 50).map((s) => siparisRow(s, true)).join('') : '<div class="empty">Stoktan sevk bekleyen sipariş yok 🎉</div>'}</div>
    ${yl.length ? `<div class="section-title" id="h-bek-yl">İthalat bekleyen siparişler (yolda) <span class="tiny" style="text-transform:none;letter-spacing:0;font-weight:500">· ${yl.length} sipariş · ${top(yl)}</span> <a href="#/siparisler" data-sipf="Yolda">Tümü</a></div>
    <div class="list">${yl.slice(0, 50).map((s) => siparisRow(s, true)).join('')}</div>` : ''}`; })()}
    <div class="section-title">En çok alacaklı olduğumuz cariler <a href="#" id="tum-alacak">Tümü</a></div>
    <div class="list">${alacak10.length ? alacak10.map(cariRow).join('') : '<div class="empty">Açık alacak yok</div>'}</div>
    <div class="section-title">Yoldaki ithalat siparişleri <a href="#/cin">Tümü</a></div>
    <div class="list">${cinAktif.length ? cinAktif.map(cinRow).join('') : '<div class="empty">Aktif ithalat siparişi yok</div>'}</div>`;
  // bayi portalindan gelen ve onay bekleyen siparisler
  api.get('b2b_talepler', `select=id,genel_toplam&durum=eq.${encodeURIComponent('Onay bekliyor')}&limit=200`).then((t) => {
    const el = $('#h-b2b'); if (!el || !t.length) return;
    el.innerHTML = `<a class="card" href="#/b2b" style="display:flex;align-items:center;gap:10px;border-left:4px solid var(--orange);padding:12px 14px;text-decoration:none;color:inherit"><span style="font-size:22px">🛒</span><div style="flex:1"><b>${t.length} bayi portalı siparişi onay bekliyor</b><div class="tiny">${fmtTL(t.reduce((a, x) => a + num(x.genel_toplam), 0))} · onaylayınca siparişe dönüşür</div></div><span class="badge b-orange">Onayla</span></a>`;
  }).catch(() => {});
  bindRows();
  $$('[data-kay]').forEach((a) => (a.onclick = (e) => { e.preventDefault(); const h = $('#' + a.dataset.kay); if (h) h.scrollIntoView({ behavior: 'smooth', block: 'start' }); else toast('Bekleyen sipariş yok', 'ok'); }));
  $('#h-pl') && $$('[data-pl]', $('#h-pl')).forEach((el) => el.addEventListener('click', (e) => { if (e.target.closest('a')) return; plDetay(plSon.find((x) => x.id === +el.dataset.pl)); }));
  $$('[data-sipf]').forEach((a) => (a.onclick = (e) => { e.preventDefault(); (state.ui.sip ||= { durum: 'Tümü', tip: 'Tümü', q: '' }).durum = a.dataset.sipf; go('#/siparisler'); }));
  $('#yenile')?.addEventListener('click', (e) => yenile(e.currentTarget));
  $('#tum-alacak').onclick = (e) => { e.preventDefault(); state.ui.cari = { f: 'Bakiyesi olan', q: '', sirala: 'bakiye' }; go('#/cariler'); };
}

/* ------------------------------------------------------------------ */
/* SIPARISLER                                                          */
/* ------------------------------------------------------------------ */
const durumBadge = (d) => `<span class="badge ${d === 'Beklemede' ? 'b-orange' : d === 'Sevk Edildi' ? 'b-green' : 'b-red'}">${esc(d)}</span>`;
const tipBadge = (t) => `<span class="badge ${t === 'R' ? 'b-blue' : 'b-purple'}">${esc(t)}</span>`;
/* Son kargoya verilis tarihi rozeti: gectiyse kirmizi, bugunse turuncu */
function sonKargoBadge(t, kisa = false) {
  if (!t) return '';
  const d = new Date(t), simdi = new Date();
  const iki = (n) => String(n).padStart(2, '0'); const gun = `${iki(d.getDate())}.${iki(d.getMonth() + 1)}`, saat = `${iki(d.getHours())}:${iki(d.getMinutes())}`;
  const bugun = d.toDateString() === simdi.toDateString();
  const gecti = d < simdi;
  const sinif = gecti ? 'b-red' : bugun ? 'b-orange' : '';
  const yazi = gecti ? `Son kargo ${gun} ${saat} · geçti` : bugun ? `Bugün ${saat}'e kadar kargola` : `Son kargo ${gun}${saat !== '00:00' && saat !== '23:59' ? ' ' + saat : ''}`;
  return ` <span class="badge son-kargo ${sinif}" title="Kargoya son veriliş tarihi">${kisa ? '' : '⏱ '}${yazi}</span>`;
}
// ithalat siparisine bagli ve mal henuz depoya gelmemis (yolda) bekleyen siparis
const yoldaMi = (s) => s.durum === 'Beklemede' && !!s.cin_siparis_id && s.cin_durum !== 'Teslim Alındı';
function siparisRow(s, sevkBtn = false) {
  return `<div class="row" data-go="#/siparis/${s.id}">
    <div class="main-col"><div class="t">${esc(s.cari_unvan)}${s.cari_tip === 'Perakende' && (s.urun_ozet || s.platform) ? ` <span class="sp-ozet">${s.platform ? `<b style="color:${PL_RENK[s.platform] || 'inherit'}">${esc(s.platform)}</b>${s.urun_ozet ? ' · ' : ''}` : ''}${esc(s.urun_ozet || '')}</span>` : ''}</div>
      <div class="st"><span class="num">Fiş ${s.fis_no}</span>· ${fmtD(s.tarih)} ${tipBadge(s.fatura_tipi)} ${durumBadge(s.durum)}${s.durum === 'Beklemede' ? sonKargoBadge(s.son_kargo) : ''}${s.cin_no ? ` <span class="badge b-blue">${cinNo(s.cin_no, s.cin_kod)}${s.cin_durum !== 'Teslim Alındı' ? ' · yolda' : ''}</span>` : ''} ${s.gonderim_sekli ? `<span class="tiny">${esc(s.gonderim_sekli)}</span>` : ''}</div>${notSatir('siparisler', s.id)}</div>
    <div class="end"><div class="amt">${fmtTL(s.genel_toplam)}</div>
      ${sevkBtn && s.durum === 'Beklemede' ? `<button class="btn sm green" style="margin-top:6px" data-sevk="${s.id}" data-fis="${s.fis_no}">${icon('truck')}Sevk et</button>` : ''}</div>
  </div>`;
}
function bindRows(root = document) {
  $$('[data-go]', root).forEach((el) => el.addEventListener('click', (e) => { if (e.target.closest('button,input,a')) return; go(el.dataset.go); }));
  $$('[data-sevk]', root).forEach((b) => b.addEventListener('click', (e) => { e.stopPropagation(); sevkEt(+b.dataset.sevk, b.dataset.fis); }));
}

async function viewSiparisler() {
  topbar('Siparişler', { actions: `<button class="tb-btn" data-nav="#/siparis/yeni">${icon('plus')}Yeni</button>` });
  const BOS = { donem: 'Tümü', bas: '', bit: '', gon: '', sehir: '', pb: '', cin: '', urun: '', min: '', max: '', sira: 'yeni' };
  const ui = state.ui.sip ||= { durum: 'Tümü', tip: 'Tümü', q: '', ...BOS };
  for (const [k, v] of Object.entries(BOS)) if (ui[k] === undefined) ui[k] = v;
  const [data, plSorun] = await Promise.all([api.get('v_siparisler', 'select=*&order=fis_no.desc&limit=5000'), api.get('platform_siparisler', 'select=id&durum=in.(Eşleşmedi,Hata)').then((r) => r.length).catch(() => 0)]);
  const uniq = (k) => [...new Set(data.map((s) => s[k]).filter(Boolean))].sort((x, y) => String(x).localeCompare(String(y), 'tr'));
  const opt = (arr, sec, bos) => `<option value="">${bos}</option>` + arr.map((v) => `<option ${v === sec ? 'selected' : ''}>${esc(v)}</option>`).join('');
  const DONEM = ['Tümü', 'Bugün', 'Bu hafta', 'Bu ay', 'Geçen ay', 'Son 3 ay', 'Bu yıl', 'Özel'];
  $('#view').innerHTML = `${siparisTabs('sip', plSorun)}
    <div class="toolbar"><div class="search">${icon('search')}<input id="q" placeholder="Cari, fiş no, şehir ara…" value="${esc(ui.q)}"></div></div>
    <div class="chips" id="c1">${[['Tümü', 'Tümü'], ['Beklemede', 'Sevk bekleyen'], ['Yolda', 'Yolda (ithalat)'], ['Sevk Edildi', 'Sevk Edildi'], ['İptal', 'İptal']].map(([d, t]) => `<button class="chip ${ui.durum === d ? 'on' : ''}" data-d="${d}">${t}</button>`).join('')}
      <span style="width:8px"></span>${['Tümü', 'R', 'GR'].map((t) => `<button class="chip ${ui.tip === t ? 'on' : ''}" data-t="${t}">${t === 'Tümü' ? 'R + GR' : t}</button>`).join('')}</div>
    <details class="gum" id="flt" style="margin:0 0 10px">
      <summary>Filtrele <span id="flt-n" class="badge b-blue" style="margin-left:6px"></span></summary>
      <div class="grid3">
        <div class="field"><label>Dönem</label><select class="input" id="f-donem">${DONEM.map((d) => `<option ${d === ui.donem ? 'selected' : ''}>${d}</option>`).join('')}</select></div>
        <div class="field f-ozel"><label>Başlangıç</label><input class="input" type="date" id="f-bas" value="${ui.bas}"></div>
        <div class="field f-ozel"><label>Bitiş</label><input class="input" type="date" id="f-bit" value="${ui.bit}"></div>
        <div class="field"><label>Gönderim şekli</label><select class="input" id="f-gon">${opt(uniq('gonderim_sekli'), ui.gon, 'Hepsi')}</select></div>
        <div class="field"><label>Sevk şehri</label><select class="input" id="f-sehir">${opt(uniq('sevk_sehri'), ui.sehir, 'Hepsi')}</select></div>
        <div class="field"><label>Para birimi</label><select class="input" id="f-pb">${opt(uniq('para_birimi'), ui.pb, 'Hepsi')}</select></div>
        <div class="field"><label>İthalat</label><select class="input" id="f-cin"><option value="">Hepsi</option><option value="bagli" ${ui.cin === 'bagli' ? 'selected' : ''}>İthalata bağlı</option><option value="yolda" ${ui.cin === 'yolda' ? 'selected' : ''}>Bağlı, mal yolda</option><option value="yok" ${ui.cin === 'yok' ? 'selected' : ''}>Bağlı değil</option></select></div>
        <div class="field"><label>Tutar en az (₺)</label><input class="input" inputmode="decimal" id="f-min" value="${esc(ui.min)}" placeholder="0"></div>
        <div class="field"><label>Tutar en çok (₺)</label><input class="input" inputmode="decimal" id="f-max" value="${esc(ui.max)}" placeholder="sınırsız"></div>
        <div class="field"><label>Sıralama</label><select class="input" id="f-sira">${[['yeni', 'Yeniden eskiye'], ['eski', 'Eskiden yeniye'], ['tutar', 'Tutar (büyükten)'], ['tutar_k', 'Tutar (küçükten)'], ['cari', 'Cari adı (A-Z)']].map(([k, l]) => `<option value="${k}" ${ui.sira === k ? 'selected' : ''}>${l}</option>`).join('')}</select></div>
        <div class="field" style="grid-column:1 / -1"><label>Ürün (kod veya ad)</label><input class="input" id="f-urun" value="${esc(ui.urun)}" placeholder="Bu ürünü içeren siparişler"></div>
      </div>
      <div class="btn-row" style="margin-top:4px"><button class="btn sm" id="f-temizle">Filtreleri temizle</button></div>
    </details>
    <div id="sum" class="tiny" style="margin:0 4px 8px"></div>
    <div class="list" id="lst"></div>`;
  let urunSip = null; // urun filtresi icin: siparis_id -> "kod ad ..." (ilk kullanimda yuklenir)
  const urunYukle = async () => {
    if (urunSip) return;
    const k = await api.get('siparis_kalemleri', 'select=siparis_id,urunler(kod,ad)&limit=50000').catch(() => []);
    urunSip = {}; k.forEach((x) => { urunSip[x.siparis_id] = (urunSip[x.siparis_id] || '') + ' ' + norm(`${x.urunler?.kod || ''} ${x.urunler?.ad || ''}`); });
  };
  const aralik = () => {
    const t = new Date(), iso = (d) => d.toISOString().slice(0, 10), bugun = today();
    const ay = (m) => new Date(Date.UTC(t.getFullYear(), t.getMonth() + m, 1));
    switch (ui.donem) {
      case 'Bugün': return [bugun, bugun];
      case 'Bu hafta': { const d = new Date(bugun + 'T12:00:00Z'); d.setUTCDate(d.getUTCDate() - ((d.getUTCDay() + 6) % 7)); return [iso(d), bugun]; }
      case 'Bu ay': return [iso(ay(0)), bugun];
      case 'Geçen ay': { const e = ay(0); e.setUTCDate(0); return [iso(ay(-1)), iso(e)]; }
      case 'Son 3 ay': return [iso(ay(-2)), bugun];
      case 'Bu yıl': return [`${t.getFullYear()}-01-01`, bugun];
      case 'Özel': return [ui.bas || '0000-01-01', ui.bit || '9999-12-31'];
      default: return null;
    }
  };
  const draw = () => {
    $$('.f-ozel').forEach((x) => (x.style.display = ui.donem === 'Özel' ? '' : 'none'));
    const q = norm(ui.q), uq = norm(ui.urun), ar = aralik();
    const mn = ui.min ? parseNum(ui.min) : null, mx = ui.max ? parseNum(ui.max) : null;
    let f = data.filter((s) => (ui.durum === 'Tümü' || (ui.durum === 'Yolda' ? yoldaMi(s) : ui.durum === 'Beklemede' ? s.durum === 'Beklemede' && !yoldaMi(s) : s.durum === ui.durum)) && (ui.tip === 'Tümü' || s.fatura_tipi === ui.tip)
      && (!q || norm(`${s.cari_unvan} ${s.cari_kod || ''} ${s.fis_no} ${s.sevk_sehri || ''} ${s.gonderim_sekli || ''} ${s.aciklama || ''} ${s.urun_ozet || ''} ${s.platform || ''}`).includes(q))
      && (!ar || (s.tarih >= ar[0] && s.tarih <= ar[1]))
      && (!ui.gon || s.gonderim_sekli === ui.gon) && (!ui.sehir || s.sevk_sehri === ui.sehir) && (!ui.pb || s.para_birimi === ui.pb)
      && (!ui.cin || (ui.cin === 'yok' ? !s.cin_siparis_id : s.cin_siparis_id && (ui.cin === 'bagli' || s.cin_durum !== 'Teslim Alındı')))
      && (mn == null || isNaN(mn) || num(s.genel_toplam) >= mn) && (mx == null || isNaN(mx) || num(s.genel_toplam) <= mx)
      && (!uq || (urunSip && (urunSip[s.id] || '').includes(uq))));
    const srt = { yeni: (x, y) => y.fis_no - x.fis_no, eski: (x, y) => x.fis_no - y.fis_no, tutar: (x, y) => num(y.genel_toplam) - num(x.genel_toplam), tutar_k: (x, y) => num(x.genel_toplam) - num(y.genel_toplam), cari: (x, y) => String(x.cari_unvan).localeCompare(String(y.cari_unvan), 'tr') }[ui.sira];
    if (srt) f = [...f].sort(srt);
    const n = ['gon', 'sehir', 'pb', 'cin', 'urun', 'min', 'max'].filter((k) => ui[k]).length + (ui.donem !== 'Tümü' ? 1 : 0) + (ui.sira !== 'yeni' ? 1 : 0);
    $('#flt-n').textContent = n ? `${n} aktif` : ''; $('#flt-n').style.display = n ? '' : 'none';
    const tot = f.filter((s) => s.durum !== 'İptal').reduce((a, s) => a + num(s.genel_toplam), 0);
    $('#sum').textContent = `${f.length} sipariş · toplam ${fmtTL(tot)}${ar && ui.donem !== 'Özel' ? ` · ${fmtD(ar[0])} – ${fmtD(ar[1])}` : ''}`;
    $('#lst').innerHTML = f.length ? f.slice(0, 400).map((s) => siparisRow(s)).join('') + (f.length > 400 ? '<div class="empty">İlk 400 sipariş gösteriliyor, filtreyi daraltın</div>' : '') : '<div class="empty">Sipariş bulunamadı</div>';
    bindRows($('#lst'));
  };
  if (ui.urun || ui.donem !== 'Tümü' || ['gon', 'sehir', 'pb', 'cin', 'min', 'max'].some((k) => ui[k])) $('#flt').open = true;
  $('#q').oninput = (e) => { ui.q = e.target.value; draw(); };
  $('#c1').onclick = (e) => {
    const b = e.target.closest('.chip'); if (!b) return;
    if (b.dataset.d) ui.durum = b.dataset.d; if (b.dataset.t) ui.tip = b.dataset.t;
    $$('#c1 .chip').forEach((c) => c.classList.toggle('on', (c.dataset.d && c.dataset.d === ui.durum) || (c.dataset.t && c.dataset.t === ui.tip)));
    draw();
  };
  [['f-donem', 'donem'], ['f-bas', 'bas'], ['f-bit', 'bit'], ['f-gon', 'gon'], ['f-sehir', 'sehir'], ['f-pb', 'pb'], ['f-cin', 'cin'], ['f-sira', 'sira']].forEach(([id, k]) => ($('#' + id).onchange = (e) => { ui[k] = e.target.value; draw(); }));
  [['f-min', 'min'], ['f-max', 'max']].forEach(([id, k]) => ($('#' + id).oninput = (e) => { ui[k] = e.target.value.trim(); draw(); }));
  let zt; $('#f-urun').oninput = (e) => { ui.urun = e.target.value.trim(); clearTimeout(zt); zt = setTimeout(async () => { if (ui.urun) await urunYukle(); draw(); }, 250); };
  $('#f-temizle').onclick = () => { Object.assign(ui, BOS); viewSiparisler(); };
  if (ui.urun) await urunYukle();
  draw();
}

async function viewSiparisDetay(id) {
  topbar('Sipariş', { back: true });
  const [[s], kal, pls, pts, tah] = await Promise.all([
    api.get('v_siparisler', `select=*&id=eq.${id}`),
    api.get('siparis_kalemleri', `select=*,urunler(ad,kod,birim)&siparis_id=eq.${id}&order=id.asc`),
    api.get('platform_siparisler', `select=*&siparis_id=eq.${id}`).catch(() => []),
    api.get('paytr_islemler', `select=id,hesap,islem_tarihi,islem_tutari,net_tutar,kesinti_tutari,taksit,kart_marka,makbuz_no&siparis_id=eq.${id}`).catch(() => []),
    sipTahsilatlar(id)
  ]);
  if (!s) { $('#view').innerHTML = '<div class="card empty">Sipariş bulunamadı</div>'; return; }
  topbar(`Fiş ${s.fis_no}`, { back: true, actions: `<button class="tb-btn" id="prt" title="Yazdır / PDF">${icon('print')}Çıktı</button>` });
  $('#view').innerHTML = `${notKart('siparisler', s.id)}
    <div class="card">
      <div style="display:flex;justify-content:space-between;gap:10px;align-items:flex-start">
        <div><div style="font-size:19px;font-weight:800"><a href="#/cari/${s.cari_id}">${esc(s.cari_unvan)}</a></div>
          <div class="st muted small" style="margin-top:4px">${tipBadge(s.fatura_tipi)} ${durumBadge(s.durum)} ${s.cari_tip === 'Perakende' ? '<span class="badge">Perakende</span>' : ''}</div></div>
        <div class="right"><div class="tiny">Genel toplam</div><div style="font-size:21px;font-weight:800" class="num">${fmtTL(s.genel_toplam)}</div></div>
      </div>
      <div class="kv" style="margin-top:14px">
        <span class="k">Sipariş tarihi</span><span>${fmtD(s.tarih)}</span>
        <span class="k">Sevk tarihi</span><span>${fmtD(s.sevk_tarihi)}</span>
        <span class="k">Gönderim</span><span>${esc(s.gonderim_sekli || '–')}</span>
        <span class="k">Sevk şehri</span><span>${esc(s.sevk_sehri || '–')}</span>
        ${s.para_birimi && s.para_birimi !== 'TRY' ? `<span class="k">Para birimi</span><span><b>${s.para_birimi}</b> · kur ${fmtN(s.kur)} ₺ · döviz toplamı <b>${fmtPB(num(s.genel_toplam) / num(s.kur), s.para_birimi)}</b></span>` : ''}
        ${s.para_birimi && s.para_birimi !== 'TRY' && s.cin_siparis_id && s.durum !== 'İptal' ? `<span class="k">Döviz tahsilatı</span><span>tahsil edilen <b>${fmtPB(s.doviz_tahsil, s.para_birimi)}</b> · kalan <b>${fmtPB(s.doviz_kalan, s.para_birimi)}</b>${guncelKur(s.para_birimi) && num(s.doviz_kalan) > 0.005 ? ` <span class="tiny">≈ ${fmtTL(num(s.doviz_kalan) * guncelKur(s.para_birimi))} bugünkü kurla</span>` : ''}${num(s.doviz_kalan) > 0.005 ? ` <a href="#" id="d-dtah" class="tiny" style="margin-left:6px">Tahsilat gir →</a>` : ''}</span>` : ''}
        ${(!s.para_birimi || s.para_birimi === 'TRY') && s.cin_siparis_id && s.durum !== 'İptal' ? `<span class="k">Tahsilat</span><span>tahsil edilen <b>${fmtTL(s.tahsil_tl)}</b> · ${s.durum === 'Sevk Edildi' ? 'ithalattan kalan' : 'kalan'} <b>${fmtTL(ithKalan(s))}</b>${ithKalan(s) > 0.005 ? ` <a href="#" id="d-dtah" class="tiny" style="margin-left:6px">Tahsilat gir →</a>` : ''}</span>` : ''}
        ${s.cin_siparis_id ? `<span class="k">İthalat siparişi</span><span><a href="#/cin/${s.cin_siparis_id}"><b>${cinNo(s.cin_no, s.cin_kod)}</b></a> ${cinBadge(s.cin_durum)} ${s.durum !== 'İptal' ? '<a href="#" id="cin-kaldir" class="tiny" style="margin-left:6px">bağlantıyı kaldır</a>' : ''}</span>`
          : s.durum === 'Beklemede' ? `<span class="k">İthalat</span><span><a href="#" id="cin-bagla">İthalat siparişine bağla →</a></span>` : ''}
        ${s.aciklama ? `<span class="k">Açıklama</span><span>${esc(s.aciklama)}</span>` : ''}
      </div>
    </div>
    ${pls.map((p) => platformKart(p)).join('')}
    <div id="fatura-kart"></div>
    ${pts.map((p) => `<div class="card" style="display:flex;justify-content:space-between;gap:10px;align-items:center"><div><b>PayTR kart ödemesi</b> <span class="badge b-green">Ödendi</span>
      <div class="tiny" style="margin-top:4px">${[fmtD(p.islem_tarihi), ptHesap(p.hesap), p.kart_marka, num(p.taksit) > 1 ? p.taksit + ' taksit' : 'tek çekim', p.kesinti_tutari != null ? 'kesinti ' + fmtTL(p.kesinti_tutari) : '', p.net_tutar != null ? 'net ' + fmtTL(p.net_tutar) : '', p.makbuz_no ? 'makbuz #' + p.makbuz_no : ''].filter(Boolean).map(esc).join(' · ')}</div></div>
      <div class="num" style="font-weight:800">${fmtTL(p.islem_tutari)}</div></div>`).join('')}
    <div class="list"><div class="table-wrap"><table class="tbl">
      <thead><tr><th>Ürün</th><th class="r">Miktar</th><th class="r">Birim fiyat</th><th class="r">Tutar</th></tr></thead>
      <tbody>${kal.map((k) => `<tr><td><a href="#/urun/${k.urun_id}">${esc(k.urunler?.ad)}</a><div class="tiny">${esc(k.urunler?.kod)}</div></td><td class="r">${fmtN(k.miktar)} ${esc(k.urunler?.birim || '')}</td><td class="r">${fmtTL(k.birim_fiyat)}${k.doviz_fiyat !== null && k.doviz_fiyat !== undefined && s.para_birimi !== 'TRY' ? `<div class="tiny">${fmtPB(k.doviz_fiyat, s.para_birimi)}</div>` : ''}</td><td class="r">${fmtTL(k.tutar)}${k.doviz_fiyat !== null && k.doviz_fiyat !== undefined && s.para_birimi !== 'TRY' ? `<div class="tiny">${fmtPB(num(k.doviz_fiyat) * num(k.miktar), s.para_birimi)}</div>` : ''}</td></tr>`).join('')}</tbody>
      <tfoot>
        ${num(s.iskonto_tutar) > 0 ? `<tr><td colspan="3" class="r">Toplam</td><td class="r">${fmtTL(num(s.ara_toplam) + num(s.iskonto_tutar))}</td></tr>
        <tr><td colspan="3" class="r">${iskontoEtiket(s)}</td><td class="r neg">−${fmtTL(s.iskonto_tutar)}</td></tr>` : ''}
        <tr><td colspan="3" class="r">Ara toplam</td><td class="r">${fmtTL(s.ara_toplam)}</td></tr>
        ${s.fatura_tipi === 'R' ? `<tr><td colspan="3" class="r">KDV (%${fmtN(num(s.kdv_orani) * 100)})</td><td class="r">${fmtTL(s.kdv_tutari)}</td></tr>` : ''}
        <tr><td colspan="3" class="r">Genel toplam</td><td class="r">${fmtTL(s.genel_toplam)}</td></tr>
      </tfoot></table></div></div>
    <div id="kar-kart"></div>
    ${tah.length ? `<div class="section-title">Bu siparişe alınan tahsilatlar</div>
    ${s.cin_siparis_id && s.durum === 'Beklemede' ? '<p class="tiny" style="margin:-4px 4px 8px">İthalat siparişinin hesabında; sipariş sevk edilene kadar normal cari bakiyesine girmez.</p>' : ''}
    <div class="list">${tah.map((h) => `<div class="row" style="cursor:default"><div class="main-col"><div class="t">${fmtD(h.tarih)} · ${esc(h.islem === 'Tahsilat' ? h.odeme_sekli || 'Tahsilat' : h.aciklama || h.islem)}</div>
      ${h.islem === 'Tahsilat' && (h.belge_no || h.aciklama) ? `<div class="st">${esc([h.belge_no, h.aciklama].filter(Boolean).join(' · '))}</div>` : ''}</div>
      <div class="right"><div class="num" style="font-weight:800">${h.islem === 'Tahsilat' ? fmtTL(h.alacak) : (num(h.borc) ? '+' : '−') + fmtTL(num(h.borc) || num(h.alacak))}</div>${h.islem === 'Tahsilat' && h.doviz_tutar && h.para_birimi !== 'TRY' ? `<div class="tiny">${fmtPB(h.doviz_tutar, h.para_birimi)} · kur ${fmtK(h.kur)}</div>` : ''}</div></div>`).join('')}</div>` : ''}
    <div class="section-title">Tahsilat planı ${s.durum !== 'İptal' ? '<a href="#" id="tp-add">+ Taksit / şablon</a>' : ''}</div>
    <div class="list" id="tp-lst"><div class="loading"><div class="spinner"></div></div></div>
    <div class="btn-row">
      ${s.durum === 'Beklemede' ? `<button class="btn green" id="b-sevk">${icon('truck')}Sevk et</button>` : ''}
      ${s.durum !== 'İptal' ? `<button class="btn primary" id="b-duz">${icon('edit')}Düzenle</button>` : ''}
      ${s.durum !== 'İptal' ? `<button class="btn red" id="b-iptal">${icon('x')}Siparişi iptal et</button>` : ''}
    </div>`;
  $('#b-sevk')?.addEventListener('click', async () => {
    if (s.cin_siparis_id && s.cin_durum !== 'Teslim Alındı' && !await confirmBox('Mal henüz depoya gelmedi', `Bu sipariş ${cinNo(s.cin_no, s.cin_kod)} ithalat siparişine bağlı ve o sipariş henüz teslim alınmadı. Yine de sevk edilsin mi?`, 'Devam et')) return;
    sevkEt(s.id, s.fis_no);
  });
  platformKartBagla($('#view'), render);
  $('#cin-bagla')?.addEventListener('click', (e) => { e.preventDefault(); ithalataBagla(s); });
  $('#d-dtah')?.addEventListener('click', async (e) => { e.preventDefault(); try { const [c] = await api.get('v_cariler', `select=*&id=eq.${s.cari_id}`); tahsilat(c, s.id); } catch (err) { fail(err); } });
  $('#cin-kaldir')?.addEventListener('click', async (e) => {
    e.preventDefault();
    if (!await confirmBox('Bağlantı kaldırılsın mı?', `Fiş ${s.fis_no}, ${cinNo(s.cin_no, s.cin_kod)} ithalat siparişinden ayrılacak. Sipariş ve cari kaydı değişmez.`, 'Kaldır')) return;
    try { await api.update('siparisler', `id=eq.${s.id}`, { cin_siparis_id: null }); cache.dirty('urunler'); toast('Bağlantı kaldırıldı', 'ok'); render(); } catch (err) { fail(err); }
  });
  const tpCtx = { yon: 'Tahsilat', kategori: 'Müşteri', siparis_id: s.id, pb: 'TRY', toplam: num(s.genel_toplam), tetikler: s.cin_siparis_id ? ['Sipariş', 'Üretim Bitti', 'Yüklendi', 'Limanda', 'Teslim Alındı', 'Sevk', 'Tarih'] : ['Sipariş', 'Sevk', 'Tarih'] };
  const sq = renderSeq;
  api.get('v_odeme_takvimi', `select=*&siparis_id=eq.${s.id}&order=sira.asc,id.asc`).then((tp) => {
    if (sq !== renderSeq || !$('#tp-lst')) return;
    tpCtx.sira = tp.length;
    $('#tp-lst').innerHTML = tp.length ? tp.map((p) => planRow(p)).join('') + planOzet(tp, 'TRY', num(s.genel_toplam)) : '<div class="empty">Tahsilat planı yok. Vadeli satışlarda taksitleri buradan girin.</div>';
    bindPlanRows($('#tp-lst'), tp, tpCtx);
  }).catch((e) => { if ($('#tp-lst')) $('#tp-lst').innerHTML = `<div class="empty">${esc(e.message)}</div>`; });
  $('#tp-add')?.addEventListener('click', (e) => { e.preventDefault(); planEkleMenu(tpCtx, s.cin_siparis_id ? MUSTERI_SABLON_CIN : MUSTERI_SABLON); });
  $('#b-duz')?.addEventListener('click', () => go(`#/siparis/${s.id}/duzenle`));
  $('#b-iptal')?.addEventListener('click', async () => {
    const msg = s.durum === 'Sevk Edildi'
      ? 'Bu sipariş sevk edilmiş. İptal edilirse ürünler stoğa <b>iade</b> olarak geri girer ve carinin borcu ters kayıtla kapatılır.'
      : 'Sipariş iptal edilecek ve carinin borcu ters kayıtla kapatılacak.';
    if (!await confirmBox(`Fiş ${s.fis_no} iptal edilsin mi?`, msg, 'İptal et', true)) return;
    try { await api.rpc('siparis_iptal', { p_siparis_id: s.id }); cache.dirty('urunler', 'cariler'); toast(`Fiş ${s.fis_no} iptal edildi`, 'ok'); render(); } catch (e) { fail(e); }
  });
  $('#prt').onclick = () => printFis(s, kal, tah);
  if (isAdmin()) faturaKart(s, pls);
  /* maliyet / kar: musteri yanindayken gorunmesin diye kapali gelir, tiklayinca acilir (yazilar Ingilizce) */
  if (isAdmin() && $('#kar-kart')) {
    $('#kar-kart').innerHTML = `<button type="button" class="btn sm" id="kar-ac" style="margin:0 0 12px">▸ Internal</button><div id="kar-ic" hidden></div>`;
    let yuklendi = false;
    $('#kar-ac').onclick = async () => {
      const ic = $('#kar-ic'), acik = !ic.hidden;
      ic.hidden = acik; $('#kar-ac').textContent = acik ? '▸ Internal' : '▾ Internal';
      if (acik || yuklendi) return;
      ic.innerHTML = '<div class="loading" style="padding:14px"><div class="spinner"></div></div>';
      try {
        const rows = await api.rpc('siparis_maliyet', { p_siparis_id: s.id });
        if (sq !== renderSeq || !$('#kar-ic')) return;
        yuklendi = true;
        ic.innerHTML = rows?.length ? maliyetKart(s, rows, kal) : '<div class="card empty">No cost data</div>';
        $$('#d-yon button').forEach((b) => b.classList.toggle('on', b.dataset.v === s.maliyet_yontemi));
        $('#d-yon')?.addEventListener('click', async (e) => {
          const b = e.target.closest('button'); if (!b || b.dataset.v === s.maliyet_yontemi) return;
          try { await api.update('siparisler', `id=eq.${s.id}`, { maliyet_yontemi: b.dataset.v }); toast(`Method: ${b.dataset.v}`, 'ok'); render(); } catch (err) { fail(err); }
        });
      } catch (err) { ic.innerHTML = `<div class="card empty">${esc(err.message)}</div>`; }
    };
  }
}

/* Logo Isbasi e-Fatura / e-Arsiv: R siparislerde (pazaryeri siparisleri haric) faturayi kesen kart */
const FATURA_HARIC = ['Hepsiburada', 'Trendyol', 'Koçtaş', 'N11'];
async function faturaKart(s, pls) {
  const el = $('#fatura-kart'); if (!el) return;
  const pl = pls[0]?.platform;
  if (s.fatura_tipi !== 'R' || s.durum === 'İptal' || FATURA_HARIC.includes(pl)) return;
  const sq = renderSeq;
  let fat = [];
  try { fat = await api.get('isbasi_faturalar', `select=id,ortam,durum,fatura_no,ettn,tur,tutar,hata,olusturma&siparis_id=eq.${s.id}&order=id.desc`); } catch { return; }
  if (sq !== renderSeq || !$('#fatura-kart')) return;
  const kes = fat.find((f) => f.durum === 'Kesildi'), son = fat[0];
  const zaman = (f) => `${fmtD(String(f.olusturma).slice(0, 10))} ${String(new Date(f.olusturma).toTimeString()).slice(0, 5)}`;
  el.innerHTML = `<div class="card" style="border-left:4px solid ${kes ? 'var(--green)' : 'var(--brand)'}">
    <div style="display:flex;justify-content:space-between;gap:10px;align-items:center;flex-wrap:wrap">
      <div><b>Fatura (Logo İşbaşı)</b> ${kes ? `<span class="badge b-green">Kesildi${kes.ortam === 'test' ? ' · TEST' : ''}</span>` : son?.durum === 'Hata' ? '<span class="badge b-red">Kesilemedi</span>' : '<span class="badge">Kesilmedi</span>'}
        <div class="tiny" style="margin-top:4px">${kes ? esc([kes.fatura_no ? 'No ' + kes.fatura_no : null, kes.tur, kes.ettn ? 'ETTN ' + kes.ettn : null, zaman(kes)].filter(Boolean).join(' · '))
          : son?.durum === 'Hata' ? `<span style="color:var(--red)">${esc(son.hata || '')}</span> · ${zaman(son)}` : `${pl ? esc(pl) + ' siparişi · e-Arşiv internet satışı' : 'Müşteri e-Fatura mükellefiyse e-Fatura, değilse e-Arşiv'} · ${fmtTL(s.genel_toplam)}`}</div></div>
      ${kes && kes.ortam !== 'test' ? '' : `<button class="btn sm primary" id="b-fatura">${son?.durum === 'Hata' ? 'Tekrar dene' : kes ? 'Canlıda kes' : 'Fatura kes'}</button>`}
    </div></div>`;
  $('#b-fatura')?.addEventListener('click', async (e) => {
    const btn = e.currentTarget; // await'ten sonra e.currentTarget bos kalir; bekleme gostergesi icin once al
    if (!await confirmBox(`Fiş ${s.fis_no} için fatura kesilsin mi?`, `<b>${esc(pls[0]?.musteri || s.cari_unvan)}</b> adına ${fmtTL(s.genel_toplam)} (KDV dahil) fatura İşbaşı’nda oluşturulacak.${kes ? '' : ' Test ortamındaysanız GİB’e gitmez.'}`, 'Fatura kes')) return;
    btn.disabled = true; btn.textContent = 'Kesiliyor… (1 dk sürebilir)';
    (async () => {
      const r = await (await api.raw('functions/v1/isbasi-fatura', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ eylem: 'kes', siparis_id: s.id }) })).json();
      if (r.ok) toast(`Fatura kesildi${r.fatura?.fatura_no ? ': ' + r.fatura.fatura_no : ''}${r.fatura?.ortam === 'test' ? ' (test)' : ''}`, 'ok');
      else { const h = String(r.hata || r.fatura?.hata || 'bilinmeyen hata'); toast(`Fatura kesilemedi: ${/timed out|tcp connect|error sending request/i.test(h) ? 'İşbaşı sunucusu şu an yanıt vermiyor, biraz sonra tekrar deneyin' : h}`, 'err'); }
      faturaKart(s, pls);
    })().catch((err) => { btn.disabled = false; btn.textContent = 'Tekrar dene'; fail(err); });
  });
}

/* Siparisin urun maliyetleri ve kari (sadece yonetici gorur; musteriye giden ciktida yok) */
function maliyetOzet(rows) {
  const sat = rows.reduce((a, x) => a + num(x.satis), 0), mal = rows.reduce((a, x) => a + num(x.maliyet), 0);
  const eks = rows.reduce((a, x) => a + num(x.maliyetsiz), 0), tah = rows.some((x) => String(x.kaynak).startsWith('Tahmini'));
  return { sat, mal, kar: sat - mal, marj: sat ? (sat - mal) / sat : null, eks, tah };
}
function maliyetKart(s, rows, kal) {
  const o = maliyetOzet(rows), ad = (r) => kal.find((k) => k.id === r.kalem_id)?.urunler?.ad || '';
  const kr = (v) => `<span style="color:${v < 0 ? 'var(--red)' : 'var(--green)'};font-weight:700">${fmtTL(v)}</span>`;
  return `<div class="card not-kart" style="border-left:4px solid var(--accent)"><h2 style="margin-bottom:4px">Cost &amp; margin <span class="badge">${o.tah ? 'Estimated' : 'Actual'} · ${esc(s.maliyet_yontemi || 'FIFO')}</span></h2>
    <p class="tiny" style="margin:0 0 10px">Excl. VAT. Not shown on customer printouts.${num(s.nakliye_tutar) > 0 ? ` <b>Delivery included in price ${fmtTL(s.nakliye_tutar)}${s.nakliye_tip === 'adet' ? ` (${fmtTL(s.nakliye_deger)} per unit)` : ''} is deducted; sales column is net.</b>` : ''}${o.tah ? ' Not shipped yet, so estimated: import cost if linked to an import, otherwise stock batches (or last purchase cost).' : ''}</p>
    <div style="margin:0 0 10px" class="tiny">Method: <span class="seg" id="d-yon" style="display:inline-flex;padding:2px;vertical-align:middle"><button type="button" data-v="FIFO" style="padding:4px 12px">FIFO</button><button type="button" data-v="LIFO" style="padding:4px 12px">LIFO</button></span></div>
    <div class="table-wrap"><table class="tbl stack"><thead><tr><th>Item</th><th class="r">Qty</th><th class="r">Unit cost</th><th class="r">Cost</th><th class="r">Sales</th><th class="r">Margin</th></tr></thead><tbody>
    ${rows.map((r) => `<tr><td class="w">${esc(ad(r))}${num(r.maliyetsiz) > 0 ? `<div class="tiny" style="color:var(--orange)">${fmtN(num(r.maliyetsiz))} units without cost</div>` : ''}${r.kaynak === 'Tahmini (ithalat)' ? '<div class="tiny">import cost</div>' : ''}</td>
      <td class="r" data-l="Qty">${fmtN(r.miktar)}</td><td class="r" data-l="Unit cost">${r.birim_maliyet !== null ? fmtTL(r.birim_maliyet) : '–'}</td>
      <td class="r" data-l="Cost">${fmtTL(r.maliyet)}</td><td class="r" data-l="Sales">${fmtTL(r.satis)}</td><td class="r" data-l="Margin">${kr(num(r.satis) - num(r.maliyet))}</td></tr>`).join('')}
    </tbody></table></div>
    <div class="stats" style="margin-top:10px">
      <div class="stat"><div class="l">Sales (excl. VAT)</div><div class="v">${fmtTL(o.sat)}</div></div>
      <div class="stat"><div class="l">Cost</div><div class="v">${fmtTL(o.mal)}</div></div>
      <div class="stat"><div class="l">Total margin${o.marj !== null ? ` · ${fmtN(Math.round(o.marj * 1000) / 10)}%` : ''}</div><div class="v">${kr(o.kar)}</div></div></div>
    ${o.eks > 0 ? `<p class="tiny" style="margin:8px 0 0;color:var(--orange)">${fmtN(o.eks)} units have no purchase cost; margin looks higher than it is. <a href="#/stok/hareketler">Enter cost →</a></p>` : ''}</div>`;
}

function sevkEt(id, fis) {
  modal({
    title: `Fiş ${fis} sevk edilsin mi?`,
    body: `<p class="muted small" style="margin-top:0">Sevk edilince ürünler real stoktan düşer.</p>
      <div class="field"><label>Sevk tarihi</label><input class="input" type="date" id="sv-t" value="${today()}"></div>`,
    foot: `<button class="btn" data-close>Vazgeç</button><button class="btn green" id="sv-ok">${icon('truck')}Sevk et</button>`,
    onMount: (m) => {
      $('#sv-ok', m.el).onclick = async (e) => {
        try {
          await busy(e.currentTarget, () => api.rpc('siparis_sevk', { p_siparis_id: id, p_sevk_tarihi: $('#sv-t', m.el).value || today() }));
          m.close(); cache.dirty('urunler'); toast(`Fiş ${fis} sevk edildi`, 'ok'); render();
        } catch (err) { fail(err); }
      };
    }
  });
}

// siparise bagli tahsilatlar (ve dovizli sipariste otomatik kur farki kayitlari)
const sipTahsilatlar = (id) => api.get('cari_hareketler', `select=id,tarih,islem,borc,alacak,odeme_sekli,belge_no,aciklama,para_birimi,kur,doviz_tutar&siparis_id=eq.${id}&otomatik=is.false&order=tarih.asc,id.asc`).catch(() => []);
async function printFis(s, kal, tah = null) {
  let mal = [];
  if (tah === null) tah = await sipTahsilatlar(s.id);
  if (isAdmin() && s.durum !== 'İptal') { try { mal = (await api.rpc('siparis_maliyet', { p_siparis_id: s.id })) || []; } catch { mal = []; } }
  gorselPaylas(`Fiş ${s.fis_no}`, `Fis-${s.fis_no}.png`, fisCanvas(s, kal, null, tah), mal.length ? { secenek: { label: 'Ürün maliyetlerini ve kârı ekle <span class="tiny">(kendi kaydınız için; müşteriye giden çıktıda olmaz)</span>', ciz: (on) => fisCanvas(s, kal, on ? mal : null, tah) } } : {});
}
/* uzun gorseli A4 sayfalara boler (cv.kir: satir sinirlari, satir ortadan kesilmesin) */
function gorselPdf(cv) {
  const W = cv.width, PH = Math.round(W * 841.89 / 595.28);
  if (cv.height <= PH * 1.02) return canvasPdf(cv);
  const kir = (cv.kir || []).filter((y) => y > 0).sort((a, b) => a - b);
  const sayfalar = []; let bas = 0;
  while (bas < cv.height - 4) {
    let son = Math.min(cv.height, bas + PH - 40);
    if (son < cv.height) { const k = kir.filter((y) => y > bas + PH * 0.5 && y <= son).pop(); if (k) son = k; }
    const p = document.createElement('canvas'); p.width = W; p.height = PH;
    const x = p.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, W, PH);
    x.drawImage(cv, 0, bas, W, son - bas, 0, bas ? 40 : 0, W, son - bas);
    sayfalar.push(p); bas = son;
  }
  return canvasPdfSayfalar(sayfalar);
}
function gorselPaylas(baslik, ad, cv0, opt = {}) {
  const ios = /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  const standalone = window.navigator.standalone === true || window.matchMedia('(display-mode: standalone)').matches;
  const adPdf = ad.replace(/\.png$/i, '') + '.pdf';
  let cv = cv0;
  const indir = (b, n) => { const a = document.createElement('a'); a.href = URL.createObjectURL(b); a.download = n; document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1000); };
  const pngBlob = () => new Promise((res) => cv.toBlob(res, 'image/png'));
  modal({
    title: `${baslik} · çıktı`,
    body: `<p class="small muted" style="margin-top:0">${ios ? 'iPhone/iPad: “Paylaş”a basın, açılan menüden <b>Yazdır</b>, WhatsApp veya Dosyalar’a Kaydet’i seçin. PDF için “PDF”e basın.' : 'Yazıcıya göndermek için “Yazdır”; dosya olarak “PDF” ya da “Görsel”, göndermek için “Paylaş”.'}</p>
      ${opt.secenek ? `<label class="check" style="margin:0 0 8px"><input type="checkbox" id="fp-sec"> <span>${opt.secenek.label}</span></label>` : ''}
      <div style="border:1px solid var(--line);border-radius:12px;overflow:hidden;background:#fff"><img id="fis-img" style="width:100%;display:block" alt="${esc(baslik)}"></div>`,
    foot: `${!(ios && standalone) ? '<button class="btn" id="fp-print">' + icon('print') + 'Yazdır</button>' : ''}
      <button class="btn" id="fp-pdf">${icon('download')}PDF</button>
      <button class="btn" id="fp-dl">${icon('download')}Görsel</button>
      ${navigator.canShare ? '<button class="btn primary" id="fp-share">Paylaş' + (ios ? ' / Yazdır' : '') + '</button>' : ''}`,
    onMount: (m) => {
      const goster = () => { $('#fis-img', m.el).src = cv.toDataURL('image/png'); };
      goster();
      $('#fp-sec', m.el)?.addEventListener('change', (e) => { cv = opt.secenek.ciz(e.target.checked); goster(); });
      $('#fp-print', m.el)?.addEventListener('click', () => {
        $('#print-root').innerHTML = `<img src="${cv.toDataURL('image/png')}" style="width:100%">`;
        setTimeout(() => window.print(), 50);
      });
      $('#fp-dl', m.el).onclick = async () => indir(await pngBlob(), ad);
      $('#fp-pdf', m.el).onclick = async () => {
        const pdf = gorselPdf(cv);
        if (ios && navigator.canShare) {
          try { const file = new File([pdf], adPdf, { type: 'application/pdf' }); if (navigator.canShare({ files: [file] })) { await navigator.share({ files: [file], title: baslik }); return; } }
          catch (e) { if (e.name === 'AbortError') return; }
        }
        indir(pdf, adPdf);
      };
      $('#fp-share', m.el)?.addEventListener('click', async () => {
        try {
          const file = new File([await pngBlob()], ad, { type: 'image/png' });
          if (navigator.canShare({ files: [file] })) await navigator.share({ files: [file], title: baslik });
          else $('#fp-dl', m.el).click();
        } catch (e) { if (e.name !== 'AbortError') fail(e); }
      });
    }
  });
}

/* Cari ekstresi: tarih araligi + R/GR secilip musteriye gorsel olarak gonderilir */
function ekstreGonder(c, eks, tip0 = 'Tümü') {
  const ilk = eks.length ? eks[0].tarih : today();
  const uc = new Date(); uc.setMonth(uc.getMonth() - 3); const ucAy = uc.toISOString().slice(0, 10);
  modal({
    title: 'Ekstre gönder',
    body: `<div class="grid2"><div class="field"><label>Başlangıç</label><input class="input" type="date" id="ek-bas" value="${ucAy < ilk ? ilk : ucAy}"></div>
        <div class="field"><label>Bitiş</label><input class="input" type="date" id="ek-bit" value="${today()}"></div></div>
      <div class="chips" style="margin-top:2px">${[['Bu ay', '0'], ['Son 3 ay', '3'], ['Bu yıl', 'y'], ['Tüm hareketler', 'h']].map(([t, v]) => `<button type="button" class="chip" data-p="${v}">${t}</button>`).join('')}</div>
      <div class="field"><label>Hareketler</label><div class="seg" id="ek-tip">${['Tümü', 'R', 'GR'].map((t) => `<button type="button" data-v="${t}" class="${t === tip0 ? 'on' : ''}">${t === 'Tümü' ? 'R + GR' : t}</button>`).join('')}</div></div>
      <p class="tiny" style="margin:8px 0 0">Başlangıçtan önceki hareketler “Devreden bakiye” satırında toplanır. Sevk edilmemiş siparişler ekstreye girmez.</p>`,
    foot: `<button class="btn primary" id="ek-ok">${icon('print')}Ekstreyi hazırla</button>`,
    onMount: (mm) => {
      const E = (q) => $(q, mm.el);
      E('#ek-tip').onclick = (e) => { const b = e.target.closest('button'); if (!b) return; $$('button', E('#ek-tip')).forEach((x) => x.classList.toggle('on', x === b)); };
      $$('[data-p]', mm.el).forEach((b) => (b.onclick = () => {
        const v = b.dataset.p;
        E('#ek-bit').value = today();
        E('#ek-bas').value = v === 'h' ? ilk : v === 'y' ? `${today().slice(0, 4)}-01-01` : v === '0' ? today().slice(0, 8) + '01' : ucAy;
      }));
      E('#ek-ok').onclick = () => {
        const bas = E('#ek-bas').value || ilk, bit = E('#ek-bit').value || today();
        const tip = $('button.on', E('#ek-tip'))?.dataset.v || 'Tümü';
        const rows = eks.filter((h) => !h.sevk_bekliyor && (tip === 'Tümü' || h.fatura_tipi === tip));
        const devir = rows.filter((h) => h.tarih < bas).reduce((a, h) => a + num(h.borc) - num(h.alacak), 0);
        const ic = rows.filter((h) => h.tarih >= bas && h.tarih <= bit);
        mm.close();
        gorselPaylas(`${c.unvan} ekstresi`, `Ekstre-${String(c.kod || 'cari')}-${bit}.png`, ekstreCanvas(c, ic, devir, bas, bit, tip));
      };
    }
  });
}
/* Ciktilarda saga hizali sayi kolonlari: metinleri olcer, ust uste binmeyecek sekilde sag kenarlari belirler.
   kol: soldan saga [{ sag: varsayilan sag kenar, t: [[metin, font], ...] }]. En sagdaki kolon yerinde kalir,
   digerleri gerekirse sola kayar. sol: soldaki metin (urun adi vb.) icin kalan en sag nokta. */
function kolonYerlestir(x, kol, bosluk = 32) {
  const gen = kol.map((k) => k.t.reduce((m, [t, f]) => { x.font = f; return Math.max(m, x.measureText(String(t ?? '')).width); }, 0));
  const sag = []; let sinir = Infinity;
  for (let i = kol.length - 1; i >= 0; i--) { sag[i] = Math.min(kol[i].sag, sinir); sinir = sag[i] - gen[i] - bosluk; }
  return { sag, sol: sinir };
}
function ekstreCanvas(c, rows, devir, bas, bit, tip) {
  const W = 1240, pad = 60, rowH = 64;
  const H = 520 + (rows.length + 1) * rowH + 300;
  const cv = document.createElement('canvas'); cv.width = W; cv.height = H;
  const x = cv.getContext('2d');
  const F = (w, sz) => `${w} ${sz}px -apple-system, "Segoe UI", Roboto, Helvetica, Arial, sans-serif`;
  const kes = (t, w) => { t = String(t || ''); while (x.measureText(t).width > w && t.length > 3) t = t.slice(0, -2); return t; };
  x.fillStyle = '#fff'; x.fillRect(0, 0, W, H);
  x.fillStyle = '#16213a'; x.fillRect(0, 0, W, 150);
  x.textBaseline = 'middle'; x.fillStyle = '#fff'; x.font = F(800, 44); x.fillText('Cari Hesap Ekstresi', pad, 62);
  x.textAlign = 'right'; x.font = F(600, 26); x.fillStyle = '#c9d2e6';
  x.fillText(`${fmtD(bas)} – ${fmtD(bit)}`, W - pad, 56); x.fillText(tip === 'Tümü' ? 'R + GR' : `${tip} hareketleri`, W - pad, 100); x.textAlign = 'left';
  let y = 210;
  x.fillStyle = '#5b6578'; x.font = F(600, 24); x.fillText('SAYIN', pad, y);
  x.fillStyle = '#16213a'; x.font = F(800, 36); x.fillText(kes(c.unvan, W - 2 * pad), pad, y + 44);
  x.fillStyle = '#5b6578'; x.font = F(500, 26); x.fillText([c.kod, c.sehir, c.vergi_no ? 'VKN/TC ' + c.vergi_no : ''].filter(Boolean).join('  ·  '), pad, y + 90);
  y = 370;
  const C = { tarih: pad, ac: pad + 170, borc: 820, alacak: 1000, bak: W - pad };
  { let b0 = devir; const bk = [fmtTL(b0)]; let tb0 = 0, ta0 = 0; rows.forEach((h) => { b0 += num(h.borc) - num(h.alacak); tb0 += num(h.borc); ta0 += num(h.alacak); bk.push(fmtTL(b0)); });
    const k = kolonYerlestir(x, [
      { sag: C.borc, t: [['BORÇ', F(700, 22)], ...rows.filter((h) => num(h.borc)).map((h) => [fmtTL(h.borc), F(500, 26)]), [fmtTL(tb0), F(700, 26)]] },
      { sag: C.alacak, t: [['ALACAK', F(700, 22)], ...rows.filter((h) => num(h.alacak)).map((h) => [fmtTL(h.alacak), F(500, 26)]), [fmtTL(ta0), F(700, 26)]] },
      { sag: C.bak, t: [['BAKİYE', F(700, 22)], ...bk.map((t) => [t, F(700, 26)])] }]);
    [C.borc, C.alacak, C.bak] = k.sag; C.acW = Math.max(200, k.sol - C.ac); }
  x.fillStyle = '#f1f4f9'; x.fillRect(pad - 10, y - 30, W - 2 * pad + 20, 60);
  x.fillStyle = '#5b6578'; x.font = F(700, 22);
  x.fillText('TARİH', C.tarih, y); x.fillText('İŞLEM', C.ac, y); x.textAlign = 'right'; x.fillText('BORÇ', C.borc, y); x.fillText('ALACAK', C.alacak, y); x.fillText('BAKİYE', C.bak, y); x.textAlign = 'left';
  y += 60;
  let bak = devir, tb = 0, ta = 0;
  const cizgi = () => { x.strokeStyle = '#e3e7ef'; x.lineWidth = 2; x.beginPath(); x.moveTo(pad - 10, y + 30); x.lineTo(W - pad + 10, y + 30); x.stroke(); };
  x.fillStyle = '#16213a'; x.font = F(600, 26); x.fillText(fmtD(bas), C.tarih, y); x.fillText('Devreden bakiye', C.ac, y);
  x.textAlign = 'right'; x.font = F(700, 26); x.fillText(fmtTL(bak), C.bak, y); x.textAlign = 'left'; cizgi(); y += rowH;
  rows.forEach((h) => {
    bak += num(h.borc) - num(h.alacak); tb += num(h.borc); ta += num(h.alacak);
    x.fillStyle = '#16213a'; x.font = F(500, 26); x.fillText(fmtD(h.tarih), C.tarih, y - 8);
    x.font = F(600, 26); x.fillText(kes(`${h.islem}${h.ithalat_fis ? ' · İthalat' : ''}${h.belge_no ? ' · ' + h.belge_no : h.ithalat_fis ? ' · Fiş ' + h.ithalat_fis : ''}`, C.acW), C.ac, y - 8);
    const alt = [h.fatura_tipi, h.odeme_sekli, h.aciklama].filter(Boolean).join(' · ');
    if (alt) { x.fillStyle = '#7a8496'; x.font = F(500, 20); x.fillText(kes(alt, C.acW), C.ac, y + 20); }
    x.textAlign = 'right'; x.fillStyle = '#16213a'; x.font = F(500, 26);
    if (num(h.borc)) x.fillText(fmtTL(h.borc), C.borc, y - 8);
    if (num(h.alacak)) x.fillText(fmtTL(h.alacak), C.alacak, y - 8);
    x.font = F(700, 26); x.fillText(fmtTL(bak), C.bak, y - 8); x.textAlign = 'left';
    cizgi(); y += rowH;
  });
  if (!rows.length) { x.fillStyle = '#7a8496'; x.font = F(500, 24); x.fillText('Bu dönemde hareket yok', C.ac, y); y += rowH; }
  y += 20;
  x.textAlign = 'right'; x.fillStyle = '#5b6578'; x.font = F(700, 26);
  x.fillText('Dönem toplamı', Math.min(C.ac + 420, C.ac + C.acW), y); x.fillText(fmtTL(tb), C.borc, y); x.fillText(fmtTL(ta), C.alacak, y);
  y += 70;
  x.strokeStyle = '#16213a'; x.lineWidth = 3; x.beginPath(); x.moveTo(560, y - 36); x.lineTo(W - pad, y - 36); x.stroke();
  x.fillStyle = '#16213a'; x.font = F(800, 34);
  const bakEt = Math.abs(bak) >= 0.005 ? fmtTL(Math.abs(bak)) : '';
  x.fillText(Math.abs(bak) < 0.005 ? 'Hesap kapalı' : bak > 0 ? 'Borç bakiyeniz' : 'Alacak bakiyeniz', bakEt ? Math.min(900, W - pad - x.measureText(bakEt).width - 40) : W - pad, y);
  if (Math.abs(bak) >= 0.005) x.fillText(fmtTL(Math.abs(bak)), W - pad, y);
  if (bak > 0.005 && num(c.ithalat_kalan) > 0.005 && bit >= today()) { y += 46; x.fillStyle = '#2f5fb3'; x.font = F(600, 26); x.fillText(`bunun ${fmtTL(Math.min(num(c.ithalat_kalan), bak))} tutarı ithalat siparişinden kalan`, W - pad, y); }
  x.textAlign = 'left';
  y += 60; x.fillStyle = '#7a8496'; x.font = F(500, 22); x.fillText(`Düzenlenme: ${fmtD(today())}`, pad, y);
  const out = document.createElement('canvas'); out.width = W; out.height = Math.min(H, y + 40);
  out.getContext('2d').drawImage(cv, 0, 0);
  return out;
}

/* Fisi A5 benzeri bir gorsele cizer (Turkce karakterler sorunsuz) */
/* Ithalat siparisi ciktisi */
function cinCanvas(c, kal, fab, ek = null) {
  const W = 1240, pad = 70, H = 1400 + kal.length * 56 + fab.length * 50 + (ek ? 600 + kal.length * 50 + ek.mas.length * 50 : 0);
  const cv = document.createElement('canvas'); cv.width = W; cv.height = H;
  const x = cv.getContext('2d'); const kir = [];
  const F = (w, sz) => `${w} ${sz}px -apple-system, "Segoe UI", Roboto, Helvetica, Arial, sans-serif`;
  const kes = (t, w) => { t = String(t ?? ''); while (x.measureText(t).width > w && t.length > 3) t = t.slice(0, -2); return t; };
  const pb = c.para_birimi || 'TRY', P = (v) => fmtPB(v, pb);
  x.fillStyle = '#fff'; x.fillRect(0, 0, W, H);
  x.fillStyle = '#16213a'; x.fillRect(0, 0, W, 150); x.textBaseline = 'middle';
  x.fillStyle = '#fff'; x.font = F(800, 46); x.fillText('İthalat Siparişi', pad, 62);
  x.font = F(500, 26); x.fillStyle = '#c9d2e6'; x.fillText(kes(state.ayarlar?.firma_adi || '', 600), pad, 112);
  x.textAlign = 'right'; x.fillStyle = '#fff'; x.font = F(800, 44); x.fillText(kes(cinNo(c.no, c.kod), 520), W - pad, 62);
  x.font = F(600, 26); x.fillStyle = '#c9d2e6'; x.fillText(`${fmtD(c.tarih)} · ${c.fatura_tipi || ''}`, W - pad, 112); x.textAlign = 'left';
  let y = 210;
  x.fillStyle = '#5b6578'; x.font = F(600, 24); x.fillText('FABRİKA / TEDARİKÇİ', pad, y);
  x.fillStyle = '#16213a'; x.font = F(800, 36); x.fillText(kes(c.fabrika_ad, W - 2 * pad), pad, y + 44);
  x.fillStyle = '#5b6578'; x.font = F(500, 26); x.fillText(kes([c.durum, c.nakliye_sekli, pb !== 'TRY' ? pb : 'TL'].filter(Boolean).join('  ·  '), W - 2 * pad), pad, y + 90);
  y = 360;
  const kv = [['Varış limanı', c.liman], ['Konteyner', c.konteyner_no], ['Takip / B/L', c.takip_no], ['Tahmini varış', c.tahmini_varis ? fmtD(c.tahmini_varis) : ''], ['Teslim alındı', c.teslim_tarihi ? fmtD(c.teslim_tarihi) : '']].filter(([, v]) => v);
  kv.forEach(([k, v]) => { x.fillStyle = '#5b6578'; x.font = F(600, 24); x.fillText(k, pad, y); x.fillStyle = '#16213a'; x.font = F(600, 26); x.fillText(kes(v, W - 2 * pad - 300), pad + 300, y); y += 44; });
  if (kv.length) y += 30;
  // kolon sag kenarlari (miktar, birim fiyat, tutar) metin genisligine gore; urun adi kalan alana sigar
  const H22 = F(700, 22);
  let R = kolonYerlestir(x, [
    { sag: 770, t: [['MİKTAR', H22], ...kal.map((k) => [`${fmtN(k.miktar)} ${k.urunler?.birim || ''}`, F(500, 26)])] },
    { sag: 980, t: [['BİRİM FİYAT', H22], ...kal.map((k) => [P(k.birim_fiyat), F(500, 26)])] },
    { sag: W - pad, t: [['TUTAR', H22], ...kal.map((k) => [k.kaynak_kalem_id ? '–' : P(num(k.miktar) * num(k.birim_fiyat)), F(700, 26)])] }], 44);
  let adW = Math.min(560, R.sol - pad);
  const baslikSat = (a) => { kir.push(y - 34); x.fillStyle = '#f1f4f9'; x.fillRect(pad - 10, y - 30, W - 2 * pad + 20, 60); x.fillStyle = '#5b6578'; x.font = H22; x.fillText(a[0], pad, y); x.textAlign = 'right'; a.slice(1).forEach((t, i) => x.fillText(t, R.sag[i], y)); x.textAlign = 'left'; y += 58; };
  const cizgi = () => { x.strokeStyle = '#e3e7ef'; x.lineWidth = 2; x.beginPath(); x.moveTo(pad - 10, y + 26); x.lineTo(W - pad + 10, y + 26); x.stroke(); };
  baslikSat(['ÜRÜN', 'MİKTAR', 'BİRİM FİYAT', 'TUTAR']);
  kal.forEach((k) => {
    kir.push(y - 28);
    x.fillStyle = '#16213a'; x.font = F(600, 26); x.fillText(kes(k.urunler?.ad, adW), pad, y - 8);
    x.fillStyle = '#7a8496'; x.font = F(500, 19); x.fillText(kes([k.urunler?.kod, num(k.devreden) ? `${fmtN(k.devreden)} sonraki sevkiyata` : '', k.kaynak_kalem_id ? 'önceki siparişten devreden, önceden ödendi' : ''].filter(Boolean).join(' · '), adW), pad, y + 16);
    x.textAlign = 'right'; x.fillStyle = '#16213a'; x.font = F(500, 26);
    x.fillText(`${fmtN(k.miktar)} ${k.urunler?.birim || ''}`, R.sag[0], y);
    x.fillText(P(k.birim_fiyat), R.sag[1], y);
    x.font = F(700, 26); x.fillText(k.kaynak_kalem_id ? '–' : P(num(k.miktar) * num(k.birim_fiyat)), R.sag[2], y); x.textAlign = 'left';
    cizgi(); y += 56;
  });
  y += 24; kir.push(y - 30);
  const tr = (l, v, big, renk) => { x.textAlign = 'right'; x.fillStyle = renk || (big ? '#16213a' : '#5b6578'); x.font = F(big ? 800 : 600, big ? 34 : 26); x.fillText(l, Math.min(860, W - pad - x.measureText(v).width - 40), y); x.fillText(v, W - pad, y); x.textAlign = 'left'; y += big ? 58 : 44; };
  if (num(c.toplam_brut) - num(c.toplam) > 0.004) { tr('Toplam', P(c.toplam_brut)); tr(`İskonto${c.iskonto_tip === '%' ? ' %' + fmtN(c.iskonto_deger) : ''}`, '−' + P(num(c.toplam_brut) - num(c.toplam))); }
  tr('SİPARİŞ TOPLAMI', P(c.toplam), true);
  tr('Fabrikaya ödenen', P(c.fabrika_odenen));
  tr('Fabrikaya kalan', P(c.fabrika_kalan), false, num(c.fabrika_kalan) > 0.005 ? '#c0392b' : null);
  if (fab.length) {
    y += 30; kir.push(y - 34);
    x.fillStyle = '#16213a'; x.font = F(800, 26); x.fillText('FABRİKA ÖDEME PLANI', pad, y); y += 20;
    x.strokeStyle = '#16213a'; x.lineWidth = 2; x.beginPath(); x.moveTo(pad, y); x.lineTo(W - pad, y); x.stroke(); y += 36;
    const fDur = (p) => (p.odendi ? `Ödendi${p.odeme_tarihi ? ' ' + fmtD(p.odeme_tarihi) : ''}${p.odenen_kur ? ` · kur ${fmtN(p.odenen_kur)}` : ''}` : 'Bekliyor');
    const fK = kolonYerlestir(x, [{ sag: 900, t: fab.map((p) => [fmtPB(p.tutar_hesap, p.para_birimi || pb), F(700, 24)]) }, { sag: W - pad, t: fab.map((p) => [fDur(p), F(600, 22)]) }]);
    fab.forEach((p) => {
      kir.push(y - 26);
      x.fillStyle = '#16213a'; x.font = F(600, 24); x.fillText(p.vade ? fmtD(p.vade) : 'tarih yok', pad, y);
      x.fillStyle = '#5b6578'; x.font = F(500, 22); x.fillText(kes(p.aciklama || (p.yuzde ? `%${fmtN(num(p.yuzde) * (num(p.yuzde) <= 1 ? 100 : 1))}` : ''), Math.min(420, fK.sol - pad - 200)), pad + 200, y);
      x.textAlign = 'right'; x.fillStyle = '#16213a'; x.font = F(700, 24); x.fillText(fmtPB(p.tutar_hesap, p.para_birimi || pb), fK.sag[0], y);
      x.fillStyle = p.odendi ? '#1e8e3e' : '#5b6578'; x.font = F(600, 22); x.fillText(fDur(p), fK.sag[1], y); x.textAlign = 'left';
      cizgi(); y += 50;
    });
  }
  if (ek) {
    const malBy = Object.fromEntries(ek.mal.map((r) => [r.kalem_id, r]));
    if (ek.mal.length) {
    y += 40; kir.push(y - 34);
    x.fillStyle = '#16213a'; x.font = F(800, 26); x.fillText(`MALİYET (KDV hariç, ₺${ek.kur ? ` · kur ${fmtN(ek.kur)}` : ''})`, pad, y); y += 46;
    const mk = kal.filter((k) => malBy[k.id]);
    // dovizli sipariste birim maliyetin doviz karsiligi da yazilir (maliyet kuruyla)
    const mD = pb !== 'TRY' && num(ek.kur) > 0, bD = (m) => (m.birim_maliyet !== null ? P(num(m.birim_maliyet) / num(ek.kur)) : '–');
    R = kolonYerlestir(x, [
      { sag: mD ? 620 : 740, t: [['DEPOYA', H22], ...mk.map((k) => { const m = malBy[k.id]; return [m.dahil ? 'dahil' : fmtN(num(m.miktar) || (num(k.miktar) - num(k.devreden))), F(500, 24)]; })] },
      { sag: mD ? 810 : 950, t: [['BİRİM MALİYET', H22], ...mk.map((k) => [malBy[k.id].birim_maliyet !== null ? fmtTL(malBy[k.id].birim_maliyet) : '–', F(500, 24)])] },
      ...(mD ? [{ sag: 970, t: [[`BİRİM (${PB[pb]})`, H22], ...mk.map((k) => [bD(malBy[k.id]), F(600, 24)])] }] : []),
      { sag: W - pad, t: [['TOPLAM', H22], ...mk.map((k) => [fmtTL(num(malBy[k.id].fob_tl) + num(malBy[k.id].masraf_tl)), F(700, 24)])] }], 36);
    adW = Math.min(560, R.sol - pad);
    baslikSat(mD ? ['ÜRÜN', 'DEPOYA', 'BİRİM MALİYET', `BİRİM (${PB[pb]})`, 'TOPLAM'] : ['ÜRÜN', 'DEPOYA', 'BİRİM MALİYET', 'TOPLAM']);
    let top = 0;
    kal.forEach((k) => {
      const m = malBy[k.id]; if (!m) return; kir.push(y - 26);
      const adet = num(m.miktar) || (num(k.miktar) - num(k.devreden));
      x.fillStyle = '#16213a'; x.font = F(600, 24); x.fillText(kes(k.urunler?.ad, adW), pad, y);
      x.textAlign = 'right'; x.font = F(500, 24);
      x.fillText(m.dahil ? 'dahil' : fmtN(adet), R.sag[0], y);
      x.fillText(m.birim_maliyet !== null ? fmtTL(m.birim_maliyet) : '–', R.sag[1], y);
      if (mD) { x.fillStyle = '#2f5fb3'; x.font = F(600, 24); x.fillText(bD(m), R.sag[2], y); x.fillStyle = '#16213a'; }
      const t = num(m.fob_tl) + num(m.masraf_tl); top += t;
      x.font = F(700, 24); x.fillText(fmtTL(t), R.sag[mD ? 3 : 2], y); x.textAlign = 'left';
      cizgi(); y += 50;
    });
    y += 16; tr('Toplam maliyet', fmtTL(top), true);
    }
    if (ek.mas.length) {
      y += 20; kir.push(y - 34);
      x.fillStyle = '#16213a'; x.font = F(800, 26); x.fillText('VERGİ VE MASRAFLAR', pad, y); y += 20;
      x.strokeStyle = '#16213a'; x.lineWidth = 2; x.beginPath(); x.moveTo(pad, y); x.lineTo(W - pad, y); x.stroke(); y += 36;
      const mK = kolonYerlestir(x, [{ sag: 900, t: ek.mas.map((p) => [fmtTL(p.tutar_tl), F(700, 24)]) }, { sag: W - pad, t: [['Bekliyor', F(600, 22)], ['Ödendi', F(600, 22)]] }]);
      ek.mas.forEach((p) => {
        kir.push(y - 26);
        x.fillStyle = '#16213a'; x.font = F(600, 24); x.fillText(kes(p.kategori, 260), pad, y);
        x.fillStyle = '#5b6578'; x.font = F(500, 22); x.fillText(kes([p.vade ? fmtD(p.vade) : '', p.aciklama].filter(Boolean).join(' · '), Math.min(360, mK.sol - pad - 270)), pad + 270, y);
        x.textAlign = 'right'; x.fillStyle = '#16213a'; x.font = F(700, 24); x.fillText(fmtTL(p.tutar_tl), mK.sag[0], y);
        x.fillStyle = p.odendi ? '#1e8e3e' : '#5b6578'; x.font = F(600, 22); x.fillText(p.odendi ? 'Ödendi' : 'Bekliyor', mK.sag[1], y); x.textAlign = 'left';
        cizgi(); y += 50;
      });
      y += 10; tr('Vergi + masraf toplamı', fmtTL(ek.mas.reduce((a, p) => a + num(p.tutar_tl), 0)));
    }
  }
  if (c.aciklama) { y += 10; x.fillStyle = '#5b6578'; x.font = F(500, 24); x.fillText(kes('Not: ' + c.aciklama, W - 2 * pad), pad, y); y += 40; }
  y += 10; x.fillStyle = '#7a8496'; x.font = F(500, 20); x.fillText(`Düzenlenme: ${fmtD(today())}`, pad, y);
  const out = document.createElement('canvas'); out.width = W; out.height = Math.min(H, y + 40);
  out.getContext('2d').drawImage(cv, 0, 0); out.kir = kir;
  return out;
}

/* Mal alisi fisi (ayni kayitta girilen alis hareketleri) */
function alisCanvas(rows) {
  const h0 = rows[0];
  const W = 1240, pad = 70, H = 1100 + rows.length * 56;
  const cv = document.createElement('canvas'); cv.width = W; cv.height = H;
  const x = cv.getContext('2d'); const kir = [];
  const F = (w, sz) => `${w} ${sz}px -apple-system, "Segoe UI", Roboto, Helvetica, Arial, sans-serif`;
  const kes = (t, w) => { t = String(t ?? ''); while (x.measureText(t).width > w && t.length > 3) t = t.slice(0, -2); return t; };
  const pb = h0.para_birimi && h0.para_birimi !== 'TRY' ? h0.para_birimi : 'TRY';
  const P = (v) => (pb === 'TRY' ? fmtTL(v) : fmtPB(v, pb));
  const fiyat = (h) => (pb === 'TRY' ? h.birim_maliyet : h.doviz_maliyet ?? (h.birim_maliyet !== null && num(h.kur) ? num(h.birim_maliyet) / num(h.kur) : null));
  x.fillStyle = '#fff'; x.fillRect(0, 0, W, H);
  x.fillStyle = '#16213a'; x.fillRect(0, 0, W, 150); x.textBaseline = 'middle';
  x.fillStyle = '#fff'; x.font = F(800, 46); x.fillText('Mal Alış Fişi', pad, 62);
  x.font = F(500, 26); x.fillStyle = '#c9d2e6'; x.fillText(kes(state.ayarlar?.firma_adi || '', 600), pad, 112);
  x.textAlign = 'right'; x.fillStyle = '#fff'; x.font = F(800, 40); x.fillText(kes(h0.belge_no ? `Belge ${h0.belge_no}` : '', 520), W - pad, 62);
  x.font = F(600, 26); x.fillStyle = '#c9d2e6'; x.fillText([fmtD(h0.tarih), h0.fatura_tipi].filter(Boolean).join(' · '), W - pad, 112); x.textAlign = 'left';
  let y = 210;
  x.fillStyle = '#5b6578'; x.font = F(600, 24); x.fillText('TEDARİKÇİ', pad, y);
  x.fillStyle = '#16213a'; x.font = F(800, 36); x.fillText(kes(h0.tedarikci || '—', W - 2 * pad), pad, y + 44);
  y = 350;
  const fiyatT = (h) => { const f = fiyat(h); return f === null || f === undefined ? ['–', '–'] : [P(f), P(num(f) * num(h.miktar))]; };
  const R = kolonYerlestir(x, [
    { sag: 740, t: [['MİKTAR', F(700, 22)], ...rows.map((h) => [`${fmtN(h.miktar)} ${h.urunler?.birim || ''}`, F(500, 26)])] },
    { sag: 980, t: [['BİRİM FİYAT', F(700, 22)], ...rows.map((h) => [fiyatT(h)[0], F(500, 26)])] },
    { sag: W - pad, t: [['TUTAR', F(700, 22)], ...rows.map((h) => [fiyatT(h)[1], F(700, 26)])] }]);
  const cols = [pad, ...R.sag]; const adW = Math.min(540, R.sol - pad);
  kir.push(y - 34);
  x.fillStyle = '#f1f4f9'; x.fillRect(pad - 10, y - 30, W - 2 * pad + 20, 60);
  x.fillStyle = '#5b6578'; x.font = F(700, 22); x.fillText('ÜRÜN', cols[0], y); x.textAlign = 'right';
  x.fillText('MİKTAR', cols[1], y); x.fillText('BİRİM FİYAT', cols[2], y); x.fillText('TUTAR', cols[3], y); x.textAlign = 'left';
  y += 58;
  let ara = 0, eksik = false;
  rows.forEach((h) => {
    kir.push(y - 28);
    const f = fiyat(h); if (f === null || f === undefined) eksik = true; else ara += num(f) * num(h.miktar);
    x.fillStyle = '#16213a'; x.font = F(600, 26); x.fillText(kes(h.urunler?.ad, adW), cols[0], y - 8);
    x.fillStyle = '#7a8496'; x.font = F(500, 19); x.fillText(kes(h.urunler?.kod, adW), cols[0], y + 16);
    x.textAlign = 'right'; x.fillStyle = '#16213a'; x.font = F(500, 26);
    x.fillText(`${fmtN(h.miktar)} ${h.urunler?.birim || ''}`, cols[1], y);
    x.fillText(f === null || f === undefined ? '–' : P(f), cols[2], y);
    x.font = F(700, 26); x.fillText(f === null || f === undefined ? '–' : P(num(f) * num(h.miktar)), cols[3], y); x.textAlign = 'left';
    x.strokeStyle = '#e3e7ef'; x.lineWidth = 2; x.beginPath(); x.moveTo(pad - 10, y + 26); x.lineTo(W - pad + 10, y + 26); x.stroke();
    y += 56;
  });
  y += 24; kir.push(y - 30);
  const tr = (l, v, big) => { x.textAlign = 'right'; x.fillStyle = big ? '#16213a' : '#5b6578'; x.font = F(big ? 800 : 600, big ? 34 : 26); x.fillText(l, Math.min(860, W - pad - x.measureText(v).width - 40), y); x.fillText(v, W - pad, y); x.textAlign = 'left'; y += big ? 58 : 44; };
  const kdv = h0.fatura_tipi === 'R' ? num(h0.kdv_orani) : 0;
  if (eksik && !ara) { x.fillStyle = '#5b6578'; x.font = F(500, 24); x.fillText('Alış fiyatı girilmemiş.', pad, y); y += 40; } else {
  tr(`Ara toplam${eksik ? ' (fiyatı girilenler)' : ''}`, P(ara));
  if (kdv > 0) tr(`KDV (%${fmtN(kdv * 100)})`, P(ara * kdv));
  x.strokeStyle = '#16213a'; x.lineWidth = 3; x.beginPath(); x.moveTo(600, y - 22); x.lineTo(W - pad, y - 22); x.stroke(); y += 12;
  tr('GENEL TOPLAM', P(ara * (1 + kdv)), true);
  if (pb !== 'TRY' && num(h0.kur)) tr(`TL karşılığı (kur ${fmtN(h0.kur)})`, fmtTL(ara * (1 + kdv) * num(h0.kur)));
  }
  if (h0.aciklama) { y += 10; x.fillStyle = '#5b6578'; x.font = F(500, 24); x.fillText(kes('Not: ' + h0.aciklama, W - 2 * pad), pad, y); y += 40; }
  const out = document.createElement('canvas'); out.width = W; out.height = Math.min(H, y + 40);
  out.getContext('2d').drawImage(cv, 0, 0); out.kir = kir;
  return out;
}
async function alisFisiGoster(id) {
  try {
    await cache.ayarlar();
    const [h] = await api.get('stok_hareketleri', `select=tarih,olusturma,tedarikci,belge_no,cari_id&id=eq.${id}`);
    if (!h) return toast('Hareket bulunamadı', 'err');
    const q = (k, v) => `&${k}=${v === null || v === undefined ? 'is.null' : 'eq.' + encodeURIComponent(v)}`;
    const rows = await api.get('stok_hareketleri', `select=*,urunler(ad,kod,birim)&islem=eq.${encodeURIComponent('Alış')}&siparis_id=is.null&cin_kalem_id=is.null&tarih=eq.${h.tarih}${q('olusturma', h.olusturma)}${q('tedarikci', h.tedarikci)}${q('belge_no', h.belge_no)}&order=id.asc`);
    const ad = `Alis-${h.tarih}${h.belge_no ? '-' + String(h.belge_no).replace(/[^\w-]+/g, '') : ''}.png`;
    gorselPaylas('Mal alış fişi', ad, alisCanvas(rows.length ? rows : [h]));
  } catch (e) { fail(e); }
}

/* siparis alti iskonto etiketi: "İskonto %10" ya da "İskonto (250 $)" */
function iskontoEtiket(s) {
  const pb = s.para_birimi || 'TRY';
  return s.iskonto_tip === '%' ? `İskonto %${fmtN(s.iskonto_deger)}` : s.iskonto_tip === 'tutar' && pb !== 'TRY' ? `İskonto (${fmtPB(s.iskonto_deger, pb)})` : 'İskonto';
}
function fisCanvas(s, kal, mal = null, tah = []) {
  tah = (tah || []).filter((h) => h.islem === 'Tahsilat');
  // dovizli sipariste birim fiyat ve tutarin doviz karsiligi da yazilir
  const dvz = s.para_birimi && s.para_birimi !== 'TRY' && num(s.kur) > 0;
  const dF = (k) => (k.doviz_fiyat !== null && k.doviz_fiyat !== undefined ? num(k.doviz_fiyat) : num(k.birim_fiyat) / num(s.kur));
  const W = 1240, pad = 70, rowH = dvz ? 80 : 52;
  const isk = num(s.iskonto_tutar) > 0;
  const H = 560 + kal.length * rowH + (s.aciklama ? 80 : 0) + 260 + (isk ? 100 : 0) + (mal ? 420 + mal.length * 52 : 0) + (tah.length ? 300 + tah.length * 64 : 0);
  const cv = document.createElement('canvas'); cv.width = W; cv.height = H;
  const c = cv.getContext('2d');
  const F = (w, sz) => `${w} ${sz}px -apple-system, "Segoe UI", Roboto, Helvetica, Arial, sans-serif`;
  c.fillStyle = '#fff'; c.fillRect(0, 0, W, H);
  c.fillStyle = '#16213a'; c.fillRect(0, 0, W, 150);
  c.fillStyle = '#fff'; c.font = F(800, 46); c.textBaseline = 'middle';
  c.fillText('Sipariş Fişi', pad, 62); // firma adi fiste yazmaz
  c.textAlign = 'right'; c.fillStyle = '#fff'; c.font = F(800, 44); c.fillText(`#${s.fis_no}`, W - pad, 62);
  c.font = F(600, 26); c.fillStyle = '#c9d2e6'; c.fillText(`${fmtD(s.tarih)} · ${s.fatura_tipi}`, W - pad, 112);
  c.textAlign = 'left';
  let y = 210;
  c.fillStyle = '#5b6578'; c.font = F(600, 24); c.fillText('MÜŞTERİ', pad, y);
  c.fillStyle = '#16213a'; c.font = F(800, 36); c.fillText(s.cari_unvan || '', pad, y + 44);
  c.fillStyle = '#5b6578'; c.font = F(500, 26);
  c.fillText([s.sevk_sehri, s.gonderim_sekli, s.durum].filter(Boolean).join('  ·  '), pad, y + 90);
  y = 370;
  const R = kolonYerlestir(c, [
    { sag: 750, t: [['MİKTAR', F(700, 24)], ...kal.map((k) => [`${fmtN(k.miktar)} ${k.urunler?.birim || ''}`, F(500, 28)])] },
    { sag: 990, t: [['BİRİM FİYAT', F(700, 24)], ...kal.map((k) => [fmtTL(k.birim_fiyat), F(500, 28)]), ...(dvz ? kal.map((k) => [fmtPB(dF(k), s.para_birimi), F(600, 24)]) : [])] },
    { sag: W - pad, t: [['TUTAR', F(700, 24)], ...kal.map((k) => [fmtTL(k.tutar), F(700, 28)]), ...(dvz ? kal.map((k) => [fmtPB(dF(k) * num(k.miktar), s.para_birimi), F(600, 24)]) : [])] }]);
  const cols = [pad, ...R.sag]; const adW = Math.min(520, R.sol - pad);
  c.fillStyle = '#f1f4f9'; c.fillRect(pad - 10, y - 30, W - 2 * pad + 20, 60);
  c.fillStyle = '#5b6578'; c.font = F(700, 24);
  c.fillText('ÜRÜN', cols[0], y); c.textAlign = 'right';
  c.fillText('MİKTAR', cols[1], y); c.fillText('BİRİM FİYAT', cols[2], y); c.fillText('TUTAR', cols[3], y); c.textAlign = 'left';
  y += 58;
  const kir = [];
  kal.forEach((k) => {
    kir.push(y - 28);
    c.fillStyle = '#16213a'; c.font = F(600, 28);
    let ad = k.urunler?.ad || ''; while (c.measureText(ad).width > adW && ad.length > 3) ad = ad.slice(0, -2);
    c.fillText(ad, cols[0], y);
    c.textAlign = 'right'; c.font = F(500, 28);
    c.fillText(`${fmtN(k.miktar)} ${k.urunler?.birim || ''}`, cols[1], y);
    c.fillText(fmtTL(k.birim_fiyat), cols[2], y);
    c.font = F(700, 28); c.fillText(fmtTL(k.tutar), cols[3], y);
    if (dvz) { c.fillStyle = '#2f5fb3'; c.font = F(600, 24); c.fillText(fmtPB(dF(k), s.para_birimi), cols[2], y + 30); c.fillText(fmtPB(dF(k) * num(k.miktar), s.para_birimi), cols[3], y + 30); c.fillStyle = '#16213a'; }
    c.textAlign = 'left';
    const cy = y + (dvz ? 54 : 26);
    c.strokeStyle = '#e3e7ef'; c.lineWidth = 2; c.beginPath(); c.moveTo(pad - 10, cy); c.lineTo(W - pad + 10, cy); c.stroke();
    y += rowH;
  });
  y += 30;
  const tr = (l, v, big) => { c.textAlign = 'right'; c.fillStyle = big ? '#16213a' : '#5b6578'; c.font = F(big ? 800 : 600, big ? 36 : 28); c.fillText(l, Math.min(880, W - pad - c.measureText(v).width - 40), y); c.fillText(v, W - pad, y); c.textAlign = 'left'; y += big ? 60 : 46; };
  if (isk) { tr('Toplam', fmtTL(num(s.ara_toplam) + num(s.iskonto_tutar))); tr(iskontoEtiket(s), '−' + fmtTL(s.iskonto_tutar)); }
  tr('Ara toplam', fmtTL(s.ara_toplam));
  if (s.fatura_tipi === 'R') tr(`KDV (%${fmtN(num(s.kdv_orani) * 100)})`, fmtTL(s.kdv_tutari));
  c.strokeStyle = '#16213a'; c.lineWidth = 3; c.beginPath(); c.moveTo(620, y - 22); c.lineTo(W - pad, y - 22); c.stroke(); y += 12;
  tr('GENEL TOPLAM', fmtTL(s.genel_toplam), true);
  if (s.para_birimi && s.para_birimi !== 'TRY') tr(`${s.para_birimi} karşılığı (kur ${fmtN(s.kur)})`, fmtPB(num(s.genel_toplam) / num(s.kur), s.para_birimi));
  if (tah.length) {
    y += 30; kir.push(y - 34);
    c.fillStyle = '#16213a'; c.font = F(800, 26); c.fillText('TAHSİLATLAR', pad, y); y += 46;
    c.fillStyle = '#f1f4f9'; c.fillRect(pad - 10, y - 30, W - 2 * pad + 20, 60);
    c.fillStyle = '#5b6578'; c.font = F(700, 22); c.fillText('TARİH', pad, y); c.fillText('ÖDEME', pad + 200, y); c.textAlign = 'right'; if (dvz) c.fillText(s.para_birimi, 920, y); c.fillText('TUTAR', W - pad, y); c.textAlign = 'left'; y += 58;
    tah.forEach((h) => {
      kir.push(y - 28);
      c.fillStyle = '#16213a'; c.font = F(500, 26); c.fillText(fmtD(h.tarih), pad, y);
      let ac = [h.odeme_sekli, h.belge_no].filter(Boolean).join(' · '); while (c.measureText(ac).width > (dvz ? 440 : 700) && ac.length > 3) ac = ac.slice(0, -2); c.fillText(ac, pad + 200, y);
      c.textAlign = 'right';
      if (dvz && h.doviz_tutar && h.para_birimi === s.para_birimi) { c.fillStyle = '#2f5fb3'; c.font = F(600, 24); c.fillText(fmtPB(h.doviz_tutar, h.para_birimi), 920, y); c.font = F(500, 20); c.fillStyle = "#5b6578"; c.fillText(`kur ${fmtK(h.kur)}`, 920, y + 26); }
      c.fillStyle = '#16213a'; c.font = F(700, 26); c.fillText(fmtTL(h.alacak), W - pad, y); c.textAlign = 'left';
      c.strokeStyle = '#e3e7ef'; c.lineWidth = 2; c.beginPath(); c.moveTo(pad - 10, y + 36); c.lineTo(W - pad + 10, y + 36); c.stroke();
      y += 64;
    });
    y += 20;
    const topTL = tah.reduce((a, h) => a + num(h.alacak), 0);
    tr('Toplam tahsilat', fmtTL(topTL));
    if (dvz && s.doviz_tahsil !== null && s.doviz_tahsil !== undefined) { tr(`Tahsil edilen (${s.para_birimi})`, fmtPB(s.doviz_tahsil, s.para_birimi)); c.strokeStyle = '#16213a'; c.lineWidth = 3; c.beginPath(); c.moveTo(620, y - 22); c.lineTo(W - pad, y - 22); c.stroke(); y += 12; tr('KALAN BORÇ', fmtPB(s.doviz_kalan, s.para_birimi), true); }
    else if (s.durum !== 'İptal') { c.strokeStyle = '#16213a'; c.lineWidth = 3; c.beginPath(); c.moveTo(620, y - 22); c.lineTo(W - pad, y - 22); c.stroke(); y += 12; tr('KALAN BORÇ', fmtTL(num(s.genel_toplam) - topTL), true); }
  }
  if (s.aciklama) { y += 10; c.fillStyle = '#5b6578'; c.font = F(500, 26); c.fillText('Not: ' + s.aciklama, pad, y); y += 40; }
  if (mal && mal.length) {
    const o = maliyetOzet(mal), ad = (r) => kal.find((k) => k.id === r.kalem_id)?.urunler?.ad || '';
    y += 40; kir.push(y - 34);
    c.fillStyle = '#16213a'; c.font = F(800, 26); c.fillText(`MALİYET VE KÂR (iç kullanım · KDV hariç · ${o.tah ? 'tahmini' : 'gerçek'} · ${s.maliyet_yontemi || 'FIFO'})`, pad, y); y += 46;
    const H22 = F(700, 22), m24 = F(500, 24), b24 = F(700, 24);
    const R = kolonYerlestir(c, [
      { sag: 640, t: [['MİKTAR', H22], ...mal.map((r) => [fmtN(r.miktar), m24])] },
      { sag: 820, t: [['BİRİM MAL.', H22], ...mal.map((r) => [r.birim_maliyet !== null ? fmtTL(r.birim_maliyet) : '–', m24])] },
      { sag: 1000, t: [['MALİYET', H22], ...mal.map((r) => [fmtTL(r.maliyet), m24])] },
      { sag: W - pad, t: [['KÂR', H22], ...mal.map((r) => [fmtTL(num(r.satis) - num(r.maliyet)), b24])] }], 40);
    const adW = Math.min(480, R.sol - pad);
    c.fillStyle = '#f1f4f9'; c.fillRect(pad - 10, y - 30, W - 2 * pad + 20, 60);
    c.fillStyle = '#5b6578'; c.font = H22; c.fillText('ÜRÜN', pad, y); c.textAlign = 'right';
    ['MİKTAR', 'BİRİM MAL.', 'MALİYET', 'KÂR'].forEach((t, i) => c.fillText(t, R.sag[i], y)); c.textAlign = 'left'; y += 58;
    mal.forEach((r) => {
      kir.push(y - 26);
      let a = ad(r); c.font = F(600, 24); while (c.measureText(a).width > adW && a.length > 3) a = a.slice(0, -2);
      c.fillStyle = '#16213a'; c.fillText(a, pad, y);
      c.textAlign = 'right'; c.font = m24; c.fillText(fmtN(r.miktar), R.sag[0], y); c.fillText(r.birim_maliyet !== null ? fmtTL(r.birim_maliyet) : '–', R.sag[1], y); c.fillText(fmtTL(r.maliyet), R.sag[2], y);
      const k = num(r.satis) - num(r.maliyet); c.font = b24; c.fillStyle = k < 0 ? '#c0392b' : '#1e8e3e'; c.fillText(fmtTL(k), R.sag[3], y); c.textAlign = 'left';
      c.strokeStyle = '#e3e7ef'; c.lineWidth = 2; c.beginPath(); c.moveTo(pad - 10, y + 26); c.lineTo(W - pad + 10, y + 26); c.stroke();
      y += 52;
    });
    y += 24;
    tr('Satış (KDV hariç)', fmtTL(o.sat)); tr('Toplam maliyet', fmtTL(o.mal));
    c.strokeStyle = '#16213a'; c.lineWidth = 3; c.beginPath(); c.moveTo(620, y - 22); c.lineTo(W - pad, y - 22); c.stroke(); y += 12;
    tr(`TOPLAM KÂR${o.marj !== null ? ` (%${fmtN(Math.round(o.marj * 1000) / 10)})` : ''}`, fmtTL(o.kar), true);
    if (o.eks > 0) { c.fillStyle = '#d35400'; c.font = F(500, 22); c.fillText(`${fmtN(o.eks)} birimin alış maliyeti girilmemiş; kâr olduğundan yüksek görünür.`, pad, y); y += 36; }
  }
  const out = document.createElement('canvas'); out.width = W; out.height = Math.min(H, y + 40);
  out.getContext('2d').drawImage(cv, 0, 0); out.kir = kir;
  return out;
}

/* ---------- Yeni siparis ---------- */
async function viewSiparisDuzenle(id) { return viewSiparisYeni(null, id); }
async function viewSiparisYeni(cariId, editId = null, cinId = null) {
  topbar(editId ? 'Siparişi Düzenle' : cinId ? 'Müşteri Siparişi (İthalat)' : 'Yeni Sipariş', { back: true });
  const [ayar, urunler, cariler] = await Promise.all([cache.ayarlar(), cache.urunler(true), cache.cariler()]);
  let cin = null, cinKal = [];
  if (cinId) {
    [[cin], cinKal] = await Promise.all([api.get('v_cin_siparisler', `select=*&id=eq.${cinId}`), api.get('cin_kalemler', `select=urun_id,miktar,devreden,dahil_urun_ids&cin_siparis_id=eq.${cinId}`)]);
    if (!cin) { $('#view').innerHTML = '<div class="card empty">İthalat siparişi bulunamadı</div>'; return; }
  }
  const cinMik = {}; cinKal.filter((k) => !k.dahil_urun_ids?.length).forEach((k) => { cinMik[k.urun_id] = (cinMik[k.urun_id] || 0) + num(k.miktar) - num(k.devreden); });
  const sablonlar = cin ? MUSTERI_SABLON_CIN : MUSTERI_SABLON;
  const f = { nakTip: '', nakB: 'toplam', nak: '', iskTip: '%', isk: '', pb: 'TRY', kur: 1, yon: ayar.maliyet_yontemi || 'FIFO', cari: null, tip: 'R', gonderim: '', tarih: today(), kdv: num(ayar.kdv_orani) * 100, aciklama: '', sevk: false, fiyatKaydet: true, lines: [], mf: {}, orig: {} };
  let es = null, ekal = [];
  if (editId) {
    [[es], ekal] = await Promise.all([api.get('v_siparisler', `select=*&id=eq.${editId}`), api.get('siparis_kalemleri', `select=*&siparis_id=eq.${editId}&order=id.asc`)]);
    if (!es) { $('#view').innerHTML = '<div class="card empty">Sipariş bulunamadı</div>'; return; }
    if (es.durum === 'İptal') { $('#view').innerHTML = '<div class="card empty">İptal edilmiş sipariş düzenlenemez</div>'; return; }
    topbar(`Fiş ${es.fis_no} · düzenle`, { back: true });
    Object.assign(f, { pb: es.para_birimi || 'TRY', kur: num(es.kur) || 1, yon: es.maliyet_yontemi || f.yon, tip: es.fatura_tipi, tarih: es.tarih, kdv: es.fatura_tipi === 'R' ? num(es.kdv_orani) * 100 : f.kdv, aciklama: es.aciklama || '', iskTip: es.iskonto_tip || '%', isk: num(es.iskonto_deger) > 0 ? num(es.iskonto_deger) : '', nakTip: es.nakliye_tip ? '1' : '', nakB: es.nakliye_tip || 'toplam', nak: num(es.nakliye_deger) > 0 ? num(es.nakliye_deger) : '' });
    ekal.forEach((k) => { f.orig[k.urun_id] = (f.orig[k.urun_id] || 0) + num(k.miktar); });
  }
  const avail = (u) => num(u.sevk_sonrasi_stok) + (f.orig[u.id] || 0) + (cin ? num(u.yolda) - num(u.bekleyen_yolda) : 0); // ithalata bagli bekleyenler yoldaki maldan duser
  const aktifUrun = () => { const a = urunler.filter((u) => u.aktif); return cin ? [...a.filter((u) => cinMik[u.id]), ...a.filter((u) => !cinMik[u.id])] : a; };
  $('#view').innerHTML = `
    ${cin ? `<div class="card" style="border-left:4px solid var(--accent)"><b>${cinNo(cin.no, cin.kod)} · ${esc(cin.fabrika_ad)}</b> ${cinBadge(cin.durum)}
      <div class="small muted" style="margin-top:4px">Bu müşteri siparişi ithalat siparişine bağlanır. Borç kaydedince cariye yazılır; mal depoya gelince normal şekilde sevk edersiniz.${cin.tahmini_varis ? ` Tahmini varış: <b>${fmtD(cin.tahmini_varis)}</b>.` : ''}</div></div>` : ''}
    <div class="card">
      <div class="field picker"><label>Cari</label>
        <input class="input" id="f-cari" placeholder="Cari ara veya yeni ekle…" autocomplete="off" ${editId ? 'readonly style="background:var(--surface-2)"' : ''}>
        <div class="hint" id="cari-info"></div></div>
      <div id="f-risk"></div>
      <div class="grid2">
        <div class="field"><label>Fatura tipi</label><div class="seg" id="f-tip"><button type="button" data-v="R" class="r">R</button><button type="button" data-v="GR" class="gr">GR</button></div></div>
        <div class="field" id="kdv-f"><label>KDV oranı (%)</label><input class="input" id="f-kdv" inputmode="decimal" value="${fmtN(f.kdv)}"></div>
      </div>
      <div class="grid2">
        <div class="field"><label>Gönderim şekli</label><select class="input" id="f-gon"><option value="">Seçin…</option>${(ayar.gonderim_sekilleri || []).map((g) => `<option>${esc(g)}</option>`).join('')}</select></div>
        <div class="field"><label>Sipariş tarihi</label><input class="input" type="date" id="f-tarih" value="${f.tarih}"></div>
      </div>
      <div class="field" style="margin-bottom:0"><label>Kâr hesabı yöntemi</label><div class="seg" id="f-yon"><button type="button" data-v="FIFO">FIFO</button><button type="button" data-v="LIFO">LIFO</button></div>
        <div class="hint">FIFO: önce en eski alış partisinin maliyeti düşülür · LIFO: önce en son alışın maliyeti düşülür</div></div>
    </div>
    <div class="section-title">Ürünler</div>
    <div class="card" style="border-left:4px solid var(--accent);padding-bottom:2px">
      <div class="small" style="margin-bottom:8px"><b>Fiyatları hangi para biriminde gireceksiniz?</b> <span class="muted">Dolar / euro seçerseniz birim fiyatları dövizle yazın; kur ile TL’ye çevrilip cariye işlenir.</span></div>
      ${dovizHtml('f-dv', f.pb, f.pb === 'TRY' ? '' : f.kur)}
    </div>
    <div class="lines" id="lines"></div>
    <button class="btn block" id="add-line" style="margin-bottom:14px">${icon('plus')}Ürün ekle</button>
    <div class="card">
      <div class="field"><label>Sipariş altı iskonto <span class="tiny" style="font-weight:500">isteğe bağlı · KDV'den önce düşülür</span></label>
        <div style="display:flex;gap:8px"><div class="seg" id="f-isk-t" style="flex:0 0 auto"><button type="button" data-v="%">%</button><button type="button" data-v="tutar">Tutar</button></div>
        <input class="input" id="f-isk" inputmode="decimal" placeholder="İskonto yok" style="flex:1"></div></div>
      <div class="field"><label>Nakliye <span class="tiny" style="font-weight:500">fiyata dahil mi? · dahilse kâr hesabında satıştan düşülür, faturayı değiştirmez</span></label>
        <div class="seg" id="f-nak-d"><button type="button" data-v="">Nakliye hariç</button><button type="button" data-v="1">Nakliye dahil</button></div>
        <div id="f-nak-w" style="gap:8px;margin-top:8px"><div class="seg" id="f-nak-t" style="flex:0 0 auto"><button type="button" data-v="adet">Ürün başına</button><button type="button" data-v="toplam">Toplam</button></div>
        <input class="input" id="f-nak" inputmode="decimal" placeholder="₺ · KDV hariç" style="flex:1"></div></div>
      <div class="totals" id="totals"></div>
      <div class="field" style="margin-top:12px"><label>Açıklama <span class="tiny" style="font-weight:500">fişte görünür</span></label><textarea class="input" id="f-acik" placeholder="İsteğe bağlı"></textarea></div>
      ${notAlan('f-not', 'siparisler', editId)}
      ${editId ? `<p class="tiny" style="margin:4px 0">Durum: <b>${esc(es.durum)}</b>${es.durum === 'Sevk Edildi' ? ' · stok çıkışları yeni miktarlara göre düzeltilir' : ''}. Cari değiştirmek için siparişi iptal edip yenisini açın.</p>` : '<label class="check"><input type="checkbox" id="f-sevk"> Sevk edildi olarak kaydet (stoktan hemen düşer)</label>'}
      <label class="check"><input type="checkbox" id="f-mf" checked> Değişen fiyatları bu müşterinin fiyatı olarak kaydet</label>
      ${editId ? '' : `<div class="field" style="margin:10px 0 0"><label>Tahsilat planı</label><select class="input" id="f-plan"><option value="">Plan yok</option><option value="elle">Tarih ve oranları kendim gireceğim</option>${Object.keys(sablonlar).map((k) => `<option value="${k}" ${cin && k === '30-30-40' ? 'selected' : ''}>${esc(SABLON_AD[k])}</option>`).join('')}</select>
        <div class="hint" id="f-plan-h">Taksitlerin vadeleri ${cin ? 'ithalat siparişinin aşamalarına göre ' : ''}otomatik hesaplanır; sipariş sayfasından değiştirebilirsiniz.</div>
        <div id="f-planel" style="display:none;margin-top:8px"></div></div>`}
    </div>
    <button class="btn primary block" id="save" style="padding:14px;font-size:16px">${editId ? 'Değişiklikleri kaydet' : 'Siparişi kaydet'}</button>`;

  const setTip = (t) => { f.tip = t; $$('#f-tip button').forEach((b) => b.classList.toggle('on', b.dataset.v === t)); $('#kdv-f').style.opacity = t === 'R' ? 1 : 0.35; $('#f-kdv').disabled = t !== 'R'; drawTotals(); };
  $('#f-tip').onclick = (e) => { const b = e.target.closest('button'); if (b) setTip(b.dataset.v); };
  const setYon = (v) => { f.yon = v; $$('#f-yon button').forEach((b) => b.classList.toggle('on', b.dataset.v === v)); };
  setYon(f.yon); $('#f-yon').onclick = (e) => { const b = e.target.closest('button'); if (b) setYon(b.dataset.v); };
  const dvz = bindDoviz($('#view'), 'f-dv', (yeni, eski) => {
    if (yeni.pb !== eski.pb) {
      // birim degisti: satir fiyatlarini TL uzerinden yeni birime cevir
      f.lines.forEach((l) => {
        if (!l.urun || l.fiyat === '') return;
        if (!l.manuel) { f.pb = yeni.pb; f.kur = yeni.kur; l.fiyat = priceFor(l.urun); return; }
        const tl = num(l.fiyat) * (eski.pb === 'TRY' ? 1 : (eski.kur > 0 ? eski.kur : NaN));
        l.fiyat = yeni.pb === 'TRY' ? Math.round(tl * 100) / 100 : (yeni.kur > 0 && !isNaN(tl) ? Math.round((tl / yeni.kur) * 100) / 100 : l.fiyat);
      });
      f.pb = yeni.pb; f.kur = yeni.kur; drawLines();
    } else { f.pb = yeni.pb; f.kur = yeni.kur; drawTotals(); }
  });

  // risk: bu siparisin tutari carinin acik borcuna eklenir (duzenlemede eski tutar zaten icinde oldugu icin farki)
  const riskEk = () => { if (f.cari?.tip === 'Perakende') return 0; const t = parseNum(($('#totals .tr.big span:last-child')?.textContent || '').replace('₺', '')) || 0; return t - (editId && es ? num(es.genel_toplam) : 0); };
  const drawRisk = () => { const el = $('#f-risk'); if (!el) return; el.innerHTML = f.cari ? riskAlarm(f.cari, riskEk(), riskDurum(f.cari).asim ? 'RİSK LİMİTİ AŞILDI' : 'BU SİPARİŞLE RİSK LİMİTİ AŞILIYOR') : ''; };
  const setCari = async (c) => {
    f.cari = c;
    $('#f-cari').value = c.unvan;
    drawRisk();
    $('#cari-info').innerHTML = `${c.tip === 'Perakende' ? '<span class="badge">Perakende · otomatik tahsilat</span>' : '<span class="badge b-blue">Toptan</span>'} ${esc(c.sehir || '')} · Bakiye <b class="${balCls(c.bakiye)}">${fmtTL(c.bakiye)}</b> (R ${fmtTL(c.bakiye_r)} · GR ${fmtTL(c.bakiye_gr)})`;
    if (c.tip === 'Perakende') { $('#f-mf').checked = false; if (!$('#f-gon').value && ayar.perakende_gonderimler?.[0]) $('#f-gon').value = ayar.perakende_gonderimler[0]; }
    else $('#f-mf').checked = true;
    try {
      const mf = await api.get('musteri_fiyatlari', `select=urun_id,fiyat,para_birimi&cari_id=eq.${c.id}`);
      f.mf = Object.fromEntries(mf.map((x) => [x.urun_id, { fiyat: num(x.fiyat), pb: x.para_birimi || 'TRY' }]));
      f.lines.forEach((l) => { if (l.urun && !l.manuel) l.fiyat = priceFor(l.urun); });
      drawLines();
    } catch (e) { fail(e); }
  };
  /* Secili para biriminde fiyat: ayni birimde musteri fiyati varsa o, yoksa TL fiyat / kur */
  const priceFor = (u) => {
    const m = f.mf[u.id];
    if (m && m.pb === f.pb) return m.fiyat;
    let tl = m ? (m.pb === 'TRY' ? m.fiyat : (num(sonKur(m.pb)) > 0 ? m.fiyat * num(sonKur(m.pb)) : null)) : null;
    if (tl === null) tl = num(u.satis_fiyati);
    return f.pb === 'TRY' ? tl : (f.kur > 0 ? Math.round((tl / f.kur) * 100) / 100 : '');
  };
  const mfTxt = (u) => (f.mf[u.id] ? fmtPB(f.mf[u.id].fiyat, f.mf[u.id].pb) : '');

  if (!editId) picker($('#f-cari'), {
    items: () => cariler.filter((c) => c.aktif), label: (c) => c.unvan,
    sub: (c) => `${esc(c.kod)} · ${esc(c.sehir || '')} · ${c.tip} · bakiye ${fmtTL(c.bakiye)}`,
    onPick: setCari, addText: 'Yeni cari ekle',
    onAdd: (v) => cariForm(null, { unvan: v }, async (c) => { cache.dirty('cariler'); const all = await cache.cariler(); cariler.splice(0, cariler.length, ...all); setCari(all.find((x) => x.id === c.id) || c); })
  });

  const drawLines = () => {
    $('#lines').innerHTML = f.lines.map((l, i) => {
      const u = l.urun;
      const stokUyari = u && u.stok_takibi !== false && num(l.miktar) > avail(u);
      return `<div class="line" data-i="${i}">
        <div class="picker" style="display:flex;gap:6px"><input class="input l-urun" placeholder="Ürün ara…" value="${esc(u?.ad || '')}" autocomplete="off"><button class="icon-btn l-del" title="Kaldır">${icon('trash')}</button></div>
        <div class="lr">
          <div class="field"><label>Miktar</label><input class="input l-mik" inputmode="decimal" value="${l.miktar === '' ? '' : fmtN(l.miktar)}"></div>
          <div class="field"><label>Birim fiyat ${PB[f.pb]}</label><input class="input l-fiy" inputmode="decimal" value="${l.fiyat === '' ? '' : fmtN(l.fiyat)}"></div>
          <div class="field"><label>Tutar</label><input class="input l-tut" readonly value="${fmt2(num(l.miktar) * num(l.fiyat))}" style="background:var(--surface-2)"></div>
        </div>
        ${u ? `<div class="info">${u.stok_takibi === false ? '<span class="tiny">Stok takibi yok</span>' : `<span>Real: <b>${fmtN(u.real_stok)}</b></span><span>${f.orig[u.id] ? 'Kullanılabilir' : cin ? 'Yolda dahil' : 'Sevk sonrası'}: <b class="${stokUyari ? 'pos' : ''}">${fmtN(avail(u))}</b> ${esc(u.birim)}</span>`}
          ${f.mf[u.id] ? `<span class="badge b-green">Müşteri fiyatı ${mfTxt(u)}</span>` : `<span class="tiny">Liste fiyatı ${fmtTL(u.satis_fiyati)}</span>`}
          <span class="badge b-orange l-warn ${stokUyari ? '' : 'hidden'}">Stok yetersiz</span></div>` : ''}
      </div>`;
    }).join('');
    $$('#lines .line').forEach((el) => {
      const i = +el.dataset.i, l = f.lines[i];
      picker($('.l-urun', el), {
        items: aktifUrun, label: (u) => u.ad, sub: (u) => `${cin && cinMik[u.id] ? `<b>${cinNo(cin.no, cin.kod)}: ${fmtN(cinMik[u.id])}</b> · ` : ''}${esc(u.kod)} · sevk sonrası ${fmtN(u.sevk_sonrasi_stok)} ${esc(u.birim)}${num(u.yolda) ? ` · yolda ${fmtN(u.yolda)}` : ''}${f.mf[u.id] ? ' · müşteri fiyatı ' + mfTxt(u) : ''}`,
        onPick: (u) => { l.urun = u; l.manuel = false; l.fiyat = priceFor(u); if (l.miktar === '') l.miktar = 1; if (i === f.lines.length - 1) f.lines.push({ urun: null, miktar: '', fiyat: '' }); drawLines(); setTimeout(() => $(`.line[data-i="${i}"] .l-mik`)?.select(), 30); },
        addText: 'Yeni ürün ekle',
        onAdd: (v) => urunForm(null, { ad: v }, async (u) => { cache.dirty('urunler'); const all = await cache.urunler(); urunler.splice(0, urunler.length, ...all); l.urun = all.find((x) => x.id === u.id); l.fiyat = priceFor(l.urun); l.miktar = 1; drawLines(); })
      });
      const upd = () => {
        $('.l-tut', el).value = fmt2(num(l.miktar) * num(l.fiyat));
        const w = $('.l-warn', el); if (w && l.urun) w.classList.toggle('hidden', !(num(l.miktar) > avail(l.urun)));
        drawTotals();
      };
      $('.l-mik', el).oninput = (e) => { const v = parseNum(e.target.value); l.miktar = isNaN(v) ? '' : v; upd(); };
      $('.l-fiy', el).oninput = (e) => { const v = parseNum(e.target.value); l.fiyat = isNaN(v) ? '' : v; l.manuel = true; upd(); };
      $('.l-del', el).onclick = () => { f.lines.splice(i, 1); if (!f.lines.length) f.lines.push({ urun: null, miktar: '', fiyat: '' }); drawLines(); };
    });
    drawTotals();
  };
  const drawTotals = () => {
    const kur = f.pb === 'TRY' ? 1 : f.kur;
    const araD = f.lines.reduce((a, l) => a + num(l.miktar) * num(l.fiyat), 0);
    const brut = f.lines.reduce((a, l) => a + Math.round(num(l.miktar) * Math.round(num(l.fiyat) * kur * 100) / 100 * 100) / 100, 0);
    const iskTL = iskHesap(brut, kur), iskD = f.isk === '' ? 0 : f.iskTip === '%' ? araD * num(f.isk) / 100 : num(f.isk);
    const ara = brut - iskTL;
    const kdvO = f.tip === 'R' ? (parseNum($('#f-kdv')?.value) || 0) / 100 : 0;
    const kdv = Math.round(ara * kdvO * 100) / 100;
    const dv = f.pb !== 'TRY';
    $('#totals').innerHTML = `${dv ? `<div class="tr"><span class="muted">Döviz toplamı (KDV hariç)</span><span>${fmtPB(araD, f.pb)}</span></div>` : ''}
      ${iskTL > 0 ? `<div class="tr"><span class="muted">Toplam${dv ? ' (TL)' : ''}</span><span>${fmtTL(brut)}</span></div>
        <div class="tr"><span class="muted">İskonto${f.iskTip === '%' ? ' %' + fmtN(f.isk) : dv ? ` (${fmtPB(f.isk, f.pb)})` : ''}</span><span class="neg">−${fmtTL(iskTL)}</span></div>` : ''}
      ${iskTL > brut + 0.001 ? '<div class="tiny" style="color:var(--red)">İskonto sipariş tutarından büyük olamaz</div>' : ''}
      <div class="tr"><span class="muted">Ara toplam${dv ? ' (TL)' : ''}</span><span>${f.pb !== 'TRY' && !(f.kur > 0) ? '<span class="tiny" style="color:var(--red)">kur girin</span>' : fmtTL(ara)}</span></div>
      ${f.tip === 'R' ? `<div class="tr"><span class="muted">KDV (%${fmtN(kdvO * 100)})</span><span>${fmtTL(kdv)}</span></div>` : '<div class="tr"><span class="muted">KDV</span><span class="tiny">GR — KDV eklenmez</span></div>'}
      <div class="tr big"><span>Genel toplam</span><span>${fmtTL(ara + kdv)}</span></div>
      ${nakTL() > 0 ? `<div class="tr" style="margin-top:6px"><span class="muted">Nakliye (fiyata dahil${f.nakB === 'adet' ? `, ${fmtN(nakAdet())} × ${fmtTL(f.nak)}` : ''})</span><span class="neg">−${fmtTL(nakTL())}</span></div>
        <div class="tr"><span class="muted"><b>Net satış</b> · kâr bunun üzerinden hesaplanır</span><span><b>${fmtTL(ara - nakTL())}</b></span></div>
        ${nakTL() > ara + 0.001 ? '<div class="tiny" style="color:var(--red)">Nakliye ara toplamdan büyük olamaz</div>' : ''}` : ''}
      ${dv ? `<div class="tiny">${fmtPB((araD - iskD) * (1 + kdvO), f.pb)} × ${fmtN(f.kur)} = ${fmtTL(ara + kdv)} cariye TL olarak işlenir</div>` : ''}
      ${f.cari?.tip === 'Perakende' ? '<div class="tiny">Perakende cari: aynı tutarda tahsilat otomatik girilir, bakiye sıfır kalır.</div>' : ''}`;
    drawRisk();
  };
  $('#f-kdv').oninput = drawTotals;
  /* nakliye: fiyata dahilse urun basina (x toplam adet) ya da toplam tutar; KDV haric TL, kar hesabinda satistan dusulur */
  const nakAdet = () => f.lines.filter((l) => l.urun).reduce((a, l) => a + num(l.miktar), 0);
  const nakTL = () => (!f.nakTip || f.nak === '' ? 0 : Math.round((f.nakB === 'adet' ? num(f.nak) * nakAdet() : num(f.nak)) * 100) / 100);
  const setNak = () => {
    $$('#f-nak-d button').forEach((b) => b.classList.toggle('on', b.dataset.v === f.nakTip));
    $$('#f-nak-t button').forEach((b) => b.classList.toggle('on', b.dataset.v === f.nakB));
    $('#f-nak-w').style.display = f.nakTip ? 'flex' : 'none';
    $('#f-nak').placeholder = f.nakB === 'adet' ? 'Ürün başına ₺ · KDV hariç' : 'Toplam ₺ · KDV hariç';
    drawTotals();
  };
  $('#f-nak-d').onclick = (e) => { const b = e.target.closest('button'); if (b) { f.nakTip = b.dataset.v; setNak(); if (f.nakTip) $('#f-nak').focus(); } };
  $('#f-nak-t').onclick = (e) => { const b = e.target.closest('button'); if (b) { f.nakB = b.dataset.v; setNak(); } };
  $('#f-nak').value = f.nak === '' ? '' : fmtN(f.nak);
  $('#f-nak').oninput = (e) => { const v = parseNum(e.target.value); f.nak = isNaN(v) || v <= 0 ? '' : v; drawTotals(); };
  /* siparis alti iskonto: yuzde ya da siparisin para biriminde tutar (sunucudaki hesapla ayni) */
  const iskHesap = (brut, kur) => (f.isk === '' || !(num(f.isk) > 0) ? 0 : f.iskTip === '%' ? Math.round(brut * num(f.isk)) / 100 : Math.round(num(f.isk) * kur * 100) / 100);
  const setIskTip = (t) => { f.iskTip = t; $$('#f-isk-t button').forEach((b) => b.classList.toggle('on', b.dataset.v === t)); $('#f-isk').placeholder = t === '%' ? 'İskonto yok · örn. 5' : `İskonto yok · tutar ${PB[f.pb] || ''}`; drawTotals(); };
  $('#f-isk-t').onclick = (e) => { const b = e.target.closest('button'); if (b) setIskTip(b.dataset.v); };
  $('#f-isk').value = f.isk === '' ? '' : fmtN(f.isk);
  $('#f-isk').oninput = (e) => { const v = parseNum(e.target.value); f.isk = isNaN(v) || v <= 0 ? '' : v; drawTotals(); };
  setIskTip(f.iskTip); setNak();
  $('#add-line').onclick = () => { if (f.lines[f.lines.length - 1]?.urun) f.lines.push({ urun: null, miktar: '', fiyat: '' }); drawLines(); setTimeout(() => $$('#lines .l-urun').pop()?.focus(), 30); };

  if (editId) {
    ekal.forEach((k) => { const u = urunler.find((x) => x.id === k.urun_id); if (u) f.lines.push({ urun: u, miktar: num(k.miktar), fiyat: f.pb !== 'TRY' && k.doviz_fiyat !== null ? num(k.doviz_fiyat) : num(k.birim_fiyat), manuel: true }); });
    const g = $('#f-gon'); if (es.gonderim_sekli && ![...g.options].some((o) => o.value === es.gonderim_sekli)) g.insertAdjacentHTML('beforeend', `<option>${esc(es.gonderim_sekli)}</option>`);
    g.value = es.gonderim_sekli || ''; $('#f-acik').value = f.aciklama;
  }
  f.lines.push({ urun: null, miktar: '', fiyat: '' });
  setTip(f.tip); drawLines();
  /* Elle tahsilat plani: tarih + oran */
  const pRows = [{ tarih: '', yuzde: '' }];
  const drawPlan = () => {
    const el = $('#f-planel'); if (!el) return;
    const top = pRows.reduce((a, r) => a + (num(r.yuzde) || 0), 0);
    const genel = () => { const t = $('#totals .tr.big span:last-child')?.textContent || ''; return parseNum(t.replace('₺', '')) || 0; };
    el.innerHTML = pRows.map((r, i) => `<div class="grid3" data-pi="${i}" style="align-items:end">
        <div class="field" style="margin-bottom:6px"><label>${i + 1}. taksit tarihi</label><input class="input pp-t" type="date" value="${r.tarih}"></div>
        <div class="field" style="margin-bottom:6px"><label>Oran %</label><input class="input pp-y" inputmode="decimal" value="${r.yuzde === '' ? '' : fmtN(r.yuzde)}" placeholder="%"></div>
        <div class="field" style="margin-bottom:6px;display:flex;gap:6px;align-items:center"><span class="small pp-tut" style="flex:1">${r.yuzde ? fmtTL((genel() * num(r.yuzde)) / 100) : ''}</span><button type="button" class="icon-btn pp-del" title="Kaldır">${icon('trash')}</button></div></div>`).join('')
      + `<div style="display:flex;justify-content:space-between;align-items:center;margin-top:4px"><button type="button" class="btn sm" id="pp-add">${icon('plus')}Taksit ekle</button>
         <span class="small ${Math.abs(top - 100) < 0.01 ? 'zero' : 'pos'}">Toplam %${fmtN(top)}${Math.abs(top - 100) < 0.01 ? ' ✓' : ` · kalan %${fmtN(100 - top)}`}</span></div>`;
    $$('[data-pi]', el).forEach((row) => {
      const r = pRows[+row.dataset.pi];
      $('.pp-t', row).onchange = (e) => { r.tarih = e.target.value; };
      $('.pp-y', row).onchange = (e) => { const v = parseNum(e.target.value); r.yuzde = isNaN(v) ? '' : v; drawPlan(); };
      $('.pp-del', row).onclick = () => { pRows.splice(+row.dataset.pi, 1); if (!pRows.length) pRows.push({ tarih: '', yuzde: '' }); drawPlan(); };
    });
    $('#pp-add', el).onclick = () => { const kalan = 100 - pRows.reduce((a, r) => a + (num(r.yuzde) || 0), 0); pRows.push({ tarih: '', yuzde: kalan > 0 ? Math.round(kalan * 1000) / 1000 : '' }); drawPlan(); };
  };
  $('#f-plan')?.addEventListener('change', (e) => {
    const elle = e.target.value === 'elle';
    $('#f-planel').style.display = elle ? '' : 'none';
    $('#f-plan-h').style.display = elle ? 'none' : '';
    if (elle) drawPlan();
  });
  if (editId) { const c = cariler.find((x) => x.id === es.cari_id); if (c) { await setCari(c); $('#f-mf').checked = false; } }
  if (cariId) { const c = cariler.find((x) => x.id === +cariId); if (c) setCari(c); }

  $('#save').onclick = async (e) => {
    const lines = f.lines.filter((l) => l.urun);
    if (!f.cari) return toast('Önce cari seçin', 'err');
    { const ek = riskEk(); const r = riskDurum(f.cari, ek);
      if (r.asim && !(await confirmBox('Risk limiti aşılıyor', `${f.cari.unvan}: bu siparişle açık borç ${fmtTL(r.toplam)} olacak. Risk limiti ${fmtTL(r.limit)}, aşım ${fmtTL(r.fark)}. Yine de kaydedilsin mi?`, 'Yine de kaydet', true))) return; }
    if (!lines.length) return toast('En az bir ürün ekleyin', 'err');
    const bad = lines.find((l) => !(num(l.miktar) > 0) || l.fiyat === '' || num(l.fiyat) < 0);
    if (bad) return toast(`${bad.urun.ad}: miktar ve fiyatı kontrol edin`, 'err');
    const kdvO = (parseNum($('#f-kdv').value) || 0) / 100;
    if (f.tip === 'R' && (kdvO < 0 || kdvO >= 1)) return toast('KDV oranı 0 ile 99 arasında olmalı', 'err');
    const dv = dvz.check(); if (!dv) return;
    const tlF = (l) => Math.round(num(l.fiyat) * dv.kur * 100) / 100;
    if (f.isk !== '' && f.iskTip === '%' && num(f.isk) >= 100) return toast('İskonto oranı 100\'den küçük olmalı', 'err');
    if (f.isk !== '' && iskHesap(lines.reduce((a, l) => a + Math.round(num(l.miktar) * tlF(l) * 100) / 100, 0), dv.kur) > lines.reduce((a, l) => a + Math.round(num(l.miktar) * tlF(l) * 100) / 100, 0)) return toast('İskonto sipariş tutarından büyük olamaz', 'err');
    if (f.nakTip && f.nak === '') return toast('Nakliye dahil seçildi: nakliye tutarını yazın (ya da “Nakliye hariç” seçin)', 'err');
    { const t = $('#totals').innerText; if (/Nakliye ara toplamdan büyük/.test(t)) return toast('Nakliye ara toplamdan büyük olamaz', 'err'); }
    const eksik = lines.filter((l) => num(l.miktar) > avail(l.urun));
    // stok yetersiz olsa da kaydedilir (sonradan tedarik edilecek); sadece bilgi verilir
    const sevk = !editId && $('#f-sevk').checked;
    if (!editId && $('#f-plan')?.value === 'elle') {
      const dolu = pRows.filter((r) => num(r.yuzde) > 0);
      if (!dolu.length) return toast('Tahsilat planına en az bir taksit girin', 'err');
      if (dolu.some((r) => !r.tarih)) return toast('Her taksitin tarihini girin', 'err');
      const t = dolu.reduce((a, r) => a + num(r.yuzde), 0);
      if (t > 100.001) return toast(`Taksit oranları toplamı %${fmtN(t)}; %100'ü geçemez`, 'err');
    }
    const btn = e.currentTarget;
    try {
      const r = await busy(btn, async () => {
        const ortak = {
          p_kalemler: lines.map((l) => ({ urun_id: l.urun.id, miktar: num(l.miktar), birim_fiyat: tlF(l) })),
          p_fatura_tipi: f.tip, p_gonderim_sekli: $('#f-gon').value || null, p_tarih: $('#f-tarih').value || today(),
          p_kdv_orani: f.tip === 'R' ? kdvO : 0, p_aciklama: $('#f-acik').value || null, p_sevk_sehri: null, p_maliyet_yontemi: f.yon
        };
        const res = editId ? await api.rpc('siparis_guncelle', { p_siparis_id: +editId, ...ortak }) : await api.rpc('siparis_kaydet', { p_cari_id: f.cari.id, ...ortak });
        if (dv.pb !== 'TRY' || (editId && es.para_birimi !== 'TRY')) await api.rpc('siparis_doviz', { p_siparis_id: res.id, p_para_birimi: dv.pb, p_kur: dv.kur, p_fiyatlar: lines.map((l) => num(l.fiyat)) });
        if (f.isk !== '' || (editId && num(es.iskonto_tutar) > 0)) Object.assign(res, await api.rpc('siparis_iskonto', { p_siparis_id: res.id, p_tip: f.isk !== '' ? f.iskTip : null, p_deger: f.isk !== '' ? num(f.isk) : null }));
        if (f.nakTip || (editId && es.nakliye_tip)) await api.update('siparisler', `id=eq.${res.id}`, f.nakTip ? { nakliye_tip: f.nakB, nakliye_deger: num(f.nak), nakliye_tutar: nakTL() } : { nakliye_tip: null, nakliye_deger: null, nakliye_tutar: null });
        if (cin) await api.update('siparisler', `id=eq.${res.id}`, { cin_siparis_id: cin.id });
        const plan = !editId && $('#f-plan')?.value;
        if (plan === 'elle') {
          const rows = pRows.filter((r) => num(r.yuzde) > 0 && r.tarih).map((r, i) => ({ yon: 'Tahsilat', kategori: 'Müşteri', siparis_id: res.id, aciklama: `${i + 1}. taksit %${fmtN(r.yuzde)}`, tetik: 'Tarih', vade_tarihi: r.tarih, gun_sonra: 0, yuzde: num(r.yuzde), para_birimi: 'TRY', sira: i }));
          if (rows.length) await api.insert('odeme_plani', rows);
        } else if (plan) await api.insert('odeme_plani', sablonlar[plan].map(([y, t, a, g], i) => ({ yon: 'Tahsilat', kategori: 'Müşteri', siparis_id: res.id, aciklama: a, tetik: t, gun_sonra: g || 0, yuzde: y, para_birimi: 'TRY', sira: i })));
        if (sevk) await api.rpc('siparis_sevk', { p_siparis_id: res.id, p_sevk_tarihi: $('#f-tarih').value || today() });
        if ($('#f-mf').checked) {
          const ups = lines.filter((l) => { const m = f.mf[l.urun.id]; return !m ? !(dv.pb === 'TRY' && num(l.fiyat) === num(l.urun.satis_fiyati)) : (m.pb !== dv.pb || num(l.fiyat) !== m.fiyat); })
            .map((l) => ({ cari_id: f.cari.id, urun_id: l.urun.id, fiyat: num(l.fiyat), para_birimi: dv.pb, tarih: today() }));
          const uniq = Object.values(Object.fromEntries(ups.map((x) => [x.urun_id, x])));
          if (uniq.length) await api.insert('musteri_fiyatlari', uniq, { upsert: true, onConflict: 'cari_id,urun_id' });
        }
        await notKaydet('siparisler', res.id, $('#f-not').value).catch(() => toast('Not kaydedilemedi', 'err'));
        return res;
      });
      cache.dirty('urunler', 'cariler');
      toast(`Fiş ${r.fis_no} ${editId ? 'güncellendi' : 'kaydedildi'} · ${fmtTL(r.genel_toplam)}${eksik.length ? ` · ${eksik.length} üründe stok yetersiz, tedarik edilince sevk edin` : ''}`, 'ok');
      go(`#/siparis/${r.id}`, true);
    } catch (err) { fail(err); }
  };
}

/* ------------------------------------------------------------------ */
/* STOK                                                                */
/* ------------------------------------------------------------------ */
const stokBadge = (d) => (d === 'Takipsiz' ? '<span class="badge">Stok takibi yok</span>' : `<span class="badge ${d === 'Yeterli' ? 'b-green' : d === 'KRİTİK' ? 'b-orange' : 'b-red'}">${esc(d)}</span>`);
function urunRow(u) {
  return `<div class="row" data-go="#/urun/${u.id}">
    <div class="main-col"><div class="t">${esc(u.ad)}</div>
      <div class="st"><span class="tiny">${esc(u.kod)}</span>${stokBadge(u.durum)}${num(u.bekleyen_siparis) ? `<span class="badge b-purple">${fmtN(u.bekleyen_siparis)} bekleyen</span>` : ''}${num(u.yolda) ? `<span class="badge b-blue">${fmtN(u.yolda)} yolda</span>` : ''}</div></div>
    <div class="end">${u.stok_takibi === false ? `<div class="tiny">${fmtN(u.toplam_cikis)} ${esc(u.birim)} satıldı</div>` : `<div class="amt">${fmtN(u.sevk_sonrasi_stok)} <span class="tiny">${esc(u.birim)}</span></div><div class="tiny">real ${fmtN(u.real_stok)}</div>`}</div>
  </div>`;
}

async function viewStok() {
  topbar('Stok', { actions: `<button class="tb-btn" data-fn="malAlisi">${icon('inbox')}Mal alışı</button>` });
  const ui = state.ui.stok ||= { f: 'Hareketli', q: '' };
  const data = await cache.urunler(true);
  const wide = window.matchMedia('(min-width: 900px)').matches;
  $('#view').innerHTML = `
    <div class="toolbar"><div class="search">${icon('search')}<input id="q" placeholder="Ürün adı veya kod ara…" value="${esc(ui.q)}"></div>
      <button class="btn sm" data-fn="urunForm">${icon('plus')}Yeni ürün</button>
      <button class="btn sm" data-fn="stokDuzelt">${icon('edit')}Sayım / fire</button>
      <button class="btn sm" data-nav="#/stok/hareketler">${icon('list')}Hareketler</button></div>
    <div class="chips" id="c1">${['Hareketli', 'Kritik', 'Yolda', 'Tümü', 'Pasif'].map((d) => `<button class="chip ${ui.f === d ? 'on' : ''}" data-f="${d}">${d === 'Hareketli' ? 'Stokta / hareketli' : d}</button>`).join('')}</div>
    <p class="tiny" style="margin:0 4px 10px"><b>Real</b>: depoda fiilen olan. <b>Sevk sonrası</b>: bekleyen siparişler gönderildikten sonra kalacak miktar. <b>Yolda</b>: ithalattan gelmekte olan.</p>
    <div id="lst"></div>`;
  const draw = () => {
    const q = norm(ui.q);
    const f = data.filter((u) => {
      if (ui.f === 'Pasif') { if (u.aktif) return false; } else if (!u.aktif) return false;
      if (ui.f === 'Hareketli' && !(num(u.toplam_giris) || num(u.toplam_cikis) || num(u.bekleyen_siparis) || num(u.yolda))) return false;
      if (ui.f === 'Yolda' && !num(u.yolda)) return false;
      if (ui.f === 'Kritik' && (u.durum === 'Yeterli' || u.durum === 'Takipsiz')) return false;
      return !q || norm(`${u.ad} ${u.kod} ${u.kategori || ''}`).includes(q);
    });
    if (!f.length) { $('#lst').innerHTML = '<div class="list"><div class="empty">Ürün bulunamadı</div></div>'; return; }
    $('#lst').innerHTML = wide
      ? `<div class="list"><div class="table-wrap"><table class="tbl"><thead><tr><th>Kod</th><th>Ürün</th><th class="r">Giriş</th><th class="r">Sevk edilen</th><th class="r">Real</th><th class="r">Bekleyen</th><th class="r">Sevk sonrası</th><th class="r">Yolda</th><th class="r">Son alış</th><th>Durum</th></tr></thead>
        <tbody>${f.map((u) => `<tr class="click" data-go="#/urun/${u.id}"><td class="tiny">${esc(u.kod)}</td><td><b>${esc(u.ad)}</b></td><td class="r">${fmtN(u.toplam_giris)}</td><td class="r">${fmtN(u.toplam_cikis)}</td><td class="r"><b>${fmtN(u.real_stok)}</b></td><td class="r">${num(u.bekleyen_siparis) ? fmtN(u.bekleyen_siparis) : '–'}</td><td class="r"><b>${fmtN(u.sevk_sonrasi_stok)}</b> <span class="tiny">${esc(u.birim)}</span></td><td class="r">${num(u.yolda) ? `${fmtN(u.yolda)}<div class="tiny">sonra ${fmtN(u.yolda_dahil_stok)}</div>` : '–'}</td><td class="r">${u.son_alis_fiyati !== null ? fmtTL(u.son_alis_fiyati) : '<span class="tiny">–</span>'}</td><td>${stokBadge(u.durum)}</td></tr>`).join('')}</tbody></table></div></div>`
      : `<div class="list">${f.map(urunRow).join('')}</div>`;
    bindRows($('#lst'));
  };
  $('#q').oninput = (e) => { ui.q = e.target.value; draw(); };
  $('#c1').onclick = (e) => { const b = e.target.closest('.chip'); if (!b) return; ui.f = b.dataset.f; $$('#c1 .chip').forEach((c) => c.classList.toggle('on', c === b)); draw(); };
  draw();
}

/* urun maliyeti: elle girilen (varsa) + otomatik (stoktaki siradaki parti / son ithalat / son alis) */
function maliyetOto(mo) {
  if (!mo) return null;
  if (mo.parti != null && num(mo.stok) > 0) return { v: num(mo.parti), ne: `${mo.yontem || 'FIFO'} · stoktaki sıradaki parti` };
  if (mo.ithalat != null) return { v: num(mo.ithalat), ne: `ithalattan · ${mo.ithalat_kod || ''}${mo.ithalat_durum && mo.ithalat_durum !== 'Teslim Alındı' ? ' (tahmini)' : ''}` };
  if (mo.son_alis != null) return { v: num(mo.son_alis), ne: 'son alış' };
  return null;
}
function maliyetOzetHtml(mo) {
  const o = maliyetOto(mo), ith = mo.ithalat != null && !(o && o.ne.startsWith('ithalattan')) ? ` · ithalat ${esc(mo.ithalat_kod || '')}: ${fmtTL(mo.ithalat)}` : '';
  if (mo.elle != null) return `<b>${fmtTL(mo.elle)}</b> <span class="tiny">elle girildi${o ? ` · otomatik ${fmtTL(o.v)} (${esc(o.ne)})` : ''}</span>`;
  return o ? `<b>${fmtTL(o.v)}</b> <span class="tiny">${esc(o.ne)}${ith}</span>` : '<span class="tiny">bilinmiyor</span>';
}
const islemBadge = (h) => `<span class="badge ${h.tur === 'Giriş' ? 'b-green' : 'b-red'}">${esc(h.islem)}</span>`;
async function viewUrunDetay(id) {
  topbar('Ürün', { back: true });
  const [[u], har, bekK, yolK, mo, mfU] = await Promise.all([
    api.get('v_stok', `select=*&id=eq.${id}`),
    api.get('stok_hareketleri', `select=*,siparisler(fis_no,cari_id,cariler(unvan)),cin_kalemler(cin_siparis_id,cin_siparisler(no,kod))&urun_id=eq.${id}&order=tarih.desc,id.desc&limit=1000`),
    api.get('siparis_kalemleri', `select=miktar,siparis_id,siparisler!inner(id,fis_no,tarih,durum,cari_id,cariler(unvan))&urun_id=eq.${id}&siparisler.durum=eq.Beklemede`).catch(() => []),
    api.get('cin_kalemler', `select=miktar,devreden,dahil_urun_ids,cin_siparis_id,cin_siparisler!inner(id,no,kod,durum,tahmini_varis,fabrikalar(ad))&urun_id=eq.${id}&cin_siparisler.durum=not.in.(${encodeURIComponent('"Teslim Alındı","İptal"')})`).catch(() => []),
    isAdmin() ? api.rpc('urun_maliyet_oto', { p_urun_id: +id }).catch(() => null) : null,
    api.get('musteri_fiyatlari', `select=*,cariler(id,unvan,kod)&urun_id=eq.${id}&order=tarih.desc,id.desc`).catch(() => [])
  ]);
  const bekSip = Object.values(bekK.reduce((m, k) => { const x = (m[k.siparis_id] ||= { ...k.siparisler, adet: 0 }); x.adet += num(k.miktar); return m; }, {})).sort((a, b) => String(a.tarih).localeCompare(String(b.tarih)));
  const yolC = Object.values(yolK.filter((k) => !(k.dahil_urun_ids || []).length && num(k.miktar) - num(k.devreden) > 0)
    .reduce((m, k) => { const x = (m[k.cin_siparis_id] ||= { ...k.cin_siparisler, adet: 0 }); x.adet += num(k.miktar) - num(k.devreden); return m; }, {}));
  if (!u) { $('#view').innerHTML = '<div class="card empty">Ürün bulunamadı</div>'; return; }
  topbar(u.ad, { back: true, actions: `<button class="tb-btn" id="ed">${icon('edit')}Düzenle</button>` });
  $('#view').innerHTML = `${notKart('urunler', u.id)}
    <div class="card">
      <div class="st small muted" style="margin-bottom:10px">${esc(u.kod)} · ${esc(u.kategori || 'Kategorisiz')} · ${esc(u.birim)} ${stokBadge(u.durum)} ${u.aktif ? '' : '<span class="badge b-red">Pasif</span>'}</div>
      <div class="stats">
        <div class="stat"><div class="l">Real stok</div><div class="v">${fmtN(u.real_stok)}</div></div>
        <div class="stat">${bekSip.length ? `<a href="#" data-kay="u-bek" style="color:inherit;text-decoration:none">` : ''}<div class="l">Bekleyen${bekSip.length ? ' ›' : ''}</div><div class="v">${fmtN(u.bekleyen_siparis)}</div>${bekSip.length ? '</a>' : ''}</div>
        <div class="stat"><div class="l">Sevk sonrası${num(u.bekleyen_yolda) ? ' (eldeki)' : ''}</div><div class="v ${num(u.sevk_sonrasi_stok) < 0 && u.stok_takibi !== false ? 'pos' : ''}">${fmtN(u.sevk_sonrasi_stok)}</div></div>
      </div>
      ${num(u.bekleyen_yolda) ? `<p class="tiny" style="margin:8px 0 0">Bekleyen ${fmtN(u.bekleyen_siparis)} adedin <b>${fmtN(u.bekleyen_yolda)}</b> adedi ithalata bağlı siparişlerde; yoldaki maldan karşılanacağı için eldeki stoktan düşülmez. Yolda gelen dahil kalan: <b>${fmtN(u.yolda_dahil_stok)}</b>.</p>` : ''}
      ${u.stok_takibi === false ? '<p class="tiny" style="margin:8px 0 0">Bu ürünün stoku tutulmuyor (yedek parça vb.). Satıldıkça eksi görünmesi normaldir; eksi stok uyarısı ve kritik listesinde çıkmaz. Ürünü düzenleyip “Stok takibi yap” işaretlenirse tekrar takip edilir.</p>' : ''}
      <div class="kv" style="margin-top:12px">
        <span class="k">Liste satış fiyatı</span><span>${fmtTL(u.satis_fiyati)}</span>
        <span class="k">Son alış fiyatı</span><span>${u.son_alis_fiyati !== null ? fmtTL(u.son_alis_fiyati) : '–'}</span>
        ${mo ? `<span class="k">Birim maliyet</span><span>${maliyetOzetHtml(mo)}</span>` : ''}
        <span class="k">Minimum stok</span><span>${fmtN(u.min_stok)}</span>
        ${num(u.yolda) ? `<span class="k">Yolda (ithalat)</span><span>${yolC.length ? `<a href="#" data-kay="u-yol"><b>${fmtN(u.yolda)}</b> ›</a>` : `<b>${fmtN(u.yolda)}</b>`} · geldikten sonra ${fmtN(u.yolda_dahil_stok)}</span>` : ''}
      </div>
    </div>
    <div class="btn-row" style="margin-bottom:6px">
      <button class="btn green" id="b-al">${icon('inbox')}Mal alışı</button>
      <button class="btn" id="b-dz">${icon('edit')}Sayım / fire</button>
      ${isAdmin() ? `<button class="btn red" id="b-usil">${icon('trash')}Ürünü sil</button>` : ''}
    </div>
    ${bekSip.length ? `<div class="section-title" id="u-bek">Bekleyen siparişler <span class="tiny" style="text-transform:none;letter-spacing:0;font-weight:500">· ${fmtN(bekSip.reduce((a, x) => a + x.adet, 0))} adet</span></div>
    <div class="list">${bekSip.map((x) => `<div class="row" data-go="#/siparis/${x.id}"><div class="main-col"><div class="t">Fiş ${x.fis_no} · ${x.cari_id ? `<a href="#/cari/${x.cari_id}">${esc(x.cariler?.unvan || '')}</a>` : ''}</div><div class="st"><span>${fmtD(x.tarih)}</span></div></div><div class="end"><div class="amt">${fmtN(x.adet)} adet</div></div></div>`).join('')}</div>` : ''}
    ${yolC.length ? `<div class="section-title" id="u-yol">Yoldaki ithalatlar</div>
    <div class="list">${yolC.map((x) => `<div class="row" data-go="#/cin/${x.id}"><div class="main-col"><div class="t">${esc(cinNo(x.no, x.kod))} · ${esc(x.fabrikalar?.ad || '')}</div><div class="st">${cinBadge(x.durum)}${x.tahmini_varis ? `<span>tahmini varış ${fmtD(x.tahmini_varis)}</span>` : ''}</div></div><div class="end"><div class="amt">${fmtN(x.adet)} adet</div></div></div>`).join('')}</div>` : ''}
    <div class="section-title" id="u-mf">Müşteriye özel fiyatlar${mfU.length ? ` <span class="tiny" style="text-transform:none;letter-spacing:0;font-weight:500">· ${mfU.length} cari</span>` : ''} <a href="#" id="umf-add">+ Cariye fiyat ata</a></div>
    <div class="list">${mfU.length ? `<div class="table-wrap"><table class="tbl stack"><thead><tr><th>Cari</th><th class="r">Müşteri fiyatı</th><th class="r">Listeye göre</th><th>Koşul</th><th>Tarih</th><th></th></tr></thead>
      <tbody>${mfU.map((x) => { const fark = x.para_birimi === 'TRY' && num(u.satis_fiyati) > 0 ? (num(x.fiyat) / num(u.satis_fiyati) - 1) * 100 : null; return `<tr><td class="w"><a href="#/cari/${x.cari_id}"><b>${esc(x.cariler?.unvan || '')}</b></a> <span class="tiny">${esc(x.cariler?.kod || '')}</span></td>
        <td class="r" data-l="Fiyat"><b>${fmtPB(x.fiyat, x.para_birimi)}</b></td>
        <td class="r tiny" data-l="Listeye göre">${fark === null ? '–' : `<span style="color:${fark < 0 ? 'var(--orange)' : 'var(--green)'}">${fark > 0 ? '+' : ''}${fmtN(Math.round(fark * 10) / 10)}%</span>`}</td>
        <td class="small" data-l="Koşul">${esc(x.odeme_kosulu || '')}</td><td class="small" data-l="Tarih">${x.tarih ? fmtD(x.tarih) : ''}</td>
        <td class="push" style="white-space:nowrap"><button class="icon-btn umf-ed" data-id="${x.id}">${icon('edit')}</button>${isAdmin() ? `<button class="icon-btn umf-del" data-id="${x.id}">${icon('trash')}</button>` : ''}</td></tr>`; }).join('')}</tbody></table></div>`
      : `<div class="empty">Bu ürün için cariye özel fiyat yok. Liste fiyatı: ${fmtTL(u.satis_fiyati)}</div>`}</div>
    <div class="section-title">Stok hareketleri</div>
    <div class="list">${hareketTable(har, false)}</div>`;
  $('#ed').onclick = () => urunForm(u, null, () => { cache.dirty('urunler'); render(); });
  $('#umf-add').onclick = (e) => { e.preventDefault(); urunCariFiyat(u, null, mfU); };
  $$('.umf-ed').forEach((b) => { b.onclick = () => urunCariFiyat(u, mfU.find((x) => x.id === +b.dataset.id), mfU); });
  $$('.umf-del').forEach((b) => { b.onclick = async () => {
    const x = mfU.find((y) => y.id === +b.dataset.id);
    if (!await confirmBox('Özel fiyat silinsin mi?', `${esc(x?.cariler?.unvan || '')} · ${fmtPB(x?.fiyat, x?.para_birimi)}`, 'Sil', true)) return;
    try { await api.del('musteri_fiyatlari', `id=eq.${b.dataset.id}`); toast('Silindi', 'ok'); render(); } catch (e) { fail(e); }
  }; });
  bindRows($('#view'));
  $$('[data-kay]').forEach((a) => { a.onclick = (e) => { e.preventDefault(); document.getElementById(a.dataset.kay)?.scrollIntoView({ behavior: 'smooth', block: 'start' }); }; });
  $('#b-al').onclick = () => malAlisi(u);
  $('#b-dz').onclick = () => stokDuzelt(u);
  $('#b-usil')?.addEventListener('click', async () => {
    if (!await confirmBox(`${esc(u.ad)} silinsin mi?`, 'Ürün kartı ve müşteri fiyatları silinir. Hareketi (alış, sipariş, ithalat) olan ürünler silinemez; onlar pasif yapılabilir.', 'Sil', true)) return;
    try { await api.del('urunler', `id=eq.${u.id}`); cache.dirty('urunler'); toast(`${u.ad} silindi`, 'ok'); go('#/stok', true); }
    catch (e) {
      if (!/kullanıldığı/.test(e.message)) return fail(e);
      if (!await confirmBox('Bu ürün silinemiyor', `${esc(u.ad)} ürününün stok hareketleri, siparişleri ya da ithalat kayıtları var; silinirse geçmiş kayıtlar bozulur. Bunun yerine <b>pasif</b> yapılsın mı? Pasif ürünler listelerde ve seçimlerde görünmez, geçmiş kayıtlar korunur.`, 'Pasif yap')) return;
      try { await api.update('urunler', `id=eq.${u.id}`, { aktif: false }); cache.dirty('urunler'); toast(`${u.ad} pasif yapıldı`, 'ok'); render(); } catch (e2) { fail(e2); }
    }
  });
  bindHareketEdit();
}

function hareketTable(har, showUrun) {
  if (!har.length) return '<div class="empty">Hareket yok</div>';
  return `<div class="table-wrap"><table class="tbl stack"><thead><tr><th>Tarih</th>${showUrun ? '<th>Ürün</th>' : ''}<th>İşlem</th><th class="r">Miktar</th><th class="r">Birim maliyet</th><th>Belge / açıklama</th>${isAdmin() ? '<th></th>' : ''}</tr></thead>
    <tbody>${har.map((h) => `<tr>
      <td class="num">${fmtD(h.tarih)}</td>
      ${showUrun ? `<td class="w"><a href="#/urun/${h.urun_id}"><b>${esc(h.urunler?.ad)}</b></a></td>` : ''}
      <td>${islemBadge(h)}${h.fatura_tipi ? ' ' + tipBadge(h.fatura_tipi) : ''}</td>
      <td class="r ${h.tur === 'Giriş' ? '' : 'pos'}"><b>${h.tur === 'Giriş' ? '+' : '−'}${fmtN(h.miktar)}</b></td>
      <td class="r" ${h.tur === 'Giriş' ? 'data-l="Maliyet"' : ''}>${h.tur === 'Giriş'
        ? (isAdmin() ? `<input class="input mal-in" data-id="${h.id}" inputmode="decimal" style="width:110px;padding:6px 8px;text-align:right;font-size:14px" placeholder="girin" value="${h.birim_maliyet !== null ? fmtN(h.birim_maliyet) : ''}">` : (h.birim_maliyet !== null ? fmtTL(h.birim_maliyet) : '–'))
        : ''}${h.para_birimi && h.para_birimi !== 'TRY' && h.doviz_maliyet !== null ? `<div class="tiny">${fmtPB(h.doviz_maliyet, h.para_birimi)} × ${fmtN(h.kur)}</div>` : ''}</td>
      <td class="small w">${h.siparisler && h.siparis_id ? `<a href="#/siparis/${h.siparis_id}">Fiş ${h.siparisler.fis_no}</a> · ${h.siparisler.cari_id ? `<a href="#/cari/${h.siparisler.cari_id}">${esc(h.siparisler.cariler?.unvan || '')}</a>` : esc(h.siparisler.cariler?.unvan || '')}` : h.cin_kalemler?.cin_siparis_id ? `<a href="#/cin/${h.cin_kalemler.cin_siparis_id}">İthalat ${esc(cinNo(h.cin_kalemler.cin_siparisler?.no, h.cin_kalemler.cin_siparisler?.kod))}</a>${h.aciklama ? ' · ' + esc(h.aciklama) : ''}` : h.cari_id && h.tedarikci ? `<a href="#/cari/${h.cari_id}">${esc(h.tedarikci)}</a>${[h.belge_no, h.aciklama].filter(Boolean).map((x) => ' · ' + esc(x)).join('')}` : esc([h.tedarikci, h.belge_no, h.aciklama].filter(Boolean).join(' · ') || '')}${h.islem === 'Alış' && !h.siparis_id && !h.cin_kalem_id ? `<div><a href="#" class="h-prt tiny" data-id="${h.id}">${icon('print')} Alış fişi</a></div>` : ''}<div>${notIk('stok_hareketleri', h.id)}</div></td>
      ${isAdmin() ? `<td class="push">${!h.siparis_id && !h.cin_kalem_id ? `<button class="icon-btn h-del" data-id="${h.id}" ${h.cari_id ? `data-cari="${h.cari_id}" data-ted="${esc(h.tedarikci || '')}"` : ''} title="Sil">${icon('trash')}</button>` : ''}</td>` : ''}
    </tr>`).join('')}</tbody></table></div>`;
}
function bindHareketEdit() {
  $$('.h-prt').forEach((a) => a.addEventListener('click', (e) => { e.preventDefault(); alisFisiGoster(a.dataset.id); }));
  $$('.mal-in').forEach((inp) => inp.addEventListener('change', async () => {
    const v = inp.value.trim() === '' ? null : parseNum(inp.value);
    if (v !== null && (isNaN(v) || v < 0)) { toast('Geçerli bir maliyet girin', 'err'); return; }
    try { await api.update('stok_hareketleri', `id=eq.${inp.dataset.id}`, { birim_maliyet: v }); inp.style.borderColor = 'var(--green)'; toast('Maliyet kaydedildi', 'ok'); cache.dirty('urunler'); }
    catch (e) { fail(e); }
  }));
  $$('.h-del').forEach((b) => b.addEventListener('click', async () => {
    const ted = b.dataset.cari;
    if (!await confirmBox('Hareket silinsin mi?', `Bu stok hareketi kalıcı olarak silinecek ve stok miktarı buna göre değişecek.${ted ? `<br><br><b>Bu alış ${esc(b.dataset.ted || 'tedarikçi')} carisine borç olarak işlenmişti.</b> Cari borç kendiliğinden değişmez; silindikten sonra tedarikçinin carisi açılır, oradaki alış (ve varsa ödeme) kaydını düzeltin.` : ''}`, 'Sil', true)) return;
    try { await api.del('stok_hareketleri', `id=eq.${b.dataset.id}`); cache.dirty('urunler', 'cariler'); toast('Silindi', 'ok'); if (ted) go(`#/cari/${ted}`); else render(); } catch (e) { fail(e); }
  }));
}

async function viewStokHareketleri() {
  topbar('Stok Hareketleri', { back: true, actions: `<button class="tb-btn" data-fn="malAlisi">${icon('inbox')}Mal alışı</button>` });
  const ui = state.ui.har ||= { f: 'Tümü', q: '' };
  const data = await api.get('stok_hareketleri', 'select=*,urunler(ad,kod),siparisler(fis_no,cari_id,cariler(unvan)),cin_kalemler(cin_siparis_id,cin_siparisler(no,kod))&order=tarih.desc,id.desc&limit=3000');
  $('#view').innerHTML = `
    <div class="toolbar"><div class="search">${icon('search')}<input id="q" placeholder="Ürün, fiş, tedarikçi ara…" value="${esc(ui.q)}"></div></div>
    <div class="chips" id="c1">${['Tümü', 'Girişler', 'R alışlar', 'GR alışlar', 'Maliyeti eksik', 'Sevkler', 'Sayım / fire'].map((d) => `<button class="chip ${ui.f === d ? 'on' : ''}" data-f="${d}">${d}</button>`).join('')}</div>
    <p class="tiny" style="margin:0 4px 10px">Alış maliyetini girişlerin “Birim maliyet” kutusuna yazın; kâr raporu bu maliyetlerle FIFO/LIFO hesaplanır.</p>
    <div class="list" id="lst"></div>`;
  const draw = () => {
    const q = norm(ui.q);
    const f = data.filter((h) => (ui.f === 'Tümü' || (ui.f === 'Girişler' && h.tur === 'Giriş') || (ui.f === 'R alışlar' && h.islem === 'Alış' && h.fatura_tipi === 'R') || (ui.f === 'GR alışlar' && h.islem === 'Alış' && h.fatura_tipi === 'GR') || (ui.f === 'Maliyeti eksik' && h.tur === 'Giriş' && h.birim_maliyet === null)
      || (ui.f === 'Sevkler' && h.islem === 'Sevk') || (ui.f === 'Sayım / fire' && ['Sayım', 'Fire'].includes(h.islem)))
      && (!q || norm(`${h.urunler?.ad} ${h.urunler?.kod} ${h.siparisler?.fis_no || ''} ${h.siparisler?.cariler?.unvan || ''} ${h.tedarikci || ''} ${h.belge_no || ''} ${h.aciklama || ''}`).includes(q)));
    $('#lst').innerHTML = hareketTable(f.slice(0, 500), true) + (f.length > 500 ? '<div class="empty">İlk 500 hareket gösteriliyor</div>' : '');
    bindHareketEdit();
  };
  $('#q').oninput = (e) => { ui.q = e.target.value; draw(); };
  $('#c1').onclick = (e) => { const b = e.target.closest('.chip'); if (!b) return; ui.f = b.dataset.f; $$('#c1 .chip').forEach((c) => c.classList.toggle('on', c === b)); draw(); };
  draw();
}

/* Mal alisi: tek fiste cok kalem, alis fiyatiyla stok girisi */
function malAlisi(urun = null) { go(urun ? `#/alis/yeni?urun=${urun.id}` : '#/alis/yeni'); }

async function viewMalAlisi(urunId) {
  topbar('Mal Alışı', { back: true });
  const [ayar, urunler, gecmis] = await Promise.all([
    cache.ayarlar(),
    cache.urunler(),
    api.get('stok_hareketleri', 'select=tedarikci&islem=eq.' + encodeURIComponent('Alış') + '&tedarikci=not.is.null&order=id.desc&limit=2000').catch(() => []),
  ]);
  const cariler = await cache.cariler(true).catch(() => []);
  let tedCari = null, odemeTur = 'vadeli';
  const tedarikciler = [...new Set(gecmis.map((x) => x.tedarikci).filter(Boolean))];
  const lines = [];
  let tip = 'R';
  let adv = null;
  const bos = () => ({ urun: null, miktar: '', maliyet: '' });
  if (urunId) { const u = urunler.find((x) => x.id === +urunId); if (u) lines.push({ urun: u, miktar: '', maliyet: '' }); }
  lines.push(bos());
  $('#view').innerHTML = `
    <div class="card">
      <div class="grid2">
        <div class="field"><label>Tarih</label><input class="input" type="date" id="a-t" value="${today()}"></div>
        <div class="field"><label>Belge / fatura no</label><input class="input" id="a-bel" placeholder="İsteğe bağlı"></div>
      </div>
      <div class="grid2">
        <div class="field"><label>Fatura tipi</label><div class="seg" id="a-tip"><button type="button" data-v="R" class="r">R</button><button type="button" data-v="GR" class="gr">GR</button></div></div>
        <div class="field" id="a-kdvf"><label>KDV oranı (%)</label><input class="input" id="a-kdv" inputmode="decimal" value="${fmtN(num(ayar.kdv_orani) * 100)}"></div>
      </div>
      ${dovizHtml('a-dv')}
      <div class="field picker"><label>Tedarikçi</label><input class="input" id="a-ted" placeholder="Cariden seçin ya da yeni tedarikçi ekleyin (isteğe bağlı)" autocomplete="off"><div class="hint" id="a-tedh"></div></div>
      <div id="a-odf" style="display:none">
        <div class="field"><label>Ödeme</label><div class="seg" id="a-od"><button type="button" data-v="vadeli">Vadeli · ödeme takvimine</button><button type="button" data-v="pesin">Peşin ödendi</button><button type="button" data-v="yok">Cariye işleme</button></div></div>
        <div class="field" id="a-vdf"><label>Vade (ödeme tarihi)</label><input class="input" type="date" id="a-vd" value="${addDays(today(), 30)}"></div>
        ${kasaSecHtml('a-ks', 'Hangi kasadan / hesaptan ödendi?')}
        <p class="tiny" style="margin-top:-6px">Alış tutarı (KDV dahil) tedarikçinin carisine borç olarak yazılır. Vadeli seçilirse ödeme takvimine girer; ödendi işaretlenince cari ve kasa kendiliğinden kapanır.</p>
      </div>
      <div class="field"><label>Açıklama <span class="tiny" style="font-weight:500">alış fişinde görünür</span></label><input class="input" id="a-ac" placeholder="İsteğe bağlı"></div>
      ${notAlan('a-not', 'stok_hareketleri', null)}
    </div>
    <div class="section-title">Ürünler <span class="tiny" style="text-transform:none;letter-spacing:0">Ürün seçince altına yeni satır açılır · fiyatlar KDV hariç</span></div>
    <div class="lines" id="a-lines"></div>
    <button class="btn block" id="a-add" style="margin-bottom:14px">${icon('plus')}Satır ekle</button>
    <div class="card"><div class="totals" id="a-tot"></div></div>
    <button class="btn green block" id="a-save" style="padding:14px;font-size:16px">${icon('inbox')}Alış fişini kaydet</button>`;

  const draw = (focusIdx = null, focusSel = '.a-mik') => {
    $('#a-lines').innerHTML = lines.map((l, i) => {
      const u = l.urun;
      return `<div class="line" data-i="${i}">
        <div class="picker" style="display:flex;gap:6px"><input class="input a-urun" placeholder="${i + 1}. ürün ara…" value="${esc(u?.ad || '')}" autocomplete="off"><button class="icon-btn a-del" title="Kaldır">${icon('trash')}</button></div>
        <div class="lr">
          <div class="field"><label>Miktar</label><input class="input a-mik" inputmode="decimal" value="${l.miktar === '' ? '' : fmtN(l.miktar)}"></div>
          <div class="field"><label>Alış fiyatı <span class="a-pbs">${PB[adv ? adv.get().pb : 'TRY']}</span></label><input class="input a-mal" inputmode="decimal" placeholder="${u && u.son_alis_fiyati !== null ? fmtN(u.son_alis_fiyati) : 'sonra da girilebilir'}" value="${l.maliyet === '' ? '' : fmtN(l.maliyet)}"></div>
          <div class="field"><label>Tutar</label><input class="input a-tut" readonly value="${l.maliyet === '' ? '–' : fmt2(num(l.miktar) * num(l.maliyet))}" style="background:var(--surface-2)"></div>
        </div>
        ${u ? `<div class="info"><span>Real stok: <b>${fmtN(u.real_stok)}</b> ${esc(u.birim)}</span>${u.son_alis_fiyati !== null ? `<span>Son alış: <b>${fmtTL(u.son_alis_fiyati)}</b></span>` : ''}<span class="a-sonra">${num(l.miktar) > 0 ? `Giriş sonrası: <b>${fmtN(num(u.real_stok) + num(l.miktar))}</b>` : ''}</span></div>` : ''}
      </div>`;
    }).join('');
    $$('#a-lines .line').forEach((el) => {
      const i = +el.dataset.i, l = lines[i];
      const pick = (u) => {
        l.urun = u;
        if (i === lines.length - 1) lines.push(bos());
        draw(i, '.a-mik');
      };
      picker($('.a-urun', el), {
        items: () => urunler.filter((u) => u.aktif), label: (u) => u.ad, sub: (u) => `${esc(u.kod)} · real ${fmtN(u.real_stok)} ${esc(u.birim)}${u.son_alis_fiyati !== null ? ' · son alış ' + fmtTL(u.son_alis_fiyati) : ''}`,
        onPick: pick, addText: 'Yeni ürün ekle',
        onAdd: (v) => urunForm(null, { ad: v }, async (u) => { cache.dirty('urunler'); const all = await cache.urunler(); urunler.splice(0, urunler.length, ...all); pick(all.find((x) => x.id === u.id)); })
      });
      const upd = () => {
        $('.a-tut', el).value = l.maliyet === '' ? '–' : fmt2(num(l.miktar) * num(l.maliyet));
        const so = $('.a-sonra', el); if (so) so.innerHTML = num(l.miktar) > 0 ? `Giriş sonrası: <b>${fmtN(num(l.urun.real_stok) + num(l.miktar))}</b>` : '';
        tot();
      };
      $('.a-mik', el).oninput = (e) => { const v = parseNum(e.target.value); l.miktar = isNaN(v) ? '' : v; upd(); };
      $('.a-mal', el).oninput = (e) => { const v = parseNum(e.target.value); l.maliyet = isNaN(v) ? '' : v; upd(); };
      $('.a-mal', el).onkeydown = (e) => { if (e.key === 'Enter') { e.preventDefault(); e.target.blur(); const nx = $(`#a-lines .line[data-i="${i + 1}"] .a-urun`); nx && nx.focus(); } };
      $('.a-mik', el).onkeydown = (e) => { if (e.key === 'Enter') { e.preventDefault(); $('.a-mal', el).focus(); } };
      $('.a-del', el).onclick = () => { lines.splice(i, 1); if (!lines.length || lines[lines.length - 1].urun) lines.push(bos()); draw(); };
    });
    tot();
    if (focusIdx !== null) setTimeout(() => $(`#a-lines .line[data-i="${focusIdx}"] ${focusSel}`)?.focus(), 30);
  };
  const tot = () => {
    const dolu = lines.filter((l) => l.urun);
    const top = dolu.reduce((a, l) => a + (l.maliyet === '' ? 0 : Math.round(num(l.miktar) * num(l.maliyet) * 100) / 100), 0);
    const eksik = dolu.filter((l) => l.maliyet === '').length;
    const kdvO = tip === 'R' ? (parseNum($('#a-kdv')?.value) || 0) / 100 : 0;
    const d = adv ? adv.get() : { pb: 'TRY', kur: 1 };
    const kdv = Math.round(top * kdvO * 100) / 100;
    const tlx = (v) => (d.pb === 'TRY' ? fmtTL(v) : `${fmtPB(v, d.pb)}${d.kur > 0 ? ` <span class="tiny">≈ ${fmtTL(v * d.kur)}</span>` : ''}`);
    $('#a-tot').innerHTML = `<div class="tr"><span class="muted">Kalem sayısı</span><span>${dolu.length}</span></div>
      <div class="tr"><span class="muted">Toplam miktar</span><span>${fmtN(dolu.reduce((a, l) => a + num(l.miktar), 0))}</span></div>
      <div class="tr"><span class="muted">Ara toplam (KDV hariç)</span><span>${tlx(top)}</span></div>
      ${tip === 'R' ? `<div class="tr"><span class="muted">KDV (%${fmtN(kdvO * 100)})</span><span>${tlx(kdv)}</span></div>` : '<div class="tr"><span class="muted">KDV</span><span class="tiny">GR — KDV yok</span></div>'}
      <div class="tr big"><span>Fiş toplamı</span><span>${tlx(top + kdv)}</span></div>
      ${d.pb !== 'TRY' ? `<div class="tiny">Stoğa ve kâr hesabına kur ile çevrilmiş TL maliyet işlenir${d.kur > 0 ? '' : ' — <b style="color:var(--red)">kur girin</b>'}.</div>` : ''}
      ${eksik ? `<div class="tiny">${eksik} kalemde alış fiyatı boş; sonra Stok → Hareketler'den girebilirsiniz.</div>` : ''}`;
  };
  adv = bindDoviz($('#view'), 'a-dv', (y) => { $$('.a-pbs').forEach((x) => { x.textContent = PB[y.pb]; }); tot(); });
  const setTip = (t) => { tip = t; $$('#a-tip button').forEach((b) => b.classList.toggle('on', b.dataset.v === t)); $('#a-kdvf').style.opacity = t === 'R' ? 1 : 0.35; $('#a-kdv').disabled = t !== 'R'; tot(); };
  $('#a-tip').onclick = (e) => { const b = e.target.closest('button'); if (b) setTip(b.dataset.v); };
  $('#a-kdv').oninput = () => tot();
  $('#a-add').onclick = () => { if (lines[lines.length - 1].urun) lines.push(bos()); draw(lines.length - 1, '.a-urun'); };
  draw(urunId ? 0 : null, urunId ? '.a-mik' : '.a-urun');
  setTip('R');
  // tedarikci: cariden secilirse alis borc olarak islenir
  const aKs = await kasaSecBind(document, 'a-ks', 'cikis');
  const odGos = () => {
    $('#a-odf').style.display = tedCari ? '' : 'none';
    $$('#a-od button').forEach((b) => b.classList.toggle('on', b.dataset.v === odemeTur));
    $('#a-vdf').style.display = odemeTur === 'vadeli' ? '' : 'none'; aKs.goster(odemeTur === 'pesin');
    $('#a-tedh').innerHTML = tedCari ? `${esc(tedCari.kod)} · bakiye ${fmtTL(tedCari.bakiye)}${num(tedCari.bakiye) < 0 ? ' (sizin borcunuz)' : ''}` : ($('#a-ted').value.trim() ? 'Cariye bağlı değil; sadece isim olarak yazılır, borç oluşmaz.' : '');
  };
  $('#a-od').onclick = (e) => { const b = e.target.closest('button'); if (b) { odemeTur = b.dataset.v; odGos(); } };
  picker($('#a-ted'), {
    items: () => [...cariler.filter((x) => x.aktif && x.tip === 'Tedarikçi'), ...cariler.filter((x) => x.aktif && x.tip !== 'Tedarikçi')], label: (x) => x.unvan, sub: (x) => `${esc(x.tip)} · ${esc(x.kod)}`,
    onPick: (x) => { tedCari = x; $('#a-ted').value = x.unvan; odGos(); }, addText: 'Yeni tedarikçi ekle',
    onAdd: (v) => cariForm(null, { unvan: v, tip: 'Tedarikçi' }, async (x) => { cache.dirty('cariler'); const all = await cache.cariler(true); cariler.splice(0, cariler.length, ...all); tedCari = all.find((y) => y.id === x.id) || x; $('#a-ted').value = tedCari.unvan; odGos(); })
  });
  $('#a-ted').addEventListener('input', () => { if (tedCari && $('#a-ted').value.trim() !== tedCari.unvan) tedCari = null; odGos(); });
  odGos();

  $('#a-save').onclick = async (e) => {
    const dolu = lines.filter((l) => l.urun);
    if (!dolu.length) return toast('En az bir ürün seçin', 'err');
    const bad = dolu.find((l) => !(num(l.miktar) > 0));
    if (bad) return toast(`${bad.urun.ad}: miktar girin`, 'err');
    const badM = dolu.find((l) => l.maliyet !== '' && num(l.maliyet) < 0);
    if (badM) return toast(`${badM.urun.ad}: alış fiyatı geçersiz`, 'err');
    const kdvO = tip === 'R' ? (parseNum($('#a-kdv').value) || 0) / 100 : 0;
    if (kdvO < 0 || kdvO >= 1) return toast('KDV oranı 0 ile 99 arasında olmalı', 'err');
    const d = adv.check(); if (!d) return;
    const ortak = { tarih: $('#a-t').value || today(), tur: 'Giriş', islem: 'Alış', fatura_tipi: tip, kdv_orani: kdvO, para_birimi: d.pb, kur: d.kur, tedarikci: $('#a-ted').value.trim() || null, cari_id: tedCari?.id || null, belge_no: $('#a-bel').value.trim() || null, aciklama: $('#a-ac').value.trim() || null };
    const borcYaz = tedCari && odemeTur !== 'yok';
    if (borcYaz && dolu.some((l) => l.maliyet === '')) return toast('Tedarikçiye borç yazmak için tüm satırlara alış fiyatı girin (ya da “Cariye işleme” seçin)', 'err');
    if (borcYaz && odemeTur === 'vadeli' && !$('#a-vd').value) return toast('Vade tarihini seçin', 'err');
    const topPB = Math.round(dolu.reduce((a, l) => a + num(l.miktar) * num(l.maliyet), 0) * (1 + kdvO) * 100) / 100, topTL = Math.round(topPB * d.kur * 100) / 100;
    try {
      await busy(e.currentTarget, async () => {
        const insH = await api.insert('stok_hareketleri', dolu.map((l) => ({ ...ortak, urun_id: l.urun.id, miktar: num(l.miktar), birim_maliyet: l.maliyet === '' ? null : Math.round(num(l.maliyet) * d.kur * 10000) / 10000, doviz_maliyet: l.maliyet === '' || d.pb === 'TRY' ? null : num(l.maliyet) })));
        await notKaydet('stok_hareketleri', insH?.[0]?.id, $('#a-not').value).catch(() => toast('Not kaydedilemedi', 'err'));
        if (!borcYaz || !(topTL > 0)) return;
        const belge = ortak.belge_no || `Alış ${fmtD(ortak.tarih)}`;
        await api.insert('cari_hareketler', [{ tarih: ortak.tarih, cari_id: tedCari.id, islem: 'Alış', fatura_tipi: tip, belge_no: belge, matrah: Math.round(topTL / (1 + kdvO) * 100) / 100, kdv_tutari: Math.round((topTL - topTL / (1 + kdvO)) * 100) / 100, alacak: topTL, para_birimi: d.pb, kur: d.kur, doviz_tutar: d.pb === 'TRY' ? null : topPB, aciklama: ortak.aciklama || `${dolu.length} kalem mal alışı` }]);
        if (odemeTur === 'vadeli') {
          await api.insert('odeme_plani', [{ yon: 'Ödeme', kategori: 'Tedarikçi', cari_id: tedCari.id, aciklama: `${belge} · ${tedCari.unvan}`, tetik: 'Tarih', gun_sonra: 0, vade_tarihi: $('#a-vd').value, tutar: topPB, para_birimi: d.pb, kur: d.pb === 'TRY' ? null : d.kur, maliyete_dahil: false, dagitim: 'Değer', sira: 0 }]);
        } else {
          const kh = aKs.kasa() ? await kasaIsle(aKs.kasa(), { tl: topTL, pb: d.pb, tutar: topPB, tarih: ortak.tarih, aciklama: `Mal alışı peşin · ${tedCari.unvan}`, kaynak: 'alis', isaret: -1 }) : null;
          if (kh) aKs.hatirla();
          await api.insert('cari_hareketler', [{ tarih: ortak.tarih, cari_id: tedCari.id, islem: 'Ödeme', fatura_tipi: tip, belge_no: belge, borc: topTL, para_birimi: d.pb, kur: d.kur, doviz_tutar: d.pb === 'TRY' ? null : topPB, odeme_sekli: 'Peşin', aciklama: 'Peşin ödeme', kasa_hareket_id: kh }]);
        }
      });
      cache.dirty('urunler', 'cariler');
      toast(`${tip} alış fişi kaydedildi · ${dolu.length} kalem${borcYaz ? (odemeTur === 'vadeli' ? ` · ${fmtTL(topTL)} borç ödeme takvimine eklendi` : ' · peşin ödeme işlendi') : ''}`, 'ok');
      go('#/stok/hareketler', true);
    } catch (err) { fail(err); }
  };
}

/* Sayim / fire duzeltmesi */
async function stokDuzelt(urun = null) {
  let urunler;
  try { urunler = await cache.urunler(); } catch (e) { return fail(e); }
  let sel = urun;
  modal({
    title: 'Sayım / fire',
    body: `
      <div class="field picker"><label>Ürün</label><input class="input" id="d-u" placeholder="Ürün ara…" autocomplete="off" value="${esc(urun?.ad || '')}"><div class="hint" id="d-ui"></div></div>
      <div class="field"><label>İşlem</label><div class="seg" id="d-tip"><button type="button" data-v="sayim" class="on">Sayım sonucu</button><button type="button" data-v="fire">Fire / zayi çıkışı</button></div></div>
      <div class="field"><label id="d-ml">Sayılan gerçek miktar</label><input class="input" id="d-mik" inputmode="decimal"><div class="hint" id="d-h"></div></div>
      <div class="grid2"><div class="field"><label>Tarih</label><input class="input" type="date" id="d-t" value="${today()}"></div>
      <div class="field"><label>Açıklama</label><input class="input" id="d-ac"></div></div>`,
    foot: `<button class="btn" data-close>Vazgeç</button><button class="btn primary" id="d-ok">Kaydet</button>`,
    onMount: (m) => {
      let tip = 'sayim';
      const info = () => {
        $('#d-ui', m.el).innerHTML = sel ? `Sistemdeki real stok: <b>${fmtN(sel.real_stok)}</b> ${esc(sel.birim)}` : '';
        const v = parseNum($('#d-mik', m.el).value);
        $('#d-h', m.el).innerHTML = tip === 'sayim' && sel && !isNaN(v) ? `Fark: <b>${v - num(sel.real_stok) >= 0 ? '+' : ''}${fmtN(v - num(sel.real_stok))}</b> (${v - num(sel.real_stok) >= 0 ? 'giriş' : 'çıkış'} olarak işlenir)` : '';
      };
      info();
      $('#d-tip', m.el).onclick = (e) => { const b = e.target.closest('button'); if (!b) return; tip = b.dataset.v; $$('#d-tip button', m.el).forEach((x) => x.classList.toggle('on', x === b)); $('#d-ml', m.el).textContent = tip === 'sayim' ? 'Sayılan gerçek miktar' : 'Fire miktarı'; info(); };
      $('#d-mik', m.el).oninput = info;
      picker($('#d-u', m.el), { items: () => urunler.filter((u) => u.aktif), label: (u) => u.ad, sub: (u) => `${esc(u.kod)} · real ${fmtN(u.real_stok)}`, onPick: (u) => { sel = u; $('#d-u', m.el).value = u.ad; info(); } });
      $('#d-ok', m.el).onclick = async (e) => {
        if (!sel) return toast('Ürün seçin', 'err');
        const v = parseNum($('#d-mik', m.el).value);
        if (isNaN(v) || v < 0) return toast('Miktar girin', 'err');
        let row;
        if (tip === 'sayim') {
          const fark = Math.round((v - num(sel.real_stok)) * 1000) / 1000;
          if (!fark) return toast('Fark yok, kayıt gerekmiyor', 'ok');
          row = { tur: fark > 0 ? 'Giriş' : 'Çıkış', islem: 'Sayım', miktar: Math.abs(fark) };
        } else {
          if (!(v > 0)) return toast('Fire miktarı girin', 'err');
          row = { tur: 'Çıkış', islem: 'Fire', miktar: v };
        }
        try {
          await busy(e.currentTarget, () => api.insert('stok_hareketleri', [{ ...row, tarih: $('#d-t', m.el).value || today(), urun_id: sel.id, aciklama: $('#d-ac', m.el).value || null }]));
          cache.dirty('urunler'); m.close(); toast('Stok düzeltildi', 'ok'); render();
        } catch (err) { fail(err); }
      };
    }
  });
}

/* Urun ekle / duzenle */
function urunForm(u = null, preset = null, onSaved = null) {
  const d = u || { ad: preset?.ad || '', kategori: '', birim: 'Adet', satis_fiyati: 0, min_stok: 0, aktif: true, notlar: '' };
  modal({
    title: u ? 'Ürünü düzenle' : 'Yeni ürün',
    body: `
      <div class="field"><label>Ürün adı</label><input class="input" id="u-ad" value="${esc(d.ad)}"></div>
      <div class="field"><label>Stok kodu</label><input class="input" id="u-kod" value="${esc(u?.kod || preset?.kod || '')}" placeholder="Örn. SMS3, GR100SN" autocapitalize="characters" autocomplete="off">${u ? '<div class="hint">Geçmiş kayıtlar etkilenmez. Pazaryeri ve site siparişleri stok koduyla eşleştiği için platformdaki kodla aynı tutun.</div>' : ''}</div>
      <div class="grid2"><div class="field"><label>Kategori</label><input class="input" id="u-kat" value="${esc(d.kategori || '')}"></div>
        <div class="field"><label>Birim</label><input class="input" id="u-bir" value="${esc(d.birim)}" list="birimler"><datalist id="birimler"><option>Adet</option><option>Kg</option><option>Mt</option><option>Koli</option><option>Paket</option><option>Takım</option></datalist></div></div>
      <div class="grid2"><div class="field"><label>Liste satış fiyatı (₺)</label><input class="input" id="u-fy" inputmode="decimal" value="${fmtN(d.satis_fiyati)}"><div class="hint">Müşteri fiyatı yoksa bu kullanılır</div></div>
        <div class="field"><label>Minimum stok</label><input class="input" id="u-min" inputmode="decimal" value="${fmtN(d.min_stok)}"><div class="hint">Altına düşünce KRİTİK görünür</div></div></div>
      ${isAdmin() ? `<div class="field"><label>Birim maliyet (₺, KDV hariç · elle)</label><input class="input" id="u-mal" inputmode="decimal" placeholder="boş = otomatik" ${u ? 'disabled' : ''}><div class="hint" id="u-mal-h">Boş bırakırsanız otomatik maliyet geçerli (stoktaki FIFO partisi ya da ithalat maliyeti). Elle maliyet sadece maliyeti bilinmeyen yerlerde kullanılır: sayım girişleri, fiyatsız alışlar, stoktan fazla satışlar.</div></div>` : ''}
      ${notAlan('u-not', 'urunler', u?.id)}
      <label class="check"><input type="checkbox" id="u-stk" ${(u ? u.stok_takibi !== false : preset?.stok_takibi !== false) ? 'checked' : ''}> Stok takibi yap <span class="tiny">(yedek parça gibi stoku tutulmayan ürünlerde kaldırın; satış eksi stok uyarısı vermez)</span></label>
      ${u ? `<label class="check"><input type="checkbox" id="u-akt" ${d.aktif ? 'checked' : ''}> Aktif (pasif ürünler listelerde görünmez)</label>` : ''}
      ${gumrukHtml(d.gumruk)}`,
    foot: `<button class="btn" data-close>Vazgeç</button><button class="btn primary" id="u-ok">Kaydet</button>`,
    onMount: (m) => {
      gumrukBind(m.el);
      // elle maliyet: mevcut deger ve otomatik maliyet sunucudan gelir; gelmeden kaydedilirse alana dokunulmaz
      let malHazir = !u, malDegisti = false;
      const mi = $('#u-mal', m.el);
      if (mi) mi.oninput = () => { malDegisti = true; };
      if (mi && u) api.rpc('urun_maliyet_oto', { p_urun_id: u.id }).then((mo) => {
        const o = maliyetOto(mo); mi.disabled = false; malHazir = true;
        if (mo?.elle != null && !malDegisti) mi.value = fmtN(mo.elle);
        if (o) { mi.placeholder = `otomatik ${fmtN(Math.round(o.v * 100) / 100)}`; $('#u-mal-h', m.el).innerHTML = `Boş bırakırsanız otomatik: <b>${fmtTL(o.v)}</b> (${esc(o.ne)}). Elle maliyet sadece maliyeti bilinmeyen yerlerde kullanılır: sayım girişleri, fiyatsız alışlar, stoktan fazla satışlar.`; }
      }).catch(() => { mi.disabled = false; malHazir = true; });
      $('#u-ok', m.el).onclick = async (e) => {
        const row = { ad: $('#u-ad', m.el).value.trim(), kategori: $('#u-kat', m.el).value.trim() || null, birim: $('#u-bir', m.el).value.trim() || 'Adet',
          satis_fiyati: parseNum($('#u-fy', m.el).value) || 0, min_stok: parseNum($('#u-min', m.el).value) || 0 };
        if (u) row.aktif = $('#u-akt', m.el).checked;
        row.stok_takibi = $('#u-stk', m.el).checked;
        if (!row.ad) return toast('Ürün adı girin', 'err');
        row.kod = $('#u-kod', m.el).value.trim().toUpperCase().replace(/\s+/g, '');
        if (!row.kod) return toast('Stok kodu girin', 'err');
        if ((state.urunler || []).some((x) => x.kod === row.kod && x.id !== u?.id)) return toast(`${row.kod} kodu başka bir üründe kullanılıyor`, 'err');
        row.gumruk = gumrukOku(m.el);
        if (mi && malHazir && (malDegisti || !u)) { const t = mi.value.trim(); const v = parseNum(t); if (t && !(v >= 0)) return toast('Birim maliyeti kontrol edin', 'err'); row.elle_maliyet = t ? v : null; }
        try {
          const [saved] = await busy(e.currentTarget, async () => { const r = await (u ? api.update('urunler', `id=eq.${u.id}`, row) : api.insert('urunler', [row])); await notKaydet('urunler', r[0]?.id, $('#u-not', m.el).value).catch(() => toast('Not kaydedilemedi', 'err')); return r; });
          m.close(); cache.dirty('urunler'); toast(u ? 'Ürün güncellendi' : `Ürün eklendi: ${saved.kod}`, 'ok');
          onSaved ? onSaved(saved) : render();
        } catch (err) { fail(err); }
      };
    }
  });
}

/* ------------------------------------------------------------------ */
/* CARILER                                                             */
/* ------------------------------------------------------------------ */
/* ---------- Cari risk limiti ----------
   Risk = bakiye + sevk bekleyen siparisler (musterinin toplam acik borcu). Limit cari duzenlemede girilir;
   asilinca cari listesinde, cari sayfasinda, ana sayfada ve sipariste kirmizi uyari gosterilir. */
function riskDurum(c, ek = 0) {
  const limit = c && c.risk_limiti !== null && c.risk_limiti !== undefined && c.risk_limiti !== '' ? num(c.risk_limiti) : null;
  const toplam = num(c?.risk_toplam ?? (num(c?.bakiye) + num(c?.sevk_bekleyen))) + num(ek);
  return { limit, toplam, asim: limit !== null && toplam > limit + 0.005, fark: limit === null ? 0 : toplam - limit, oran: limit ? toplam / limit : 0 };
}
function riskAlarm(c, ek = 0, baslik = 'RİSK LİMİTİ AŞILDI') {
  const r = riskDurum(c, ek); if (!r.asim) return '';
  return `<div class="risk-alarm" role="alert">${icon('alert')}<div><b>${baslik}</b>
    <div>${esc(c.unvan)} · Açık borç${ek ? ' (bu siparişle)' : ''} <b>${fmtTL(r.toplam)}</b> · Limit <b>${fmtTL(r.limit)}</b> · Aşım <b>${fmtTL(r.fark)}</b></div></div></div>`;
}
/* Aranacaklar: cari listesinde kirmizi isaretlenen, aranacak cariler (ekipte ortak, veritabaninda) */
const aranacakTarih = (c) => (c.aranacak_tarih ? new Date(c.aranacak_tarih).toLocaleDateString('tr-TR', { day: 'numeric', month: 'short' }) : '');
async function aranacakKaydet(c, isaret, not) {
  const row = isaret ? { aranacak_tarih: c.aranacak_tarih || new Date().toISOString(), aranacak_not: (not ?? c.aranacak_not ?? '').trim() || null } : { aranacak_tarih: null, aranacak_not: null };
  await api.update('cariler', `id=eq.${c.id}`, row);
  Object.assign(c, row);
  (state.cariler || []).forEach((x) => { if (x.id === c.id) Object.assign(x, row); });
}
function aranacakForm(c, onDone) {
  modal({
    title: c.aranacak_tarih ? 'Aranacak' : 'Aranacaklara ekle',
    body: `<p class="small" style="margin:0 0 10px"><b>${esc(c.unvan)}</b>${c.telefon ? ` · <a href="tel:${esc(c.telefon)}">${esc(c.telefon)}</a>` : ''}${c.aranacak_tarih ? ` · ${aranacakTarih(c)} tarihinde işaretlendi` : ''}</p>
      <div class="field"><label>Not (ne için aranacak?)</label><textarea class="input" id="ar-not" rows="3" placeholder="Örn. ödeme hatırlatma, yeni fiyat listesi…">${esc(c.aranacak_not || '')}</textarea></div>`,
    foot: `<button class="btn" data-close>Vazgeç</button>${c.aranacak_tarih ? '<button class="btn green" id="ar-ok">Arandı, listeden çıkar</button>' : ''}<button class="btn ${c.aranacak_tarih ? '' : 'red'}" id="ar-kay">${c.aranacak_tarih ? 'Notu kaydet' : 'Aranacak olarak işaretle'}</button>`,
    onMount: (m) => {
      $('#ar-kay', m.el).onclick = (e) => busy(e.currentTarget, async () => { await aranacakKaydet(c, true, $('#ar-not', m.el).value); m.close(); toast('Aranacaklar listesine eklendi', 'ok'); onDone && onDone(); }).catch(fail);
      $('#ar-ok', m.el)?.addEventListener('click', (e) => busy(e.currentTarget, async () => { await aranacakKaydet(c, false); m.close(); toast('Arandı olarak işaretlendi', 'ok'); onDone && onDone(); }).catch(fail));
    }
  });
}
function cariRow(c, o = {}) {
  const ar = !!c.aranacak_tarih;
  return `<div class="row${ar ? ' aranacak' : ''}" data-go="#/cari/${c.id}">
    <div class="main-col"><div class="t">${esc(c.unvan)}${riskDurum(c).asim ? ' <span class="badge b-red">RİSK AŞILDI</span>' : ''}</div>
      <div class="st"><span class="tiny">${esc(c.kod)}</span>${c.sehir ? `<span class="tiny">· ${esc(c.sehir)}</span>` : ''}${c.tip === 'Perakende' ? '<span class="badge">Perakende</span>' : ''}${ar ? `<span class="badge b-red">Aranacak · ${aranacakTarih(c)}</span>` : ''}</div>
      ${ar && c.aranacak_not ? `<div class="ar-not">${esc(c.aranacak_not)}</div>` : ''}${notSatir('cariler', c.id)}</div>
    ${o.ara ? `<button class="ar-btn${ar ? ' on' : ''}" data-ara="${c.id}" title="${ar ? 'Arandı (listeden çıkar)' : 'Aranacak olarak işaretle'}">${icon('tel')}</button>` : ''}
    <div class="end"><div class="amt ${balCls(c.bakiye)}">${fmtTL(c.bakiye)}</div>
      ${num(c.bakiye_r) || num(c.bakiye_gr) ? `<div class="tiny">R ${fmtTL(c.bakiye_r)} · GR ${fmtTL(c.bakiye_gr)}</div>` : ''}
      ${Math.abs(num(c.sevk_bekleyen)) > 0.005 ? `<div class="tiny" style="color:var(--orange)">+ sevk bekleyen ${fmtTL(c.sevk_bekleyen)}</div>` : ''}</div>
  </div>`;
}
async function viewCariler() {
  topbar('Cariler', { actions: `<button class="tb-btn" data-fn="cariForm">${icon('plus')}Yeni</button>` });
  // filtre ve siralama secimi cihazda hatirlanir (uygulama kapatilip acilinca da kalir)
  const ui = state.ui.cari ||= (() => { let k = {}; try { k = JSON.parse(localStorage.getItem('ssc_cari_liste') || '{}'); } catch {} return { f: k.f || 'Toptan', q: '', sirala: k.sirala || 'ad' }; })();
  const hatirla = () => { try { localStorage.setItem('ssc_cari_liste', JSON.stringify({ f: ui.f, sirala: ui.sirala })); } catch {} };
  const data = await cache.cariler(true);
  $('#view').innerHTML = `
    <div class="toolbar"><div class="search">${icon('search')}<input id="q" placeholder="Cari adı, kod, şehir ara…" value="${esc(ui.q)}"></div>
      <select class="input" id="srt" style="width:auto;padding:9px 30px 9px 12px;font-size:14px"><option value="ad">A → Z</option><option value="bakiye">Bakiye ↓</option><option value="son">Son hareket</option><option value="ara">Aranacaklar üstte</option></select></div>
    <div class="chips" id="c1">${['Toptan', 'Perakende', 'Tedarikçi', 'Bakiyesi olan', 'Aranacak', 'Tümü'].map((d) => `<button class="chip ${ui.f === d ? 'on' : ''}${d === 'Aranacak' ? ' chip-ar' : ''}" data-f="${d}">${d === 'Aranacak' ? `${icon('tel')}Aranacak <span id="ar-say"></span>` : d}</button>`).join('')}</div>
    <div class="card" id="sum" style="padding:12px"></div>
    <div class="list" id="lst"></div>`;
  $('#srt').value = ui.sirala;
  const draw = () => {
    const q = norm(ui.q);
    const arSay = data.filter((c) => c.aktif && c.aranacak_tarih).length;
    $('#ar-say').textContent = arSay ? `(${arSay})` : '';
    let f = data.filter((c) => c.aktif && (ui.f === 'Tümü' || (ui.f === 'Aranacak' ? !!c.aranacak_tarih : ui.f === 'Bakiyesi olan' ? Math.abs(num(c.bakiye)) > 0.005 : c.tip === ui.f))
      && (!q || norm(`${c.unvan} ${c.kod} ${c.sehir || ''} ${c.yetkili || ''} ${c.telefon || ''}`).includes(q)));
    if (ui.sirala === 'bakiye') f.sort((a, b) => num(b.bakiye) - num(a.bakiye));
    if (ui.sirala === 'son') f.sort((a, b) => String(b.son_hareket || '').localeCompare(String(a.son_hareket || '')));
    // Aranacak listesinde isaretlenme sirasi (ilk isaretlenen ustte); "Aranacaklar üstte" siralamasinda kirmizilar en uste
    if (ui.f === 'Aranacak') f.sort((a, b) => String(a.aranacak_tarih).localeCompare(String(b.aranacak_tarih)));
    else if (ui.sirala === 'ara') f.sort((a, b) => (b.aranacak_tarih ? 1 : 0) - (a.aranacak_tarih ? 1 : 0) || String(a.aranacak_tarih || '').localeCompare(String(b.aranacak_tarih || '')));
    const tr = f.reduce((a, c) => a + num(c.bakiye_r), 0), tg = f.reduce((a, c) => a + num(c.bakiye_gr), 0);
    $('#sum').innerHTML = `<div class="stats stats4">
      <div class="stat"><div class="l">${esc(ui.f)} · ${f.length} cari</div><div class="v ${balCls(tr + tg)}">${fmtTL(tr + tg)}</div></div>
      <div class="stat"><div class="l">R toplam</div><div class="v ${balCls(tr)}">${fmtTL(tr)}</div></div>
      <div class="stat"><div class="l">GR toplam</div><div class="v ${balCls(tg)}">${fmtTL(tg)}</div></div>
      <div class="stat"><div class="l">Alacak / borç</div><div class="v small" style="font-size:13px;white-space:normal"><span class="pos">${fmtTL(f.reduce((a, c) => a + Math.max(num(c.bakiye), 0), 0))}</span><br><span class="neg">${fmtTL(f.reduce((a, c) => a + Math.min(num(c.bakiye), 0), 0))}</span></div></div>
    </div>${ui.q ? `<div class="tiny" style="margin-top:6px">“${esc(ui.q)}” aramasına göre</div>` : ''}`;
    $('#lst').innerHTML = f.length ? f.slice(0, 500).map((c) => cariRow(c, { ara: true })).join('') : `<div class="empty">${ui.f === 'Aranacak' ? 'Aranacak cari yok. Listede carinin yanındaki telefon simgesine dokunarak ekleyebilirsiniz.' : 'Cari bulunamadı'}</div>`;
    bindRows($('#lst'));
    // telefon simgesi: tek dokunusla aranacak yap / arandi (listeden cikar)
    $$('[data-ara]', $('#lst')).forEach((b) => (b.onclick = async (e) => {
      e.stopPropagation(); const c = data.find((x) => x.id === +b.dataset.ara); if (!c) return;
      const ekle = !c.aranacak_tarih;
      try { await busy(b, () => aranacakKaydet(c, ekle)); toast(ekle ? `${c.unvan} aranacaklara eklendi` : `${c.unvan} arandı, listeden çıktı`, 'ok'); draw(); } catch (err) { fail(err); }
    }));
  };
  $('#q').oninput = (e) => { ui.q = e.target.value; draw(); };
  $('#srt').onchange = (e) => { ui.sirala = e.target.value; hatirla(); draw(); };
  $('#c1').onclick = (e) => { const b = e.target.closest('.chip'); if (!b) return; ui.f = b.dataset.f; hatirla(); $$('#c1 .chip').forEach((c) => c.classList.toggle('on', c === b)); draw(); };
  draw();
}

async function viewCariDetay(id) {
  topbar('Cari', { back: true });
  const ui = state.ui.ekstre ||= { tip: 'Tümü' };
  const [[c], eks, mf, acikTk, bekSip, cekler, dvzSip] = await Promise.all([
    api.get('v_cariler', `select=*&id=eq.${id}`),
    api.get('v_cari_ekstre', `select=*&cari_id=eq.${id}&order=tarih.asc,id.asc&limit=5000`),
    api.get('musteri_fiyatlari', `select=*,urunler(ad,kod,satis_fiyati)&cari_id=eq.${id}&order=tarih.desc`),
    api.get('v_odeme_takvimi', `select=*&cari_id=eq.${id}&odendi=is.false&order=vade.asc.nullslast,id.asc`).catch(() => []),
    api.get('v_siparisler', `select=*&cari_id=eq.${id}&durum=eq.Beklemede&order=tarih.desc`).catch(() => []),
    api.get('v_nakit_girisleri', `select=*&cari_id=eq.${id}&tur=neq.Platform&order=vade.desc&limit=30`).catch(() => []),
    dovizSipGetir(id)
  ]);
  if (!c) { $('#view').innerHTML = '<div class="card empty">Cari bulunamadı</div>'; return; }
  topbar(c.unvan, { back: true, actions: `<button class="tb-btn" id="ed">${icon('edit')}Düzenle</button>` });
  $('#view').innerHTML = `
    <div class="card">
      <div class="st small muted" style="margin-bottom:10px">${esc(c.kod)} · ${c.tip === 'Perakende' ? '<span class="badge">Perakende</span>' : c.tip === 'Tedarikçi' ? '<span class="badge b-purple">Tedarikçi</span>' : '<span class="badge b-blue">Toptan</span>'}
        ${c.sehir ? '· ' + esc(c.sehir) : ''} ${c.telefon ? `· <a href="tel:${esc(c.telefon)}">${esc(c.telefon)}</a>` : ''} ${c.yetkili ? '· ' + esc(c.yetkili) : ''}</div>
      <div class="stats">
        <div class="stat"><div class="l">R bakiye</div><div class="v ${balCls(c.bakiye_r)}">${fmtTL(c.bakiye_r)}</div></div>
        <div class="stat"><div class="l">GR bakiye</div><div class="v ${balCls(c.bakiye_gr)}">${fmtTL(c.bakiye_gr)}</div></div>
        <div class="stat"><div class="l">Toplam</div><div class="v ${balCls(c.bakiye)}">${fmtTL(c.bakiye)}</div>${num(c.ithalat_kalan) > 0.005 ? `<div class="tiny">normal ${fmtTL(num(c.bakiye) - num(c.ithalat_kalan))} + <b>ithalattan kalan ${fmtTL(c.ithalat_kalan)}</b></div>` : ''}</div>
        ${num(c.ithalat_kalan) > 0.005 ? `<div class="stat"><div class="l">İthalattan kalan</div><div class="v" style="color:var(--accent)">${fmtTL(c.ithalat_kalan)}</div><div class="tiny">${c.ithalat_kalan_sayi} sevk edilmiş ithalat siparişi · bakiyeye dahil</div></div>` : ''}
        ${Math.abs(num(c.sevk_bekleyen)) > 0.005 ? `<div class="stat"><div class="l">Sevk bekleyen</div><div class="v" style="color:var(--orange)">${fmtTL(c.sevk_bekleyen)}</div><div class="tiny">${c.sevk_bekleyen_sayi} sipariş · bakiyeye dahil değil${num(c.ithalat_tahsil) > 0.005 ? ` · ithalat tahsilatı ${fmtTL(c.ithalat_tahsil)} düşüldü` : ''}</div></div>` : ''}
      </div>
      <p class="tiny" style="margin:8px 0 0">Pozitif bakiye: müşteri size borçlu. Negatif: siz müşteriye borçlusunuz. Sevk edilmemiş siparişler sevk edilince bakiyeye girer; önceden alınan ödemeler bakiyede görünür.</p>
      ${riskDurum(c).limit !== null && !riskDurum(c).asim ? `<p class="tiny" style="margin:6px 0 0">Risk limiti ${fmtTL(c.risk_limiti)} · kullanılan %${fmtN(Math.round(riskDurum(c).oran * 100))}</p>` : ''}
    </div>
    ${riskAlarm(c)}
    ${c.aranacak_tarih ? `<div class="card ar-kart"><div style="flex:1;min-width:0"><b>${icon('tel')} Aranacak</b> <span class="tiny">· ${aranacakTarih(c)} tarihinde işaretlendi</span>${c.aranacak_not ? `<div class="small" style="margin-top:4px">${esc(c.aranacak_not)}</div>` : ''}</div>
      <div class="btn-row" style="margin:0"><button class="btn sm" id="b-arn">Not</button><button class="btn sm green" id="b-ard">Arandı</button></div></div>` : ''}
    ${dovizBorcKart(dvzSip)}
    ${notKart('cariler', c.id)}
    <div class="btn-row" style="margin-bottom:6px">
      <button class="btn orange" id="b-tah">${icon('cash')}Tahsilat</button>
      ${c.tip !== 'Tedarikçi' ? `<button class="btn" id="b-olk">${icon('cash')}Kartla ödeme linki</button>` : ''}
      ${c.tip !== 'Tedarikçi' && isAdmin() ? `<button class="btn" id="b-b2b">${icon('users')}Bayi portalı</button>` : ''}
      <button class="btn primary" id="b-sip">${icon('order')}Yeni sipariş</button>
      <button class="btn" id="b-acl">Borç / alacak kaydı</button>
      <button class="btn" id="b-eks">${icon('print')}Ekstre gönder</button>
      <button class="btn" id="b-fl">${icon('list')}Fiyat listesi gönder</button>
      ${c.aranacak_tarih ? '' : `<button class="btn" id="b-ara">${icon('tel')}Aranacaklara ekle</button>`}
      <button class="btn" id="b-ajn">${icon('bell')}Hatırlatma / not</button>
    </div>
    <div id="cd-ajanda"></div>
    ${acikTk.length ? (() => { const tl = (p) => num(p.tutar_tl) || (p.para_birimi === 'TRY' ? num(p.tutar_hesap) : tlTahmin(p)); const ta = acikTk.filter((p) => p.yon === 'Tahsilat').reduce((a, p) => a + tl(p), 0), od = acikTk.filter((p) => p.yon === 'Ödeme').reduce((a, p) => a + tl(p), 0);
      return `<div class="section-title">Açık taksit / ödemeler <span class="tiny" style="text-transform:none;letter-spacing:0;font-weight:500">· ${acikTk.length} kalem${ta ? ` · tahsil edilecek ${fmtTL(ta)}` : ''}${od ? ` · ödenecek ${fmtTL(od)}` : ''}</span></div>
    <div class="list" id="cd-tk">${acikTk.map((p) => planRow(p, { baslik: true })).join('')}</div>`; })() : ''}
    ${bekSip.length ? (() => { const st = bekSip.filter((x) => !yoldaMi(x)), yl = bekSip.filter(yoldaMi); const top = (a) => fmtTL(a.reduce((t, x) => t + num(x.genel_toplam), 0));
      return `<div id="cd-sip">${st.length ? `<div class="section-title">Sevk bekleyen siparişler (stoktan) <span class="tiny" style="text-transform:none;letter-spacing:0;font-weight:500">· ${st.length} sipariş · ${top(st)}</span></div>
    <div class="list">${st.map((x) => siparisRow(x, true)).join('')}</div>` : ''}${yl.length ? `<div class="section-title">İthalat bekleyen siparişler (yolda) <span class="tiny" style="text-transform:none;letter-spacing:0;font-weight:500">· ${yl.length} sipariş · ${top(yl)}</span></div>
    <div class="list">${yl.map((x) => siparisRow(x, true)).join('')}</div>` : ''}</div>`; })() : ''}
    ${cekler.length ? `<div class="section-title">Çek / senetler <span class="tiny" style="text-transform:none;letter-spacing:0;font-weight:500">· bekleyen ${fmtTL(cekler.filter((n) => n.durum === 'Bekliyor').reduce((a, n) => a + num(n.tutar_tl ?? n.tutar), 0))}</span></div>
    <div class="list" id="cd-cek">${cekler.map(nakitRow).join('')}</div>` : ''}
    <div class="section-title">Cari ekstre</div>
    <div class="chips" id="c1">${['Tümü', 'R', 'GR'].map((t) => `<button class="chip ${ui.tip === t ? 'on' : ''}" data-t="${t}">${t === 'Tümü' ? 'R + GR' : t + ' hareketleri'}</button>`).join('')}</div>
    <div class="list" id="eks"></div>
    <div class="section-title">Müşteriye özel fiyatlar <a href="#" id="mf-add">+ Fiyat ekle</a></div>
    <div class="list">${mf.length ? `<div class="table-wrap"><table class="tbl stack"><thead><tr><th>Ürün</th><th class="r">Müşteri fiyatı</th><th class="r">Liste fiyatı</th><th>Koşul</th><th>Tarih</th><th></th></tr></thead>
      <tbody>${mf.map((x) => `<tr><td class="w"><a href="#/urun/${x.urun_id}"><b>${esc(x.urunler?.ad)}</b></a></td><td class="r" data-l="Fiyat"><b>${fmtPB(x.fiyat, x.para_birimi)}</b></td><td class="r tiny" data-l="Liste">${fmtTL(x.urunler?.satis_fiyati)}</td><td class="small">${esc(x.odeme_kosulu || '')}</td><td class="num small">${fmtD(x.tarih)}</td>
        <td class="push" style="white-space:nowrap"><button class="icon-btn mf-ed" data-id="${x.id}">${icon('edit')}</button>${isAdmin() ? `<button class="icon-btn mf-del" data-id="${x.id}">${icon('trash')}</button>` : ''}</td></tr>`).join('')}</tbody></table></div>`
      : '<div class="empty">Bu müşteri için özel fiyat yok. Siparişte girdiğiniz fiyatlar burada otomatik birikir.</div>'}</div>`;

  $('#b-eks').onclick = () => ekstreGonder(c, eks, ui.tip);
  $('#b-ajn').onclick = async () => { await ajYukle().catch(() => {}); ajDuzenle(null, { onay: { cari_id: c.id } }).catch(fail); };
  // bu cariye bagli acik notlar / hatirlatmalar (kisisel)
  api.get('ajanda', `select=*&cari_id=eq.${c.id}&tamam=is.false&arsiv=is.false&silindi=is.null&order=hatirlat.asc.nullslast&limit=20`).then((ls) => {
    const el = $('#cd-ajanda'); if (!el || !ls.length) return;
    el.innerHTML = `<div class="section-title">Notlarım / hatırlatmalarım <a href="#/ajanda">Tümü</a></div><div class="aj-liste">${ls.map((x) => ajSatir(x)).join('')}</div>`;
    el.addEventListener('click', async (e) => {
      const k = e.target.closest('[data-id]'); if (!k || e.target.closest('[data-stop]')) return;
      if (!AJ) await ajYukle().catch(() => {});
      const x = (AJ || ls).find((y) => y.id === +k.dataset.id) || ls.find((y) => y.id === +k.dataset.id); if (!x) return;
      try {
        if (e.target.closest('[data-tamam]')) { await ajTamamla(x); k.classList.add('aj-cikis'); setTimeout(() => k.remove(), 200); return; }
        if (e.target.closest('[data-ertele]')) return ajErtele(e.target.closest('button'), x);
        if (e.target.closest('[data-diger]')) return ajDigerMenu(e.target.closest('button'), x);
        ajDuzenle(x);
      } catch (er) { fail(er); }
    });
  }).catch(() => {});
  $('#b-fl').onclick = () => flCariGonder(c);
  $('#b-ara')?.addEventListener('click', () => aranacakForm(c, render));
  $('#b-arn')?.addEventListener('click', () => aranacakForm(c, render));
  $('#b-ard')?.addEventListener('click', (e) => busy(e.currentTarget, async () => { await aranacakKaydet(c, false); toast('Arandı olarak işaretlendi', 'ok'); render(); }).catch(fail));
  bindPlanRows($('#cd-tk'), acikTk, null); if ($('#cd-sip')) bindRows($('#cd-sip')); if ($('#cd-dvz')) bindRows($('#cd-dvz')); bindNakitRows($('#cd-cek'), cekler);
  const dvzNot = (h) => (h.para_birimi && h.para_birimi !== 'TRY' && h.doviz_tutar !== null ? `<div class="tiny">${fmtPB(h.doviz_tutar, h.para_birimi)} × ${fmtN(h.kur)}</div>` : '');
  const drawEks = () => {
    const rows = eks.filter((h) => ui.tip === 'Tümü' || h.fatura_tipi === ui.tip);
    const yb = (h) => (ui.tip === 'Tümü' ? h.yuruyen_bakiye : h.yuruyen_bakiye_tip);
    const say = rows.filter((h) => !h.sevk_bekliyor);
    const tb = say.reduce((a, h) => a + num(h.borc), 0), ta = say.reduce((a, h) => a + num(h.alacak), 0);
    $('#eks').innerHTML = rows.length ? `<div class="table-wrap"><table class="tbl stack"><thead><tr><th>Tarih</th><th>İşlem</th><th>Belge</th><th class="r">Matrah</th><th class="r">KDV</th><th class="r">Borç</th><th class="r">Alacak</th><th class="r">Bakiye</th>${isAdmin() ? '<th></th>' : ''}</tr></thead>
      <tbody>${rows.slice().reverse().map((h) => `<tr class="click" data-hid="${h.id}"${h.sevk_bekliyor ? ' style="opacity:.6"' : ''}>
        <td class="num">${fmtD(h.tarih)}</td>
        <td>${esc(h.islem)} ${tipBadge(h.fatura_tipi)}${h.sevk_bekliyor ? ` <span class="badge b-orange">${h.ithalat_bekliyor ? 'İthalat siparişi hesabında' : 'Sevk bekliyor'} · bakiyede yok</span>` : h.ithalat_fis ? ` <span class="badge b-blue">İthalat · Fiş ${h.ithalat_fis}</span>` : ''}${h.odeme_sekli ? `<div class="tiny">${esc(h.odeme_sekli)}</div>` : ''}${h.aciklama ? `<div class="tiny">${esc(h.aciklama)}</div>` : ''}<div>${notIk('cari_hareketler', h.id)}</div></td>
        <td class="small">${h.siparis_id ? `<a href="#/siparis/${h.siparis_id}">${esc(h.belge_no || '')}</a>` : esc(h.belge_no || '')}</td>
        <td class="r small" ${num(h.matrah) ? 'data-l="Matrah"' : ''}>${num(h.matrah) ? fmtTL(h.matrah) : ''}</td><td class="r small" ${num(h.kdv_tutari) ? 'data-l="KDV"' : ''}>${num(h.kdv_tutari) ? fmtTL(h.kdv_tutari) : ''}</td>
        <td class="r" ${num(h.borc) ? 'data-l="Borç"' : ''}>${num(h.borc) ? fmtTL(h.borc) + dvzNot(h) : ''}</td><td class="r" ${num(h.alacak) ? 'data-l="Alacak"' : ''}>${num(h.alacak) ? fmtTL(h.alacak) + dvzNot(h) : ''}</td>
        <td class="r push" data-l="Bakiye"><b class="${balCls(yb(h))}">${fmtTL(yb(h))}</b></td>
        ${isAdmin() ? `<td>${!h.otomatik ? `<button class="icon-btn ch-del" data-id="${h.id}">${icon('trash')}</button>` : ''}</td>` : ''}
      </tr>`).join('')}</tbody>
      <tfoot><tr><td colspan="5" class="r"><b>Toplam</b></td><td class="r" data-l="Borç">${fmtTL(tb)}</td><td class="r" data-l="Alacak">${fmtTL(ta)}</td><td class="r push" data-l="Bakiye">${fmtTL(tb - ta)}</td>${isAdmin() ? '<td></td>' : ''}</tr></tfoot></table></div>`
      : '<div class="empty">Hareket yok</div>';
    $$('#eks tr[data-hid]').forEach((tr) => tr.addEventListener('click', (e) => {
      if (e.target.closest('button,a')) return;
      cariHareketDuzenle(eks.find((x) => x.id === +tr.dataset.hid), c);
    }));
    $$('.ch-del').forEach((b) => b.onclick = async () => {
      if (!await confirmBox('Hareket silinsin mi?', 'Bu cari hareketi kalıcı olarak silinecek.', 'Sil', true)) return;
      try { await api.del('cari_hareketler', `id=eq.${b.dataset.id}`); cache.dirty('cariler'); toast('Silindi', 'ok'); render(); } catch (e) { fail(e); }
    });
  };
  $('#c1').onclick = (e) => { const b = e.target.closest('.chip'); if (!b) return; ui.tip = b.dataset.t; $$('#c1 .chip').forEach((x) => x.classList.toggle('on', x === b)); drawEks(); };
  drawEks();
  $('#ed').onclick = () => cariForm(c, null, () => { cache.dirty('cariler'); render(); });
  $('#b-tah').onclick = () => tahsilat(c);
  $('#b-olk')?.addEventListener('click', () => odemeLinkleri(c));
  $('#b-b2b')?.addEventListener('click', () => b2bKullanicilar(c).catch(fail));
  $('#b-sip').onclick = () => go(`#/siparis/yeni?cari=${c.id}`);
  $('#b-acl').onclick = () => acilisBakiye(c);
  $('#mf-add').onclick = (e) => { e.preventDefault(); musteriFiyat(c); };
  $$('.mf-ed').forEach((b) => b.onclick = () => musteriFiyat(c, mf.find((x) => x.id === +b.dataset.id)));
  $$('.mf-del').forEach((b) => b.onclick = async () => {
    if (!await confirmBox('Özel fiyat silinsin mi?', 'Bu ürün için liste fiyatı kullanılmaya başlanır.', 'Sil', true)) return;
    try { await api.del('musteri_fiyatlari', `id=eq.${b.dataset.id}`); render(); } catch (e) { fail(e); }
  });
}

/* Cari hareketi duzenle: elle girilen kayitlar (tahsilat, acilis, duzeltme) duzenlenir;
   siparisten otomatik gelen kayitlar siparis uzerinden duzenlenir. */
function cariHareketDuzenle(h, c) {
  if (!h) return;
  if (h.islem === 'Düzeltme' && h.siparis_id && /^Kur farkı ·/.test(h.aciklama || '')) {
    modal({
      title: `Kur farkı · ${fmtD(h.tarih)}`,
      body: `<p style="margin-top:0">${esc(h.aciklama)} = <b>${fmtTL(num(h.borc) || num(h.alacak))}</b></p>
        <p class="small muted">Dövizli ithalat siparişine alınan tahsilatın, sipariş kuru ile ödeme günü kuru arasındaki farkıdır; otomatik yazılır. Tahsilatı düzenlerseniz ya da silerseniz bu kayıt da kendiliğinden düzelir.</p>`,
      foot: `<button class="btn" data-close>Kapat</button><button class="btn primary" id="hd-sip">${icon('order')}Siparişe git</button>`,
      onMount: (m) => { $('#hd-sip', m.el).addEventListener('click', () => { m.close(); go(`#/siparis/${h.siparis_id}`); }); }
    });
    return;
  }
  if (h.otomatik) {
    modal({
      title: `${h.islem} · ${fmtD(h.tarih)}`,
      body: `<p style="margin-top:0">Bu kayıt <b>${esc(h.belge_no || 'siparişten')}</b> otomatik oluştu (${esc(h.islem)} · ${fmtTL(num(h.borc) || num(h.alacak))}).</p>
        <p class="small muted">Tutarı değiştirmek için siparişi düzenleyin; stok ve cari birlikte düzelir. Siparişi tamamen geri almak için siparişi iptal edin.</p>`,
      foot: `<button class="btn" data-close>Kapat</button>${h.siparis_id ? `<button class="btn primary" id="hd-sip">${icon('order')}Siparişe git</button>` : ''}`,
      onMount: (m) => { $('#hd-sip', m.el)?.addEventListener('click', () => { m.close(); go(`#/siparis/${h.siparis_id}`); }); }
    });
    return;
  }
  const pb = h.para_birimi || 'TRY';
  const tutar0 = pb !== 'TRY' && h.doviz_tutar !== null ? num(h.doviz_tutar) : num(h.borc) || num(h.alacak);
  modal({
    title: 'Cari hareketi düzenle',
    body: `<div class="field"><label>Cari</label><input class="input" value="${esc(c.unvan)}" readonly style="background:var(--surface-2)"></div>
      <div class="field"><label>Kayıt türü</label><div class="seg" id="hd-is">${(['Alış', 'Ödeme'].includes(h.islem) ? [h.islem] : ['Tahsilat', 'Borç kaydı', 'Alacak kaydı', 'Açılış', 'Düzeltme']).map((x) => `<button type="button" data-v="${x}">${x === 'Açılış' ? 'Açılış bakiyesi' : x}</button>`).join('')}</div></div>
      <div class="field"><label>Hesap</label><div class="seg" id="hd-tip"><button type="button" data-v="R" class="r">R</button><button type="button" data-v="GR" class="gr">GR</button></div></div>
      <div class="field" id="hd-yonf"><label>Yön</label><div class="seg" id="hd-yon"><button type="button" data-v="borc">Müşteri bize borçlu</button><button type="button" data-v="alacak">Biz müşteriye borçluyuz</button></div></div>
      ${dovizHtml('hd-dv', pb, pb === 'TRY' ? '' : num(h.kur))}
      <div class="grid2"><div class="field"><label>Tutar (<span id="hd-pbs">${PB[pb]}</span>)</label><input class="input" id="hd-tut" inputmode="decimal" value="${fmtN(tutar0)}"><div class="hint" id="hd-tl"></div></div>
        <div class="field"><label>Tarih</label><input class="input" type="date" id="hd-t" value="${esc(String(h.tarih).slice(0, 10))}"></div></div>
      <div class="grid2"><div class="field" id="hd-osf"><label>Ödeme şekli</label><select class="input" id="hd-os">${['Nakit', 'Havale / EFT', 'Kredi kartı', 'Çek', 'Senet', 'Diğer'].map((o) => `<option ${o === h.odeme_sekli ? 'selected' : ''}>${o}</option>`).join('')}${h.odeme_sekli && !['Nakit', 'Havale / EFT', 'Kredi kartı', 'Çek', 'Senet', 'Diğer'].includes(h.odeme_sekli) ? `<option selected>${esc(h.odeme_sekli)}</option>` : ''}</select></div>
        <div class="field"><label>Belge no</label><input class="input" id="hd-bel" value="${esc(h.belge_no || '')}"></div></div>
      <div class="field"><label>Açıklama</label><input class="input" id="hd-ac" value="${esc(h.aciklama || '')}"></div>`,
    foot: `${isAdmin() ? `<button class="btn red" id="hd-sil">${icon('trash')}Sil</button>` : ''}<button class="btn" data-close>Vazgeç</button><button class="btn primary" id="hd-ok">Kaydet</button>`,
    onMount: (m) => {
      const v = { is: h.islem, tip: h.fatura_tipi, yon: num(h.borc) > 0 ? 'borc' : 'alacak' };
      const ui = () => {
        $$('#hd-is button', m.el).forEach((b) => b.classList.toggle('on', b.dataset.v === v.is));
        $$('#hd-tip button', m.el).forEach((b) => b.classList.toggle('on', b.dataset.v === v.tip));
        $$('#hd-yon button', m.el).forEach((b) => b.classList.toggle('on', b.dataset.v === v.yon));
        $('#hd-yonf', m.el).classList.toggle('hidden', ['Tahsilat', 'Alış', 'Ödeme', 'Borç kaydı', 'Alacak kaydı'].includes(v.is));
        $('#hd-osf', m.el).style.visibility = ['Tahsilat', 'Ödeme'].includes(v.is) ? 'visible' : 'hidden';
      };
      ['is', 'tip', 'yon'].forEach((k) => { $(`#hd-${k}`, m.el).onclick = (e) => { const b = e.target.closest('button'); if (b) { v[k] = b.dataset.v; if (k === 'is' && v.is === 'Tahsilat') v.yon = 'alacak'; ui(); } }; });
      ui();
      const dv = bindDoviz(m.el, 'hd-dv', () => tlG());
      const tlG = () => { const d = dv.get(); $('#hd-pbs', m.el).textContent = PB[d.pb]; const t = parseNum($('#hd-tut', m.el).value); $('#hd-tl', m.el).innerHTML = d.pb !== 'TRY' && t > 0 && d.kur > 0 ? `= <b>${fmtTL(t * d.kur)}</b>` : ''; };
      $('#hd-tut', m.el).oninput = tlG; tlG();
      $('#hd-ok', m.el).onclick = async (e) => {
        const t0 = parseNum($('#hd-tut', m.el).value);
        if (!(t0 > 0)) return toast('Tutar girin', 'err');
        const d = dv.check(); if (!d) return;
        const t = Math.round(t0 * d.kur * 100) / 100;
        const yon = ['Tahsilat', 'Alış', 'Alacak kaydı'].includes(v.is) ? 'alacak' : ['Ödeme', 'Borç kaydı'].includes(v.is) ? 'borc' : v.yon;
        const eskiT = num(h.borc) || num(h.alacak);
        const patch = { tarih: $('#hd-t', m.el).value || h.tarih, islem: v.is, fatura_tipi: v.tip, borc: yon === 'borc' ? t : 0, alacak: yon === 'alacak' ? t : 0,
          para_birimi: d.pb, kur: d.kur, doviz_tutar: d.pb === 'TRY' ? null : t0, odeme_sekli: ['Tahsilat', 'Ödeme'].includes(v.is) ? $('#hd-os', m.el).value : null,
          belge_no: $('#hd-bel', m.el).value.trim() || null, aciklama: $('#hd-ac', m.el).value.trim() || null };
        // alis kaydinda matrah / KDV ayni oranda guncellenir
        if (num(h.matrah) && eskiT > 0) { patch.matrah = Math.round(num(h.matrah) * t / eskiT * 100) / 100; patch.kdv_tutari = Math.round((t - patch.matrah) * 100) / 100; }
        try {
          await busy(e.currentTarget, async () => {
            await api.update('cari_hareketler', `id=eq.${h.id}`, patch);
            // kasaya islenmis tutar da yeni tutara gore duzeltilir (kasa bakiyesi kendiliginden guncellenir)
            const [ch] = await api.get('cari_hareketler', `select=kasa_hareket_id&id=eq.${h.id}`).catch(() => []);
            if (ch?.kasa_hareket_id && Math.abs(t - eskiT) > 0.009) {
              const [kh] = await api.get('kasa_hareketleri', `select=id,tutar,kasa(para_birimi,kur)&id=eq.${ch.kasa_hareket_id}`).catch(() => []);
              if (kh) {
                const k = kh.kasa || {}; const isaret = num(kh.tutar) < 0 ? -1 : 1;
                const yeni = k.para_birimi === d.pb && d.pb !== 'TRY' ? t0 : k.para_birimi === 'TRY' || !k.para_birimi ? t : t / (num(k.kur) || guncelKur(k.para_birimi) || 1);
                await api.update('kasa_hareketleri', `id=eq.${kh.id}`, { tutar: Math.round(yeni * 100) / 100 * isaret });
              }
            }
          });
          m.close(); cache.dirty('cariler'); toast('Hareket güncellendi', 'ok'); render();
        } catch (err) { fail(err); }
      };
      $('#hd-sil', m.el)?.addEventListener('click', async () => {
        m.close();
        if (!await confirmBox('Hareket silinsin mi?', `${esc(h.islem)} · ${fmtD(h.tarih)} · ${fmtTL(num(h.borc) || num(h.alacak))} kalıcı olarak silinecek.`, 'Sil', true)) return;
        try { await api.del('cari_hareketler', `id=eq.${h.id}`); cache.dirty('cariler'); toast('Silindi', 'ok'); render(); } catch (err) { fail(err); }
      });
    }
  });
}

function cariForm(c = null, preset = null, onSaved = null) {
  const d = c || { unvan: preset?.unvan || '', tip: preset?.tip || 'Toptan', yetkili: '', telefon: '', eposta: '', sehir: '', adres: '', vergi_no: '', notlar: '', aktif: true };
  modal({
    title: c ? 'Cariyi düzenle' : 'Yeni cari',
    body: `
      <div class="field"><label>Ünvan / ad soyad</label><input class="input" id="c-un" value="${esc(d.unvan)}"></div>
      <div class="field"><label>Tip</label><div class="seg" id="c-tip"><button type="button" data-v="Toptan">Toptan</button><button type="button" data-v="Perakende">Perakende</button><button type="button" data-v="Tedarikçi">Tedarikçi</button></div>
        <div class="hint">Perakende: her satışta aynı tutarda tahsilat otomatik girilir, bakiye sıfır kalır. Tedarikçi: mal aldığınız firma; alışlar borç olarak işlenir, eksi bakiye = sizin borcunuz.</div></div>
      <div class="grid2"><div class="field"><label>Yetkili</label><input class="input" id="c-yet" value="${esc(d.yetkili || '')}"></div>
        <div class="field"><label>Telefon</label><input class="input" id="c-tel" type="tel" value="${esc(d.telefon || '')}"></div></div>
      <div class="grid2"><div class="field"><label>Şehir</label><input class="input" id="c-seh" value="${esc(d.sehir || '')}"></div>
        <div class="field"><label>E-posta</label><input class="input" id="c-ep" type="email" value="${esc(d.eposta || '')}"></div></div>
      <div class="field"><label>Adres</label><input class="input" id="c-adr" value="${esc(d.adres || '')}"></div>
      <div class="grid2"><div class="field"><label>Vergi no / TCKN</label><input class="input" id="c-vn" value="${esc(d.vergi_no || '')}"></div>
        <div class="field"><label>Risk limiti (₺)</label><input class="input" id="c-risk" inputmode="decimal" placeholder="Limit yok" value="${d.risk_limiti !== null && d.risk_limiti !== undefined && d.risk_limiti !== '' ? fmtN(d.risk_limiti) : ''}">
          <div class="hint">Açık borç (bakiye + sevk bekleyen siparişler) bunu aşarsa uyarı verilir</div></div></div>
      ${notAlan('c-not', 'cariler', c?.id)}
      ${c ? `<label class="check"><input type="checkbox" id="c-akt" ${d.aktif ? 'checked' : ''}> Aktif</label>` : ''}`,
    foot: `${c && isAdmin() ? `<button class="btn red" id="c-sil" style="margin-right:auto">${icon('trash')} Sil</button>` : ''}<button class="btn" data-close>Vazgeç</button><button class="btn primary" id="c-ok">Kaydet</button>`,
    onMount: (m) => {
      let tip = d.tip;
      if ($('#c-sil', m.el)) $('#c-sil', m.el).onclick = (e) => cariSil(c, m).catch(fail);
      const st = () => $$('#c-tip button', m.el).forEach((b) => b.classList.toggle('on', b.dataset.v === tip));
      st(); $('#c-tip', m.el).onclick = (e) => { const b = e.target.closest('button'); if (b) { tip = b.dataset.v; st(); } };
      $('#c-ok', m.el).onclick = async (e) => {
        const v = (s) => $(s, m.el).value.trim() || null;
        const row = { unvan: $('#c-un', m.el).value.trim(), tip, yetkili: v('#c-yet'), telefon: v('#c-tel'), sehir: v('#c-seh'), eposta: v('#c-ep'), adres: v('#c-adr'), vergi_no: v('#c-vn') };
        const rk = $('#c-risk', m.el).value.trim(); row.risk_limiti = rk ? parseNum(rk) : null;
        if (row.risk_limiti !== null && !(row.risk_limiti >= 0)) return toast('Risk limitini kontrol edin', 'err');
        if (c) row.aktif = $('#c-akt', m.el).checked;
        if (!row.unvan) return toast('Ünvan girin', 'err');
        try {
          const [saved] = await busy(e.currentTarget, async () => { const r = await (c ? api.update('cariler', `id=eq.${c.id}`, row) : api.insert('cariler', [row])); await notKaydet('cariler', r[0]?.id, $('#c-not', m.el).value).catch(() => toast('Not kaydedilemedi', 'err')); return r; });
          m.close(); cache.dirty('cariler'); toast(c ? 'Cari güncellendi' : `Cari eklendi: ${saved.kod}`, 'ok');
          onSaved ? onSaved(saved) : render();
        } catch (err) { fail(err); }
      };
    }
  });
}

/* Cari silme (yonetici): hareketi / siparisi olmayan cari silinir; olan cari silinmez, pasif yapilabilir
   (gecmis kayitlar ve bakiyeler bozulmasin diye) */
async function cariSil(c, m) {
  const say = async (t, q = '') => (await api.get(t, `select=id&cari_id=eq.${c.id}${q}&limit=1`).catch(() => [])).length;
  const [sip, har, nak, plan] = await Promise.all([say('siparisler'), say('cari_hareketler'), say('nakit_girisleri'), say('odeme_plani')]);
  if (sip || har) {
    const neler = [sip && 'siparişleri', har && 'cari hareketleri'].filter(Boolean).join(' ve ');
    if (!await confirmBox('Bu cari silinemez', `<b>${esc(c.unvan)}</b> carisinin ${neler} var; silinirse geçmiş kayıtlar ve raporlar bozulur.<br><br>Bunun yerine <b>pasif</b> yapabilirsiniz: listelerde ve cari seçiminde görünmez, geçmiş kayıtları korunur.${c.aktif === false ? '<br><br>Cari zaten pasif.' : ''}`, c.aktif === false ? 'Tamam' : 'Pasif yap')) return;
    if (c.aktif === false) return;
    await api.update('cariler', `id=eq.${c.id}`, { aktif: false });
    m.close(); cache.dirty('cariler'); toast(`${c.unvan} pasif yapıldı`, 'ok'); go('#/cariler'); return;
  }
  if (!await confirmBox('Cari silinsin mi?', `<b>${esc(c.unvan)}</b> kalıcı olarak silinecek. Siparişi ve hareketi olmadığı için hiçbir kayıt bozulmaz.${nak || plan ? '<br><br>Bu cariye bağlı çek / ödeme planı kayıtları silinmez, sadece cari bağlantısı kalkar.' : ''}`, 'Sil', true)) return;
  await api.del('cariler', `id=eq.${c.id}`);
  m.close(); cache.dirty('cariler'); toast('Cari silindi', 'ok'); go('#/cariler');
}

/* Ortak: cari secimi gerektiren formlar icin */
function cariSecField(c) {
  return c ? `<div class="field"><label>Cari</label><input class="input" value="${esc(c.unvan)}" readonly style="background:var(--surface-2)"></div>`
    : `<div class="field picker"><label>Cari</label><input class="input" id="x-cari" placeholder="Cari ara…" autocomplete="off"><div class="hint" id="x-ci"></div></div>`;
}
async function bindCariSec(m, c, onSel) {
  if (c) return;
  const cariler = await cache.cariler();
  picker($('#x-cari', m.el), { items: () => cariler.filter((x) => x.aktif), label: (x) => x.unvan, sub: (x) => `${esc(x.kod)} · R ${fmtTL(x.bakiye_r)} · GR ${fmtTL(x.bakiye_gr)}`,
    onPick: (x) => { $('#x-cari', m.el).value = x.unvan; $('#x-ci', m.el).innerHTML = `Bakiye: R <b>${fmtTL(x.bakiye_r)}</b> · GR <b>${fmtTL(x.bakiye_gr)}</b>`; onSel(x); } });
}

/* Tahsilat cek / senet ile alininca: Cek & Platform portfoyune de eklenir */
const cekHtml = (id) => `<div id="${id}" style="display:none;border:1px solid var(--line);border-radius:12px;padding:10px 12px;margin-bottom:12px">
  <div class="small muted" style="margin-bottom:8px">Çek / senet bilgileri — <b>Ödemeler</b> bölümündeki çek portföyüne eklenir</div>
  <div class="grid2"><div class="field"><label>Vade</label><input class="input" type="date" data-c="vade"></div><div class="field"><label>Çek / senet no</label><input class="input" data-c="no"></div></div>
  <div class="grid2"><div class="field" style="margin-bottom:0"><label>Banka</label><input class="input" data-c="banka"></div><div class="field" style="margin-bottom:0"><label>Keşideci</label><input class="input" data-c="kes" placeholder="Boşsa cari adı"></div></div></div>`;
function cekBind(root, selId, boxId) {
  const sel = $(`#${selId}`, root), box = $(`#${boxId}`, root);
  const vis = () => { box.style.display = ['Çek', 'Senet'].includes(sel.value) ? '' : 'none'; };
  sel.addEventListener('change', vis); vis();
  return {
    aktif: () => ['Çek', 'Senet'].includes(sel.value),
    check() { if (!this.aktif()) return true; if (!$('[data-c="vade"]', box).value) { toast('Çekin vadesini girin', 'err'); $('[data-c="vade"]', box).focus(); return false; } return true; },
    async kaydet({ cari_id, unvan, tarih, tutar, pb, kur, tip, hareketId, aciklama }) {
      if (!this.aktif()) return;
      const v = (k) => $(`[data-c="${k}"]`, box).value.trim() || null;
      await api.insert('nakit_girisleri', [{ tur: sel.value, kaynak: v('banka'), belge_no: v('no'), cari_id, kesideci: v('kes') || unvan || null, alis_tarihi: tarih, vade: v('vade'), tutar, para_birimi: pb, kur: pb === 'TRY' ? null : kur, fatura_tipi: tip, cari_hareket_id: hareketId || null, aciklama: aciklama || null }]);
    },
    belge: () => [sel.value, $('[data-c="no"]', box).value.trim()].filter(Boolean).join(' ')
  };
}

/* ---------- Kopruler: kasa hareketi ve musteri taksidi eslestirme ---------- */
const KASA_SON = 'ssc_kasa_son';
function kasaSecHtml(id, etiket) { return `<div class="field" id="${id}-f"><label>${etiket}</label><select class="input" id="${id}"><option value="">Kasaya işleme</option></select><div class="hint">Seçilen kasanın bakiyesi kendiliğinden ${'değişir'}; geri alınınca düzelir.</div></div>`; }
async function kasaSecBind(root, id, yon) {
  const ks = await api.get('kasa', 'select=*&order=sira.asc,id.asc').catch(() => []);
  const sel = $(`#${id}`, root); if (!sel) return { kasa: () => null, hatirla() {}, goster() {} };
  let son = null; try { son = JSON.parse(localStorage.getItem(KASA_SON) || '{}')[yon]; } catch {}
  sel.innerHTML = '<option value="">Kasaya işleme</option>' + ks.map((k) => `<option value="${k.id}" ${String(k.id) === String(son) ? 'selected' : ''}>${esc(k.ad)} · ${fmtPB(k.tutar, k.para_birimi)}</option>`).join('');
  return {
    kasa: () => ks.find((k) => String(k.id) === sel.value) || null,
    hatirla: () => { try { const o = JSON.parse(localStorage.getItem(KASA_SON) || '{}'); o[yon] = sel.value; localStorage.setItem(KASA_SON, JSON.stringify(o)); } catch {} },
    goster: (v) => { const f = $(`#${id}-f`, root); if (f) f.style.display = v ? '' : 'none'; }
  };
}
// isaret: +1 kasaya giris, -1 kasadan cikis. tutar kasanin para biriminde yazilir.
async function kasaIsle(kasa, { tl, pb = 'TRY', tutar = null, tarih, aciklama, kaynak, isaret }) {
  if (!kasa) return null;
  let t = kasa.para_birimi === pb && tutar !== null ? num(tutar) : kasa.para_birimi === 'TRY' ? num(tl) : num(tl) / (num(kasa.kur) || guncelKur(kasa.para_birimi) || 1);
  t = Math.round(t * 100) / 100 * isaret; if (!t) return null;
  const [h] = await api.insert('kasa_hareketleri', [{ kasa_id: kasa.id, tarih: tarih || today(), tutar: t, aciklama: aciklama || null, kaynak: kaynak || null }]);
  return h?.id || null;
}
// Musterinin acik taksitleri: tahsilat vade sirasiyla isaretlilere sayilir; kismi ise taksit bolunur
function taksitHtml(id) { return `<div id="${id}" class="dahil-sec" style="display:none;margin-bottom:12px"></div>`; }
function taksitBind(root, id, getCari, getTL) {
  const box = $(`#${id}`, root); let liste = [], secili = new Set();
  const ciz = () => {
    if (!box) return; if (!liste.length) { box.style.display = 'none'; box.innerHTML = ''; return; }
    box.style.display = '';
    let kalan = getTL() || 0;
    const dag = liste.map((p) => { const a = secili.has(p.id) ? Math.max(0, Math.min(kalan, num(p.tutar_hesap))) : 0; kalan -= a; return { p, a }; });
    box.innerHTML = `<div class="tiny" style="margin-bottom:6px"><b>Hangi ödeme planından düşülsün?</b> · Seçtiklerine vade sırasıyla sayılır, yetmeyen kısım açık kalır. Hiçbirini seçmezsen tahsilat sadece cari bakiyeden düşer.</div>`
      + dag.map(({ p, a }) => `<label class="check" style="margin:0 0 4px"><input type="checkbox" class="tk-c" value="${p.id}" ${secili.has(p.id) ? 'checked' : ''}> ${p.fis_no ? `Fiş ${p.fis_no} · ` : ''}${esc(p.aciklama || 'Taksit')} · vade ${p.vade ? fmtD(p.vade) : '—'} · <b>${fmtTL(p.tutar_hesap)}</b>${a > 0 ? ` <span class="badge b-green">${a >= num(p.tutar_hesap) - 0.01 ? 'kapanır' : fmtTL(a) + ' sayılır'}</span>` : ''}</label>`).join('')
      + (!secili.size ? `<div class="tiny muted">Hiçbir ödeme planı seçilmedi.</div>` : '') + (kalan > 0.01 && secili.size ? `<div class="tiny">${fmtTL(kalan)} hiçbir taksite sayılmadan cari bakiyeden düşer.</div>` : '');
    $$('.tk-c', box).forEach((cb) => { cb.onchange = () => { if (cb.checked) secili.add(+cb.value); else secili.delete(+cb.value); ciz(); }; });
  };
  return {
    ciz,
    async yukle() { const c = getCari(); liste = c ? await api.get('v_odeme_takvimi', `select=*&yon=eq.Tahsilat&kategori=eq.${encodeURIComponent('Müşteri')}&odendi=is.false&cari_id=eq.${c.id}&order=vade.asc.nullslast,id.asc`).catch(() => []) : []; secili = new Set(); ciz(); },
    async uygula(hareketId, tarih, sekli) {
      let kalan = getTL() || 0;
      for (const p of liste) { if (!secili.has(p.id) || kalan <= 0.01) continue; const a = Math.min(kalan, num(p.tutar_hesap)); await api.rpc('taksit_tahsil', { p_plan_id: p.id, p_tutar: Math.round(a * 100) / 100, p_hareket_id: hareketId, p_tarih: tarih, p_sekli: sekli }); kalan -= a; }
    }
  };
}

/* Dovizli (ornegin dolarla hazirlanmis) ithalat siparisleri: borc dovizle izlenir. Tahsilat o gunun kuruyla dovize
   cevrilip siparisin doviz borcundan duser; siparis kuru ile odeme kuru arasindaki fark sunucuda "kur farki" olarak cariye yazilir. */
const dovizSipGetir = (cariId) => api.get('v_siparisler', `select=id,fis_no,tarih,durum,para_birimi,kur,fatura_tipi,genel_toplam,doviz_toplam,doviz_tahsil,doviz_kalan,tahsil_tl,hesap_kalan,cin_no,cin_kod&cari_id=eq.${cariId}&cin_siparis_id=not.is.null&durum=neq.${encodeURIComponent('İptal')}&order=tarih.asc`).catch(() => []);
// ithalat siparisinin kalan borcu: dovizliyse doviz cinsinden, TL ise siparisin kendi hareketlerinin neti.
// Sevk edilene kadar ayri hesapta; sevk edilince normal cariye aktarilir ve kalan "ithalattan kalan" olarak ayrica gosterilir.
const ithDvz = (x) => x.para_birimi && x.para_birimi !== 'TRY' && num(x.kur) > 0;
const ithKalan = (x) => (x.durum === 'İptal' ? 0 : ithDvz(x) ? num(x.doviz_kalan) : num(x.hesap_kalan ?? (num(x.genel_toplam) - num(x.tahsil_tl))));
function dovizBorcKart(ls) {
  const acik = ls.filter((x) => ithKalan(x) > 0.005); if (!acik.length) return '';
  return `<div class="card" id="cd-dvz" style="border-left:4px solid var(--accent)"><div style="font-weight:800;margin-bottom:2px">İthalat siparişleri hesabı</div>
    <div class="tiny" style="margin-bottom:6px">Sevk edilene kadar ithalat siparişinin borcu ve ona alınan tahsilatlar normal cari bakiyesine girmez; burada ayrı izlenir. Sevk edilince tahsilatlar ayrı satırlar hâlinde normal cariye aktarılır, kalan tutar bakiyede “ithalattan kalan” olarak görünür.</div>
    ${acik.map((x) => { if (!ithDvz(x)) return `<div class="row" style="cursor:pointer;padding:6px 0" data-go="#/siparis/${x.id}"><div class="main-col"><div class="t">Fiş ${x.fis_no} · ${esc(cinNo(x.cin_no, x.cin_kod))} ${x.durum === 'Sevk Edildi' ? '<span class="badge b-blue">Normal cariye aktarıldı</span>' : durumBadge(x.durum)}</div>
      <div class="st">Sipariş ${fmtTL(x.genel_toplam)} · tahsil edilen ${fmtTL(x.tahsil_tl)}</div></div>
      <div class="right"><div class="num" style="font-weight:800">${fmtTL(ithKalan(x))}</div></div></div>`;
      const gk = guncelKur(x.para_birimi); return `<div class="row" style="cursor:pointer;padding:6px 0" data-go="#/siparis/${x.id}"><div class="main-col"><div class="t">Fiş ${x.fis_no} · ${esc(cinNo(x.cin_no, x.cin_kod))} ${x.durum === 'Sevk Edildi' ? '<span class="badge b-blue">Normal cariye aktarıldı</span>' : durumBadge(x.durum)}</div>
      <div class="st">Sipariş ${fmtPB(x.doviz_toplam, x.para_birimi)} (kur ${fmtK(x.kur)}) · tahsil edilen ${fmtPB(x.doviz_tahsil, x.para_birimi)}</div></div>
      <div class="right"><div class="num" style="font-weight:800">${fmtPB(x.doviz_kalan, x.para_birimi)}</div>${gk ? `<div class="tiny">≈ ${fmtTL(num(x.doviz_kalan) * gk)} · kur ${fmtK(gk)}</div>` : ''}</div></div>`; }).join('')}
    <div class="tiny" style="margin-top:4px">Tahsilat girerken bu siparişi seçin: tutar siparişin hesabına yazılır${acik.some(ithDvz) ? ' (dövizli siparişte o günün kuruyla dövize çevrilip kalan borçtan düşer, kur farkı otomatik yazılır)' : ''}.</div></div>`;
}

/* Musteriye kartla odeme linki (PayTR Linkle Odeme). Musteri tutari kendisi yazar, odeme cariye otomatik tahsilat olarak duser. */
// Ayarlarda kendi alan adiniz (orn. odeme.gradde.com.tr) tanimliysa linkler onunla olusur; yoksa uygulamanin adresiyle
const odemeLinkUrl = (t) => {
  const ad = String(state.ayarlar?.odeme_link?.alan_adi || '').trim().replace(/^https?:\/\//i, '').replace(/\/.*$/, '');
  return ad ? `https://${ad}/odeme#${t}` : `${location.origin}${location.pathname.replace(/[^/]*$/, '')}odeme#${t}`;
};
const waTel = (t) => { let d = String(t || '').replace(/\D/g, ''); if (d.startsWith('0')) d = '90' + d.slice(1); else if (d.length === 10 && d.startsWith('5')) d = '90' + d; return d.length >= 11 ? d : ''; };
async function odemeLinkleri(c) {
  const linkler = await api.get('odeme_linkleri', `select=*&cari_id=eq.${c.id}&order=olusturma.desc`);
  const odemeler = linkler.length ? await api.get('odeme_link_odemeleri', `select=id,link_id,tutar,toplam,odeme_zamani,makbuz_no&link_id=in.(${linkler.map((l) => l.id).join(',')})&durum=eq.${encodeURIComponent('Ödendi')}&order=odeme_zamani.desc&limit=50`) : [];
  const firma = state.ayarlar?.firma_adi || '';
  const mesaj = (l) => `Merhaba,${firma ? ` ${firma}` : ''} cari hesabınıza kredi / banka kartıyla ödeme yapmak için bu linki kullanabilirsiniz:\n${odemeLinkUrl(l.token)}`;
  const tip0 = num(c.bakiye_gr) > num(c.bakiye_r) ? 'GR' : 'R';
  const linkSatir = (l) => {
    const od = odemeler.filter((o) => o.link_id === l.id), top = od.reduce((a, o) => a + num(o.tutar), 0);
    const tel = waTel(c.telefon);
    return `<div class="row" style="align-items:flex-start;gap:10px">
      <div class="main-col">
        ${l.ad ? `<div class="t" style="margin-bottom:4px"><b>${esc(l.ad)}</b></div>` : ''}
        <div class="t">${tipBadge(l.fatura_tipi)} ${l.max_taksit > 1 ? `<span class="badge b-blue">${l.max_taksit} taksite kadar</span>` : '<span class="badge">Tek çekim</span>'} <span class="badge ${l.komisyon === 'Müşteri' ? 'b-orange' : ''}">Komisyon ${l.komisyon === 'Müşteri' ? 'müşteriden' : 'bizden'}</span> ${l.aktif ? '<span class="badge b-green">Açık</span>' : '<span class="badge b-red">Kapalı</span>'}</div>
        <div class="st">${fmtD(l.olusturma)} oluşturuldu${l.bakiye_goster ? ' · bakiye görünür' : ' · bakiye gizli'}${od.length ? ` · <b>${od.length} ödeme, ${fmtTL(top)}</b>` : ' · henüz ödeme yok'}</div>
        ${l.aciklama ? `<div class="tiny">${esc(l.aciklama)}</div>` : ''}
      </div>
      <div class="btn-row" style="margin:0;justify-content:flex-end">
        ${l.aktif ? `<button class="btn sm" data-kp="${l.id}">Kopyala</button>
        ${tel ? `<a class="btn sm green" target="_blank" rel="noopener" href="https://wa.me/${tel}?text=${encodeURIComponent(mesaj(l))}">WhatsApp</a>` : ''}
        ${navigator.share ? `<button class="btn sm" data-pay="${l.id}">Paylaş</button>` : ''}` : ''}
        <button class="btn sm" data-ac="${l.id}">${l.aktif ? 'Kapat' : 'Aç'}</button>
        ${isAdmin() && !od.length ? `<button class="btn sm red" data-sil="${l.id}">Sil</button>` : ''}
      </div></div>`;
  };
  modal({
    title: `Kartla ödeme linki · ${c.unvan}`,
    wide: true,
    body: `<p class="small" style="margin:0 0 12px">Müşteri linke girer, <b>ödemek istediği tutarı kendisi yazar</b> ve PayTR güvenli ödeme sayfasında kartıyla öder. Ödeme başarılı olunca tutar bu carinin seçtiğiniz hesabına <b>tahsilat olarak otomatik düşer</b> ve makbuz oluşur (PayTR Tahsilatları’nda “eşleşmiş” görünür). Ödemeler PayTR 1. hesaba (487386) yatar.</p>
      <div class="card" style="margin:0 0 14px">
        <div class="section-title" style="margin-top:0">Yeni link</div>
        <div class="field"><label>Link adı <span class="tiny" style="font-weight:500">sadece siz görürsünüz</span></label><input class="input" id="ol-ad" maxlength="80" placeholder="örn. Kasım faturaları"></div>
        <div class="grid2">
          <div class="field"><label>Düşülecek hesap</label><div class="seg" id="ol-tip"><button type="button" data-v="R" class="${tip0 === 'R' ? 'on r' : ''}">R</button><button type="button" data-v="GR" class="${tip0 === 'GR' ? 'on gr' : ''}">GR</button></div>
            <div class="hint">R ${fmtTL(c.bakiye_r)} · GR ${fmtTL(c.bakiye_gr)}</div></div>
          <div class="field"><label>En fazla taksit</label><select class="input" id="ol-tk">${Array.from({ length: 12 }, (_, i) => i + 1).map((n) => `<option value="${n}" ${n === 3 ? 'selected' : ''}>${n === 1 ? 'Tek çekim' : `${n} taksite kadar`}</option>`).join('')}</select></div>
        </div>
        <div class="field"><label>Komisyonu kim öder?</label><div class="seg" id="ol-km"><button type="button" data-v="Firma" class="on">Biz öderiz</button><button type="button" data-v="Müşteri">Müşteri öder</button></div>
          <div class="hint" id="ol-kh"></div></div>
        <label class="check" style="margin:2px 0 10px"><input type="checkbox" id="ol-bk" checked> <span>Ödeme sayfasında seçilen hesabın bakiyesi görünsün</span></label>
        <div class="field"><label>Müşteriye not <span class="tiny" style="font-weight:500">isteğe bağlı, ödeme sayfasında görünür</span></label><textarea class="input" id="ol-ac" rows="2" placeholder="örn. Kasım ayı faturalarınız için"></textarea></div>
        <div class="btn-row" style="margin:0"><button class="btn primary" id="ol-yeni">${icon('cash')}Link oluştur</button>${isAdmin() ? '<button class="btn" id="ol-or">Komisyon oranları ve sayfa bilgileri</button>' : ''}</div>
      </div>
      <div class="section-title">Bu carinin linkleri</div>
      <div class="list" id="ol-lst">${linkler.length ? linkler.map(linkSatir).join('') : '<div class="empty">Henüz link yok</div>'}</div>
      ${odemeler.length ? `<div class="section-title">Linkle gelen ödemeler</div><div class="list">${odemeler.map((o) => `<div class="row"><div class="main-col"><div class="t">${fmtTL(o.tutar)}${num(o.toplam) > num(o.tutar) + 0.005 ? ` <span class="tiny">(karttan ${fmtTL(o.toplam)})</span>` : ''}</div><div class="st">${o.odeme_zamani ? new Date(o.odeme_zamani).toLocaleString('tr-TR', { dateStyle: 'short', timeStyle: 'short' }) : ''} · Makbuz #${o.makbuz_no ?? ''}</div></div></div>`).join('')}</div>` : ''}`,
    foot: '<button class="btn" data-close>Kapat</button>',
    onMount: (m) => {
      const seg = (id) => { const el = $(id, m.el); el.onclick = (e) => { const b = e.target.closest('button'); if (!b) return; $$('button', el).forEach((x) => x.classList.toggle('on', x === b)); if (id === '#ol-tip') $$('button', el).forEach((x) => { x.classList.toggle('r', x.classList.contains('on') && x.dataset.v === 'R'); x.classList.toggle('gr', x.classList.contains('on') && x.dataset.v === 'GR'); }); }; };
      seg('#ol-tip'); seg('#ol-km');
      const oranlar = () => state.ayarlar?.odeme_link?.oranlar || {};
      const kh = () => {
        const km = $('#ol-km button.on', m.el)?.dataset.v, n = +$('#ol-tk', m.el).value;
        const o = Array.from({ length: n }, (_, i) => i + 1).map((k) => `${k === 1 ? 'tek' : k}: %${fmtN(oranlar()[k] ?? '?')}`).join(' · ');
        $('#ol-kh', m.el).innerHTML = km === 'Müşteri'
          ? `Müşteri ödeme sayfasında taksit sayısını seçer, o seçeneğin komisyonu tutara eklenir; cariye müşterinin yazdığı tutar düşer, net tutar size kalır. Oranlar: ${o}`
          : 'Müşteri yazdığı tutarı öder, taksitler vade farksızdır; PayTR komisyonu sizden kesilir.';
      };
      $('#ol-km', m.el).addEventListener('click', () => setTimeout(kh)); $('#ol-tk', m.el).onchange = kh; kh();
      $('#ol-or', m.el)?.addEventListener('click', () => odemeLinkAyar(() => { m.close(); odemeLinkleri(c); }));
      const kopyala = async (l) => { try { await navigator.clipboard.writeText(odemeLinkUrl(l.token)); toast('Link kopyalandı', 'ok'); } catch { toast(odemeLinkUrl(l.token)); } };
      $('#ol-yeni', m.el).onclick = (e) => busy(e.currentTarget, async () => {
        const [l] = await api.insert('odeme_linkleri', {
          cari_id: c.id, fatura_tipi: $('#ol-tip button.on', m.el)?.dataset.v || 'R', max_taksit: +$('#ol-tk', m.el).value || 1, komisyon: $('#ol-km button.on', m.el)?.dataset.v || 'Firma',
          bakiye_goster: $('#ol-bk', m.el).checked, ad: $('#ol-ad', m.el).value.trim() || null, aciklama: $('#ol-ac', m.el).value.trim() || null
        });
        m.close(); await odemeLinkleri(c);
        await kopyala(l);
      }).catch(fail);
      $('#ol-lst', m.el).addEventListener('click', async (e) => {
        const b = e.target.closest('button'); if (!b) return;
        const l = linkler.find((x) => x.id === +(b.dataset.kp || b.dataset.pay || b.dataset.ac || b.dataset.sil)); if (!l) return;
        if (b.dataset.sil) {
          try {
            // musteri su an PayTR sayfasindaysa (link 2 saat gecerli) silinirse odemesi cariye dusmez
            const acik = await api.get('odeme_link_odemeleri', `select=id&link_id=eq.${l.id}&durum=eq.Bekliyor&olusturma=gte.${new Date(Date.now() - 2.2 * 3600e3).toISOString()}`);
            if (acik.length) { toast('Bu linkle son 2 saatte ödeme sayfası açılmış; müşteri ödüyor olabilir. Şimdilik “Kapat” deyin, 2 saat sonra silebilirsiniz.', 'err'); return; }
            if (!(await confirmBox('Link silinsin mi?', 'Link kalıcı olarak silinir ve müşteri bu linkle ödeme yapamaz.', 'Sil', true))) return;
            await api.del('odeme_linkleri', `id=eq.${l.id}`); toast('Link silindi', 'ok'); m.close(); odemeLinkleri(c);
          } catch (err) { fail(err); }
          return;
        }
        if (b.dataset.kp) return kopyala(l);
        if (b.dataset.pay) { try { await navigator.share({ title: 'Ödeme linki', text: mesaj(l) }); } catch (err) { if (err.name !== 'AbortError') kopyala(l); } return; }
        if (b.dataset.ac) {
          if (l.aktif && !(await confirmBox('Link kapatılsın mı?', 'Müşteri bu linkle artık ödeme yapamaz. Daha sonra tekrar açabilirsiniz.', 'Kapat', true))) return;
          try { await api.update('odeme_linkleri', `id=eq.${l.id}`, { aktif: !l.aktif }); m.close(); odemeLinkleri(c); } catch (err) { fail(err); }
        }
      });
    }
  });
}

/* Odeme linki ayarlari: musteriden alinacak komisyon oranlari (taksit basina) ve odeme sayfasinda gorunen iletisim bilgileri */
async function odemeLinkAyar(sonra) {
  const ay = await cache.ayarlar(true);
  const ol = ay.odeme_link || {}, or = ol.oranlar || {};
  modal({
    title: 'Ödeme linki ayarları',
    body: `<p class="small" style="margin:0 0 10px">“Komisyonu müşteri öder” seçilen linklerde, müşterinin seçtiği taksitin oranı tutara eklenir (tutar ÷ (1 − oran)), böylece PayTR kesintisinden sonra size cariye işlenen tutar kalır. Oranlar son 60 günün PayTR kesintilerinden alındı; PayTR panelinizdeki güncel oranlarla kontrol edin.</p>
      <div class="grid3">${Array.from({ length: 12 }, (_, i) => i + 1).map((k) => `<div class="field"><label>${k === 1 ? 'Tek çekim' : k + ' taksit'} %</label><input class="input" inputmode="decimal" data-or="${k}" value="${or[k] != null ? fmtN(or[k]) : ''}" placeholder="kapalı"></div>`).join('')}</div>
      <p class="tiny" style="margin:0 0 12px">Boş bırakılan taksit, “müşteri öder” linklerinde seçenek olarak gösterilmez.</p>
      <div class="section-title" style="margin-top:4px">Ödeme sayfasında görünen bilgiler</div>
      <div class="grid3"><div class="field"><label>Web sitesi</label><input class="input" id="oa-web" value="${esc(ol.web || '')}"></div>
        <div class="field"><label>Telefon</label><input class="input" id="oa-tel" inputmode="tel" value="${esc(ol.telefon || '')}"></div>
        <div class="field"><label>E-posta</label><input class="input" id="oa-ep" type="email" value="${esc(ol.eposta || '')}"></div></div>
      <div class="field"><label>Link alan adı <span class="tiny" style="font-weight:500">isteğe bağlı</span></label><input class="input" id="oa-ad" placeholder="odeme.gradde.com.tr" autocapitalize="off" value="${esc(ol.alan_adi || '')}">
        <div class="hint">Boşsa linkler ${esc(location.host)} adresiyle oluşur. Kendi alan adınızı yazmadan önce Netlify’da alan adını ekleyip DNS kaydını yapın, yoksa linkler açılmaz. Eski linkler iki adreste de çalışır.</div></div>`,
    foot: '<button class="btn" data-close>Vazgeç</button><button class="btn primary" id="oa-k">Kaydet</button>',
    onMount: (m) => {
      $('#oa-k', m.el).onclick = (e) => busy(e.currentTarget, async () => {
        const oranlar = {};
        for (const inp of $$('[data-or]', m.el)) {
          const v = inp.value.trim(); if (!v) continue;
          const n = parseNum(v); if (!(n >= 0 && n < 50)) throw new Error(`${inp.dataset.or === '1' ? 'Tek çekim' : inp.dataset.or + ' taksit'} oranı 0 ile 50 arasında olmalı`);
          oranlar[inp.dataset.or] = n;
        }
        await api.update('ayarlar', 'id=eq.1', { odeme_link: { ...ol, oranlar, web: $('#oa-web', m.el).value.trim(), telefon: $('#oa-tel', m.el).value.trim(), eposta: $('#oa-ep', m.el).value.trim(), alan_adi: $('#oa-ad', m.el).value.trim().replace(/^https?:\/\//i, '').replace(/\/.*$/, '').toLowerCase() } });
        await cache.ayarlar(true);
        toast('Kaydedildi', 'ok'); m.close(); sonra && sonra();
      }).catch(fail);
    }
  });
}

function tahsilat(c = null, siparisId = null) {
  let sel = c;
  modal({
    title: 'Tahsilat',
    body: `${cariSecField(c)}
      ${c ? `<p class="small muted" style="margin-top:-4px">Bakiye: R <b>${fmtTL(c.bakiye_r)}</b> · GR <b>${fmtTL(c.bakiye_gr)}</b></p>` : ''}
      <div class="field"><label>Hangi hesaba?</label><div class="seg" id="t-tip"><button type="button" data-v="R" class="r">R</button><button type="button" data-v="GR" class="gr">GR</button></div></div>
      <div id="t-ds"></div>
      ${dovizHtml('t-dv')}
      <div class="grid2"><div class="field"><label>Tutar (<span id="t-pbs">₺</span>)</label><input class="input" id="t-tut" inputmode="decimal"><div class="hint" id="t-tl"></div></div>
        <div class="field"><label>Tarih</label><input class="input" type="date" id="t-t" value="${today()}"></div></div>
      <div class="grid2"><div class="field"><label>Ödeme şekli</label><select class="input" id="t-os"><option>Nakit</option><option>Havale / EFT</option><option>Kredi kartı</option><option>Çek</option><option>Senet</option><option>Diğer</option></select></div>
        <div class="field"><label>Belge no</label><input class="input" id="t-bel"></div></div>
      ${cekHtml('t-cek')}
      ${kasaSecHtml('t-ks', 'Para hangi kasaya / hesaba girdi?')}
      ${taksitHtml('t-tk')}
      <div class="field"><label>Açıklama</label><input class="input" id="t-ac"></div>`,
    foot: `<button class="btn" data-close>Vazgeç</button><button class="btn orange" id="t-ok">${icon('cash')}Tahsilatı kaydet</button>`,
    onMount: async (m) => {
      let tip = c && num(c.bakiye_gr) > num(c.bakiye_r) ? 'GR' : 'R';
      const st = () => $$('#t-tip button', m.el).forEach((b) => b.classList.toggle('on', b.dataset.v === tip));
      st(); $('#t-tip', m.el).onclick = (e) => { const b = e.target.closest('button'); if (b) { tip = b.dataset.v; st(); } };
      const tdv = bindDoviz(m.el, 't-dv', () => tlGoster());
      const tlNow = () => { const d = tdv.get(); const t = parseNum($('#t-tut', m.el).value); return t > 0 ? t * (d.pb === 'TRY' ? 1 : num(d.kur) || 0) : 0; };
      // dovizli sipariste taksitler siparis kuruyla hesapli: odenen dovizin siparis kurundaki karsiligi kadar kapanir
      const tk = taksitBind(m.el, 't-tk', () => sel, () => { const h = dHesap(); return h && h.dv > 0 ? h.dv * num(h.o.kur) : tlNow(); });
      // dovizli ithalat siparisi secimi
      let dsip = [], dsel = null, dkur = 0;
      const dS = () => dsip.find((x) => x.id === dsel) || null;
      const dHesap = () => { const o = dS(); if (!o) return null; if (!ithDvz(o)) return { o, tr: true, dv: 0, k: 0, tl: tlNow() }; const d = tdv.get(); const t = parseNum($('#t-tut', m.el).value); if (!(t > 0)) return { o, dv: 0, k: 0 };
        const tl = t * (d.pb === 'TRY' ? 1 : num(d.kur) || 0); if (d.pb === o.para_birimi) return { o, dv: t, k: num(d.kur), tl };
        return { o, dv: dkur > 0 ? tl / dkur : 0, k: dkur, tl }; };
      const dInfo = () => {
        const yer = $('#t-dinfo', m.el); const o = dS(); if (!yer || !o) return; const h = dHesap();
        if (h.tr) { yer.innerHTML = h.tl > 0 ? `<b>${fmtTL(h.tl)}</b><div class="tiny">siparişin kalanı ${fmtTL(ithKalan(o) - h.tl)}</div>${h.tl > ithKalan(o) + 0.01 ? '<div class="tiny" style="color:var(--red)">Kalan borçtan fazla</div>' : ''}` : '<span class="muted">Tutar girin</span>'; return; }
        yer.innerHTML = h && h.dv > 0 ? `<b>${fmtPB(h.dv, o.para_birimi)}</b><div class="tiny">kalan ${fmtPB(num(o.doviz_kalan) - h.dv, o.para_birimi)}${h.k && Math.abs(h.k - num(o.kur)) > 0.00005 ? ` · kur farkı ${h.k > num(o.kur) ? '+' : '−'}${fmtTL(Math.abs(h.dv * (h.k - num(o.kur))))} cariye yazılır (sipariş kuru ${fmtK(o.kur)})` : ''}</div>${h.dv > num(o.doviz_kalan) + 0.01 ? '<div class="tiny" style="color:var(--red)">Kalan borçtan fazla</div>' : ''}` : '<span class="muted">Tutar girin</span>';
      };
      const dCiz = () => {
        const box = $('#t-ds', m.el); if (!box) return;
        if (!dsip.length) { box.innerHTML = ''; return; }
        const o = dS();
        box.innerHTML = `<div class="field"><label>İthalat siparişine mi tahsilat?</label>
          ${dsip.map((x) => `<label class="check" style="margin:0 0 4px"><input type="radio" name="t-dsr" value="${x.id}" ${x.id === dsel ? 'checked' : ''}> Fiş ${x.fis_no} · ${esc(cinNo(x.cin_no, x.cin_kod))} · kalan <b>${ithDvz(x) ? fmtPB(x.doviz_kalan, x.para_birimi) : fmtTL(ithKalan(x))}</b></label>`).join('')}
          <label class="check" style="margin:0"><input type="radio" name="t-dsr" value="" ${!dsel ? 'checked' : ''}> Hayır, normal cari bakiyeden düş</label>
          ${o && o.durum === 'Beklemede' ? '<div class="tiny" style="margin-top:4px">Bu tahsilat siparişin kendi hesabına yazılır; sipariş sevk edilene kadar normal cari bakiyesini etkilemez.</div>' : o ? '<div class="tiny" style="margin-top:4px">Sipariş sevk edildi: tahsilat normal cari bakiyesinden ve “ithalattan kalan” tutardan birlikte düşer.</div>' : ''}</div>
          ${o && !ithDvz(o) ? `<div class="field"><label>Siparişin borcundan düşülecek</label><div id="t-dinfo"></div></div>` : ''}
          ${o && ithDvz(o) ? `<div class="grid2"><div class="field"><label>${o.para_birimi} kuru (ödeme günü)</label><input class="input" id="t-dkur" inputmode="decimal" value="${dkur ? fmtK(dkur) : ''}"><div class="hint">TCMB güncel kuru; bankanın kuru farklıysa düzeltin</div></div>
            <div class="field"><label>Siparişin borcundan düşülecek</label><div id="t-dinfo" style="padding-top:8px"></div></div></div>` : ''}`;
        $$('input[name=t-dsr]', box).forEach((r) => (r.onchange = () => { dsel = r.value ? +r.value : null; const x = dS(); if (x) { tip = x.fatura_tipi || tip; st(); if (ithDvz(x) && !dkur) dkur = guncelKur(x.para_birimi) || 0; } dCiz(); }));
        const ki = $('#t-dkur', box); if (ki) ki.oninput = () => { dkur = parseNum(ki.value) || 0; dInfo(); };
        dInfo();
      };
      const dYukle = async () => {
        dsip = sel ? (await dovizSipGetir(sel.id)).filter((x) => ithKalan(x) > 0.005) : [];
        dsel = dsip.find((x) => x.id === siparisId)?.id || null; // siparisten gelinmediyse varsayilan normal cari
        const o = dS(); if (o && !ithDvz(o)) { tip = o.fatura_tipi || tip; st(); } else if (o) { dkur = guncelKur(o.para_birimi) || 0; tip = o.fatura_tipi || tip; st(); tcmbKurTaze(o.para_birimi).then((k) => { const ki = $('#t-dkur', m.el); if (k && dS() === o && ki && document.activeElement !== ki) { dkur = k; ki.value = fmtK(k); dInfo(); } }).catch(() => {}); }
        dCiz();
      };
      const tlGoster = () => { const d = tdv.get(); $('#t-pbs', m.el).textContent = PB[d.pb]; const t = parseNum($('#t-tut', m.el).value); $('#t-tl', m.el).innerHTML = d.pb !== 'TRY' && t > 0 && d.kur > 0 ? `= <b>${fmtTL(t * d.kur)}</b> cariye işlenir` : ''; tk.ciz(); dInfo(); };
      $('#t-tut', m.el).oninput = tlGoster;
      const cek = cekBind(m.el, 't-os', 't-cek');
      const ks = await kasaSecBind(m.el, 't-ks', 'giris');
      const ksGos = () => ks.goster(!cek.aktif()); $('#t-os', m.el).addEventListener('change', ksGos); ksGos();
      if (c) { tk.yukle(); dYukle(); }
      $('#t-ok', m.el).onclick = async (e) => {
        if (!sel) return toast('Cari seçin', 'err');
        const t = parseNum($('#t-tut', m.el).value);
        if (!(t > 0)) return toast('Tutar girin', 'err');
        const d = tdv.check(); if (!d) return;
        if (!cek.check()) return;
        const tl = Math.round(t * d.kur * 100) / 100;
        const tarih = $('#t-t', m.el).value || today();
        const dh = dHesap();
        if (dh && dh.tr) {
          if (dh.tl > ithKalan(dh.o) + 0.01) return toast(`Tahsilat siparişin kalan borcundan (${fmtTL(ithKalan(dh.o))}) fazla. Fazlasını ayrı tahsilat olarak girin.`, 'err');
        } else if (dh) {
          if (!(dh.k > 0)) return toast(`${dh.o.para_birimi} kurunu girin`, 'err');
          if (dh.dv > num(dh.o.doviz_kalan) + 0.01) return toast(`Tahsilat siparişin kalan borcundan (${fmtPB(dh.o.doviz_kalan, dh.o.para_birimi)}) fazla. Fazlasını ayrı tahsilat olarak girin.`, 'err');
        }
        const dvz = dh && dh.tr ? { para_birimi: d.pb, kur: d.kur, doviz_tutar: d.pb === 'TRY' ? null : t, siparis_id: dh.o.id } : dh ? { para_birimi: dh.o.para_birimi, kur: Math.round(dh.k * 10000) / 10000, doviz_tutar: Math.round(dh.dv * 100) / 100, siparis_id: dh.o.id } : { para_birimi: d.pb, kur: d.kur, doviz_tutar: d.pb === 'TRY' ? null : t };
        try {
          await busy(e.currentTarget, async () => {
            const [h] = await api.insert('cari_hareketler', [{ tarih, cari_id: sel.id, islem: 'Tahsilat', fatura_tipi: tip, alacak: tl, ...dvz, odeme_sekli: $('#t-os', m.el).value, belge_no: $('#t-bel', m.el).value || (cek.aktif() ? cek.belge() : null), aciklama: $('#t-ac', m.el).value || null }]);
            await cek.kaydet({ cari_id: sel.id, unvan: sel.unvan, tarih, tutar: t, pb: d.pb, kur: d.kur, tip, hareketId: h?.id, aciklama: $('#t-ac', m.el).value || null });
            if (h?.id && !cek.aktif() && ks.kasa()) { const kh = await kasaIsle(ks.kasa(), { tl, pb: d.pb, tutar: t, tarih, aciklama: `Tahsilat · ${sel.unvan}`, kaynak: 'tahsilat', isaret: 1 }); if (kh) await api.update('cari_hareketler', `id=eq.${h.id}`, { kasa_hareket_id: kh }); ks.hatirla(); }
            if (h?.id) await tk.uygula(h.id, tarih, $('#t-os', m.el).value);
          });
          m.close(); cache.dirty('cariler'); toast(`${sel.unvan}: ${d.pb !== 'TRY' ? fmtPB(t, d.pb) + ' = ' : ''}${fmtTL(tl)} tahsilat (${tip})${dh ? ` · Fiş ${dh.o.fis_no} borcundan ${dh.tr ? fmtTL(tl) : fmtPB(dvz.doviz_tutar, dh.o.para_birimi)} düşüldü` : ''}`, 'ok'); render();
        } catch (err) { fail(err); }
      };
      try { await bindCariSec(m, c, (x) => { sel = x; tip = num(x.bakiye_gr) > num(x.bakiye_r) ? 'GR' : 'R'; st(); tk.yukle(); dYukle(); }); } catch (e) { fail(e); }
    }
  });
}

function acilisBakiye(c = null) {
  let sel = c;
  modal({
    title: 'Borç / alacak kaydı',
    body: `${cariSecField(c)}
      <div class="field"><label>Kayıt türü</label><div class="seg" id="a-is" style="flex-wrap:wrap"><button type="button" data-v="Borç kaydı">Borç kaydı</button><button type="button" data-v="Alacak kaydı">Alacak kaydı</button><button type="button" data-v="Açılış">Açılış bakiyesi</button><button type="button" data-v="Düzeltme">Düzeltme</button></div><div class="hint" id="a-ish"></div></div>
      <div class="field"><label>Hesap</label><div class="seg" id="a-tip"><button type="button" data-v="R" class="r">R</button><button type="button" data-v="GR" class="gr">GR</button></div></div>
      <div class="field" id="a-yonf"><label>Yön</label><div class="seg" id="a-yon"><button type="button" data-v="borc">Müşteri bize borçlu</button><button type="button" data-v="alacak">Biz müşteriye borçluyuz</button></div></div>
      ${dovizHtml('ab-dv')}
      <div class="grid2"><div class="field"><label>Tutar (<span id="ab-pbs">₺</span>)</label><input class="input" id="a-tut" inputmode="decimal"><div class="hint" id="ab-tl"></div></div>
        <div class="field"><label>Tarih</label><input class="input" type="date" id="a-t" value="${today()}"></div></div>
      <div class="field"><label>Açıklama</label><input class="input" id="a-ac" placeholder="Örn. 29.10.2026 itibarıyla devreden bakiye"></div>
      <p class="tiny">R ve GR bakiyesi olan müşteri için iki ayrı kayıt girin.</p>`,
    foot: `<button class="btn" data-close>Vazgeç</button><button class="btn primary" id="a-ok">Kaydet</button>`,
    onMount: async (m) => {
      const v = { is: 'Borç kaydı', tip: 'R', yon: 'borc' };
      const IS_H = { 'Borç kaydı': 'Cariyi borçlandırır (bakiye bize borç yönünde artar).', 'Alacak kaydı': 'Cariyi alacaklandırır (bakiye bizim borcumuz yönünde artar).', 'Açılış': 'Devreden bakiye.', 'Düzeltme': 'Hata düzeltme kaydı.' };
      const isUi = () => { const sabit = ['Borç kaydı', 'Alacak kaydı'].includes(v.is); $('#a-yonf', m.el).classList.toggle('hidden', sabit); if (sabit) v.yon = v.is === 'Borç kaydı' ? 'borc' : 'alacak'; $('#a-ish', m.el).textContent = IS_H[v.is] || ''; };
      const seg = (id, k) => { const st = () => { $$(`#${id} button`, m.el).forEach((b) => b.classList.toggle('on', b.dataset.v === v[k])); isUi(); }; st(); $(`#${id}`, m.el).onclick = (e) => { const b = e.target.closest('button'); if (b) { v[k] = b.dataset.v; st(); } }; };
      seg('a-yon', 'yon'); seg('a-is', 'is'); seg('a-tip', 'tip');
      const adv2 = bindDoviz(m.el, 'ab-dv', () => tlG());
      const tlG = () => { const d = adv2.get(); $('#ab-pbs', m.el).textContent = PB[d.pb]; const t = parseNum($('#a-tut', m.el).value); $('#ab-tl', m.el).innerHTML = d.pb !== 'TRY' && t > 0 && d.kur > 0 ? `= <b>${fmtTL(t * d.kur)}</b> cariye işlenir` : ''; };
      $('#a-tut', m.el).oninput = tlG;
      $('#a-ok', m.el).onclick = async (e) => {
        if (!sel) return toast('Cari seçin', 'err');
        const t0 = parseNum($('#a-tut', m.el).value);
        if (!(t0 > 0)) return toast('Tutar girin', 'err');
        const d = adv2.check(); if (!d) return;
        const t = Math.round(t0 * d.kur * 100) / 100;
        try {
          await busy(e.currentTarget, () => api.insert('cari_hareketler', [{ tarih: $('#a-t', m.el).value || today(), cari_id: sel.id, islem: v.is, fatura_tipi: v.tip, para_birimi: d.pb, kur: d.kur, doviz_tutar: d.pb === 'TRY' ? null : t0,
            borc: v.yon === 'borc' ? t : 0, alacak: v.yon === 'alacak' ? t : 0, aciklama: $('#a-ac', m.el).value || (v.is === 'Açılış' ? 'Açılış bakiyesi' : null) }]));
          m.close(); cache.dirty('cariler'); toast('Kaydedildi', 'ok'); render();
        } catch (err) { fail(err); }
      };
      try { await bindCariSec(m, c, (x) => { sel = x; }); } catch (e) { fail(e); }
    }
  });
}

/* urun detayindan cariye ozel fiyat atama / duzenleme (cari secilir, urun sabit) */
function urunCariFiyat(u, x = null, mevcut = []) {
  let sel = x ? { id: x.cari_id, unvan: x.cariler?.unvan } : null;
  modal({
    title: x ? 'Cari fiyatını düzenle' : 'Cariye fiyat ata',
    body: `<div class="field"><label>Ürün</label><input class="input" value="${esc(u.ad)}" readonly style="background:var(--surface-2)"><div class="hint">Liste fiyatı ${fmtTL(u.satis_fiyati)}</div></div>
      ${cariSecField(sel)}
      <div class="grid3"><div class="field"><label>Fiyat (KDV hariç)</label><input class="input" id="uf-fy" inputmode="decimal" value="${x ? fmtN(x.fiyat) : ''}"><div class="hint" id="uf-h"></div></div>
        <div class="field"><label>Para birimi</label><select class="input" id="uf-pb">${Object.keys(PB).map((k) => `<option value="${k}" ${k === (x?.para_birimi || 'TRY') ? 'selected' : ''}>${PB_AD[k]}</option>`).join('')}</select></div>
        <div class="field"><label>Tarih</label><input class="input" type="date" id="uf-t" value="${today()}"></div></div>
      <div class="field"><label>Ödeme koşulu / not</label><input class="input" id="uf-k" value="${esc(x?.odeme_kosulu || '')}" placeholder="Örn. 90 gün çek, nakliye hariç"></div>`,
    foot: `<button class="btn" data-close>Vazgeç</button><button class="btn primary" id="uf-ok">Kaydet</button>`,
    onMount: async (m) => {
      const fh = () => { const f = parseNum($('#uf-fy', m.el).value); $('#uf-h', m.el).innerHTML = $('#uf-pb', m.el).value === 'TRY' && f > 0 && num(u.satis_fiyati) > 0 ? `listeye göre ${fmtN(Math.round((f / num(u.satis_fiyati) - 1) * 1000) / 10)}%` : ''; };
      $('#uf-fy', m.el).oninput = fh; $('#uf-pb', m.el).onchange = fh; fh();
      $('#uf-ok', m.el).onclick = async (e) => {
        if (!sel) return toast('Cari seçin', 'err');
        const fy = parseNum($('#uf-fy', m.el).value);
        if (isNaN(fy) || fy < 0) return toast('Fiyat girin', 'err');
        try {
          await busy(e.currentTarget, () => api.insert('musteri_fiyatlari', [{ cari_id: sel.id, urun_id: u.id, fiyat: fy, para_birimi: $('#uf-pb', m.el).value, tarih: $('#uf-t', m.el).value || today(), odeme_kosulu: $('#uf-k', m.el).value || null }], { upsert: true, onConflict: 'cari_id,urun_id' }));
          m.close(); toast('Fiyat kaydedildi', 'ok'); render();
        } catch (err) { fail(err); }
      };
      // secilen carinin bu urunde zaten ozel fiyati varsa alanlar onunla dolar (kaydedince guncellenir)
      try { await bindCariSec(m, sel, (c) => { sel = c; const v = mevcut.find((y) => y.cari_id === c.id);
        if (v) { $('#uf-fy', m.el).value = fmtN(v.fiyat); $('#uf-pb', m.el).value = v.para_birimi || 'TRY'; $('#uf-k', m.el).value = v.odeme_kosulu || ''; $('#x-ci', m.el).innerHTML += ` · <b>bu cariye zaten ${fmtPB(v.fiyat, v.para_birimi)} tanımlı</b>, kaydedince güncellenir`; }
        fh(); }); } catch (err) { fail(err); }
    }
  });
}

async function musteriFiyat(c, x = null) {
  let urunler; try { urunler = await cache.urunler(); } catch (e) { return fail(e); }
  let sel = x ? urunler.find((u) => u.id === x.urun_id) : null;
  modal({
    title: x ? 'Müşteri fiyatını düzenle' : 'Müşteri fiyatı ekle',
    body: `<div class="field picker"><label>Ürün</label><input class="input" id="f-u" autocomplete="off" placeholder="Ürün ara…" value="${esc(sel?.ad || '')}" ${x ? 'readonly' : ''}></div>
      <div class="grid3"><div class="field"><label>Fiyat (KDV hariç)</label><input class="input" id="f-fy" inputmode="decimal" value="${x ? fmtN(x.fiyat) : ''}"></div>
        <div class="field"><label>Para birimi</label><select class="input" id="f-pb">${Object.keys(PB).map((k) => `<option value="${k}" ${k === (x?.para_birimi || 'TRY') ? 'selected' : ''}>${PB_AD[k]}</option>`).join('')}</select></div>
        <div class="field"><label>Tarih</label><input class="input" type="date" id="f-t" value="${today()}"></div></div>
      <div class="field"><label>Ödeme koşulu / not</label><input class="input" id="f-k" value="${esc(x?.odeme_kosulu || '')}" placeholder="Örn. 90 gün çek, nakliye hariç"></div>`,
    foot: `<button class="btn" data-close>Vazgeç</button><button class="btn primary" id="f-ok">Kaydet</button>`,
    onMount: (m) => {
      if (!x) picker($('#f-u', m.el), { items: () => urunler.filter((u) => u.aktif), label: (u) => u.ad, sub: (u) => `${esc(u.kod)} · liste ${fmtTL(u.satis_fiyati)}`, onPick: (u) => { sel = u; $('#f-u', m.el).value = u.ad; $('#f-fy', m.el).focus(); } });
      $('#f-ok', m.el).onclick = async (e) => {
        if (!sel) return toast('Ürün seçin', 'err');
        const fy = parseNum($('#f-fy', m.el).value);
        if (isNaN(fy) || fy < 0) return toast('Fiyat girin', 'err');
        try {
          await busy(e.currentTarget, () => api.insert('musteri_fiyatlari', [{ cari_id: c.id, urun_id: sel.id, fiyat: fy, para_birimi: $('#f-pb', m.el).value, tarih: $('#f-t', m.el).value || today(), odeme_kosulu: $('#f-k', m.el).value || null }], { upsert: true, onConflict: 'cari_id,urun_id' }));
          m.close(); toast('Fiyat kaydedildi', 'ok'); render();
        } catch (err) { fail(err); }
      };
    }
  });
}

/* ------------------------------------------------------------------ */
/* RAPORLAR                                                            */
/* ------------------------------------------------------------------ */
const RAPORLAR = [
  ['grafik', 'Grafikler', 'Müşteri, platform, ürün, gider… istediğiniz veriyi ay ay grafikle karşılaştırın'],
  ['kar', 'Kâr', 'Ürün bazında satış, maliyet (FIFO/LIFO) ve brüt kâr'],
  ['platform', 'Platform kârlılığı', 'Hepsiburada, Trendyol, Koçtaş ve doğrudan satışın karşılaştırması'],
  ['satis', 'Satış analizi', 'Aylık satış, en çok satan ürünler, müşteriler, şehirler'],
  ['alacak', 'Alacak yaşlandırma', 'Kimden ne kadar alacak var, ne kadar süredir bekliyor'],
  ['stok', 'Stok ve sipariş önerisi', 'Stok değeri, satış hızı, stok kaç gün yeter, ne zaman sipariş verilmeli'],
  ['tahsilat', 'Tahsilatlar', 'Aylık tahsilatlar, ödeme şekline ve kaynağa göre'],
  ['nakit', 'Nakit akışı tahmini', 'Önümüzdeki 12 hafta kasaya ne girecek, ne çıkacak'],
  ['sermaye', 'Sermaye', 'Depodaki stok (maliyetle) + yoldaki ithalata ödenen + müşteri alacakları + kasa']
];
const yuzde = (a, b) => (b ? fmtN(Math.round((a / b) * 1000) / 10) + '%' : '–');
function tarihAraligiHtml(ui) {
  return `<div class="grid3">
      <div class="field"><label>Başlangıç</label><input class="input" type="date" id="r-b" value="${ui.bas}"></div>
      <div class="field"><label>Bitiş</label><input class="input" type="date" id="r-e" value="${ui.bit}"></div>
      <div class="field" id="r-ek"></div>
    </div>
    <div class="chips" id="r-p" style="margin-bottom:0"><button class="chip" data-p="ay">Bu ay</button><button class="chip" data-p="gecen">Geçen ay</button><button class="chip" data-p="3ay">Son 3 ay</button><button class="chip" data-p="yil">Bu yıl</button><button class="chip" data-p="hepsi">Tümü</button></div>`;
}
function tarihAraligiBagla(ui, run) {
  $('#r-b').onchange = (e) => { ui.bas = e.target.value; run(); };
  $('#r-e').onchange = (e) => { ui.bit = e.target.value; run(); };
  $('#r-p').onclick = (e) => {
    const b = e.target.closest('.chip'); if (!b) return;
    const d = new Date(); const y = d.getFullYear(), mo = d.getMonth();
    const iso = (dt) => { dt.setMinutes(dt.getMinutes() - dt.getTimezoneOffset()); return dt.toISOString().slice(0, 10); };
    if (b.dataset.p === 'ay') { ui.bas = monthStart(); ui.bit = today(); }
    if (b.dataset.p === 'gecen') { ui.bas = iso(new Date(y, mo - 1, 1)); ui.bit = iso(new Date(y, mo, 0)); }
    if (b.dataset.p === '3ay') { ui.bas = iso(new Date(y, mo - 2, 1)); ui.bit = today(); }
    if (b.dataset.p === 'yil') { ui.bas = `${y}-01-01`; ui.bit = today(); }
    if (b.dataset.p === 'hepsi') { ui.bas = ''; ui.bit = ''; }
    $('#r-b').value = ui.bas; $('#r-e').value = ui.bit; run();
  };
}
const aralikta = (t, ui) => !!t && (!ui.bas || t >= ui.bas) && (!ui.bit || t <= ui.bit);

async function viewRaporlar() {
  topbar('Raporlar', { back: !window.matchMedia('(min-width: 900px)').matches });
  await cache.ayarlar();
  const ui = state.ui.rapor ||= { bas: monthStart(), bit: today(), yontem: 'SIP', tur: 'kar' };
  ui.tur ||= 'kar';
  $('#view').innerHTML = `
    <div class="rapor-sec" id="r-tur">${RAPORLAR.map(([k, t, d]) => `<button class="rapor-k ${ui.tur === k ? 'on' : ''}" data-k="${k}"><b>${t}</b><span>${d}</span></button>`).join('')}</div>
    <div id="r-icerik"></div>`;
  const ciz = () => { const el = $('#r-icerik'); el.innerHTML = '<div class="loading"><div class="spinner"></div></div>'; ({ grafik: raporGrafik, kar: raporKar, platform: raporPlatform, satis: raporSatis, alacak: raporAlacak, stok: raporStok, tahsilat: raporTahsilat, nakit: raporNakit, sermaye: raporSermaye })[ui.tur](el, ui).catch((e) => { el.innerHTML = `<div class="card empty">${esc(e.message)}</div>`; }); };
  $('#r-tur').onclick = (e) => { const b = e.target.closest('.rapor-k'); if (!b) return; ui.tur = b.dataset.k; $$('#r-tur .rapor-k').forEach((x) => x.classList.toggle('on', x === b)); ciz(); };
  ciz();
}

/* ---- 1) Kar raporu ---- */
async function raporKar(el, ui) {
  el.innerHTML = `
    <div class="card"><h2>Kâr raporu</h2>${tarihAraligiHtml(ui)}</div>
    <div id="r-out"><div class="loading"><div class="spinner"></div></div></div>`;
  $('#r-ek').innerHTML = '<label>Maliyet yöntemi</label><div class="seg" id="r-y"><button type="button" data-v="SIP">Siparişe göre</button><button type="button" data-v="FIFO">FIFO</button><button type="button" data-v="LIFO">LIFO</button></div>';
  const segY = () => $$('#r-y button').forEach((b) => b.classList.toggle('on', b.dataset.v === ui.yontem));
  segY();
  const run = async () => {
    $('#r-out').innerHTML = '<div class="loading"><div class="spinner"></div>Hesaplanıyor…</div>';
    try {
      const rows = await api.rpc('kar_raporu', { p_baslangic: ui.bas || null, p_bitis: ui.bit || null, p_yontem: ui.yontem === 'SIP' ? null : ui.yontem });
      const S = (k, arr = rows) => arr.reduce((a, r) => a + num(r[k]), 0);
      const satis = S('satis_tutari'), mal = S('maliyet'), kar = S('kar'), eksik = S('maliyetsiz_miktar');
      const byU = {};
      rows.forEach((r) => { const o = byU[r.urun_ad] ||= { ad: r.urun_ad, id: r.urun_id, miktar: 0, satis: 0, maliyet: 0, kar: 0, eksik: 0 }; o.miktar += num(r.miktar); o.satis += num(r.satis_tutari); o.maliyet += num(r.maliyet); o.kar += num(r.kar); o.eksik += num(r.maliyetsiz_miktar); });
      const tipT = (t) => { const a = rows.filter((r) => r.fatura_tipi === t); return { s: S('satis_tutari', a), k: S('kar', a) }; };
      const R = tipT('R'), G = tipT('GR');
      $('#r-out').innerHTML = `
        <div class="kpis">
          <div class="kpi"><div class="l">Satış (KDV hariç)</div><div class="v num">${fmtTL(satis)}</div><div class="s">R ${fmtTL(R.s)} · GR ${fmtTL(G.s)}</div></div>
          <div class="kpi orange"><div class="l">Maliyet (${ui.yontem === 'SIP' ? 'siparişe göre' : ui.yontem})</div><div class="v num">${fmtTL(mal)}</div><div class="s">${rows.length} sevk satırı</div></div>
          <div class="kpi green"><div class="l">Brüt kâr</div><div class="v num">${fmtTL(kar)}</div><div class="s">R ${fmtTL(R.k)} · GR ${fmtTL(G.k)}</div></div>
          <div class="kpi purple"><div class="l">Kâr marjı</div><div class="v num">${satis ? fmtN(Math.round((kar / satis) * 1000) / 10) + '%' : '–'}</div><div class="s">kâr / satış</div></div>
        </div>
        ${eksik > 0 ? `<div class="card" style="border-left:4px solid var(--orange)"><b>${fmtN(eksik)} birim satışın maliyeti bilinmiyor.</b> <span class="muted">Bu satışların maliyeti 0 sayıldığı için kâr olduğundan yüksek görünür. Sebebi ya alış kaydının hiç girilmemiş olması (stoktan fazla satılmış) ya da alışta fiyat boş bırakılmış olmasıdır.</span>
          <div style="margin-top:8px;display:flex;flex-direction:column;gap:6px">${Object.values(byU).filter((o) => o.eksik > 0).map((o) => `<div><b>${esc(o.ad)}</b> <span class="muted">· ${fmtN(o.eksik)} birim</span> — <a href="#/alis/yeni?urun=${o.id}">Alış gir →</a> · <a href="#/urun/${o.id}">Hareketleri gör →</a></div>`).join('')}</div></div>` : ''}
        <div class="list"><div class="table-wrap"><table class="tbl stack"><thead><tr><th>Ürün</th><th class="r">Miktar</th><th class="r">Satış</th><th class="r">Maliyet</th><th class="r">Kâr</th><th class="r">Marj</th></tr></thead>
          <tbody>${Object.values(byU).sort((a, b) => b.satis - a.satis).map((o) => `<tr><td class="w"><a href="#/urun/${o.id}"><b>${esc(o.ad)}</b></a>${o.eksik ? ` <span class="tiny" style="color:var(--orange)">· ${fmtN(o.eksik)} birim maliyetsiz</span>` : ''}</td><td class="r" data-l="Miktar">${fmtN(o.miktar)}</td><td class="r" data-l="Satış">${fmtTL(o.satis)}</td><td class="r" data-l="Maliyet">${fmtTL(o.maliyet)}</td><td class="r" data-l="Kâr"><b>${fmtTL(o.kar)}</b></td><td class="r" data-l="Marj">${o.satis ? fmtN(Math.round((o.kar / o.satis) * 1000) / 10) + '%' : '–'}</td></tr>`).join('') || '<tr><td colspan="6" class="empty">Bu aralıkta sevk edilmiş satış yok</td></tr>'}</tbody>
          ${rows.length ? `<tfoot><tr><td class="w">Toplam</td><td></td><td class="r" data-l="Satış">${fmtTL(satis)}</td><td class="r" data-l="Maliyet">${fmtTL(mal)}</td><td class="r" data-l="Kâr">${fmtTL(kar)}</td><td class="r">${satis ? fmtN(Math.round((kar / satis) * 1000) / 10) + '%' : ''}</td></tr></tfoot>` : ''}
        </table></div></div>
        <p class="tiny" style="margin:0 4px 10px">Kâr, sevk tarihine göre ve sevk edilmiş satışlar üzerinden hesaplanır. Satış tutarları KDV hariçtir. İthalattan gelen malların maliyeti dolar maliyeti × sevk günündeki TCMB kuruyla hesaplanır. “Siparişe göre”: her satış kendi siparişinde seçilen FIFO/LIFO ile hesaplanır; FIFO veya LIFO seçerseniz tüm satışlar o yöntemle yeniden hesaplanır (karşılaştırma için).</p>
        <div id="r-bek"></div>`;
      karBekleyen($('#r-bek'));
    } catch (e) { $('#r-out').innerHTML = `<div class="card empty">${esc(e.message)}</div>`; }
  };
  tarihAraligiBagla(ui, run);
  $('#r-y').onclick = (e) => { const b = e.target.closest('button'); if (!b) return; ui.yontem = b.dataset.v; segY(); run(); };
  run();
}

/* Kar raporu eki: henuz sevk edilmemis siparislerin TAHMINI kari (siparis_maliyet: ithalata bagliysa ithalat maliyeti,
   degilse depodaki partiler / son alis maliyeti). Kar raporu sadece sevk edilenleri sayar; bunlar sevk edilince oraya girer.
   Tarih araligindan bagimsiz: su an bekleyen tum siparisler. Ithalati bekleyenler (mal yolda) ayri gosterilir. */
async function karBekleyen(el) {
  if (!el) return;
  el.innerHTML = '<div class="loading"><div class="spinner"></div>Sevk bekleyen siparişler hesaplanıyor…</div>';
  try {
    const sip = await api.get('v_siparisler', `select=id,fis_no,tarih,durum,fatura_tipi,cari_unvan,cin_siparis_id,cin_no,cin_kod,cin_durum,genel_toplam&durum=eq.Beklemede&order=tarih.asc,id.asc&limit=500`);
    const mal = await Promise.all(sip.map((s) => api.rpc('siparis_maliyet', { p_siparis_id: s.id }).catch(() => null)));
    if (!el.isConnected) return;
    const L = sip.map((s, i) => { const o = maliyetOzet(mal[i] || []); return { ...s, ...o, hata: !mal[i], yolda: yoldaMi(s) }; });
    const top = (a) => ({ n: a.length, sat: a.reduce((t, x) => t + x.sat, 0), mal: a.reduce((t, x) => t + x.mal, 0), kar: a.reduce((t, x) => t + x.kar, 0), eks: a.reduce((t, x) => t + x.eks, 0), brut: a.reduce((t, x) => t + num(x.genel_toplam), 0) });
    const I = L.filter((x) => x.yolda), D = L.filter((x) => !x.yolda), T = top(L), TI = top(I), TD = top(D);
    const marj = (k, s) => (s ? fmtN(Math.round((k / s) * 1000) / 10) + '%' : '–');
    const kr = (v) => `<b style="color:${v < 0 ? 'var(--red)' : 'var(--green)'}">${fmtTL(v)}</b>`;
    const tablo = (baslik, a, t, aciklama) => !a.length ? '' : rTablo(baslik, ['Sipariş', 'Satış (KDV hariç)', 'Tahmini maliyet', 'Tahmini kâr', 'Marj'],
      a.map((x) => [`<a href="#/siparis/${x.id}"><b>${esc(x.cari_unvan || '')}</b></a> <span class="tiny num">Fiş ${x.fis_no} · ${fmtD(x.tarih)}</span> ${tipBadge(x.fatura_tipi)}${x.cin_no ? ` <span class="badge b-blue">${cinNo(x.cin_no, x.cin_kod)}${x.yolda ? ' · yolda' : ''}</span>` : ''}${x.hata ? ' <span class="tiny" style="color:var(--orange)">· maliyet hesaplanamadı</span>' : x.eks > 0 ? ` <span class="tiny" style="color:var(--orange)">· ${fmtN(x.eks)} birim maliyetsiz</span>` : ''}`,
        fmtTL(x.sat), fmtTL(x.mal), kr(x.kar), marj(x.kar, x.sat)]),
      ['Toplam', fmtTL(t.sat), fmtTL(t.mal), kr(t.kar), marj(t.kar, t.sat)], aciklama);
    el.innerHTML = !L.length ? '<div class="card tiny">Sevk bekleyen sipariş yok.</div>' : `
      <div class="card" style="border-left:4px solid var(--orange);margin-top:6px"><h2 style="margin-bottom:4px">Sevk bekleyen siparişler · tahmini kâr</h2>
        <p class="tiny" style="margin:0">Yukarıdaki kâr raporuna henüz girmeyen, şu an bekleyen <b>${T.n}</b> sipariş (tarih aralığından bağımsız). Toplam <b>${fmtTL(T.brut)}</b> KDV dahil; ana sayfadaki “Bu ay satış” bunların bu ay girilenlerini de içerir. Sevk edilince kâr raporuna sevk tarihiyle gerçek maliyetten girer.</p></div>
      <div class="kpis">
        ${kpi('Bekleyen satış (KDV hariç)', fmtTL(T.sat), `${T.n} sipariş · KDV dahil ${fmtTL(T.brut)}`, '')}
        ${kpi('Tahmini kâr (tümü)', fmtTL(T.kar), `marj ${marj(T.kar, T.sat)}`, 'green')}
        ${kpi('İthalatı bekleyen · tahmini kâr', fmtTL(TI.kar), `${TI.n} sipariş · satış ${fmtTL(TI.sat)} · marj ${marj(TI.kar, TI.sat)}`, 'purple')}
        ${kpi('Depodan sevk bekleyen · tahmini kâr', fmtTL(TD.kar), `${TD.n} sipariş · satış ${fmtTL(TD.sat)} · marj ${marj(TD.kar, TD.sat)}`, 'orange')}
      </div>
      ${tablo('İthalatı bekleyen siparişler (mal yolda)', I, TI, 'Maliyet: bağlı ithalat siparişinin ürün başı maliyeti (fabrika + masraf payı). İthalat maliyeti henüz girilmemiş ürünlerde depodaki partiler ya da son alış maliyeti kullanılır.')}
      ${tablo('Depodan sevk bekleyen siparişler', D, TD, 'Maliyet: depodaki kalan partiler (siparişin FIFO/LIFO yöntemiyle), stok yetmezse son alış maliyeti.')}
      ${T.eks > 0 ? `<p class="tiny" style="margin:0 4px 10px;color:var(--orange)">${fmtN(T.eks)} birimin alış maliyeti bilinmediği için 0 sayıldı; tahmini kâr olduğundan yüksek görünür.</p>` : ''}`;
  } catch (e) { if (el.isConnected) el.innerHTML = `<div class="card empty">Sevk bekleyen siparişler alınamadı: ${esc(e.message)}</div>`; }
}

/* ---- ortak tablo ---- */
function rTablo(baslik, kolonlar, satirlar, alt = null, not = '') {
  return `${baslik ? `<div class="section-title">${baslik}</div>` : ''}<div class="list"><div class="table-wrap"><table class="tbl stack"><thead><tr>${kolonlar.map((k, i) => `<th class="${i ? 'r' : ''}">${k}</th>`).join('')}</tr></thead>
    <tbody>${satirlar.length ? satirlar.map((r) => `<tr>${r.map((h, i) => `<td class="${i ? 'r' : 'w'}" ${i ? `data-l="${esc(String(kolonlar[i]).replace(/<[^>]+>/g, ''))}"` : ''}>${h}</td>`).join('')}</tr>`).join('') : `<tr><td colspan="${kolonlar.length}" class="empty">Kayıt yok</td></tr>`}</tbody>
    ${alt ? `<tfoot><tr>${alt.map((h, i) => `<td class="${i ? 'r' : 'w'}">${h}</td>`).join('')}</tr></tfoot>` : ''}</table></div></div>${not ? `<p class="tiny" style="margin:0 4px 10px">${not}</p>` : ''}`;
}
const kpi = (l, v, sAlt = '', renk = '') => `<div class="kpi ${renk}"><div class="l">${l}</div><div class="v num">${v}</div><div class="s">${sAlt}</div></div>`;

/* ---- 2) Platform karliligi ---- */
async function raporPlatform(el, ui) {
  el.innerHTML = `<div class="card"><h2>Platform kârlılığı</h2>${tarihAraligiHtml(ui)}</div><div id="r-out"><div class="loading"><div class="spinner"></div></div></div>`;
  $('#r-ek').innerHTML = '';
  const kdv = num(state.ayarlar?.kdv_orani ?? 0.2) || 0.2;
  const run = async () => {
    $('#r-out').innerHTML = '<div class="loading"><div class="spinner"></div>Hesaplanıyor…</div>';
    const [rows, pls] = await Promise.all([
      api.rpc('kar_raporu', { p_baslangic: ui.bas || null, p_bitis: ui.bit || null, p_yontem: null }),
      api.get('platform_siparisler', 'select=siparis_id,platform,brut,komisyon,kargo_kesinti,kargo_tahmin&siparis_id=not.is.null&limit=20000')
    ]);
    const pm = {}; pls.forEach((p) => { pm[p.siparis_id] = p; });
    const sip = {};
    rows.forEach((r) => { const o = sip[r.siparis_id] ||= { id: r.siparis_id, satis: 0, maliyet: 0, adet: 0, urunler: {} }; o.satis += num(r.satis_tutari); o.maliyet += num(r.maliyet); o.adet += num(r.miktar); o.urunler[r.urun_ad] = (o.urunler[r.urun_ad] || 0) + num(r.miktar); });
    const K = {}; const KU = {};
    Object.values(sip).forEach((o) => {
      const p = pm[o.id]; const kanal = p ? p.platform : 'Doğrudan satış';
      const brut = p ? num(p.brut) : o.satis * (1 + kdv);
      const kom = p ? num(p.komisyon) : 0;
      const kargo = p ? (p.kargo_kesinti != null ? num(p.kargo_kesinti) : num(p.kargo_tahmin)) : 0;
      const netH = p ? (brut - kom - kargo) / (1 + kdv) : o.satis;
      const k = K[kanal] ||= { kanal, n: 0, adet: 0, brut: 0, kom: 0, kargo: 0, net: 0, mal: 0 };
      k.n++; k.adet += o.adet; k.brut += brut; k.kom += kom; k.kargo += kargo; k.net += netH; k.mal += o.maliyet;
      const pay = o.adet || 1;
      for (const [ad, m] of Object.entries(o.urunler)) { const u = KU[kanal + '|' + ad] ||= { kanal, ad, adet: 0, brut: 0, net: 0, mal: 0 }; const oran = m / pay; u.adet += m; u.brut += brut * oran; u.net += netH * oran; u.mal += o.maliyet * oran; }
    });
    const kl = Object.values(K).sort((a, b) => b.net - a.net);
    const T = kl.reduce((t, k) => ({ n: t.n + k.n, brut: t.brut + k.brut, kom: t.kom + k.kom, kargo: t.kargo + k.kargo, net: t.net + k.net, mal: t.mal + k.mal }), { n: 0, brut: 0, kom: 0, kargo: 0, net: 0, mal: 0 });
    $('#r-out').innerHTML = `
      <div class="kpis">
        ${kpi('Satış (KDV dahil)', fmtTL(T.brut), `${T.n} sipariş`)}
        ${kpi('Platform kesintileri', fmtTL(T.kom + T.kargo), `komisyon ${fmtTL(T.kom)} · kargo ${fmtTL(T.kargo)}`, 'orange')}
        ${kpi('Kâr', fmtTL(T.net - T.mal), `KDV hariç net ${fmtTL(T.net)} − maliyet ${fmtTL(T.mal)}`, 'green')}
        ${kpi('Kâr marjı', yuzde(T.net - T.mal, T.brut / (1 + kdv)), 'kâr / KDV hariç satış', 'purple')}
      </div>
      ${rTablo('Kanallara göre', ['Kanal', 'Sipariş', 'Satış (KDV dahil)', 'Komisyon', 'Kargo', 'Net (KDV hariç)', 'Maliyet', 'Kâr', 'Marj', 'Sipariş başı kâr'],
        kl.map((k) => [`<b>${k.kanal === 'Doğrudan satış' ? 'Doğrudan satış' : plBadge(k.kanal)}</b>`, fmtN(k.n), fmtTL(k.brut), fmtTL(k.kom), fmtTL(k.kargo), fmtTL(k.net), fmtTL(k.mal), `<b>${fmtTL(k.net - k.mal)}</b>`, yuzde(k.net - k.mal, k.brut / (1 + kdv)), fmtTL((k.net - k.mal) / (k.n || 1))]),
        ['Toplam', fmtN(T.n), fmtTL(T.brut), fmtTL(T.kom), fmtTL(T.kargo), fmtTL(T.net), fmtTL(T.mal), `<b>${fmtTL(T.net - T.mal)}</b>`, yuzde(T.net - T.mal, T.brut / (1 + kdv)), ''])}
      ${rTablo('Ürün ve kanala göre (adet başı)', ['Ürün · kanal', 'Adet', 'Ort. satış fiyatı', 'Ort. kalan (KDV hariç)', 'Ort. maliyet', 'Adet başı kâr', 'Toplam kâr'],
        Object.values(KU).sort((a, b) => a.ad.localeCompare(b.ad, 'tr') || (b.net - b.mal) - (a.net - a.mal)).map((u) => [`<b>${esc(u.ad)}</b> <span class="tiny">· ${esc(u.kanal)}</span>`, fmtN(u.adet), fmtTL(u.brut / u.adet), fmtTL(u.net / u.adet), fmtTL(u.mal / u.adet), `<b>${fmtTL((u.net - u.mal) / u.adet)}</b>`, fmtTL(u.net - u.mal)]),
        null, `Sevk edilmiş siparişler, sevk tarihine göre. Platform siparişlerinde satış, platformdaki satış fiyatıdır (elle girilen siparişlerde de); komisyon ve kargo platformdan gelen rakamlardır, kargo kesinleşmemişse geçmiş siparişlerden tahmindir. Doğrudan satışta tutar programdaki sipariş tutarıdır, kargo ve kesinti düşülmez. Maliyet: siparişte seçilen FIFO/LIFO yöntemiyle. KDV oranı %${fmtN(kdv * 100)}.`)}`;
  };
  tarihAraligiBagla(ui, run);
  await run();
}

/* ---- 3) Satis analizi ---- */
async function raporSatis(el, ui) {
  el.innerHTML = `<div class="card"><h2>Satış analizi</h2>${tarihAraligiHtml(ui)}</div><div id="r-out"><div class="loading"><div class="spinner"></div></div></div>`;
  $('#r-ek').innerHTML = '';
  const [sp, kal] = await Promise.all([
    api.get('v_siparisler', `select=id,tarih,fis_no,cari_id,cari_unvan,cari_tip,sevk_sehri,gonderim_sekli,fatura_tipi,ara_toplam,genel_toplam,platform&durum=neq.${encodeURIComponent('İptal')}&limit=20000`),
    api.get('siparis_kalemleri', 'select=siparis_id,miktar,tutar,urunler(kod,ad)&limit=50000')
  ]);
  const AY = ['Ocak', 'Şubat', 'Mart', 'Nisan', 'Mayıs', 'Haziran', 'Temmuz', 'Ağustos', 'Eylül', 'Ekim', 'Kasım', 'Aralık'];
  const run = () => {
    const f = sp.filter((s) => aralikta(s.tarih, ui));
    const ids = new Set(f.map((s) => s.id));
    const kanal = (s) => (s.platform ? s.platform : s.cari_tip === 'Perakende' ? 'Perakende (doğrudan)' : 'Toptan');
    const top = f.reduce((a, s) => a + num(s.genel_toplam), 0);
    const grp = (keyFn) => { const o = {}; f.forEach((s) => { const k = keyFn(s) || '—'; const x = o[k] ||= { k, n: 0, t: 0 }; x.n++; x.t += num(s.genel_toplam); }); return Object.values(o).sort((a, b) => b.t - a.t); };
    const U = {}; kal.forEach((k) => { if (!ids.has(k.siparis_id)) return; const ad = k.urunler?.ad || '?'; const u = U[ad] ||= { ad, kod: k.urunler?.kod, adet: 0, t: 0, n: new Set() }; u.adet += num(k.miktar); u.t += num(k.tutar); u.n.add(k.siparis_id); });
    const ay = {}; sp.forEach((s) => { const k = s.tarih.slice(0, 7); const o = ay[k] ||= { n: 0, r: 0, gr: 0, top: 0, p: 0 }; o.n++; o[s.fatura_tipi === 'R' ? 'r' : 'gr'] += num(s.ara_toplam); o.top += num(s.genel_toplam); if (s.platform) o.p += num(s.genel_toplam); });
    const kn = grp(kanal);
    $('#r-out').innerHTML = `
      <div class="kpis">
        ${kpi('Satış (KDV dahil)', fmtTL(top), `${f.length} sipariş`)}
        ${kpi('Ortalama sipariş', fmtTL(f.length ? top / f.length : 0), 'sipariş başına', 'purple')}
        ${kpi('Toptan', fmtTL(kn.find((x) => x.k === 'Toptan')?.t || 0), `${kn.find((x) => x.k === 'Toptan')?.n || 0} sipariş`, 'orange')}
        ${kpi('Perakende + platform', fmtTL(top - (kn.find((x) => x.k === 'Toptan')?.t || 0)), `${f.length - (kn.find((x) => x.k === 'Toptan')?.n || 0)} sipariş`, 'green')}
      </div>
      ${rTablo('Satış kanalları', ['Kanal', 'Sipariş', 'Tutar (KDV dahil)', 'Pay'], kn.map((x) => [`<b>${esc(x.k)}</b>`, fmtN(x.n), fmtTL(x.t), yuzde(x.t, top)]))}
      ${rTablo('En çok satan ürünler', ['Ürün', 'Adet', 'Sipariş', 'Tutar (KDV hariç)', 'Ort. fiyat'], Object.values(U).sort((a, b) => b.adet - a.adet).slice(0, 25).map((u) => [`<b>${esc(u.ad)}</b> <span class="tiny">${esc(u.kod || '')}</span>`, fmtN(u.adet), fmtN(u.n.size), fmtTL(u.t), fmtTL(u.adet ? u.t / u.adet : 0)]))}
      ${rTablo('En çok alım yapan müşteriler', ['Müşteri', 'Sipariş', 'Tutar (KDV dahil)', 'Pay'], grp((s) => s.cari_id).slice(0, 20).map((x) => { const c = f.find((s) => String(s.cari_id) === String(x.k)); return [`${c?.cari_id ? `<a href="#/cari/${c.cari_id}"><b>${esc(c.cari_unvan || '—')}</b></a>` : '<b>—</b>'} <span class="tiny">${esc(c?.cari_tip || '')}</span>`, fmtN(x.n), fmtTL(x.t), yuzde(x.t, top)]; }))}
      ${rTablo('Şehirler', ['Şehir', 'Sipariş', 'Tutar (KDV dahil)', 'Pay'], grp((s) => (s.sevk_sehri || '').toLocaleUpperCase('tr')).slice(0, 20).map((x) => [`<b>${esc(x.k)}</b>`, fmtN(x.n), fmtTL(x.t), yuzde(x.t, top)]))}
      ${rTablo('Gönderim şekli', ['Gönderim', 'Sipariş', 'Tutar (KDV dahil)'], grp((s) => s.gonderim_sekli).map((x) => [`<b>${esc(x.k)}</b>`, fmtN(x.n), fmtTL(x.t)]))}
      ${rTablo('Aylık satış (tüm zamanlar)', ['Ay', 'Sipariş', 'R (KDV hariç)', 'GR', 'Platform (KDV dahil)', 'Toplam (KDV dahil)'], Object.keys(ay).sort().reverse().map((k) => [`<b>${AY[+k.slice(5) - 1]} ${k.slice(0, 4)}</b>`, fmtN(ay[k].n), fmtTL(ay[k].r), fmtTL(ay[k].gr), fmtTL(ay[k].p), `<b>${fmtTL(ay[k].top)}</b>`]), null, 'İptal edilen siparişler hariç, sipariş tarihine göre. Platform siparişlerinde tutar komisyon ve kargo düşülmüş net tutardır.')}`;
  };
  tarihAraligiBagla(ui, run);
  run();
}

/* ---- 4) Alacak yaslandirma ---- */
async function raporAlacak(el) {
  const cariler = await api.get('v_cariler', 'select=id,kod,unvan,tip,sehir,telefon,bakiye,bakiye_r,bakiye_gr&bakiye=gt.0.005&order=bakiye.desc&limit=2000');
  const ids = cariler.map((c) => c.id);
  const har = ids.length ? (await api.get('v_cari_ekstre', `select=cari_id,tarih,borc,alacak,sevk_bekliyor&cari_id=in.(${ids.join(',')})&order=tarih.asc,id.asc&limit=50000`)).filter((x) => !x.sevk_bekliyor) : []; // sevk edilmemis siparisler bakiyeye girmez
  const bugun = new Date(today() + 'T12:00:00Z');
  const D = ['0-30 gün', '31-60 gün', '61-90 gün', '90+ gün'];
  const satir = cariler.map((c) => {
    const h = har.filter((x) => x.cari_id === c.id);
    let odeme = h.reduce((a, x) => a + num(x.alacak), 0);
    const kova = [0, 0, 0, 0]; let enEski = null;
    for (const x of h) {
      let b = num(x.borc); if (b <= 0) continue;
      const d = Math.min(b, odeme); b -= d; odeme -= d; if (b <= 0.005) continue;
      const gun = Math.floor((bugun - new Date(x.tarih + 'T12:00:00Z')) / 86400000);
      kova[gun <= 30 ? 0 : gun <= 60 ? 1 : gun <= 90 ? 2 : 3] += b; enEski ||= x.tarih;
    }
    return { c, kova, enEski };
  });
  const T = [0, 1, 2, 3].map((i) => satir.reduce((a, s) => a + s.kova[i], 0));
  const top = cariler.reduce((a, c) => a + num(c.bakiye), 0);
  el.innerHTML = `
    <div class="card"><h2>Alacak yaşlandırma</h2><p class="small muted" style="margin:0">Carilerin açık bakiyesi, en eski borçtan başlayarak ödemelerle kapatılır; kalan borç ne kadar süredir ödenmediğine göre gruplanır. Bugünün tarihine göre.</p></div>
    <div class="kpis">
      ${kpi('Toplam alacak', fmtTL(top), `${cariler.length} cari`)}
      ${kpi('0-30 gün', fmtTL(T[0]), yuzde(T[0], top), 'green')}
      ${kpi('31-90 gün', fmtTL(T[1] + T[2]), yuzde(T[1] + T[2], top), 'orange')}
      ${kpi('90 günden eski', fmtTL(T[3]), yuzde(T[3], top), 'red')}
    </div>
    ${rTablo('', ['Cari', 'Bakiye', ...D, 'En eski açık borç'], satir.map((s) => [`<a href="#/cari/${s.c.id}"><b>${esc(s.c.unvan)}</b></a> <span class="tiny">${esc([s.c.tip, s.c.sehir].filter(Boolean).join(' · '))}</span>`, `<b>${fmtTL(s.c.bakiye)}</b>`, ...s.kova.map((v, i) => (v > 0.005 ? `<span style="${i === 3 ? 'color:var(--red);font-weight:700' : i ? 'color:var(--orange)' : ''}">${fmtTL(v)}</span>` : '–')), s.enEski ? fmtD(s.enEski) : '–']),
      ['Toplam', fmtTL(top), ...T.map(fmtTL), ''], 'Açılış bakiyeleri, açılış tarihinden itibaren yaşlandırılır.')}`;
}

/* ---- 5) Stok ve siparis onerisi ---- */
async function raporStok(el, ui) {
  ui.tedarik ??= 75; ui.guvenlik ??= 15; ui.kapsama ??= 60;
  const bas90 = addDays(today(), -90), bas30 = addDays(today(), -30);
  const [urunler, cik] = await Promise.all([
    cache.urunler(true),
    api.get('stok_hareketleri', `select=urun_id,miktar,tarih&tur=eq.${encodeURIComponent('Çıkış')}&tarih=gte.${bas90}&limit=50000`)
  ]);
  const s90 = {}, s30 = {};
  cik.forEach((h) => { s90[h.urun_id] = (s90[h.urun_id] || 0) + num(h.miktar); if (h.tarih >= bas30) s30[h.urun_id] = (s30[h.urun_id] || 0) + num(h.miktar); });
  el.innerHTML = `
    <div class="card"><h2>Stok ve sipariş önerisi</h2>
      <div class="grid3">
        <div class="field"><label>Tedarik süresi (gün)</label><input class="input" id="st-t" inputmode="numeric" value="${ui.tedarik}"><div class="tiny">Siparişten depoya giriş</div></div>
        <div class="field"><label>Güvenlik payı (gün)</label><input class="input" id="st-g" inputmode="numeric" value="${ui.guvenlik}"></div>
        <div class="field"><label>Sipariş ne kadar yetsin (gün)</label><input class="input" id="st-k" inputmode="numeric" value="${ui.kapsama}"><div class="tiny">Mal geldikten sonra</div></div>
      </div></div>
    <div id="r-out"></div>`;
  const run = () => {
    const L = urunler.filter((u) => u.aktif !== false && u.stok_takibi !== false).map((u) => {
      const g90 = (s90[u.id] || 0) / 90, g30 = (s30[u.id] || 0) / 30;
      const hiz = Math.max(g90, g30 * 0.5 + g90 * 0.5);
      const eldeki = num(u.sevk_sonrasi_stok), yolda = num(u.yolda), toplam = eldeki + yolda;
      const gun = hiz > 0 ? toplam / hiz : Infinity, eldeGun = hiz > 0 ? eldeki / hiz : Infinity;
      const esik = ui.tedarik + ui.guvenlik;
      const oneri = hiz > 0 && gun < esik + 7 ? Math.max(0, Math.ceil(hiz * (ui.tedarik + ui.guvenlik + ui.kapsama) - toplam)) : 0;
      const durum = hiz <= 0 ? 'hareketsiz' : gun < ui.tedarik ? 'acil' : gun < esik ? 'siparis' : gun < esik + 30 ? 'yakinda' : 'iyi';
      const deger = Math.max(0, num(u.real_stok)) * num(u.son_alis_fiyati);
      return { u, hiz, g30, s90: s90[u.id] || 0, eldeki, yolda, gun, eldeGun, oneri, durum, deger, siparisTarih: hiz > 0 && isFinite(gun) ? addDays(today(), Math.floor(gun - esik)) : null };
    });
    const aktif = L.filter((x) => x.hiz > 0).sort((a, b) => a.gun - b.gun);
    const hareketsiz = L.filter((x) => x.hiz <= 0 && num(x.u.real_stok) > 0).sort((a, b) => b.deger - a.deger);
    const D = { acil: ['b-red', 'Hemen sipariş verin'], siparis: ['b-red', 'Sipariş zamanı'], yakinda: ['b-orange', 'Yakında'], iyi: ['b-green', 'Yeterli'] };
    const gunY = (g) => (isFinite(g) ? `${fmtN(Math.floor(g))} gün` : '–');
    const deger = L.reduce((a, x) => a + x.deger, 0), hDeger = hareketsiz.reduce((a, x) => a + x.deger, 0);
    $('#r-out').innerHTML = `
      <div class="kpis">
        ${kpi('Stok değeri', fmtTL(deger), 'son alış fiyatıyla')}
        ${kpi('Sipariş verilmesi gereken', fmtN(aktif.filter((x) => ['acil', 'siparis'].includes(x.durum)).length), 'ürün', 'red')}
        ${kpi('Yakında sipariş', fmtN(aktif.filter((x) => x.durum === 'yakinda').length), '30 gün içinde', 'orange')}
        ${kpi('Hareketsiz stok', fmtTL(hDeger), `${hareketsiz.length} ürün · 90 günde satış yok`, 'purple')}
      </div>
      ${rTablo('Satılan ürünler (en acilden)', ['Ürün', 'Durum', 'Günlük satış', 'Eldeki', 'Yolda', 'Stok yeter', 'Sipariş tarihi', 'Önerilen sipariş'],
        aktif.map((x) => [`<a href="#/urun/${x.u.id}"><b>${esc(x.u.ad)}</b></a> <span class="tiny">${esc(x.u.kod)}</span>`, `<span class="badge ${D[x.durum][0]}">${D[x.durum][1]}</span>`, `${fmtN(Math.round(x.hiz * 10) / 10)} <span class="tiny">(son 30 g: ${fmtN(Math.round(x.g30 * 10) / 10)})</span>`, fmtN(x.eldeki), x.yolda ? fmtN(x.yolda) : '–', `<b>${gunY(x.gun)}</b>${x.yolda ? `<div class="tiny">eldeki ${gunY(x.eldeGun)}</div>` : ''}`, x.siparisTarih ? (x.siparisTarih <= today() ? '<b style="color:var(--red)">Şimdi</b>' : fmtD(x.siparisTarih)) : '–', x.oneri ? `<b>${fmtN(x.oneri)} ${esc(x.u.birim || '')}</b>` : '–']),
        null, `Satış hızı son 90 günün sevklerinden (son 30 gün ağırlıklı) hesaplanır. "Stok yeter": eldeki (bekleyen siparişler düşülmüş) + yoldaki stok. Sipariş tarihi = stok bitmeden tedarik süresi + güvenlik payı kadar önce. Önerilen miktar, mal geldikten sonra ${ui.kapsama} gün yetecek kadardır.`)}
      ${hareketsiz.length ? rTablo('Hareketsiz stok (90 günde satış yok)', ['Ürün', 'Stok', 'Değer'], hareketsiz.map((x) => [`<a href="#/urun/${x.u.id}"><b>${esc(x.u.ad)}</b></a> <span class="tiny">${esc(x.u.kod)}</span>`, `${fmtN(x.u.real_stok)} ${esc(x.u.birim || '')}`, fmtTL(x.deger)])) : ''}`;
  };
  [['st-t', 'tedarik'], ['st-g', 'guvenlik'], ['st-k', 'kapsama']].forEach(([id, k]) => ($('#' + id).oninput = (e) => { const v = parseInt(e.target.value, 10); if (!isNaN(v) && v >= 0) { ui[k] = v; run(); } }));
  run();
}

/* ---- 8) Sermaye: isteki tum para nerede ----
   Stok: depodaki kalan partiler alis maliyetiyle (FIFO/LIFO, sunucuda hesaplanir). Yolda: teslim alinmamis ithalat
   siparisleri icin fabrikaya ve masraflara ODENMIS paralar (TL, odendigi kurla). Alacak: borclu carilerin bakiyesi. Kasa: kasa/banka bakiyeleri. */
async function sermayeHesap() {
  const [oz, kasa] = await Promise.all([api.rpc('sermaye_ozet'), api.get('kasa', 'select=*&order=sira.asc,id.asc').catch(() => [])]);
  const yl = oz.yolda || [];
  const ylFab = yl.reduce((a, c) => a + num(c.fabrika_tl), 0), ylMas = yl.reduce((a, c) => a + num(c.masraf_tl), 0);
  const stok = num(oz.stok?.deger), yolda = ylFab + ylMas, alacak = num(oz.alacak?.toplam), kasaTop = kasa.reduce((a, k) => a + kasaTL(k), 0);
  const cek = (oz.portfoy || []).reduce((a, x) => a + num(x.tl), 0);
  const plOdeme = (oz.platform || []).reduce((a, x) => a + num(x.tl), 0), plTeslim = (oz.platform_teslim || []).reduce((a, x) => a + num(x.tl), 0), platform = plOdeme + plTeslim;
  return { oz, kasa, yl, ylFab, ylMas, stok, yolda, alacak, kasaTop, cek, platform, plOdeme, plTeslim, borc: num(oz.borc?.toplam), toplam: stok + yolda + alacak + kasaTop + cek + platform };
}
async function raporSermaye(el) {
  const [h, urunler, alC] = await Promise.all([sermayeHesap(), cache.urunler(),
    api.get('v_cariler', 'select=id,unvan,tip,bakiye,ithalat_tahsil,son_hareket&or=(bakiye.gt.0.005,ithalat_tahsil.gt.0.005)&order=bakiye.desc&limit=2000').catch(() => [])]);
  const { oz, kasa, yl, ylFab, ylMas, stok, yolda, alacak, kasaTop, cek, platform, plOdeme, plTeslim, borc, toplam } = h;
  // ana sayfadaki "Acik alacak" cari bakiyelerinin toplamidir; sermayede bekleyen ithalat siparisine verilen avans ayni carinin borcundan dusulur (net)
  const alBrut = alC.filter((c) => num(c.bakiye) > 0.005).reduce((a, c) => a + num(c.bakiye), 0), alMahsup = Math.max(alBrut - alacak, 0);
  const uBy = Object.fromEntries(urunler.map((u) => [u.id, u]));
  const ylUsd = yl.filter((c) => c.pb === 'USD').reduce((a, c) => a + num(c.fabrika_odenen), 0);
  const yz = (v) => (toplam > 0 ? (v / toplam) * 100 : 0);
  const yzT = (v) => `%${fmtN(Math.round(yz(v) * 10) / 10)}`;
  // kalemler: anahtar, ad, tutar, renk, alt bilgi
  const K = [
    ['stok', 'Depodaki stok', stok, '#7c5cdb', `${fmtN(oz.stok?.adet || 0)} adet · alış maliyetiyle (${esc(oz.yontem || 'FIFO')})`],
    ['yolda', 'Yoldaki ithalat (ödenen)', yolda, '#3b82f6', `${yl.length} sipariş · fabrikaya ${fmtTL(ylFab)}${ylUsd ? ` (${fmtPB(ylUsd, 'USD')})` : ''}${ylMas ? ` · masraf ${fmtTL(ylMas)}` : ''}`],
    ['alacak', 'Müşteri alacakları', alacak, '#f59e0b', `${oz.alacak?.cari || 0} cari${alMahsup > 0.5 ? ` · cari bakiyeleri ${fmtTL(alBrut)}, ithalat avansı mahsup −${fmtTL(alMahsup)}` : ''}`],
    ['cek', 'Portföydeki çek / senet', cek, '#b45309', (oz.portfoy || []).map((x) => `${x.adet} ${esc(x.tur).toLocaleLowerCase('tr')}`).join(' · ') || 'yok'],
    ['platform', 'Platformlardan yatacak', platform, '#0e9fbf', `ödeme planında ${fmtTL(plOdeme)}${plTeslim ? ` · teslim bekleyen ${fmtTL(plTeslim)}` : ''}`],
    ['kasa', 'Kasa / banka', kasaTop, '#16a36a', `${kasa.length} hesap`]
  ];
  // halka grafik (SVG): her dilim kendi rengiyle, dokununca detay acilir
  const R = 70, C = 2 * Math.PI * R;
  let bas = 0;
  const dilimler = K.filter((k) => k[2] > 0).map(([k, ad, v, renk]) => {
    const uz = (v / toplam) * C, d = `<circle class="sm-dilim" data-sd="${k}" r="${R}" cx="90" cy="90" fill="none" stroke="${renk}" stroke-width="30" stroke-dasharray="${Math.max(uz - 2, 0.5)} ${C}" stroke-dashoffset="${-bas}" transform="rotate(-90 90 90)"><title>${esc(ad)} ${yzT(v)}</title></circle>`;
    bas += uz; return d;
  }).join('');
  el.innerHTML = `
    <div class="card sm-ozet">
      <div class="sm-grafik"><svg viewBox="0 0 180 180" role="img" aria-label="Sermaye dağılımı">${dilimler}
        <text x="90" y="84" text-anchor="middle" class="sm-g-l">TOPLAM</text><text x="90" y="104" text-anchor="middle" class="sm-g-v">${fmtTL(Math.round(toplam)).replace(/,\d+/, '')}</text></svg></div>
      <div class="sm-lejant">${K.map(([k, ad, v, renk]) => `<button class="sm-lj" data-sd="${k}"><i style="background:${renk}"></i><span>${esc(ad)}</span><b>${yzT(v)}</b><em>${fmtTL(v)}</em></button>`).join('')}</div>
    </div>
    <div class="card sermaye-top"><div class="l">Toplam sermaye</div><div class="v num">${fmtTL(toplam)}</div>
      <div class="tiny">${fmtD(today())} · ayrıntı için bir kaleme dokunun</div></div>
    <div class="kpis">${K.map(([k, ad, v, renk, alt]) => `<button class="kpi sm-kpi" data-sd="${k}" style="border-top-color:${renk}"><div class="l">${esc(ad)}</div><div class="v num">${fmtTL(v)}</div>
      <div class="sm-yuzde"><span style="width:${Math.min(100, yz(v))}%;background:${renk}"></span></div><div class="s"><b style="color:${renk}">${yzT(v)}</b> · ${alt} ›</div></button>`).join('')}</div>
    ${borc > 0 ? `<div class="card tiny">Bilgi: ${oz.borc.cari} cariye toplam <b>${fmtTL(borc)}</b> borcumuz var (alacaklı cariler). Bu düşülünce net: <b>${fmtTL(toplam - borc)}</b>. Fabrikalara kalan, henüz ödenmemiş tutarlar sermayeye eklenmez.</div>` : ''}
    <p class="tiny">Stok değeri, depoda kalan alış partilerinin maliyetiyle hesaplanır; eksiye düşmüş stoklar sıfır sayılır. Çekler, müşteriden alınınca cari bakiyesinden düştüğü için alacakta ayrıca sayılmaz. Platform müşterileri perakende olduğu için platform tutarları alacakta yer almaz.</p>
    <div class="card" id="sm-trend"><div class="tiny">Günlük değişim yükleniyor…</div></div>`;

  // ---- detay pencereleri ----
  const tablo = (bas, satirlar, bos) => `<div class="table-wrap" style="margin:0 -4px"><table class="tbl sermaye-tbl"><thead><tr>${bas.map(([t, r]) => `<th class="${r ? 'r' : ''}">${t}</th>`).join('')}</tr></thead><tbody>${satirlar.length ? satirlar.join('') : `<tr><td colspan="${bas.length}" class="empty">${bos}</td></tr>`}</tbody></table></div>`;
  const pay = (v) => `<td class="r" style="white-space:nowrap"><b>${num(v) > 0.005 ? yzT(v) : '–'}</b></td>`, PAY = ['Sermayeye oranı', 1];
  const ust = (k) => { const x = K.find((y) => y[0] === k); return `<div class="sm-d-ust" style="border-left-color:${x[3]}"><div class="v num">${fmtTL(x[2])}</div><div class="tiny">Sermayenin <b style="color:${x[3]}">${yzT(x[2])}</b>'i · ${x[4]}</div></div>`; };
  const ac = async (k) => {
    const x = K.find((y) => y[0] === k); let govde = '';
    if (k === 'stok') {
      const urn = (oz.stok?.urunler || []).map((y) => ({ ...y, u: uBy[y.urun_id] })).sort((a, b) => num(b.deger) - num(a.deger));
      govde = tablo([['Ürün'], ['Miktar', 1], ['Birim maliyet', 1], ['Değer', 1], PAY], urn.map((y) => `<tr><td><b>${esc(y.u?.ad || '#' + y.urun_id)}</b><div class="tiny">${esc(y.u?.kod || '')}</div></td><td class="r">${fmtN(y.miktar)}</td><td class="r">${fmtTL(num(y.deger) / num(y.miktar))}</td><td class="r"><b>${fmtTL(y.deger)}</b></td>${pay(y.deger)}</tr>`), 'Depoda stok yok')
        + (num(oz.stok?.maliyetsiz_adet) > 0 ? `<p class="tiny">${fmtN(oz.stok.maliyetsiz_adet)} adet ürünün alış maliyeti girilmediği için değere katılmadı.</p>` : '');
    } else if (k === 'yolda') {
      govde = tablo([['Sipariş'], ['Ödenen', 1], PAY], yl.map((c) => `<tr data-go="#/cin/${c.id}" style="cursor:pointer"><td><b>${esc(cinNo(c.no, c.kod))}</b> <span class="badge">${esc(c.durum)}</span><div class="tiny">${esc(c.fabrika || '')}</div></td>
        <td class="r"><b>${fmtTL(num(c.fabrika_tl) + num(c.masraf_tl))}</b><div class="tiny">fabrikaya ${fmtPB(c.fabrika_odenen, c.pb)} / ${fmtPB(c.toplam, c.pb)}</div>${num(c.masraf_tl) ? `<div class="tiny">masraf ${fmtTL(c.masraf_tl)}</div>` : ''}</td>${pay(num(c.fabrika_tl) + num(c.masraf_tl))}</tr>`), 'Yolda ithalat siparişi yok')
        + '<p class="tiny">Teslim alınmamış siparişler için fabrikaya ve masraflara ödenmiş paralar (ödendiği kurla). Teslim alınınca stoğa geçer.</p>';
    } else if (k === 'alacak') {
      const ls = alC.filter((c) => num(c.bakiye) > 0.005).map((c) => ({ ...c, net: num(c.bakiye) - num(c.ithalat_tahsil) })).sort((a, b) => b.net - a.net);
      govde = tablo([['Cari'], ['Bakiye', 1], ['Sermayeye giren', 1], PAY], ls.map((c) => `<tr data-go="#/cari/${c.id}" style="cursor:pointer"><td><b>${esc(c.unvan)}</b><div class="tiny">${esc(c.tip || '')}${c.son_hareket ? ' · son hareket ' + fmtD(c.son_hareket) : ''}</div></td>
        <td class="r">${fmtTL(c.bakiye)}${num(c.ithalat_tahsil) > 0.005 ? `<div class="tiny">ithalat avansı −${fmtTL(c.ithalat_tahsil)}</div>` : ''}</td>
        <td class="r"><b>${fmtTL(Math.max(c.net, 0))}</b>${c.net > 0.005 ? '' : `<div class="tiny">avans borcu karşılıyor${c.net < -0.005 ? `; ${fmtTL(-c.net)} fazlası bizim borcumuz` : ''}</div>`}</td>${pay(Math.max(c.net, 0))}</tr>`), 'Alacak yok')
        + `<p class="tiny">Ana sayfadaki <b>Açık alacak</b> (${fmtTL(alBrut)}) carilerin bakiyelerinin toplamıdır. Sermayede ise müşterinin henüz sevk edilmemiş ithalat siparişi için verdiği avans, aynı carinin açık borcundan düşülür${alMahsup > 0.5 ? ` (toplam −${fmtTL(alMahsup)})` : ''}; çünkü o para kasaya zaten girmiş ve karşılığında müşteriye mal borçluyuz.</p>`;
    } else if (k === 'cek') {
      const ls = await api.get('v_nakit_girisleri', `select=*&durum=eq.Bekliyor&tur=neq.Platform&order=vade.asc&limit=1000`).catch(() => api.get('nakit_girisleri', `select=*&durum=eq.Bekliyor&tur=neq.Platform&order=vade.asc&limit=1000`));
      govde = tablo([['Çek / senet'], ['Vade', 1], ['Tutar', 1], PAY], ls.map((n) => `<tr><td><b>${esc(n.kesideci || n.cari_unvan || n.kaynak || n.tur || 'Çek')}</b><div class="tiny">${esc([n.tur, n.kaynak, n.belge_no].filter(Boolean).join(' · '))}</div></td>
        <td class="r">${n.vade ? fmtD(n.vade) : '–'}${n.vade && n.vade < today() ? '<div class="tiny" style="color:var(--red)">vadesi geçti</div>' : ''}</td><td class="r"><b>${fmtPB(n.tutar, n.para_birimi || 'TRY')}</b>${(n.para_birimi || 'TRY') !== 'TRY' ? `<div class="tiny">≈ ${fmtTL(num(n.tutar) * (guncelKur(n.para_birimi) || 0))}</div>` : ''}</td>${pay(num(n.tutar) * ((n.para_birimi || 'TRY') === 'TRY' ? 1 : guncelKur(n.para_birimi) || 0))}</tr>`), 'Portföyde çek yok')
        + '<p class="tiny">Ödemeler bölümünde "Bekliyor" duran, tahsil ya da ciro edilmemiş çek ve senetler.</p>';
    } else if (k === 'platform') {
      govde = tablo([['Platform'], ['Tutar', 1], PAY], [...(oz.platform || []).map((y) => [y.kaynak, `${y.adet} ödeme günü${num(y.hesapta) ? ` · ${fmtTL(y.hesapta)} hesaba yattı, kasaya işlenmedi` : ''}`, y.tl]),
        ...(oz.platform_teslim || []).map((y) => [y.platform + ' · teslim bekleyen', `${y.adet} sipariş · teslimden sonra hakedişe girer (net tahmini)`, y.tl])]
        .sort((a, b) => num(b[2]) - num(a[2])).map(([a, d, t]) => `<tr><td><b>${esc(a)}</b><div class="tiny">${d}</div></td><td class="r"><b>${fmtTL(t)}</b></td>${pay(t)}</tr>`), 'Bekleyen platform ödemesi yok')
        + '<p class="tiny">Gün gün dökümü Ödemeler bölümünde.</p>';
    } else if (k === 'kasa') {
      govde = tablo([['Hesap'], ['Bakiye', 1], PAY], kasa.map((y) => `<tr><td><b>${esc(y.ad)}</b>${y.aciklama ? `<div class="tiny">${esc(y.aciklama)}</div>` : ''}</td><td class="r"><b>${fmtTL(kasaTL(y))}</b>${y.para_birimi !== 'TRY' ? `<div class="tiny">${fmtPB(y.tutar, y.para_birimi)}</div>` : ''}</td>${pay(kasaTL(y))}</tr>`), 'Kasa hesabı yok');
    }
    modal({ title: x[1], body: ust(k) + govde, foot: '<button class="btn" data-close>Kapat</button>', wide: true, onMount: ({ el: m, close }) => { $$('[data-go]', m).forEach((r) => (r.onclick = () => { close(); go(r.dataset.go); })); } });
  };
  $$('[data-sd]', el).forEach((b) => (b.onclick = () => ac(b.dataset.sd).catch(fail)));
  sermayeTrend($('#sm-trend', el), K).catch((e) => { const t = $('#sm-trend', el); if (t) t.innerHTML = `<div class="tiny">Günlük değişim yüklenemedi: ${esc(e.message || e)}</div>`; });
}

// Sermaye kalemlerinin gun gun degisimi (cizgi grafik). Veri sermaye_gunluk tablosundan: her saat basi o gunun fotografi alinir.
async function sermayeTrend(kutu, K) {
  if (!kutu) return;
  await api.rpc('sermaye_gunluk_kaydet').catch(() => {}); // bugunun degeri guncel olsun
  const tum = await api.get('sermaye_gunluk', 'select=*&order=tarih.asc&limit=5000');
  const ilk = tum[0]?.tarih || today(), son = today();
  let t1 = addDays(son, -29) < ilk ? ilk : addDays(son, -29), t2 = son, mod = 'kalem';
  const gizli = new Set();
  const seri = () => (mod === 'kalem' ? K.map(([k, ad, , renk]) => ({ k, ad, renk }))
    : [{ k: 'toplam', ad: 'Toplam sermaye', renk: '#0f1b33' }, { k: 'net', ad: 'Borç düşülünce (net)', renk: '#8a93a8', kesik: true }]);
  const deger = (r, k) => (k === 'net' ? num(r.toplam) - num(r.borc) : num(r[k]));
  const kisa = (v) => { const a = Math.abs(v); return a >= 1e6 ? `${fmtN(Math.round(v / 1e5) / 10)} Mn` : a >= 1e3 ? `${fmtN(Math.round(v / 1e2) / 10)} B` : fmtN(Math.round(v)); };
  const ciz = () => {
    const ls = tum.filter((x) => x.tarih >= t1 && x.tarih <= t2), S = seri().filter((x) => !gizli.has(x.k));
    const W = 680, H = 280, pl = 58, pr = 12, pt = 12, pb = 30, iw = W - pl - pr, ih = H - pt - pb;
    let svg = '', ozet = '';
    if (!ls.length) svg = '<div class="empty" style="padding:30px 0">Bu tarih aralığında kayıt yok.</div>';
    else {
      const vs = ls.flatMap((r) => S.map((x) => deger(r, x.k)));
      let mn = mod === 'toplam' ? Math.min(...vs) : Math.min(0, ...vs), mx = Math.max(1, ...vs);
      const adim = (() => { const ham = (mx - mn) / 5, us = 10 ** Math.floor(Math.log10(ham || 1)); return [1, 2, 2.5, 5, 10].map((c) => c * us).find((c) => c >= ham) || ham; })();
      mn = Math.floor(mn / adim) * adim; mx = Math.ceil(mx / adim) * adim;
      const X = (i) => pl + (ls.length === 1 ? iw / 2 : (i / (ls.length - 1)) * iw), Y = (v) => pt + ih - ((v - mn) / (mx - mn || 1)) * ih;
      let g = '';
      for (let v = mn; v <= mx + adim / 2; v += adim) g += `<line x1="${pl}" x2="${W - pr}" y1="${Y(v)}" y2="${Y(v)}" stroke="var(--line)" stroke-width="1"/><text x="${pl - 6}" y="${Y(v) + 4}" text-anchor="end" font-size="11" fill="var(--text-3)">${kisa(v)}</text>`;
      const xAdim = Math.max(1, Math.ceil(ls.length / 7));
      ls.forEach((r, i) => { if (i % xAdim === 0 || (i === ls.length - 1 && i % xAdim >= xAdim / 2)) g += `<text x="${X(i)}" y="${H - 10}" text-anchor="middle" font-size="11" fill="var(--text-3)">${fmtD(r.tarih).slice(0, 5)}</text>`; });
      const nokta = ls.length <= 45;
      const cizgi = S.map((x) => `<polyline fill="none" stroke="${x.renk}" stroke-width="2.2" stroke-linejoin="round" stroke-linecap="round"${x.kesik ? ' stroke-dasharray="5 4"' : ''} points="${ls.map((r, i) => `${X(i).toFixed(1)},${Y(deger(r, x.k)).toFixed(1)}`).join(' ')}"/>`
        + (nokta || ls.length === 1 ? ls.map((r, i) => `<circle cx="${X(i).toFixed(1)}" cy="${Y(deger(r, x.k)).toFixed(1)}" r="${ls.length === 1 ? 4 : 2.6}" fill="${x.renk}"/>`).join('') : '')).join('');
      svg = `<svg id="smt-svg" viewBox="0 0 ${W} ${H}" style="width:100%;height:auto;display:block;touch-action:pan-y" role="img" aria-label="Sermaye kalemlerinin günlük değişimi">${g}${cizgi}
        <line id="smt-imlec" x1="0" x2="0" y1="${pt}" y2="${pt + ih}" stroke="var(--text-3)" stroke-dasharray="3 3" visibility="hidden"/><rect x="${pl}" y="${pt}" width="${iw}" height="${ih}" fill="transparent" id="smt-alan"/></svg>
        <div id="smt-bilgi" class="tiny" style="min-height:20px;margin-top:4px">Değerleri görmek için grafiğin üzerine gelin ya da dokunun.</div>`;
      kutu._noktalar = { ls, X, S };
      const a = ls[0], b = ls[ls.length - 1];
      ozet = `<div class="table-wrap" style="margin:10px -4px 0"><table class="tbl"><thead><tr><th>Kalem</th><th class="r">${fmtD(a.tarih)}</th><th class="r">${fmtD(b.tarih)}</th><th class="r">Değişim</th></tr></thead><tbody>${seri().map((x) => {
        const d1 = deger(a, x.k), d2 = deger(b, x.k), f = d2 - d1;
        return `<tr><td><i style="display:inline-block;width:10px;height:10px;border-radius:3px;background:${x.renk};margin-right:6px"></i>${esc(x.ad)}</td><td class="r">${fmtTL(d1)}</td><td class="r"><b>${fmtTL(d2)}</b></td>
          <td class="r" style="color:${f > 0.5 ? 'var(--green)' : f < -0.5 ? 'var(--red)' : 'inherit'}"><b>${f > 0.5 ? '+' : ''}${fmtTL(f)}</b>${Math.abs(d1) > 0.5 ? `<div class="tiny">${f > 0 ? '+' : f < 0 ? '−' : ''}%${fmtN(Math.abs(Math.round((f / Math.abs(d1)) * 1000) / 10))}</div>` : ''}</td></tr>`; }).join('')}</tbody></table></div>`;
    }
    kutu.innerHTML = `<h2 style="margin-bottom:10px">Günlük değişim</h2>
      <div style="display:flex;flex-wrap:wrap;gap:8px;align-items:center;margin-bottom:10px">
        <input type="date" id="smt-1" value="${t1}" min="${ilk}" max="${son}" style="width:auto"> <span>–</span> <input type="date" id="smt-2" value="${t2}" min="${ilk}" max="${son}" style="width:auto">
        <div class="seg" id="smt-hiz" style="display:inline-flex">${[[7, '7 gün'], [30, '30 gün'], [90, '90 gün'], [0, 'Tümü']].map(([n, a]) => `<button type="button" data-n="${n}" style="padding:4px 10px">${a}</button>`).join('')}</div>
        <div class="seg" id="smt-mod" style="display:inline-flex"><button type="button" data-v="kalem" class="${mod === 'kalem' ? 'on' : ''}" style="padding:4px 10px">Kalemler</button><button type="button" data-v="toplam" class="${mod === 'toplam' ? 'on' : ''}" style="padding:4px 10px">Toplam</button></div>
      </div>
      <div style="display:flex;flex-wrap:wrap;gap:4px 14px;margin-bottom:6px">${seri().map((x) => `<button type="button" data-gz="${x.k}" style="background:none;border:0;padding:2px 0;font:inherit;font-size:13px;color:inherit;cursor:pointer;opacity:${gizli.has(x.k) ? 0.35 : 1}"><i style="display:inline-block;width:14px;height:${x.kesik ? 2 : 3}px;background:${x.renk};vertical-align:middle;margin-right:6px;border-radius:2px"></i>${esc(x.ad)}</button>`).join('')}</div>
      ${svg}${ozet}
      <p class="tiny" style="margin-top:8px">${(() => { const h = tum.filter((x) => x.kaynak === 'hesap'); return h.length ? `${fmtD(h[0].tarih)} – ${fmtD(h[h.length - 1].tarih)} arası, o günlere kadarki stok, cari, kasa, çek ve ithalat hareketlerinden geriye dönük hesaplandı. ` : ''; })()}Bundan sonra her saat otomatik kaydedilir; her günün son kaydı o günün değeridir. Bir kaleme dokunarak grafikte gizleyip gösterebilirsiniz.</p>`;
    $('#smt-1', kutu).onchange = (e) => { t1 = e.target.value || ilk; if (t1 > t2) t2 = t1; ciz(); };
    $('#smt-2', kutu).onchange = (e) => { t2 = e.target.value || son; if (t2 < t1) t1 = t2; ciz(); };
    $('#smt-hiz', kutu).onclick = (e) => { const b = e.target.closest('button'); if (!b) return; const n = +b.dataset.n; t2 = son; t1 = n ? (addDays(son, -(n - 1)) < ilk ? ilk : addDays(son, -(n - 1))) : ilk; ciz(); };
    $('#smt-mod', kutu).onclick = (e) => { const b = e.target.closest('button'); if (!b) return; mod = b.dataset.v; gizli.clear(); ciz(); };
    $$('[data-gz]', kutu).forEach((b) => (b.onclick = () => { gizli.has(b.dataset.gz) ? gizli.delete(b.dataset.gz) : gizli.add(b.dataset.gz); ciz(); }));
    const alan = $('#smt-alan', kutu);
    if (alan) {
      const svgEl = $('#smt-svg', kutu), im = $('#smt-imlec', kutu), bilgi = $('#smt-bilgi', kutu);
      const goster = (ev) => {
        const { ls: L, X: XX, S: SS } = kutu._noktalar, bx = svgEl.getBoundingClientRect(), x = ((ev.clientX - bx.left) / bx.width) * W;
        let i = 0, en = Infinity; L.forEach((_, j) => { const d = Math.abs(XX(j) - x); if (d < en) { en = d; i = j; } });
        im.setAttribute('x1', XX(i)); im.setAttribute('x2', XX(i)); im.setAttribute('visibility', 'visible');
        bilgi.innerHTML = `<b>${fmtD(L[i].tarih)}</b> · ${SS.map((s) => `<span style="color:${s.renk};font-weight:700">●</span> ${esc(s.ad)} ${fmtTL(deger(L[i], s.k))}`).join(' · ')}${mod === 'kalem' ? ` · <b>Toplam ${fmtTL(L[i].toplam)}</b>` : ''}`;
      };
      alan.addEventListener('pointermove', goster); alan.addEventListener('pointerdown', goster);
    }
    const hb = $$('#smt-hiz button', kutu), sec = t2 !== son ? null : hb.find((x) => +x.dataset.n && t1 === addDays(son, -(+x.dataset.n - 1))) || (t1 === ilk ? hb.find((x) => x.dataset.n === '0') : null);
    hb.forEach((x) => x.classList.toggle('on', x === sec));
  };
  ciz();
}

/* ---- 7) Nakit akisi tahmini (haftalik) ---- */
async function raporNakit(el) {
  const [plan, nakit, kasa, cariler, pls] = await Promise.all([
    api.get('v_odeme_takvimi', 'select=*&odendi=is.false&limit=5000'),
    api.get('v_nakit_girisleri', 'select=*&durum=eq.Bekliyor&limit=5000').catch(() => []),
    api.get('kasa', 'select=*').catch(() => []),
    api.get('v_cariler', 'select=id,unvan,tip,bakiye&bakiye=gt.0.005&tip=neq.Perakende&order=bakiye.desc&limit=2000'),
    api.get('platform_siparisler', `select=platform,brut,komisyon,kargo_kesinti,kargo_tahmin,net,sevk_tarihi,teslim_tarihi,tarih&durum=eq.${encodeURIComponent('Aktarıldı')}&teslim_tarihi=is.null&iade_durum=is.null&limit=2000`).catch(() => [])
  ]);
  const kasaTop = kasa.reduce((a, k) => a + kasaTL(k), 0);
  const kalem = [...plan, ...nakit.map(nakitKalem)];
  const bugun = today();
  // vadesi planlanmamis toptan alacaklar (planlanan taksitler dusulur)
  const planli = {}; plan.filter((p) => p.yon === 'Tahsilat' && p.cari_id).forEach((p) => { planli[p.cari_id] = (planli[p.cari_id] || 0) + tlTahmin(p); });
  const vadesiz = cariler.map((c) => ({ c, t: Math.max(0, num(c.bakiye) - (planli[c.id] || 0)) })).filter((x) => x.t > 0.5);
  const vadesizTop = vadesiz.reduce((a, x) => a + x.t, 0);
  // teslim bekleyen platform siparisleri: teslimden yaklasik 2 hafta sonra hakedise girer (tahmini)
  const plBek = pls.map((p) => ({ ...p, n: p.net != null ? num(p.net) : num(p.brut) - num(p.komisyon) - (p.kargo_kesinti != null ? num(p.kargo_kesinti) : num(p.kargo_tahmin)) }));
  const plTop = plBek.reduce((a, p) => a + p.n, 0);
  // haftalar (pazartesi baslangicli, 12 hafta)
  const pzt = (d) => { const x = new Date(d + 'T12:00:00Z'); x.setUTCDate(x.getUTCDate() - ((x.getUTCDay() + 6) % 7)); return x.toISOString().slice(0, 10); };
  const h0 = pzt(bugun); const H = [];
  for (let i = 0; i < 12; i++) H.push(addDays(h0, i * 7));
  const B = {}; let gec = { g: 0, c: 0 }, sonra = { g: 0, c: 0 }, belirsiz = { g: 0, c: 0 };
  kalem.forEach((p) => {
    const t = tlTahmin(p), g = p.yon === 'Tahsilat';
    let o; if (!p.vade) o = belirsiz; else if (p.vade < bugun) o = gec; else { const w = pzt(p.vade); o = H.includes(w) ? (B[w] ||= { g: 0, c: 0, pl: 0 }) : sonra; }
    if (g) o.g += t; else o.c += t;
  });
  // platform tahmini: teslim edilmemis siparis -> sevk (yoksa bugun) + 3 gun teslim + 14 gun hakedis
  plBek.forEach((p) => { const w = pzt(addDays(p.sevk_tarihi || bugun, 17)); const o = H.includes(w) ? (B[w] ||= { g: 0, c: 0, pl: 0 }) : sonra; o.pl = (o.pl || 0) + p.n; });
  let bak = kasaTop + gec.g - gec.c;
  const max = Math.max(1, ...H.map((w) => Math.max((B[w]?.g || 0) + (B[w]?.pl || 0), B[w]?.c || 0)));
  let enDusuk = { v: bak, w: h0 };
  const satir = H.map((w) => {
    const o = B[w] || { g: 0, c: 0, pl: 0 }; bak += o.g + (o.pl || 0) - o.c;
    if (bak < enDusuk.v) enDusuk = { v: bak, w };
    return `<div class="ak-row"><div class="ak-ad">${fmtD(w)}<div class="tiny">${fmtD(addDays(w, 6))}'e kadar</div></div>
      <div class="ak-bar"><i class="g" style="width:${((o.g + (o.pl || 0)) / max) * 100}%"></i><i class="c" style="width:${(o.c / max) * 100}%"></i></div>
      <div class="ak-n"><span class="zero">+${fmtTL(o.g + (o.pl || 0))}${o.pl ? ` <span class="tiny">(${fmtTL(o.pl)} platform tahmini)</span>` : ''}</span><span class="pos">−${fmtTL(o.c)}</span><b style="color:${bak < 0 ? 'var(--red)' : 'var(--green)'}">${fmtTL(bak)}</b><span class="tiny">hafta sonu bakiye</span></div></div>`;
  }).join('');
  el.innerHTML = `
    <div class="card"><h2>Nakit akışı tahmini (12 hafta)</h2><p class="small muted" style="margin:0">Kasadaki paradan başlar; vadesi belli tahsilatlar (çek, platform hakedişleri, müşteri taksitleri) eklenir, ödemeler (fabrika, vergi, çek, kira…) düşülür. Teslim edilmemiş platform siparişlerinin parası, teslimden yaklaşık 2 hafta sonra gelecek şekilde <b>tahmini</b> eklenir. Gecikmiş kalemler ilk haftaya sayılır. Kalemlerin ayrıntısı ve düzenlemesi <a href="#/odemeler">Ödemeler</a> sayfasında.</p></div>
    <div class="kpis">
      ${kpi('Bugün kasada', fmtTL(kasaTop))}
      ${kpi('En düşük bakiye', fmtTL(enDusuk.v), `${fmtD(enDusuk.w)} haftası`, enDusuk.v < 0 ? 'red' : 'green')}
      ${kpi('12 hafta sonunda', fmtTL(bak), sonra.g || sonra.c ? `sonrası: +${fmtTL(sonra.g + (sonra.pl || 0))} / −${fmtTL(sonra.c)}` : '', 'purple')}
      ${kpi('Vadesi belirsiz alacak', fmtTL(vadesizTop + belirsiz.g), 'toptan cari bakiyeleri, tahmine dahil değil', 'orange')}
    </div>
    ${gec.g || gec.c ? `<div class="card" style="border-left:4px solid var(--orange)"><b>Gecikmiş kalemler:</b> tahsil edilmemiş ${fmtTL(gec.g)} · ödenmemiş ${fmtTL(gec.c)} <span class="muted">(başlangıç bakiyesine dahil edildi)</span></div>` : ''}
    <div class="card"><div class="akis">${satir}</div>
      <div class="tiny" style="margin-top:8px"><span class="lg g"></span> girecek &nbsp; <span class="lg c"></span> çıkacak</div></div>
    ${plBek.length ? `<p class="tiny" style="margin:0 4px 10px">Teslim bekleyen ${plBek.length} platform siparişinden tahmini ${fmtTL(plTop)} gelecek.</p>` : ''}
    ${rTablo('Vadesi planlanmamış alacaklar (toptan)', ['Cari', 'Açık bakiye', 'Planlanmış taksit', 'Vadesi belirsiz'], vadesiz.map((x) => [`<a href="#/cari/${x.c.id}"><b>${esc(x.c.unvan)}</b></a>`, fmtTL(x.c.bakiye), fmtTL(planli[x.c.id] || 0), `<b>${fmtTL(x.t)}</b>`]), vadesiz.length ? ['Toplam', '', '', fmtTL(vadesizTop)] : null, 'Bu tutarlar ne zaman tahsil edileceği bilinmediği için yukarıdaki tahmine eklenmez. Carinin sayfasından taksit / vade girerseniz tahmine otomatik eklenir.')}`;
}

/* ---- 6) Tahsilatlar ---- */
async function raporTahsilat(el, ui) {
  el.innerHTML = `<div class="card"><h2>Tahsilatlar</h2>${tarihAraligiHtml(ui)}</div><div id="r-out"><div class="loading"><div class="spinner"></div></div></div>`;
  $('#r-ek').innerHTML = '';
  const [har, pls] = await Promise.all([
    api.get('cari_hareketler', 'select=tarih,alacak,odeme_sekli,aciklama,siparis_id,cari_id,cariler(unvan,tip)&islem=eq.Tahsilat&limit=50000'),
    api.get('platform_siparisler', 'select=siparis_id,platform&siparis_id=not.is.null&limit=20000')
  ]);
  const pm = {}; pls.forEach((p) => { pm[p.siparis_id] = p.platform; });
  const kaynak = (h) => (h.siparis_id && pm[h.siparis_id] ? `${pm[h.siparis_id]} (platform)` : /^PayTR/i.test(h.aciklama || '') ? 'PayTR kart' : /otomatik tahsilat/i.test(h.aciklama || '') ? 'Perakende (sipariş anında)' : h.odeme_sekli || 'Diğer');
  const AY = ['Ocak', 'Şubat', 'Mart', 'Nisan', 'Mayıs', 'Haziran', 'Temmuz', 'Ağustos', 'Eylül', 'Ekim', 'Kasım', 'Aralık'];
  const run = () => {
    const f = har.filter((h) => aralikta(h.tarih, ui));
    const top = f.reduce((a, h) => a + num(h.alacak), 0);
    const grp = (fn) => { const o = {}; f.forEach((h) => { const k = fn(h) || '—'; const x = o[k] ||= { k, n: 0, t: 0 }; x.n++; x.t += num(h.alacak); }); return Object.values(o).sort((a, b) => b.t - a.t); };
    const toptan = f.filter((h) => h.cariler?.tip !== 'Perakende');
    const ay = {}; har.forEach((h) => { const k = h.tarih.slice(0, 7); ay[k] = (ay[k] || 0) + num(h.alacak); });
    $('#r-out').innerHTML = `
      <div class="kpis">
        ${kpi('Toplam tahsilat', fmtTL(top), `${f.length} kayıt`, 'green')}
        ${kpi('Toptan carilerden', fmtTL(toptan.reduce((a, h) => a + num(h.alacak), 0)), `${toptan.length} kayıt`)}
        ${kpi('Perakende / platform', fmtTL(top - toptan.reduce((a, h) => a + num(h.alacak), 0)), 'sipariş anında işlenen', 'purple')}
      </div>
      ${rTablo('Kaynağa göre', ['Kaynak', 'Adet', 'Tutar', 'Pay'], grp(kaynak).map((x) => [`<b>${esc(x.k)}</b>`, fmtN(x.n), fmtTL(x.t), yuzde(x.t, top)]))}
      ${rTablo('Toptan carilerden tahsilatlar', ['Cari', 'Adet', 'Tutar'], (() => { const o = {}; toptan.forEach((h) => { const k = h.cari_id; const x = o[k] ||= { id: k, ad: h.cariler?.unvan, n: 0, t: 0 }; x.n++; x.t += num(h.alacak); }); return Object.values(o).sort((a, b) => b.t - a.t).map((x) => [`<a href="#/cari/${x.id}"><b>${esc(x.ad)}</b></a>`, fmtN(x.n), fmtTL(x.t)]); })())}
      ${rTablo('Aylık tahsilat (tüm zamanlar)', ['Ay', 'Tutar'], Object.keys(ay).sort().reverse().map((k) => [`<b>${AY[+k.slice(5) - 1]} ${k.slice(0, 4)}</b>`, fmtTL(ay[k])]))}`;
  };
  tarihAraligiBagla(ui, run);
  run();
}
/* ------------------------------------------------------------------ */
/* AYARLAR + DAHA                                                      */
/* ------------------------------------------------------------------ */
async function viewDaha() {
  topbar('Daha fazla');
  $('#view').innerHTML = `
    <div class="list">
      <div class="row" data-go="#/ajanda"><div class="main-col"><div class="t">Notlar & Hatırlatmalar</div><div class="st">Kendinize notlar, yapılacaklar listeleri ve zamanı gelince telefona bildirim gelen hatırlatmalar</div></div></div>
      <div class="row" data-go="#/sorular"><div class="main-col"><div class="t">Müşteri soruları</div><div class="st">Trendyol, Hepsiburada, N11 ve Koçtaş’taki müşteri soruları ve mesajları; buradan cevaplayın</div></div></div>
      <div class="row" data-go="#/b2b"><div class="main-col"><div class="t">Bayi portalı</div><div class="st">Müşterilerinizin kendi kullanıcısıyla sipariş verdiği, cari hesabını gördüğü ve kartla ödediği portal; onay bekleyen siparişler</div></div></div>
      <div class="row" data-go="#/fiyat-listeleri"><div class="main-col"><div class="t">Fiyat listeleri</div><div class="st">Ürünler için peşin, kredi kartı, taksit ve çek fiyatları</div></div></div>
      <div class="row" data-go="#/cin"><div class="main-col"><div class="t">İthalat</div><div class="st">Fabrika siparişleri, aşamalar, yoldaki mallar, gümrük vergisi</div></div></div>
      <div class="row" data-go="#/vergi-simulator"><div class="main-col"><div class="t">Vergi simülatörü</div><div class="st">Eviye ithalatında depo giriş maliyeti, gümrük vergisi ve kâr hesabı (kayıt oluşturmaz)</div></div></div>
      <div class="row" data-go="#/gtip"><div class="main-col"><div class="t">GTİP / vergi oranları</div><div class="st">Ürünlerin HS kodu, GV / İGV / KDV / ÖTV, gözetim, anti-damping ve gerekli belgeler (stokta olmayan ürünler de)</div></div></div>
      <div class="row" data-go="#/odemeler"><div class="main-col"><div class="t">Ödemeler</div><div class="st">Yapılacak ödemeler, çekler, platform ödemeleri, müşteri taksitleri, aylık nakit akışı</div></div></div>
      <div class="row" data-go="#/giderler"><div class="main-col"><div class="t">Gelir / Gider</div><div class="st">Gider defteri, gelirler, sabit gelir ve giderler (kira, maaş, fatura), aylık özet, Gizem Ev Planlama</div></div></div>
      <div class="row" data-go="#/faturalar"><div class="main-col"><div class="t">Faturalar</div><div class="st">Logo İşbaşı'nda kesilen faturalar, faturası kesilmemiş siparişler</div></div></div>
      <div class="row" data-go="#/paytr"><div class="main-col"><div class="t">PayTR tahsilatları</div><div class="st">Kart ödemelerini cariye tahsilat olarak işle, makbuz al</div></div></div>
      <div class="row" data-go="#/fabrikalar"><div class="main-col"><div class="t">Fabrikalar</div><div class="st">Tedarikçi fabrikalar ve bakiyeleri</div></div></div>
      <div class="row" data-go="#/raporlar"><div class="main-col"><div class="t">Raporlar</div><div class="st">Kâr, platform kârlılığı, satış analizi, alacak yaşlandırma, stok ve sipariş önerisi, tahsilatlar</div></div></div>
      <div class="row" data-nav="#/stok/hareketler"><div class="main-col"><div class="t">Stok hareketleri</div><div class="st">Girişler, sevkler, alış maliyetleri</div></div></div>
      <div class="row" data-go="#/ayarlar"><div class="main-col"><div class="t">Ayarlar</div><div class="st">Firma, KDV, maliyet yöntemi, yedek</div></div></div>
    </div>
    <div class="list">
      <div class="row" id="d-tah"><div class="main-col"><div class="t">Tahsilat gir</div></div></div>
      <div class="row" id="d-acl"><div class="main-col"><div class="t">Açılış bakiyesi gir</div></div></div>
      <div class="row" id="d-mal"><div class="main-col"><div class="t">Mal alışı gir</div></div></div>
    </div>`;
  bindRows();
  $('#d-tah').onclick = () => tahsilat(); $('#d-acl').onclick = () => acilisBakiye(); $('#d-mal').onclick = () => malAlisi();
}


/* Anlik bildirim (Web Push) */
const VAPID_PUBLIC = 'BO1U35fQHu7dYgapMTOWsMVwmA17VqQSO0yNtBpHK7HXmya7v05Ht_AJLJNJJTBy-2NY0sR001E2zjl_8n23O-E';
const b64u8 = (s) => { const p = '='.repeat((4 - (s.length % 4)) % 4); const b = atob((s + p).replace(/-/g, '+').replace(/_/g, '/')); return Uint8Array.from(b, (c) => c.charCodeAt(0)); };
// Bildirim turleri (her cihaz kendi secer; push_abonelik.konular). Varsayilan liste bildirim fonksiyonundakiyle ayni.
const BLD_KONU = [
  ['Para hareketleri', [['kart', 'Kartla ödeme geldi', 'PayTR ödeme linki ve sitedeki kart ödemeleri'], ['tahsilat', 'Müşteriden tahsilat', 'havale / EFT, nakit, çek ile girilen tahsilatlar'], ['cek', 'Çek / senet', 'alındığında ve tahsil edildiğinde'], ['platform_odeme', 'Platform ödemesi yattı', 'Trendyol, Hepsiburada vb. hakedişi hesaba geçince'], ['gelir', 'Ödeme planından gelir alındı', 'planlanan bir tahsilat / gelir “alındı” işaretlenince'], ['odeme_yapildi', 'Ödeme yapıldı', 'fabrika, gider, cari ödemesi “ödendi” işaretlenince'], ['kasa', 'Her kasa / banka hareketi', 'her giriş ve çıkış ayrı bildirim (çok bildirim gelebilir)'], ['vade', 'Sabah vade özeti', 'her sabah 09:00’da bugün vadesi gelen ve geciken ödeme / tahsilat / çekler']]],
  ['Siparişler', [['platform_siparis', 'Platform siparişi', 'yeni sipariş, onay bekleyen, ürün eşleştirmesi'], ['platform_iade', 'Platform iadesi / talebi', ''], ['musteri_sorusu', 'Müşteri sorusu', ''], ['b2b_siparis', 'Bayi portalından sipariş', 'müşterinin portaldan verdiği sipariş (onay bekleyen / otomatik onaylanan)'], ['siparis', 'Programda yeni sipariş açıldı', 'elle açılan siparişler'], ['siparis_durum', 'Sipariş sevk edildi / iptal', ''], ['cari_duzeltme', 'Cariye elle borç / düzeltme', 'açılış bakiyesi, düzeltme, elle borç']]],
  ['Stok ve ithalat', [['stok', 'Stok girişi / mal alışı', 'bir seferde girilen ürünler tek bildirim'], ['ithalat', 'İthalat siparişi durumu değişti', 'üretim, yükleme, yolda, teslim…']]],
  ['Gizem Ev Planlama', [['ev_harcama', 'Ev harcaması girildi', ''], ['ev_ihtiyac', 'Ev ihtiyaçları listesine eklendi', '']]],
  ['Genel', [['kendi', 'Kendi yaptığım işlemleri de bildir', 'kapalıyken sadece başkalarının ve otomatik gelen işlemlerin bildirimi gelir']]]
];
const BLD_VARSAYILAN = ['b2b_siparis', 'platform_siparis', 'platform_iade', 'musteri_sorusu', 'kart', 'tahsilat', 'cek', 'platform_odeme', 'vade', 'ev_harcama', 'ev_ihtiyac'];
async function bildirimSecenek(sub) {
  const kutu = $('#bld-sec'); if (!kutu) return;
  if (!sub) { kutu.innerHTML = ''; return; }
  const [ab] = await api.get('push_abonelik', `select=*&endpoint=eq.${encodeURIComponent(sub.endpoint)}`).catch(() => []);
  if (!ab) { kutu.innerHTML = ''; return; }
  let sec = new Set(Array.isArray(ab.konular) ? ab.konular : BLD_VARSAYILAN);
  const kaydet = async () => {
    try { await api.update('push_abonelik', `id=eq.${ab.id}`, { konular: [...sec] }); toast('Bildirim seçenekleri kaydedildi', 'ok'); }
    catch (e) { fail(/konular/.test(e.message || '') ? new Error('Bildirim seçenekleri için veritabanı kurulumu henüz yapılmadı (bildirim-kurulum.sql).') : e); }
  };
  const ciz = () => {
    kutu.innerHTML = `<h3 style="margin:14px 0 6px;font-size:15px">Bu cihaza hangi bildirimler gelsin?</h3>
      <div class="btn-row" style="margin-bottom:6px"><button class="btn sm" id="bld-hepsi">Tümünü seç</button><button class="btn sm" id="bld-var">Önerilenler</button><button class="btn sm" id="bld-hic">Hiçbiri</button></div>
      ${BLD_KONU.map(([g, ls]) => `<div style="margin-top:10px"><div class="tiny" style="font-weight:700;text-transform:uppercase;letter-spacing:.05em;margin-bottom:2px">${esc(g)}</div>
        ${ls.map(([k, ad, ac]) => `<label class="check" style="margin:6px 0;align-items:flex-start"><input type="checkbox" data-bk="${k}" ${sec.has(k) ? 'checked' : ''}> <span>${esc(ad)}${ac ? `<span class="tiny" style="display:block">${esc(ac)}</span>` : ''}</span></label>`).join('')}</div>`).join('')}
      <p class="tiny" style="margin-top:8px">Seçimler bu cihaza özeldir; her telefon / bilgisayarda ayrı ayarlanır.</p>`;
    $$('[data-bk]', kutu).forEach((c) => (c.onchange = () => { c.checked ? sec.add(c.dataset.bk) : sec.delete(c.dataset.bk); kaydet(); }));
    const toplu = (ls) => { sec = new Set(ls); ciz(); kaydet(); };
    $('#bld-hepsi', kutu).onclick = () => toplu(BLD_KONU.flatMap(([, ls]) => ls.map(([k]) => k)));
    $('#bld-var', kutu).onclick = () => toplu(BLD_VARSAYILAN);
    $('#bld-hic', kutu).onclick = () => toplu([]);
  };
  ciz();
}
async function bildirimKart() {
  const el = $('#bld-durum'); if (!el) return;
  const ios = /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  const standalone = window.navigator.standalone === true || window.matchMedia('(display-mode: standalone)').matches;
  const destek = 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
  const goster = (ac, test, kapat) => { $('#bld-ac').style.display = ac ? '' : 'none'; $('#bld-test').style.display = test ? '' : 'none'; $('#bld-kapat').style.display = kapat ? '' : 'none'; };
  if (!destek) { el.innerHTML = ios && !standalone ? '<b>iPhone/iPad’de bildirim için</b> uygulamayı Safari’de Paylaş → <b>Ana Ekrana Ekle</b> ile ana ekrana ekleyip oradan açın, sonra bu düğme görünür (iOS 16.4 ve üzeri).' : 'Bu tarayıcı anlık bildirimi desteklemiyor.'; goster(false, false, false); return; }
  if (Notification.permission === 'denied') { el.innerHTML = '<span style="color:var(--red)">Bildirim izni bu cihazda reddedilmiş.</span> Tarayıcı / telefon ayarlarından bu siteye bildirim izni verin.'; goster(false, false, false); return; }
  const reg = await navigator.serviceWorker.ready;
  const sub = await reg.pushManager.getSubscription();
  if (sub) { el.innerHTML = '<span style="color:var(--green);font-weight:700">✓ Bu cihazda bildirimler açık.</span>'; goster(false, true, true); }
  else { el.innerHTML = 'Bu cihazda bildirimler kapalı.'; goster(true, false, false); }
  bildirimSecenek(sub).catch(() => {});
  $('#bld-ac').onclick = async (e) => {
    try {
      await busy(e.currentTarget, async () => {
        const izin = await Notification.requestPermission();
        if (izin !== 'granted') throw new Error('Bildirim izni verilmedi');
        const s = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: b64u8(VAPID_PUBLIC) });
        const j = s.toJSON();
        await api.insert('push_abonelik', [{ endpoint: j.endpoint, p256dh: j.keys.p256dh, auth: j.keys.auth, cihaz: (navigator.userAgentData?.platform || navigator.platform || '') + (ios ? ' iOS' : '') }], { upsert: true, onConflict: 'endpoint' });
      });
      toast('Bildirimler açıldı', 'ok'); bildirimKart();
    } catch (err) { fail(err); }
  };
  $('#bld-test').onclick = async (e) => {
    try {
      const r = await busy(e.currentTarget, async () => (await api.raw('functions/v1/bildirim', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ baslik: 'Deneme bildirimi', metin: 'Bildirimler bu cihazda çalışıyor.', url: '#/ayarlar' }) })).json());
      if (r.hata) throw new Error(r.hata);
      toast(r.gonderilen ? `Bildirim gönderildi (${r.gonderilen} cihaz)` : 'Gönderilemedi: ' + (r.hatalar?.[0] || 'abonelik yok'), r.gonderilen ? 'ok' : 'err');
    } catch (err) { fail(err); }
  };
  $('#bld-kapat').onclick = async () => {
    try { const s = await reg.pushManager.getSubscription(); if (s) { await api.del('push_abonelik', `endpoint=eq.${encodeURIComponent(s.endpoint)}`).catch(() => {}); await s.unsubscribe(); } toast('Bu cihazda bildirimler kapatıldı', 'ok'); bildirimKart(); } catch (err) { fail(err); }
  };
}

async function viewAyarlar() {
  topbar('Ayarlar', { back: !window.matchMedia('(min-width: 900px)').matches });
  const a = await cache.ayarlar(true);
  const ad = isAdmin();
  const tema = yerelAl('ssc_tema', 'acik'), dil = yerelAl('ssc_dil', 'tr');
  $('#view').innerHTML = `
    <div class="card">
      <h2>Görünüm ve dil</h2>
      <div class="grid2">
        <div class="field"><label>Tema</label><div class="seg" id="s-tema">${[['acik', 'Açık'], ['koyu', 'Koyu'], ['sistem', 'Telefona göre']].map(([v, l]) => `<button type="button" data-v="${v}" class="${v === tema ? 'on' : ''}">${l}</button>`).join('')}</div></div>
        <div class="field"><label>Dil / Language</label><div class="seg" id="s-dil" data-cevirme>${[['tr', 'Türkçe'], ['en', 'English']].map(([v, l]) => `<button type="button" data-v="${v}" class="${v === dil ? 'on' : ''}">${l}</button>`).join('')}</div></div>
      </div>
      <p class="tiny" style="margin:0">Bu cihaza özel. Müşteriye giden çıktılar (fiş, ekstre, makbuz) Türkçe kalır.</p>
    </div>
    <div class="card">
      <h2>Firma ve hesaplama</h2>
      <div class="field"><label>Firma adı</label><input class="input" id="s-f" value="${esc(a.firma_adi)}" ${ad ? '' : 'disabled'}></div>
      <div class="grid2">
        <div class="field"><label>Varsayılan KDV oranı (%)</label><input class="input" id="s-k" inputmode="decimal" value="${fmtN(num(a.kdv_orani) * 100)}" ${ad ? '' : 'disabled'}><div class="hint">R siparişlerde kullanılır, siparişte değiştirilebilir</div></div>
        <div class="field"><label>Varsayılan kâr yöntemi</label><div class="seg" id="s-y"><button type="button" data-v="FIFO">FIFO</button><button type="button" data-v="LIFO">LIFO</button></div><div class="hint">Yeni siparişte önceden seçili gelir; her siparişte değiştirilebilir</div></div>
      </div>
      <div class="field"><label>Gönderim şekilleri (her satıra bir tane)</label><textarea class="input" id="s-g" rows="6" ${ad ? '' : 'disabled'}>${esc((a.gonderim_sekilleri || []).join('\n'))}</textarea></div>
      <div class="field"><label>Perakende varsayılan gönderimler (her satıra bir tane)</label><textarea class="input" id="s-p" rows="2" ${ad ? '' : 'disabled'}>${esc((a.perakende_gonderimler || []).join('\n'))}</textarea><div class="hint">Perakende cariye sipariş açılınca ilki otomatik seçilir</div></div>
      ${ad ? '<button class="btn primary" id="s-ok">Ayarları kaydet</button>' : '<p class="tiny">Ayarları sadece yönetici değiştirebilir.</p>'}
    </div>
    <div class="card">
      <h2>İthalat vergi varsayılanları</h2>
      <p class="small muted" style="margin-top:0">Gümrük vergisi oranları ve gözetim bilgisi her ürünün kartında girilir. Ürün kartında KDV ya da gözetim $/kg boş bırakılırsa bu değerler kullanılır.</p>
      <div class="grid2">${[['kdv', 'İthalat KDV %'], ['gozetim_usd_kg', 'Gözetim değeri $/kg']].map(([k, l]) => `<div class="field"><label>${l}</label><input class="input s-it" data-k="${k}" inputmode="decimal" value="${a.ithalat?.[k] !== undefined ? fmtN(a.ithalat[k]) : ''}" ${ad ? '' : 'disabled'}></div>`).join('')}</div>
      ${ad ? '<button class="btn primary" id="s-it-ok">Varsayılanları kaydet</button>' : ''}
    </div>
    ${ad ? `<div class="card" id="ent-kart"><h2>Pazaryeri / ödeme entegrasyonları</h2><div class="loading" style="padding:14px"><div class="spinner"></div></div></div>` : ''}
    <div class="card">
      <h2>Yedekler</h2>
      <p class="small muted" style="margin-top:0">Her gece 03:00'te tüm veriler otomatik yedeklenir: Excel'in ilk sayfaları okunur özetlerdir, “T_” ile başlayan sayfalarda programdaki <b>her tablonun her sütunu</b> eksiksiz durur (platform siparişleri, PayTR işlemleri, iade bilgileri, eşleştirmeler dahil). Ayrıca programa geri yüklemek için eksiksiz bir JSON kopyası, veritabanı yapısı (Yapı) ve programın kodu (Kod) alınır; bu dosyalarla program sıfırdan kurulabilir. Güvenlik için yalnızca API anahtarları/şifreleri yedeğe yazılmaz. Son 7 günün yedeği saklanır.</p>
      <div id="yd-list"><div class="loading" style="padding:14px"><div class="spinner"></div></div></div>
      <div class="btn-row" style="margin-top:10px">
        ${ad ? `<button class="btn" id="s-now">${icon('inbox')}Şimdi yedek al</button>` : ''}
        <button class="btn green" id="s-bk">${icon('download')}Anlık Excel indir</button>
      </div>
      ${ad ? `<label class="check" style="margin-top:12px"><input type="checkbox" id="s-cy" ${cihazYedekAcik() ? 'checked' : ''}> <span>Bu cihaza da günlük yedek kaydet <span class="tiny">(bilgisayar o günün yedeğini iCloud'daki Belgeler › GRADDE Yedekler klasörüne indirmediyse, uygulama açılınca ana sayfada tek dokunuşla aynı klasöre kaydetmeniz hatırlatılır; Excel + JSON + veritabanı yapısı + program kodu)</span></span></label>` : ''}
    </div>
    <div class="card" id="bld-kart">
      <h2>Bildirimler</h2>
      <p class="small muted" style="margin:0 0 10px">Müşteriden ödeme geldiğinde, platform siparişi, çek, stok, ithalat ve diğer hareketlerde bu cihaza anlık bildirim gelir. Hangi bildirimlerin geleceğini aşağıdan seçersiniz. Her cihazda (telefon, bilgisayar) ayrı ayrı açılır.</p>
      <div id="bld-durum" class="small" style="margin-bottom:10px"></div>
      <div class="btn-row"><button class="btn primary" id="bld-ac">${icon('inbox')}Bu cihazda bildirimleri aç</button><button class="btn" id="bld-test">Deneme bildirimi gönder</button><button class="btn" id="bld-kapat">Bu cihazda kapat</button></div>
      <div id="bld-sec"></div>
    </div>
    <div class="card">
      <h2>Hesap</h2>
      <div class="kv"><span class="k">Kullanıcı</span><span>${esc(state.profil?.ad || '')}</span><span class="k">E-posta</span><span>${esc(api.session?.user?.email || '')}</span><span class="k">Yetki</span><span>${ad ? 'Yönetici' : 'Personel'}</span></div>
      <button class="btn red" id="s-out" style="margin-top:14px">${icon('logout')}Çıkış yap</button>
    </div>
    <p class="tiny" style="text-align:center">Sipariş • Stok • Cari · v${APP_V}</p>`;
  bildirimKart();
  let yon = a.maliyet_yontemi;
  const sy = () => $$('#s-y button').forEach((b) => b.classList.toggle('on', b.dataset.v === yon));
  sy(); $('#s-y').onclick = (e) => { if (!ad) return; const b = e.target.closest('button'); if (b) { yon = b.dataset.v; sy(); } };
  $('#s-ok')?.addEventListener('click', async (e) => {
    const k = parseNum($('#s-k').value) / 100;
    if (isNaN(k) || k < 0 || k >= 1) return toast('KDV oranı 0–99 arasında olmalı', 'err');
    const lines = (s) => $(s).value.split('\n').map((x) => x.trim()).filter(Boolean);
    try {
      await busy(e.currentTarget, () => api.update('ayarlar', 'id=eq.1', { firma_adi: $('#s-f').value.trim() || 'Firmam', kdv_orani: k, maliyet_yontemi: yon, gonderim_sekilleri: lines('#s-g'), perakende_gonderimler: lines('#s-p'), guncelleme: new Date().toISOString() }));
      await cache.ayarlar(true); state.ui.rapor = null; toast('Ayarlar kaydedildi', 'ok'); render();
    } catch (err) { fail(err); }
  });
  $('#s-bk').onclick = (e) => busy(e.currentTarget, yedekAl).catch(fail);
  if ($('#s-cy')) $('#s-cy').onchange = (e) => { try { localStorage.setItem('ssc_cihaz_yedek_ac', e.target.checked ? '1' : '0'); } catch {} toast(e.target.checked ? 'Bu cihazda yedek hatırlatması açık' : 'Bu cihazda yedek hatırlatması kapalı', 'ok'); };
  $('#s-it-ok')?.addEventListener('click', async (e) => {
    const it = {}; let bad = false;
    $$('.s-it').forEach((i) => { if (!i.value.trim()) return; const v = parseNum(i.value); if (isNaN(v) || v < 0) bad = true; else it[i.dataset.k] = v; });
    if (bad) return toast('Tüm alanlara geçerli sayı girin', 'err');
    try { await busy(e.currentTarget, () => api.update('ayarlar', 'id=eq.1', { ithalat: it })); await cache.ayarlar(true); toast('Kaydedildi', 'ok'); } catch (err) { fail(err); }
  });
  const yedekListe = async () => {
    const el = $('#yd-list'); if (!el) return;
    if (!ad) { el.innerHTML = '<p class="tiny">Yedekleri sadece yönetici görebilir.</p>'; return; }
    try {
      const r = await api.raw('storage/v1/object/list/yedekler', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ prefix: '', limit: 100, sortBy: { column: 'name', order: 'desc' } }) });
      const lj = await r.json(); if (!Array.isArray(lj)) throw new Error(lj?.message || lj?.error || 'liste okunamadı');
      const hepsiYd = lj.filter((o) => /^yedek-\d{4}-\d{2}-\d{2}\.(xlsx|json|sql|zip)$/.test(o.name));
      const ls = hepsiYd.filter((o) => o.name.endsWith('.xlsx')).map((o) => ({ ...o, js: hepsiYd.find((j) => j.name === o.name.replace('.xlsx', '.json')), sq: hepsiYd.find((j) => j.name === o.name.replace('.xlsx', '.sql')), kz: hepsiYd.find((j) => j.name === o.name.replace('.xlsx', '.zip')) }));
      el.innerHTML = ls.length ? `<div class="list" style="box-shadow:none;border:1px solid var(--line);margin:0">${ls.map((o) => `<div class="row" style="cursor:default">
          <div class="main-col"><div class="t">${fmtD(o.name.slice(6, 16))}</div><div class="st">${esc(o.name)} · ${o.metadata?.size ? fmtN(Math.round(o.metadata.size / 1024)) + ' KB' : ''}</div></div>
          <div class="btn-row" style="margin:0;flex-wrap:nowrap">${o.js ? `<button class="btn sm" data-yd="${esc(o.js.name)}" title="Programa geri yükleme için eksiksiz kopya">JSON</button>` : ''}${o.sq ? `<button class="btn sm" data-yd="${esc(o.sq.name)}" title="Veritabanı yapısı: tablolar, hesap fonksiyonları, kurallar (veri içermez)">Yapı</button>` : ''}${o.kz ? `<button class="btn sm" data-yd="${esc(o.kz.name)}" title="Programın kodu (ekranlar ve platform bağlantıları), o günkü hali">Kod</button>` : ''}<button class="btn sm" data-yd="${esc(o.name)}">${icon('download')}Excel</button></div></div>`).join('')}</div>`
        : '<p class="tiny">Henüz otomatik yedek yok; ilki bu gece alınacak.</p>';
      $$('[data-yd]', el).forEach((b) => b.onclick = () => busy(b, async () => {
        const name = b.dataset.yd;
        const blob = await (await api.raw(`storage/v1/object/yedekler/${encodeURIComponent(name)}`)).blob();
        const file = new File([blob], name, { type: name.endsWith('.json') ? 'application/json' : name.endsWith('.sql') ? 'text/plain' : name.endsWith('.zip') ? 'application/zip' : 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
        const ios = /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
        if (ios && navigator.canShare && navigator.canShare({ files: [file] })) { try { await navigator.share({ files: [file], title: name }); } catch (e) { if (e.name !== 'AbortError') throw e; } return; }
        const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; document.body.appendChild(a); a.click();
        setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
      }).catch(fail));
    } catch (e) { el.innerHTML = `<p class="tiny" style="color:var(--red)">Yedek listesi alınamadı: ${esc(e.message)}</p>`; }
  };
  yedekListe();
  if (ad) entegrasyonKart();
  $('#s-tema').onclick = (e) => { const b = e.target.closest('button'); if (!b) return; try { localStorage.setItem('ssc_tema', b.dataset.v); } catch {} $$('#s-tema button').forEach((x) => x.classList.toggle('on', x === b)); temaUygula(); };
  $('#s-dil').onclick = (e) => { const b = e.target.closest('button'); if (!b || b.dataset.v === yerelAl('ssc_dil', 'tr')) return; try { localStorage.setItem('ssc_dil', b.dataset.v); } catch {} location.reload(); };
  $('#s-now')?.addEventListener('click', (e) => busy(e.currentTarget, async () => {
    const r = await (await api.raw('functions/v1/gunluk-yedek', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}' })).json();
    toast(`Yedek alındı: ${r.dosya}`, 'ok'); yedekListe();
  }).catch(fail));
  $('#s-out').onclick = async () => { if (await confirmBox('Çıkış yapılsın mı?', 'Tekrar girmek için e-posta ve şifreniz gerekecek.', 'Çıkış yap', true)) { await api.logout(); Object.assign(state, { profil: null, ayarlar: null, urunler: null, cariler: null, ui: {} }); location.hash = '#/'; render(); } };
}

/* ------------------------------------------------------------------ */
/* Excel yedek (kutuphanesiz .xlsx yazici)                              */
/* ------------------------------------------------------------------ */
/* Pazaryeri / odeme kurulusu entegrasyonlari: anahtarlar sadece yazilir, uygulamadan geri okunamaz */
const ENT_ALAN = {
  PayTR: [['merchant_id', 'Mağaza no (merchant_id)'], ['merchant_key', 'Mağaza parola (merchant_key)'], ['merchant_salt', 'Mağaza gizli anahtar (merchant_salt)']],
  'PayTR 2': [['merchant_id', 'Mağaza no (merchant_id)'], ['merchant_key', 'Mağaza parola (merchant_key)'], ['merchant_salt', 'Mağaza gizli anahtar (merchant_salt)']],
  Trendyol: [['seller_id', 'Satıcı ID'], ['api_key', 'API key'], ['api_secret', 'API secret']],
  Hepsiburada: [['merchant_id', 'Mağaza ID'], ['servis_anahtari', 'Servis anahtarı'], ['kullanici_adi', 'Entegratör kullanıcı adı']],
  'Koçtaş': [['api_key', 'API anahtarı']],
  N11: [['api_key', 'API anahtarı (App Key)'], ['api_secret', 'API şifresi (App Secret)']],
  'gradde.com.tr': [['yetki_kodu', 'Web servis yetki kodu']],
  'eviyeshop.com': [['yetki_kodu', 'Web servis yetki kodu']],
  'İşbaşı': [['api_key', 'API anahtarı (APIKEY)'], ['kullanici', 'İşbaşı kullanıcı e-postası'], ['sifre', 'İşbaşı şifresi'], ['sunucu', 'Sunucu adresi (boş = test ortamı)'], ['kargo_vkn', 'Kargo firması VKN'], ['site', 'Web sitesi (örn. www.gradde.com.tr)']]
};
const ENT_ACIK = ['merchant_id', 'seller_id', 'kullanici_adi', 'kullanici', 'sunucu', 'kargo_vkn', 'site']; // sifre olmayan, yazilirken gorunen alanlar
const SITE = ['gradde.com.tr', 'eviyeshop.com'];
const SADECE_SIPARIS = ['N11', 'gradde.com.tr', 'eviyeshop.com']; // odeme cekilmez, sadece siparis
const ENT_NOT = {
  PayTR: 'PayTR Mağaza Paneli → <b>Destek &amp; Kurulum → Entegrasyon Bilgileri</b> (Mağaza No, Mağaza Parola, Mağaza Gizli Anahtar). Gün içinde 2 saatte bir (07:15–19:15) ödeme özeti ve kart işlemleri çekilir; yatacak paralar tarihleriyle Ödemeler’e eklenir, yatanlar “tahsil edildi” olur. Otomatik veri gelince elle girilmiş gelecek PayTR kayıtları silinir.',
  'PayTR 2': 'İkinci PayTR mağazanızın bilgileri (aynı yerden). Ödemeler’de “PayTR … · 2. hesap” olarak görünür.',
  Hepsiburada: 'Hepsiburada satıcı paneli → Hesabım → <b>Entegrasyon → Entegratör Bilgileri</b>: Mağaza ID, entegratör kartındaki <b>Servis Anahtarı</b> ve o entegratörün kullanıcı adı (…_dev). Vadesi gelecek hakedişler (satış − komisyon/kargo vb.) günlük toplanarak eklenir.',
  'Koçtaş': 'Koçtaş satıcı paneli (koctas.mirakl.net) → sağ üstte profil simgesi → <b>Kişisel ayarlar → API anahtarı</b> → “Yeni bir anahtar oluştur” → Panoya kopyala. Ödenecek hakedişler Ödemeler’e eklenir.',
  N11: 'N11 satıcı panelindeki <b>API Hesapları</b> bölümünden API anahtarı ve API şifresi. Siparişler diğer platformlar gibi 2 dakikada bir çekilir; satış tutarı satıcı fatura tutarıdır, kesintiler (komisyon + pazarlama + hizmet bedeli, KDV’li) N11’in verdiği oranlardan hesaplanır.',
  'gradde.com.tr': 'Ticimax yönetim paneli → <b>Ayarlar → Entegrasyon → Web Servisleri</b> → web servisi etkinleştirip <b>yetki kodunu</b> kopyalayın. Siteye gelen siparişler 2 dakikada bir çekilir, ürünler stok koduyla eşleşir. Ödemeyi bekleyen (havale, onay bekleyen) siparişler ödeme gelince aktarılır.',
  'eviyeshop.com': 'eviyeshop.com’un Ticimax panelinden, aynı yerden (<b>Ayarlar → Entegrasyon → Web Servisleri</b>) yetki kodu. Siparişler “eviyeshop.com” etiketiyle ayrı görünür.',
  Trendyol: 'Trendyol satıcı paneli → Hesap Bilgileri → <b>Entegrasyon Bilgileri</b>. Teslim edilen siparişlerin vade tarihleri ve net hakedişleri günlük toplanarak eklenir.',
  'İşbaşı': 'Logo’nun e-postayla gönderdiği <b>APIKEY</b>, İşbaşı yönetici e-postanız ve şifreniz. Sunucu adresini boş bırakırsanız <b>test ortamı</b> kullanılır (faturalar GİB’e gitmez); canlıya geçerken Logo’nun verdiği adresi yazın. İnternet satışı (site) faturalarında taşıyan kargo firmasının VKN’si zorunludur; Aras Kargo faturanızın üstünde yazar. Faturayı sipariş sayfasındaki <b>Fatura kes</b> düğmesi keser; müşteri e-Fatura mükellefiyse e-Fatura, değilse e-Arşiv olur.'
};
async function entegrasyonKart() {
  const el = $('#ent-kart'); if (!el) return;
  let ent, alan;
  try { [ent, alan] = await Promise.all([api.get('entegrasyonlar', 'select=platform,aktif,son_calisma,son_durum,son_adet,son_yanit&order=platform'), api.rpc('entegrasyon_alanlar')]); }
  catch (e) { el.innerHTML = `<h2>Pazaryeri / ödeme entegrasyonları</h2><p class="tiny" style="color:var(--red)">${esc(e.message)}</p>`; return; }
  const dolu = Object.fromEntries((Array.isArray(alan) ? alan : []).map((a) => [a.platform, new Set(a.alanlar || [])]));
  const sira = ['PayTR', 'PayTR 2', 'Trendyol', 'Hepsiburada', 'Koçtaş', 'N11', 'gradde.com.tr', 'eviyeshop.com', 'İşbaşı'];
  const ENT_AD = { PayTR: 'PayTR · 1. hesap', 'PayTR 2': 'PayTR · 2. hesap', 'İşbaşı': 'Logo İşbaşı · e-Fatura / e-Arşiv' };
  el.innerHTML = `<h2>Pazaryeri / ödeme entegrasyonları</h2>
    <p class="small muted" style="margin-top:0">Bilgiler güvenli saklanır ve buradan geri okunamaz; değiştirmek için yenisini yazmanız yeterli, boş bıraktığınız alan eskisini korur.</p>
    ${sira.map((pl) => { const e = ent.find((x) => x.platform === pl) || {}; const f = ENT_ALAN[pl]; return `<div class="ent" data-pl="${pl}" style="border:1px solid var(--line);border-radius:12px;padding:12px;margin-bottom:10px">
      <div style="display:flex;justify-content:space-between;align-items:center;gap:8px"><b>${ENT_AD[pl] || pl}</b>${pl === 'İşbaşı' ? `<span class="badge ${dolu[pl]?.has('api_key') ? (String(e.son_yanit?.giris?.base || '-test.').includes('-test.') ? 'b-orange' : 'b-green') : ''}">${dolu[pl]?.has('api_key') ? (String(e.son_yanit?.giris?.base || '-test.').includes('-test.') ? 'TEST ortamı' : 'CANLI · faturalar GİB’e gider') : 'bilgiler bekleniyor'}</span>` : f && !SADECE_SIPARIS.includes(pl) ? `<label class="check" style="margin:0"><input type="checkbox" class="ent-ak" ${e.aktif ? 'checked' : ''}> Otomatik çalışsın</label>` : SADECE_SIPARIS.includes(pl) ? `<span class="badge ${dolu[pl]?.size ? 'b-green' : ''}">${dolu[pl]?.size ? 'siparişler otomatik çekiliyor' : 'yetki kodu bekleniyor'}</span>` : '<span class="badge">yakında</span>'}</div>
      ${f ? `<p class="tiny" style="margin:6px 0 10px">${ENT_NOT[pl]}</p>
        <div class="grid3">${f.map(([k, l]) => `<div class="field"><label>${l}</label><input class="input ent-in" data-k="${k}" type="${ENT_ACIK.includes(k) ? 'text' : 'password'}" autocomplete="off" placeholder="${dolu[pl]?.has(k) ? 'kayıtlı ✓ (değiştirmek için yazın)' : 'girin'}"></div>`).join('')}</div>
        <div class="btn-row" style="margin-top:4px"><button class="btn sm primary ent-kay">Kaydet</button>${pl === 'İşbaşı' ? '<button class="btn sm ent-dene">Bağlantıyı dene</button>' : !SADECE_SIPARIS.includes(pl) ? '<button class="btn sm ent-cal">Şimdi çalıştır</button>' : ''}</div>
        <div class="tiny ent-dur" style="margin-top:8px">${SADECE_SIPARIS.includes(pl) ? (() => { const sy = e.son_yanit?.siparis; if (!sy) return dolu[pl]?.size ? 'İlk çekim 2 dakika içinde yapılır.' : 'Henüz çalışmadı'; const hata = /hata/i.test(sy.durum || ''); return `Son sipariş çekimi: ${fmtD(String(sy.zaman).slice(0, 10))} ${String(new Date(sy.zaman).toTimeString()).slice(0, 5)} · <span style="color:${hata ? 'var(--red)' : 'var(--green)'}">${esc(sy.durum || '')}</span>`; })() : e.son_calisma ? `Son çalışma: ${fmtD(String(e.son_calisma).slice(0, 10))} ${String(new Date(e.son_calisma).toTimeString()).slice(0, 5)} · <span style="color:${String(e.son_durum || '').startsWith('Hata') ? 'var(--red)' : 'var(--green)'}">${esc(e.son_durum || '')}</span>` : 'Henüz çalışmadı'}</div>`
      : `<p class="tiny" style="margin:6px 0 0">${pl} için ödeme tarihlerini veren servis doğrulanınca eklenecek. O zamana kadar ödemeleri Ödemeler → Platform ile girebilirsiniz.</p>`}
    </div>`; }).join('')}`;
  $$('.ent', el).forEach((box) => {
    const pl = box.dataset.pl; if (!ENT_ALAN[pl]) return;
    const kaydet = async () => {
      const ayar = {}; $$('.ent-in', box).forEach((i) => { if (i.value.trim()) ayar[i.dataset.k] = i.value.trim(); });
      const r = await api.rpc('entegrasyon_kaydet', { p_platform: pl, p_aktif: $('.ent-ak', box)?.checked ?? false, p_ayar: ayar });
      return r || {};
    };
    $('.ent-kay', box).onclick = (e) => busy(e.currentTarget, async () => { const r = await kaydet(); const eks = ENT_ALAN[pl].filter(([k]) => !r[k]).map(([, l]) => l); toast(eks.length ? `Kaydedildi; eksik: ${eks.join(', ')}` : `${ENT_AD[pl] || pl} bilgileri kaydedildi`, eks.length ? 'err' : 'ok'); entegrasyonKart(); }).catch(fail);
    if ($('.ent-dene', box)) $('.ent-dene', box).onclick = (e) => busy(e.currentTarget, async () => {
      if ($$('.ent-in', box).some((i) => i.value.trim())) await kaydet();
      const r = await (await api.raw('functions/v1/isbasi-fatura', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ eylem: 'test' }) })).json();
      toast(r.ok ? r.mesaj : `İşbaşı: ${r.hata || 'yanıt alınamadı'}`, r.ok ? 'ok' : 'err');
      entegrasyonKart();
    }).catch(fail);
    if ($('.ent-cal', box)) $('.ent-cal', box).onclick = (e) => busy(e.currentTarget, async () => {
      if ($$('.ent-in', box).some((i) => i.value.trim())) await kaydet();
      const r = await (await api.raw('functions/v1/platform-odemeler', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ platform: pl }) })).json();
      const s = r.sonuc?.[pl];
      if (s?.hata) toast(`${ENT_AD[pl] || pl}: ${s.hata}`, 'err'); else if (s) toast(`${ENT_AD[pl] || pl}: ${s.gun} ödeme günü, toplam ${fmtTL(s.toplam)} Ödemeler’e işlendi`, 'ok'); else toast(r.hata || 'Yanıt alınamadı', 'err');
      entegrasyonKart();
    }).catch(fail);
  });
}

/* ------------------------------------------------------------------ */
/* PayTR tahsilatlari: kart odemelerini cariye tahsilat olarak isle      */
/* ------------------------------------------------------------------ */
/* ------------------------------------------------------------------ */
/* PLATFORM SIPARISLERI (Hepsiburada / Trendyol / Koctas)               */
/* ------------------------------------------------------------------ */
const PL_RENK = { Hepsiburada: '#ff6000', Trendyol: '#f27a1a', 'Koçtaş': '#c8102e', N11: '#5b2d90', 'gradde.com.tr': '#1f6feb', 'eviyeshop.com': '#0f8a6c' };
const plBadge = (p) => `<span class="badge" style="background:${PL_RENK[p] || 'var(--brand)'};color:#fff">${esc(p)}</span>`;
const PL_DURUM = { 'Onay bekliyor': 'b-red', 'Aktarıldı': 'b-green', 'Eşleşmedi': 'b-red', 'Hata': 'b-red', 'Bekliyor': 'b-orange', 'Eski': '', 'İptal': '' };
const plDurumBadge = (p) => `<span class="badge ${PL_DURUM[p.durum] || ''}">${p.durum === 'Eski' ? 'Programda yok' : p.durum === 'Aktarıldı' && p.elle ? 'Elle girilene bağlı' : esc(p.durum)}</span>`;
const IADE_RENK = { 'İade talebi': 'b-orange', 'Talep bekliyor': 'b-orange', 'Kabul edildi': 'b-red', 'Teslim edilemedi': 'b-red', 'Reddedildi': '' };
const plIadeBadge = (p) => (p.iade_teslim && p.iade_durum !== 'Kabul edildi' ? ' <span class="badge b-green">İade teslim alındı</span>' : p.iade_durum ? ` <span class="badge ${IADE_RENK[p.iade_durum] || ''}">${p.iade_durum === 'Kabul edildi' ? 'İade edildi' : p.iade_durum === 'Reddedildi' ? 'İade reddedildi' : p.iade_durum === 'Talep bekliyor' ? 'Talep: işlem bekliyor' : esc(p.iade_durum)}</span>` : '');
const plKargoDurum = (p) => p.teslim_tarihi ? `Teslim edildi ${fmtD(p.teslim_tarihi)}` : p.sevk_tarihi ? `Kargoda · ${fmtD(p.sevk_tarihi)}` : p.durum === 'İptal' ? 'İptal' : 'Kargoya verilmedi';

/* Code 128 barkod (SVG) */
const C128 = '212222 222122 222221 121223 121322 131222 122213 122312 132212 221213 221312 231212 112232 122132 122231 113222 123122 123221 223211 221132 221231 213212 223112 312131 311222 321122 321221 312212 322112 322211 212123 212321 232121 111323 131123 131321 112313 132113 132311 211313 231113 231311 112133 112331 132131 113123 113321 133121 313121 211331 231131 213113 213311 213131 311123 311321 331121 312113 312311 332111 314111 221411 431111 111224 111422 121124 121421 141122 141221 112214 112412 122114 122411 142112 142211 241211 221114 413111 241112 134111 111242 121142 121241 114212 124112 124211 411212 421112 421211 212141 214121 412121 111143 111341 131141 114113 114311 411113 411311 113141 114131 311141 411131 211412 211214 211232 2331112'.split(' ');
function c128Desen(t) {
  t = String(t || '').trim(); if (!t) return '';
  let kod;
  if (/^\d+$/.test(t) && t.length % 2 === 0) { kod = [105]; for (let i = 0; i < t.length; i += 2) kod.push(+t.slice(i, i + 2)); }
  else { kod = [104]; for (const ch of t) { const c = ch.charCodeAt(0) - 32; if (c < 0 || c > 94) return ''; kod.push(c); } }
  kod.push(kod.reduce((a, v, i) => a + (i ? v * i : v), 0) % 103, 106);
  return kod.map((v) => C128[v]).join('');
}
function barkodSvg(t) {
  const w = c128Desen(t); if (!w) return '';
  let x = 10, bars = '';
  for (let i = 0; i < w.length; i++) { const n = +w[i]; if (i % 2 === 0) bars += `<rect x="${x}" y="0" width="${n}" height="60"/>`; x += n; }
  return `<svg class="barkod" viewBox="0 0 ${x + 10} 60" preserveAspectRatio="none" role="img" aria-label="Barkod ${esc(t)}"><rect width="${x + 10}" height="60" fill="#fff"/><g fill="#000">${bars}</g></svg>`;
}


const PL_KART = {};
const etiketVar = (p) => p.durum !== 'İptal' && !p.teslim_tarihi && (p.platform === 'Hepsiburada' ? !!p.paket_no : p.platform === 'Trendyol' ? !!p.kargo_takip : p.platform === 'N11' ? !!p.paket_no : !SADECE_SIPARIS.includes(p.platform));
const b64Blob = (b, tip) => { const s = atob(b); const u = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) u[i] = s.charCodeAt(i); return new Blob([u], { type: tip }); };
/* N11 etiketi: N11 API etiket vermez; kargo barkod / kampanya numarasi (paket no) ile 100x100 mm etiket cizilir */
function n11EtiketCanvas(p) {
  const W = 1200, pad = 48;
  const cv = document.createElement('canvas'); cv.width = W; cv.height = W;
  const x = cv.getContext('2d');
  const F = (w, sz) => `${w} ${sz}px -apple-system, "Segoe UI", Roboto, Helvetica, Arial, sans-serif`;
  const kes = (t, w) => { t = String(t ?? ''); while (x.measureText(t).width > w && t.length > 3) t = t.slice(0, -2); return t; };
  const sar = (t, w, max) => { const out = []; let cur = ''; for (const k of String(t || '').split(/\s+/).filter(Boolean)) { const d = cur ? cur + ' ' + k : k; if (x.measureText(d).width > w && cur) { out.push(cur); cur = k; } else cur = d; } if (cur) out.push(cur); if (out.length > max) { out.length = max; out[max - 1] = kes(out[max - 1] + '…', w); } return out; };
  x.fillStyle = '#fff'; x.fillRect(0, 0, W, W);
  x.strokeStyle = '#000'; x.lineWidth = 6; x.strokeRect(12, 12, W - 24, W - 24);
  x.fillStyle = '#000'; x.textBaseline = 'middle';
  x.font = F(900, 64); x.fillText('n11', pad, 80);
  x.textAlign = 'right'; x.font = F(900, 56); x.fillText(kes((p.kargo_firma || 'Kargo').toLocaleUpperCase('tr-TR'), 760), W - pad, 80); x.textAlign = 'left';
  const cizgi = (y) => { x.lineWidth = 4; x.beginPath(); x.moveTo(12, y); x.lineTo(W - 12, y); x.stroke(); };
  cizgi(140);
  const kod = String(p.paket_no || '');
  const des = c128Desen(kod);
  if (des) {
    const top = [...des].reduce((a, n) => a + +n, 0);
    const mw = Math.max(2, Math.floor((W - 2 * pad - 40) / top)), bw = top * mw;
    let bx = Math.round((W - bw) / 2);
    for (let i = 0; i < des.length; i++) { const n = +des[i] * mw; if (i % 2 === 0) x.fillRect(bx, 175, n, 250); bx += n; }
  }
  x.textAlign = 'center'; x.font = F(800, 48); x.fillText(kod.replace(/(\d{3})(?=\d)/g, '$1 '), W / 2, 470); x.textAlign = 'left';
  x.font = F(500, 26); x.textAlign = 'center'; x.fillText('Kargo barkod / kampanya no', W / 2, 512); x.textAlign = 'left';
  cizgi(545);
  let y = 590;
  x.font = F(700, 28); x.fillText('ALICI', pad, y); y += 54;
  x.font = F(900, 56); x.fillText(kes(p.alici || p.musteri || '', W - 2 * pad), pad, y); y += 62;
  x.font = F(600, 38);
  sar(p.adres || p.sehir || '', W - 2 * pad, 4).forEach((l) => { x.fillText(l, pad, y); y += 46; });
  if (p.telefon) { x.font = F(700, 38); x.fillText(`Tel: ${p.telefon}`, pad, y); y += 46; }
  y = Math.max(y + 6, 900); cizgi(y - 26);
  x.font = F(700, 26); x.fillText('GÖNDEREN', pad, y + 8);
  x.font = F(800, 34); x.fillText(kes(state.ayarlar?.firma_adi || '', W - 2 * pad - 200), pad + 190, y + 8);
  y += 56;
  x.font = F(700, 30); x.fillText(kes(`Sipariş ${p.siparis_no}${p.fis_no ? ` · Fiş ${p.fis_no}` : ''}`, W - 2 * pad), pad, y); y += 44;
  x.font = F(500, 28);
  sar((p.satirlar || []).map((l) => `${num(l.miktar) > 1 ? fmtN(l.miktar) + '× ' : ''}${l.kod || l.ad}`).join(', '), W - 2 * pad, 3).forEach((l) => { if (y < W - 40) { x.fillText(l, pad, y); y += 38; } });
  return cv;
}
const MM100 = 283.46; // 100 mm, pt
// tek siparisin etiket(ler)i: [{ pdf: Uint8Array }] ya da [{ cv }]
async function etiketParcalari(p) {
  if (p.platform === 'N11') { await cache.ayarlar(); return [{ cv: n11EtiketCanvas(p) }]; }
  const r = await (await api.raw('functions/v1/kargo-etiket', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ id: p.id }) })).json();
  if (r.hata) throw new Error(r.hata);
  return (r.dosyalar || []).map((b) => ({ pdf: new Uint8Array(atob(b).split('').map((c) => c.charCodeAt(0))) }));
}
let PDFLIB;
function pdfKutuphane() {
  if (window.PDFLib) return Promise.resolve(window.PDFLib);
  return PDFLIB ||= new Promise((res, rej) => { const sc = document.createElement('script'); sc.src = 'vendor/pdf-lib.min.js'; sc.onload = () => res(window.PDFLib); sc.onerror = () => { PDFLIB = null; rej(new Error('PDF birleştirici yüklenemedi; internet bağlantısını kontrol edin.')); }; document.head.appendChild(sc); });
}
// parcalari tek PDF'te birlestirir
async function etiketBirlestir(parcalar) {
  if (parcalar.length === 1 && parcalar[0].pdf) return new Blob([parcalar[0].pdf], { type: 'application/pdf' });
  if (parcalar.length === 1 && parcalar[0].cv) return canvasPdf(parcalar[0].cv, MM100);
  const { PDFDocument } = await pdfKutuphane();
  const out = await PDFDocument.create();
  for (const par of parcalar) {
    if (par.pdf) { const d = await PDFDocument.load(par.pdf, { ignoreEncryption: true }); (await out.copyPages(d, d.getPageIndices())).forEach((pg) => out.addPage(pg)); }
    else { const jpg = await out.embedJpg(par.cv.toDataURL('image/jpeg', 0.95)); const pg = out.addPage([MM100, MM100 * par.cv.height / par.cv.width]); pg.drawImage(jpg, { x: 0, y: 0, width: pg.getWidth(), height: pg.getHeight() }); }
  }
  return new Blob([await out.save()], { type: 'application/pdf' });
}
function etiketPdfGoster(pdf, ad, baslik, not = '') {
  const ios = /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  const url = URL.createObjectURL(pdf);
  modal({
    title: baslik, wide: true,
    body: `${not}${ios ? '<p class="small muted" style="margin-top:0">Yazdırmak için “Paylaş / Yazdır”a basın, menüden <b>Yazdır</b>’ı seçin.</p>' : ''}<div style="border:1px solid var(--line);border-radius:12px;overflow:hidden;background:#fff"><iframe src="${url}#toolbar=0&view=FitH" style="width:100%;height:60vh;border:0;background:#fff"></iframe></div>`,
    foot: `${!ios ? `<button class="btn" id="et-print">${icon('print')}Yazdır</button>` : ''}<button class="btn primary" id="et-dl">${icon('download')}PDF indir</button>${navigator.canShare ? `<button class="btn" id="et-share">Paylaş${ios ? ' / Yazdır' : ''}</button>` : ''}`,
    onMount: (m) => {
      $('#et-dl', m.el).onclick = () => { const a = document.createElement('a'); a.href = URL.createObjectURL(pdf); a.download = ad; document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1000); };
      $('#et-print', m.el)?.addEventListener('click', () => { const w = window.open(URL.createObjectURL(pdf), '_blank'); if (w) setTimeout(() => { try { w.print(); } catch { /* */ } }, 800); else $('#et-dl', m.el).click(); });
      $('#et-share', m.el)?.addEventListener('click', async () => {
        try { const file = new File([pdf], ad, { type: 'application/pdf' }); if (navigator.canShare({ files: [file] })) await navigator.share({ files: [file], title: ad }); else $('#et-dl', m.el).click(); }
        catch (e) { if (e.name !== 'AbortError') fail(e); }
      });
    }
  });
}
async function etiketGoster(p, btn) {
  if (!p) return;
  let pdf;
  try {
    const yuk = async () => etiketBirlestir(await etiketParcalari(p));
    pdf = btn ? await busy(btn, yuk) : await yuk();
  } catch (err) { modal({ title: 'Kargo etiketi alınamadı', body: `<p style="margin:0">${esc(err.message || String(err))}</p>`, foot: '<button class="btn primary" data-close>Tamam</button>' }); return; }
  etiketPdfGoster(pdf, `Etiket-${p.platform}-${p.siparis_no}.pdf`, `Kargo etiketi · ${p.siparis_no}`,
    p.platform === 'N11' ? '<p class="tiny" style="margin-top:0">N11 etiketi programda hazırlanır: barkod, N11’in bu paket için verdiği kargo barkod / kampanya numarasıdır. Etiketi 10×10 cm basın.</p>' : '');
}
// toplu etiket: kargoya verilmemis siparisler
function topluEtiket(data) {
  const aday = data.filter((p) => etiketVar(p) && !p.sevk_tarihi && !p.iade_durum && p.durum !== 'Onay bekliyor')
    .sort((a, b) => String(a.son_kargo || a.tarih).localeCompare(String(b.son_kargo || b.tarih)));
  if (!aday.length) { toast('Kargoya verilmeyi bekleyen, etiketi alınabilen sipariş yok'); return; }
  modal({
    title: 'Toplu kargo etiketi', wide: true,
    body: `<p class="tiny" style="margin-top:0">Kargoya henüz verilmemiş siparişler. Seçtiklerinizin etiketleri tek PDF’te, her etiket ayrı sayfada birleşir.</p>
      <label class="check" style="margin:0 0 6px"><input type="checkbox" id="te-hep" checked> <b>Hepsini seç</b> <span class="tiny" id="te-say"></span></label>
      <div class="list" id="te-l">${aday.map((p) => `<label class="row" style="cursor:pointer"><input type="checkbox" class="te-c" value="${p.id}" checked style="width:20px;height:20px;flex:none">
        <div class="main-col"><div class="t">${plBadge(p.platform)} ${esc(p.alici || p.musteri || '–')}</div>
        <div class="st"><span class="num">${esc(p.siparis_no)}</span>${p.fis_no ? `<span>Fiş ${p.fis_no}</span>` : ''}${p.son_kargo ? `<span>son kargo ${fmtD(p.son_kargo)}</span>` : ''}<span>${esc((p.satirlar || []).map((l) => `${num(l.miktar) > 1 ? fmtN(l.miktar) + '× ' : ''}${l.kod || l.ad}`).join(', '))}</span></div></div></label>`).join('')}</div>
      <div id="te-d" class="tiny" style="margin-top:8px"></div>`,
    foot: `<button class="btn" data-close>Vazgeç</button><button class="btn primary" id="te-ok">${icon('print')}PDF oluştur</button>`,
    onMount: (m) => {
      const say = () => { const n = $$('.te-c:checked', m.el).length; $('#te-say', m.el).textContent = `(${n}/${aday.length})`; $('#te-hep', m.el).checked = n === aday.length; };
      say();
      $('#te-hep', m.el).onchange = (e) => { $$('.te-c', m.el).forEach((c) => { c.checked = e.target.checked; }); say(); };
      $$('.te-c', m.el).forEach((c) => { c.onchange = say; });
      $('#te-ok', m.el).onclick = async (e) => {
        const sec = aday.filter((p) => $$('.te-c:checked', m.el).some((c) => +c.value === p.id));
        if (!sec.length) return toast('Sipariş seçin', 'err');
        const btn = e.currentTarget; btn.disabled = true;
        const parca = [], hata = [];
        try {
          for (const [k, p] of sec.entries()) {
            $('#te-d', m.el).textContent = `Etiketler alınıyor… ${k + 1}/${sec.length}`;
            try { parca.push(...await etiketParcalari(p)); } catch (err) { hata.push(`${p.platform} ${p.siparis_no}: ${err.message || err}`); }
          }
          if (!parca.length) { $('#te-d', m.el).innerHTML = `<b style="color:var(--red)">Hiç etiket alınamadı.</b><br>${hata.map(esc).join('<br>')}`; btn.disabled = false; return; }
          $('#te-d', m.el).textContent = 'PDF birleştiriliyor…';
          const pdf = await etiketBirlestir(parca);
          m.close();
          etiketPdfGoster(pdf, `Kargo-etiketleri-${today()}.pdf`, `Kargo etiketleri · ${sec.length - hata.length} sipariş`,
            hata.length ? `<div class="card" style="border-left:4px solid var(--red);margin-bottom:10px"><b>${hata.length} siparişin etiketi alınamadı:</b><div class="tiny">${hata.map(esc).join('<br>')}</div></div>` : '');
        } catch (err) { fail(err); btn.disabled = false; $('#te-d', m.el).textContent = ''; }
      };
    }
  });
}

function platformKart(p, siparisSayfasi = true) {
  const tahmin = !p.kesinti_kesin;
  const kargo = p.kargo_kesinti != null ? num(p.kargo_kesinti) : num(p.kargo_tahmin);
  const net = p.net != null ? num(p.net) : num(p.brut) - num(p.komisyon) - kargo;
  return `<div class="card pl-kart">
    <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap">
      <div>${plBadge(p.platform)} <b class="num" style="margin-left:4px">${esc(p.siparis_no)}</b></div>
      <div class="tiny">${esc(plKargoDurum(p))}${!p.sevk_tarihi && p.durum !== 'İptal' ? sonKargoBadge(p.son_kargo) : ''}</div>
    </div>
    <div class="kv" style="margin-top:12px">
      <span class="k">Kargo firması</span><span>${esc(p.kargo_firma || '–')}</span>
      <span class="k">Takip no</span><span>${p.kargo_takip ? `<b class="num">${esc(p.kargo_takip)}</b> <a href="#" class="tiny pl-kopya" data-v="${esc(p.kargo_takip)}" style="margin-left:6px">kopyala</a>` : '<span class="muted">Henüz kargoya verilmedi</span>'}</span>
      ${p.sevk_tarihi ? `<span class="k">Kargoya verildi</span><span>${fmtD(p.sevk_tarihi)}</span>` : ''}
      ${p.teslim_tarihi ? `<span class="k">Teslim edildi</span><span>${fmtD(p.teslim_tarihi)}</span>` : ''}
      ${p.iade_durum ? `<span class="k">İade</span><span>${plIadeBadge(p)} ${p.iade_tarihi ? fmtD(p.iade_tarihi) : ''}${p.iade_adet ? ` · ${fmtN(p.iade_adet)} adet` : ''}${p.iade_neden ? ` · ${esc(p.iade_neden)}` : ''}${p.iade_teslim ? `<div class="tiny">İade ürünü ${fmtD(p.iade_teslim)} tarihinde teslim alındı: sipariş iptal edildi, stok geri girdi. Para iadesi için platform panelinde iadeyi onaylamayı unutmayın.</div>` : p.iade_durum === 'İade talebi' ? `<div class="tiny">Ürün size geri ulaştığında aşağıdaki düğmeyle işleyin; ayrıca platform panelinde iadeyi onaylayın. Platform onaylarsa program da kendiliğinden işler.</div>${isAdmin() && !p.iade_islendi && p.siparis_id ? `<button class="btn sm green pl-iade-al" data-id="${p.id}" style="margin-top:6px">${icon('inbox')}İade ürünü teslim alındı</button>` : ''}` : p.iade_durum === 'Talep bekliyor' ? `<div class="tiny">Müşteri talebi ${esc(p.platform)} panelinde sizden yanıt bekliyor; yanıtlayınca bu uyarı kalkar.</div>` : ''}</span>` : ''}
      ${p.alici || p.musteri ? `<span class="k">Alıcı</span><span><b>${esc(p.alici || p.musteri)}</b>${p.musteri && p.alici && p.musteri !== p.alici ? ` <span class="tiny">(sipariş veren: ${esc(p.musteri)})</span>` : ''}</span>` : ''}
      ${p.telefon ? `<span class="k">Telefon</span><span><a href="tel:+${esc(String(p.telefon).replace(/\D/g, ''))}">${esc(p.telefon)}</a> <a href="https://wa.me/${esc(String(p.telefon).replace(/\D/g, ''))}" target="_blank" rel="noopener" class="tiny" style="margin-left:6px">WhatsApp</a></span>` : ''}
      ${p.eposta ? `<span class="k">E-posta</span><span><a href="mailto:${esc(p.eposta)}">${esc(p.eposta)}</a></span>` : ''}
      ${p.adres ? `<span class="k">Teslimat adresi</span><span>${esc(p.adres)} <a href="#" class="tiny pl-kopya" data-v="${esc([p.alici || p.musteri, p.adres, p.telefon].filter(Boolean).join('\n'))}" style="margin-left:6px">kopyala</a></span>` : p.sehir ? `<span class="k">Teslimat</span><span>${esc([p.musteri, p.sehir].filter(Boolean).join(' · '))}</span>` : ''}
      ${p.ham?.fatura?.adres || p.ham?.fatura?.firma ? `<span class="k">Fatura</span><span>${esc([p.ham.fatura.firma || p.ham.fatura.ad, p.ham.fatura.vergi_dairesi ? p.ham.fatura.vergi_dairesi + ' VD' : '', p.ham.fatura.adres].filter(Boolean).join(' · '))}</span>` : ''}
      ${p.vergi_no ? `<span class="k">${String(p.vergi_no).length === 11 ? 'TC kimlik no' : 'Vergi no'}</span><span class="num">${esc(p.vergi_no)}</span>` : ''}
    </div>
    ${p.barkod ? `<div class="pl-barkod">${barkodSvg(p.barkod)}<div class="num tiny" style="text-align:center;letter-spacing:2px">${esc(p.barkod)}</div></div>` : ''}
    ${(PL_KART[p.id] = p, '')}${p.kargo_link || etiketVar(p) ? `<div class="btn-row" style="margin-top:10px">${etiketVar(p) ? `<button class="btn sm primary pl-etiket" data-id="${p.id}">${icon('print')}Kargo etiketi</button>` : ''}${p.kargo_link ? `<a class="btn sm" href="${esc(p.kargo_link)}" target="_blank" rel="noopener">${icon('truck')}Kargoyu takip et</a>` : ''}</div>` : ''}
    ${SITE.includes(p.platform) ? `<div class="pl-dokum"><div class="tot"><span>Sipariş tutarı (KDV dahil)</span><b class="num">${fmtTL(p.brut)}</b></div></div>` : `<div class="pl-dokum">
      <div><span>Satış (KDV dahil)</span><b class="num">${fmtTL(p.brut)}</b></div>
      <div><span>Komisyon</span><b class="num">${p.komisyon != null ? '−' + fmtTL(p.komisyon) : '–'}</b></div>
      <div><span>Kargo kesintisi${p.kargo_kesinti == null && p.kargo_tahmin != null ? ' (tahmini, geçmiş siparişlere göre)' : p.kargo_kesinti == null ? ' (henüz belli değil)' : ''}</span><b class="num">${p.kargo_kesinti != null || p.kargo_tahmin != null ? '−' + fmtTL(kargo) : '–'}</b></div>
      <div class="tot"><span>Size kalan</span><b class="num">${fmtTL(net)}</b></div>
    </div>`}
    ${p.elle && siparisSayfasi ? `<div class="tiny" style="margin-top:8px">Bu sipariş elle girilmişti; platform siparişine bağlandı. Tutarına dokunulmaz, kargo ve iptal bilgisi buradan izlenir.${isAdmin() ? ` <a href="#" class="pl-ayir" data-id="${p.id}">Bağlantıyı kaldır</a>` : ''}</div>` : ''}
    ${p.kargo_kesinti == null && !p.elle && siparisSayfasi && p.durum === 'Aktarıldı' && !SITE.includes(p.platform) ? '<div class="tiny" style="margin-top:8px">Kargo kesintisi platformda kesinleşince sipariş tutarı otomatik güncellenir.</div>' : ''}
  </div>`;
}
function platformKartBagla(root, yenile) {
  $$('.pl-iade-al', root).forEach((b) => b.addEventListener('click', async (e) => {
    e.preventDefault(); e.stopPropagation();
    const p = PL_KART[+b.dataset.id]; if (!p) return;
    const urun = (p.satirlar || []).map((x) => `${x.miktar > 1 ? x.miktar + ' × ' : ''}${esc(x.kod || x.ad)}`).join(', ');
    if (!await confirmBox('İade ürünü teslim alındı mı?', `<b>${esc(p.platform)} ${esc(p.siparis_no)}</b>${p.fis_no ? ` (Fiş ${p.fis_no})` : ''} · ${urun}<br><br>Sipariş iptal edilecek: ürün stoka geri girer, satış ve kâr raporlarından düşer, carideki satış kaydı kapanır. Kısmi iadeyse (birden fazla üründen bazıları) iptal yerine siparişi elle düzenleyin.`, 'Teslim aldım, işle')) return;
    try {
      const r = await busy(b, () => api.rpc('platform_iade_teslim', { p_id: p.id }));
      cache.dirty('urunler', 'cariler');
      toast(r?.kismi ? 'Kısmi iade: siparişi elle düzenleyin' : 'İade işlendi: stok geri girdi, sipariş iptal edildi', r?.kismi ? 'err' : 'ok');
      yenile ? yenile() : render();
    } catch (err) { fail(err); }
  }));
  $$('.pl-etiket', root).forEach((b) => b.addEventListener('click', (e) => { e.preventDefault(); e.stopPropagation(); etiketGoster(PL_KART[+b.dataset.id], b); }));
  $$('.pl-kopya', root).forEach((a) => a.addEventListener('click', async (e) => { e.preventDefault(); try { await navigator.clipboard.writeText(a.dataset.v); toast('Kopyalandı', 'ok'); } catch { toast(a.dataset.v); } }));
  $$('.pl-ayir', root).forEach((a) => a.addEventListener('click', async (e) => {
    e.preventDefault();
    if (!await confirmBox('Bağlantı kaldırılsın mı?', 'Elle girilmiş sipariş platform siparişinden ayrılır. Sipariş ve cari kaydı değişmez.', 'Kaldır')) return;
    try { await api.rpc('platform_siparis_bagla_kaldir', { p_id: +a.dataset.id }); toast('Bağlantı kaldırıldı', 'ok'); yenile(); } catch (err) { fail(err); }
  }));
}

const siparisTabs = (k, n = 0) => { setTimeout(soruSayac, 0); return `<div class="chips" style="margin-bottom:10px">${[['#/siparisler', 'sip', 'Siparişler'], ['#/platform-siparisler', 'pl', 'Platform siparişleri'], ['#/sorular', 'soru', 'Müşteri soruları'], ...(isAdmin() ? [['#/faturalar', 'fat', 'Faturalar']] : [])].map(([h, kk, t]) => `<a class="chip ${k === kk ? 'on' : ''}" href="${h}">${t}${kk === 'pl' && n ? ` <span class="badge b-red" style="margin-left:6px">${n}</span>` : ''}${kk === 'soru' ? '<span class="soru-say"></span>' : ''}</a>`).join('')}</div>`; };

/* Kesilen faturalar (Logo Isbasi) ve faturasi kesilmemis R siparisler */
async function viewFaturalar() {
  topbar('Faturalar', { back: !wideScr() });
  if (!isAdmin()) { $('#view').innerHTML = '<div class="card empty">Bu sayfayı sadece yönetici görür.</div>'; return; }
  const ui = state.ui.fat ||= { f: 'Kesilen', ortam: 'canli', q: '', bas: '2026-12-01' };
  const [fat, sip] = await Promise.all([
    api.get('isbasi_faturalar', 'select=id,siparis_id,ortam,durum,isbasi_id,fatura_no,ettn,tur,tutar,hata,olusturma&durum=in.(Kesildi,Hata)&order=id.desc&limit=3000'),
    api.get('v_siparisler', `select=id,fis_no,tarih,durum,fatura_tipi,cari_unvan,platform,genel_toplam&fatura_tipi=eq.R&durum=neq.${encodeURIComponent('İptal')}&order=tarih.desc,id.desc&limit=5000`)
  ]);
  const S = Object.fromEntries(sip.map((x) => [x.id, x]));
  const ortamAd = { canli: 'Canlı', test: 'Test' };
  const draw = () => {
    const q = norm(ui.q);
    const F = fat.filter((f) => f.ortam === ui.ortam);
    const kesildi = new Set(F.filter((f) => f.durum === 'Kesildi').map((f) => f.siparis_id));
    const sonHata = {}; F.forEach((f) => { if (f.durum === 'Hata' && !kesildi.has(f.siparis_id) && !sonHata[f.siparis_id]) sonHata[f.siparis_id] = f; });
    const bekleyen = sip.filter((x) => !kesildi.has(x.id) && !FATURA_HARIC.includes(x.platform) && (!ui.bas || x.tarih >= ui.bas));
    const say = { Kesilen: F.filter((f) => f.durum === 'Kesildi').length, 'Kesilmeyen': bekleyen.length, 'Hatalı': Object.keys(sonHata).length };
    $('#ft-c').innerHTML = `${Object.keys(say).map((k) => `<button class="chip ${ui.f === k ? 'on' : ''}" data-f="${k}">${k} <span class="tiny" style="margin-left:4px">${say[k]}</span></button>`).join('')}
      <span style="width:8px"></span>${Object.entries(ortamAd).map(([k, t]) => `<button class="chip ${ui.ortam === k ? 'on' : ''}" data-o="${k}">${t}</button>`).join('')}`;
    $('#ft-bas').style.display = ui.f === 'Kesilmeyen' ? '' : 'none';
    let satir = [], top = 0;
    if (ui.f === 'Kesilen') {
      const L = F.filter((f) => f.durum === 'Kesildi').filter((f) => { const x = S[f.siparis_id] || {}; return !q || norm(`${f.fatura_no || ''} ${f.ettn || ''} ${x.cari_unvan || ''} ${x.platform || ''} fis ${x.fis_no || ''}`).includes(q); });
      top = L.reduce((a, f) => a + num(f.tutar), 0);
      satir = L.map((f) => { const x = S[f.siparis_id] || {}; return `<div class="row" data-go="#/siparis/${f.siparis_id}"><div class="main-col"><div class="t">${esc(x.cari_unvan || '–')}${x.platform ? ` <span class="tiny">${esc(x.platform)}</span>` : ''}</div>
        <div class="st"><b class="num">${esc(f.fatura_no || 'numara bekleniyor')}</b> · ${fmtD(String(f.olusturma).slice(0, 10))} ${String(new Date(f.olusturma).toTimeString()).slice(0, 5)} · ${esc(f.tur || '')} · <span class="num">Fiş ${x.fis_no ?? '?'}</span></div>
        ${f.ettn ? `<div class="tiny num">ETTN ${esc(f.ettn)}</div>` : ''}</div><div class="end"><div class="amt">${fmtTL(f.tutar)}</div></div></div>`; });
    } else {
      const L = (ui.f === 'Hatalı' ? Object.values(sonHata).map((f) => ({ ...(S[f.siparis_id] || { id: f.siparis_id }), _h: f })) : bekleyen.map((x) => ({ ...x, _h: sonHata[x.id] })))
        .filter((x) => x.fis_no !== undefined || x._h).filter((x) => !q || norm(`${x.cari_unvan || ''} ${x.platform || ''} fis ${x.fis_no || ''}`).includes(q));
      top = L.reduce((a, x) => a + num(x.genel_toplam ?? x._h?.tutar), 0);
      satir = L.map((x) => `<div class="row" data-go="#/siparis/${x.id}"><div class="main-col"><div class="t">${esc(x.cari_unvan || '–')}${x.platform ? ` <span class="tiny">${esc(x.platform)}</span>` : ''}</div>
        <div class="st"><span class="num">Fiş ${x.fis_no ?? '?'}</span> · ${x.tarih ? fmtD(x.tarih) : ''} ${x.durum ? durumBadge(x.durum) : ''}</div>
        ${x._h ? `<div class="tiny" style="color:var(--red)">Kesilemedi (${fmtD(String(x._h.olusturma).slice(0, 10))}): ${esc(String(x._h.hata || '').slice(0, 160))}</div>` : ''}</div>
        <div class="end"><div class="amt">${fmtTL(x.genel_toplam ?? x._h?.tutar)}</div><div class="tiny">aç ve kes ›</div></div></div>`);
    }
    $('#ft-sum').innerHTML = `${satir.length} kayıt · toplam <b>${fmtTL(top)}</b> (KDV dahil)${ui.f === 'Kesilmeyen' ? ' · R (faturalı), iptal edilmemiş; pazaryeri siparişleri (Hepsiburada, Trendyol, Koçtaş, N11) hariç' : ''}`;
    $('#ft-l').innerHTML = satir.length ? satir.join('') : `<div class="empty">${ui.f === 'Kesilen' ? `${ortamAd[ui.ortam]} ortamında kesilmiş fatura yok` : 'Kayıt yok'}</div>`;
    bindRows($('#ft-l'));
  };
  $('#view').innerHTML = `${siparisTabs('fat')}
    <div class="toolbar"><div class="search">${icon('search')}<input id="q" placeholder="Müşteri, fatura no, fiş no ara…" value="${esc(ui.q)}"></div></div>
    <div class="chips" id="ft-c"></div>
    <div class="field" id="ft-bas" style="max-width:260px;margin:0 4px 8px"><label>Bu tarihten itibaren</label><input class="input" type="date" id="ft-bt" value="${esc(ui.bas)}"></div>
    <div id="ft-sum" class="tiny" style="margin:0 4px 8px"></div>
    <div class="list" id="ft-l"></div>
    <p class="tiny" style="margin:10px 4px">Fatura, siparişin sayfasındaki “Fatura (Logo İşbaşı)” kartından kesilir. Kesilmeyenler listesi, programdan fatura kesilmeye başlanan tarihten itibaren gösterilir; tarihi değiştirebilirsiniz.</p>`;
  $('#q').oninput = (e) => { ui.q = e.target.value; draw(); };
  $('#ft-bt').onchange = (e) => { ui.bas = e.target.value; draw(); };
  $('#ft-c').onclick = (e) => { const b = e.target.closest('.chip'); if (!b) return; if (b.dataset.f) ui.f = b.dataset.f; if (b.dataset.o) ui.ortam = b.dataset.o; draw(); };
  draw();
}

const plRow = (p) => `<div class="row" data-pl="${p.id}">
        <div class="main-col"><div class="t">${esc(p.musteri || '–')}</div>
          <div class="st">${plBadge(p.platform)} <span class="num">${esc(p.siparis_no)}</span> · ${fmtD(p.tarih)} ${plDurumBadge(p)}${plIadeBadge(p)}${!p.sevk_tarihi && p.durum !== 'İptal' && p.durum !== 'Eski' ? sonKargoBadge(p.son_kargo) : ''}${p.fis_no && p.siparis_id ? ` <a class="tiny" href="#/siparis/${p.siparis_id}">Fiş ${p.fis_no}</a>` : ''}</div>
          <div class="tiny" style="margin-top:3px">${esc((p.satirlar || []).map((s) => `${s.miktar > 1 ? s.miktar + ' × ' : ''}${s.ad}`).join(', ').slice(0, 90))}</div>
          <div class="tiny" style="margin-top:2px"><span class="ic-s">${icon('truck')}</span> ${esc(p.kargo_firma || '')} ${p.kargo_takip ? `<span class="num">${esc(p.kargo_takip)}</span> · ` : ''}${esc(plKargoDurum(p))}</div>
          ${p.hata && p.durum !== 'Aktarıldı' ? `<div class="tiny" style="color:var(--red);margin-top:2px">${esc(p.hata)}</div>` : ''}</div>
        <div class="end"><div class="amt">${fmtTL(p.net != null ? p.net : num(p.brut) - num(p.komisyon) - (p.kargo_kesinti != null ? num(p.kargo_kesinti) : num(p.kargo_tahmin)))}</div><div class="tiny">satış ${fmtTL(p.brut)}</div></div>
      </div>`;
async function viewPlatformSiparisler() {
  topbar('Platform Siparişleri', { back: !wideScr(), actions: isAdmin() ? `<button class="tb-btn" id="pl-cek">${icon('download')}Şimdi çek</button>` : '' });
  const ui = state.ui.pl ||= { f: 'Tümü', pl: '', q: '' };
  const data = await api.get('v_platform_siparisler', 'select=*&order=tarih.desc,id.desc&limit=3000');
  const sorun = data.filter((p) => p.durum === 'Eşleşmedi' || p.durum === 'Hata').length;
  const son = data.reduce((m, p) => (p.guncelleme > m ? p.guncelleme : m), '');
  const platformlar = [...new Set(data.map((p) => p.platform))].sort();
  $('#view').innerHTML = `${siparisTabs('pl', sorun)}
    <div class="toolbar"><div class="search">${icon('search')}<input id="q" placeholder="Müşteri, sipariş no, takip no ara…" value="${esc(ui.q)}"></div><button class="btn" id="pl-te">${icon('print')}Toplu etiket</button></div>
    <div class="chips" id="pl-c">${['Tümü', 'İşlem bekleyen', 'Aktarıldı', 'İade', 'Programda yok', 'İptal'].map((d) => `<button class="chip ${ui.f === d ? 'on' : ''}" data-f="${d}">${d}</button>`).join('')}
      ${platformlar.length > 1 ? `<span style="width:8px"></span>${[['', 'Tüm platformlar'], ...platformlar.map((x) => [x, x])].map(([v, t]) => `<button class="chip ${ui.pl === v ? 'on' : ''}" data-p="${esc(v)}">${t}</button>`).join('')}` : ''}</div>
    <div id="sum" class="tiny" style="margin:0 4px 8px"></div>
    <div class="list" id="lst"></div>
    <div class="tiny" style="margin:10px 4px">Siparişler 2 dakikada bir otomatik kontrol edilir${son ? ` · son kontrol ${new Date(son).toLocaleString('tr-TR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })}` : ''}. Yeni siparişler perakende cari açılarak R faturalı, KDV dahil (komisyon ve kargo düşülmüş) olarak programa girer ve tahsilatı işlenir; kargoya verilince stoktan düşer.</div>`;
  const grup = (p) => p.iade_durum === 'Talep bekliyor' || (p.iade_durum === 'İade talebi' && !p.iade_teslim) ? 'İşlem bekleyen' : p.iade_durum && p.iade_durum !== 'Reddedildi' ? 'İade' : p.durum === 'Aktarıldı' ? 'Aktarıldı' : p.durum === 'İptal' ? 'İptal' : p.durum === 'Eski' ? 'Programda yok' : 'İşlem bekleyen';
  const draw = () => {
    const q = norm(ui.q);
    const f = data.filter((p) => (ui.f === 'Tümü' || grup(p) === ui.f) && (!ui.pl || p.platform === ui.pl)
      && (!q || norm(`${p.musteri || ''} ${p.siparis_no} ${p.kargo_takip || ''} ${p.sehir || ''} ${p.fis_no ? 'fis ' + p.fis_no : ''} ${(p.satirlar || []).map((s) => s.ad + ' ' + s.kod).join(' ')}`).includes(q)));
    $('#sum').innerHTML = `${f.length} sipariş${sorun ? ` · <b style="color:var(--red)">${sorun} sipariş sizden ürün seçimi / kontrol bekliyor</b>` : ''}`;
    $('#lst').innerHTML = f.length ? f.slice(0, 400).map(plRow).join('') : `<div class="empty">${data.length ? 'Kayıt bulunamadı' : 'Henüz platform siparişi çekilmedi.'}</div>`;
    $$('[data-pl]', $('#lst')).forEach((el) => el.addEventListener('click', (e) => { if (e.target.closest('a')) return; plDetay(data.find((x) => x.id === +el.dataset.pl), data); }));
  };
  $('#q').oninput = (e) => { ui.q = e.target.value; draw(); };
  $('#pl-te').onclick = () => topluEtiket(data);
  $('#pl-c').onclick = (e) => {
    const b = e.target.closest('.chip'); if (!b) return;
    if (b.dataset.f) ui.f = b.dataset.f; if (b.dataset.p !== undefined) ui.pl = b.dataset.p;
    $$('#pl-c .chip').forEach((c) => c.classList.toggle('on', (c.dataset.f && c.dataset.f === ui.f) || (c.dataset.p !== undefined && c.dataset.p === ui.pl)));
    draw();
  };
  $('#pl-cek')?.addEventListener('click', async (e) => {
    const btn = e.currentTarget; btn.disabled = true; btn.innerHTML = 'Çekiliyor… (1-2 dk)';
    try {
      const r = await (await api.raw('functions/v1/platform-siparisler', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}' })).json();
      if (r.hata) throw new Error(r.hata);
      const ozet = Object.entries(r.sonuc || {}).map(([k, v]) => v.hata ? `${k}: hata` : `${k}: ${v.yeni} yeni, ${v.aktarilan} aktarıldı`).join(' · ');
      toast(ozet || 'Tamamlandı', 'ok'); cache.dirty('urunler', 'cariler'); render();
    } catch (err) { fail(err); btn.disabled = false; btn.innerHTML = `${icon('download')}Şimdi çek`; }
  });
  draw();
}

/* ------------------------------------------------------------------ */
/* MUSTERI SORULARI (Trendyol, Hepsiburada, N11, Koctas)               */
/* ------------------------------------------------------------------ */
const SORU_RENK = { 'Yanıt gerekmiyor': '', Bekliyor: 'b-red', 'Cevaplandı': 'b-green', Onayda: 'b-orange', Reddedildi: '', Bildirildi: '', 'Cevapsız kaldı': '', 'Süresi geçti': '', Bilgi: '' };
const soruKonu = (k) => (!k ? '' : /^ORDER_MESSAGING/.test(k) ? 'Sipariş mesajı' : k.replace(/\s+\d{6,}\s+Ürünü Hakkında$/, ''));
const soruZaman = (t) => (t ? new Date(t).toLocaleString('tr-TR', { day: '2-digit', month: '2-digit', year: '2-digit', hour: '2-digit', minute: '2-digit' }) : '');
function soruKalan(t) {
  if (!t) return '';
  const dk = Math.round((new Date(t) - Date.now()) / 60000);
  if (dk < 0) return '<span class="badge">süresi doldu</span>';
  return `<span class="badge ${dk < 360 ? 'b-red' : 'b-orange'}">${dk < 60 ? dk + ' dk' : dk < 2880 ? Math.floor(dk / 60) + ' sa' : Math.floor(dk / 1440) + ' gün'} kaldı</span>`;
}
async function soruSayac() {
  const el = $$('.soru-say'); if (!el.length) return;
  try {
    const r = await api.get('platform_sorular', 'select=id&durum=eq.Bekliyor');
    el.forEach((e) => { e.innerHTML = r.length ? ` <span class="badge b-red" style="margin-left:6px">${r.length}</span>` : ''; });
  } catch { /* tablo yoksa sessiz */ }
}
async function riskAnaSayfa() {
  try {
    const ls = (await cache.cariler()).filter((c) => c.aktif && riskDurum(c).asim).sort((a, b) => riskDurum(b).fark - riskDurum(a).fark);
    const el = $('#h-risk'); if (!el || !ls.length) return;
    el.innerHTML = `<div class="risk-alarm" role="alert">${icon('alert')}<div><b>${ls.length} cari risk limitini aştı</b>
      ${ls.slice(0, 8).map((c) => `<div><a href="#/cari/${c.id}">${esc(c.unvan)}</a> · ${fmtTL(riskDurum(c).toplam)} / limit ${fmtTL(c.risk_limiti)} · <b>aşım ${fmtTL(riskDurum(c).fark)}</b></div>`).join('')}</div></div>`;
  } catch { /* sessiz */ }
}
/* ---------- Bu cihaza gunluk yedek ----------
   Bilgisayardaki gibi telefonda/tablette de: uygulama acilinca o gunun yedegi bu cihaza kaydedilmemisse
   ana sayfada hatirlatilir; tek dokunusla Excel + JSON birlikte Dosyalar'a kaydedilir. Hangi yedegin bu cihaza
   kaydedildigi cihazda tutulur. Ayarlar > Yedekler'den cihaz bazinda acilip kapatilir. */
const cihazMobil = () => /iPad|iPhone|iPod|Android/i.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
const cihazYedekAcik = () => { try { const v = localStorage.getItem('ssc_cihaz_yedek_ac'); return v === null ? cihazMobil() : v === '1'; } catch { return false; } };
const cihazYedekSon = (v) => { try { if (v === undefined) return localStorage.getItem('ssc_cihaz_yedek') || ''; localStorage.setItem('ssc_cihaz_yedek', v); } catch { return ''; } };
async function yedekDosyalari() {
  const r = await api.raw('storage/v1/object/list/yedekler', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ prefix: '', limit: 100, sortBy: { column: 'name', order: 'desc' } }) });
  const lj = await r.json(); if (!Array.isArray(lj)) throw new Error(lj?.message || lj?.error || 'liste okunamadı');
  return lj.map((o) => o.name).filter((n) => /^yedek-\d{4}-\d{2}-\d{2}\.(xlsx|json|sql|zip)$/.test(n)).sort().reverse();
}
async function yedekGetir(gun) {
  const dosyalar = [];
  for (const ad of [`yedek-${gun}.xlsx`, `yedek-${gun}.json`, `yedek-${gun}.sql`, `yedek-${gun}.zip`]) {
    const r = await api.raw(`storage/v1/object/yedekler/${encodeURIComponent(ad)}`); if (!r.ok) continue;
    dosyalar.push(new File([await r.blob()], ad, { type: ad.endsWith('.json') ? 'application/json' : ad.endsWith('.sql') ? 'text/plain' : ad.endsWith('.zip') ? 'application/zip' : 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }));
  }
  if (!dosyalar.length) throw new Error('Yedek dosyası okunamadı');
  return dosyalar;
}
// dosyalar onceden indirilir: iPhone paylasim penceresi dokunustan hemen sonra acilmali
// bilgisayarda (Chrome / Edge) secilen yedek klasoru hatirlanir: ilk seferde Belgeler › GRADDE Yedekler secilir, sonra hep oraya yazilir
const klasorDb = (islem, deger) => new Promise((ok, red) => {
  const r = indexedDB.open('ssc_klasor', 1);
  r.onupgradeneeded = () => r.result.createObjectStore('kv');
  r.onerror = () => red(r.error);
  r.onsuccess = () => { const tx = r.result.transaction('kv', islem === 'al' ? 'readonly' : 'readwrite'); const st = tx.objectStore('kv');
    const q = islem === 'al' ? st.get('yedek') : islem === 'sil' ? st.delete('yedek') : st.put(deger, 'yedek'); q.onsuccess = () => ok(q.result); q.onerror = () => red(q.error); };
});
const klasorDestek = () => !cihazMobil() && 'showDirectoryPicker' in window;
async function yedekKlasoreYaz(dosyalar, yeniSec = false) {
  let h = yeniSec ? null : await klasorDb('al').catch(() => null);
  if (h) { let izin = await h.queryPermission({ mode: 'readwrite' }); if (izin !== 'granted') izin = await h.requestPermission({ mode: 'readwrite' }); if (izin !== 'granted') h = null; }
  if (!h) {
    toast('Belgeler › GRADDE Yedekler klasörünü seçin; bundan sonra hep oraya kaydedilir', 'ok');
    h = await window.showDirectoryPicker({ id: 'gradde-yedek', mode: 'readwrite', startIn: 'documents' });
    await klasorDb('yaz', h).catch(() => {});
  }
  for (const f of dosyalar) { const fh = await h.getFileHandle(f.name, { create: true }); const w = await fh.createWritable(); await w.write(f); await w.close(); }
  return h.name;
}
async function yedekCihazaKaydet(gun, hazir) {
  const dosyalar = hazir || await yedekGetir(gun);
  let yer = '';
  if (klasorDestek()) {
    // bilgisayar (Chrome / Edge): dogrudan GRADDE Yedekler klasorune
    try { yer = await yedekKlasoreYaz(dosyalar); } catch (e) { if (e.name === 'AbortError') return false; throw e; }
  } else if (cihazMobil() && navigator.canShare && navigator.canShare({ files: dosyalar })) {
    // telefon / tablet: Dosyalar'a Kaydet → iCloud Drive › Belgeler › GRADDE Yedekler (iOS son klasoru hatirlar)
    try { await navigator.share({ files: dosyalar, title: `GRADDE yedek ${fmtD(gun)}` }); }
    catch (e) { if (e.name === 'AbortError') return false; throw e; }
  } else {
    for (const f of dosyalar) { const a = document.createElement('a'); a.href = URL.createObjectURL(f); a.download = f.name; document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1500); }
    yer = 'İndirilenler';
  }
  cihazYedekSon(gun);
  // iCloud'daki klasore bir cihazdan kaydedildi: diger cihazlar ayni yedegi tekrar istemesin
  try { await api.req('PATCH', `ayarlar?id=eq.1&or=(son_mac_yedek.is.null,son_mac_yedek.lt.${gun})`, { body: { son_mac_yedek: gun }, prefer: 'return=minimal', _gonder: true }); } catch { /* */ }
  return yer || true;
}
async function cihazYedek() {
  const el = $('#h-yedek'); if (!el || !isAdmin() || !cihazYedekAcik() || sessionStorage.getItem('ssc_yedek_sonra')) return;
  try {
    const ls = await yedekDosyalari(); const son = ls.find((n) => n.endsWith('.xlsx')); if (!son) return;
    const gun = son.slice(6, 16); if (cihazYedekSon() >= gun || !$('#h-yedek')) return;
    // bilgisayar bu yedegi iCloud'daki GRADDE Yedekler klasorune zaten indirdiyse telefonda tekrar istenmez (ayni klasor)
    const ay = await cache.ayarlar(true).catch(() => ({})); if ((ay?.son_mac_yedek || '') >= gun || !$('#h-yedek')) return;
    el.innerHTML = `<div class="card" style="border-left:4px solid var(--accent);display:flex;align-items:center;gap:12px;flex-wrap:wrap">
      <div style="flex:1;min-width:180px"><b>${fmtD(gun)} yedeği bu cihaza kaydedilmedi</b><div class="tiny">Bilgisayar bugün açılmadığı için iCloud'daki yedek klasörüne gelmedi · ${cihazMobil() ? 'Kaydet → “Dosyalar’a Kaydet” → iCloud Drive › Belgeler › GRADDE Yedekler' : klasorDestek() ? 'Kaydet → ilk seferde Belgeler › GRADDE Yedekler klasörünü seçin, sonra hep oraya kaydeder' : 'Bu tarayıcı klasöre doğrudan kaydedemiyor (Chrome kullanın); dosyalar İndirilenler’e iner'}</div></div>
      <div class="btn-row" style="margin:0"><button class="btn sm" id="hy-sonra">Sonra</button><button class="btn sm primary" id="hy-kaydet">${icon('download')}Kaydet</button></div></div>`;
    $('#hy-sonra').onclick = () => { try { sessionStorage.setItem('ssc_yedek_sonra', '1'); } catch {} el.innerHTML = ''; };
    let hazir = null; yedekGetir(gun).then((d) => { hazir = d; }).catch(() => {});
    $('#hy-kaydet').onclick = async () => {
      try { if (!hazir) hazir = await yedekGetir(gun); const r = await yedekCihazaKaydet(gun, hazir); if (r) { el.innerHTML = ''; toast(typeof r === 'string' ? `Yedek “${r}” klasörüne kaydedildi` : 'Yedek kaydedildi', 'ok'); } }
      catch (e) { if (['NotAllowedError', 'SecurityError'].includes(e.name)) toast('Dosyalar hazırlandı, Kaydet\'e bir kez daha dokunun', 'ok'); else fail(e); }
    };
  } catch { /* yedek listesi okunamazsa sessiz */ }
}
async function soruAnaSayfa() {
  try {
    const r = await api.get('platform_sorular', 'select=*&durum=eq.Bekliyor&order=soru_tarih.asc&limit=6');
    const el = $('#h-soru'); if (!el || !r.length) return;
    el.innerHTML = `<div class="section-title" style="color:var(--red)">Cevap bekleyen müşteri soruları <a href="#/sorular">Tümü</a></div><div class="list">${r.map(soruRow).join('')}</div>`;
    $$('[data-soru]', el).forEach((x) => x.addEventListener('click', () => soruDetay(r.find((q) => q.id === +x.dataset.soru), () => render())));
  } catch { /* */ }
}
function soruRow(q) {
  // konusmada musteri sizin cevabinizdan sonra yeniden yazdiysa son mesaji one cikar
  const ms = Array.isArray(q.mesajlar) ? q.mesajlar : [];
  const son = ms[ms.length - 1];
  const tekrar = ms.length > 1 && son && son.kim !== 'Satıcı' && ms.some((m) => m.kim === 'Satıcı');
  return `<div class="row" data-soru="${q.id}" style="cursor:pointer;align-items:flex-start">
    ${q.gorsel ? `<img src="${esc(q.gorsel)}" alt="" loading="lazy" style="width:44px;height:44px;object-fit:cover;border-radius:8px;flex:none;background:#fff;border:1px solid var(--line)">` : `<div style="width:44px;height:44px;border-radius:8px;flex:none;display:grid;place-items:center;background:var(--bg2,#f1f4f9);color:var(--muted)">${icon('soru')}</div>`}
    <div class="main-col">${tekrar ? `<div class="tiny" style="color:var(--red);font-weight:700">${esc(son.kim === 'Koçtaş' ? 'Koçtaş' : 'Müşteri')} cevabınızdan sonra tekrar yazdı · ${esc(soruZaman(son.tarih))}</div>` : ''}<div class="t" style="white-space:normal">${esc(((tekrar ? son.metin : q.soru) || '').slice(0, 160))}</div>
      <div class="st">${plBadge(q.platform)} <span class="badge ${SORU_RENK[q.durum] ?? ''}">${esc(q.durum)}</span>${q.durum === 'Bekliyor' ? soruKalan(q.son_tarih) : ''}<span>${esc(soruZaman(q.soru_tarih))}</span>${q.musteri ? `<span>${esc(q.musteri)}</span>` : ''}${(() => { const n = ms.reduce((t, m) => t + (m.ekler?.length || 0), 0); return n ? `<span>📎 ${n} ek</span>` : ''; })()}</div>
      <div class="tiny" style="margin-top:3px">${esc([q.urun, soruKonu(q.konu)].filter(Boolean).join(' · ').slice(0, 110))}</div></div></div>`;
}
async function viewSorular() {
  topbar('Müşteri Soruları', { back: !wideScr(), actions: isAdmin() ? `<button class="tb-btn" id="sr-cek">${icon('download')}Şimdi çek</button>` : '' });
  const ui = state.ui.soru ||= { f: 'Bekliyor', pl: '', q: '' };
  const data = await api.get('platform_sorular', 'select=*&order=soru_tarih.desc&limit=1000');
  const platformlar = [...new Set(data.map((q) => q.platform))].sort();
  const bek = data.filter((q) => q.durum === 'Bekliyor').length;
  const son = data.reduce((m, q) => (q.guncelleme > m ? q.guncelleme : m), '');
  $('#view').innerHTML = `${siparisTabs('soru')}
    <div class="toolbar"><div class="search">${icon('search')}<input id="q" placeholder="Soru, ürün, müşteri ara…" value="${esc(ui.q)}"></div></div>
    <div class="chips" id="sr-c">${[['Bekliyor', `Cevap bekleyen${bek ? ` (${bek})` : ''}`], ['Cevaplandı', 'Cevaplanan'], ['Tümü', 'Tümü']].map(([v, t]) => `<button class="chip ${ui.f === v ? 'on' : ''}" data-f="${v}">${t}</button>`).join('')}
      ${platformlar.length > 1 ? `<span style="width:8px"></span>${[['', 'Tüm platformlar'], ...platformlar.map((x) => [x, x])].map(([v, t]) => `<button class="chip ${ui.pl === v ? 'on' : ''}" data-p="${esc(v)}">${t}</button>`).join('')}` : ''}</div>
    <div class="list" id="lst"></div>
    <div class="tiny" style="margin:10px 4px">Sorular 10 dakikada bir otomatik çekilir; yeni soru gelince bildirim gönderilir${son ? ` · son kontrol ${new Date(son).toLocaleString('tr-TR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })}` : ''}. Koçtaş’ta sipariş mesajları da burada görünür.</div>`;
  const draw = () => {
    const q = norm(ui.q);
    const f = data.filter((x) => (ui.f === 'Tümü' || (ui.f === 'Cevaplandı' ? ['Cevaplandı', 'Onayda', 'Yanıt gerekmiyor'].includes(x.durum) : x.durum === ui.f)) && (!ui.pl || x.platform === ui.pl)
      && (!q || norm(`${x.soru || ''} ${x.urun || ''} ${x.musteri || ''} ${x.cevap || ''} ${x.siparis_no || ''}`).includes(q)));
    if (ui.f === 'Bekliyor') f.sort((a, b) => String(a.son_tarih || a.soru_tarih).localeCompare(String(b.son_tarih || b.soru_tarih)));
    $('#lst').innerHTML = f.length ? f.slice(0, 300).map(soruRow).join('') : `<div class="empty">${ui.f === 'Bekliyor' ? 'Cevap bekleyen soru yok 🎉' : 'Kayıt bulunamadı'}</div>`;
    $$('[data-soru]', $('#lst')).forEach((el) => el.addEventListener('click', () => soruDetay(data.find((x) => x.id === +el.dataset.soru), () => render())));
  };
  $('#q').oninput = (e) => { ui.q = e.target.value; draw(); };
  $('#sr-c').onclick = (e) => {
    const b = e.target.closest('.chip'); if (!b) return;
    if (b.dataset.f) ui.f = b.dataset.f; if (b.dataset.p !== undefined) ui.pl = b.dataset.p;
    $$('#sr-c .chip').forEach((c) => c.classList.toggle('on', (c.dataset.f && c.dataset.f === ui.f) || (c.dataset.p !== undefined && c.dataset.p === ui.pl)));
    draw();
  };
  $('#sr-cek')?.addEventListener('click', async (e) => {
    const btn = e.currentTarget; btn.disabled = true; btn.innerHTML = 'Çekiliyor…';
    try {
      const r = await (await api.raw('functions/v1/musteri-sorulari', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ mod: 'cek' }) })).json();
      if (r.hata) throw new Error(r.hata);
      const ozet = Object.entries(r.sonuc || {}).map(([k, v]) => (v.hata ? `${k}: hata (${v.hata.slice(0, 60)})` : `${k}: ${v.bekleyen} bekleyen`)).join(' · ');
      toast(ozet || 'Tamamlandı', Object.values(r.sonuc || {}).some((v) => v.hata) ? 'err' : 'ok'); render();
    } catch (err) { fail(err); btn.disabled = false; btn.innerHTML = `${icon('download')}Şimdi çek`; }
  });
  draw();
}
const ekResim = (e) => /\.(jpe?g|png|gif|webp|heic|bmp)$/i.test(e.ad || e.url || '') || /^image\//.test(e.tip || '');
function soruEkler(ekler) {
  if (!Array.isArray(ekler) || !ekler.length) return '';
  return `<div class="sa-ekler">${ekler.map((e) => (e.url && ekResim(e)
    ? `<a href="${esc(e.url)}" target="_blank" rel="noopener" class="sa-ek"><img src="${esc(e.url)}" alt="${esc(e.ad || 'görsel')}" loading="lazy" data-ekurl="${esc(e.url)}"></a>`
    : `<a href="${esc(e.url || '#')}" ${e.url ? 'target="_blank" rel="noopener"' : ''} class="sa-ek dosya" ${e.ek_id ? `data-ekid="${esc(e.ek_id)}" data-resim="${ekResim(e) ? 1 : 0}"` : ''}>${icon('download')}<span>${esc(e.ad || 'dosya')}</span></a>`)).join('')}</div>`;
}
// eki programin sunucusu uzerinden (platform anahtariyla) indirir
async function soruEkAl(qid, ek) {
  const r = await api.raw('functions/v1/musteri-sorulari', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ mod: 'ek', id: qid, ...ek }) });
  if (!r.ok) { let h = ''; try { h = (await r.json()).hata; } catch { /* */ } throw new Error(h || `Ek açılamadı (${r.status})`); }
  const b = await r.blob();
  // platform turu bos / octet-stream gonderirse uzantidan gorsel turu verilir (Safari aksi hâlde gostermez)
  const uz = (/\.(jpe?g|png|gif|webp|heic|bmp)$/i.exec(String(ek.ad || ek.url || '').split('?')[0]) || [])[1];
  return !/^image\//.test(b.type) && uz ? new Blob([b], { type: `image/${uz.toLowerCase().replace('jpg', 'jpeg')}` }) : b;
}
// gorseli uygulama icinde buyuk acar (yeni sekme / blob baglantisi ana ekran uygulamasinda acilmiyordu)
function gorselGoster(src, ad = 'gorsel') {
  const ov = document.createElement('div');
  ov.className = 'lightbox';
  ov.innerHTML = `<img src="${esc(src)}" alt=""><div class="lb-bar"><a class="btn sm" href="${esc(src)}" download="${esc(ad)}">${icon('download')}İndir</a><button class="btn sm" type="button" data-lb-kapat>${icon('x')}Kapat</button></div>`;
  const kapat = () => { ov.remove(); document.removeEventListener('keydown', tus, true); };
  const tus = (e) => { if (e.key === 'Escape') { e.stopPropagation(); kapat(); } };
  ov.addEventListener('click', (e) => { if (e.target === ov || e.target.closest('[data-lb-kapat]')) kapat(); });
  document.addEventListener('keydown', tus, true);
  document.body.appendChild(ov);
}
function soruEkBagla(q, root) {
  // Koctas ekleri anahtarsiz acilmaz: gorseller otomatik yuklenir, dosyalar tiklaninca indirilir
  $$('[data-ekid]', root).forEach(async (a) => {
    const ac = async () => { const b = await soruEkAl(q.id, { ek_id: a.dataset.ekid, ad: a.textContent.trim() }); return URL.createObjectURL(b); };
    if (a.dataset.resim === '1') {
      try { const u = await ac(); a.outerHTML = `<a href="${u}" target="_blank" class="sa-ek" data-ad="${esc(a.textContent.trim())}"><img src="${u}" alt=""></a>`; } catch { /* dosya olarak kalir */ }
    } else a.addEventListener('click', async (e) => { e.preventDefault(); try { const u = await ac(); const x = document.createElement('a'); x.href = u; x.download = a.textContent.trim() || 'ek'; document.body.appendChild(x); x.click(); x.remove(); } catch (err) { fail(err); } });
  });
  // gorsele dokununca uygulama icinde buyuk acilir
  root.addEventListener('click', (e) => {
    const a = e.target.closest('a.sa-ek'); const img = a?.querySelector('img');
    if (!img || !img.src || !img.complete || !img.naturalWidth) return;
    e.preventDefault(); gorselGoster(img.src, a.dataset.ad || img.alt || 'gorsel');
  });
  // Hepsiburada gorseli dogrudan acilmazsa sunucu uzerinden dene
  $$('img[data-ekurl]', root).forEach((img) => img.addEventListener('error', async () => {
    if (img.dataset.denendi) return; img.dataset.denendi = '1';
    try { const u = URL.createObjectURL(await soruEkAl(q.id, { url: img.dataset.ekurl })); img.src = u; img.parentElement.href = u; } catch { img.replaceWith(Object.assign(document.createElement('span'), { className: 'tiny', textContent: 'Görsel açılamadı' })); }
  }, { once: false }));
}
function soruDetay(q, yenile) {
  if (!q) return;
  const msj = Array.isArray(q.mesajlar) && q.mesajlar.length ? q.mesajlar : [{ kim: 'Müşteri', ad: q.musteri, metin: q.soru, tarih: q.soru_tarih }, ...(q.cevap ? [{ kim: 'Satıcı', metin: q.cevap, tarih: q.cevap_tarih }] : [])];
  const acik = ['Bekliyor', 'Bilgi', 'Cevaplandı', 'Onayda', 'Yanıt gerekmiyor'].includes(q.durum) && isAdmin();
  const yanitsizBtn = isAdmin() && q.platform === 'Koçtaş' ? (q.durum === 'Bekliyor' ? `<button class="btn" id="sr-yok">Yanıt gerekmiyor</button>` : q.durum === 'Yanıt gerekmiyor' ? `<button class="btn" id="sr-geri">Bekleyenlere geri al</button>` : '') : '';
  // Trendyol ve N11'de bir soruya bir kez cevap verilir; HB ve Koctas'ta konusma devam eder
  const tekCevap = (q.platform === 'Trendyol' || q.platform === 'N11') && q.durum !== 'Bekliyor';
  const koctasMusteriVar = msj.some((m) => m.kim === 'Müşteri');
  const min = q.platform === 'Trendyol' ? 10 : 1;
  modal({
    title: `${q.platform} · ${q.siparis_no ? 'sipariş ' + q.siparis_no : 'müşteri sorusu'}`, wide: true,
    body: `<div style="display:flex;gap:12px;align-items:flex-start;margin-bottom:10px">
        ${q.gorsel ? `<img src="${esc(q.gorsel)}" alt="" style="width:64px;height:64px;object-fit:cover;border-radius:10px;border:1px solid var(--line);background:#fff;flex:none">` : ''}
        <div style="min-width:0"><div style="font-weight:700">${esc(q.urun || soruKonu(q.konu) || '')}</div>
          <div class="tiny">${[q.urun_kod ? `Kod ${esc(q.urun_kod)}` : '', q.urun && q.konu ? esc(soruKonu(q.konu)) : '', q.musteri ? esc(q.musteri) : ''].filter(Boolean).join(' · ')}</div>
          <div style="margin-top:4px">${plBadge(q.platform)} <span class="badge ${SORU_RENK[q.durum] ?? ''}">${esc(q.durum)}</span> ${q.durum === 'Bekliyor' ? soruKalan(q.son_tarih) : ''} ${q.link ? `<a href="${esc(q.link)}" target="_blank" rel="noopener" class="tiny">Ürünü platformda aç ↗</a>` : ''}</div></div></div>
      <div class="soru-akis">${msj.map((m) => `<div class="sa-m ${m.kim === 'Satıcı' ? 'ben' : m.kim === 'Koçtaş' ? 'op' : ''}"><div class="sa-h">${esc(m.kim === 'Satıcı' ? 'Siz' : m.ad && m.kim !== 'Müşteri' ? m.ad : m.kim)} · ${esc(soruZaman(m.tarih))}</div><div class="sa-t">${esc(m.metin || '')}</div>${soruEkler(m.ekler)}</div>`).join('')}</div>
      ${q.platform === 'Trendyol' && q.durum === 'Onayda' ? '<p class="tiny">Cevabınız Trendyol onayından sonra yayınlanır.</p>' : ''}
      ${acik && !tekCevap ? `<div class="field" style="margin-top:12px"><label>Cevabınız</label><textarea class="input" id="sr-m" rows="4" maxlength="2000" placeholder="Müşteriye cevabınızı yazın…"></textarea><div class="tiny" id="sr-say">0 / 2000${min > 1 ? ` · en az ${min} karakter` : ''}</div></div>
        ${q.platform === 'Koçtaş' ? `<div class="field"><label>Kime</label><select class="input" id="sr-kime">${koctasMusteriVar ? '<option value="CUSTOMER">Müşteriye</option>' : ''}<option value="OPERATOR">Koçtaş’a</option></select></div>` : ''}
        ${q.platform === 'Koçtaş' && q.durum === 'Bekliyor' ? '<p class="tiny" style="margin:4px 0 0">Cevap gerekmiyorsa “Yanıt gerekmiyor”a basın: soru bekleyenlerden çıkar, yeni mesaj gelirse tekrar düşer. Koçtaş bu işareti dışarıya açmadığı için Koçtaş panelinde ayrıca işaretlemeniz gerekebilir.</p>' : ''}
        <p class="tiny" style="margin:4px 0 0">Cevap doğrudan ${esc(q.platform)}’a gönderilir ve müşteri görür${q.platform === 'Trendyol' || q.platform === 'N11' ? '; gönderdikten sonra değiştirilemez' : ''}.</p>` : ''}`,
    foot: `<button class="btn" data-close>Kapat</button>${yanitsizBtn}${acik && !tekCevap ? `<button class="btn primary" id="sr-ok">Cevabı gönder</button>` : ''}`,
    onMount: (m) => {
      soruEkBagla(q, m.el);
      const isaret = async (btn, geri) => {
        try {
          const r = await busy(btn, async () => (await api.raw('functions/v1/musteri-sorulari', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ mod: 'yanitsiz', id: q.id, geri }) })).json());
          if (r.hata) throw new Error(r.hata);
          m.close(); toast(geri ? 'Bekleyenlere alındı' : 'Yanıt gerekmiyor olarak işaretlendi', 'ok'); yenile?.();
        } catch (err) { fail(err); }
      };
      $('#sr-yok', m.el)?.addEventListener('click', (e) => isaret(e.currentTarget, false));
      $('#sr-geri', m.el)?.addEventListener('click', (e) => isaret(e.currentTarget, true));
      const ta = $('#sr-m', m.el); if (!ta) return;
      ta.oninput = () => { $('#sr-say', m.el).textContent = `${ta.value.length} / 2000${min > 1 ? ` · en az ${min} karakter` : ''}`; };
      setTimeout(() => ta.focus(), 80);
      $('#sr-ok', m.el).onclick = async (e) => {
        const metin = ta.value.trim();
        if (metin.length < min) return toast(`${q.platform} en az ${min} karakterlik cevap istiyor`, 'err');
        try {
          const r = await busy(e.currentTarget, async () => (await api.raw('functions/v1/musteri-sorulari', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ mod: 'cevapla', id: q.id, metin, alici: $('#sr-kime', m.el)?.value }) })).json());
          if (r.hata) throw new Error(r.hata);
          m.close(); toast('Cevap gönderildi', 'ok'); yenile?.();
        } catch (err) { fail(err); }
      };
    }
  });
}

// "5 Li Set", "5'li", "3lü paket" gibi adlardan paket adedini tahmin eder
const paketAdet = (ad) => { const m = /(?:^|[^0-9])(\d{1,2})\s*['’]?\s*(?:l[iıuü]|adet|pcs)(?![a-zçğıöşü])/i.exec(ad || ''); const n = m ? +m[1] : 1; return n >= 2 && n <= 50 ? n : 1; };
async function plDetay(p, data) {
  data ||= await api.get('platform_siparisler', 'select=id,siparis_id&siparis_id=not.is.null').catch(() => []);
  if (p.siparis_id && p.durum === 'Aktarıldı') { go(`#/siparis/${p.siparis_id}`); return; }
  const urunler = await cache.urunler();
  const satirlar = (p.satirlar || []).map((s) => ({ ...s, bul: s.urun_id || null }));
  const acik = p.durum !== 'İptal' && p.durum !== 'Onay bekliyor';
  modal({
    title: `${p.platform} · ${p.siparis_no}`, wide: true,
    body: `<div class="kv">
        <span class="k">Müşteri</span><span><b>${esc(p.musteri || '–')}</b>${p.sehir ? ` · ${esc(p.sehir)}` : ''}</span>
        <span class="k">Sipariş tarihi</span><span>${fmtD(p.tarih)}</span>
        <span class="k">Platform durumu</span><span>${esc(p.platform_durum || '–')} ${plDurumBadge(p)}</span>
        ${p.hata ? `<span class="k">Not</span><span style="color:var(--red)">${esc(p.hata)}</span>` : ''}
      </div>
      <div class="section-title">Ürünler</div>
      <div id="pl-sat">${satirlar.map((s, i) => `<div class="card" style="padding:10px 12px;margin-bottom:8px">
          <div style="display:flex;justify-content:space-between;gap:8px"><div><b>${esc(s.ad)}</b><div class="tiny">Platform kodu: ${esc(s.kod || '–')} · ${fmtN(s.miktar)} adet</div></div><div class="num">${fmtTL(s.tutar)}</div></div>
          ${acik ? `<div style="display:grid;grid-template-columns:1fr 92px;gap:8px;margin:8px 0 0"><div class="field picker" style="margin:0"><label>Bizdeki ürün</label><input class="input pl-u" data-i="${i}" placeholder="Ürün seçin…" autocomplete="off"></div>
            <div class="field" style="margin:0"><label>Pakette</label><input class="input pl-c" data-i="${i}" type="number" min="1" step="1" inputmode="numeric" value="${paketAdet(s.ad)}"></div></div>
            <div class="tiny pl-ct" data-i="${i}" style="margin-top:4px"></div>` : ''}
        </div>`).join('')}</div>
      ${platformKart(p, false)}
      ${p.durum === 'Onay bekliyor' ? `<div class="tiny" style="margin-top:8px;color:var(--red)"><b>${esc(p.platform)} panelinden siparişi onaylayın.</b> Onaylanıp ödeme alınınca sipariş 2 dakika içinde programa kendiliğinden aktarılır. Süresi içinde onaylanmazsa platform siparişi iptal eder.</div>` : ''}
      ${p.durum === 'Eski' ? '<div class="tiny" style="margin-top:8px">Bu sipariş otomatik aktarım başlamadan önce verilmiş. Elle girdiyseniz “Elle girilmiş siparişe bağla” ile eşleyin; girmediyseniz “Programa aktar” ile oluşturun.</div>' : ''}`,
    foot: `<button class="btn" data-close>Kapat</button>${acik ? `<button class="btn" id="pl-bag">Elle girilmiş siparişe bağla</button><button class="btn primary" id="pl-ak">Programa aktar</button>` : ''}`,
    onMount: (m) => {
      platformKartBagla(m.el, () => { m.close(); render(); });
      const ctYaz = (i) => { const s = satirlar[i], c = num($(`.pl-c[data-i="${i}"]`, m.el)?.value) || 1; const el = $(`.pl-ct[data-i="${i}"]`, m.el); if (el) el.textContent = c > 1 ? `${fmtN(s.miktar)} paket × ${fmtN(c)} = stoktan ${fmtN(num(s.miktar) * c)} adet düşer` : ''; };
      $$('.pl-c', m.el).forEach((inp) => { ctYaz(+inp.dataset.i); inp.addEventListener('input', () => { satirlar[+inp.dataset.i].secildi = !!satirlar[+inp.dataset.i].bul; ctYaz(+inp.dataset.i); }); });
      $$('.pl-u', m.el).forEach((inp) => {
        const s = satirlar[+inp.dataset.i];
        const mevcut = s.bul ? urunler.find((u) => u.id === s.bul) : null;
        if (mevcut) inp.value = `${mevcut.kod} · ${mevcut.ad}`;
        picker(inp, { items: urunler, label: (u) => `${u.kod} · ${u.ad}`, sub: (u) => `stok ${fmtN(u.real_stok ?? 0)}`, onPick: (u) => { s.bul = u.id; s.secildi = true; inp.value = `${u.kod} · ${u.ad}`; } });
      });
      $('#pl-ak', m.el)?.addEventListener('click', async (e) => {
        try {
          await busy(e.currentTarget, async () => {
            for (const s of satirlar.filter((x) => x.secildi)) await api.rpc('platform_urun_sec', { p_id: p.id, p_kod: s.kod || '', p_ad: s.ad || '', p_urun_id: s.bul, p_carpan: Math.max(1, num($(`.pl-c[data-i="${satirlar.indexOf(s)}"]`, m.el)?.value) || 1) });
            const r = await api.rpc('platform_siparis_aktar', { p_id: p.id, p_zorla: true });
            if (r?.eslesmedi) throw new Error(`“${r.eslesmedi}” için bizdeki ürünü seçin`);
            m.close(); cache.dirty('urunler', 'cariler');
            toast(r?.elle ? 'Elle girilmiş siparişe bağlandı' : 'Sipariş programa aktarıldı', 'ok');
            if (r?.id) go(`#/siparis/${r.id}`); else render();
          });
        } catch (err) { fail(err); }
      });
      $('#pl-bag', m.el)?.addEventListener('click', async () => {
        const t = new Date((p.tarih || new Date().toISOString()).slice(0, 10) + 'T12:00:00Z'); t.setUTCDate(t.getUTCDate() - 3);
        const bagli = new Set(data.filter((x) => x.siparis_id).map((x) => x.siparis_id));
        const sip = (await api.get('v_siparisler', `select=id,fis_no,tarih,cari_unvan,genel_toplam,durum&durum=neq.İptal&tarih=gte.${t.toISOString().slice(0, 10)}&order=tarih.asc&limit=500`)).filter((s) => !bagli.has(s.id));
        modal({
          title: 'Hangi siparişe bağlansın?',
          body: `<p class="tiny" style="margin:0 0 8px">${esc(p.musteri || '')} · ${fmtD(p.tarih)} · ${fmtTL(p.brut)}. Elle girdiğiniz siparişi seçin; tutarı değişmez, kargo bilgisi o siparişte görünür.</p>
            <div class="field picker"><input class="input" id="bg-q" placeholder="Cari adı veya fiş no…" autocomplete="off"></div>`,
          foot: '<button class="btn" data-close>Vazgeç</button>',
          onMount: (m2) => picker($('#bg-q', m2.el), {
            items: sip, label: (s) => `${s.cari_unvan} · Fiş ${s.fis_no}`, sub: (s) => `${fmtD(s.tarih)} · ${fmtTL(s.genel_toplam)} · ${esc(s.durum)}`,
            onPick: async (s) => {
              try { await api.rpc('platform_siparis_bagla', { p_id: p.id, p_siparis_id: s.id }); m2.close(); m.close(); toast(`Fiş ${s.fis_no} ile bağlandı`, 'ok'); go(`#/siparis/${s.id}`); } catch (err) { fail(err); }
            }
          })
        });
      });
    }
  });
}

const odemeTabs = (k) => `<div class="chips" style="margin-bottom:10px">${[['#/odemeler', 'odeme', 'Ödeme takvimi'], ['#/paytr', 'paytr', 'PayTR tahsilatları']].map(([h, kk, t]) => `<a class="chip ${k === kk ? 'on' : ''}" href="${h}">${t}</a>`).join('')}</div>`;
const ptHesap = (h) => (h === 'PayTR 2' ? 'PayTR · 2. hesap' : 'PayTR · 1. hesap');
const ptSaat = (p) => (/\d{1,2}:\d{2}/.exec(p.islem_zamani || '') || [''])[0];

async function viewPaytr() {
  topbar('PayTR Tahsilatları', { back: !wideScr(), actions: isAdmin() ? `<button class="tb-btn" id="pt-yenile">${icon('download')}PayTR'den çek</button>` : '' });
  const ui = state.ui.paytr ||= { f: 'Eşleşmemiş', hesap: '', q: '' };
  const [data, cariler] = await Promise.all([api.get('v_paytr_islemler', 'select=*&order=islem_tarihi.desc,id.desc&limit=5000'), cache.cariler()]);
  const hesaplar = [...new Set(data.map((p) => p.hesap))].sort();
  const yeniEs = new Set(); // bu ekranda yeni eslestirilenler "Eşleşmemiş" filtresinde de gorunur kalsin (makbuz icin)
  // PayTR odeyen firma adini vermez; ayni kartla daha once eslesmis cari "kart hafizasi" olarak onerilir (en son eslesme)
  const kartHaf = () => {
    const m = {};
    [...data].filter((p) => p.kart_no && p.durum === 'Cari' && p.cari_id && p.islem_tipi !== 'İade')
      .sort((a, b) => String(a.islem_tarihi).localeCompare(String(b.islem_tarihi)) || a.id - b.id)
      .forEach((p) => { const k = `${p.hesap}|${p.kart_no}`; m[k] = { cari_id: p.cari_id, unvan: p.cari_unvan, tip: p.fatura_tipi, n: (m[k]?.n || 0) + 1 }; });
    return m;
  };
  let haf = null; // her cizimde yeniden hesaplanir
  const oneri = (p) => (p.durum === 'Bekliyor' && p.kart_no ? (haf ||= kartHaf())[`${p.hesap}|${p.kart_no}`] : null);
  $('#view').innerHTML = `${odemeTabs('paytr')}
    <div class="toolbar"><div class="search">${icon('search')}<input id="q" placeholder="Tutar, sipariş no, kart, cari ara…" value="${esc(ui.q)}"></div></div>
    <div class="chips" id="pt-c">${['Eşleşmemiş', 'Eşleşmiş', 'Tümü'].map((d) => `<button class="chip ${ui.f === d ? 'on' : ''}" data-f="${d}">${d}</button>`).join('')}
      ${hesaplar.length > 1 ? `<span style="width:8px"></span>${[['', 'Tüm hesaplar'], ...hesaplar.map((h) => [h, ptHesap(h)])].map(([v, t]) => `<button class="chip ${ui.hesap === v ? 'on' : ''}" data-h="${esc(v)}">${t}</button>`).join('')}` : ''}</div>
    <div id="sum" class="tiny" style="margin:0 4px 8px"></div>
    <div id="lst"></div>`;
  if (!data.length) {
    $('#lst').innerHTML = `<div class="card empty">Henüz PayTR kart işlemi yok.${isAdmin() ? ' Sağ üstteki “PayTR’den çek” ile son günlerin işlemlerini alabilirsiniz.' : ''} İşlemler gün içinde 2 saatte bir otomatik de çekilir.</div>`;
  }
  const draw = () => {
    haf = null;
    const q = norm(ui.q);
    const f = data.filter((p) => (ui.f === 'Tümü' || (ui.f === 'Eşleşmemiş' ? p.durum === 'Bekliyor' || yeniEs.has(p.id) : p.durum !== 'Bekliyor')) && (!ui.hesap || p.hesap === ui.hesap)
      && (!q || norm(`${p.siparis_no || ''} ${p.kart_no || ''} ${p.kart_marka || ''} ${p.cari_unvan || ''} ${fmtN(p.islem_tutari)} ${p.islem_tutari} ${p.makbuz_no ? 'makbuz ' + p.makbuz_no : ''} ${p.durum === 'Perakende' ? 'perakende' : ''} ${p.fis_no ? 'fiş ' + p.fis_no : ''} ${p.site_siparis_no || ''} ${p.site || ''}`).includes(q)));
    const bek = data.filter((p) => p.durum === 'Bekliyor' && (!ui.hesap || p.hesap === ui.hesap));
    const net = (arr) => arr.reduce((a, p) => a + (p.islem_tipi === 'İade' ? -1 : 1) * num(p.islem_tutari), 0);
    if (data.length) $('#sum').innerHTML = `<b style="color:var(--red)">${bek.length} eşleşmemiş</b> ödeme · ${fmtTL(net(bek))} &nbsp;·&nbsp; listede ${f.length} işlem`;
    if (!data.length) return;
    const gr = {}; f.slice(0, 600).forEach((p) => (gr[p.islem_tarihi] ||= []).push(p));
    $('#lst').innerHTML = Object.keys(gr).length ? Object.entries(gr).map(([d, a]) => `<div class="section-title">${fmtD(d)} <span class="tiny" style="text-transform:none;letter-spacing:0">${a.length} işlem · ${fmtTL(net(a))}</span></div>
      <div class="list">${a.map(ptRow).join('')}</div>`).join('') + (f.length > 600 ? '<div class="empty">İlk 600 işlem gösteriliyor, aramayı daraltın</div>' : '')
      : '<div class="card empty">Bu filtrede işlem yok</div>';
    bindPt();
  };
  const ptRow = (p) => {
    const ok = p.durum !== 'Bekliyor', iade = p.islem_tipi === 'İade';
    return `<div class="row pt-row ${ok ? 'pt-ok' : 'pt-bek'}" data-pt="${p.id}">
      <div class="main-col">
        <div class="t"><span class="num">${iade ? '−' : ''}${fmtTL(p.islem_tutari)}</span> ${iade ? '<span class="badge b-orange">İade</span>' : ''} ${num(p.taksit) > 1 ? `<span class="badge b-blue">${p.taksit} taksit</span>` : ''}</div>
        <div class="st">${[ptSaat(p), p.kart_marka, p.kart_no, p.siparis_no ? `Sipariş ${esc(p.siparis_no)}` : '', hesaplar.length > 1 ? ptHesap(p.hesap) : ''].filter(Boolean).map(esc).join(' · ')}</div>
        <div>${notIk('paytr_islemler', p.id)}</div>
        ${!ok && oneri(p) ? `<div class="pt-es" style="color:var(--muted)">Bu kart daha önce <b>${esc(oneri(p).unvan || 'cari')}</b> ile eşleşti${oneri(p).n > 1 ? ` (${oneri(p).n} kez)` : ''} · cari önceden seçildi, kontrol edip düşün</div>` : ''}
        ${!ok && p.site_siparis_no ? `<div class="pt-es" style="color:var(--muted)">${esc(p.site)} siparişi ${esc(p.site_siparis_no)} · programa aktarılınca kendiliğinden bağlanır</div>` : ''}
        ${ok && p.durum === 'Sipariş' ? `<div class="pt-es">✓ <a href="#/siparis/${p.siparis_id}"><b>Fiş ${p.fis_no ?? ''}</b></a> · ${esc(p.site || 'site')} ${esc(p.site_siparis_no || '')}${p.cari_id ? ` · <a href="#/cari/${p.cari_id}">${esc(p.cari_unvan || '')}</a>` : ''} · Makbuz #${p.makbuz_no}</div>` : ''}
        ${ok && p.durum !== 'Sipariş' ? `<div class="pt-es">✓ ${p.durum === 'Perakende' ? '<b>Perakende</b>' : `${p.cari_id ? `<a href="#/cari/${p.cari_id}"><b>${esc(p.cari_unvan || 'Cari')}</b></a>` : `<b>${esc(p.cari_unvan || 'Cari')}</b>`} · ${p.fatura_tipi}`} · Makbuz #${p.makbuz_no}</div>` : ''}
      </div>
      <div class="pt-act">${ok
        ? `<button class="btn sm" data-mk="${p.id}">${icon('download')}Makbuz</button>${isAdmin() ? `<button class="btn sm" data-ga="${p.id}">Geri al</button>` : ''}`
        : `<div class="picker pt-pick"><input class="input pt-cari" data-id="${p.id}" placeholder="Cari seç…" autocomplete="off"></div>
           <div class="seg pt-tip" data-id="${p.id}"><button type="button" data-v="R" class="on">R</button><button type="button" data-v="GR">GR</button></div>
           <button class="btn sm green" data-td="${p.id}">${iade ? 'İadeyi düş' : 'Tahsilat düş'}</button>
           <button class="btn sm" data-pr="${p.id}">Perakende</button>`}
      </div></div>`;
  };
  const secim = {}; // islem id -> secilen cari
  const oneriYok = new Set(); // kart hafizasi onerisini silen kullanicinin secimi yeniden doldurulmasin
  const bindPt = () => {
    $$('.pt-cari', $('#lst')).forEach((inp) => {
      const id = +inp.dataset.id;
      const o = oneri(data.find((p) => p.id === id));
      if (o && !secim[id] && !oneriYok.has(id)) { const c = cariler.find((x) => x.id === o.cari_id); if (c) secim[id] = c; }
      if (o && o.tip && secim[id]?.id === o.cari_id) { const seg = $(`.pt-tip[data-id="${id}"]`, $('#lst')); if (seg) $$('button', seg).forEach((b) => b.classList.toggle('on', b.dataset.v === o.tip)); }
      if (secim[id]) inp.value = secim[id].unvan;
      picker(inp, {
        items: () => cariler, label: (c) => c.unvan, sub: (c) => `${esc(c.kod || '')} · R ${fmtTL(c.bakiye_r)} · GR ${fmtTL(c.bakiye_gr)}`,
        onPick: (c) => {
          secim[id] = c; inp.value = c.unvan;
          const seg = $(`.pt-tip[data-id="${id}"]`, $('#lst'));
          const tip = num(c.bakiye_gr) > num(c.bakiye_r) ? 'GR' : 'R';
          $$('button', seg).forEach((b) => b.classList.toggle('on', b.dataset.v === tip));
        }
      });
      inp.addEventListener('input', () => { if (secim[id] && inp.value !== secim[id].unvan) { delete secim[id]; oneriYok.add(id); } });
    });
    $$('.pt-tip', $('#lst')).forEach((seg) => (seg.onclick = (e) => { const b = e.target.closest('button'); if (!b) return; e.stopPropagation(); $$('button', seg).forEach((x) => x.classList.toggle('on', x === b)); }));
    const bul = (id) => data.find((p) => p.id === id);
    const isle = async (btn, p, cari) => {
      const tip = cari ? ($(`.pt-tip[data-id="${p.id}"] button.on`, $('#lst'))?.dataset.v || 'R') : 'R';
      const r = await busy(btn, () => api.rpc('paytr_eslestir', { p_id: p.id, p_cari_id: cari ? cari.id : null, p_fatura_tipi: tip }));
      Object.assign(p, { durum: cari ? 'Cari' : 'Perakende', cari_id: cari?.id || null, cari_unvan: cari?.unvan || null, fatura_tipi: cari ? tip : null, makbuz_no: r.makbuz_no, cari_hareket_id: r.cari_hareket_id });
      if (cari) cache.dirty('cariler');
      yeniEs.add(p.id);
      toast(cari ? `${cari.unvan}: ${fmtTL(p.islem_tutari)} ${p.islem_tipi === 'İade' ? 'iade borç olarak' : 'tahsilat'} işlendi (${tip}) · Makbuz #${r.makbuz_no}` : `Perakende olarak işaretlendi · Makbuz #${r.makbuz_no}`, 'ok');
      draw();
    };
    $$('[data-td]', $('#lst')).forEach((b) => (b.onclick = async (e) => {
      e.stopPropagation(); const p = bul(+b.dataset.td), c = secim[p.id];
      if (!c) { toast('Önce cari seçin', 'err'); $(`.pt-cari[data-id="${p.id}"]`, $('#lst'))?.focus(); return; }
      try { await isle(b, p, c); } catch (err) { fail(err); }
    }));
    $$('[data-pr]', $('#lst')).forEach((b) => (b.onclick = async (e) => { e.stopPropagation(); try { await isle(b, bul(+b.dataset.pr), null); } catch (err) { fail(err); } }));
    $$('[data-mk]', $('#lst')).forEach((b) => (b.onclick = (e) => { e.stopPropagation(); makbuzGoster(bul(+b.dataset.mk)); }));
    $$('[data-ga]', $('#lst')).forEach((b) => (b.onclick = async (e) => {
      e.stopPropagation(); const p = bul(+b.dataset.ga);
      if (!(await confirmBox('Eşleştirme geri alınsın mı?', p.durum === 'Sipariş' ? `Fiş ${p.fis_no ?? ''} (${esc(p.site_siparis_no || '')}) bağlantısı kaldırılacak ve ödeme tekrar “eşleşmemiş” olacak; bu ödeme bir daha otomatik bağlanmaz.${p.cari_hareket_id ? ' Caride oluşan tahsilat kaydı silinir.' : ''}` : p.durum === 'Cari' ? `<b>${esc(p.cari_unvan || '')}</b> carisindeki ${fmtTL(p.islem_tutari)} tahsilat kaydı silinecek ve ödeme tekrar “eşleşmemiş” olacak. Makbuz #${p.makbuz_no} geçersiz olur.` : 'Ödeme tekrar “eşleşmemiş” olacak.', 'Geri al', true))) return;
      try { await api.rpc('paytr_eslesme_kaldir', { p_id: p.id }); Object.assign(p, { durum: 'Bekliyor', cari_id: null, cari_unvan: null, fatura_tipi: null, makbuz_no: null, cari_hareket_id: null, siparis_id: null, fis_no: null, site: null, site_siparis_no: null }); cache.dirty('cariler'); toast('Geri alındı', 'ok'); draw(); } catch (err) { fail(err); }
    }));
    $$('[data-pt]', $('#lst')).forEach((row) => row.addEventListener('click', (e) => { if (!e.target.isConnected || e.target.closest('button,input,a,.picker,.seg')) return; ptDetay(bul(+row.dataset.pt)); }));
  };
  $('#q').oninput = (e) => { ui.q = e.target.value; draw(); };
  $('#pt-c').onclick = (e) => {
    const b = e.target.closest('.chip'); if (!b) return;
    if (b.dataset.f) ui.f = b.dataset.f; if (b.dataset.h !== undefined) ui.hesap = b.dataset.h;
    $$('#pt-c .chip').forEach((c) => c.classList.toggle('on', c.dataset.f ? c.dataset.f === ui.f : c.dataset.h === ui.hesap));
    draw();
  };
  $('#pt-yenile')?.addEventListener('click', (e) => busy(e.currentTarget, async () => {
    const hs = ['PayTR', 'PayTR 2'], msj = [];
    for (const h of hs) {
      const r = await (await api.raw('functions/v1/platform-odemeler', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ platform: h }) })).json().catch(() => ({}));
      const s = r.sonuc?.[h]; if (s) msj.push(`${ptHesap(h)}: ${s.hata ? 'hata – ' + s.hata : s.islem || 'tamam'}`);
    }
    toast(msj.join(' · ') || 'Yanıt alınamadı', msj.some((m) => m.includes('hata')) ? 'err' : 'ok');
    render();
  }).catch(fail));
  draw();
}

function ptDetay(p) {
  const satir = (l, v) => (v === null || v === undefined || v === '' ? '' : `<tr><td class="muted" style="padding:6px 10px 6px 0;white-space:nowrap">${l}</td><td style="padding:6px 0;font-weight:600">${v}</td></tr>`);
  const ham = p.ham && typeof p.ham === 'object' ? Object.entries(p.ham) : [];
  modal({
    title: `${p.islem_tipi === 'İade' ? 'İade' : 'Kart ödemesi'} · ${fmtTL(p.islem_tutari)}`,
    body: `<table style="width:100%;border-collapse:collapse;font-size:15px">
        ${satir('Durum', p.durum === 'Bekliyor' ? '<span style="color:var(--red)">Eşleşmemiş</span>' : `<span style="color:var(--green)">✓ ${p.durum === 'Sipariş' ? `<a href="#/siparis/${p.siparis_id}">Fiş ${p.fis_no ?? ''}</a> · ${esc(p.site || '')} ${esc(p.site_siparis_no || '')} · ${esc(p.cari_unvan || '')}` : p.durum === 'Perakende' ? 'Perakende' : esc(p.cari_unvan || '') + ' · ' + p.fatura_tipi}</span> · Makbuz #${p.makbuz_no}`)}
        ${satir('Hesap', ptHesap(p.hesap))}
        ${satir('İşlem tarihi', esc(p.islem_zamani || fmtD(p.islem_tarihi)))}
        ${satir('İşlem tipi', p.islem_tipi)}
        ${satir('İşlem tutarı', fmtTL(p.islem_tutari))}
        ${satir('Ödeme tutarı (müşteriden çekilen)', p.odeme_tutari != null ? fmtTL(p.odeme_tutari) : '')}
        ${satir('PayTR kesintisi', p.kesinti_tutari != null ? `${fmtTL(p.kesinti_tutari)}${p.kesinti_orani != null ? ` (%${fmtN(p.kesinti_orani)})` : ''}` : '')}
        ${satir('Net (hesabınıza geçecek)', p.net_tutar != null ? fmtTL(p.net_tutar) : '')}
        ${satir('Taksit', num(p.taksit) > 1 ? `${p.taksit} taksit` : 'Tek çekim')}
        ${satir('Kart', esc([p.kart_marka, p.kart_no].filter(Boolean).join(' · ')))}
        ${satir('Ödeme tipi', esc(p.odeme_tipi || ''))}
        ${satir('Sipariş no', esc(p.siparis_no || ''))}
        ${satir('Para birimi', p.para_birimi !== 'TRY' ? p.para_birimi : '')}
      </table>
      ${ham.length ? `<details class="gum"><summary>PayTR’den gelen tüm alanlar</summary><table style="width:100%;font-size:13px">${ham.map(([k, v]) => `<tr><td class="muted" style="padding:3px 10px 3px 0">${esc(k)}</td><td style="padding:3px 0;word-break:break-all">${esc(typeof v === 'object' ? JSON.stringify(v) : String(v))}</td></tr>`).join('')}</table></details>` : ''}`,
    foot: `<button class="btn" data-close>Kapat</button>${p.durum !== 'Bekliyor' ? `<button class="btn primary" id="pd-mk">${icon('download')}Makbuz</button>` : ''}`,
    onMount: (m) => { $('#pd-mk', m.el)?.addEventListener('click', () => { m.close(); makbuzGoster(p); }); }
  });
}

/* sayiyi Turkce yaziya cevir (makbuz "Yalniz" satiri) */
function yaziyla(n) {
  const B = ['', 'bir', 'iki', 'üç', 'dört', 'beş', 'altı', 'yedi', 'sekiz', 'dokuz'], O = ['', 'on', 'yirmi', 'otuz', 'kırk', 'elli', 'altmış', 'yetmiş', 'seksen', 'doksan'];
  const uc = (x) => { const y = Math.floor(x / 100), o = Math.floor((x % 100) / 10), b = x % 10; return (y ? (y > 1 ? B[y] : '') + 'yüz' : '') + O[o] + B[b]; };
  const yaz = (x) => {
    if (x === 0) return 'sıfır';
    const K = ['', 'bin', 'milyon', 'milyar']; let s = '', i = 0;
    while (x > 0) { const g = x % 1000; if (g) s = (i === 1 && g === 1 ? '' : uc(g)) + K[i] + s; x = Math.floor(x / 1000); i++; }
    return s;
  };
  const tl = Math.floor(Math.round(n * 100) / 100), kr = Math.round((n - tl) * 100);
  return `${yaz(tl)} Türk Lirası${kr ? ' ' + yaz(kr) + ' Kuruş' : ''}`;
}

function makbuzCanvas(p, opt = {}) {
  const W = 1240, pad = 80, H = 2000;
  const cv = document.createElement('canvas'); cv.width = W; cv.height = H;
  const c = cv.getContext('2d');
  const F = (w, sz) => `${w} ${sz}px -apple-system, "Segoe UI", Roboto, Helvetica, Arial, sans-serif`;
  const kes = (t, w) => { t = String(t ?? ''); while (c.measureText(t).width > w && t.length > 3) t = t.slice(0, -2); return t; };
  const iade = p.islem_tipi === 'İade';
  const pb = p.para_birimi && p.para_birimi !== 'TRY' ? p.para_birimi : 'TRY';
  const para = (v) => (pb === 'TRY' ? fmtTL(v) : fmtPB(v, pb));
  c.fillStyle = '#fff'; c.fillRect(0, 0, W, H);
  c.fillStyle = '#16213a'; c.fillRect(0, 0, W, 150);
  c.textBaseline = 'middle';
  c.fillStyle = '#fff'; c.font = F(800, 46); c.fillText(kes(state.ayarlar?.firma_adi || 'Firmam', 640), pad, 62);
  c.font = F(500, 26); c.fillStyle = '#c9d2e6'; c.fillText(iade ? 'Kredi Kartı İade Makbuzu' : 'Kredi Kartı Tahsilat Makbuzu', pad, 112);
  c.textAlign = 'right'; c.fillStyle = '#fff'; c.font = F(800, 44); c.fillText(p.makbuz_no ? `No ${p.makbuz_no}` : "", W - pad, 62);
  c.font = F(600, 26); c.fillStyle = '#c9d2e6'; c.fillText(String(p.islem_zamani || fmtD(p.islem_tarihi)), W - pad, 112);
  c.textAlign = 'left';
  let y = 215;
  c.fillStyle = '#5b6578'; c.font = F(600, 24); c.fillText(iade ? 'İADE YAPILAN' : 'ÖDEMEYİ YAPAN', pad, y);
  c.fillStyle = '#16213a'; c.font = F(800, 38);
  c.fillText(kes(p.durum === 'Perakende' ? 'Perakende müşteri' : p.cari_unvan || '', W - 2 * pad), pad, y + 46);
  const cr = opt.cari;
  const alt = [p.cari_kod, cr?.vergi_no ? `VKN/TC ${cr.vergi_no}` : '', cr?.telefon, [cr?.adres, cr?.sehir].filter(Boolean).join(' ')].filter(Boolean).join('  ·  ');
  if (alt) { c.fillStyle = '#5b6578'; c.font = F(500, 24); c.fillText(kes(alt, W - 2 * pad), pad, y + 90); }
  y = 380;
  c.fillStyle = '#f1f4f9'; c.fillRect(pad - 10, y - 50, W - 2 * pad + 20, 150);
  c.fillStyle = '#5b6578'; c.font = F(600, 24); c.fillText(iade ? 'İADE TUTARI' : 'TAHSİL EDİLEN TUTAR', pad + 10, y - 14);
  c.fillStyle = '#16213a'; c.font = F(800, 64); c.fillText(para(p.islem_tutari), pad + 10, y + 42);
  y = 560;
  c.fillStyle = '#5b6578'; c.font = F(500, 26);
  c.fillText(kes('Yalnız: ' + yaziyla(num(p.islem_tutari)), W - 2 * pad), pad, y);
  y = 630;
  c.fillStyle = '#16213a'; c.font = F(800, 26); c.fillText('İŞLEM BİLGİLERİ (PayTR)', pad, y); y += 20;
  c.strokeStyle = '#16213a'; c.lineWidth = 2; c.beginPath(); c.moveTo(pad, y); c.lineTo(W - pad, y); c.stroke(); y += 40;
  const h = p.ham && typeof p.ham === 'object' ? p.ham : {};
  const kv = [
    ['İşlem tipi', iade ? 'İade' : 'Satış (kart ile ödeme)'],
    ['İşlem tarihi', String(p.islem_zamani || h.islem_tarihi || fmtD(p.islem_tarihi))],
    ['Ödeme yöntemi', [p.odeme_tipi || h.odeme_tipi, 'Kredi / banka kartı'].filter(Boolean).join(' · ')],
    ['Kart', [p.kart_marka, p.kart_no].filter(Boolean).join(' · ')],
    ['Taksit', num(p.taksit) > 1 ? `${p.taksit} taksit` : 'Tek çekim'],
    ['İşlem tutarı', para(p.islem_tutari)],
    ['Karttan çekilen tutar', p.odeme_tutari != null ? para(p.odeme_tutari) + (num(p.odeme_tutari) - num(p.islem_tutari) > 0.009 ? `  (vade farkı ${para(num(p.odeme_tutari) - num(p.islem_tutari))})` : '') : ''],
    ['Para birimi', pb === 'TRY' ? 'TL' : pb],
    ['PayTR sipariş no', p.siparis_no || h.siparis_no || ''],
    ['İade referansı', h.iade_referans || ''],
    ['PayTR hesabı', ptHesap(p.hesap)],
    ['Bağlı sipariş', p.fis_no ? `Fiş ${p.fis_no}${p.site_siparis_no ? ` · ${p.site} ${p.site_siparis_no}` : ''}` : ''],
    ['Cari hesap', p.durum === 'Cari' ? `Cari hesabınıza ${iade ? 'borç' : 'alacak'} kaydedildi` : p.durum === 'Perakende' ? 'Perakende satış' : p.durum === 'Sipariş' ? 'Siparişe bağlı' : ''],
  ];
  if (opt.kesinti) kv.push(
    ['PayTR kesinti oranı', p.kesinti_orani != null ? `%${fmtN(p.kesinti_orani)}` : ''],
    ['PayTR kesinti tutarı', p.kesinti_tutari != null ? para(p.kesinti_tutari) : ''],
    ['Net (hesaba geçen)', p.net_tutar != null ? para(p.net_tutar) : '']);
  kv.filter(([, v]) => v !== '' && v != null).forEach(([k, v], i) => {
    if (i % 2 === 0) { c.fillStyle = '#f7f9fc'; c.fillRect(pad - 10, y - 24, W - 2 * pad + 20, 48); }
    c.fillStyle = '#5b6578'; c.font = F(600, 24); c.fillText(k, pad, y);
    c.fillStyle = '#16213a'; c.font = F(600, 26); c.fillText(kes(v, W - 2 * pad - 340), pad + 340, y);
    y += 48;
  });
  if (p.aciklama_ek) { y += 10; c.fillStyle = '#5b6578'; c.font = F(500, 22); c.fillText(kes(p.aciklama_ek, W - 2 * pad), pad, y); y += 36; }
  y += 20; c.fillStyle = '#7a8496'; c.font = F(500, 20);
  c.fillText(kes('Bu ödeme PayTR ödeme kuruluşu aracılığıyla kart ile alınmıştır.', W - 2 * pad), pad, y);
  y = Math.max(y + 90, 1150);
  c.strokeStyle = '#16213a'; c.lineWidth = 2;
  c.beginPath(); c.moveTo(W - pad - 380, y); c.lineTo(W - pad, y); c.stroke();
  c.fillStyle = '#5b6578'; c.font = F(600, 24); c.textAlign = 'center'; c.fillText('Tahsil eden · kaşe / imza', W - pad - 190, y + 30); c.textAlign = 'left';
  c.fillStyle = '#7a8496'; c.font = F(500, 20); c.fillText(`Düzenlenme: ${fmtD(today())}`, pad, y + 30);
  const out = document.createElement('canvas'); out.width = W; out.height = Math.min(H, y + 70);
  out.getContext('2d').drawImage(cv, 0, 0);
  return out;
}

/* canvas -> tek sayfalik PDF (JPEG gomulu) */
function canvasPdf(cv, pw = 595.28) {
  const jpg = atob(cv.toDataURL('image/jpeg', 0.92).split(',')[1]);
  pw = Math.round(pw * 100) / 100; const ph = Math.round(pw * cv.height / cv.width * 100) / 100;
  const icerik = `q ${pw} 0 0 ${ph} 0 0 cm /Im0 Do Q`;
  const obj = [
    '<< /Type /Catalog /Pages 2 0 R >>',
    '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
    `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${pw} ${ph}] /Resources << /XObject << /Im0 5 0 R >> >> /Contents 4 0 R >>`,
    `<< /Length ${icerik.length} >>\nstream\n${icerik}\nendstream`,
    `<< /Type /XObject /Subtype /Image /Width ${cv.width} /Height ${cv.height} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${jpg.length} >>\nstream\n${jpg}\nendstream`
  ];
  let s = '%PDF-1.4\n%\xE2\xE3\xCF\xD3\n'; const off = [];
  obj.forEach((o, i) => { off.push(s.length); s += `${i + 1} 0 obj\n${o}\nendobj\n`; });
  const x = s.length;
  s += `xref\n0 ${obj.length + 1}\n0000000000 65535 f \n${off.map((o) => String(o).padStart(10, '0') + ' 00000 n \n').join('')}trailer\n<< /Size ${obj.length + 1} /Root 1 0 R >>\nstartxref\n${x}\n%%EOF`;
  const b = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) b[i] = s.charCodeAt(i) & 255;
  return new Blob([b], { type: 'application/pdf' });
}

async function makbuzGoster(p) {
  await cache.ayarlar();
  const cari = p.cari_id ? (await api.get('cariler', `select=kod,unvan,vergi_no,telefon,adres,sehir&id=eq.${p.cari_id}`).catch(() => []))[0] : null;
  const ad = `Makbuz-${p.makbuz_no}.pdf`;
  const ios = /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  const standalone = window.navigator.standalone === true || window.matchMedia('(display-mode: standalone)').matches;
  let cv, pdf;
  const ciz = (m) => { cv = makbuzCanvas(p, { cari, kesinti: $('#mk-kes', m.el)?.checked }); pdf = canvasPdf(cv); $('#mk-img', m.el).src = cv.toDataURL('image/png'); };
  modal({
    title: `Makbuz #${p.makbuz_no}`,
    body: `${ios ? '<p class="small muted" style="margin-top:0">Müşteriye göndermek ya da yazdırmak için “Paylaş”a basın; WhatsApp, e-posta veya <b>Yazdır</b>’ı seçin.</p>' : ''}
      <label class="check" style="margin:0 0 8px"><input type="checkbox" id="mk-kes"> PayTR kesinti ve net tutarı da ekle <span class="tiny">(kendi kaydınız için; müşteriye giden makbuzda genelde olmaz)</span></label>
      <div style="border:1px solid var(--line);border-radius:12px;overflow:hidden;background:#fff"><img id="mk-img" style="width:100%;display:block" alt="Makbuz"></div>`,
    foot: `${!(ios && standalone) ? `<button class="btn" id="mk-print">${icon('print')}Yazdır</button>` : ''}<button class="btn" id="mk-dl">${icon('download')}PDF indir</button>${navigator.canShare ? `<button class="btn primary" id="mk-share">Paylaş${ios ? ' / Yazdır' : ''}</button>` : ''}`,
    onMount: (m) => {
      ciz(m);
      $('#mk-kes', m.el).onchange = () => ciz(m);
      $('#mk-dl', m.el).onclick = () => { const a = document.createElement('a'); a.href = URL.createObjectURL(pdf); a.download = ad; document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1000); };
      $('#mk-print', m.el)?.addEventListener('click', () => { $('#print-root').innerHTML = `<img src="${cv.toDataURL('image/png')}" style="width:100%">`; setTimeout(() => window.print(), 50); });
      $('#mk-share', m.el)?.addEventListener('click', async () => {
        try { const file = new File([pdf], ad, { type: 'application/pdf' }); if (navigator.canShare({ files: [file] })) await navigator.share({ files: [file], title: `Makbuz ${p.makbuz_no}` }); else $('#mk-dl', m.el).click(); }
        catch (e) { if (e.name !== 'AbortError') fail(e); }
      });
    }
  });
}

async function yedekAl() {
  const T = [
    ['Urunler', 'v_stok', 'select=kod,ad,kategori,birim,satis_fiyati,min_stok,toplam_giris,toplam_cikis,real_stok,bekleyen_siparis,sevk_sonrasi_stok,son_alis_fiyati,durum,aktif&order=kod'],
    ['Cariler', 'v_cariler', 'select=kod,unvan,tip,yetkili,telefon,eposta,sehir,adres,vergi_no,bakiye_r,bakiye_gr,bakiye,aktif,notlar&order=kod'],
    ['Siparisler', 'v_siparisler', 'select=fis_no,tarih,cari_kod,cari_unvan,fatura_tipi,para_birimi,kur,maliyet_yontemi,gonderim_sekli,sevk_sehri,durum,sevk_tarihi,kdv_orani,ara_toplam,kdv_tutari,genel_toplam,aciklama&order=fis_no'],
    ['Siparis Kalemleri', 'siparis_kalemleri', 'select=siparisler(fis_no),urunler(kod,ad),miktar,birim_fiyat,doviz_fiyat,tutar&order=id'],
    ['Stok Hareketleri', 'stok_hareketleri', 'select=tarih,urunler(kod,ad),tur,islem,fatura_tipi,kdv_orani,para_birimi,kur,doviz_maliyet,miktar,birim_maliyet,tedarikci,belge_no,aciklama,siparisler(fis_no)&order=tarih,id'],
    ['Cari Hareketler', 'v_cari_ekstre', 'select=tarih,cari_kod,cari_unvan,islem,fatura_tipi,belge_no,matrah,kdv_tutari,borc,alacak,para_birimi,kur,doviz_tutar,odeme_sekli,aciklama,yuruyen_bakiye&order=cari_kod,tarih,id'],
    ['Musteri Fiyatlari', 'musteri_fiyatlari', 'select=cariler(kod,unvan),urunler(kod,ad),fiyat,para_birimi,odeme_kosulu,tarih&order=id'],
    ['Fabrikalar', 'v_fabrikalar', 'select=ad,sehir,iletisim,siparis_toplam,odenen,bakiye,aktif_siparis,aktif,notlar&order=ad'],
    ['Ithalat Siparisleri', 'v_cin_siparisler', 'select=no,tarih,fabrika_ad,durum,para_birimi,kur,toplam,toplam_miktar,fabrika_odenen,fabrika_kalan,masraf_tl,nakliye_sekli,liman,konteyner_no,takip_no,tahmini_uretim,tahmini_yukleme,tahmini_varis,uretim_bitis,yukleme_tarihi,varis_tarihi,teslim_tarihi,aciklama&order=no'],
    ['Ithalat Kalemleri', 'cin_kalemler', 'select=cin_siparisler(no),urunler(kod,ad),miktar,birim_fiyat,vergi_tl&order=id'],
    ['Kasa', 'kasa', 'select=ad,para_birimi,tutar,kur,aciklama,guncelleme&order=sira,id'],
    ['Cek ve Platform', 'v_nakit_girisleri', 'select=tur,kaynak,belge_no,cari_kod,cari_unvan,kesideci,alis_tarihi,vade,tutar,para_birimi,kur,durum,tahsil_tarihi,ciro_edilen,aciklama&order=vade'],
    ['Odeme Plani', 'v_odeme_takvimi', 'select=yon,kategori,cin_no,fabrika_ad,fis_no,cari_unvan,aciklama,tetik,gun_sonra,yuzde,tutar_hesap,para_birimi,vade,vade_kesin,maliyete_dahil,odendi,odeme_tarihi,odenen_kur&order=id']
  ];
  const flat = (o, p = '') => Object.entries(o).reduce((a, [k, v]) => (v && typeof v === 'object' && !Array.isArray(v) ? Object.assign(a, flat(v, p + k + '_')) : ((a[p + k] = v), a)), {});
  const sheets = [];
  const hepsi = async (t, q) => { const out = []; for (let off = 0; ; off += 1000) { const p = await api.get(t, `${q}&limit=1000&offset=${off}`); out.push(...p); if (p.length < 1000) break; } return out; };
  for (const [name, t, q] of T) { const rows = (await hepsi(t, q)).map((r) => flat(r)); sheets.push({ name, rows }); }
  // tam yedek: her tablo, her sutun (API anahtarlari haric) — yonetici ise
  try {
    const tam = await api.rpc('yedek_tam', {});
    const hucre = (v) => v !== null && typeof v === 'object' ? JSON.stringify(v).slice(0, 32000) : typeof v === 'string' ? v.slice(0, 32000) : v;
    sheets.push({ name: 'TAM YEDEK - Icindekiler', rows: Object.entries(tam).map(([t, rows]) => ({ tablo: t, satir: rows.length, sayfa: `T_${t}`.slice(0, 31) })) });
    for (const [t, rows] of Object.entries(tam)) { const kolon = [...new Set(rows.flatMap((x) => Object.keys(x)))]; sheets.push({ name: `T_${t}`.slice(0, 31), rows: rows.map((x) => Object.fromEntries(kolon.map((k) => [k, hucre(x[k])]))) }); }
  } catch { /* yonetici degilse sadece ozet sayfalar */ }
  const blob = xlsxBlob(sheets);
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob); a.download = `yedek-${today()}.xlsx`;
  document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
  toast('Yedek indirildi', 'ok');
}
function xlsxBlob(sheets) {
  const x = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c])).replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, '');
  const col = (n) => { let s = ''; n++; while (n) { const m = (n - 1) % 26; s = String.fromCharCode(65 + m) + s; n = Math.floor((n - 1) / 26); } return s; };
  const files = {};
  sheets.forEach((sh, si) => {
    const keys = sh.rows.length ? Object.keys(sh.rows[0]) : ['(bos)'];
    const rowXml = (vals, r) => `<row r="${r}">${vals.map((v, c) => {
      const ref = col(c) + r;
      if (v === null || v === undefined || v === '') return '';
      if (typeof v === 'number' || (typeof v === 'string' && /^-?\d+(\.\d+)?$/.test(v) && v.length < 16 && !/^0\d/.test(v))) return `<c r="${ref}"><v>${v}</v></c>`;
      if (typeof v === 'boolean') return `<c r="${ref}" t="inlineStr"><is><t>${v ? 'Evet' : 'Hayır'}</t></is></c>`;
      return `<c r="${ref}" t="inlineStr"><is><t xml:space="preserve">${x(v)}</t></is></c>`;
    }).join('')}</row>`;
    const body = [rowXml(keys, 1), ...sh.rows.map((r, i) => rowXml(keys.map((k) => r[k]), i + 2))].join('');
    files[`xl/worksheets/sheet${si + 1}.xml`] = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews><sheetData>${body}</sheetData></worksheet>`;
  });
  files['[Content_Types].xml'] = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>${sheets.map((_, i) => `<Override PartName="/xl/worksheets/sheet${i + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`).join('')}</Types>`;
  files['_rels/.rels'] = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>`;
  files['xl/workbook.xml'] = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets>${sheets.map((s, i) => `<sheet name="${x(s.name).slice(0, 31)}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`).join('')}</sheets></workbook>`;
  files['xl/_rels/workbook.xml.rels'] = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${sheets.map((_, i) => `<Relationship Id="rId${i + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`).join('')}<Relationship Id="rId${sheets.length + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>`;
  files['xl/styles.xml'] = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><fonts count="1"><font><sz val="11"/><name val="Calibri"/></font></fonts><fills count="2"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill></fills><borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/></cellXfs></styleSheet>`;
  return new Blob([zipStore(files)], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
}
function zipStore(files) {
  const enc = new TextEncoder();
  const crcT = (() => { const t = new Uint32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return t; })();
  const crc = (b) => { let c = 0xffffffff; for (let i = 0; i < b.length; i++) c = crcT[(c ^ b[i]) & 0xff] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };
  const parts = [], central = []; let off = 0;
  for (const [name, content] of Object.entries(files)) {
    const nb = enc.encode(name), data = enc.encode(content), c = crc(data);
    const lh = new DataView(new ArrayBuffer(30));
    lh.setUint32(0, 0x04034b50, true); lh.setUint16(4, 20, true); lh.setUint16(6, 0x0800, true); lh.setUint16(8, 0, true);
    lh.setUint32(14, c, true); lh.setUint32(18, data.length, true); lh.setUint32(22, data.length, true); lh.setUint16(26, nb.length, true);
    parts.push(new Uint8Array(lh.buffer), nb, data);
    const ch = new DataView(new ArrayBuffer(46));
    ch.setUint32(0, 0x02014b50, true); ch.setUint16(4, 20, true); ch.setUint16(6, 20, true); ch.setUint16(8, 0x0800, true);
    ch.setUint32(16, c, true); ch.setUint32(20, data.length, true); ch.setUint32(24, data.length, true); ch.setUint16(28, nb.length, true); ch.setUint32(42, off, true);
    central.push(new Uint8Array(ch.buffer), nb);
    off += 30 + nb.length + data.length;
  }
  const csize = central.reduce((a, p) => a + p.length, 0);
  const end = new DataView(new ArrayBuffer(22));
  end.setUint32(0, 0x06054b50, true); end.setUint16(8, Object.keys(files).length, true); end.setUint16(10, Object.keys(files).length, true);
  end.setUint32(12, csize, true); end.setUint32(16, off, true);
  return new Blob([...parts, ...central, new Uint8Array(end.buffer)]);
}

/* ------------------------------------------------------------------ */
/* CIN SIPARISLERI · ODEME TAKVIMI · FABRIKALAR                         */
/* ------------------------------------------------------------------ */
const CIN_ASAMA = ['Sipariş Verildi', 'Üretimde', 'Üretim Bitti', 'Yüklendi', 'Limanda', 'Teslim Alındı'];
const ASAMA_TARIH = { 'Sipariş Verildi': 'tarih', 'Üretimde': 'uretim_baslangic', 'Üretim Bitti': 'uretim_bitis', 'Yüklendi': 'yukleme_tarihi', 'Limanda': 'varis_tarihi', 'Teslim Alındı': 'teslim_tarihi' };
const ASAMA_TAHMIN = { 'Üretim Bitti': 'tahmini_uretim', 'Yüklendi': 'tahmini_yukleme', 'Limanda': 'tahmini_varis' };
const ASAMA_KISA = { 'Sipariş Verildi': 'Sipariş verildi', 'Üretimde': 'Üretimde', 'Üretim Bitti': 'Üretim bitti', 'Yüklendi': 'Yüklendi', 'Limanda': 'Limanda / gümrükte', 'Teslim Alındı': 'Depoda', 'İptal': 'İptal' };
const TETIK = { 'Sipariş': 'Sipariş verilince', 'Üretim Bitti': 'Üretim bitince', 'Yüklendi': 'Yükleme yapılınca', 'Limanda': 'Limana varınca', 'Teslim Alındı': 'Depoya gelince', 'Sevk': 'Müşteriye sevk edilince', 'Tarih': 'Belirli bir tarihte' };
const MASRAF_KAT = ['Navlun', 'Sigorta', 'Gümrük vergisi', 'İthalat KDV', 'Liman', 'Ardiye', 'Müşavirlik', 'İç nakliye', 'TSE / test', 'Paketleme', 'Gümrük masrafı', 'Diğer'];
const MASRAF_DAHIL = Object.fromEntries(MASRAF_KAT.map((k) => [k, k !== 'İthalat KDV']));
const MASRAF_DAGITIM = Object.fromEntries(MASRAF_KAT.map((k) => [k, ['Navlun', 'Sigorta', 'Gümrük vergisi', 'İthalat KDV'].includes(k) ? 'Değer' : 'Adet']));
const GENEL_KAT = ['Verilen çek', 'Tedarikçi', 'Kira', 'Maaş', 'Vergi / SGK', 'Kredi', 'Fatura / abonelik', 'Diğer'];
const MASRAF_TETIK = { 'Navlun': 'Limanda', 'Sigorta': 'Yüklendi', 'Gümrük vergisi': 'Limanda', 'İthalat KDV': 'Limanda' };
const TR_GIDER = [['Liman', 'Liman'], ['Ardiye', 'Ardiye'], ['Müşavirlik', 'Müşavirlik'], ['İç nakliye', 'İç nakliye'], ['TSE / test', 'TSE / test'], ['Diğer', 'Damga / diğer']];
const PLAN_SABLON = {
  '30-70g35': [[30, 'Sipariş', 'Ön ödeme %30'], [70, 'Sipariş', 'Bakiye %70 (35. gün)', 35]],
  '30-30-40': [[30, 'Sipariş', 'Ön ödeme %30'], [30, 'Üretim Bitti', 'Üretim bitince %30'], [40, 'Limanda', 'Limana varınca %40']],
  '30-70y': [[30, 'Sipariş', 'Ön ödeme %30'], [70, 'Yüklendi', 'Yüklemede %70']],
  '30-70l': [[30, 'Sipariş', 'Ön ödeme %30'], [70, 'Limanda', 'Limana varınca %70']],
  '50-50t': [[50, 'Sipariş', 'Ön ödeme %50'], [50, 'Teslim Alındı', 'Teslimde %50']],
  'pesin': [[100, 'Sipariş', 'Peşin %100']]
};
const MUSTERI_SABLON_CIN = { ...PLAN_SABLON, '50-50s': [[50, 'Sipariş', 'Ön ödeme %50'], [50, 'Sevk', 'Sevkte %50']] };
const MUSTERI_SABLON = { '50-50s': MUSTERI_SABLON_CIN['50-50s'], '30-70s': [[30, 'Sipariş', 'Ön ödeme %30'], [70, 'Sevk', 'Sevkte %70']], 'pesin': PLAN_SABLON.pesin };
const SABLON_AD = {
  '30-70g35': '%30 sipariş · %70 siparişten 35 gün sonra',
  '30-30-40': '%30 sipariş · %30 üretim bitince · %40 limana varınca', '30-70y': '%30 sipariş · %70 yüklemede',
  '30-70l': '%30 sipariş · %70 limana varınca', '50-50t': '%50 sipariş · %50 depoya gelince', 'pesin': '%100 peşin (siparişte)',
  '50-50s': '%50 sipariş · %50 sevkte', '30-70s': '%30 sipariş · %70 sevkte'
};
const NAKLIYE = ['Deniz yolu', 'Hava yolu', 'Kara yolu', 'Ekspres kargo'];
const cinNo = (n, kod) => (kod && String(kod).trim()) || `CN-${n}`; // elle verilen ad varsa o
const cinBadge = (d) => `<span class="badge ${d === 'Teslim Alındı' ? 'b-green' : d === 'İptal' ? 'b-red' : d === 'Limanda' || d === 'Yüklendi' ? 'b-blue' : d === 'Sipariş Verildi' ? 'b-purple' : 'b-orange'}">${esc(ASAMA_KISA[d] || d || '')}</span>`;
const addDays = (iso, n) => { const d = new Date(iso + 'T12:00:00'); d.setDate(d.getDate() + n); return d.toISOString().slice(0, 10); };
const wideScr = () => window.matchMedia('(min-width: 900px)').matches;
const cinTabs = (k) => `<div class="chips">${[['#/cin', 'cin', 'Siparişler'], ['#/odemeler', 'odeme', 'Ödemeler'], ['#/fabrikalar', 'fab', 'Fabrikalar'], ['#/gtip', 'gtip', 'GTİP / vergi oranları']].map(([h, kk, t]) => `<a class="chip ${k === kk ? 'on' : ''}" href="${h}">${t}</a>`).join('')}</div>`;
/* Plan satirinin yaklasik TL karsiligi (kur yoksa son kullanilan kur) */
const tlTahmin = (p) => (p.tutar_tl !== null && p.tutar_tl !== undefined ? num(p.tutar_tl) : num(p.tutar_hesap) * (p.para_birimi === 'TRY' ? 1 : num(p.cin_kur) || guncelKur(p.para_birimi) || 0));

function cinRow(c) {
  const bitti = ['Teslim Alındı', 'İptal'].includes(c.durum);
  const eta = c.durum === 'Teslim Alındı' ? `Depoda ${fmtD(c.teslim_tarihi)}` : c.durum === 'İptal' ? '' : c.varis_tarihi ? `Limanda ${fmtD(c.varis_tarihi)}` : c.tahmini_varis ? `Tahmini varış ${fmtD(c.tahmini_varis)}` : 'Varış tarihi girilmedi';
  const gec = !bitti && !c.varis_tarihi && c.tahmini_varis && c.tahmini_varis < today();
  const ilerleme = c.durum === 'İptal' ? 0 : Math.round(((CIN_ASAMA.indexOf(c.durum) + 1) / CIN_ASAMA.length) * 100);
  return `<div class="row" data-go="#/cin/${c.id}">
    <div class="main-col"><div class="t">${cinNo(c.no, c.kod)} · ${esc(c.fabrika_ad)}</div>
      <div class="st">${cinBadge(c.durum)}<span>${fmtD(c.tarih)}</span>${eta ? `<span class="${gec ? 'pos' : ''}">${gec ? 'Gecikti · ' : ''}${eta}</span>` : ''}${num(c.musteri_siparis_sayisi) ? `<span class="badge">${c.musteri_siparis_sayisi} müşteri siparişi</span>` : ''}</div>
      <div class="prog"><i style="width:${ilerleme}%"></i></div></div>
    <div class="end"><div class="amt">${fmtPB(c.toplam, c.para_birimi)}</div><div class="tiny">${fmtN(c.toplam_miktar)} adet · ${num(c.fabrika_kalan) > 0.005 ? `kalan ${fmtPB(c.fabrika_kalan, c.para_birimi)}` : 'ödendi'}</div></div>
  </div>`;
}

/* ---------- Odeme plani satirlari (fabrika, vergi/masraf, musteri) ---------- */
function planRow(p, { baslik = false } = {}) {
  const gec = !p.odendi && p.vade && p.vade < today();
  const cariA = p.cari_id ? `<a href="#/cari/${p.cari_id}">${esc(p.cari_unvan || p.kategori)}</a>` : esc(p.cari_unvan || p.kategori);
  const fisA = p.fis_no && p.siparis_id ? ` · <a href="#/siparis/${p.siparis_id}">Fiş ${p.fis_no}</a>` : p.fis_no ? ` · Fiş ${p.fis_no}` : '';
  const cinA = p.cin_no ? ` · ${p.cin_id || p.cin_siparis_id ? `<a href="#/cin/${p.cin_id || p.cin_siparis_id}">${esc(cinNo(p.cin_no, p.cin_kod))}</a>` : esc(cinNo(p.cin_no, p.cin_kod))}` : '';
  const kim = p.kategori === 'Müşteri' ? `${cariA}${fisA}`
    : p.kategori === 'Fabrika' ? `${esc(p.fabrika_ad || 'Fabrika')}${cinA}`
      : p.kategori === 'Tedarikçi' ? `${cariA}${cinA}`
        : `${esc(p.gider_kategori || p.kategori)}${cinA}`;
  const zaman = p.tetik === 'Tarih' ? '' : `${TETIK[p.tetik]}${p.gun_sonra ? ` + ${p.gun_sonra} gün` : ''}`;
  const vadeTxt = p.vade ? `${p.vade_kesin ? '' : '≈ '}${fmtD(p.vade)}` : 'tarihi belli değil';
  const masrafMi = p.yon === 'Ödeme' && p.kategori !== 'Fabrika';
  const tlNot = p.para_birimi !== 'TRY' && tlTahmin(p) > 0 ? `<div class="tiny">≈ ${fmtTL(tlTahmin(p))}</div>` : '';
  return `<div class="row" data-pid="${p.id}">
    <div class="main-col"><div class="t">${baslik ? `<span class="badge ${p.yon === 'Tahsilat' ? 'b-green' : 'b-orange'}" style="margin-right:6px">${p.yon === 'Tahsilat' ? 'Tahsilat' : 'Ödeme'}</span>${kim}` : esc(p.aciklama || p.kategori)}</div>
      <div class="st">${baslik && p.aciklama ? `<span>${esc(p.aciklama)}</span>` : ''}${p.yuzde && !String(p.aciklama || '').includes('%') ? `<span>%${fmtN(p.yuzde)}</span>` : ''}${zaman ? `<span>${zaman}</span>` : ''}${masrafMi && p.cin_siparis_id ? (p.kaynak === 'vergi' ? '<span class="badge b-purple">hesaplandı · ürünlere işlendi</span>' : p.maliyete_dahil ? `<span class="badge b-blue">maliyete dahil · ${p.dagitim === 'Adet' ? 'adede' : 'değere'} göre</span>` : '<span class="badge">maliyete dahil değil</span>') : ''}</div><div>${notIk('odeme_plani', p.id)}</div></div>
    <div class="end"><div class="amt">${fmtPB(p.tutar_hesap, p.para_birimi)}</div>${tlNot}
      <div class="tiny ${gec ? 'pos' : ''}">${p.odendi ? `✓ ${p.yon === 'Tahsilat' ? 'tahsil edildi' : 'ödendi'} ${fmtD(p.odeme_tarihi)}${p.odenen_kur ? ` · kur ${fmtN(p.odenen_kur)}` : ''}` : `${gec ? 'GECİKTİ · ' : ''}${vadeTxt}`}</div>
      ${!p.odendi ? `<button class="btn sm ${p.yon === 'Tahsilat' ? 'orange' : 'green'}" data-ode="${p.id}" style="margin-top:6px">${p.yon === 'Tahsilat' ? 'Tahsil et' : 'Ödendi'}</button>` : ''}</div>
  </div>`;
}
function planOzet(rows, pb, toplam) {
  const plan = rows.reduce((a, p) => a + num(p.tutar_hesap), 0);
  const od = rows.filter((p) => p.odendi).reduce((a, p) => a + num(p.tutar_hesap), 0);
  const fark = Math.round((toplam - plan) * 100) / 100;
  return `<div class="row" style="cursor:default"><div class="main-col"><div class="st">Planlanan <b>${fmtPB(plan, pb)}</b> · ${rows[0]?.yon === 'Tahsilat' ? 'tahsil edilen' : 'ödenen'} <b>${fmtPB(od, pb)}</b> · kalan <b>${fmtPB(plan - od, pb)}</b>
    ${Math.abs(fark) > 0.01 ? `<span class="badge b-orange">plan toplamdan ${fmtPB(Math.abs(fark), pb)} ${fark > 0 ? 'eksik' : 'fazla'}</span>` : ''}</div></div></div>`;
}
/* ctx null ise (takvim / ana sayfa) satira tiklayinca ilgili sayfaya gider */
function bindPlanRows(root, rows, ctx) {
  if (!root) return;
  $$('[data-pid]', root).forEach((el) => el.addEventListener('click', (e) => {
    const p = rows.find((x) => x.id === +el.dataset.pid); if (!p) return;
    if (e.target.closest('[data-ode]')) { odemeYap(p); return; }
    if (e.target.closest('a')) return;
    if (ctx) { planForm(p, ctx); return; }
    if (p.cin_siparis_id) go(`#/cin/${p.cin_siparis_id}`);
    else if (p.siparis_id) go(`#/siparis/${p.siparis_id}`);
    else planForm(p, { yon: p.yon, genel: true, masraf: true, pb: p.para_birimi, tetikler: ['Tarih'] });
  }));
}
/* Taksit ekleme: sablon sec ya da tek taksit */
function planEkleMenu(ctx, sablonlar) {
  modal({
    title: ctx.yon === 'Tahsilat' ? 'Tahsilat planı' : 'Fabrika ödeme planı',
    body: `<p class="small muted" style="margin-top:0">Hazır bir plan seçin ya da tek tek taksit ekleyin. Vadeler aşamalara göre otomatik hesaplanır.</p>
      <div class="list" style="margin:0">${Object.keys(sablonlar).map((k) => `<div class="row" data-s="${k}"><div class="main-col"><div class="t">${esc(SABLON_AD[k])}</div></div></div>`).join('')}
      <div class="row" data-s=""><div class="main-col"><div class="t">＋ Tek taksit ekle</div><div class="st">Yüzde veya tutar, istediğiniz vade</div></div></div></div>`,
    onMount: (m) => {
      $$('[data-s]', m.el).forEach((el) => el.onclick = async () => {
        const k = el.dataset.s;
        if (!k) { m.close(); planForm(null, ctx); return; }
        try {
          await api.insert('odeme_plani', sablonlar[k].map(([y, t, a, g], i) => ({ yon: ctx.yon, kategori: ctx.kategori, cin_siparis_id: ctx.cin_siparis_id || null, siparis_id: ctx.siparis_id || null, aciklama: a, tetik: t, gun_sonra: g || 0, yuzde: y, para_birimi: ctx.pb, sira: (ctx.sira || 0) + i })));
          m.close(); toast('Plan eklendi', 'ok'); render();
        } catch (e) { fail(e); }
      });
    }
  });
}

function planForm(p, ctx) {
  const masraf = !!ctx.masraf, yuzdeli = !masraf;
  let mod = p ? (p.yuzde ? 'yuzde' : 'tutar') : (yuzdeli ? 'yuzde' : 'tutar');
  const kat0 = p?.kategori || (masraf ? (ctx.kat0 || (ctx.genel ? 'Verilen çek' : 'Navlun')) : ctx.kategori);
  let dag = p?.dagitim || MASRAF_DAGITIM[kat0] || 'Değer';
  const pb0 = p?.para_birimi || ctx.pb || 'TRY';
  const tetik0 = p?.tetik || (masraf ? (!ctx.genel && MASRAF_TETIK[kat0]) || 'Tarih' : 'Sipariş');
  modal({
    title: p ? 'Ödeme kalemi' : masraf ? (ctx.genel ? 'Yeni ödeme' : 'Vergi / masraf ekle') : ctx.yon === 'Tahsilat' ? 'Tahsilat taksiti ekle' : 'Fabrika taksiti ekle',
    body: `
      ${masraf ? `<div class="field"><label>Tür</label><select class="input" id="pf-kat">${(ctx.genel ? [...new Set([...GENEL_KAT, kat0])] : MASRAF_KAT).map((k) => `<option ${k === kat0 ? 'selected' : ''}>${k}</option>`).join('')}</select></div>` : ''}
      <div class="field"><label>Açıklama</label><input class="input" id="pf-ac" value="${esc(p?.aciklama || '')}" placeholder="${ctx.genel ? 'Örn. kime, çek no, banka…' : masraf ? 'Örn. gümrük beyannamesi, ardiye…' : 'Örn. Ön ödeme %30'}"></div>
      ${yuzdeli ? `<div class="field"><label>Tutar nasıl?</label><div class="seg" id="pf-mod"><button type="button" data-v="yuzde">Toplamın yüzdesi</button><button type="button" data-v="tutar">Sabit tutar</button></div></div>` : ''}
      <div class="field" id="pf-yf"><label>Yüzde (%)</label><input class="input" id="pf-y" inputmode="decimal" value="${p?.yuzde ? fmtN(p.yuzde) : ''}"><div class="hint" id="pf-yh"></div></div>
      <div class="field" id="pf-tf"><label>Tutar (${PB[pb0]})</label><input class="input" id="pf-t" inputmode="decimal" value="${p && !p.yuzde && p.tutar !== null ? fmtN(p.tutar) : ''}"></div>
      ${masraf ? dovizHtml('pf-dv', pb0, p?.kur || '') + '<p class="tiny" style="margin-top:-6px">Döviz masraflarda kur boş bırakılırsa siparişin kuru kullanılır.</p>' : ''}
      <div class="grid2">
        <div class="field"><label>Ne zaman?</label><select class="input" id="pf-tk">${ctx.tetikler.map((t) => `<option value="${t}" ${t === tetik0 ? 'selected' : ''}>${TETIK[t]}</option>`).join('')}</select></div>
        <div class="field" id="pf-df"><label>Tarih</label><input class="input" type="date" id="pf-d" value="${p?.vade_tarihi || ''}"></div>
        <div class="field" id="pf-gf"><label>Kaç gün sonra</label><input class="input" id="pf-g" inputmode="numeric" value="${p?.gun_sonra || 0}"></div>
      </div>
      ${ctx.genel && !p ? `<div class="grid2"><label class="check" style="margin-top:4px"><input type="checkbox" id="pf-tek"> Her ay tekrarla</label><div class="field" id="pf-tekf" style="display:none"><label>Kaç ay</label><input class="input" id="pf-tekn" inputmode="numeric" value="12"></div></div>` : ''}
      ${masraf && !ctx.genel ? `<label class="check"><input type="checkbox" id="pf-md" ${(p ? p.maliyete_dahil : MASRAF_DAHIL[kat0]) ? 'checked' : ''}> Ürün maliyetine ekle</label>
        <div class="field" id="pf-dgf" style="margin-top:8px"><label>Ürünlere nasıl dağıtılsın?</label><div class="seg" id="pf-dg"><button type="button" data-v="Değer">Değere göre</button><button type="button" data-v="Adet">Adede göre</button></div>
        <div class="hint">Navlun, sigorta: değere göre · Türkiye giderleri: adede göre. İthalat KDV'si indirilebilir olduğu için maliyete eklenmez.</div></div>` : ''}
      ${p?.kaynak === 'vergi' ? '<p class="small muted">Bu kalem “Gümrük vergisi hesapla” ile oluşturuldu; yeniden hesaplayınca tutarı güncellenir. Vergi maliyeti ürünlere zaten işlendi.</p>' : ''}
      ${p?.odendi ? `<p class="small" style="color:var(--green)">✓ ${p.yon === 'Tahsilat' ? 'Tahsil edildi' : 'Ödendi'}: ${fmtD(p.odeme_tarihi)}${p.odenen_kur ? ` · kur ${fmtN(p.odenen_kur)}` : ''}${p.odeme_sekli ? ` · ${esc(p.odeme_sekli)}` : ''}</p>` : ''}`,
    foot: `${p && isAdmin() ? `<button class="btn red" id="pf-del">${icon('trash')}</button>` : ''}${p?.odendi ? `<button class="btn" id="pf-geri">Ödemeyi geri al</button>` : ''}<button class="btn" data-close>Vazgeç</button><button class="btn primary" id="pf-ok">Kaydet</button>`,
    onMount: (m) => {
      const E = (s) => $(s, m.el);
      const dv = masraf ? bindDoviz(m.el, 'pf-dv', () => { E('#pf-tf label').textContent = `Tutar (${PB[dv.get().pb]})`; }) : null;
      const vis = () => {
        if (yuzdeli) $$('#pf-mod button', m.el).forEach((b) => b.classList.toggle('on', b.dataset.v === mod));
        E('#pf-yf').style.display = mod === 'yuzde' ? '' : 'none';
        E('#pf-tf').style.display = mod === 'tutar' ? '' : 'none';
        const t = E('#pf-tk').value;
        E('#pf-df').style.display = t === 'Tarih' ? '' : 'none';
        E('#pf-gf').style.display = t === 'Tarih' ? 'none' : '';
        if (E('#pf-dg')) { $$('#pf-dg button', m.el).forEach((b) => b.classList.toggle('on', b.dataset.v === dag)); E('#pf-dgf').style.display = E('#pf-md').checked ? '' : 'none'; }
        const y = parseNum(E('#pf-y').value);
        E('#pf-yh').innerHTML = y > 0 && ctx.toplam ? `= <b>${fmtPB((ctx.toplam * y) / 100, ctx.pb)}</b> (toplam ${fmtPB(ctx.toplam, ctx.pb)})` : '';
      };
      if (yuzdeli) E('#pf-mod').onclick = (e) => { const b = e.target.closest('button'); if (b) { mod = b.dataset.v; vis(); } };
      E('#pf-tk').onchange = vis; E('#pf-y').oninput = vis;
      E('#pf-tek')?.addEventListener('change', () => { E('#pf-tekf').style.display = E('#pf-tek').checked ? '' : 'none'; });
      if (E('#pf-md')) { E('#pf-md').onchange = vis; E('#pf-dg').onclick = (e) => { const b = e.target.closest('button'); if (b) { dag = b.dataset.v; vis(); } }; }
      if (E('#pf-kat') && E('#pf-md')) E('#pf-kat').onchange = () => { const k = E('#pf-kat').value; E('#pf-md').checked = MASRAF_DAHIL[k]; dag = MASRAF_DAGITIM[k]; if (!p && MASRAF_TETIK[k] && [...E('#pf-tk').options].some((o) => o.value === MASRAF_TETIK[k])) E('#pf-tk').value = MASRAF_TETIK[k]; vis(); };
      vis();
      E('#pf-ok').onclick = async (e) => {
        const tetik = E('#pf-tk').value;
        const y = parseNum(E('#pf-y').value), t = parseNum(E('#pf-t').value);
        if (mod === 'yuzde' && !(y > 0 && y <= 100)) return toast('Yüzde 0–100 arasında olmalı', 'err');
        if (mod === 'tutar' && !(t >= 0)) return toast('Tutar girin', 'err');
        if (tetik === 'Tarih' && !E('#pf-d').value) return toast('Tarih seçin', 'err');
        const d = dv ? dv.get() : { pb: ctx.pb, kur: 1 };
        const row = {
          yon: ctx.yon, kategori: masraf ? E('#pf-kat').value : ctx.kategori,
          cin_siparis_id: p ? p.cin_siparis_id : (ctx.cin_siparis_id || null), siparis_id: p ? p.siparis_id : (ctx.siparis_id || null),
          aciklama: E('#pf-ac').value.trim() || null, tetik,
          vade_tarihi: tetik === 'Tarih' ? E('#pf-d').value : null, gun_sonra: tetik === 'Tarih' ? 0 : (parseInt(E('#pf-g').value, 10) || 0),
          yuzde: mod === 'yuzde' ? y : null, tutar: mod === 'tutar' ? t : null,
          para_birimi: d.pb, kur: d.pb !== 'TRY' && d.kur > 0 ? d.kur : null,
          maliyete_dahil: E('#pf-md') ? E('#pf-md').checked : false, dagitim: dag
        };
        if (row.kur) kurHatirla(row.para_birimi, row.kur);
        try {
          const tekN = E('#pf-tek')?.checked ? Math.min(60, Math.max(1, parseInt(E('#pf-tekn').value, 10) || 1)) : 1;
          const ayEkle = (iso, n) => { const [y, mo, d] = iso.split('-').map(Number); const t = new Date(Date.UTC(y, mo - 1 + n, 1)); const son = new Date(Date.UTC(t.getUTCFullYear(), t.getUTCMonth() + 1, 0)).getUTCDate(); t.setUTCDate(Math.min(d, son)); return t.toISOString().slice(0, 10); };
          const rows = Array.from({ length: tekN }, (_, i) => ({ ...row, sira: ctx.sira || 0, vade_tarihi: row.vade_tarihi && i ? ayEkle(row.vade_tarihi, i) : row.vade_tarihi, aciklama: tekN > 1 ? [row.aciklama, `${i + 1}/${tekN}`].filter(Boolean).join(' · ') : row.aciklama }));
          await busy(e.currentTarget, () => (p ? api.update('odeme_plani', `id=eq.${p.id}`, row) : api.insert('odeme_plani', rows)));
          m.close(); cache.dirty('urunler'); toast('Kaydedildi', 'ok'); render();
        } catch (err) { fail(err); }
      };
      E('#pf-del')?.addEventListener('click', async () => {
        if (!await confirmBox('Silinsin mi?', p.odendi && p.cari_hareket_id ? 'Bu kalem silinecek. Cariye işlenmiş tahsilat kaydı yerinde kalır.' : 'Bu ödeme kalemi silinecek.', 'Sil', true)) return;
        try { await api.del('odeme_plani', `id=eq.${p.id}`); m.close(); cache.dirty('urunler'); toast('Silindi', 'ok'); render(); } catch (err) { fail(err); }
      });
      E('#pf-geri')?.addEventListener('click', async () => {
        // cari kaydi bu ekrandan (odeme plani) olusturulduysa ve baska taksite bagli degilse silinir;
        // tahsilat ekranindan girilip taksite eslestirilen kayit caride kalir, sadece bag kopar
        let chSil = false;
        if (p.cari_hareket_id) {
          const [[h], diger] = await Promise.all([
            api.get('cari_hareketler', `select=id,aciklama,kaynak&id=eq.${p.cari_hareket_id}`).catch(() => []),
            api.get('odeme_plani', `select=id&cari_hareket_id=eq.${p.cari_hareket_id}&id=neq.${p.id}`).catch(() => [])
          ]);
          chSil = !!h && (h.kaynak === 'plan' || /^(Ödeme planı|Tedarikçi ödemesi)/.test(h.aciklama || '')) && !diger.length;
        }
        if (!await confirmBox('Ödeme geri alınsın mı?', `Kalem tekrar “ödenmedi” olur${chSil ? ', cariye işlenen kayıt silinir' : p.cari_hareket_id ? '. Tahsilat kaydı caride kalır, sadece bu taksitle bağı kopar' : ''}${p.kasa_hareket_id ? ', kasaya işlenen tutar geri alınır' : ''}.`, 'Geri al', true)) return;
        try {
          await api.update('odeme_plani', `id=eq.${p.id}`, { odendi: false, odeme_tarihi: null, odenen_kur: null, odeme_sekli: null, cari_hareket_id: null });
          if (chSil) await api.del('cari_hareketler', `id=eq.${p.cari_hareket_id}`);
          m.close(); cache.dirty('cariler', 'urunler'); toast('Geri alındı', 'ok'); render();
        } catch (err) { fail(err); }
      });
    }
  });
}

/* Odendi / tahsil edildi isaretle. Musteri tahsilati cariye de islenir. */
function odemeYap(p) {
  const tah = p.yon === 'Tahsilat', dvz = p.para_birimi !== 'TRY';
  const cariTah = tah && !!p.cari_id; // carisiz tahsilat (or. sabit kira geliri) sadece kasaya girer
  const baslik = p.gider_kategori ? p.gider_kategori : p.kategori === 'Müşteri' ? `${p.cari_unvan || ''}${p.fis_no ? ' · Fiş ' + p.fis_no : ''}` : p.kategori === 'Fabrika' ? `${p.fabrika_ad || ''}${p.cin_no ? ' · ' + cinNo(p.cin_no, p.cin_kod) : ''}` : p.kategori;
  modal({
    title: tah ? 'Tahsilat' : 'Ödeme yapıldı',
    body: `<p class="small muted" style="margin-top:0">${esc(baslik)}${p.aciklama ? ' · ' + esc(p.aciklama) : ''}<br>Planlanan: <b>${fmtPB(p.tutar_hesap, p.para_birimi)}</b></p>
      <div class="grid2"><div class="field"><label>Tarih</label><input class="input" type="date" id="o-t" value="${today()}"></div>
        ${dvz ? `<div class="field"><label>Kur (1 ${p.para_birimi} = ? ₺)</label><input class="input" id="o-k" inputmode="decimal" value="${p.kur ? fmtN(p.kur) : sonKur(p.para_birimi) ? fmtN(sonKur(p.para_birimi)) : ''}"><div class="hint" id="o-kh"></div></div>` : ''}</div>
      ${tah && !cariTah ? `<div class="field"><label>Tahsil edilen (₺)</label><input class="input" id="o-tut" inputmode="decimal" value="${fmtN(p.tutar_hesap)}"></div>` : ''}
      ${cariTah ? `<div class="grid2"><div class="field"><label>Tahsil edilen (₺)</label><input class="input" id="o-tut" inputmode="decimal" value="${fmtN(p.tutar_hesap)}"></div>
        <div class="field"><label>Hangi hesaba?</label><div class="seg" id="o-tip"><button type="button" data-v="R" class="r">R</button><button type="button" data-v="GR" class="gr">GR</button></div></div></div>
        <p class="tiny" style="margin-top:-4px">Tahsilat carinin hesabına da işlenir.</p><div id="o-dvz"></div>` : ''}
      <div class="field"><label>Ödeme şekli</label><select class="input" id="o-os"><option>Havale / EFT</option><option>Nakit</option><option>Kredi kartı</option><option>Çek</option><option>Senet</option><option>Diğer</option></select></div>
      ${cariTah ? cekHtml('o-cek') : ''}
      ${kasaSecHtml('o-ks', tah ? 'Para hangi kasaya / hesaba girdi?' : 'Hangi kasadan / hesaptan ödendi?')}
      ${!tah && p.kategori === 'Tedarikçi' && p.cari_id ? `<div class="field"><label>Hangi hesaptan? (${esc(p.cari_unvan || 'tedarikçi')} carisine işlenir)</label><div class="seg" id="o-ttip"><button type="button" data-v="R" class="r">R</button><button type="button" data-v="GR" class="gr">GR</button></div></div>` : ''}`,
    foot: `<button class="btn" data-close>Vazgeç</button><button class="btn ${tah ? 'orange' : 'green'}" id="o-ok">${tah ? 'Tahsilatı kaydet' : 'Ödendi olarak işaretle'}</button>`,
    onMount: async (m) => {
      let tip = 'R';
      const st = () => $$('#o-tip button', m.el).forEach((b) => b.classList.toggle('on', b.dataset.v === tip));
      if (cariTah) {
        $('#o-tip', m.el).onclick = (e) => { const b = e.target.closest('button'); if (b) { tip = b.dataset.v; st(); } };
        st();
        if (p.siparis_id) api.get('siparisler', `select=fatura_tipi&id=eq.${p.siparis_id}`).then(([s]) => { if (s) { tip = s.fatura_tipi; st(); } }).catch(() => {});
      }
      // dovizli (dolarla hazirlanmis) ithalat siparisinin taksiti: TL o gunun kuruyla dovize cevrilip siparisin doviz borcundan duser
      let ds = null, dkur = 0, tutElle = false, dDus = 0;
      const dHes = () => { const t = parseNum($('#o-tut', m.el)?.value); return ds && t > 0 && dkur > 0 ? t / dkur : 0; };
      const dInfo = () => { const y = $('#o-dinfo', m.el); if (!y || !ds) return; const dv = dHes();
        y.innerHTML = dv > 0 ? `<b>${fmtPB(dv, ds.para_birimi)}</b><div class="tiny">kalan ${fmtPB(num(ds.doviz_kalan) - dv, ds.para_birimi)}${Math.abs(dkur - num(ds.kur)) > 0.00005 ? ` · kur farkı ${dkur > num(ds.kur) ? '+' : '−'}${fmtTL(Math.abs(dv * (dkur - num(ds.kur))))} cariye yazılır (sipariş kuru ${fmtK(ds.kur)})` : ''}</div>${dv > num(ds.doviz_kalan) + 0.01 ? '<div class="tiny" style="color:var(--red)">Kalan borçtan fazla</div>' : ''}` : '<span class="muted">Tutar ve kur girin</span>'; };
      const planDv = () => (ds ? num(p.tutar_hesap) / num(ds.kur) : 0);
      const tutDoldur = () => { if (ds && !tutElle && dkur > 0) $('#o-tut', m.el).value = fmtN(Math.round(planDv() * dkur * 100) / 100); dInfo(); };
      if (tah && p.siparis_id) {
        api.get('v_siparisler', `select=id,fis_no,durum,para_birimi,kur,cin_siparis_id,doviz_toplam,doviz_kalan&id=eq.${p.siparis_id}`).then(([x]) => {
          if (!x || x.para_birimi === 'TRY' || !x.cin_siparis_id || x.durum === 'İptal' || !(num(x.kur) > 0)) return;
          ds = x; dkur = guncelKur(x.para_birimi) || 0;
          $('#o-dvz', m.el).innerHTML = `<div class="card" style="margin:0 0 12px;padding:12px;border-left:4px solid var(--accent)"><div class="small"><b>Dolarlı ithalat siparişi</b> · bu taksit <b>${fmtPB(planDv(), x.para_birimi)}</b> · siparişin kalan borcu ${fmtPB(x.doviz_kalan, x.para_birimi)}</div>
            <div class="grid2" style="margin-top:8px"><div class="field" style="margin:0"><label>${x.para_birimi} kuru (ödeme günü)</label><input class="input" id="o-dkur" inputmode="decimal" value="${dkur ? fmtK(dkur) : ''}"><div class="hint">TCMB güncel kuru; bankanın kuru farklıysa düzeltin</div></div>
            <div class="field" style="margin:0"><label>Siparişin borcundan düşülecek</label><div id="o-dinfo" style="padding-top:8px"></div></div></div>
            <div class="tiny" style="margin-top:6px">Tahsil edilen TL bu kurla dövize çevrilip siparişin borcundan düşer; kur farkı cariye otomatik yazılır.</div></div>`;
          $('#o-dkur', m.el).oninput = (e) => { dkur = parseNum(e.target.value) || 0; tutDoldur(); };
          $('#o-tut', m.el).addEventListener('input', () => { tutElle = true; dInfo(); });
          tutDoldur();
          tcmbKurTaze(x.para_birimi).then((k) => { const ki = $('#o-dkur', m.el); if (k && ki && document.activeElement !== ki) { dkur = k; ki.value = fmtK(k); tutDoldur(); } }).catch(() => {});
        }).catch(() => {});
      }
      const kh = () => { const k = parseNum($('#o-k', m.el)?.value); if ($('#o-kh', m.el)) $('#o-kh', m.el).innerHTML = k > 0 ? `= <b>${fmtTL(num(p.tutar_hesap) * k)}</b>` : ''; };
      if (dvz) { $('#o-k', m.el).oninput = kh; kh(); }
      // gelir / gider kalemlerinde kur, odeme gunu TCMB kurundan gelir (elle degistirilebilir)
      if (dvz && ['Gider', 'Gelir'].includes(p.kaynak)) {
        let elle = false; $('#o-k', m.el).addEventListener('input', () => { elle = true; });
        const al = () => { if (elle) return; const t = $('#o-t', m.el).value || today(); tcmbGecmis(t, p.para_birimi).then((r) => { if (!elle && ($('#o-t', m.el).value || today()) === t) { $('#o-k', m.el).value = fmtK(r.kur); kh(); if ($('#o-kh', m.el)) $('#o-kh', m.el).innerHTML += ` <span class="tiny">· TCMB ${fmtD(r.kaynak_tarih)}</span>`; } }).catch(() => {}); };
        $('#o-t', m.el).addEventListener('change', al); al();
      }
      const cek = cariTah ? cekBind(m.el, 'o-os', 'o-cek') : null;
      const ks = await kasaSecBind(m.el, 'o-ks', tah ? 'giris' : 'cikis');
      let ttip = 'R';
      if ($('#o-ttip', m.el)) {
        const tst = () => $$('#o-ttip button', m.el).forEach((b) => b.classList.toggle('on', b.dataset.v === ttip)); tst();
        $('#o-ttip', m.el).onclick = (e) => { const b = e.target.closest('button'); if (b) { ttip = b.dataset.v; tst(); } };
        api.get('v_cariler', `select=bakiye_r,bakiye_gr&id=eq.${p.cari_id}`).then(([c]) => { if (c) { ttip = num(c.bakiye_gr) < num(c.bakiye_r) ? 'GR' : 'R'; tst(); } }).catch(() => {});
      }
      if (cek) { const g = () => ks.goster(!cek.aktif()); $('#o-os', m.el).addEventListener('change', g); g(); }
      $('#o-ok', m.el).onclick = async (e) => {
        const k = dvz ? parseNum($('#o-k', m.el).value) : null;
        if (dvz && !(k > 0)) return toast('Kur girin', 'err');
        const tarih = $('#o-t', m.el).value || today(), os = $('#o-os', m.el).value;
        if (cek && !cek.check()) return;
        try {
          await busy(e.currentTarget, async () => {
            let chId = null, tut = null;
            if (tah) {
              tut = parseNum($('#o-tut', m.el).value);
              if (!(tut > 0)) throw new Error('Tutar girin');
              if (ds && !(dkur > 0)) throw new Error(`${ds.para_birimi} kurunu girin`);
              if (ds && dHes() > num(ds.doviz_kalan) + 0.01) throw new Error(`Tahsilat siparişin kalan borcundan (${fmtPB(ds.doviz_kalan, ds.para_birimi)}) fazla`);
              dDus = ds ? Math.round(dHes() * 100) / 100 : 0;
              const dv = ds ? { para_birimi: ds.para_birimi, kur: Math.round(dkur * 10000) / 10000, doviz_tutar: dDus } : { para_birimi: 'TRY', kur: 1 };
              if (cariTah) {
              const [h] = await api.insert('cari_hareketler', [{ tarih, cari_id: p.cari_id, siparis_id: p.siparis_id || null, kaynak: 'plan', islem: 'Tahsilat', fatura_tipi: tip, alacak: Math.round(tut * 100) / 100, ...dv, odeme_sekli: os, belge_no: cek.aktif() ? cek.belge() : p.fis_no ? `Fiş ${p.fis_no}` : null, aciklama: `Ödeme planı${p.aciklama ? ': ' + p.aciklama : ''}${p.fis_no ? ` · Fiş ${p.fis_no}` : ''}` }]);
              chId = h?.id || null;
              await cek.kaydet({ cari_id: p.cari_id, unvan: p.cari_unvan, tarih, tutar: Math.round(tut * 100) / 100, pb: 'TRY', kur: 1, tip, hareketId: chId, aciklama: p.fis_no ? `Fiş ${p.fis_no} taksiti` : null });
              }
            }
            const tlTop = tah ? Math.round(tut * 100) / 100 : Math.round(num(p.tutar_hesap) * (dvz ? k : 1) * 100) / 100;
            // tedarikci odemesi cariye de islenir
            if (!tah && p.kategori === 'Tedarikçi' && p.cari_id) {
              const [h] = await api.insert('cari_hareketler', [{ tarih, cari_id: p.cari_id, kaynak: 'plan', islem: 'Ödeme', fatura_tipi: ttip, borc: tlTop, para_birimi: p.para_birimi, kur: dvz ? k : 1, doviz_tutar: dvz ? num(p.tutar_hesap) : null, odeme_sekli: os, belge_no: p.aciklama || null, aciklama: 'Tedarikçi ödemesi' }]);
              chId = h?.id || null;
            }
            // kasa hareketi
            const kasaYaz = !(cek && cek.aktif()) && ks.kasa();
            const khId = kasaYaz ? await kasaIsle(ks.kasa(), { tl: tlTop, pb: p.para_birimi, tutar: tah ? null : num(p.tutar_hesap), tarih, aciklama: `${tah ? 'Tahsilat' : 'Ödeme'} · ${baslik}${p.aciklama ? ' · ' + p.aciklama : ''}`, kaynak: tah ? 'tahsilat' : 'odeme', isaret: tah ? 1 : -1 }) : null;
            if (kasaYaz) ks.hatirla();
            if (tah && p.kategori === 'Müşteri') {
              // kismi tahsilatta taksit bolunur, kalan acik kalir
              // dovizli sipariste taksit, odenen dovizin siparis kurundaki karsiligi kadar kapanir (taksit tutari siparis kuruyla hesaplidir)
              await api.rpc('taksit_tahsil', { p_plan_id: p.id, p_tutar: ds ? Math.round(dDus * num(ds.kur) * 100) / 100 : tlTop, p_hareket_id: chId, p_tarih: tarih, p_sekli: os });
              if (khId) await api.update('odeme_plani', `id=eq.${p.id}`, { kasa_hareket_id: khId });
              if (khId && chId) await api.update('cari_hareketler', `id=eq.${chId}`, { kasa_hareket_id: khId });
            } else {
              await api.update('odeme_plani', `id=eq.${p.id}`, { odendi: true, odeme_tarihi: tarih, odenen_kur: dvz ? k : null, odeme_sekli: os, cari_hareket_id: chId, kasa_hareket_id: khId });
              if (khId && chId) await api.update('cari_hareketler', `id=eq.${chId}`, { kasa_hareket_id: khId });
            }
            if (dvz) kurHatirla(p.para_birimi, k);
          });
          m.close(); cache.dirty('cariler', 'urunler'); toast(tah ? `Tahsilat kaydedildi${ds ? ` · Fiş ${ds.fis_no} borcundan ${fmtPB(dDus, ds.para_birimi)} düşüldü` : ''}` : 'Ödendi olarak işaretlendi', 'ok'); render();
        } catch (err) { fail(err); }
      };
    }
  });
}

/* ---------- Liste ---------- */
async function viewCinListe() {
  topbar('İthalat', { back: !wideScr(), actions: `<button class="tb-btn" data-nav="#/vergi-simulator">${icon('calc')}Simülatör</button><button class="tb-btn" data-nav="#/cin/yeni">${icon('plus')}Yeni</button>` });
  const ui = state.ui.cin ||= { f: 'Aktif', q: '', fab: null };
  const [data, plan] = await Promise.all([
    api.get('v_cin_siparisler', 'select=*&order=no.desc&limit=3000'),
    api.get('v_odeme_takvimi', 'select=*&odendi=is.false&yon=eq.' + encodeURIComponent('Ödeme') + '&limit=5000')
  ]);
  const aktif = data.filter((c) => !['Teslim Alındı', 'İptal'].includes(c.durum));
  const pbTop = (arr, k) => { const o = {}; arr.forEach((c) => { o[c.para_birimi] = (o[c.para_birimi] || 0) + num(c[k]); }); return Object.entries(o).filter(([, v]) => Math.abs(v) > 0.005).map(([pb, v]) => fmtPB(v, pb)).join(' + ') || fmtPB(0, 'USD'); };
  const ay = addDays(today(), 30);
  const yakin = plan.filter((p) => p.vade && p.vade <= ay);
  $('#view').innerHTML = `${cinTabs('cin')}
    <div class="kpis">
      <div class="kpi"><div class="l">Aktif sipariş</div><div class="v num">${aktif.length}</div><div class="s">${fmtN(aktif.reduce((a, c) => a + num(c.toplam_miktar), 0))} adet yolda / üretimde</div></div>
      <div class="kpi purple"><div class="l">Aktif siparişlerin değeri</div><div class="v num">${pbTop(aktif, 'toplam')}</div><div class="s">fabrika fiyatıyla</div></div>
      <div class="kpi orange"><div class="l">Fabrikalara kalan borç</div><div class="v num">${pbTop(data.filter((c) => c.durum !== 'İptal'), 'fabrika_kalan')}</div><div class="s">ödenmemiş fabrika tutarı</div></div>
      <div class="kpi red"><div class="l">30 gün içinde ödenecek</div><div class="v num">${fmtTL(yakin.reduce((a, p) => a + tlTahmin(p), 0))}</div><div class="s"><a href="#/odemeler">${yakin.length} kalem · takvim →</a></div></div>
    </div>
    <div class="toolbar"><div class="search">${icon('search')}<input id="q" placeholder="CN no, fabrika, konteyner ara…" value="${esc(ui.q)}"></div></div>
    <div class="chips" id="c1">${['Aktif', 'Teslim alınan', 'İptal', 'Tümü'].map((d) => `<button class="chip ${ui.f === d ? 'on' : ''}" data-f="${d}">${d}</button>`).join('')}${ui.fab ? `<button class="chip on" id="fab-x">${esc(ui.fab.ad)} ✕</button>` : ''}</div>
    <div class="list" id="lst"></div>`;
  const draw = () => {
    const q = norm(ui.q);
    const f = data.filter((c) => (ui.f === 'Tümü' || (ui.f === 'Aktif' && !['Teslim Alındı', 'İptal'].includes(c.durum)) || (ui.f === 'Teslim alınan' && c.durum === 'Teslim Alındı') || (ui.f === 'İptal' && c.durum === 'İptal'))
      && (!ui.fab || c.fabrika_id === ui.fab.id)
      && (!q || norm(`${cinNo(c.no, c.kod)} CN-${c.no} ${c.no} ${c.fabrika_ad} ${c.konteyner_no || ''} ${c.takip_no || ''} ${c.aciklama || ''}`).includes(q)));
    $('#lst').innerHTML = f.length ? f.map(cinRow).join('') : `<div class="empty">${data.length ? 'Sipariş bulunamadı' : 'Henüz ithalat siparişi yok. Sağ üstten “Yeni” ile ilk siparişi girin.'}</div>`;
    bindRows($('#lst'));
  };
  $('#q').oninput = (e) => { ui.q = e.target.value; draw(); };
  $('#c1').onclick = (e) => { const b = e.target.closest('.chip'); if (!b || !b.dataset.f) return; ui.f = b.dataset.f; $$('#c1 .chip[data-f]').forEach((c) => c.classList.toggle('on', c === b)); draw(); };
  $('#fab-x')?.addEventListener('click', () => { ui.fab = null; render(); });
  draw();
}

/* ---------- Yeni / duzenle ---------- */
async function viewCinForm(id) {
  topbar(id ? 'İthalat Siparişi · düzenle' : 'Yeni İthalat Siparişi', { back: true });
  const [urunler, fabrikalar] = await Promise.all([cache.urunler(true), api.get('fabrikalar', 'select=*&order=ad.asc')]);
  let c = null, kal = [];
  if (id) {
    [[c], kal] = await Promise.all([api.get('cin_siparisler', `select=*&id=eq.${id}`), api.get('cin_kalemler', `select=*&cin_siparis_id=eq.${id}&order=sira.asc,id.asc`)]);
    if (!c) { $('#view').innerHTML = '<div class="card empty">Sipariş bulunamadı</div>'; return; }
    topbar(`${cinNo(c.no, c.kod)} · düzenle`, { back: true });
  }
  const f = { fab: c ? fabrikalar.find((x) => x.id === c.fabrika_id) : null, tip: c?.fatura_tipi || 'R', pb: c?.para_birimi || 'USD', iskTip: c?.iskonto_tip || '%', isk: num(c?.iskonto_deger) > 0 ? num(c.iskonto_deger) : '' };
  const bos = () => ({ id: null, urun: null, miktar: '', fiyat: '' });
  const taslak = !id && state.cinTaslak; state.cinTaslak = null;
  const lines = taslak ? taslak.map((t) => ({ id: null, urun: urunler.find((u) => u.id === t.urun_id), miktar: t.miktar, fiyat: t.fiyat, kg: t.kg, dahil: t.dahil || null, devreden: 0, kaynak: null, kaynakAd: null })) : kal.map((k) => ({ id: k.id, urun: urunler.find((u) => u.id === k.urun_id), miktar: num(k.miktar), fiyat: num(k.birim_fiyat), kg: k.gozetim_kg === null || k.gozetim_kg === undefined ? '' : num(k.gozetim_kg), dahil: k.dahil_urun_ids?.length ? k.dahil_urun_ids.map(Number) : null, devreden: num(k.devreden), kaynak: k.kaynak_kalem_id || null, kaynakAd: null }));
  if (lines.some((l) => l.kaynak)) { try { const ks = await api.get('cin_kalemler', `select=id,devreden,cin_siparisler(no,kod)&id=in.(${lines.filter((l) => l.kaynak).map((l) => l.kaynak).join(',')})`); lines.forEach((l) => { const k = ks.find((x) => x.id === l.kaynak); if (k) { l.kaynakAd = cinNo(k.cin_siparisler?.no, k.cin_siparisler?.kod); l.kaynakMax = num(k.devreden); } }); } catch {} }
  lines.push(bos());
  // bu kalemin dahil edilebilecegi urunler: siparisteki diger, kendisi dahil olmayan urunler (adetleriyle)
  const dahilAday = (l) => { const m = new Map(); const baskasi = new Set(lines.filter((o) => o !== l && o.dahil && !!o.kaynak === !!l.kaynak).flatMap((o) => o.dahil)); // baska dahil satirinda secilenler burada gorunmez
    lines.filter((o) => o !== l && o.urun && o.urun.id !== l.urun?.id && !o.dahil && !!o.kaynak === !!l.kaynak && !baskasi.has(o.urun.id)).forEach((o) => { const x = m.get(o.urun.id) || { id: o.urun.id, ad: o.urun.ad, adet: 0 }; x.adet += num(o.miktar) - num(o.devreden || 0); m.set(o.urun.id, x); }); return [...m.values()]; };
  const d = (k) => (c && c[k]) || '';
  $('#view').innerHTML = `
    <div class="card">
      <div class="field"><label>Sipariş adı / kodu</label><input class="input" id="c-kod" value="${esc(c?.kod || '')}" placeholder="${c ? `CN-${c.no}` : 'Boş bırakırsanız otomatik (CN-…)'}" autocomplete="off"><div class="hint">Programın her yerinde bu adla görünür. Boş bırakılırsa ${c ? `CN-${c.no}` : 'otomatik numara'} kullanılır.</div></div>
      <div class="field picker"><label>Fabrika</label><input class="input" id="c-fab" placeholder="Fabrika ara veya yeni ekle…" autocomplete="off" value="${esc(f.fab?.ad || '')}"></div>
      <div class="grid2">
        <div class="field"><label>Sipariş tarihi</label><input class="input" type="date" id="c-t" value="${d('tarih') || today()}"></div>
        <div class="field"><label>Para birimi</label><select class="input" id="c-pb">${Object.keys(PB).map((k) => `<option value="${k}" ${k === f.pb ? 'selected' : ''}>${PB_AD[k]}</option>`).join('')}</select></div>
      </div>
      <div class="grid2">
        <div class="field"><label>Nakliye şekli</label><select class="input" id="c-nak"><option value="">Seçin…</option>${NAKLIYE.map((n) => `<option ${n === d('nakliye_sekli') ? 'selected' : ''}>${n}</option>`).join('')}</select></div>
        <div class="field"><label>Varış limanı</label><input class="input" id="c-lim" value="${esc(d('liman'))}" placeholder="Örn. Mersin, Ambarlı"></div>
      </div>
      <div class="grid3">
        <div class="field"><label>Tahmini üretim bitişi</label><input class="input" type="date" id="c-tu" value="${d('tahmini_uretim')}"></div>
        <div class="field"><label>Tahmini yükleme</label><input class="input" type="date" id="c-ty" value="${d('tahmini_yukleme')}"></div>
        <div class="field"><label>Tahmini limana varış</label><input class="input" type="date" id="c-tv" value="${d('tahmini_varis')}"></div>
      </div>
      <div class="grid2">
        <div class="field"><label>Konteyner no</label><input class="input" id="c-kon" value="${esc(d('konteyner_no'))}"></div>
        <div class="field"><label>Takip / B/L no</label><input class="input" id="c-tak" value="${esc(d('takip_no'))}"></div>
      </div>
      <div class="field"><label>Depo girişinde fatura tipi</label><div class="seg" id="c-tip"><button type="button" data-v="R" class="r">R</button><button type="button" data-v="GR" class="gr">GR</button></div></div>
      <div class="field"><label>Açıklama <span class="tiny" style="font-weight:500">çıktıda görünür</span></label><input class="input" id="c-ac" value="${esc(d('aciklama'))}" placeholder="İsteğe bağlı"></div>
      ${notAlan('cn-not', 'cin_siparisler', id)}
    </div>
    <div class="section-title">Ürünler <span class="tiny" style="text-transform:none;letter-spacing:0">Fabrika fiyatı (FOB) · ürün seçince yeni satır açılır</span></div>
    <div class="lines" id="c-lines"></div>
    <div class="btn-row" style="margin-bottom:14px"><button class="btn" id="c-add">${icon('plus')}Satır ekle</button><button class="btn" id="c-dev">${icon('plus')}Önceki siparişten devreden mal ekle</button></div>
    <div class="card">
      <div class="field"><label>Sipariş altı iskonto <span class="tiny" style="font-weight:500">fabrikanın yaptığı indirim · isteğe bağlı</span></label>
        <div style="display:flex;gap:8px"><div class="seg" id="c-isk-t" style="flex:0 0 auto"><button type="button" data-v="%">%</button><button type="button" data-v="tutar">Tutar</button></div>
        <input class="input" id="c-isk" inputmode="decimal" placeholder="İskonto yok" style="flex:1"></div></div>
      <div class="totals" id="c-tot"></div>
      ${id ? '' : `<div class="field" style="margin:12px 0 0"><label>Fabrika ödeme planı</label><select class="input" id="c-plan">${Object.keys(PLAN_SABLON).map((k) => `<option value="${k}">${esc(SABLON_AD[k])}</option>`).join('')}<option value="">Şimdi ekleme</option></select>
        <div class="hint">Vadeler aşamalara göre hesaplanır; sipariş sayfasından değiştirebilir, taksit ekleyebilirsiniz.</div></div>`}
    </div>
    <button class="btn primary block" id="c-save" style="padding:14px;font-size:16px">${id ? 'Değişiklikleri kaydet' : 'İthalat siparişini kaydet'}</button>`;
  const setTip = (t) => { f.tip = t; $$('#c-tip button').forEach((b) => b.classList.toggle('on', b.dataset.v === t)); };
  setTip(f.tip); $('#c-tip').onclick = (e) => { const b = e.target.closest('button'); if (b) setTip(b.dataset.v); };
  $('#c-pb').onchange = () => { f.pb = $('#c-pb').value; draw(); };
  picker($('#c-fab'), {
    items: () => fabrikalar.filter((x) => x.aktif), label: (x) => x.ad, sub: (x) => esc(x.sehir || ''),
    onPick: (x) => { f.fab = x; $('#c-fab').value = x.ad; }, addText: 'Yeni fabrika ekle',
    onAdd: (v) => fabrikaForm(null, { ad: v }, (x) => { fabrikalar.push(x); f.fab = x; $('#c-fab').value = x.ad; })
  });
  const tot = () => {
    const t = lines.reduce((a, l) => a + (l.kaynak ? 0 : num(l.miktar) * num(l.fiyat)), 0), m = lines.reduce((a, l) => a + (l.urun && !l.kaynak ? num(l.miktar) : 0), 0);
    const dv = lines.reduce((a, l) => a + (l.kaynak ? num(l.miktar) : 0), 0), kal2 = lines.reduce((a, l) => a + (l.kaynak ? 0 : num(l.devreden)), 0);
    const iskT = f.isk === '' ? 0 : f.iskTip === '%' ? t * num(f.isk) / 100 : num(f.isk);
    $('#c-tot').innerHTML = `<div class="tr"><span class="muted">Toplam miktar</span><span>${fmtN(m)}</span></div>${kal2 ? `<div class="tr"><span class="muted">Konteynere sığmayıp sonraki sevkiyata kalan</span><span>${fmtN(kal2)}</span></div>` : ''}${dv ? `<div class="tr"><span class="muted">Önceki siparişlerden devreden (parası ödenmiş)</span><span>${fmtN(dv)}</span></div>` : ''}${iskT > 0 ? `<div class="tr"><span class="muted">Toplam</span><span>${fmtPB(t, f.pb)}</span></div><div class="tr"><span class="muted">İskonto${f.iskTip === '%' ? ' %' + fmtN(f.isk) : ''}</span><span class="neg">−${fmtPB(iskT, f.pb)}</span></div>` : ''}${iskT > t + 0.001 ? '<div class="tiny" style="color:var(--red)">İskonto sipariş toplamından büyük olamaz</div>' : ''}<div class="tr big"><span>Sipariş toplamı <span class="tiny">fabrikaya ödenecek</span></span><span>${fmtPB(t - iskT, f.pb)}</span></div>`;
  };
  const draw = (focusIdx = null) => {
    // ayni urun iki dahil satirinda secilmisse ilk satirda kalir (bir eviyeye iki sifon eklenmesin)
    const sahip = {}; lines.forEach((l) => { if (!l.dahil) return; const g = l.kaynak ? 'd' : 'y'; sahip[g] ||= new Set(); l.dahil = l.dahil.filter((id) => !sahip[g].has(id)); l.dahil.forEach((id) => sahip[g].add(id)); });
    $('#c-lines').innerHTML = lines.map((l, i) => `<div class="line" data-i="${i}">
        <div class="picker" style="display:flex;gap:6px"><input class="input c-urun" placeholder="${i + 1}. ürün ara…" value="${esc(l.urun?.ad || '')}" autocomplete="off" ${l.kaynak ? 'readonly' : ''}><button class="icon-btn c-del" title="Kaldır">${icon('trash')}</button></div>
        ${l.kaynak ? `<span class="badge b-blue" style="margin-top:6px">Devreden · ${esc(l.kaynakAd || 'önceki sipariş')} · parası ödendi, fabrika toplamına girmez</span>` : ''}
        <div class="lr">
          <div class="field"><label>Miktar</label><input class="input c-mik" inputmode="decimal" value="${l.miktar === '' ? '' : fmtN(l.miktar)}"></div>
          <div class="field"><label>Birim fiyat ${PB[f.pb]}</label><input class="input c-fiy" inputmode="decimal" value="${l.fiyat === '' ? '' : fmtN(l.fiyat)}" ${l.kaynak ? 'readonly style="background:var(--surface-2)" title="Önceki siparişteki fiyat (gümrük kıymeti için)"' : ''}></div>
          <div class="field"><label>Tutar</label><input class="input c-tut" readonly value="${fmt2(num(l.miktar) * num(l.fiyat))}" style="background:var(--surface-2)"></div>
        </div>
        ${l.kaynak && l.kaynakMax ? `<div class="tiny" style="margin-top:4px">${esc(l.kaynakAd || '')} siparişinden kalan: ${fmtN(l.kaynakMax)} adet</div>` : ''}
        ${l.urun && !l.kaynak ? (num(l.devreden) || l.dvAc ? `<div class="field" style="margin:8px 0 0;max-width:340px"><label>Konteynere sığmayan · sonraki sevkiyata kalan adet</label><input class="input c-dvr" inputmode="decimal" value="${num(l.devreden) ? fmtN(l.devreden) : ''}" placeholder="0"><div class="hint">Parası bu siparişte ödenir; stoğa ve gümrük vergisine bu siparişte girmez. Sonraki siparişte “Önceki siparişten devreden mal ekle” ile eklenir.</div></div>` : `<button type="button" class="btn sm c-dvr-ac" style="margin-top:8px">${icon('plus')}Konteynere sığmayan var mı? (sonraki sevkiyata kalan adet)</button>`) : ''}
        ${gozetimli(l.urun) ? `<div class="field" style="margin:8px 0 0;max-width:260px"><label>Gözetim ağırlığı (kg / adet)</label><input class="input c-kg" inputmode="decimal" value="${l.kg === '' || l.kg === undefined ? '' : fmtN(l.kg)}" placeholder="bu siparişteki ağırlık"></div>` : ''}
        ${l.urun && dahilAday(l).length ? `<div class="field" style="margin:8px 0 0"><label>Stoğa girişi</label><select class="input c-dahil" style="max-width:420px">
          <option value="">Ayrı ürün olarak stoğa girsin</option>
          <option value="1" ${l.dahil ? 'selected' : ''}>Stoğa girmesin, maliyeti başka ürünlere eklensin (sifon gibi)</option>
        </select>${l.dahil ? (() => { const ad = dahilAday(l); const sec = ad.filter((u) => l.dahil.includes(u.id)); const hedefAdet = sec.reduce((t, u) => t + u.adet, 0); const fark = num(l.miktar) && hedefAdet && Math.abs(hedefAdet - num(l.miktar)) > 0.001;
          return `<div class="dahil-sec"><div class="tiny" style="margin-bottom:6px">Hangi ürünlere eklensin? Maliyet seçilen ürünlerin <b>adedine göre</b> paylaştırılır (her ürüne adet başına eşit pay).
            <a href="#" class="c-dh-hepsi">tümünü seç</a> · <a href="#" class="c-dh-hic">hiçbiri</a></div>
            <div class="dahil-liste">${ad.map((u) => `<label class="check"><input type="checkbox" class="c-dh" value="${u.id}" ${l.dahil.includes(u.id) ? 'checked' : ''}> ${esc(u.ad)} <span class="tiny">${fmtN(u.adet)} adet</span></label>`).join('')}</div>
            <div class="tiny" style="margin-top:6px;${fark ? 'color:var(--orange)' : ''}">${sec.length ? `Seçilenler toplam <b>${fmtN(hedefAdet)}</b> adet · bu kalem <b>${fmtN(num(l.miktar))}</b> adet${fark ? ' — adetler eşit değil; maliyet yine de seçilenlerin adedine göre paylaştırılır' : ' ✓ her ürüne 1 adet düşer'}` : '<span style="color:var(--red)">En az bir ürün seçin</span>'}</div>
            <div class="tiny" style="margin-top:4px">Bu kalem stoğa ve “yolda” sayısına girmez; ağırlık / gümrük hesabı yine kendi satırında yapılır.</div></div>`; })() : ''}</div>` : ''}
        ${l.urun ? `<div class="info"><span>Real stok: <b>${fmtN(l.urun.real_stok)}</b></span>${num(l.urun.yolda) ? `<span>Yolda: <b>${fmtN(l.urun.yolda)}</b></span>` : ''}<span>${esc(l.urun.kod)}</span>${gozetimli(l.urun) ? '<span class="badge b-blue">gözetimli</span>' : ''}</div>` : ''}
      </div>`).join('');
    $$('#c-lines .line').forEach((el) => {
      const i = +el.dataset.i, l = lines[i];
      $('.c-dvr-ac', el)?.addEventListener('click', (e) => { e.preventDefault(); l.dvAc = true; draw(); setTimeout(() => $(`#c-lines .line[data-i="${i}"] .c-dvr`)?.focus(), 30); });
      $('.c-dvr', el)?.addEventListener('input', (e) => { const v = parseNum(e.target.value); l.devreden = isNaN(v) ? 0 : v; tot(); });
      if (!l.kaynak) picker($('.c-urun', el), {
        items: () => urunler.filter((u) => u.aktif), label: (u) => u.ad, sub: (u) => `${esc(u.kod)} · real ${fmtN(u.real_stok)}${num(u.yolda) ? ` · yolda ${fmtN(u.yolda)}` : ''}`,
        onPick: (u) => { l.urun = u; if (i === lines.length - 1) lines.push(bos()); draw(i); },
        addText: 'Yeni ürün ekle',
        onAdd: (v) => urunForm(null, { ad: v }, async (u) => { cache.dirty('urunler'); const all = await cache.urunler(); urunler.splice(0, urunler.length, ...all); l.urun = all.find((x) => x.id === u.id); if (i === lines.length - 1) lines.push(bos()); draw(i); })
      });
      const upd = () => { $('.c-tut', el).value = fmt2(num(l.miktar) * num(l.fiyat)); tot(); };
      $('.c-mik', el).oninput = (e) => { const v = parseNum(e.target.value); l.miktar = isNaN(v) ? '' : v; upd(); };
      $('.c-fiy', el).oninput = (e) => { const v = parseNum(e.target.value); l.fiyat = isNaN(v) ? '' : v; upd(); };
      $('.c-kg', el)?.addEventListener('input', (e) => { const v = parseNum(e.target.value); l.kg = isNaN(v) ? '' : v; });
      $('.c-dahil', el)?.addEventListener('change', (e) => { l.dahil = e.target.value ? dahilAday(l).map((u) => u.id) : null; draw(); });
      $$('.c-dh', el).forEach((cb) => cb.addEventListener('change', () => { l.dahil = $$('.c-dh', el).filter((x) => x.checked).map((x) => +x.value); draw(); }));
      $('.c-dh-hepsi', el)?.addEventListener('click', (e) => { e.preventDefault(); l.dahil = dahilAday(l).map((u) => u.id); draw(); });
      $('.c-dh-hic', el)?.addEventListener('click', (e) => { e.preventDefault(); l.dahil = []; draw(); });
      $('.c-mik', el).onkeydown = (e) => { if (e.key === 'Enter') { e.preventDefault(); $('.c-fiy', el).focus(); } };
      $('.c-fiy', el).onkeydown = (e) => { if (e.key === 'Enter') { e.preventDefault(); $(`#c-lines .line[data-i="${i + 1}"] .c-urun`)?.focus(); } };
      $('.c-del', el).onclick = () => { lines.splice(i, 1); if (!lines.length) lines.push(bos()); draw(); };
    });
    tot();
    if (focusIdx !== null) setTimeout(() => $(`#c-lines .line[data-i="${focusIdx}"] .c-mik`)?.select(), 30);
  };
  $('#c-add').onclick = () => { if (lines[lines.length - 1]?.urun) lines.push(bos()); draw(); setTimeout(() => $$('#c-lines .c-urun').pop()?.focus(), 30); };
  // onceki siparislerde konteynere sigmayip kalan mallar
  $('#c-dev').onclick = (e) => busy(e.currentTarget, async () => {
    const [kalan, alinan] = await Promise.all([
      api.get('cin_kalemler', `select=id,urun_id,devreden,birim_fiyat,gozetim_kg,dahil_urun_ids,cin_siparis_id,cin_siparisler(no,kod,para_birimi,durum)&devreden=gt.0&order=id.asc`),
      api.get('cin_kalemler', 'select=id,kaynak_kalem_id,miktar,cin_siparis_id&kaynak_kalem_id=not.is.null')
    ]);
    const buSip = new Set(lines.filter((l) => l.id).map((l) => l.id));
    const liste = kalan.filter((k) => k.cin_siparis_id !== (id ? +id : -1) && k.cin_siparisler?.durum !== 'İptal').map((k) => {
      const baska = alinan.filter((a) => a.kaynak_kalem_id === k.id && !buSip.has(a.id)).reduce((t, a) => t + num(a.miktar), 0);
      const burada = lines.filter((l) => l.kaynak === k.id).reduce((t, l) => t + num(l.miktar), 0);
      return { k, urun: urunler.find((u) => u.id === k.urun_id), ad: cinNo(k.cin_siparisler?.no, k.cin_siparisler?.kod), kalan: num(k.devreden) - baska - burada };
    }).filter((x) => x.kalan > 0.0001 && x.urun);
    if (!liste.length) return toast('Önceki siparişlerde konteynere sığmayıp kalan mal yok. Kalan malı önce eski siparişin satırında “Konteynere sığmayan” alanına girin.', 'err');
    const m = modal({ title: 'Önceki siparişten devreden mal', body: `<p class="tiny" style="margin-top:0">Parası önceki siparişte ödenmiş, bu konteynerle gelecek malları seçin. Fabrika toplamına eklenmez; gümrük vergisi, navlun ve masraf payı bu siparişte hesaplanır.</p>
      <div class="list" style="box-shadow:none;border:1px solid var(--line)">${liste.map((x, j) => `<div class="row" style="cursor:default;gap:10px"><label class="check" style="margin:0;flex:1"><input type="checkbox" class="dv-c" data-j="${j}" checked> <b>${esc(x.urun.ad)}</b> <span class="tiny">${esc(x.ad)} · ${fmtPB(x.k.birim_fiyat, x.k.cin_siparisler?.para_birimi || 'USD')} · kalan ${fmtN(x.kalan)}</span></label><input class="input dv-m" data-j="${j}" inputmode="decimal" value="${fmtN(x.kalan)}" style="width:110px"></div>`).join('')}</div>`,
      foot: '<button class="btn" data-close>Vazgeç</button><button class="btn primary" id="dv-ok">Ekle</button>' });
    $('#dv-ok').onclick = () => {
      let n = 0;
      liste.forEach((x, j) => {
        if (!$(`.dv-c[data-j="${j}"]`).checked) return;
        const q = Math.min(x.kalan, parseNum($(`.dv-m[data-j="${j}"]`).value) || 0); if (!(q > 0)) return;
        if (!lines[lines.length - 1]?.urun) lines.pop();
        lines.push({ id: null, urun: x.urun, miktar: q, fiyat: num(x.k.birim_fiyat), kg: x.k.gozetim_kg === null || x.k.gozetim_kg === undefined ? '' : num(x.k.gozetim_kg), dahil: x.k.dahil_urun_ids?.length ? x.k.dahil_urun_ids.map(Number) : null, devreden: 0, kaynak: x.k.id, kaynakAd: x.ad, kaynakMax: x.kalan });
        n++;
      });
      lines.push(bos()); m.close(); draw(); toast(`${n} devreden kalem eklendi`, 'ok');
    };
  }).catch(fail);
  draw();
  const setIskTip = (t) => { f.iskTip = t; $$('#c-isk-t button').forEach((b) => b.classList.toggle('on', b.dataset.v === t)); $('#c-isk').placeholder = t === '%' ? 'İskonto yok · örn. 3' : `İskonto yok · tutar ${PB[f.pb] || ''}`; tot(); };
  $('#c-isk-t').onclick = (e) => { const b = e.target.closest('button'); if (b) setIskTip(b.dataset.v); };
  $('#c-isk').value = f.isk === '' ? '' : fmtN(f.isk);
  $('#c-isk').oninput = (e) => { const v = parseNum(e.target.value); f.isk = isNaN(v) || v <= 0 ? '' : v; tot(); };
  setIskTip(f.iskTip);

  $('#c-save').onclick = async (e) => {
    if (!f.fab) return toast('Fabrika seçin', 'err');
    const ls = lines.filter((l) => l.urun);
    if (!ls.length) return toast('En az bir ürün ekleyin', 'err');
    const bad = ls.find((l) => !(num(l.miktar) > 0) || l.fiyat === '' || num(l.fiyat) < 0);
    if (bad) return toast(`${bad.urun.ad}: miktar ve fiyatı kontrol edin`, 'err');
    const badDv = ls.find((l) => !l.kaynak && num(l.devreden) > num(l.miktar));
    if (badDv) return toast(`${badDv.urun.ad}: konteynere sığmayan adet, sipariş adedinden fazla olamaz`, 'err');
    const badK = ls.find((l) => l.kaynak && l.kaynakMax && num(l.miktar) > l.kaynakMax + 0.0001);
    if (badK) return toast(`${badK.urun.ad}: ${badK.kaynakAd} siparişinden en fazla ${fmtN(badK.kaynakMax)} adet devredebilir`, 'err');
    if (f.isk !== '' && f.iskTip === '%' && num(f.isk) >= 100) return toast('İskonto oranı 100\'den küçük olmalı', 'err');
    const brutT = ls.reduce((a, l) => a + (l.kaynak ? 0 : num(l.miktar) * num(l.fiyat)), 0);
    if (f.isk !== '' && f.iskTip === 'tutar' && num(f.isk) > brutT) return toast('İskonto sipariş toplamından büyük olamaz', 'err');
    const kodV = $('#c-kod').value.trim() || null;
    const v = (s) => $(s).value.trim() || null;
    const head = { iskonto_tip: f.isk === '' ? null : f.iskTip, iskonto_deger: f.isk === '' ? null : num(f.isk), kod: kodV, fabrika_id: f.fab.id, tarih: v('#c-t') || today(), para_birimi: f.pb, nakliye_sekli: v('#c-nak'), liman: v('#c-lim'), tahmini_uretim: v('#c-tu'), tahmini_yukleme: v('#c-ty'), tahmini_varis: v('#c-tv'), konteyner_no: v('#c-kon'), takip_no: v('#c-tak'), fatura_tipi: f.tip, aciklama: v('#c-ac') };
    try {
      const cid = await busy(e.currentTarget, async () => {
        let cid = id ? +id : null;
        if (cid) await api.update('cin_siparisler', `id=eq.${cid}`, head);
        else cid = (await api.insert('cin_siparisler', [head]))[0].id;
        const keep = ls.filter((l) => l.id).map((l) => l.id);
        const sil = kal.filter((k) => !keep.includes(k.id));
        if (sil.length) await api.del('cin_kalemler', `id=in.(${sil.map((k) => k.id).join(',')})`);
        const yeni = [];
        for (const [i, l] of ls.entries()) {
          const row = { cin_siparis_id: cid, urun_id: l.urun.id, miktar: num(l.miktar), birim_fiyat: num(l.fiyat), sira: i, gozetim_kg: gozetimli(l.urun) && l.kg !== '' && l.kg !== undefined ? num(l.kg) : null, dahil_urun_ids: (() => { const h = (l.dahil || []).filter((id) => ls.some((o) => o !== l && o.urun.id === id && !o.dahil?.length)); return h.length ? h : null; })(), devreden: l.kaynak ? 0 : num(l.devreden) || 0, kaynak_kalem_id: l.kaynak || null };
          if (l.id) { const k = kal.find((x) => x.id === l.id); if (!k || k.urun_id !== row.urun_id || num(k.miktar) !== row.miktar || num(k.birim_fiyat) !== row.birim_fiyat || k.sira !== i || (k.gozetim_kg === null || k.gozetim_kg === undefined ? null : num(k.gozetim_kg)) !== row.gozetim_kg || JSON.stringify(k.dahil_urun_ids?.length ? k.dahil_urun_ids.map(Number) : null) !== JSON.stringify(row.dahil_urun_ids) || num(k.devreden) !== row.devreden || (k.kaynak_kalem_id || null) !== row.kaynak_kalem_id) await api.update('cin_kalemler', `id=eq.${l.id}`, row); }
          else yeni.push(row);
        }
        if (yeni.length) await api.insert('cin_kalemler', yeni);
        if (id) { try { await vergiOtomatik(cid); } catch (e) { console.warn('vergi otomatik', e); } }
        const plan = !id && $('#c-plan').value;
        if (plan) await api.insert('odeme_plani', PLAN_SABLON[plan].map(([y, t, a, g], i) => ({ yon: 'Ödeme', kategori: 'Fabrika', cin_siparis_id: cid, aciklama: a, tetik: t, gun_sonra: g || 0, yuzde: y, para_birimi: f.pb, sira: i })));
        await notKaydet('cin_siparisler', cid, $('#cn-not').value).catch(() => toast('Not kaydedilemedi', 'err'));
        return cid;
      });
      cache.dirty('urunler'); toast(id ? 'Güncellendi' : 'İthalat siparişi kaydedildi', 'ok'); go(`#/cin/${cid}`, true);
    } catch (err) { if (/kod_uq|duplicate key/i.test(err?.message || '')) toast('Bu sipariş adı başka bir ithalat siparişinde kullanılıyor; farklı bir ad girin', 'err'); else fail(err); }
  };
}


/* Ithalat maliyet kuru: elle gir ya da otomatige dondur */
function cinKurForm(c, kur) {
  const m = modal({
    title: `${cinNo(c.no, c.kod)} · maliyet kuru`,
    body: `<div class="field"><label>1 ${c.para_birimi} = ? ₺</label><input class="input" id="ck-k" inputmode="decimal" value="${c.kur ? fmtN(c.kur) : kur ? fmtN(Math.round(kur * 10000) / 10000) : ''}"><div class="hint" id="ck-th"></div></div>
      <p class="tiny">Teslim alınırken sabitlenen kur. Dolarlı tutarlar (fabrika, navlun, sigorta…) bu kurla TL'ye çevrilir; TL masraflar TL kalır. Değiştirirseniz birim maliyetler ve stoktaki maliyet hemen güncellenir. Boş bırakırsanız güncel TCMB kuru kullanılır.</p>`,
    foot: `<button class="btn" data-close>Vazgeç</button>${c.kur ? '<button class="btn" id="ck-oto">Otomatiğe dön</button>' : ''}<button class="btn primary" id="ck-ok">Kaydet</button>`
  });
  const kaydet = (v) => busy($('#ck-ok'), async () => { await api.update('cin_siparisler', `id=eq.${c.id}`, { kur: v }); m.close(); cache.dirty('urunler'); toast('Kur kaydedildi', 'ok'); render(); }).catch(fail);
  $('#ck-ok').onclick = () => { const v = parseNum($('#ck-k').value); if ($('#ck-k').value.trim() && !(v > 0)) return toast('Geçerli bir kur girin', 'err'); kaydet($('#ck-k').value.trim() ? v : null); };
  $('#ck-oto') && ($('#ck-oto').onclick = () => kaydet(null));
  // guncel TCMB kuru: tek dokunusla alana yazilir
  tcmbKurTaze(c.para_birimi).then((k) => {
    const th = $('#ck-th'); if (!th || !k) return;
    th.innerHTML = `TCMB: <b>${fmtK(k)}</b> · <a href="#" id="ck-tk">bu kuru yaz</a>`;
    $('#ck-tk').onclick = (e) => { e.preventDefault(); $('#ck-k').value = fmtK(k); };
  });
}

/* ---------- Detay ---------- */
async function viewCinDetay(id) {
  topbar('İthalat Siparişi', { back: true });
  const [[c], kal, plan, msip, mal] = await Promise.all([
    api.get('v_cin_siparisler', `select=*&id=eq.${id}`),
    api.get('cin_kalemler', `select=*,urunler(ad,kod,birim,gumruk,kategori)&cin_siparis_id=eq.${id}&order=sira.asc,id.asc`),
    api.get('v_odeme_takvimi', `select=*&cin_siparis_id=eq.${id}&order=sira.asc,id.asc`),
    api.get('v_siparisler', `select=*&cin_siparis_id=eq.${id}&order=fis_no.asc`),
    api.rpc('cin_maliyet', { p_id: +id }).catch(() => [])
  ]);
  if (!c) { $('#view').innerHTML = '<div class="card empty">Sipariş bulunamadı</div>'; return; }
  const kaynakAd = {};
  if (kal.some((k) => k.kaynak_kalem_id)) { try { (await api.get('cin_kalemler', `select=id,cin_siparis_id,cin_siparisler(no,kod)&id=in.(${kal.filter((k) => k.kaynak_kalem_id).map((k) => k.kaynak_kalem_id).join(',')})`)).forEach((x) => { kaynakAd[x.id] = cinNo(x.cin_siparisler?.no, x.cin_siparisler?.kod); kaynakAd['c' + x.id] = x.cin_siparis_id; }); } catch {} }
  // vergi hesaplandiysa ve sonradan satir eklendi / adet degistiyse uyar
  const vergiVar = plan.some((p) => p.kaynak === 'vergi');
  const vergiEski0 = vergiVar ? kal.filter((k) => { const v = k.vergi_detay; const eq = num(k.miktar) - num(k.devreden); if (eq <= 0) return false; if (!v || !v.kur) return true; if (v.adet !== undefined && v.adet !== null) return Math.abs(num(v.adet) - eq) > 0.0001; return num(k.devreden) > 0; }) : [];
  if (vergiEski0.length && !state.ui.vergiOto?.[id]) { (state.ui.vergiOto ||= {})[id] = true; try { if (await vergiOtomatik(+id)) { toast('Ürünler değiştiği için gümrük vergisi ve ödeme takvimi güncellendi', 'ok'); return viewCinDetay(id); } } catch (e) { console.warn('vergi otomatik', e); } }
  // vergi odenmeden / teslimden once TCMB kuru degistiyse gumruk vergisi guncel kurla yeniden hesaplanir
  if (vergiVar && c.para_birimi !== 'TRY') { try { await cache.ayarlar(); } catch {} }
  const vk0 = vergiVar && !vergiEski0.length ? vergiKuru(c, kal, plan) : null;
  // ...ya da KDV matrahina giren liman / ardiye masraflari plana eklendi / degisti
  const vd0 = vk0 ? kal.find((k) => k.vergi_detay?.kur)?.vergi_detay : null;
  const kurFark = vk0 && vk0.tcmb > 0 && vk0.kayitli > 0 && Math.abs(vk0.kayitli - vk0.tcmb) > 0.00005;
  // navlun / sigorta degistiyse CIF degisir: vergi (CIF esasli kalemler, indirilemeyen KDV) yeniden hesaplanmali
  const nsT = (kat) => { const ps = plan.filter((p) => p.kategori === kat); if (!ps.length || !vk0?.kur) return null; return ps.reduce((a, p) => a + (p.para_birimi === c.para_birimi ? num(p.tutar_hesap) : p.para_birimi === 'TRY' ? num(p.tutar_hesap) / vk0.kur : num(p.tutar_hesap) * (num(p.kur) || guncelKur(p.para_birimi) || vk0.kur) / vk0.kur), 0); };
  const navFark = vd0 && [['Navlun', 'navlun'], ['Sigorta', 'sigorta']].some(([kat, f]) => { const t = nsT(kat); return t !== null && Math.abs(t - num(vd0[f])) > 0.01; });
  const ekFark = vd0 && (vd0.kdv_ek_elle === null || vd0.kdv_ek_elle === undefined) && Math.abs(num(vd0.kdv_ek_tl) - kdvMatrahPlan(plan, vk0.kur)) > 0.5;
  const oKey = vk0 ? `${id}:${vk0.tcmb}:${Math.round(kdvMatrahPlan(plan, vk0.kur))}:${Math.round((nsT('Navlun') || 0) + (nsT('Sigorta') || 0))}` : '';
  if (vk0 && !vk0.sabit && (kurFark || ekFark || navFark) && !state.ui.vergiKur?.[oKey]) {
    (state.ui.vergiKur ||= {})[oKey] = true;
    try { if (await vergiOtomatik(+id)) { toast(kurFark ? `Gümrük vergisi güncel TCMB kuruyla (${fmtK(vk0.tcmb)}) yeniden hesaplandı` : navFark ? 'Navlun / sigorta değiştiği için gümrük vergisi yeniden hesaplandı' : 'İthalat KDV’si liman / ardiye masraflarıyla yeniden hesaplandı', 'ok'); return viewCinDetay(id); } } catch (e) { console.warn('vergi kur', e); }
  }
  const vergiEski = vergiEski0;
  // adet ozeti ve sifon (dahil) kontrolu
  const eqK = (k) => num(k.miktar) - num(k.devreden);
  const dahilK = kal.filter((k) => (k.dahil_urun_ids || []).length), urunK = kal.filter((k) => !(k.dahil_urun_ids || []).length);
  const sifonMu = (k) => k.urunler?.kategori === 'SİFON' || /SİFON|SIFON/i.test(k.urunler?.ad || '');
  const eviyeMu = (k) => !sifonMu(k) && (k.urunler?.kategori === 'EVİYE' || /GRPVD|EVİYE/i.test(k.urunler?.ad || ''));
  const adetUrun = urunK.reduce((a, k) => a + eqK(k), 0), adetDahil = dahilK.reduce((a, k) => a + eqK(k), 0);
  const uyari = [];
  dahilK.forEach((d) => {
    const ids = d.dahil_urun_ids.map(Number); const hedef = urunK.filter((k) => ids.includes(k.urun_id) && !!k.kaynak_kalem_id === !!d.kaynak_kalem_id).reduce((a, k) => a + eqK(k), 0);
    if (Math.abs(hedef - eqK(d)) > 0.001) uyari.push(`<b>${esc(d.urunler?.ad)}</b>${d.kaynak_kalem_id ? ' (devreden)' : ''} ${fmtN(eqK(d))} adet, eklendiği ${d.kaynak_kalem_id ? 'devreden ' : 'yeni gelen '}ürünlerin toplamı ${fmtN(hedef)} adet (${fmtN(Math.abs(eqK(d) - hedef))} ${eqK(d) > hedef ? 'fazla' : 'eksik'}). Sifon maliyetinin tamamı bu ürünlere paylaştırılır; adet yanlışsa eviye maliyeti de yanlış çıkar.`);
  });
  dahilK.forEach((d) => dahilK.forEach((e) => { if (d === e || d.id > e.id || !!d.kaynak_kalem_id !== !!e.kaynak_kalem_id) return; const ortak = d.dahil_urun_ids.map(Number).filter((x) => e.dahil_urun_ids.map(Number).includes(x)); if (ortak.length) uyari.push(`<b>${esc(kal.filter((k) => ortak.includes(k.urun_id)).map((k) => k.urunler?.ad).filter((v, i, a) => a.indexOf(v) === i).join(', '))}</b> hem ${esc(d.urunler?.ad)} hem ${esc(e.urunler?.ad)} satırına işaretli; bu eviyeye iki sifon maliyeti eklenir. Birinden işareti kaldırın.`); }));
  const sifonsuz = [...new Map(urunK.filter((k) => eviyeMu(k) && !dahilK.some((d) => d.dahil_urun_ids.map(Number).includes(k.urun_id))).map((k) => [k.urun_id, k])).values()];
  if (dahilK.length && sifonsuz.length) uyari.push(`Sifon eklenmemiş eviye: <b>${esc(sifonsuz.map((k) => k.urunler?.ad).join(', '))}</b>. Bunların sifonu varsa sifon satırının “Hangi ürünlere eklensin” listesinden işaretleyin.`);
  const ayriSifon = urunK.filter(sifonMu);
  if (ayriSifon.length && dahilK.length) uyari.push(`<b>${esc(ayriSifon.map((k) => `${k.urunler?.ad} ${fmtN(eqK(k))} adet${k.kaynak_kalem_id ? ' (devreden)' : ''}`).join(', '))}</b> eviyeye dahil değil; depoya ayrı sifon olarak girer ve eviye maliyetine eklenmez. Eviyelerle satılıyorsa düzenleyip “Stoğa girmesin, maliyeti başka ürünlere eklensin” seçin.`);
  topbar(`${cinNo(c.no, c.kod)}`, { back: true, actions: `<button class="tb-btn" id="cin-prt" title="Yazdır / PDF">${icon('print')}Çıktı</button>${c.durum !== 'İptal' ? `<button class="tb-btn" data-nav="#/cin/${c.id}/duzenle">${icon('edit')}Düzenle</button>` : ''}` });
  const aktifSip = msip.filter((s) => s.durum !== 'İptal');
  let ayr = {};
  if (aktifSip.length) {
    const sk = await api.get('siparis_kalemleri', `select=urun_id,miktar&siparis_id=in.(${aktifSip.map((s) => s.id).join(',')})`).catch(() => []);
    sk.forEach((k) => { ayr[k.urun_id] = (ayr[k.urun_id] || 0) + num(k.miktar); });
  }
  const malBy = Object.fromEntries(mal.map((r) => [r.kalem_id, r]));
  // indirilebilir KDV (TL, kalem toplami): vergi hesabindaki KDV - indirilemeyen; dahil kalemlerinki hedef urune eklenir
  const eqOf = (k) => num(k.miktar) - num(k.devreden); // bu sevkiyatta gelen adet
  const kdvKalem = (k) => { const v = k.vergi_detay || {}; return Math.max(0, num(v.kdv_tutar) - num(v.indirilemez)) * num(v.kur) * eqOf(k); };
  const hedefler = (x) => (x.dahil_urun_ids || []).map(Number);
  const hedefAdet = (x) => kal.filter((y) => !malBy[y.id]?.dahil && hedefler(x).includes(y.urun_id)).reduce((u, y) => u + eqOf(y), 0) || 1;
  const dahilOlan = (k) => kal.filter((x) => malBy[x.id]?.dahil && hedefler(x).includes(k.urun_id));
  const indKdvTL = (k) => (malBy[k.id]?.dahil ? 0 : kdvKalem(k) + dahilOlan(k).reduce((t, x) => t + kdvKalem(x) * eqOf(k) / hedefAdet(x), 0));
  const kdvTop = kal.reduce((t, k) => t + kdvKalem(k), 0);
  const kur = mal[0]?.kur ? num(mal[0].kur) : null;
  state.cinKurCtx = { c, kur };
  const fab = plan.filter((p) => p.kategori === 'Fabrika'), mas = plan.filter((p) => p.kategori !== 'Fabrika' && p.yon === 'Ödeme');
  // maliyete dahil masraflar (navlun, sigorta, ardiye...): birim maliyette adlariyla gosterilir
  const masD = mas.filter((p) => p.maliyete_dahil && p.kaynak !== 'vergi');
  const TRG = ['Ardiye', 'Müşavirlik', 'İç nakliye', 'Liman', 'Gümrük masrafı', 'Diğer'];
  const masAd = [...new Set(masD.map((p) => (TRG.includes(p.kategori) ? 'Türkiye giderleri' : String(p.kategori).toLocaleLowerCase('tr-TR'))))].join(' / ') || 'masraf';
  const idx = CIN_ASAMA.indexOf(c.durum), sonraki = c.durum !== 'İptal' ? CIN_ASAMA[idx + 1] : null;
  const iptal = c.durum === 'İptal', teslim = c.durum === 'Teslim Alındı';
  const fobTL = mal.reduce((a, r) => a + num(r.fob_tl), 0), masTL = mal.reduce((a, r) => a + num(r.masraf_tl), 0);
  // ayni urun birden fazla satirdaysa musteriye ayrilan miktar ilk satira yazilir
  const ayrKalan = { ...ayr };
  const satirAyr = (k) => { const a = Math.min(eqOf(k), ayrKalan[k.urun_id] || 0); ayrKalan[k.urun_id] = (ayrKalan[k.urun_id] || 0) - a; return a; };
  $('#view').innerHTML = `${notKart('cin_siparisler', c.id)}
    <div class="card">
      <div style="display:flex;justify-content:space-between;gap:10px;align-items:flex-start">
        <div><div style="font-size:19px;font-weight:800">${c.fabrika_id ? `<a href="#" id="cd-fab" style="color:inherit">${esc(c.fabrika_ad)} ›</a>` : esc(c.fabrika_ad)}</div>
          <div class="st muted small" style="margin-top:4px;display:flex;gap:6px;flex-wrap:wrap">${cinBadge(c.durum)} ${tipBadge(c.fatura_tipi)} ${c.nakliye_sekli ? `<span class="badge">${esc(c.nakliye_sekli)}</span>` : ''}</div></div>
        <div class="right"><div class="tiny">Sipariş toplamı</div><div style="font-size:21px;font-weight:800" class="num">${fmtPB(c.toplam, c.para_birimi)}</div>${num(c.toplam_brut) - num(c.toplam) > 0.004 ? `<div class="tiny">iskonto${c.iskonto_tip === '%' ? ' %' + fmtN(c.iskonto_deger) : ''} −${fmtPB(num(c.toplam_brut) - num(c.toplam), c.para_birimi)}</div>` : ''}<div class="tiny">${fmtN(adetUrun)} adet${adetDahil ? ` + ${fmtN(adetDahil)} ${dahilK.every(sifonMu) ? 'sifon' : 'dahil ürün'}` : ''} · ${c.kalem_sayisi} kalem</div></div>
      </div>
      <div class="stats" style="margin-top:12px">
        <div class="stat"><div class="l">Fabrikaya ödenen</div><div class="v">${fmtPB(c.fabrika_odenen, c.para_birimi)}</div></div>
        <div class="stat"><div class="l">Fabrikaya kalan</div><div class="v ${num(c.fabrika_kalan) > 0.005 ? 'pos' : 'zero'}">${fmtPB(c.fabrika_kalan, c.para_birimi)}</div></div>
        <div class="stat"><div class="l">Vergi + masraf</div><div class="v">${fmtTL(c.masraf_tl)}</div></div>
      </div>
      <div class="kv" style="margin-top:12px">
        <span class="k">Sipariş tarihi</span><span>${fmtD(c.tarih)}</span>
        ${c.liman ? `<span class="k">Varış limanı</span><span>${esc(c.liman)}</span>` : ''}
        ${c.konteyner_no ? `<span class="k">Konteyner</span><span>${esc(c.konteyner_no)}</span>` : ''}
        ${c.takip_no ? `<span class="k">Takip / B/L</span><span>${esc(c.takip_no)}</span>` : ''}
        ${c.para_birimi !== 'TRY' ? `<span class="k">Maliyet kuru</span><span>${kur ? `<b>${fmtN(kur)} ₺</b> <span class="tiny">${c.durum === 'Teslim Alındı' ? '(teslim günü kuru · maliyet sabit)' : '(güncel TCMB kuru · teslim alınınca o günün kuruyla sabitlenir)'}</span>` : '<span class="tiny">henüz yok</span>'} ${isAdmin() && c.durum === 'Teslim Alındı' ? '<a href="#" id="cd-kur" data-fn="cinKur">değiştir</a>' : ''}</span>` : ''}
        ${c.aciklama ? `<span class="k">Açıklama</span><span>${esc(c.aciklama)}</span>` : ''}
      </div>
    </div>
    <div class="card"><h2>Aşamalar <span class="tiny" style="text-transform:none;letter-spacing:0;font-weight:500">· ileri bir aşamaya dokunarak oraya geçebilirsiniz; geçmiş bir aşamaya dokunup tarihini düzeltebilir ya da yanlış işaretlediyseniz siparişi o aşamaya geri döndürebilirsiniz</span></h2>
      <div class="steps" id="steps">${CIN_ASAMA.map((a, i) => {
        const dt = c[ASAMA_TARIH[a]], th = ASAMA_TAHMIN[a] ? c[ASAMA_TAHMIN[a]] : null;
        const done = !iptal && i <= idx;
        return `<div class="step ${done ? 'done' : ''} ${i === idx ? 'cur' : ''}" data-a="${a}"><div class="dot"></div><div class="sl">${ASAMA_KISA[a]}</div><div class="sd">${done && dt ? fmtD(dt) : th ? `≈ ${fmtD(th)}` : '–'}</div></div>`;
      }).join('')}</div>
      ${iptal ? '<p class="small" style="color:var(--red);margin:10px 0 0">Bu sipariş iptal edildi.</p>' : ''}
    </div>
    <div class="btn-row" style="margin-bottom:6px">
      ${sonraki ? `<button class="btn green" id="b-ileri">${icon(sonraki === 'Teslim Alındı' ? 'inbox' : 'ship')}${sonraki === 'Teslim Alındı' ? 'Teslim al (depoya giriş)' : `→ ${ASAMA_KISA[sonraki]}`}</button>` : ''}
      ${teslim && isAdmin() ? `<button class="btn" id="b-geri">Teslimi geri al</button>` : ''}
      ${!iptal && !teslim ? `<button class="btn red" id="b-iptal">${icon('x')}İptal et</button>` : ''}
      ${iptal ? `<button class="btn" id="b-geriac">İptali geri al</button>` : ''}
      ${iptal && isAdmin() ? `<button class="btn red" id="b-sil">${icon('trash')}Kalıcı olarak sil</button>` : ''}
    </div>
    ${vergiEski.length ? `<div class="card" style="border-left:4px solid var(--red);margin-bottom:10px"><b style="color:var(--red)">Gümrük vergisi otomatik güncellenemedi.</b> <span class="small">Vergi hesaplandıktan sonra ürünler değişti: ${esc(vergiEski.map((k) => k.urunler?.ad).join(', '))}. Ödeme takvimindeki gümrük vergisi ve maliyet bu ürünleri ${vergiEski.some((k) => k.kaynak_kalem_id) ? '(devreden mallar dahil) ' : ''}doğru içermiyor.</span>
      <div style="margin-top:8px"><button class="btn sm primary" id="b-vergi2">${icon('chart')}Gümrük vergisini yeniden hesapla</button></div></div>` : ''}
    ${uyari.length && !iptal ? `<div class="card" style="border-left:4px solid var(--orange);margin-bottom:10px"><b style="color:var(--orange)">Adet kontrolü</b><ul class="small" style="margin:6px 0 0;padding-left:18px">${uyari.map((u) => `<li style="margin-bottom:4px">${u}</li>`).join('')}</ul>${c.durum !== 'Teslim Alındı' ? `<div style="margin-top:8px"><button class="btn sm" data-nav="#/cin/${c.id}/duzenle">${icon('edit')}Düzenle</button></div>` : ''}</div>` : ''}
    <div class="section-title">Ürünler</div>
    <div class="list"><div class="table-wrap"><table class="tbl stack">
      <thead><tr><th>Ürün</th><th class="r">Miktar</th><th class="r">Fabrika fiyatı</th><th class="r">Tutar</th><th class="r">Müşterilere</th><th class="r">Depoya kalan</th><th class="r">Birim maliyet</th></tr></thead>
      <tbody>${kal.map((k) => { const m = malBy[k.id]; const a = satirAyr(k); const kdvB = indKdvTL(k) / (eqOf(k) || 1); return `<tr>
        <td class="w"><a href="#/urun/${k.urun_id}"><b>${esc(k.urunler?.ad)}</b></a><div class="tiny">${esc(k.urunler?.kod)}${gozetimli(k.urunler) ? ` · gözetim ${k.gozetim_kg !== null && k.gozetim_kg !== undefined ? fmtN(k.gozetim_kg) + ' kg' : '<span style="color:var(--orange)">ağırlık girilmedi</span>'}` : ''}</div>${m?.dahil ? (() => { const ad = kal.filter((y) => hedefler(k).includes(y.urun_id) && !malBy[y.id]?.dahil).map((y) => y.urunler?.ad); return `<span class="badge b-blue">stoğa girmez · ${ad.length > 3 ? `${ad.length} ürünün maliyetine dahil (${fmtN(hedefAdet(k))} adet)` : esc(ad.join(', ')) + ' maliyetine dahil'}</span>${ad.length > 3 ? `<div class="tiny" style="margin-top:4px">${esc(ad.join(', '))}</div>` : ''}`; })() : ''}${k.kaynak_kalem_id ? `${kaynakAd['c' + k.kaynak_kalem_id] ? `<a href="#/cin/${kaynakAd['c' + k.kaynak_kalem_id]}" style="text-decoration:none">` : ''}<span class="badge b-purple">devreden · ${esc(kaynakAd[k.kaynak_kalem_id] || 'önceki sipariş')} · parası ödendi${kaynakAd['c' + k.kaynak_kalem_id] ? ' ›' : ''}</span>${kaynakAd['c' + k.kaynak_kalem_id] ? '</a>' : ''}` : ''}${num(k.devreden) ? `<span class="badge b-orange">${fmtN(k.devreden)} adet konteynere sığmadı → sonraki siparişe</span>` : ''}</td>
        <td class="r" data-l="Miktar">${fmtN(k.miktar)} ${esc(k.urunler?.birim || '')}${num(k.devreden) ? `<div class="tiny" style="color:var(--orange)">gelen ${fmtN(eqOf(k))} · ${fmtN(k.devreden)} sonraki sevkiyata</div>` : ''}</td>
        <td class="r" data-l="Fiyat">${fmtPB(k.birim_fiyat, c.para_birimi)}</td>
        <td class="r" data-l="Tutar">${k.kaynak_kalem_id ? `<span class="tiny">önceden ödendi</span>` : fmtPB(num(k.miktar) * num(k.birim_fiyat), c.para_birimi)}</td>
        <td class="r" data-l="Müşterilere">${a ? fmtN(a) : '–'}</td>
        <td class="r" data-l="Depoya kalan"><b>${m?.dahil ? '–' : fmtN(eqOf(k) - a)}</b></td>
        <td class="r" data-l="Birim maliyet">${m?.dahil ? `<span class="muted">${fmtTL(m.birim_maliyet)}</span><div class="tiny">ayrı stok maliyeti yok</div>` : m && m.birim_maliyet !== null ? `<div class="tiny">KDV hariç</div><b>${fmtTL(m.birim_maliyet)}</b>${c.para_birimi !== 'TRY' && num(m.kur) ? `<div class="tiny">≈ <b>${fmtPB(num(m.birim_maliyet) / num(m.kur), c.para_birimi)}</b> · kur ${fmtN(num(m.kur))}</div>` : ''}<div class="tiny">FOB ${fmtTL(num(m.fob_tl) / (num(m.miktar) || num(k.miktar)))}${num(k.vergi_tl) ? ` + vergi ${fmtTL(num(k.vergi_tl) / (num(m.miktar) || num(k.miktar)))}` : ''}${num(m.masraf_tl) - num(k.vergi_tl) > 0.005 ? ` + ${esc(masAd)} ${fmtTL((num(m.masraf_tl) - num(k.vergi_tl)) / (num(m.miktar) || num(k.miktar)))}` : ''}${num(m.dahil_ek_tl) ? ` + ${esc(dahilOlan(k).map((x) => x.urunler?.ad).join(', '))} ${fmtTL(num(m.dahil_ek_tl) / num(k.miktar))}` : ''}</div>${kdvB > 0 ? `<div class="kdv-dahil">+ indirilebilir KDV ${fmtTL(kdvB)} → KDV dahil <b>${fmtTL(num(m.birim_maliyet) + kdvB)}</b></div>` : ''}` : '<span class="tiny">kur yok</span>'}</td></tr>`; }).join('')}</tbody>
      ${mal.length && kur ? `<tfoot><tr><td class="w">Toplam maliyet <span class="tiny">KDV hariç</span></td><td></td><td></td><td class="r" data-l="FOB ₺">${fmtTL(fobTL)}</td><td></td><td class="r" data-l="Masraf ₺">+ ${fmtTL(masTL)}</td><td class="r" data-l="Toplam ₺"><b>${fmtTL(fobTL + masTL)}</b></td></tr>${kdvTop > 0 ? `<tr><td class="w">İndirilebilir KDV <span class="tiny">gümrükte ödenir, beyannamede geri alınır</span></td><td></td><td></td><td></td><td></td><td></td><td class="r" data-l="İndirilebilir KDV">+ ${fmtTL(kdvTop)}</td></tr><tr><td class="w"><b>KDV dahil toplam nakit</b></td><td></td><td></td><td></td><td></td><td></td><td class="r" data-l="KDV dahil"><b>${fmtTL(fobTL + masTL + kdvTop)}</b></td></tr>` : ''}</tfoot>` : ''}
    </table></div></div>
    <p class="tiny" style="margin:0 4px 10px"><b>Birim maliyet KDV hariçtir</b> (stoğa ve kâr hesabına bu girer). ${c.para_birimi !== 'TRY' ? `Dövizli tutarlar (fabrika, navlun, sigorta…) ${c.durum === 'Teslim Alındı' ? 'teslim günü kuruyla sabitlendi' : 'güncel TCMB kuruyla hesaplanır, teslim alınınca o günün kuruyla sabitlenir'}; TL girilen masraflar TL kalır. Satıldığında kâr raporuna dolar maliyeti × satış (sevk) günü kuru olarak girer.` : ''} “KDV dahil” satırı gümrükte cebinizden çıkan parayı gösterir; aradaki indirilebilir KDV beyannamede geri alındığı için maliyet sayılmaz. Birim maliyet = fabrika fiyatı × kur + gümrük vergisi (GV + İGV + indirilemeyen KDV) + “maliyete dahil” masrafların payı.${masD.length ? ` <b>Maliyete dahil masraflar:</b> ${masD.map((p) => `${esc(p.kategori)} ${fmtPB(p.tutar_hesap, p.para_birimi)} <span class="muted">(${p.dagitim === 'Adet' ? 'adede' : 'fabrika fiyatına'} göre)</span>`).join(', ')}. Adede göre dağıtılanlarda sifon da bir adet sayılır; sifonun payı da eviyenin maliyetine eklenir.` : ' Bu siparişte maliyete dahil navlun / sigorta gibi bir masraf yok.'} ${teslim ? 'Depo girişi bu maliyetle yapıldı; masraf ya da kur değişirse stoktaki maliyet de otomatik güncellenir.' : 'Teslim alındığında ürünler bu maliyetle depo stoğuna girer.'}</p>
    <div class="section-title">Müşteri siparişleri ${!iptal ? `<span style="display:flex;gap:14px"><a href="#" id="ms-bagla">Mevcut siparişi bağla</a><a href="#/siparis/yeni?cin=${c.id}">+ Yeni müşteri siparişi</a></span>` : ''}</div>
    <div class="list" id="ms-lst">${msip.length ? msip.map((s) => siparisRow(s, teslim)).join('') : '<div class="empty">Bu ithalat siparişine bağlı müşteri siparişi yok</div>'}</div>
    ${aktifSip.length ? '<div id="ms-tah"></div>' : ''}
    <div class="section-title">Fabrika ödemeleri ${!iptal ? '<a href="#" id="pf-add">+ Taksit / plan</a>' : ''}</div>
    <div class="list" id="pf-lst">${fab.length ? fab.map((p) => planRow(p)).join('') + planOzet(fab, c.para_birimi, num(c.toplam)) : '<div class="empty">Ödeme planı yok</div>'}</div>
    <div class="section-title">Vergi ve masraflar ${!iptal ? '<a href="#" id="pm-add">+ Ekle</a>' : ''}</div>
    ${!iptal ? `<div class="btn-row" style="margin-bottom:10px"><button class="btn sm" id="b-vergi">${icon('chart')}Gümrük vergisi hesapla</button><button class="btn sm" id="b-trg">${icon('plus')}Türkiye giderleri</button></div>` : ''}
    <div class="list" id="pm-lst">${mas.length ? mas.map((p) => planRow(p)).join('') : '<div class="empty">Gümrük vergisi, ithalat KDV, navlun, ardiye gibi kalemleri buraya girin. Son ödeme tarihleri takvimde görünür.</div>'}</div>`;
  bindRows($('#ms-lst'));
  $('#cin-prt')?.addEventListener('click', async () => {
    await cache.ayarlar();
    const ad = `Ithalat-${String(cinNo(c.no, c.kod)).replace(/[^\w-]+/g, '')}.png`;
    gorselPaylas('İthalat siparişi', ad, cinCanvas(c, kal, fab), isAdmin() ? { secenek: { label: 'Maliyet, vergi ve masrafları da ekle <span class="tiny">(kendi kaydınız için; fabrikaya giden çıktıda olmaz)</span>', ciz: (on) => cinCanvas(c, kal, fab, on ? { mal, mas, kur } : null) } } : {});
  });
  $('#cd-fab')?.addEventListener('click', (e) => { e.preventDefault(); state.ui.cin = { f: 'Tümü', q: '', fab: { id: c.fabrika_id, ad: c.fabrika_ad } }; go('#/cin'); });
  // bagli musteri siparislerinin tahsilat durumu
  if (aktifSip.length) {
    const sq = renderSeq;
    api.get('v_odeme_takvimi', `select=siparis_id,tutar_hesap,odendi,vade&yon=eq.Tahsilat&siparis_id=in.(${aktifSip.map((x) => x.id).join(',')})`).then((tp) => {
      if (sq !== renderSeq || !$('#ms-tah')) return;
      const satir = aktifSip.map((x) => { const r = tp.filter((p) => p.siparis_id === x.id); const od = r.filter((p) => p.odendi).reduce((a, p) => a + num(p.tutar_hesap), 0); const ac = r.filter((p) => !p.odendi);
        return { x, plan: r.length, od, kalan: ac.reduce((a, p) => a + num(p.tutar_hesap), 0), gec: ac.filter((p) => p.vade && p.vade < today()).reduce((a, p) => a + num(p.tutar_hesap), 0) }; });
      const T = (f) => satir.reduce((a, r) => a + f(r), 0);
      $('#ms-tah').innerHTML = `<div class="section-title">Müşteri tahsilat durumu</div><div class="list"><div class="table-wrap"><table class="tbl stack"><thead><tr><th>Sipariş</th><th class="r">Toplam</th><th class="r">Tahsil edilen</th><th class="r">Kalan</th><th class="r">Gecikmiş</th></tr></thead><tbody>
        ${satir.map((r) => `<tr><td class="w"><a href="#/siparis/${r.x.id}"><b>Fiş ${r.x.fis_no}</b></a> · <a href="#/cari/${r.x.cari_id}">${esc(r.x.cari_unvan || '')}</a>${r.plan ? '' : ' <span class="badge b-orange">tahsilat planı yok</span>'}</td>
          <td class="r" data-l="Toplam">${fmtTL(r.x.genel_toplam)}</td><td class="r" data-l="Tahsil edilen">${fmtTL(r.od)}</td><td class="r" data-l="Kalan"><b>${fmtTL(r.kalan)}</b></td><td class="r ${r.gec > 0 ? 'pos' : ''}" data-l="Gecikmiş">${r.gec > 0 ? fmtTL(r.gec) : '–'}</td></tr>`).join('')}</tbody>
        <tfoot><tr><td class="w"><b>Toplam</b></td><td class="r" data-l="Toplam">${fmtTL(T((r) => num(r.x.genel_toplam)))}</td><td class="r" data-l="Tahsil edilen">${fmtTL(T((r) => r.od))}</td><td class="r" data-l="Kalan"><b>${fmtTL(T((r) => r.kalan))}</b></td><td class="r" data-l="Gecikmiş">${fmtTL(T((r) => r.gec))}</td></tr></tfoot></table></div></div>`;
    }).catch(() => {});
  }
  $('#ms-bagla')?.addEventListener('click', (e) => { e.preventDefault(); siparisBagla(c); });
  const ctxF = { yon: 'Ödeme', kategori: 'Fabrika', cin_siparis_id: c.id, pb: c.para_birimi, toplam: num(c.toplam), sira: fab.length, tetikler: ['Sipariş', 'Üretim Bitti', 'Yüklendi', 'Limanda', 'Teslim Alındı', 'Tarih'] };
  const ctxM = { yon: 'Ödeme', masraf: true, cin_siparis_id: c.id, pb: 'TRY', sira: mas.length, tetikler: ['Tarih', 'Yüklendi', 'Limanda', 'Teslim Alındı'] };
  bindPlanRows($('#pf-lst'), fab, ctxF);
  bindPlanRows($('#pm-lst'), mas, ctxM);
  $('#pf-add')?.addEventListener('click', (e) => { e.preventDefault(); planEkleMenu(ctxF, PLAN_SABLON); });
  $('#pm-add')?.addEventListener('click', (e) => { e.preventDefault(); planForm(null, ctxM); });
  $('#b-vergi')?.addEventListener('click', () => vergiHesapla(c, kal, plan, kur));
  $('#b-vergi2')?.addEventListener('click', () => vergiHesapla(c, kal, plan, kur));
  $('#b-trg')?.addEventListener('click', () => trGiderleri(c, kal, mas.length));
  $$('#steps .step').forEach((el) => el.onclick = () => {
    if (iptal) return;
    const a = el.dataset.a;
    if (CIN_ASAMA.indexOf(a) > idx) asamaIlerlet(c, a, kal, kur); else asamaTarihleri(c, a);
  });
  $('#b-ileri')?.addEventListener('click', () => asamaIlerlet(c, sonraki, kal, kur));
  $('#b-iptal')?.addEventListener('click', async () => {
    if (!await confirmBox(`${cinNo(c.no, c.kod)} iptal edilsin mi?`, 'Sipariş iptal edilir, ödeme planı takvimden kalkar. Bağlı müşteri siparişleri ayrıca iptal edilmelidir.', 'İptal et', true)) return;
    try { await api.update('cin_siparisler', `id=eq.${c.id}`, { durum: 'İptal' }); cache.dirty('urunler'); toast('İptal edildi', 'ok'); render(); } catch (e) { fail(e); }
  });
  $('#b-geriac')?.addEventListener('click', async () => {
    try { await api.update('cin_siparisler', `id=eq.${c.id}`, { durum: 'Sipariş Verildi' }); cache.dirty('urunler'); toast('İptal geri alındı; aşamayı tekrar işaretleyebilirsiniz', 'ok'); render(); } catch (e) { fail(e); }
  });
  $('#b-sil')?.addEventListener('click', async () => {
    if (!await confirmBox(`${cinNo(c.no, c.kod)} kalıcı olarak silinsin mi?`, 'Sipariş; ürünleri, fabrika ödeme planı, vergi ve masraf kayıtlarıyla birlikte silinir. Bu işlem geri alınamaz. Bağlı müşteri siparişleri silinmez, sadece bağlantıları kalkar.', 'Sil', true)) return;
    try { await api.del('cin_siparisler', `id=eq.${c.id}`); cache.dirty('urunler'); toast(`${cinNo(c.no, c.kod)} silindi`, 'ok'); go('#/cin', true); } catch (e) { fail(e); }
  });
  $('#b-geri')?.addEventListener('click', async () => {
    if (!await confirmBox('Teslim geri alınsın mı?', 'Bu siparişle depoya giren stok girişleri silinir ve sipariş “Limanda” aşamasına döner.', 'Geri al', true)) return;
    try {
      if (kal.length) await api.del('stok_hareketleri', `cin_kalem_id=in.(${kal.map((k) => k.id).join(',')})`);
      await api.update('cin_siparisler', `id=eq.${c.id}`, { durum: 'Limanda', teslim_tarihi: null });
      cache.dirty('urunler'); toast('Teslim geri alındı', 'ok'); render();
    } catch (e) { fail(e); }
  });
}

/* Normal musteri siparisini ithalat siparisine bagla (iki yonden) */
async function ithalataBagla(s) {
  let cinler; try { cinler = (await api.get('v_cin_siparisler', `select=*&durum=neq.${encodeURIComponent('İptal')}&order=no.desc&limit=200`)); } catch (e) { return fail(e); }
  modal({
    title: `Fiş ${s.fis_no} · ithalata bağla`,
    body: `<p class="small muted" style="margin-top:0">Hangi ithalat siparişiyle gelecek? Bağlanınca sipariş, ithalatın sayfasında “müşteri siparişleri” altında görünür; mal depoya gelmeden sevk edilirken uyarı verilir.</p>
      <div class="list" style="margin:0">${cinler.length ? cinler.map((c) => `<div class="row" data-c="${c.id}"><div class="main-col"><div class="t">${cinNo(c.no, c.kod)} · ${esc(c.fabrika_ad)}</div><div class="st">${cinBadge(c.durum)}${c.tahmini_varis ? `<span>tahmini varış ${fmtD(c.tahmini_varis)}</span>` : ''}</div></div><div class="end"><div class="amt">${fmtPB(c.toplam, c.para_birimi)}</div></div></div>`).join('') : '<div class="empty">İthalat siparişi yok</div>'}</div>`,
    onMount: (m) => {
      $$('[data-c]', m.el).forEach((el) => el.onclick = async () => {
        try { await api.update('siparisler', `id=eq.${s.id}`, { cin_siparis_id: +el.dataset.c }); m.close(); toast('İthalat siparişine bağlandı', 'ok'); render(); } catch (e) { fail(e); }
      });
    }
  });
}
async function siparisBagla(c) {
  let sp; try { sp = await api.get('v_siparisler', `select=*&durum=eq.Beklemede&cin_siparis_id=is.null&order=fis_no.desc&limit=500`); } catch (e) { return fail(e); }
  modal({
    title: `${cinNo(c.no, c.kod)} · mevcut siparişi bağla`,
    body: `<p class="small muted" style="margin-top:0">Sevk bekleyen ve henüz bir ithalata bağlı olmayan siparişler.</p>
      <div class="search" style="margin-bottom:10px">${icon('search')}<input id="sb-q" placeholder="Cari ya da fiş no ara…"></div>
      <div class="list" style="margin:0" id="sb-l"></div>`,
    onMount: (m) => {
      const draw = () => {
        const q = norm($('#sb-q', m.el).value);
        const f = sp.filter((s) => !q || norm(`${s.cari_unvan} ${s.fis_no}`).includes(q)).slice(0, 100);
        $('#sb-l', m.el).innerHTML = f.length ? f.map((s) => `<div class="row" data-s="${s.id}"><div class="main-col"><div class="t">${esc(s.cari_unvan)}</div><div class="st"><span>Fiş ${s.fis_no}</span><span>${fmtD(s.tarih)}</span>${tipBadge(s.fatura_tipi)}</div></div><div class="end"><div class="amt">${fmtTL(s.genel_toplam)}</div></div></div>`).join('') : '<div class="empty">Bağlanabilecek sipariş yok</div>';
        $$('[data-s]', m.el).forEach((el) => el.onclick = async () => {
          try { await api.update('siparisler', `id=eq.${el.dataset.s}`, { cin_siparis_id: c.id }); m.close(); toast('Sipariş bağlandı', 'ok'); render(); } catch (e) { fail(e); }
        });
      };
      $('#sb-q', m.el).oninput = draw; draw();
    }
  });
}

/* Bir sonraki asamaya gec */
function asamaIlerlet(c, sonraki, kal, kur) {
  const teslim = sonraki === 'Teslim Alındı', dvz = c.para_birimi !== 'TRY';
  const adet = kal.reduce((a, k) => a + num(k.miktar), 0);
  const atlanan = CIN_ASAMA.slice(CIN_ASAMA.indexOf(c.durum) + 1, CIN_ASAMA.indexOf(sonraki));
  modal({
    title: teslim ? `${cinNo(c.no, c.kod)} teslim al` : `${cinNo(c.no, c.kod)} · ${ASAMA_KISA[sonraki]}`,
    body: `${atlanan.length ? `<p class="small muted" style="margin-top:0">Aradaki aşamalar (${atlanan.map((x) => ASAMA_KISA[x]).join(', ')}) da aynı tarihle tamamlanmış sayılır; sonra aşamaya dokunup tarihlerini düzeltebilirsiniz.</p>` : ''}${teslim ? `<p class="small muted" style="margin-top:0">${kal.length} kalem, toplam <b>${fmtN(adet)}</b> adet depo stoğuna giriş yapılacak. Maliyet = fabrika fiyatı × kur + maliyete dahil vergi/masraflar.</p>` : ''}
      <div class="grid2"><div class="field"><label>${ASAMA_KISA[sonraki]} tarihi</label><input class="input" type="date" id="as-t" value="${today()}"></div>
      ${teslim && dvz ? `<div class="field"><label>Maliyet kuru (1 ${c.para_birimi} = ? ₺)</label><input class="input" id="as-k" inputmode="decimal" value="${c.kur ? fmtN(c.kur) : kur ? fmtN(Math.round(kur * 10000) / 10000) : sonKur(c.para_birimi) ? fmtN(sonKur(c.para_birimi)) : ''}"><div class="hint">Güncel TCMB kuru önerildi. TL maliyet bu kurla sabitlenir; stoğa dolar maliyeti de (TL maliyet ÷ bu kur) yazılır.</div></div>` : ''}</div>
      ${sonraki === 'Yüklendi' ? `<div class="grid2"><div class="field"><label>Konteyner no</label><input class="input" id="as-kon" value="${esc(c.konteyner_no || '')}"></div><div class="field"><label>Takip / B/L no</label><input class="input" id="as-tak" value="${esc(c.takip_no || '')}"></div></div>
        <div class="field"><label>Tahmini limana varış</label><input class="input" type="date" id="as-tv" value="${c.tahmini_varis || ''}"></div>` : ''}
      ${sonraki === 'Üretimde' ? `<div class="field"><label>Tahmini üretim bitişi</label><input class="input" type="date" id="as-tu" value="${c.tahmini_uretim || ''}"></div>` : ''}
      ${sonraki === 'Üretim Bitti' ? `<div class="field"><label>Tahmini yükleme</label><input class="input" type="date" id="as-ty" value="${c.tahmini_yukleme || ''}"></div>` : ''}`,
    foot: `<button class="btn" data-close>Vazgeç</button><button class="btn green" id="as-ok">${teslim ? 'Teslim al' : 'Kaydet'}</button>`,
    onMount: (m) => {
      $('#as-ok', m.el).onclick = async (e) => {
        const v = (s) => ($(s, m.el) ? $(s, m.el).value.trim() || null : undefined);
        const patch = { durum: sonraki, [ASAMA_TARIH[sonraki]]: v('#as-t') || today() };
        atlanan.forEach((x) => { if (!c[ASAMA_TARIH[x]]) patch[ASAMA_TARIH[x]] = patch[ASAMA_TARIH[sonraki]]; });
        if (teslim && dvz) { const k = parseNum($('#as-k', m.el).value); if (!(k > 0)) return toast('Kur girin', 'err'); patch.kur = k; kurHatirla(c.para_birimi, k); }
        [['#as-kon', 'konteyner_no'], ['#as-tak', 'takip_no'], ['#as-tv', 'tahmini_varis'], ['#as-tu', 'tahmini_uretim'], ['#as-ty', 'tahmini_yukleme']].forEach(([s, k]) => { const x = v(s); if (x !== undefined) patch[k] = x; });
        try {
          await busy(e.currentTarget, () => api.update('cin_siparisler', `id=eq.${c.id}`, patch));
          m.close(); cache.dirty('urunler'); toast(teslim ? 'Teslim alındı, ürünler depo stoğuna girdi' : `${ASAMA_KISA[sonraki]} olarak işaretlendi`, 'ok'); render();
        } catch (err) { fail(err); }
      };
    }
  });
}

/* Asama tarihlerini duzelt (gercek + tahmini) */
function asamaTarihleri(c, a) {
  const i = CIN_ASAMA.indexOf(a), cur = CIN_ASAMA.indexOf(c.durum);
  const gk = ASAMA_TARIH[a], tk = ASAMA_TAHMIN[a];
  modal({
    title: ASAMA_KISA[a],
    body: `${i <= cur ? `<div class="field"><label>Gerçekleşen tarih</label><input class="input" type="date" id="at-g" value="${c[gk] || ''}"></div>` : '<p class="small muted" style="margin-top:0">Bu aşamaya henüz gelinmedi.</p>'}
      ${tk ? `<div class="field"><label>Tahmini tarih</label><input class="input" type="date" id="at-t" value="${c[tk] || ''}"><div class="hint">Ödeme vadeleri, aşama gerçekleşene kadar bu tarihe göre hesaplanır.</div></div>` : ''}
      ${i < cur && a !== 'Sipariş Verildi' && c.durum !== 'Teslim Alındı' ? `<button class="btn sm" id="at-don" style="margin-top:4px">↩ Siparişi bu aşamaya geri döndür</button><div class="hint">Sonraki aşamaların işaretleri ve tarihleri silinir.</div>` : ''}`,
    foot: `<button class="btn" data-close>Vazgeç</button><button class="btn primary" id="at-ok">Kaydet</button>`,
    onMount: (m) => {
      $('#at-ok', m.el).onclick = async (e) => {
        const patch = {};
        if ($('#at-g', m.el)) { const g = $('#at-g', m.el).value; if (gk === 'tarih' && !g) return toast('Sipariş tarihi boş olamaz', 'err'); patch[gk] = g || null; }
        if ($('#at-t', m.el)) patch[tk] = $('#at-t', m.el).value || null;
        try { await busy(e.currentTarget, () => api.update('cin_siparisler', `id=eq.${c.id}`, patch)); m.close(); toast('Kaydedildi', 'ok'); render(); } catch (err) { fail(err); }
      };
      $('#at-don', m.el)?.addEventListener('click', async () => {
        const patch = { durum: a };
        CIN_ASAMA.slice(i + 1).forEach((x) => { if (ASAMA_TARIH[x] !== 'tarih') patch[ASAMA_TARIH[x]] = null; });
        try { await api.update('cin_siparisler', `id=eq.${c.id}`, patch); m.close(); cache.dirty('urunler'); toast('Aşama geri alındı', 'ok'); render(); } catch (err) { fail(err); }
      });
    }
  });
}

/* ---------- Odeme takvimi ---------- */
async function viewOdemeTakvimi() {
  topbar('Ödemeler', { back: !wideScr(), actions: `<button class="tb-btn" id="od-dokum">${icon('download')}Döküm</button>` });
  const ui = state.ui.odeme ||= { f: 'Tümü', odenen: false, q: '' };
  const gecBas = addDays(today(), -550);
  const [plan, nakit, kasa, gPlan, gNakit] = await Promise.all([
    api.get('v_odeme_takvimi', ui.odenen ? 'select=*&odendi=is.true&order=odeme_tarihi.desc&limit=500' : 'select=*&odendi=is.false&order=vade.asc.nullslast,id.asc&limit=5000'),
    api.get('v_nakit_girisleri', ui.odenen ? `select=*&durum=neq.Bekliyor&order=vade.desc&limit=500` : `select=*&durum=eq.Bekliyor&order=vade.asc&limit=5000`).catch(() => []),
    api.get('kasa', 'select=*&order=sira.asc,id.asc').catch(() => []),
    ui.odenen ? [] : api.get('v_odeme_takvimi', `select=*&odendi=is.true&odeme_tarihi=gte.${gecBas}&order=odeme_tarihi.desc&limit=5000`).catch(() => []),
    ui.odenen ? [] : api.get('v_nakit_girisleri', `select=*&durum=eq.${encodeURIComponent('Tahsil edildi')}&order=vade.desc&limit=5000`).catch(() => [])
  ]);
  const kasaTop = kasa.reduce((a, k) => a + kasaTL(k), 0);
  // gecmis: gerceklesme tarihi (_gt) = odeme / tahsil (yatti) tarihi
  const gecmis = [...gPlan.map((p) => ({ ...p, _gt: p.odeme_tarihi || p.vade })), ...gNakit.map((n) => ({ ...nakitKalem(n), _gt: n.tahsil_tarihi || n.yatti_tarihi || n.vade }))].filter((p) => p._gt && p._gt >= gecBas);
  const data = [...plan, ...nakit.map(nakitKalem)].sort((x, y) => String(x.vade || '9999').localeCompare(String(y.vade || '9999')));
  const bugun = today(), hafta = addDays(bugun, 7), ay = addDays(bugun, 30);
  const acik = ui.odenen ? [] : data;
  const top = (arr) => arr.reduce((a, p) => a + tlTahmin(p), 0);
  const od30 = acik.filter((p) => p.yon === 'Ödeme' && p.vade && p.vade <= ay), th30 = acik.filter((p) => p.yon === 'Tahsilat' && p.vade && p.vade <= ay);
  const gec = acik.filter((p) => p.vade && p.vade < bugun);
  const FILT = { 'Tümü': () => true, 'Ödenecekler': (p) => p.yon === 'Ödeme', 'Gelecekler': (p) => p.yon === 'Tahsilat', 'Çek & senet': (p) => p._n && p.tur !== 'Platform', 'Platform': (p) => p._n && p.tur === 'Platform', 'Müşteri taksitleri': (p) => p.kategori === 'Müşteri', 'Verilen çekler': (p) => p.kategori === 'Verilen çek', 'Fabrika': (p) => p.kategori === 'Fabrika', 'Vergiler': (p) => ['Gümrük vergisi', 'İthalat KDV'].includes(p.kategori), 'Diğer ödemeler': (p) => !p._n && p.yon === 'Ödeme' && !['Fabrika', 'Gümrük vergisi', 'İthalat KDV', 'Verilen çek'].includes(p.kategori) };
  if (!FILT[ui.f]) ui.f = 'Tümü';
  const cekler = nakit.filter((n) => n.durum === 'Bekliyor' && n.tur !== 'Platform'), plats = nakit.filter((n) => n.durum === 'Bekliyor' && n.tur === 'Platform');
  $('#view').innerHTML = `${odemeTabs('odeme')}<div class="quick" style="grid-template-columns:repeat(3,1fr)">
      <button class="q-orange" id="yo">${icon('plus')}Ödenecek</button>
      <button class="q-blue" id="n-cek">${icon('plus')}Alınan çek</button>
      <button class="q-purple" id="n-pl">${icon('plus')}Platform</button></div>
    ${ui.odenen ? '' : `${gunlukNakit(acik, kasaTop)}
    ${kasaKart(kasa)}
    <div class="tiny" style="margin:-4px 4px 12px">Portföyde <b>${cekler.length}</b> çek / senet (${fmtTL(top(cekler.map(nakitKalem)))}) · platformlardan beklenen <b>${fmtTL(top(plats.map(nakitKalem)))}</b></div>

    ${nakitAkisi(acik, kasaTop)}`}
    <div class="toolbar"><div class="search">${icon('search')}<input id="q" placeholder="Cari, fabrika, çek no, platform, açıklama ara…" value="${esc(ui.q)}"></div></div>
    <div class="chips" id="c1">${Object.keys(FILT).map((d) => `<button class="chip ${ui.f === d ? 'on' : ''}" data-f="${d}">${d}</button>`).join('')}<span style="width:8px"></span><button class="chip ${ui.odenen ? 'on' : ''}" id="c-od">${ui.odenen ? '✓ Kapananlar' : 'Ödenmiş / tahsil edilmişleri göster'}</button></div>
    <div id="lst"></div>`;
  const GUN = ['Pazar', 'Pazartesi', 'Salı', 'Çarşamba', 'Perşembe', 'Cuma', 'Cumartesi'];
  const gunAd = (d) => `${fmtD(d)} ${GUN[new Date(d + 'T12:00:00').getDay()]}${d === bugun ? ' · bugün' : ''}`;
  // takvimde secili gunun kalemleri (bugun secilince vadesi gecmisler de); "tarihsiz" = tarihi belli olmayanlar
  const gunGoster = (d, kaydir) => {
    const el = $('#gn-gun'); if (!el) return;
    d = d || ui.gnSec || bugun;
    const f = d < bugun && d !== 'tarihsiz' ? [] : data.filter(FILT[ui.f]).filter((p) => (d === 'tarihsiz' ? !p.vade : d === bugun ? p.vade && p.vade <= bugun : p.vade === d));
    const gf = d === 'tarihsiz' ? [] : gecmis.filter(FILT[ui.f]).filter((p) => p._gt === d);
    const gGel = top(gf.filter((p) => p.yon === 'Tahsilat')), gGit = top(gf.filter((p) => p.yon === 'Ödeme'));
    const tarihsiz = data.filter(FILT[ui.f]).filter((p) => !p.vade).length;
    const gel = top(f.filter((p) => p.yon === 'Tahsilat')), git = top(f.filter((p) => p.yon === 'Ödeme'));
    el.innerHTML = `<div class="section-title" style="margin-top:14px">${d === 'tarihsiz' ? 'Tarihi belli olmayan kalemler' : gunAd(d)}${d === bugun && f.some((p) => p.vade < bugun) ? ' · gecikmişler dahil' : ''} <span class="tiny" style="text-transform:none;letter-spacing:0">${d < bugun && d !== 'tarihsiz' ? gf.length : f.length} kalem${gel ? ` · <span style="color:var(--green)">+${fmtTL(gel)}</span>` : ''}${git ? ` · <span style="color:var(--orange)">−${fmtTL(git)}</span>` : ''}${ui.f !== 'Tümü' ? ` · süzgeç: ${esc(ui.f)}` : ''}</span></div>
      ${d >= bugun || d === 'tarihsiz' ? `<div class="list" style="margin-bottom:6px">${f.length ? f.map((p) => (p._n ? nakitRow(p) : planRow(p, { baslik: true }))).join('') : `<div class="empty">Bu gün için ${d === bugun ? 'açık ' : ''}kalem yok</div>`}</div>` : ''}
      ${gf.length || d < bugun ? `<div class="tiny" style="margin:10px 4px 6px;font-weight:700;text-transform:uppercase;letter-spacing:.04em">✓ ${d < bugun ? 'O gün' : 'Bugün'} gerçekleşen (ödenen / tahsil edilen) · ${gf.length} kalem${gGel ? ` · <span style="color:var(--green)">+${fmtTL(gGel)}</span>` : ''}${gGit ? ` · <span style="color:var(--orange)">−${fmtTL(gGit)}</span>` : ''}</div>
        <div class="list gn-gerc" style="margin-bottom:6px">${gf.length ? gf.map((p) => (p._n ? nakitRow(p) : planRow(p, { baslik: true }))).join('') : '<div class="empty">Bu gün ödenen ya da tahsil edilen kalem yok</div>'}</div>` : ''}
      ${tarihsiz && d !== 'tarihsiz' ? `<button class="btn sm ghost" id="gn-tsiz">Tarihi belli olmayan ${tarihsiz} kalemi göster</button>` : ''}`;
    bindPlanRows(el, [...f, ...gf].filter((p) => !p._n), null);
    bindNakitRows(el, [...f, ...gf].filter((p) => p._n));
    $('#gn-tsiz', el)?.addEventListener('click', () => { ui.gnSec = 'tarihsiz'; $$('.gn-g.sec').forEach((x) => x.classList.remove('sec')); gunGoster('tarihsiz', true); });
    if (kaydir) requestAnimationFrame(() => {
      const r = el.getBoundingClientRect(), ust = ($('#topbar')?.offsetHeight || 56) + 8, alt = innerHeight - (wideScr() ? 12 : 76);
      if (r.top >= ust && r.bottom <= alt) return; // zaten gorunuyor
      const fark = r.height <= alt - ust ? r.bottom - alt : r.top - ust; // kisa liste: alt kenari ekrana sigdir; uzun liste: basi ustte
      window.scrollBy({ top: fark, behavior: 'smooth' });
    });
  };
  const draw = () => {
    const q = norm(ui.q);
    if (!ui.odenen && !q && $('#gn-gun')) { $('#lst').innerHTML = ''; $('#gn-gun').hidden = false; gunGoster(); return; }
    if ($('#gn-gun')) $('#gn-gun').hidden = !!q; // aramada: arama sonuclari gosterilir, gun listesi gizlenir
    const f = data.filter(FILT[ui.f]).filter((p) => !q || norm([p.aciklama, p.kategori, p.cari_unvan, p.fabrika_ad, p.kesideci, p.kaynak, p.belge_no, p.cin_no ? `${cinNo(p.cin_no, p.cin_kod)} CN-${p.cin_no}` : '', p.fis_no].filter(Boolean).join(' ')).includes(q));
    if (!f.length) { $('#lst').innerHTML = '<div class="list"><div class="empty">Kayıt yok</div></div>'; return; }
    const tarihler = [...new Set(f.filter((p) => p.vade && p.vade >= bugun).map((p) => p.vade))].sort();
    const gruplar = ui.odenen ? [['Ödenmiş / tahsil edilmiş', f]] : [
      ['Gecikmiş', f.filter((p) => p.vade && p.vade < bugun)],
      ...tarihler.map((d) => [gunAd(d), f.filter((p) => p.vade === d)]),
      ['Tarihi belli değil', f.filter((p) => !p.vade)]
    ];
    $('#lst').innerHTML = gruplar.filter(([, a]) => a.length).map(([t, a]) => `<div class="section-title" data-sd="${a[0]?.vade && a[0].vade >= bugun ? a[0].vade : ''}">${t} <span class="tiny" style="text-transform:none;letter-spacing:0">${a.length} kalem${ui.odenen ? '' : ` · ödeme ${fmtTL(top(a.filter((p) => p.yon === 'Ödeme')))} · gelecek ${fmtTL(top(a.filter((p) => p.yon === 'Tahsilat')))}`}</span></div>
      <div class="list">${a.map((p) => (p._n ? nakitRow(p) : planRow(p, { baslik: true }))).join('')}</div>`).join('');
    bindPlanRows($('#lst'), f.filter((p) => !p._n), null);
    bindNakitRows($('#lst'), f.filter((p) => p._n));
  };
  $('#c1').onclick = (e) => {
    const b = e.target.closest('.chip'); if (!b) return;
    if (b.id === 'c-od') { ui.odenen = !ui.odenen; render(); return; }
    ui.f = b.dataset.f; $$('#c1 .chip[data-f]').forEach((c) => c.classList.toggle('on', c === b)); draw();
  };
  $('#q').oninput = (e) => { ui.q = e.target.value; draw(); };
  bindKasa($('#view'), kasa);
  // takvim varken: arama, filtreler ve sonuclar takvimin altina (secili gun listesinin ustune) tasinir; filtreler o listeyi suzer
  const gnGun = $('#gn-gun');
  if (gnGun && !ui.odenen) { const kap = document.createElement('div'); kap.id = 'gn-filtre'; gnGun.before(kap); kap.append($('#view > .toolbar'), $('#c1'), $('#lst')); }
  if (!ui.odenen) gnTakvimCiz(acik, kasaTop, gunGoster, gecmis);
  $('#gn-gor')?.addEventListener('click', (e) => { const b = e.target.closest('[data-gng]'); if (!b) return; yerelYaz('od_gn_gor', b.dataset.gng); $$('#gn-gor .chip').forEach((c) => c.classList.toggle('on', c === b)); $('#gn-takvim').hidden = b.dataset.gng !== 'takvim'; $('#gn-liste').hidden = b.dataset.gng !== 'liste'; });
  $$('#gn-tab tr[data-gd]').forEach((tr) => tr.onclick = () => { ui.gnSec = tr.dataset.gd; gunGoster(ui.gnSec, true); gnTakvimCiz(acik, kasaTop, gunGoster, gecmis); });
  const dokumAc = async () => {
    try {
      if (!ui.odenen) return nakitDokum(acik, kasa);
      // kapananlar gorunumundeyken de acik kalemlerle dokum alinir
      const [p2, n2] = await Promise.all([api.get('v_odeme_takvimi', 'select=*&odendi=is.false&order=vade.asc.nullslast,id.asc&limit=5000'), api.get('v_nakit_girisleri', 'select=*&durum=eq.Bekliyor&order=vade.asc&limit=5000').catch(() => [])]);
      nakitDokum([...p2, ...n2.map(nakitKalem)], kasa);
    } catch (err) { fail(err); }
  };
  $('#od-dokum').onclick = dokumAc;
  $('#gn-ds')?.addEventListener('click', dokumAc);
  $('#yo').onclick = () => planForm(null, { yon: 'Ödeme', masraf: true, genel: true, pb: 'TRY', tetikler: ['Tarih'] });
  $('#n-cek').onclick = () => nakitForm(null, 'Çek');
  $('#n-pl').onclick = () => nakitForm(null, 'Platform');
  draw();
}

/* ---------- Fabrikalar ---------- */
/* ------------------------------------------------------------------ */
/* Ithalat > GTIP / vergi oranlari: urunlerin HS kodu, GV / IGV / KDV / OTV, gozetim, anti-damping, belgeler.  */
/* Stok urunlerinin bilgisi urun kartinda (urunler.gumruk) durur; stokta olmayanlar elle girilir (gtip_kayitlari). */
/* ------------------------------------------------------------------ */
const gtipYaz = (g) => String(g || '').replace(/\s+/g, '');
async function viewGtip() {
  const ui = state.ui.gtip ||= { q: '', f: 'Tümü' };
  topbar('GTİP / vergi oranları', { back: !wideScr(), actions: `<button class="tb-btn" id="gt-yeni">${icon('plus')}Yeni ürün</button>` });
  // sadece ithalat siparislerinde gecen stok urunleri + bilgi amacli elle eklenenler
  const [elle, ithal] = await Promise.all([api.get('gtip_kayitlari', 'select=*&order=urun_adi.asc'), api.get('cin_kalemler', 'select=urun_id,cin_siparisler!inner(durum)&urun_id=not.is.null&cin_siparisler.durum=neq.%C4%B0ptal&limit=10000').catch(() => api.get('cin_kalemler', 'select=urun_id&urun_id=not.is.null&limit=10000'))]);
  const ids = [...new Set(ithal.map((k) => k.urun_id))];
  const urun = ids.length ? await api.get('urunler', `select=id,kod,ad,kategori,gumruk,aktif&id=in.(${ids.join(',')})&order=ad.asc`) : [];
  const sipSay = {}; ithal.forEach((k) => { sipSay[k.urun_id] = (sipSay[k.urun_id] || 0) + 1; });
  const R0 = state.ayarlar?.ithalat || {};
  const satir = [
    ...elle.map((x) => ({ tip: 'elle', id: x.id, ad: x.urun_adi, kod: '', ...x, kategori: x.grup })),
    ...urun.map((u) => ({ tip: 'stok', id: u.id, ad: u.ad, kod: u.kod, kategori: u.kategori, aktif: u.aktif, ...(u.gumruk || {}) }))
  ];
  const yuzde = (v) => (v !== null && v !== undefined && v !== '' ? `%${fmtN(v)}` : '–');
  const FILT = { 'Tümü': () => true, 'İthal ettiklerim': (x) => x.tip === 'stok', 'Bilgi amaçlı': (x) => x.tip === 'elle', 'Gözetimli': (x) => !!x.gozetim, 'Anti-damping': (x) => !!x.antidamping, 'GTİP eksik': (x) => !x.gtip };
  $('#view').innerHTML = `${cinTabs('gtip')}
    <p class="tiny" style="margin:0 4px 10px">Listede sadece <b>ithalat siparişlerinizde geçen ürünler</b> ve bilgi amaçlı eklediğiniz ürünler var. Henüz ithal etmediğiniz bir ürünü <b>Yeni ürün</b> ile adını elle yazarak ekleyin; stoğa bağlamanız gerekmez. İthal ettiğiniz ürünlerde yaptığınız değişiklik ürün kartına da yazılır ve ithalat vergi hesabında kullanılır.</p>
    <div class="toolbar"><div class="search">${icon('search')}<input id="gt-q" placeholder="Ürün adı, GTİP, not ara" value="${esc(ui.q)}"></div></div>
    <div class="chips" id="gt-f">${Object.keys(FILT).map((k) => `<button class="chip ${ui.f === k ? 'on' : ''}" data-f="${k}">${k} · ${satir.filter(FILT[k]).length}</button>`).join('')}</div>
    <div id="gt-l"></div>`;
  state.gtipGruplar = [...new Set(satir.map((x) => (x.kategori || '').trim()).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'tr'));
  const ciz = () => {
    const q = norm(ui.q), qg = gtipYaz(ui.q);
    const ls = satir.filter(FILT[ui.f]).filter((x) => !q || norm([x.ad, x.kod, x.kategori, x.gtip, x.notlar, x.belgeler, x.antidamping, x.mense].filter(Boolean).join(' ')).includes(q) || (qg && gtipYaz(x.gtip).includes(qg)))
      .sort((a, b) => a.ad.localeCompare(b.ad, 'tr'));
    // urun grubuna gore gruplu (stok urunlerinde kategori, bilgi amaclilarda girilen grup)
    const gruplar = new Map(); ls.forEach((x) => { const g = (x.kategori || '').trim() || 'Grupsuz'; if (!gruplar.has(g)) gruplar.set(g, []); gruplar.get(g).push(x); });
    const sirali = [...gruplar.entries()].sort((a, b) => (a[0] === 'Grupsuz') - (b[0] === 'Grupsuz') || a[0].localeCompare(b[0], 'tr'));
    const satirHtml = (x) => `<div class="row" data-gt="${x.tip}:${x.id}">
      <div class="main-col"><div class="t">${esc(x.ad)} ${x.tip === 'stok' ? `<span class="badge b-blue">ithal edildi${x.kod ? ` · ${esc(x.kod)}` : ''}${sipSay[x.id] > 1 ? ` · ${sipSay[x.id]} kalem` : ''}</span>` : '<span class="badge">bilgi amaçlı</span>'}${x.gozetim ? ' <span class="badge b-orange">gözetim</span>' : ''}${x.antidamping ? ' <span class="badge b-red">anti-damping</span>' : ''}</div>
        <div class="st"><span><b>GTİP</b> ${x.gtip ? esc(x.gtip) : '<span class="pos">yok</span>'}</span><span>GV ${yuzde(x.gv)}</span><span>İGV ${yuzde(x.igv)}</span><span>KDV ${yuzde(x.kdv ?? (x.tip === 'stok' ? R0.kdv ?? 20 : null))}</span>${x.otv ? `<span>ÖTV ${yuzde(x.otv)}</span>` : ''}
          ${x.gozetim ? `<span>gözetim ${x.gozetim_usd_kg ? `${fmtN(x.gozetim_usd_kg)} $/${esc(x.gozetim_birim || 'kg')}` : '(tutar yok)'}</span>` : ''}${x.antidamping ? `<span>ADV ${esc(x.antidamping)}</span>` : ''}${x.mense && x.mense !== 'Çin' ? `<span>menşe ${esc(x.mense)}</span>` : ''}</div>
        ${x.belgeler || x.notlar ? `<div class="tiny" style="margin-top:3px">${[x.belgeler && `Belge: ${esc(x.belgeler)}`, x.notlar && esc(x.notlar)].filter(Boolean).join(' · ')}</div>` : ''}</div></div>`;
    // gruplar kapali gelir; dokununca acilir (acik olanlar hatirlanir). Arama yazilinca hepsi acik.
    const acik = ui.acik ||= {};
    $('#gt-l').innerHTML = ls.length ? sirali.map(([g, a]) => `<details class="gt-grup" data-g="${esc(g)}" ${q || acik[g] ? 'open' : ''}><summary><span class="gt-ok">›</span><b>${esc(g)}</b><span class="tiny">${a.length} ürün${a.some((x) => !x.gtip) ? ` · <span class="pos">${a.filter((x) => !x.gtip).length} GTİP eksik</span>` : ''}${a.some((x) => x.gozetim) ? ` · ${a.filter((x) => x.gozetim).length} gözetimli` : ''}</span></summary>
        <div class="list" style="margin:6px 0 0">${a.map(satirHtml).join('')}</div></details>`).join('')
      : `<div class="list"><div class="empty">${satir.length ? 'Aramaya uyan kayıt yok.' : 'Henüz ithalat siparişinde geçen ürün ya da bilgi amaçlı kayıt yok. “Yeni ürün” ile ürün adını, GTİP kodunu ve vergi oranlarını girin.'}</div></div>`;
    $$('#gt-l details.gt-grup').forEach((d) => d.addEventListener('toggle', () => { if (!q) acik[d.dataset.g] = d.open; }));
    $$('#gt-l [data-gt]').forEach((r) => (r.onclick = () => { const [t, id] = r.dataset.gt.split(':'); gtipForm(satir.find((x) => x.tip === t && x.id === +id)); }));
  };
  $('#gt-q').oninput = (e) => { ui.q = e.target.value; ciz(); };
  $('#gt-f').onclick = (e) => { const b = e.target.closest('[data-f]'); if (!b) return; ui.f = b.dataset.f; $$('#gt-f .chip').forEach((c) => c.classList.toggle('on', c === b)); ciz(); };
  $('#gt-yeni').onclick = () => gtipForm(null);
  ciz();
}
function gtipForm(x) {
  const stok = x?.tip === 'stok', R0 = state.ayarlar?.ithalat || {};
  const v = (k) => (x && x[k] !== null && x[k] !== undefined && x[k] !== '' ? fmtN(x[k]) : '');
  modal({
    title: x ? (stok ? `${x.ad} · gümrük bilgileri` : 'GTİP kaydını düzenle') : 'Yeni ürün (bilgi amaçlı)',
    body: `${!x ? '<p class="tiny" style="margin-top:0">Henüz ithal etmediğiniz bir ürünü bilgi amaçlı ekleyin; stoğa bağlanmaz.</p>' : ''}${stok ? `<p class="tiny" style="margin-top:0">İthal ettiğiniz bir stok ürünü; değişiklikler ürün kartına yazılır ve ithalat siparişlerindeki vergi hesabında kullanılır. <a href="#/urun/${x.id}">Ürün kartını aç</a></p>` : ''}
      <div class="grid2"><div class="field"><label>Ürün adı</label><input class="input" id="gf-ad" value="${esc(x?.ad || '')}" ${stok ? 'disabled' : ''} placeholder="Örn. Granit eviye 2 gözlü, elmas segment 40 mm"></div>
        <div class="field"><label>Ürün grubu</label><input class="input" id="gf-grup" list="gf-grl" value="${esc(x?.kategori || '')}" ${stok ? 'disabled title="Stok ürününün grubu ürün kartındaki kategoriden gelir"' : ''} placeholder="Örn. Eviye, Elmas kesici, Pompa"><datalist id="gf-grl">${(state.gtipGruplar || []).map((g) => `<option value="${esc(g)}">`).join('')}</datalist></div></div>
      <div class="grid2"><div class="field"><label>GTİP / HS kodu</label><input class="input" id="gf-gtip" value="${esc(x?.gtip || '')}" placeholder="Örn. 7324.10.00.00.00"></div>
        <div class="field"><label>Menşe ülke</label><input class="input" id="gf-mense" value="${esc(x?.mense ?? 'Çin')}"></div></div>
      <div class="grid3"><div class="field"><label>Gümrük vergisi (GV) %</label><input class="input" id="gf-gv" inputmode="decimal" value="${v('gv')}"></div>
        <div class="field"><label>İlave GV (İGV) %</label><input class="input" id="gf-igv" inputmode="decimal" value="${v('igv')}"></div>
        <div class="field"><label>KDV %</label><input class="input" id="gf-kdv" inputmode="decimal" value="${v('kdv')}" placeholder="${fmtN(R0.kdv ?? 20)}"></div></div>
      <div class="grid2"><div class="field"><label>ÖTV % (varsa)</label><input class="input" id="gf-otv" inputmode="decimal" value="${v('otv')}"></div>
        <div class="field"><label>Anti-damping (varsa)</label><input class="input" id="gf-adv" value="${esc(x?.antidamping || '')}" placeholder="Örn. %25 ya da 1,2 $/kg"></div></div>
      <div class="field"><label>Gözetim</label><div class="seg" id="gf-goz"><button type="button" data-v="1">Gözetim var</button><button type="button" data-v="0">Gözetim yok</button></div></div>
      <div class="grid2" id="gf-gozd"><div class="field"><label>Gözetim tutarı ($)</label><input class="input" id="gf-gusd" inputmode="decimal" value="${v('gozetim_usd_kg')}"></div>
        <div class="field"><label>Birim</label><select class="input" id="gf-gbir">${['kg', 'adet', 'm²', 'ton', 'çift'].map((b) => `<option ${(x?.gozetim_birim || 'kg') === b ? 'selected' : ''}>${b}</option>`).join('')}</select></div></div>
      <div class="field"><label>Gerekli belgeler / izinler</label><input class="input" id="gf-bel" value="${esc(x?.belgeler || '')}" placeholder="Örn. TSE, CE, uygunluk belgesi, ithalat izni"></div>
      <div class="field"><label>Notlar</label><textarea class="input" id="gf-not" rows="3" placeholder="Örn. gümrükçüden alınan bilgi, tarife cetveli notu, son kontrol tarihi">${esc(x?.notlar || '')}</textarea></div>
      ${stok ? '<p class="tiny">Stok ürünlerinde vergi hesabı kg başına gözetim tutarını kullanır.</p>' : ''}`,
    foot: `${x && !stok ? `<button class="btn red" id="gf-sil">${icon('trash')}</button>` : ''}<button class="btn" data-close>Vazgeç</button><button class="btn primary" id="gf-ok">Kaydet</button>`,
    onMount: (m) => {
      let goz = !!x?.gozetim;
      const st = () => { $$('#gf-goz button', m.el).forEach((b) => b.classList.toggle('on', (b.dataset.v === '1') === goz)); $('#gf-gozd', m.el).style.display = goz ? '' : 'none'; };
      $('#gf-goz', m.el).onclick = (e) => { const b = e.target.closest('button'); if (b) { goz = b.dataset.v === '1'; st(); } }; st();
      const n = (id) => { const t = $(id, m.el).value.trim(); if (!t) return null; const z = parseNum(t); return isNaN(z) ? null : z; };
      const tx = (id) => $(id, m.el).value.trim() || null;
      $('#gf-ok', m.el).onclick = (e) => busy(e.currentTarget, async () => {
        const row = { gtip: tx('#gf-gtip'), gv: n('#gf-gv'), igv: n('#gf-igv'), kdv: n('#gf-kdv'), otv: n('#gf-otv'), antidamping: tx('#gf-adv'), gozetim: goz,
          gozetim_usd_kg: goz ? n('#gf-gusd') : null, gozetim_birim: goz ? $('#gf-gbir', m.el).value : null, mense: tx('#gf-mense'), belgeler: tx('#gf-bel'), notlar: tx('#gf-not') };
        if (stok) {
          const [u] = await api.get('urunler', `select=gumruk&id=eq.${x.id}`);
          const yeni = { ...(u?.gumruk || {}), ...row };
          Object.keys(yeni).forEach((k) => { if (yeni[k] === null) delete yeni[k]; });
          await api.update('urunler', `id=eq.${x.id}`, { gumruk: Object.keys(yeni).length ? yeni : null });
          cache.dirty && cache.dirty('urunler');
        } else {
          const ad = $('#gf-ad', m.el).value.trim(); if (!ad) throw new Error('Ürün adını yazın');
          const grup = $('#gf-grup', m.el).value.trim() || null;
          if (x) await api.update('gtip_kayitlari', `id=eq.${x.id}`, { ...row, urun_adi: ad, grup, guncelleme: new Date().toISOString() });
          else await api.insert('gtip_kayitlari', [{ ...row, urun_adi: ad, grup }]);
        }
        m.close(); toast('Kaydedildi', 'ok'); render();
      }).catch(fail);
      $('#gf-sil', m.el)?.addEventListener('click', async () => {
        if (!await confirmBox('Kayıt silinsin mi?', `${esc(x.ad)} GTİP kaydı silinecek.`, 'Sil', true)) return;
        try { await api.del('gtip_kayitlari', `id=eq.${x.id}`); m.close(); toast('Silindi', 'ok'); render(); } catch (err) { fail(err); }
      });
    }
  });
}
async function viewFabrikalar() {
  topbar('Fabrikalar', { back: !wideScr(), actions: `<button class="tb-btn" id="yf">${icon('plus')}Yeni</button>` });
  const data = await api.get('v_fabrikalar', 'select=*&order=ad.asc');
  $('#view').innerHTML = `${cinTabs('fab')}
    <div class="list">${data.length ? data.map((f) => `<div class="row" data-fid="${f.id}">
      <div class="main-col"><div class="t">${esc(f.ad)} ${f.aktif ? '' : '<span class="badge b-red">Pasif</span>'}</div>
        <div class="st">${f.sehir ? `<span>${esc(f.sehir)}</span>` : ''}<span>${f.aktif_siparis} aktif sipariş</span><span>toplam ${fmtPB(f.siparis_toplam, 'USD')}</span></div></div>
      <div class="end"><div class="amt ${num(f.bakiye) > 0.005 ? 'pos' : 'zero'}">${fmtPB(f.bakiye, 'USD')}</div><div class="tiny">kalan borç</div>
        <button class="btn sm ghost f-ed" data-fid="${f.id}">${icon('edit')}</button></div>
    </div>`).join('') : '<div class="empty">Henüz fabrika yok. İthalat siparişi girerken de ekleyebilirsiniz.</div>'}</div>
    <p class="tiny" style="margin:0 4px">Bakiye = verilen siparişlerin toplamı − fabrikaya yapılan ödemeler (iptaller hariç).</p>`;
  $$('[data-fid].row').forEach((el) => el.onclick = (e) => {
    const f = data.find((x) => x.id === +el.dataset.fid);
    if (e.target.closest('.f-ed')) { fabrikaForm(f, null, () => render()); return; }
    state.ui.cin = { f: 'Tümü', q: '', fab: { id: f.id, ad: f.ad } }; go('#/cin');
  });
  $('#yf').onclick = () => fabrikaForm(null, null, () => render());
}
function fabrikaForm(f = null, preset = null, onSaved = null) {
  const v = f || preset || {};
  modal({
    title: f ? 'Fabrikayı düzenle' : 'Yeni fabrika',
    body: `<div class="field"><label>Fabrika adı</label><input class="input" id="fb-ad" value="${esc(v.ad || '')}"></div>
      <div class="grid2"><div class="field"><label>Şehir</label><input class="input" id="fb-se" value="${esc(v.sehir || '')}" placeholder="Örn. Foshan"></div>
        <div class="field"><label>İletişim</label><input class="input" id="fb-il" value="${esc(v.iletisim || '')}" placeholder="Kişi, WeChat, e-posta"></div></div>
      <div class="field"><label>Not</label><input class="input" id="fb-no" value="${esc(v.notlar || '')}"></div>
      ${f ? `<label class="check"><input type="checkbox" id="fb-ak" ${f.aktif ? 'checked' : ''}> Aktif</label>` : ''}`,
    foot: `<button class="btn" data-close>Vazgeç</button><button class="btn primary" id="fb-ok">Kaydet</button>`,
    onMount: (m) => {
      $('#fb-ok', m.el).onclick = async (e) => {
        const row = { ad: $('#fb-ad', m.el).value.trim(), sehir: $('#fb-se', m.el).value.trim() || null, iletisim: $('#fb-il', m.el).value.trim() || null, notlar: $('#fb-no', m.el).value.trim() || null };
        if (!row.ad) return toast('Fabrika adı girin', 'err');
        if (f) row.aktif = $('#fb-ak', m.el).checked;
        try {
          const [r] = await busy(e.currentTarget, () => (f ? api.update('fabrikalar', `id=eq.${f.id}`, row) : api.insert('fabrikalar', [row])));
          m.close(); toast('Kaydedildi', 'ok'); onSaved && onSaved(r);
        } catch (err) { fail(err); }
      };
    }
  });
}

/* ---------- Fiyat listeleri ----------
   Her liste: ad + odeme secenekleri (Pesin, KK tek cekim, KK 3/5 taksit, Cek ...). Secenekler listeye gore duzenlenebilir.
   Kalem: urun + her secenek icin fiyat (fiyatlar = { secenek_k: fiyat }). Fiyat hucresi degisince aninda kaydedilir. */
const FL_SECENEK = [{ k: 'pesin', ad: 'Peşin' }, { k: 'kk1', ad: 'Kredi kartı tek çekim' }, { k: 'kk3', ad: 'Kredi kartı 3 taksit' }, { k: 'kk5', ad: 'Kredi kartı 5 taksit' }, { k: 'cek', ad: 'Çek' }];
const flSec = (l) => (Array.isArray(l?.secenekler) && l.secenekler.length ? l.secenekler : FL_SECENEK);
const flFmt = (v) => (v === null || v === undefined || v === '' ? '' : num(v).toLocaleString('tr-TR', { minimumFractionDigits: 2, maximumFractionDigits: 2 }));

async function viewFiyatListeleri() {
  topbar('Fiyat listeleri', { back: !wideScr(), actions: `<button class="tb-btn" id="fl-yeni">${icon('plus')}Yeni liste</button>` });
  const [listeler, kal] = await Promise.all([
    api.get('fiyat_listeleri', 'select=*&order=sira.asc,ad.asc'),
    api.get('fiyat_listesi_kalemleri', 'select=liste_id&limit=100000')
  ]);
  const say = {}; kal.forEach((k) => { say[k.liste_id] = (say[k.liste_id] || 0) + 1; });
  $('#view').innerHTML = `<div class="list">${listeler.length ? listeler.map((l) => `<div class="row" data-go="#/fiyat-listesi/${l.id}">
      <div class="main-col"><div class="t">${esc(l.ad)}</div>
        <div class="st"><span>${say[l.id] || 0} ürün</span><span>${flSec(l).map((s) => esc(s.ad)).join(' · ')}</span>${l.aciklama ? `<span>${esc(l.aciklama)}</span>` : ''}</div></div>
      <div class="end"><div class="tiny">${PB_AD[l.para_birimi] || l.para_birimi} · ${l.kdv_dahil ? 'KDV dahil' : '+KDV'}</div><div class="tiny">güncelleme ${fmtD(l.guncelleme)}</div></div>
    </div>`).join('') : '<div class="empty">Henüz fiyat listesi yok. “Yeni liste” ile başlayın; ürünleri ekleyip her ödeme şekli için ayrı fiyat girebilirsiniz.</div>'}</div>`;
  bindRows();
  $('#fl-yeni').onclick = () => flForm(null, (r) => go(`#/fiyat-listesi/${r.id}`));
}

function flForm(l, onSaved) {
  let sec = flSec(l).map((s) => ({ ...s }));
  modal({
    title: l ? 'Listeyi düzenle' : 'Yeni fiyat listesi',
    body: `<div class="field"><label>Liste adı</label><input class="input" id="fl-ad" value="${esc(l?.ad || '')}" placeholder="Örn. Bayi listesi Kasım 2026"></div>
      <div class="field"><label>Açıklama (isteğe bağlı)</label><input class="input" id="fl-ac" value="${esc(l?.aciklama || '')}"></div>
      <div class="grid2"><div class="field"><label>Para birimi</label><select class="input" id="fl-pb">${Object.keys(PB).map((p) => `<option value="${p}" ${(l?.para_birimi || 'TRY') === p ? 'selected' : ''}>${PB_AD[p]}</option>`).join('')}</select></div>
        <div class="field"><label>Fiyatlar</label><select class="input" id="fl-kdv"><option value="0" ${l?.kdv_dahil === true ? '' : 'selected'}>+KDV (KDV hariç)</option><option value="1" ${l?.kdv_dahil === true ? 'selected' : ''}>KDV dahil</option></select></div></div>
      <div class="field"><label>Ödeme seçenekleri (her biri listede ayrı fiyat kolonu olur)</label><div id="fl-sec"></div>
        <button class="btn sm" id="fl-sec-ek" type="button" style="margin-top:6px">${icon('plus')}Seçenek ekle</button></div>`,
    foot: `${l && isAdmin() ? `<button class="btn red" id="fl-sil" style="margin-right:auto">${icon('trash')}Sil</button>` : ''}<button class="btn" data-close>Vazgeç</button><button class="btn primary" id="fl-ok">Kaydet</button>`,
    onMount: (m) => {
      const ciz = () => {
        $('#fl-sec', m.el).innerHTML = sec.map((s, i) => `<div style="display:flex;gap:6px;margin-bottom:6px" data-i="${i}">
          <input class="input fl-sa" value="${esc(s.ad)}" placeholder="Seçenek adı">
          <button class="icon-btn fl-up" type="button" title="Yukarı" ${i ? '' : 'disabled'}>↑</button>
          <button class="icon-btn fl-sd" type="button" title="Kaldır">${icon('trash')}</button></div>`).join('');
        $$('#fl-sec [data-i]', m.el).forEach((row) => {
          const i = +row.dataset.i;
          $('.fl-sa', row).oninput = (e) => { sec[i].ad = e.target.value; };
          $('.fl-up', row).onclick = () => { if (i) { [sec[i - 1], sec[i]] = [sec[i], sec[i - 1]]; ciz(); } };
          $('.fl-sd', row).onclick = () => { if (sec.length === 1) return toast('En az bir seçenek kalmalı', 'err'); sec.splice(i, 1); ciz(); };
        });
      };
      ciz();
      $('#fl-sec-ek', m.el).onclick = () => { sec.push({ k: 's' + Date.now().toString(36), ad: '' }); ciz(); $$('.fl-sa', m.el).at(-1)?.focus(); };
      $('#fl-ok', m.el).onclick = async (e) => {
        const btn = e.currentTarget; // confirmBox beklendikten sonra e.currentTarget null olur
        const row = { ad: $('#fl-ad', m.el).value.trim(), aciklama: $('#fl-ac', m.el).value.trim() || null, para_birimi: $('#fl-pb', m.el).value,
          kdv_dahil: $('#fl-kdv', m.el).value === '1', secenekler: sec.map((s) => ({ k: s.k, ad: s.ad.trim() })).filter((s) => s.ad), guncelleme: new Date().toISOString() };
        if (!row.ad) return toast('Liste adı girin', 'err');
        if (!row.secenekler.length) return toast('En az bir ödeme seçeneği girin', 'err');
        const silinen = l ? flSec(l).filter((s) => !row.secenekler.some((x) => x.k === s.k)) : [];
        if (silinen.length && !(await confirmBox('Seçenek kaldırılsın mı?', `${silinen.map((s) => `<b>${esc(s.ad)}</b>`).join(', ')} kolonundaki fiyatlar artık listede görünmeyecek.`, 'Kaldır', true))) return;
        try {
          const [r] = await busy(btn, () => (l ? api.update('fiyat_listeleri', `id=eq.${l.id}`, row) : api.insert('fiyat_listeleri', [row])));
          m.close(); toast('Kaydedildi', 'ok'); onSaved && onSaved(r);
        } catch (err) { fail(err); }
      };
      $('#fl-sil', m.el)?.addEventListener('click', async () => {
        if (!(await confirmBox('Liste silinsin mi?', `<b>${esc(l.ad)}</b> ve içindeki tüm fiyatlar silinecek. Ürün kartları etkilenmez.`, 'Sil', true))) return;
        try { await api.del('fiyat_listeleri', `id=eq.${l.id}`); m.close(); toast('Liste silindi', 'ok'); go('#/fiyat-listeleri', true); } catch (err) { fail(err); }
      });
    }
  });
}

async function viewFiyatListesi(id) {
  const [[l], kal, urunler] = await Promise.all([
    api.get('fiyat_listeleri', `select=*&id=eq.${id}`),
    api.get('fiyat_listesi_kalemleri', `select=*&liste_id=eq.${id}&order=sira.asc,id.asc&limit=10000`),
    cache.urunler()
  ]);
  if (!l) { topbar('Fiyat listesi', { back: true }); $('#view').innerHTML = '<div class="card empty">Liste bulunamadı.</div>'; return; }
  topbar(l.ad, { back: true, actions: `<button class="tb-btn" id="fl-gon" title="Gönder / çıktı">${icon('print')}<span class="tb-l">Gönder</span></button><button class="tb-btn" id="fl-top" title="Toplu fiyat">${icon('calc')}<span class="tb-l">Toplu</span></button><button class="tb-btn" id="fl-ed" title="Düzenle">${icon('edit')}<span class="tb-l">Düzenle</span></button>` });
  const sec = flSec(l), pb = l.para_birimi || 'TRY';
  const flP = (v) => (v === null || v === undefined || v === '' ? '' : `${flFmt(v)} ${PB[pb] || pb}`);
  const U = Object.fromEntries(urunler.map((u) => [u.id, u]));
  // maliyet (son alis fiyati, TL); dovizli listede guncel kurla karsiligi da yazilir
  const flMal = (u) => { if (u.son_alis_fiyati === null || u.son_alis_fiyati === undefined) return ''; const k = pb !== 'TRY' ? guncelKur(pb) : 0;
    return `maliyet <b>${fmtTL(u.son_alis_fiyati)}</b>${k ? ` (≈ ${fmtPB(num(u.son_alis_fiyati) / k, pb)})` : ''}`; };
  const ui = (state.ui.fl ||= {}); ui.q ||= '';
  const dokun = () => api.update('fiyat_listeleri', `id=eq.${l.id}`, { guncelleme: new Date().toISOString() }).catch(() => {});
  $('#view').innerHTML = `
    <div class="card" style="padding:12px">
      <div class="small muted" style="margin-bottom:8px">${PB_AD[pb]} · ${l.kdv_dahil ? 'KDV dahil fiyatlar' : 'Fiyatlara KDV eklenir (+KDV)'}${l.aciklama ? ` · ${esc(l.aciklama)}` : ''}. Fiyatı yazıp başka hücreye geçince kaydedilir.</div>
      <div class="grid2"><div class="field" style="margin:0"><div class="picker"><input class="input" id="fl-ekle" placeholder="Listeye ürün ekle… (ad veya kod)" autocomplete="off"></div></div>
        <div class="field" style="margin:0"><input class="input" id="fl-q" placeholder="Listede ara…" value="${esc(ui.q)}"></div></div>
    </div>
    <div class="card" style="padding:0;overflow:hidden"><div class="table-wrap"><table class="tbl stack fl-tbl"><thead><tr><th>Ürün</th>${sec.map((s) => `<th class="r">${esc(s.ad)} <span style="text-transform:none">(${PB[pb] || pb})</span></th>`).join('')}<th></th></tr></thead><tbody id="fl-body"></tbody></table></div></div>
    <p class="tiny" style="margin:0 4px"><span id="fl-say"></span> ürün. Ürünün kart fiyatı ve maliyeti (son alış fiyatı) ürün adının altında gösterilir.</p>`;
  const satir = (k) => { const u = U[k.urun_id] || {}; const f = k.fiyatlar || {}; return `<tr data-k="${k.id}">
      <td class="w"><b>${esc(u.ad || 'Silinmiş ürün')}</b><div class="tiny">${esc(u.kod || '')}${u.satis_fiyati ? ` · kart fiyatı ${fmtTL(u.satis_fiyati)}` : ''}${flMal(u) ? ` · ${flMal(u)}` : ''}</div></td>
      ${sec.map((s) => `<td class="r" data-l="${esc(s.ad)}"><input class="input fl-f" data-s="${s.k}" inputmode="decimal" style="width:120px;padding:6px 8px;text-align:right" value="${flP(f[s.k])}" placeholder="${PB[pb]}"></td>`).join('')}
      <td class="r"><button class="icon-btn fl-del" title="Listeden çıkar">${icon('trash')}</button></td></tr>`; };
  const ciz = () => {
    const q = norm(ui.q);
    const gor = kal.filter((k) => !q || norm(`${U[k.urun_id]?.ad} ${U[k.urun_id]?.kod}`).includes(q));
    $('#fl-say').textContent = q ? `${gor.length} / ${kal.length}` : kal.length;
    $('#fl-body').innerHTML = gor.length ? gor.map(satir).join('') : `<tr><td colspan="${sec.length + 2}" class="empty">${kal.length ? 'Aramaya uyan ürün yok.' : 'Listede ürün yok. Yukarıdan ürün ekleyin.'}</td></tr>`;
    $$('#fl-body tr[data-k]').forEach((tr) => {
      const k = kal.find((x) => x.id === +tr.dataset.k);
      $$('.fl-f', tr).forEach((inp) => {
        inp.onfocus = () => inp.select();
        inp.onkeydown = (e) => { if (e.key === 'Enter') { e.preventDefault(); const all = $$('#fl-body .fl-f'); all[all.indexOf(inp) + 1]?.focus(); } };
        inp.onchange = async () => {
          const s = inp.dataset.s, raw = inp.value.trim(), v = raw === '' ? null : parseNum(raw);
          if (raw !== '' && (isNaN(v) || v < 0)) { toast('Geçerli bir fiyat girin', 'err'); inp.value = flP(k.fiyatlar?.[s]); return; }
          const yeni = { ...(k.fiyatlar || {}) }; if (v === null) delete yeni[s]; else yeni[s] = Math.round(v * 100) / 100;
          try { await api.update('fiyat_listesi_kalemleri', `id=eq.${k.id}`, { fiyatlar: yeni }); k.fiyatlar = yeni; inp.value = flP(yeni[s]); inp.style.borderColor = 'var(--green)'; setTimeout(() => { inp.style.borderColor = ''; }, 900); dokun(); }
          catch (err) { inp.value = flP(k.fiyatlar?.[s]); fail(err); }
        };
      });
      $('.fl-del', tr).onclick = async () => {
        try { await api.del('fiyat_listesi_kalemleri', `id=eq.${k.id}`); kal.splice(kal.indexOf(k), 1); ciz(); dokun(); toast(`${U[k.urun_id]?.ad || 'Ürün'} listeden çıkarıldı`, 'ok'); } catch (err) { fail(err); }
      };
    });
  };
  ciz();
  $('#fl-q').oninput = (e) => { ui.q = e.target.value; ciz(); };
  picker($('#fl-ekle'), {
    items: () => urunler.filter((u) => u.aktif && !kal.some((k) => k.urun_id === u.id)),
    label: (u) => u.ad, sub: (u) => `${esc(u.kod)}${flMal(u) ? ` · ${flMal(u)}` : ''}${u.satis_fiyati ? ` · kart fiyatı ${fmtTL(u.satis_fiyati)}` : ''}`,
    onPick: async (u) => {
      $('#fl-ekle').value = '';
      try {
        const [r] = await api.insert('fiyat_listesi_kalemleri', [{ liste_id: l.id, urun_id: u.id, fiyatlar: {}, sira: kal.length ? Math.max(...kal.map((k) => k.sira || 0)) + 1 : 0 }]);
        kal.push(r); ui.q = ''; $('#fl-q').value = ''; ciz(); dokun();
        setTimeout(() => $(`#fl-body tr[data-k="${r.id}"] .fl-f`)?.focus(), 30);
      } catch (err) { fail(err); }
    }
  });
  $('#fl-ed').onclick = () => flForm(l, () => render());
  $('#fl-top').onclick = () => flToplu(l, kal, U, () => render());
  $('#fl-gon').onclick = () => flGonder(l);
}

/* Fiyat listesi ciktisi / gonderme: kolon secimi, istege bagli "Sayin <cari>", not; gorselPaylas ile Yazdir / PDF / Gorsel / Paylas */
async function flGonder(l, cari0 = null) {
  const [kal, urunler, cariler] = await Promise.all([
    api.get('fiyat_listesi_kalemleri', `select=*&liste_id=eq.${l.id}&order=sira.asc,id.asc&limit=10000`),
    cache.urunler(), cache.cariler()
  ]);
  const U = Object.fromEntries(urunler.map((u) => [u.id, u]));
  const sec = flSec(l);
  let cari = cari0;
  let son = {}; try { son = JSON.parse(localStorage.getItem('ssc_flg') || '{}'); } catch { son = {}; }
  modal({
    title: 'Fiyat listesi gönder',
    body: `<div class="field"><label>Müşteri (isteğe bağlı, çıktıda “Sayın …” olarak yazılır)</label><div class="picker"><input class="input" id="fg-cari" placeholder="Cari ara… (boş bırakılabilir)" value="${esc(cari?.unvan || '')}" autocomplete="off"></div></div>
      <div class="field"><label>Çıktıda görünecek ödeme seçenekleri</label>${sec.map((s) => `<label class="check" style="margin:0 0 4px"><input type="checkbox" class="fg-s" value="${s.k}" ${son.gizli?.includes(s.k) ? '' : 'checked'}> ${esc(s.ad)}</label>`).join('')}</div>
      <label class="check" style="margin:0 0 4px"><input type="checkbox" id="fg-kod" ${son.kod ? 'checked' : ''}> Ürün kodlarını göster</label>
      <label class="check" style="margin:0 0 8px"><input type="checkbox" id="fg-bos" ${son.bos === false ? '' : 'checked'}> Seçili kolonlarda hiç fiyatı olmayan ürünleri çıkar</label>
      <div class="field"><label>Not (isteğe bağlı, listenin altına yazılır)</label><textarea class="input" id="fg-not" placeholder="Örn. Fiyatlar 30.11.2026’ya kadar geçerlidir.">${esc(son.not || '')}</textarea></div>`,
    foot: `<button class="btn" data-close>Vazgeç</button><button class="btn primary" id="fg-ok">${icon('print')}Listeyi hazırla</button>`,
    onMount: (m) => {
      const E = (q) => $(q, m.el);
      picker(E('#fg-cari'), { items: () => cariler.filter((c) => c.aktif !== false), label: (c) => c.unvan, sub: (c) => esc([c.kod, c.sehir].filter(Boolean).join(' · ')), onPick: (c) => { cari = c; E('#fg-cari').value = c.unvan; } });
      E('#fg-cari').oninput = () => { if (!E('#fg-cari').value.trim()) cari = null; };
      E('#fg-ok').onclick = () => {
        const secili = $$('.fg-s', m.el).filter((i) => i.checked).map((i) => i.value);
        if (!secili.length) return toast('En az bir ödeme seçeneği seçin', 'err');
        const kod = E('#fg-kod').checked, bos = E('#fg-bos').checked, not = E('#fg-not').value.trim();
        if (cari && E('#fg-cari').value.trim() !== cari.unvan) cari = null;
        try { localStorage.setItem('ssc_flg', JSON.stringify({ gizli: sec.filter((s) => !secili.includes(s.k)).map((s) => s.k), kod, bos, not })); } catch { /* */ }
        const kol = sec.filter((s) => secili.includes(s.k));
        const rows = kal.map((k) => ({ u: U[k.urun_id], f: k.fiyatlar || {} })).filter((r) => r.u && (!bos || kol.some((s) => r.f[s.k] !== undefined && r.f[s.k] !== null)));
        if (!rows.length) return toast('Seçili kolonlarda fiyatı olan ürün yok', 'err');
        m.close();
        const dosya = `Fiyat-listesi-${String(l.ad).replace(/[^\p{L}\p{N}]+/gu, '-').replace(/^-|-$/g, '')}${cari ? '-' + String(cari.kod || cari.unvan).replace(/[^\p{L}\p{N}]+/gu, '-') : ''}-${today()}.png`;
        gorselPaylas(l.ad, dosya, flCanvas(l, kol, rows, { cari, kod, not }));
      };
    }
  });
}

function flCanvas(l, kol, rows, { cari = null, kod = false, not = '' } = {}) {
  const pb = l.para_birimi || 'TRY', P = (v) => (v === null || v === undefined || v === '' ? '–' : fmtPB(v, pb));
  const pad = 60, rowH = kod ? 70 : 58, gap = 40, adMin = 440;
  const F = (w, sz) => `${w} ${sz}px -apple-system, "Segoe UI", Roboto, Helvetica, Arial, sans-serif`;
  const H21 = F(700, 21), V26 = F(600, 26);
  // olcum: her kolonun genisligi = en genis fiyat; uzun baslik iki satira bolunur
  const m = document.createElement('canvas').getContext('2d');
  const gen = (t, f) => { m.font = f; return m.measureText(String(t ?? '')).width; };
  const kolon = kol.map((s) => {
    const ust = s.ad.toLocaleUpperCase('tr-TR');
    const vw = Math.max(gen('–', V26), ...rows.map((r) => gen(P(r.f[s.k]), V26)));
    let sat = [ust];
    if (gen(ust, H21) > vw + 10 && ust.includes(' ')) {
      const k = ust.split(' '); let en = null;
      for (let i = 1; i < k.length; i++) { const a = [k.slice(0, i).join(' '), k.slice(i).join(' ')]; const w = Math.max(gen(a[0], H21), gen(a[1], H21)); if (!en || w < en.w) en = { a, w }; }
      sat = en.a;
    }
    return { s, sat, w: Math.max(vw, ...sat.map((t) => gen(t, H21))) };
  });
  const kolTop = kolon.reduce((a, c) => a + c.w + gap, 0);
  const W = Math.max(1240, Math.ceil(pad * 2 + adMin + kolTop));
  let sag = W - pad; for (let i = kolon.length - 1; i >= 0; i--) { kolon[i].sag = sag; sag -= kolon[i].w + gap; }
  const adW = sag - pad;
  const ikiSat = kolon.some((c) => c.sat.length > 1);
  const notSat = not ? not.split('\n').length + Math.ceil(not.length / 80) : 0;
  const H = 520 + rows.length * rowH + 220 + notSat * 34;
  const cv = document.createElement('canvas'); cv.width = W; cv.height = H;
  const x = cv.getContext('2d'); const kir = [];
  const kes = (t, w) => { t = String(t ?? ''); if (x.measureText(t).width <= w) return t; while (x.measureText(t + '…').width > w && t.length > 3) t = t.slice(0, -1); return t + '…'; };
  const sar = (t, w) => String(t).split('\n').flatMap((p) => { const out = []; let q = ''; p.split(' ').forEach((k) => { const d = q ? q + ' ' + k : k; if (x.measureText(d).width > w && q) { out.push(q); q = k; } else q = d; }); out.push(q); return out; });
  x.fillStyle = '#fff'; x.fillRect(0, 0, W, H);
  x.fillStyle = '#16213a'; x.fillRect(0, 0, W, 150); x.textBaseline = 'middle';
  x.fillStyle = '#fff'; x.font = F(800, 44); x.fillText('Fiyat Listesi', pad, 60);
  x.font = F(500, 26); x.fillStyle = '#c9d2e6'; x.fillText(kes(state.ayarlar?.firma_adi || '', W / 2 - pad), pad, 110);
  x.textAlign = 'right'; x.fillStyle = '#fff'; x.font = F(700, 30); x.fillText(kes(l.ad, W / 2 - pad), W - pad, 60);
  x.font = F(600, 24); x.fillStyle = '#c9d2e6'; x.fillText(`${fmtD(today())} · ${PB_AD[pb] || pb} · ${l.kdv_dahil ? 'KDV dahil' : '+KDV'}`, W - pad, 110); x.textAlign = 'left';
  let y = 205;
  if (cari) {
    x.fillStyle = '#5b6578'; x.font = F(600, 24); x.fillText('SAYIN', pad, y);
    x.fillStyle = '#16213a'; x.font = F(800, 34); x.fillText(kes(cari.unvan, W - 2 * pad), pad, y + 42);
    const alt = [cari.kod, cari.sehir].filter(Boolean).join('  ·  ');
    if (alt) { x.fillStyle = '#5b6578'; x.font = F(500, 24); x.fillText(alt, pad, y + 84); }
    y += 140;
  } else y += 10;
  if (l.aciklama) { x.fillStyle = '#5b6578'; x.font = F(500, 24); x.fillText(kes(l.aciklama, W - 2 * pad), pad, y); y += 50; }
  const bh = ikiSat ? 84 : 64;
  kir.push(y - 34); x.fillStyle = '#f1f4f9'; x.fillRect(pad - 10, y - 32, W - 2 * pad + 20, bh);
  const by = y - 32 + bh / 2;
  x.fillStyle = '#5b6578'; x.font = H21; x.fillText('ÜRÜN', pad, by);
  x.textAlign = 'right'; kolon.forEach((c) => { if (c.sat.length > 1) { x.fillText(c.sat[0], c.sag, by - 13); x.fillText(c.sat[1], c.sag, by + 13); } else x.fillText(c.sat[0], c.sag, by); }); x.textAlign = 'left';
  y += bh - 32 + rowH / 2 + 4;
  rows.forEach((r, i) => {
    kir.push(y - rowH / 2);
    if (i % 2) { x.fillStyle = '#fafbfd'; x.fillRect(pad - 10, y - rowH / 2, W - 2 * pad + 20, rowH); }
    const ty = kod ? y - 12 : y;
    x.fillStyle = '#16213a'; x.font = F(600, 26); x.fillText(kes(r.u.ad, adW), pad, ty);
    if (kod) { x.fillStyle = '#7a8496'; x.font = F(500, 20); x.fillText(kes(r.u.kod || '', adW), pad, y + 18); }
    x.textAlign = 'right'; x.font = V26;
    kolon.forEach((c) => { const v = r.f[c.s.k]; x.fillStyle = v === undefined || v === null ? '#a0a8b8' : '#16213a'; x.fillText(P(v), c.sag, ty); });
    x.textAlign = 'left';
    x.strokeStyle = '#e3e7ef'; x.lineWidth = 2; x.beginPath(); x.moveTo(pad - 10, y + rowH / 2); x.lineTo(W - pad + 10, y + rowH / 2); x.stroke();
    y += rowH;
  });
  y += 30; kir.push(y - 20);
  if (not) { x.fillStyle = '#16213a'; x.font = F(500, 24); sar(not, W - 2 * pad).forEach((t) => { x.fillText(t, pad, y); y += 34; }); y += 10; }
  x.fillStyle = '#7a8496'; x.font = F(500, 22); x.fillText(`Düzenlenme: ${fmtD(today())} · ${rows.length} ürün`, pad, y);
  const out = document.createElement('canvas'); out.width = W; out.height = Math.min(H, y + 40);
  out.getContext('2d').drawImage(cv, 0, 0); out.kir = kir;
  return out;
}

/* Cari sayfasindan: liste secip o musteriye gonder */
async function flCariGonder(c) {
  const listeler = await api.get('fiyat_listeleri', 'select=*&order=sira.asc,ad.asc');
  if (!listeler.length) { toast('Önce Fiyat listeleri sayfasından bir liste oluşturun', 'err'); return; }
  if (listeler.length === 1) return flGonder(listeler[0], c);
  modal({
    title: 'Hangi fiyat listesi?',
    body: `<div class="list" style="margin:0">${listeler.map((l) => `<div class="row" data-l="${l.id}" style="cursor:pointer"><div class="main-col"><div class="t">${esc(l.ad)}</div><div class="st">${flSec(l).map((s) => esc(s.ad)).join(' · ')}</div></div></div>`).join('')}</div>`,
    foot: '<button class="btn" data-close>Vazgeç</button>',
    onMount: (m) => { $$('[data-l]', m.el).forEach((r) => (r.onclick = () => { m.close(); flGonder(listeler.find((l) => l.id === +r.dataset.l), c); })); }
  });
}

/* Toplu fiyat: bir kolonu baska bir kolondan yuzdeyle hesaplar (orn. KK 3 taksit = Pesin + %8) */
function flToplu(l, kal, U, onSaved) {
  const sec = flSec(l);
  const opt = (sel) => sec.map((s) => `<option value="${s.k}" ${s.k === sel ? 'selected' : ''}>${esc(s.ad)}</option>`).join('');
  modal({
    title: 'Toplu fiyat',
    body: `<p class="small muted" style="margin-top:0">Seçilen kolonu, başka bir kolondaki fiyatın üzerine yüzde ekleyerek (ya da düşerek) doldurur. Kaynak fiyatı boş olan ürünler atlanır.</p>
      <div class="grid2"><div class="field"><label>Doldurulacak kolon</label><select class="input" id="ft-h">${opt(sec[1]?.k || sec[0].k)}</select></div>
        <div class="field"><label>Kaynak kolon</label><select class="input" id="ft-k">${opt(sec[0].k)}</select></div></div>
      <div class="grid2"><div class="field"><label>Fark (%)</label><input class="input" id="ft-y" inputmode="decimal" placeholder="Örn. 8 ya da -5"></div>
        <div class="field"><label>Yuvarlama</label><select class="input" id="ft-r"><option value="0.01">Kuruş</option><option value="1">1 ₺</option><option value="5">5 ₺</option><option value="10" selected>10 ₺</option><option value="50">50 ₺</option></select></div></div>
      <label class="check"><input type="checkbox" id="ft-b"> Sadece boş olan hücreleri doldur</label>
      <div class="tiny" id="ft-o" style="margin-top:8px"></div>`,
    foot: `<button class="btn" data-close>Vazgeç</button><button class="btn primary" id="ft-ok">Uygula</button>`,
    onMount: (m) => {
      const hesap = () => {
        const h = $('#ft-h', m.el).value, k = $('#ft-k', m.el).value, y = parseNum($('#ft-y', m.el).value), r = +$('#ft-r', m.el).value, bos = $('#ft-b', m.el).checked;
        if (h === k || isNaN(y)) return { h, k, list: [] };
        const list = kal.filter((x) => x.fiyatlar?.[k] !== undefined && x.fiyatlar?.[k] !== null && !(bos && x.fiyatlar?.[h] !== undefined && x.fiyatlar?.[h] !== null))
          .map((x) => ({ x, v: Math.round(Math.round((num(x.fiyatlar[k]) * (1 + y / 100)) / r) * r * 100) / 100 }));
        return { h, k, list };
      };
      const onizle = () => { const { h, k, list } = hesap(); const o = $('#ft-o', m.el);
        o.innerHTML = h === k ? 'Kaynak ve hedef kolon farklı olmalı.' : list.length ? `${list.length} ürün güncellenecek. Örn. ${esc(U[list[0].x.urun_id]?.ad || '')}: ${fmtPB(list[0].x.fiyatlar[k], l.para_birimi || 'TRY')} → <b>${fmtPB(list[0].v, l.para_birimi || 'TRY')}</b>` : 'Güncellenecek ürün yok.'; };
      ['#ft-h', '#ft-k', '#ft-y', '#ft-r', '#ft-b'].forEach((s) => { $(s, m.el).oninput = onizle; $(s, m.el).onchange = onizle; });
      onizle();
      $('#ft-ok', m.el).onclick = async (e) => {
        const { h, list } = hesap();
        if (!list.length) return toast('Güncellenecek ürün yok', 'err');
        try {
          await busy(e.currentTarget, async () => {
            for (const { x, v } of list) { const yeni = { ...(x.fiyatlar || {}), [h]: v }; await api.update('fiyat_listesi_kalemleri', `id=eq.${x.id}`, { fiyatlar: yeni }); x.fiyatlar = yeni; }
            await api.update('fiyat_listeleri', `id=eq.${l.id}`, { guncelleme: new Date().toISOString() });
          });
          m.close(); toast(`${list.length} fiyat güncellendi`, 'ok'); onSaved && onSaved();
        } catch (err) { fail(err); }
      };
    }
  });
}

const gozetimli = (u) => !!(u?.gumruk && (u.gumruk.gozetim === true || (u.gumruk.gozetim === undefined && u.gumruk.kg)));
/* ---------- Urun karti: ithalat / gumruk bilgileri ----------
   Gozetim var  -> gumruk kiymeti = max(kg x $/kg, CIF); farka dusen KDV indirilemez (maliyete)
   Gozetim yok  -> gumruk kiymeti = CIF
   Her urunun kendi GV, IGV ve KDV orani (KDV bossa Ayarlar'daki ithalat KDV'si) */
function gumrukHtml(g) {
  g = g || {}; const R0 = state.ayarlar?.ithalat || {};
  const inp = (id, v, ph) => `<input class="input" id="${id}" inputmode="decimal" value="${v !== undefined && v !== null && v !== '' ? fmtN(v) : ''}" placeholder="${ph !== undefined && ph !== null && ph !== '' ? fmtN(ph) : ''}">`;
  const goz = !!g.gozetim || (g.gozetim === undefined && !!g.kg);
  return `<details class="gum" open><summary>İthalat / gümrük bilgileri</summary>
    <div class="field"><label>GTİP</label><input class="input" id="g-gtip" value="${esc(g.gtip || '')}"></div>
    <div class="field"><label>Gözetim</label><div class="seg" id="g-goz"><button type="button" data-v="1">Gözetim var</button><button type="button" data-v="0">Gözetim yok</button></div></div>
    <div id="g-gozd" style="${goz ? '' : 'display:none'}"><div class="field"><label>Gözetim değeri ($ / kg)</label>${inp('g-gusd', g.gozetim_usd_kg, R0.gozetim_usd_kg)}<div class="hint">Ağırlık siparişe göre değiştiği için her ithalat siparişinde ürün satırına girilir.</div></div></div>
    <div class="grid3"><div class="field"><label>Gümrük vergisi (GV) %</label>${inp('g-gv', g.gv, '')}</div>
      <div class="field"><label>İlave GV (İGV) %</label>${inp('g-igv', g.igv, '')}</div>
      <div class="field"><label>İthalat KDV %</label>${inp('g-kdv', g.kdv, R0.kdv ?? 20)}</div></div>
    <p class="tiny">Gözetim varsa vergi, gözetim kıymeti ile CIF’ten büyük olanın üzerinden hesaplanır; aradaki farka düşen KDV indirilemez ve maliyete eklenir.</p></details>`;
}
function gumrukBind(el) {
  const seg = $('#g-goz', el); if (!seg) return;
  let goz = $('#g-gozd', el).style.display !== 'none';
  const st = () => { $$('#g-goz button', el).forEach((b) => b.classList.toggle('on', (b.dataset.v === '1') === goz)); $('#g-gozd', el).style.display = goz ? '' : 'none'; seg.dataset.on = goz ? '1' : '0'; };
  seg.onclick = (e) => { const b = e.target.closest('button'); if (b) { goz = b.dataset.v === '1'; st(); } };
  st();
}
function gumrukOku(el) {
  if (!$('#g-gtip', el)) return undefined;
  const n = (id) => { const v = parseNum($(id, el).value); return isNaN(v) ? null : v; };
  const goz = $('#g-goz', el).dataset.on === '1';
  const g = { gtip: $('#g-gtip', el).value.trim() || null, gozetim: goz, gozetim_usd_kg: goz ? n('#g-gusd') : null, gv: n('#g-gv'), igv: n('#g-igv'), kdv: n('#g-kdv') };
  return g.gtip || goz || g.gv !== null || g.igv !== null || g.kdv !== null ? g : null;
}

/* ---------- Gumruk vergisi hesabi (ithalat maliyet yontemi) ----------
   CIF = FOB + navlun + sigorta (navlun/sigorta FOB payina gore dagitilir)
   Gumruk kiymeti = gozetim varsa max(gozetim kiymeti, CIF payi), yoksa CIF payi
   GV, IGV = kiymet x oran · KDV = (kiymet + GV + IGV) x KDV
   Indirilemeyen KDV = KDV x gozetim farki x (1 + GV + IGV); maliyete eklenir */
/* siparis alti iskonto orani (net / brut); iskonto yoksa 1 */
const cinKat = (c) => (c && num(c.toplam_brut) > 0 && num(c.toplam) > 0 ? num(c.toplam) / num(c.toplam_brut) : 1);
function vergiKalem(k, ctx) {
  const R0 = ctx.R, g = k.urunler?.gumruk || {};
  const P = num(k.birim_fiyat) * (k.kaynak_kalem_id ? 1 : (ctx.kat || 1)), Q = num(k.miktar) - num(k.devreden); // bu sevkiyatta gelen adet (fiyat siparis alti iskontolu)
  const cif0 = ctx.fob > 0 ? P * (1 + (ctx.navlun + ctx.sigorta) / ctx.fob) : P;
  const kdvO0 = (g.kdv !== null && g.kdv !== undefined ? num(g.kdv) : ctx.kdv) / 100;
  // eviyeyle tek beyan edilen kalem (sifon): ayri vergilenmez; CIF'i eviyenin CIF'ine eklenir, agirligi eviyenin gozetim kg'ina girer
  if (ctx.beyan?.[k.id] ?? k.vergi_detay?.beyan_dahil) return { cif: cif0, gozetim: 0, kiymet: 0, fark: 0, gv: 0, igv: 0, kdv: 0, indirilemez: 0, goz: false, Q, kdvO: kdvO0, kdvEk: 0, gozVar: false, kg: 0, eksik: '', beyanDahil: true, birimVergiTL: 0, vergiTL: 0 };
  const cif = cif0 + num(ctx.ekCif?.[k.id]);
  const kg = num(ctx.kg?.[k.id] ?? k.gozetim_kg);
  const gozVar = g.gozetim === true || (g.gozetim === undefined && !!g.kg);
  const goz = gozVar && kg > 0;
  const gv = num(g.gv), igv = num(g.igv), kdvO = (g.kdv !== null && g.kdv !== undefined ? num(g.kdv) : ctx.kdv) / 100;
  const gozetim = goz ? kg * num(g.gozetim_usd_kg ?? R0.gozetim_usd_kg) : 0;
  const kiymet = Math.max(gozetim, cif), fark = Math.max(0, gozetim - cif);
  const gvT = (kiymet * gv) / 100, igvT = (kiymet * igv) / 100;
  const kdvT = (kiymet + gvT + igvT) * kdvO;
  const ind = kdvO * fark * (1 + gv / 100 + igv / 100);
  const r = { cif, gozetim, kiymet, fark, gv: gvT, igv: igvT, kdv: kdvT, indirilemez: ind, goz, Q, kdvO, kdvEk: 0,
    gozVar, kg, eksik: (g.gv === null || g.gv === undefined) ? 'GV oranı yok' : (gozVar && !(kg > 0)) ? 'gözetim ağırlığı yok' : '' };
  r.birimVergiTL = (gvT + igvT + ind) * ctx.kur;
  r.vergiTL = Math.round(r.birimVergiTL * Q * 100) / 100;
  return r;
}

/* tek beyan edilen (dahil) kalemlerin CIF'i, eklendigi urunlerin adet basi CIF'ine dagitilir */
function beyanEkCif(kal, ctx) {
  const m = {}, Qf = (k) => num(k.miktar) - num(k.devreden);
  const cifOf = (k) => { const P = num(k.birim_fiyat) * (k.kaynak_kalem_id ? 1 : (ctx.kat || 1)); return ctx.fob > 0 ? P * (1 + (ctx.navlun + ctx.sigorta) / ctx.fob) : P; };
  kal.forEach((d) => {
    if (!(ctx.beyan?.[d.id] ?? d.vergi_detay?.beyan_dahil)) return;
    const ids = (d.dahil_urun_ids || []).map(Number);
    const hosts = kal.filter((h) => h !== d && ids.includes(h.urun_id) && !(h.dahil_urun_ids || []).length && !!h.kaynak_kalem_id === !!d.kaynak_kalem_id && Qf(h) > 0);
    const hq = hosts.reduce((a, h) => a + Qf(h), 0); if (!hq) return;
    hosts.forEach((h) => { m[h.id] = (m[h.id] || 0) + cifOf(d) * Qf(d) / hq; });
  });
  return m;
}

/* KDV matrahina tescil oncesi masraflar da girer (KDVK md. 21/c: liman, ardiye, gumruk masrafi, musavirlik). Ic nakliye (tescil sonrasi) girmez.
   Bu masraflarin KDV'si indirilebilir; maliyete eklenmez, sadece odenecek ithalat KDV'sini artirir. Kalemlere gumruk kiymeti oraninda dagitilir. */
const KDV_MATRAH_KAT = ['Liman', 'Ardiye', 'Gümrük masrafı', 'Müşavirlik'];
const kdvMatrahPlan = (plan, kur) => plan.filter((p) => KDV_MATRAH_KAT.includes(p.kategori) && p.kaynak !== 'vergi')
  .reduce((a, p) => a + (p.para_birimi === 'TRY' ? num(p.tutar_hesap) : num(p.tutar_hesap) * (num(p.kur) || guncelKur(p.para_birimi) || num(kur))), 0);
function kdvEkDagit(rs, ekTL, kur) {
  const top = rs.reduce((a, { r }) => a + r.kiymet * r.Q, 0), ek = kur > 0 ? num(ekTL) / kur : 0;
  rs.forEach(({ r }) => { r.kdvEk = top > 0 ? r.kiymet * (ek / top) * r.kdvO : 0; r.kdv += r.kdvEk; });
}
const vergiEkTL = (vd, plan, kur) => (vd && vd.kdv_ek_elle !== null && vd.kdv_ek_elle !== undefined ? num(vd.kdv_ek_elle) : kdvMatrahPlan(plan, kur));

/* gumruk vergisi kuru: vergi odenene / siparis teslim alinana kadar guncel TCMB kuru (kur degistikce vergi otomatik yenilenir);
   vergi odendikten ya da teslimden sonra son hesapta kullanilan kur sabit kalir */
function vergiKuru(c, kal, plan) {
  const kayitli = num(kal.find((k) => k.vergi_detay?.kur)?.vergi_detay.kur);
  const sabit = c.durum === 'Teslim Alındı' || c.durum === 'İptal' || plan.some((p) => p.kaynak === 'vergi' && p.odendi);
  const tcmb = c.para_birimi === 'TRY' ? 1 : tcmbKur(c.para_birimi);
  return { kur: sabit ? (kayitli || num(c.kur) || tcmb) : (tcmb || kayitli || num(c.kur)), kayitli, tcmb, sabit };
}

async function vergiHesapla(c, kal, plan, kur0) {
  const ayar = await cache.ayarlar();
  const R = ayar.ithalat || {};
  if (!kal.length) return toast('Önce ürün ekleyin', 'err');
  const iKat = cinKat(c), fob = kal.reduce((a, k) => a + (num(k.miktar) - num(k.devreden)) * num(k.birim_fiyat) * (k.kaynak_kalem_id ? 1 : iKat), 0);
  if (c.para_birimi !== 'TRY') await tcmbKurTaze(c.para_birimi); // en guncel TCMB kuru
  const vk = vergiKuru(c, kal, plan);
  const kurV = vk.kur || kur0 || num(sonKur(c.para_birimi)) || ''; // teslim / odeme oncesi guncel TCMB, sonra sabit kur
  const kurT = state?.ayarlar?.doviz_kur?.tarih;
  const vd0 = kal.find((k) => k.vergi_detay?.kur)?.vergi_detay, ekPlan = kdvMatrahPlan(plan, kurV), ekV = vergiEkTL(vd0, plan, kurV);
  const dvz = (p) => (p.para_birimi === c.para_birimi ? num(p.tutar_hesap) : p.para_birimi === 'TRY' && kurV ? num(p.tutar_hesap) / num(kurV) : num(p.tutar_hesap) * (num(p.kur || sonKur(p.para_birimi)) || 0) / (num(kurV) || 1));
  const nav = plan.filter((p) => p.kategori === 'Navlun').reduce((a, p) => a + dvz(p), 0);
  const sig = plan.filter((p) => p.kategori === 'Sigorta').reduce((a, p) => a + dvz(p), 0);
  const eski = plan.filter((p) => p.kaynak === 'vergi');
  const elle = plan.filter((p) => !p.kaynak && ['Gümrük vergisi', 'İthalat KDV'].includes(p.kategori));
  const e0 = eski[0];
  const pb = PB[c.para_birimi];
  modal({
    title: `${cinNo(c.no, c.kod)} · gümrük vergisi`, wide: true,
    body: `<p class="small muted" style="margin-top:0">CIF = FOB + navlun + sigorta. Gözetimli üründe gümrük kıymeti gözetim kıymeti ile CIF’in büyüğüdür, gözetimsizde CIF’tir. GV, İGV ve gözetim farkına düşen <b>indirilemeyen KDV</b> ürün maliyetine eklenir; indirilebilir KDV eklenmez. Oranlar ürün kartından gelir.</p>
      ${elle.length ? `<p class="small" style="color:var(--orange)">Bu siparişte elle girilmiş ${elle.map((p) => esc(p.kategori)).join(', ')} kalemi var. Çift sayılmaması için hesaplamadan sonra onları silin.</p>` : ''}
      <div class="grid3">
        <div class="field"><label>Gümrük kuru (1 ${c.para_birimi} = ? ₺)</label><input class="input" id="vh-k" inputmode="decimal" value="${kurV ? fmtK(kurV) : ''}">${c.para_birimi !== 'TRY' ? `<div class="hint">${vk.sabit ? `Vergi ödendi / sipariş teslim alındı: son hesaptaki kur sabit${vk.tcmb ? ` (TCMB bugün ${fmtK(vk.tcmb)})` : ''}` : `Güncel TCMB kuru${kurT ? ' ' + esc(String(kurT).includes('-') ? fmtD(kurT) : kurT) : ''}; vergi ödenene kadar kur değiştikçe vergi otomatik güncellenir`}</div>` : ''}</div>
        <div class="field"><label>Navlun (${pb})</label><input class="input" id="vh-n" inputmode="decimal" value="${nav ? fmtN(Math.round(nav * 100) / 100) : ''}"></div>
        <div class="field"><label>Sigorta (${pb})</label><input class="input" id="vh-s" inputmode="decimal" value="${sig ? fmtN(Math.round(sig * 100) / 100) : ''}"></div>
      </div>
      <div class="grid3">
        <div class="field"><label>KDV % (ürün kartında yoksa)</label><input class="input" id="vh-kdv" inputmode="decimal" value="${fmtN(R.kdv ?? 20)}"></div>
        <div class="field"><label>Vergi ödeme zamanı</label><select class="input" id="vh-tk">${['Yüklendi', 'Limanda', 'Teslim Alındı', 'Tarih'].map((t) => `<option value="${t}" ${t === (e0?.tetik || 'Yüklendi') ? 'selected' : ''}>${TETIK[t]}</option>`).join('')}</select></div>
        <div class="field" id="vh-gf"><label>Kaç gün sonra</label><input class="input" id="vh-g" inputmode="numeric" value="${e0 ? e0.gun_sonra : 50}"></div>
        <div class="field" id="vh-df" style="display:none"><label>Tarih</label><input class="input" type="date" id="vh-d" value="${e0?.vade_tarihi || ''}"></div>
      </div>
      <div class="grid3">
        <div class="field"><label>KDV matrahına eklenen masraflar (₺)</label><input class="input" id="vh-ke" inputmode="decimal" value="${ekV ? fmtN(Math.round(ekV * 100) / 100) : ''}"><div class="hint">Tescilden önce ödenen liman, ardiye, gümrük masrafı, müşavirlik. Planda: ${fmtTL(ekPlan)}${vd0?.kdv_ek_elle !== null && vd0?.kdv_ek_elle !== undefined ? ' · elle girildi' : ''}. İç nakliye girmez. KDV’si indirilebilir, maliyete eklenmez.</div></div>
      </div>
      ${!plan.some((p) => ['Navlun', 'Sigorta'].includes(p.kategori)) ? `<label class="check" style="margin-top:-4px"><input type="checkbox" id="vh-nsk" checked> Navlun ve sigortayı bu siparişe masraf olarak da ekle (ürün maliyetine değere göre dağıtılır)</label>` : ''}
      <div class="section-title" style="margin:6px 0 8px">Ürünlerin gümrük bilgileri <span class="tiny" style="text-transform:none;letter-spacing:0;font-weight:500">· oranlar ürün kartına, ağırlık bu siparişe kaydedilir</span></div>
      <div class="table-wrap"><table class="tbl stack vh-urun"><thead><tr><th>Ürün</th><th>Gözetim</th><th class="r">Gözetim kg / adet</th><th class="r">GV %</th><th class="r">İGV %</th></tr></thead><tbody>
      ${kal.map((k) => { const g = k.urunler?.gumruk || {}; const fv = (v) => (v !== null && v !== undefined && v !== '' ? fmtN(v) : ''); return `<tr data-k="${k.id}">
        <td class="w"><b>${esc(k.urunler?.ad)}</b></td>
        <td data-l="Gözetim"><select class="input vh-goz" style="padding:6px 8px;font-size:14px"><option value="1" ${gozetimli(k.urunler) && !k.vergi_detay?.beyan_dahil ? 'selected' : ''}>Var</option><option value="0" ${gozetimli(k.urunler) && !k.vergi_detay?.beyan_dahil ? '' : !k.vergi_detay?.beyan_dahil ? 'selected' : ''}>Yok</option>${(k.dahil_urun_ids || []).length ? `<option value="d" ${k.vergi_detay?.beyan_dahil ? 'selected' : ''}>Eviyeyle tek beyan</option>` : ''}</select></td>
        <td class="r" data-l="kg / adet"><input class="input vh-kg" inputmode="decimal" style="width:90px;padding:6px 8px;text-align:right" value="${fv(k.gozetim_kg)}" placeholder="kg"></td>
        <td class="r" data-l="GV %"><input class="input vh-gv" inputmode="decimal" style="width:80px;padding:6px 8px;text-align:right" value="${fv(g.gv)}" placeholder="%"></td>
        <td class="r" data-l="İGV %"><input class="input vh-igv" inputmode="decimal" style="width:80px;padding:6px 8px;text-align:right" value="${fv(g.igv)}" placeholder="%"></td></tr>`; }).join('')}
      </tbody></table></div>
      <div id="vh-out"></div>`,
    foot: `<button class="btn" data-close>Vazgeç</button><button class="btn primary" id="vh-ok">Maliyete işle ve takvime ekle</button>`,
    onMount: (m) => {
      const E = (s) => $(s, m.el);
      let son = null;
      const hesap = () => {
        E('#vh-df').style.display = E('#vh-tk').value === 'Tarih' ? '' : 'none';
        E('#vh-gf').style.display = E('#vh-tk').value === 'Tarih' ? 'none' : '';
        const kgMap = {}, gMap = {}, bMap = {};
        $$('.vh-urun tr[data-k]', m.el).forEach((tr) => {
          const n = (c) => { const v = parseNum($(c, tr).value); return isNaN(v) ? null : v; };
          const sv = $('.vh-goz', tr).value, goz = sv === '1', bd = sv === 'd';
          $('.vh-kg', tr).disabled = !goz; $('.vh-gv', tr).disabled = bd; $('.vh-igv', tr).disabled = bd;
          kgMap[tr.dataset.k] = goz ? n('.vh-kg') : null;
          bMap[tr.dataset.k] = bd;
          gMap[tr.dataset.k] = bd ? {} : { gozetim: goz, gv: n('.vh-gv'), igv: n('.vh-igv') }; // tek beyanda urun kartindaki oranlar degismez
        });
        const ctx = { R, kg: kgMap, beyan: bMap, fob, kat: iKat, navlun: parseNum(E('#vh-n').value) || 0, sigorta: parseNum(E('#vh-s').value) || 0, kdv: parseNum(E('#vh-kdv').value) || 0, kur: parseNum(E('#vh-k').value) };
        if (!(ctx.kur > 0)) { E('#vh-out').innerHTML = '<p class="small" style="color:var(--red)">Gümrük kurunu girin.</p>'; son = null; return; }
        ctx.ekCif = beyanEkCif(kal, ctx);
        const rs = kal.map((k) => ({ k, r: vergiKalem({ ...k, urunler: { ...k.urunler, gumruk: { ...(k.urunler?.gumruk || {}), ...gMap[k.id] } } }, ctx) }));
        const ekTL = Math.max(0, parseNum(E('#vh-ke').value) || 0); kdvEkDagit(rs, ekTL, ctx.kur);
        const T = (f) => rs.reduce((a, { r }) => a + f(r) * r.Q, 0);
        const gv = T((r) => r.gv) * ctx.kur, igv = T((r) => r.igv) * ctx.kur, kdv = T((r) => r.kdv) * ctx.kur, ind = T((r) => r.indirilemez) * ctx.kur, kdvEk = T((r) => r.kdvEk) * ctx.kur;
        son = { ctx, rs, gv, igv, kdv, ind, gMap, ekTL, kdvEk, ekElle: Math.abs(ekTL - ekPlan) > 0.005 ? ekTL : null };
        const eksik = rs.filter(({ r }) => r.eksik).map(({ k, r }) => `${k.urunler?.ad} (${r.eksik})`);
        E('#vh-out').innerHTML = `
          ${eksik.length ? `<p class="small" style="color:var(--orange)">Eksik gümrük bilgisi: ${eksik.map(esc).join(', ')}. Vergi eksik çıkar; ürün kartındaki “İthalat / gümrük bilgileri”nden girin.</p>` : ''}
          <div class="table-wrap"><table class="tbl stack"><thead><tr><th>Ürün</th><th class="r">Adet</th><th class="r">CIF / adet</th><th class="r">Gözetim kıymeti</th><th class="r">GV + İGV / adet</th><th class="r">KDV / adet</th><th class="r">İndirilemeyen KDV</th><th class="r">Maliyete eklenen / adet</th></tr></thead>
          <tbody>${rs.map(({ k, r }) => `<tr><td class="w"><b>${esc(k.urunler?.ad)}</b> <span class="badge ${r.gozVar ? 'b-blue' : ''}">${r.beyanDahil ? 'eviyeyle tek beyan · ayrı vergi yok' : r.gozVar ? `gözetimli${r.kg ? ` · ${fmtN(r.kg)} kg` : ''}` : 'gözetimsiz'}</span>${r.fark > 0 ? `<div class="tiny">kıymet ${fmtPB(r.kiymet, c.para_birimi)} · gözetim farkı ${fmtPB(r.fark, c.para_birimi)}</div>` : ''}</td>
            <td class="r" data-l="Adet">${fmtN(r.Q)}</td><td class="r" data-l="CIF">${fmtPB(r.cif, c.para_birimi)}</td><td class="r" data-l="Gözetim">${r.gozetim ? fmtPB(r.gozetim, c.para_birimi) : '–'}</td>
            <td class="r" data-l="GV+İGV">${fmtTL((r.gv + r.igv) * ctx.kur)}</td><td class="r" data-l="KDV">${fmtTL(r.kdv * ctx.kur)}</td><td class="r" data-l="İndirilemeyen">${r.indirilemez ? fmtTL(r.indirilemez * ctx.kur) : '–'}</td>
            <td class="r" data-l="Maliyete"><b>${fmtTL(r.birimVergiTL)}</b></td></tr>`).join('')}</tbody></table></div>
          <div class="totals" style="margin-top:10px">
            <div class="tr"><span class="muted">Gümrük vergisi (GV)</span><span>${fmtTL(gv)}</span></div>
            <div class="tr"><span class="muted">İlave gümrük vergisi (İGV)</span><span>${fmtTL(igv)}</span></div>
            <div class="tr"><span class="muted">İthalat KDV toplamı</span><span>${fmtTL(kdv)}</span></div>
            <div class="tr"><span class="muted">· indirilebilir</span><span>${fmtTL(kdv - ind)}</span></div>
            ${kdvEk ? `<div class="tr"><span class="muted">&nbsp;&nbsp;(${fmtTL(ekTL)} liman / ardiye masrafının KDV’si ${fmtTL(kdvEk)} dahil)</span><span></span></div>` : ''}
            <div class="tr"><span class="muted">· indirilemeyen (maliyete)</span><span>${fmtTL(ind)}</span></div>
            <div class="tr big"><span>Ödenecek vergi toplamı</span><span>${fmtTL(gv + igv + kdv)}</span></div>
            <div class="tr"><span class="muted">Ürün maliyetine eklenen</span><span><b>${fmtTL(gv + igv + ind)}</b></span></div>
          </div>`;
      };
      ['#vh-k', '#vh-n', '#vh-s', '#vh-kdv', '#vh-ke'].forEach((s) => { E(s).oninput = hesap; });
      $$('.vh-urun input', m.el).forEach((i) => { i.oninput = hesap; });
      $$('.vh-urun select', m.el).forEach((i) => { i.onchange = hesap; });
      E('#vh-tk').onchange = hesap;
      hesap();
      E('#vh-ok').onclick = async (e) => {
        if (!son) return toast('Gümrük kurunu girin', 'err');
        const tetik = E('#vh-tk').value;
        if (tetik === 'Tarih' && !E('#vh-d').value) return toast('Vergi ödeme tarihini seçin', 'err');
        const { ctx, rs, gv, igv, kdv, ind, ekTL, kdvEk, ekElle } = son;
        const r2 = (x) => Math.round(x * 100) / 100;
        const ortak = { yon: 'Ödeme', cin_siparis_id: c.id, tetik, gun_sonra: tetik === 'Tarih' ? 0 : (parseInt(E('#vh-g').value, 10) || 0), vade_tarihi: tetik === 'Tarih' ? E('#vh-d').value : null,
          yuzde: null, para_birimi: 'TRY', kur: null, maliyete_dahil: false, dagitim: 'Değer', kaynak: 'vergi' };
        const satirlar = [
          { ...ortak, kategori: 'Gümrük vergisi', tutar: r2(gv + igv), aciklama: `GV ${fmtTL(gv)} + İGV ${fmtTL(igv)} · kur ${fmtN(ctx.kur)}` },
          { ...ortak, kategori: 'İthalat KDV', tutar: r2(kdv), aciklama: `İndirilebilir ${fmtTL(kdv - ind)} · indirilemeyen ${fmtTL(ind)} (maliyete işlendi)${kdvEk ? ` · matraha ${fmtTL(ekTL)} masraf eklendi` : ''}` }
        ];
        try {
          await busy(e.currentTarget, async () => {
            const kayitli = new Set();
            for (const { k } of rs) {
              if (kayitli.has(k.urun_id)) continue; kayitli.add(k.urun_id);
              const eskiG = k.urunler?.gumruk || {}; const yeni = { ...eskiG, ...son.gMap[k.id] }; delete yeni.sifon; delete yeni.kg;
              if (JSON.stringify(eskiG) !== JSON.stringify(yeni)) await api.update('urunler', `id=eq.${k.urun_id}`, { gumruk: yeni });
            }
            for (const { k, r } of rs) {
              await api.update('cin_kalemler', `id=eq.${k.id}`, { ...(r.gozVar ? { gozetim_kg: r.kg || null } : {}), vergi_tl: r.vergiTL, vergi_detay: { adet: r.Q, gozetim_kg: r.kg || null,  kur: ctx.kur, navlun: ctx.navlun, sigorta: ctx.sigorta, kdv: ctx.kdv, cif: r.cif, gozetim: r.gozetim, kiymet: r.kiymet, gv: r.gv, igv: r.igv, kdv_tutar: r.kdv, indirilemez: r.indirilemez, kdv_ek: r.kdvEk, beyan_dahil: !!r.beyanDahil, kdv_ek_tl: ekTL, kdv_ek_elle: ekElle, tarih: today() } });
            }
            if (E('#vh-nsk')?.checked) {
              const ek = [['Navlun', ctx.navlun], ['Sigorta', ctx.sigorta]].filter(([, v]) => v > 0)
                .map(([kat, v], i) => ({ yon: 'Ödeme', kategori: kat, cin_siparis_id: c.id, aciklama: null, tetik: MASRAF_TETIK[kat] || 'Yüklendi', gun_sonra: 0, tutar: Math.round(v * 100) / 100, para_birimi: c.para_birimi, maliyete_dahil: true, dagitim: 'Değer', sira: 50 + i }));
              if (ek.length) await api.insert('odeme_plani', ek);
            }
            for (const row of satirlar) {
              const ex = eski.find((p) => p.kategori === row.kategori);
              if (ex) { const { yon, kaynak, ...patch } = row; await api.update('odeme_plani', `id=eq.${ex.id}`, ex.odendi ? { tutar: row.tutar, aciklama: row.aciklama } : patch); }
              else await api.insert('odeme_plani', [{ ...row, sira: 100 }]);
            }
          });
          m.close(); cache.dirty('urunler'); toast('Vergi hesaplandı, maliyete işlendi', 'ok'); render();
        } catch (err) { fail(err); }
      };
    }
  });
}


/* ---------- Eviye ithalati vergi / maliyet simulatoru ----------
   Kayit olusturmaz. Ithalat detayindaki vergi motorunu (vergiKalem) ayni sekilde kullanir:
   CIF = FOB + navlun + sigorta payi · kiymet = max(gozetim, CIF) · GV, IGV, KDV, indirilemeyen KDV
   Birim maliyet (KDV haric) = CIF x kur + gumruk masrafi payi (degere gore) + GV + IGV + indirilemeyen KDV
   Sifon dahilse kendi maliyeti eviyenin maliyetine eklenir. */
const VSIM_KEY = 'ssc_vsim';
async function viewVergiSim() {
  topbar('Vergi simülatörü', { back: true });
  const [urunler, ayar, son] = await Promise.all([cache.urunler(), cache.ayarlar(),
    api.get('cin_kalemler', 'select=urun_id,birim_fiyat,gozetim_kg,dahil_urun_ids&order=id.desc&limit=500').catch(() => [])]);
  const R = ayar.ithalat || {};
  const aktif = urunler.filter((u) => u.aktif);
  const sifonlar = aktif.filter((u) => u.kategori === 'SİFON');
  const eviyeler = aktif.filter((u) => u.kategori === 'EVİYE' || (u.kategori !== 'SİFON' && u.kategori !== 'SABUNLUK' && /GRPVD|EVİYE/i.test(`${u.ad} ${u.kod}`)))
    .sort((a, b) => String(a.ad).localeCompare(String(b.ad), 'tr'));
  const sonK = (uid) => son.find((k) => k.urun_id === uid);
  const sonSifon = (uid) => son.find((k) => (k.dahil_urun_ids || []).map(Number).includes(uid))?.urun_id;
  const vars = sifonlar.find((u) => u.kod === 'U0306') || sifonlar[0];
  // urun adindan olcu: GRPVD4050B -> 40 x 50, ...4068B2 -> 2 goz
  const adOlcu = (u) => { const m = /(\d{2})(\d{2})[A-Z_]*?(\d)?(?:_|$|\s)/i.exec(String(u?.ad || '')) || /(\d{2})(\d{2})/.exec(String(u?.ad || '')); return m ? { en: +m[1], boy: +m[2], goz: m[3] && +m[3] > 1 ? +m[3] : 1 } : {}; };
  const yeniSatir = (u) => { const o = adOlcu(u); return { urun_id: u?.id || null, ad: '', en: o.en || '', boy: o.boy || '', der: S?.ref?.der || '', kal: S?.ref?.kal || '', goz: o.goz || 1, kgElle: '', adet: '', fob: u && sonK(u.id) ? num(sonK(u.id).birim_fiyat) : '',
    sifon: u ? (sonSifon(u.id) || vars?.id || 0) : (vars?.id || 0), satis: u?.satis_fiyati ? num(u.satis_fiyati) : '' }; };
  let S = null;
  try { S = JSON.parse(localStorage.getItem(VSIM_KEY) || 'null'); } catch { S = null; }
  if (!S || !Array.isArray(S.satirlar) || !S.ref) S = null;
  S ||= { ref: { en: 40, boy: 50, der: '', kal: '', cer: '', kg: 2.7 }, kur: '', kur2: '', navlun: 4800, sigorta: 100, masraf: 90000, kdv: num(R.kdv ?? 20), satirlar: [yeniSatir(null)], sf: {},
    ev: { gv: num(R.gv ?? 2.7), igv: num(R.igv ?? 25), goz: num(R.gozetim_usd_kg ?? 13) }, si: { gv: num(R.sifon_gv ?? 6.5), igv: num(R.sifon_igv ?? 10), goz: num(R.sifon_gozetim_usd_kg ?? 7) } };
  if (!num(S.kur)) S.kur = guncelKur('USD') ? Math.round(guncelKur('USD') * 100) / 100 : '';
  const sfVars = (sid) => { const k = sonK(sid); return { fob: k ? num(k.birim_fiyat) : num(R.sifon_fob ?? 3), kg: k?.gozetim_kg ? num(k.gozetim_kg) : num(R.sifon_kg ?? 0.4) }; };
  const kaydet = () => { try { localStorage.setItem(VSIM_KEY, JSON.stringify(S)); } catch {} };
  /* Agirlik = referans kg x (sac alani / referans sac alani) x (kalinlik / referans kalinlik)
     Sac alani = en x boy + (derinlik varsa) yan duvarlar 2(en+boy) x derinlik + cift gozde ara duvar en x derinlik */
  // kalinlik "0,55 + 2" -> govde 0,55 mm, cerceve 2 mm (tek sayi: ikisi ayni)
  const kalOku = (t) => { const p = String(t ?? '').split('+').map((x) => parseNum(x)).filter((x) => x > 0); return p.length ? { g: p[0], c: p[1] || p[0] } : null; };
  const kalYaz = (k) => (k ? (k.c !== k.g ? `${fmtN(k.g)} + ${fmtN(k.c)}` : fmtN(k.g)) : '');
  // agirlik puani: govde alani x govde kalinligi + cerceve alani x cerceve kalinligi
  const kutle = (x, derVar, kal) => {
    const en = num(x.en), boy = num(x.boy), fw = Math.min(num(S.ref.cer), en / 2, boy / 2) || 0;
    const ie = en - 2 * fw, ib = boy - 2 * fw, goz = Math.max(1, num(x.goz) || 1);
    const govde = ie * ib + (derVar ? 2 * (ie + ib) * num(x.der) + (goz - 1) * ie * num(x.der) : 0);
    const cerceve = en * boy - ie * ib;
    return govde * (kal ? kal.g : 1) + cerceve * (kal ? kal.c : 1);
  };
  const kgHesap = (x) => {
    const rf = S.ref; if (!(num(x.en) > 0 && num(x.boy) > 0 && num(rf.en) > 0 && num(rf.boy) > 0 && num(rf.kg) > 0)) return 0;
    const derVar = num(rf.der) > 0 && num(x.der) > 0;
    const kr = kalOku(rf.kal), kx = kalOku(x.kal), kalVar = kr && kx;
    return Math.round(num(rf.kg) * kutle(x, derVar, kalVar ? kx : null) / kutle({ ...rf, goz: 1 }, derVar, kalVar ? kr : null) * 100) / 100;
  };
  const kgOf = (x) => num(x.kgElle) > 0 ? num(x.kgElle) : kgHesap(x);
  const satirAd = (x) => x.urun_id ? uAd(x.urun_id) : (x.ad || `${x.en || '?'}×${x.boy || '?'}${num(x.goz) > 1 ? ` ${x.goz} göz` : ''}`);
  const uAd = (id) => urunler.find((u) => u.id === id)?.ad || '';
  const v = (x) => (x === '' || x === null || x === undefined ? '' : fmtN(x));
  const inp = (cls, val, w = 90, ph = '') => `<input class="input ${cls}" inputmode="decimal" style="width:${w}px;padding:6px 8px;text-align:right" value="${v(val)}" placeholder="${ph}">`;

  $('#view').innerHTML = `
    <div class="card">
      <p class="small muted" style="margin-top:0">Fabrikadan almayı düşündüğün eviyeleri yaz; depo giriş maliyetini, gümrükte ödenecek vergiyi ve kârı hesaplar. <b>Hiçbir kayıt oluşturmaz.</b> Hesap, ithalat detayındaki vergi hesabıyla aynıdır.</p>
      <div class="grid3">
        <div class="field"><label>Kur (1 $ = ? ₺)</label><input class="input" id="vs-kur" inputmode="decimal" value="${v(S.kur)}"><div class="hint">${tcmbKur('USD') ? `TCMB: ${fmtN(tcmbKur('USD'))}` : ''}</div></div>
        <div class="field"><label>Karşılaştırma kuru (isteğe bağlı)</label><input class="input" id="vs-kur2" inputmode="decimal" value="${v(S.kur2)}" placeholder="örn. 45"></div>
        <div class="field"><label>KDV %</label><input class="input" id="vs-kdv" inputmode="decimal" value="${v(S.kdv)}"></div>
      </div>
      <div class="grid3">
        <div class="field"><label>Navlun ($)</label><input class="input" id="vs-nav" inputmode="decimal" value="${v(S.navlun)}"></div>
        <div class="field"><label>Sigorta ($)</label><input class="input" id="vs-sig" inputmode="decimal" value="${v(S.sigorta)}"></div>
        <div class="field"><label>Türkiye giderleri (₺)</label><input class="input" id="vs-mas" inputmode="decimal" value="${v(S.masraf)}"><div class="hint">Müşavirlik, ardiye, iç nakliye, liman toplamı · adede göre dağıtılır</div></div>
      </div>
      <div class="section-title" style="margin:4px 0 8px">Ağırlık referansı <span class="tiny" style="text-transform:none;letter-spacing:0;font-weight:500">· diğer eviyelerin ağırlığı buna oranlanır</span></div>
      <div class="grid3">
        <div class="field"><label>Ölçü (en × boy, cm)</label><div style="display:flex;gap:6px;align-items:center"><input class="input" id="vs-ren" inputmode="decimal" value="${v(S.ref.en)}"><span>×</span><input class="input" id="vs-rboy" inputmode="decimal" value="${v(S.ref.boy)}"></div></div>
        <div class="field"><label>Derinlik (cm)</label><input class="input" id="vs-rder" inputmode="decimal" value="${v(S.ref.der)}" placeholder="bilinmiyorsa boş"></div>
        <div class="field"><label>Kalınlık mm (gövde + çerçeve)</label><input class="input" id="vs-rkal" value="${esc(S.ref.kal || '')}" placeholder="örn. 0,55 + 2"></div>
      </div>
      <div class="grid3"><div class="field"><label>Çerçeve eni (cm)</label><input class="input" id="vs-rcer" inputmode="decimal" value="${v(S.ref.cer)}" placeholder="örn. 1,5"><div class="hint">Kalın çerçeve şeridinin genişliği; tüm eviyelerde aynı kabul edilir</div></div>
        <div class="field"><label>Ağırlığı (kg)</label><input class="input" id="vs-rkg" inputmode="decimal" value="${v(S.ref.kg)}"></div></div>
      <p class="tiny" style="margin-top:-4px">Kalınlığı "gövde + çerçeve" şeklinde yaz (örn. <b>0,55 + 2</b>); tek sayı yazarsan ikisi aynı kabul edilir. Derinlik ve kalınlık hem referansa hem eviyeye yazılırsa hesaba girer; boşsa sadece en × boy oranı kullanılır. Ağırlığı biliyorsan eviye satırında "kg" kutusuna yazman yeterli, o geçerli olur.</p>
      <details class="gum"><summary>Vergi oranları ve gözetim</summary>
        <div class="grid3">
          <div class="field"><label>Eviye GV %</label><input class="input" id="vs-egv" inputmode="decimal" value="${v(S.ev.gv)}"></div>
          <div class="field"><label>Eviye İGV %</label><input class="input" id="vs-eigv" inputmode="decimal" value="${v(S.ev.igv)}"></div>
          <div class="field"><label>Eviye gözetim $/kg</label><input class="input" id="vs-egoz" inputmode="decimal" value="${v(S.ev.goz)}"></div>
        </div>
        <div class="grid3">
          <div class="field"><label>Sifon GV %</label><input class="input" id="vs-sgv" inputmode="decimal" value="${v(S.si.gv)}"></div>
          <div class="field"><label>Sifon İGV %</label><input class="input" id="vs-sigv" inputmode="decimal" value="${v(S.si.igv)}"></div>
          <div class="field"><label>Sifon gözetim $/kg</label><input class="input" id="vs-sgoz" inputmode="decimal" value="${v(S.si.goz)}"></div>
        </div>
        <p class="tiny">Varsayılanlar Ayarlar'daki ithalat oranlarından gelir. Burada değiştirmek sadece bu hesabı etkiler.</p>
      </details>
    </div>
    <div class="section-title">Eviyeler <a href="#" id="vs-ekle">+ Eviye ekle</a></div>
    <div class="list"><div class="table-wrap"><table class="tbl stack" id="vs-tbl"><thead><tr><th>Eviye</th><th class="r">En × boy (cm)</th><th class="r">Derinlik</th><th class="r">Kalınlık mm</th><th class="r">Göz</th><th class="r">Ağırlık kg</th><th class="r">Adet</th><th class="r">FOB $/adet</th><th>Sifon</th><th class="r">Satış ₺ (KDV hariç)</th><th></th></tr></thead><tbody></tbody></table></div></div>
    <div id="vs-sf"></div>
    <div id="vs-out"></div>
    <div class="btn-row"><button class="btn" id="vs-sifirla">Sıfırla</button><button class="btn primary" id="vs-cin">${icon('ship')}İthalat siparişi olarak aç</button></div>`;

  const tbody = $('#vs-tbl tbody');
  const satirCiz = () => {
    tbody.innerHTML = S.satirlar.map((s, i) => `<tr data-i="${i}">
      <td class="w"><select class="input vs-u" style="padding:6px 8px;font-size:14px;min-width:160px"><option value="">Yeni model (listede yok)</option>${eviyeler.map((u) => `<option value="${u.id}" ${u.id === s.urun_id ? 'selected' : ''}>${esc(u.ad)}</option>`).join('')}</select>
        ${s.urun_id ? '' : `<input class="input vs-ad" style="margin-top:6px;padding:6px 8px;font-size:14px" value="${esc(s.ad || '')}" placeholder="Model adı (isteğe bağlı)">`}</td>
      <td class="r" data-l="En × boy cm"><span style="white-space:nowrap">${inp('vs-en', s.en, 56, 'en')} × ${inp('vs-boy', s.boy, 56, 'boy')}</span></td>
      <td class="r" data-l="Derinlik cm">${inp('vs-der', s.der, 60, 'cm')}</td>
      <td class="r" data-l="Kalınlık mm"><input class="input vs-kal" style="width:96px;padding:6px 8px;text-align:right" value="${esc(s.kal || '')}" placeholder="0,55 + 2"></td>
      <td class="r" data-l="Göz">${inp('vs-goz', s.goz, 46, '1')}</td>
      <td class="r" data-l="Ağırlık kg">${inp('vs-kg', s.kgElle, 70, kgHesap(s) ? fmtN(kgHesap(s)) : 'kg')}<div class="tiny vs-kgt">${s.kgElle ? 'elle' : kgHesap(s) ? 'hesaplandı' : ''}</div></td>
      <td class="r" data-l="Adet">${inp('vs-adet', s.adet, 80, 'adet')}</td>
      <td class="r" data-l="FOB $">${inp('vs-fob', s.fob, 80, '$')}</td>
      <td data-l="Sifon"><select class="input vs-s" style="padding:6px 8px;font-size:14px"><option value="0" ${!s.sifon ? 'selected' : ''}>Sifonsuz</option>${sifonlar.map((u) => `<option value="${u.id}" ${u.id === s.sifon ? 'selected' : ''}>${esc(u.ad)}</option>`).join('')}</select></td>
      <td class="r" data-l="Satış ₺">${inp('vs-sat', s.satis, 100, '₺')}</td>
      <td class="push"><button class="icon-btn vs-del" title="Sil">${icon('trash')}</button></td></tr>`).join('');
    $$('tr[data-i]', tbody).forEach((tr) => {
      const s = S.satirlar[+tr.dataset.i];
      const oku = () => {
        const n = (c) => parseNum($(c, tr).value) || '';
        Object.assign(s, { en: n('.vs-en'), boy: n('.vs-boy'), der: n('.vs-der'), kal: $('.vs-kal', tr).value.trim(), goz: n('.vs-goz') || 1, kgElle: n('.vs-kg'), adet: n('.vs-adet'), fob: n('.vs-fob'), satis: n('.vs-sat'), sifon: +$('.vs-s', tr).value || 0, ad: $('.vs-ad', tr)?.value || '' });
        const kh = kgHesap(s); $('.vs-kg', tr).placeholder = kh ? fmtN(kh) : 'kg'; $('.vs-kgt', tr).textContent = s.kgElle ? 'elle' : kh ? 'hesaplandı' : '';
        hesap();
      };
      $$('input', tr).forEach((x) => { x.oninput = oku; });
      $('.vs-s', tr).onchange = () => { oku(); sfCiz(); hesap(); };
      $('.vs-u', tr).onchange = (e) => { const u = urunler.find((x) => x.id === +e.target.value); Object.assign(s, yeniSatir(u), { adet: s.adet }); satirCiz(); sfCiz(); hesap(); };
      $('.vs-del', tr).onclick = () => { S.satirlar.splice(+tr.dataset.i, 1); if (!S.satirlar.length) S.satirlar.push(yeniSatir(null)); satirCiz(); sfCiz(); hesap(); };
    });
  };
  // kullanilan sifon tiplerinin FOB ve agirligi
  const sfCiz = () => {
    const ids = [...new Set(S.satirlar.filter((s) => s.sifon).map((s) => s.sifon))];
    ids.forEach((id) => { S.sf[id] ||= sfVars(id); });
    $('#vs-sf').innerHTML = ids.length ? `<div class="section-title">Sifonlar <span class="tiny" style="text-transform:none;letter-spacing:0;font-weight:500">· adet, sifonlu eviyelerin toplamıdır</span></div>
      <div class="list"><div class="table-wrap"><table class="tbl stack"><thead><tr><th>Sifon</th><th class="r">FOB $/adet</th><th class="r">Gözetim kg/adet</th></tr></thead><tbody>
      ${ids.map((id) => `<tr data-sf="${id}"><td class="w"><b>${esc(uAd(id))}</b></td><td class="r" data-l="FOB $">${inp('vs-sfob', S.sf[id].fob, 80)}</td><td class="r" data-l="kg/adet">${inp('vs-skg', S.sf[id].kg, 80)}</td></tr>`).join('')}
      </tbody></table></div></div>` : '';
    $$('tr[data-sf]', $('#vs-sf')).forEach((tr) => { const o = S.sf[+tr.dataset.sf]; $$('input', tr).forEach((x) => { x.oninput = () => { o.fob = parseNum($('.vs-sfob', tr).value) || 0; o.kg = parseNum($('.vs-skg', tr).value) || 0; hesap(); }; }); });
  };

  // tek bir kur icin tum hesap
  const hesapla = (kur) => {
    const ev = S.satirlar.filter((s) => (s.urun_id || num(s.en) > 0) && num(s.adet) > 0 && num(s.fob) > 0);
    const sfAdet = {}; ev.forEach((s) => { if (s.sifon) sfAdet[s.sifon] = (sfAdet[s.sifon] || 0) + num(s.adet); });
    const kal = [
      ...ev.map((s, i) => ({ id: 'e' + i, s, sifonMu: false, birim_fiyat: num(s.fob), miktar: num(s.adet), devreden: 0, gozetim_kg: kgOf(s) || null,
        urunler: { gumruk: { gozetim: kgOf(s) > 0, gv: num(S.ev.gv), igv: num(S.ev.igv), gozetim_usd_kg: num(S.ev.goz) } } })),
      ...Object.entries(sfAdet).map(([id, adet]) => ({ id: 's' + id, sid: +id, sifonMu: true, birim_fiyat: num(S.sf[id]?.fob), miktar: adet, devreden: 0, gozetim_kg: num(S.sf[id]?.kg) || null,
        urunler: { gumruk: { gozetim: num(S.sf[id]?.kg) > 0, gv: num(S.si.gv), igv: num(S.si.igv), gozetim_usd_kg: num(S.si.goz) } } }))
    ].filter((k) => k.birim_fiyat > 0);
    const fob = kal.reduce((a, k) => a + k.birim_fiyat * k.miktar, 0);
    if (!(kur > 0) || !(fob > 0)) return null;
    const ctx = { R, kg: {}, fob, navlun: num(S.navlun), sigorta: num(S.sigorta), kdv: num(S.kdv), kur };
    const adetTop = kal.reduce((a, k) => a + k.miktar, 0); // Turkiye giderleri gercek ithalattaki gibi adede gore (sifon da bir adet)
    const rs = kal.map((k) => { const r = vergiKalem(k, ctx); const masraf = adetTop ? num(S.masraf) / adetTop : 0;
      return { k, r, birim: r.cif * kur + masraf + r.birimVergiTL, indKdv: (r.kdv - r.indirilemez) * kur }; });
    const sfB = Object.fromEntries(rs.filter((x) => x.k.sifonMu).map((x) => [x.k.sid, x]));
    const eviye = rs.filter((x) => !x.k.sifonMu).map((x) => { const sf = x.k.s.sifon ? sfB[x.k.s.sifon] : null;
      const birim = x.birim + (sf ? sf.birim : 0), indKdv = x.indKdv + (sf ? sf.indKdv : 0);
      const sat = num(x.k.s.satis), kar = sat ? sat - birim : null;
      return { ...x, sf, birimT: birim, indKdvT: indKdv, kar, marj: sat ? kar / sat : null }; });
    const T = (f) => rs.reduce((a, x) => a + f(x.r) * x.r.Q, 0);
    const gv = T((r) => r.gv) * kur, igv = T((r) => r.igv) * kur, kdv = T((r) => r.kdv) * kur, ind = T((r) => r.indirilemez) * kur;
    const kgTop = rs.reduce((a, x) => a + num(x.k.gozetim_kg) * x.k.miktar, 0);
    const navSig = (num(S.navlun) + num(S.sigorta)) * kur;
    return { kur, fob, rs, eviye, gv, igv, kdv, ind, kgTop, navSig, nakit: fob * kur + navSig + gv + igv + kdv + num(S.masraf),
      maliyet: fob * kur + navSig + num(S.masraf) + gv + igv + ind };
  };

  const hesap = () => {
    const n = (id) => parseNum($(id).value);
    S.ref = { en: n('#vs-ren') || '', boy: n('#vs-rboy') || '', der: n('#vs-rder') || '', kal: $('#vs-rkal').value.trim(), cer: n('#vs-rcer') || '', kg: n('#vs-rkg') || '' };
    Object.assign(S, { kur: n('#vs-kur') || '', kur2: n('#vs-kur2') || '', kdv: n('#vs-kdv') || 0, navlun: n('#vs-nav') || 0, sigorta: n('#vs-sig') || 0, masraf: n('#vs-mas') || 0 });
    S.ev = { gv: n('#vs-egv') || 0, igv: n('#vs-eigv') || 0, goz: n('#vs-egoz') || 0 };
    S.si = { gv: n('#vs-sgv') || 0, igv: n('#vs-sigv') || 0, goz: n('#vs-sgoz') || 0 };
    kaydet();
    const A = hesapla(num(S.kur)), B = num(S.kur2) > 0 ? hesapla(num(S.kur2)) : null;
    if (!A) { $('#vs-out').innerHTML = `<div class="card empty">${num(S.kur) > 0 ? 'Eviye, adet ve FOB fiyatı girin.' : 'Kuru girin.'}</div>`; return; }
    const b2 = (i) => B?.eviye[i];
    const eksikKg = A.eviye.filter((x) => !(num(x.k.gozetim_kg) > 0)).length;
    const fiyatsizSf = [...new Set(S.satirlar.filter((x) => x.sifon && !(num(S.sf[x.sifon]?.fob) > 0)).map((x) => uAd(x.sifon)))];
    $('#vs-out').innerHTML = `
      <div class="section-title">Birim maliyet (depoya giriş)</div>
      ${fiyatsizSf.length ? `<p class="small" style="color:var(--orange);margin:0 4px 8px">${esc(fiyatsizSf.join(', '))} için FOB fiyatı girilmedi; sifon maliyeti hesaba katılmadı.</p>` : ''}
      ${eksikKg ? `<p class="small" style="color:var(--orange);margin:0 4px 8px">${eksikKg} eviyede gözetim ağırlığı boş; o satırlar gözetimsiz (CIF üzerinden) hesaplandı.</p>` : ''}
      <div class="list"><div class="table-wrap"><table class="tbl stack"><thead><tr><th>Eviye</th><th class="r">Adet</th><th class="r">Maliyet KDV hariç</th><th class="r">KDV dahil</th>${B ? `<th class="r">Kur ${fmtN(B.kur)} ile</th>` : ''}<th class="r">Satış</th><th class="r">Kâr / adet</th><th class="r">Marj</th></tr></thead><tbody>
      ${A.eviye.map((x, i) => `<tr>
        <td class="w"><b>${esc(satirAd(x.k.s))}</b><div class="tiny">${kalOku(x.k.s.kal) ? `${kalYaz(kalOku(x.k.s.kal))} mm · ` : ''}${num(x.k.gozetim_kg) ? `${fmtN(x.k.gozetim_kg)} kg · ` : ''}FOB ${fmtPB(x.k.birim_fiyat, 'USD')} · CIF ${fmtPB(x.r.cif, 'USD')}${x.r.goz ? ` · gözetim ${fmtPB(x.r.gozetim, 'USD')}` : ''} · vergi ${fmtTL(x.r.birimVergiTL)}${x.sf ? ` · sifon ${fmtTL(x.sf.birim)}` : ''}</div></td>
        <td class="r" data-l="Adet">${fmtN(x.k.miktar)}</td>
        <td class="r" data-l="KDV hariç"><b>${fmtTL(x.birimT)}</b></td>
        <td class="r" data-l="KDV dahil">${fmtTL(x.birimT + x.indKdvT)}</td>
        ${B ? `<td class="r" data-l="Kur ${fmtN(B.kur)}">${b2(i) ? fmtTL(b2(i).birimT) : '–'}</td>` : ''}
        <td class="r" data-l="Satış">${x.k.s.satis ? fmtTL(x.k.s.satis) : '–'}</td>
        <td class="r ${x.kar !== null && x.kar < 0 ? 'pos' : ''}" data-l="Kâr">${x.kar !== null ? `<b>${fmtTL(x.kar)}</b>` : '–'}</td>
        <td class="r" data-l="Marj">${x.marj !== null ? `%${fmtN(Math.round(x.marj * 1000) / 10)}` : '–'}</td></tr>`).join('')}
      </tbody></table></div></div>
      <div class="card">
        <div class="totals">
          <div class="tr"><span class="muted">Fabrikaya ödenecek (FOB)</span><span>${fmtPB(A.fob, 'USD')} <span class="tiny">≈ ${fmtTL(A.fob * A.kur)}</span></span></div>
          <div class="tr"><span class="muted">Navlun + sigorta</span><span>${fmtTL(A.navSig)}</span></div>
          <div class="tr"><span class="muted">Gümrük vergisi (GV)</span><span>${fmtTL(A.gv)}</span></div>
          <div class="tr"><span class="muted">İlave gümrük vergisi (İGV)</span><span>${fmtTL(A.igv)}</span></div>
          <div class="tr"><span class="muted">İthalat KDV</span><span>${fmtTL(A.kdv)}</span></div>
          <div class="tr"><span class="muted">· indirilebilir (beyannamede geri alınır)</span><span>${fmtTL(A.kdv - A.ind)}</span></div>
          <div class="tr"><span class="muted">· indirilemeyen (maliyete eklenir)</span><span>${fmtTL(A.ind)}</span></div>
          <div class="tr"><span class="muted">Türkiye giderleri</span><span>${fmtTL(num(S.masraf))}</span></div>
          <div class="tr big"><span>Gümrükte ödenecek vergi</span><span>${fmtTL(A.gv + A.igv + A.kdv)}</span></div>
          <div class="tr big"><span>Toplam nakit ihtiyacı</span><span>${fmtTL(A.nakit)}${B ? `<div class="tiny">kur ${fmtN(B.kur)} ile ${fmtTL(B.nakit)}</div>` : ''}</span></div>
          <div class="tr"><span class="muted">Toplam maliyet (indirilebilir KDV hariç)</span><span><b>${fmtTL(A.maliyet)}</b></span></div>
          <div class="tr"><span class="muted">Toplam gözetim ağırlığı</span><span>${fmtN(Math.round(A.kgTop))} kg</span></div>
        </div>
      </div>`;
  };

  ['#vs-ren', '#vs-rboy', '#vs-rder', '#vs-rkal', '#vs-rcer', '#vs-rkg'].forEach((s) => { $(s).oninput = () => { hesap(); satirCiz(); }; });
  ['#vs-kur', '#vs-kur2', '#vs-kdv', '#vs-nav', '#vs-sig', '#vs-mas', '#vs-egv', '#vs-eigv', '#vs-egoz', '#vs-sgv', '#vs-sigv', '#vs-sgoz'].forEach((s) => { $(s).oninput = hesap; });
  $('#vs-ekle').onclick = (e) => { e.preventDefault(); S.satirlar.push(yeniSatir(null)); satirCiz(); };
  $('#vs-sifirla').onclick = () => { try { localStorage.removeItem(VSIM_KEY); } catch {} render(); };
  $('#vs-cin').onclick = () => {
    const ev = S.satirlar.filter((s) => s.urun_id && num(s.adet) > 0);
    const yeni = S.satirlar.filter((s) => !s.urun_id && num(s.adet) > 0).length;
    if (!ev.length) return toast(yeni ? 'Yeni modeller ithalata aktarılamaz; önce ürün kartını açıp listeden seçin' : 'Önce eviye ve adet girin', 'err');
    if (yeni) toast(`${yeni} yeni model ürün kartı olmadığı için aktarılmadı`, 'err');
    const sfAdet = {}; ev.forEach((s) => { if (s.sifon) (sfAdet[s.sifon] ||= { adet: 0, hedef: new Set() }).adet += num(s.adet), sfAdet[s.sifon].hedef.add(s.urun_id); });
    state.cinTaslak = [
      ...ev.map((s) => ({ urun_id: s.urun_id, miktar: num(s.adet), fiyat: num(s.fob) || '', kg: kgOf(s) || '' })),
      ...Object.entries(sfAdet).map(([id, x]) => ({ urun_id: +id, miktar: x.adet, fiyat: num(S.sf[id]?.fob) || '', kg: num(S.sf[id]?.kg) || '', dahil: [...x.hedef] }))
    ];
    toast('Eviyeler ve sifonlar yeni ithalat siparişine aktarıldı; fabrikayı seçip kaydedin', 'ok');
    go('#/cin/yeni');
  };
  satirCiz(); sfCiz(); hesap();
}

/* Gumruk vergisini sessizce yeniden hesaplar (son hesaptaki gumruk kuru, KDV orani, navlun/sigorta ile).
   Vergi hic hesaplanmadiysa ya da kur bilinmiyorsa bir sey yapmaz. Odenmis vergi kalemlerinin tutari guncellenir, vadesi korunur. */
async function vergiOtomatik(cid) {
  const [[c], kal, plan] = await Promise.all([
    api.get('v_cin_siparisler', `select=*&id=eq.${cid}`),
    api.get('cin_kalemler', `select=*,urunler(ad,kod,birim,gumruk)&cin_siparis_id=eq.${cid}&order=sira.asc,id.asc`),
    api.get('v_odeme_takvimi', `select=*&cin_siparis_id=eq.${cid}&order=sira.asc,id.asc`)
  ]);
  const eski = plan.filter((p) => p.kaynak === 'vergi');
  if (!c || !eski.length || !kal.length) return false;
  const onceki = kal.find((k) => k.vergi_detay?.kur)?.vergi_detay;
  if (!onceki) return false;
  const R = (await cache.ayarlar()).ithalat || {};
  const kur = vergiKuru(c, kal, plan).kur; if (!(kur > 0)) return false; // odeme / teslim oncesi guncel TCMB kuru
  const iKat = cinKat(c), fob = kal.reduce((a, k) => a + (num(k.miktar) - num(k.devreden)) * num(k.birim_fiyat) * (k.kaynak_kalem_id ? 1 : iKat), 0);
  const dvz = (p) => (p.para_birimi === c.para_birimi ? num(p.tutar_hesap) : p.para_birimi === 'TRY' ? num(p.tutar_hesap) / kur : num(p.tutar_hesap) * (num(p.kur) || guncelKur(p.para_birimi) || kur) / kur);
  const navP = plan.filter((p) => p.kategori === 'Navlun'), sigP = plan.filter((p) => p.kategori === 'Sigorta');
  const ctx = { R, kg: {}, fob, kat: iKat, kur, kdv: num(onceki.kdv ?? R.kdv ?? 20),
    navlun: navP.length ? navP.reduce((a, p) => a + dvz(p), 0) : num(onceki.navlun), sigorta: sigP.length ? sigP.reduce((a, p) => a + dvz(p), 0) : num(onceki.sigorta) };
  ctx.ekCif = beyanEkCif(kal, ctx);
  const rs = kal.map((k) => ({ k, r: vergiKalem(k, ctx) }));
  const ekTL = vergiEkTL(onceki, plan, kur), ekElle = onceki.kdv_ek_elle ?? null; kdvEkDagit(rs, ekTL, kur);
  const T = (f) => rs.reduce((a, { r }) => a + f(r) * r.Q, 0);
  const gv = T((r) => r.gv) * kur, igv = T((r) => r.igv) * kur, kdv = T((r) => r.kdv) * kur, ind = T((r) => r.indirilemez) * kur, kdvEk = T((r) => r.kdvEk) * kur;
  for (const { k, r } of rs) {
    await api.update('cin_kalemler', `id=eq.${k.id}`, { vergi_tl: r.vergiTL, vergi_detay: { adet: r.Q, gozetim_kg: r.kg || null, kur, navlun: ctx.navlun, sigorta: ctx.sigorta, kdv: ctx.kdv, cif: r.cif, gozetim: r.gozetim, kiymet: r.kiymet, gv: r.gv, igv: r.igv, kdv_tutar: r.kdv, indirilemez: r.indirilemez, kdv_ek: r.kdvEk, beyan_dahil: !!r.beyanDahil, kdv_ek_tl: ekTL, kdv_ek_elle: ekElle, tarih: today(), otomatik: true } });
  }
  const r2 = (x) => Math.round(x * 100) / 100;
  const yeni = { 'Gümrük vergisi': { tutar: r2(gv + igv), aciklama: `GV ${fmtTL(gv)} + İGV ${fmtTL(igv)} · kur ${fmtN(kur)}` },
    'İthalat KDV': { tutar: r2(kdv), aciklama: `İndirilebilir ${fmtTL(kdv - ind)} · indirilemeyen ${fmtTL(ind)} (maliyete işlendi)${kdvEk ? ` · matraha ${fmtTL(ekTL)} masraf eklendi` : ''}` } };
  for (const p of eski) if (yeni[p.kategori]) await api.update('odeme_plani', `id=eq.${p.id}`, yeni[p.kategori]);
  return true;
}

/* ---------- Turkiye giderleri (konteyner basina, adede gore dagitilir) ---------- */
function trGiderleri(c, kal, sira) {
  let son = {}; try { son = JSON.parse(localStorage.getItem('ssc_trg') || '{}'); } catch {}
  const adet = kal.reduce((a, k) => a + num(k.miktar) - num(k.devreden), 0);
  modal({
    title: 'Türkiye giderleri',
    body: `<p class="small muted" style="margin-top:0">KDV hariç tutarları girin; ürünlere <b>adede göre</b> dağıtılır (toplam ${fmtN(adet)} adet). Boş bırakılanlar eklenmez. Son girdiğiniz tutarlar hatırlanır.</p>
      <div class="grid3">${TR_GIDER.map(([k, l], i) => `<div class="field"><label>${l} (₺)</label><input class="input tg" data-i="${i}" inputmode="decimal" value="${son[l] ? fmtN(son[l]) : ''}"></div>`).join('')}
        <div class="field"><label>Paketleme (₺ / adet)</label><input class="input" id="tg-pk" inputmode="decimal" value="${son.pk ? fmtN(son.pk) : ''}"><div class="hint">Kolisiz ürün için koli + işçilik</div></div></div>
      <div class="grid2"><div class="field"><label>Ödeme zamanı</label><select class="input" id="tg-tk">${['Limanda', 'Teslim Alındı', 'Yüklendi', 'Tarih'].map((t) => `<option value="${t}" ${t === 'Yüklendi' ? 'selected' : ''}>${TETIK[t]}</option>`).join('')}</select></div>
        <div class="field" id="tg-gf"><label>Kaç gün sonra</label><input class="input" id="tg-g" inputmode="numeric" value="50"></div>
        <div class="field" id="tg-df" style="display:none"><label>Tarih</label><input class="input" type="date" id="tg-d"></div></div>
      <div class="totals" id="tg-tot"></div>`,
    foot: `<button class="btn" data-close>Vazgeç</button><button class="btn primary" id="tg-ok">Ekle</button>`,
    onMount: (m) => {
      const E = (s) => $(s, m.el);
      const top = () => {
        E('#tg-df').style.display = E('#tg-tk').value === 'Tarih' ? '' : 'none'; E('#tg-gf').style.display = E('#tg-tk').value === 'Tarih' ? 'none' : '';
        const t = $$('.tg', m.el).reduce((a, i) => a + (parseNum(i.value) || 0), 0) + (parseNum(E('#tg-pk').value) || 0) * adet;
        E('#tg-tot').innerHTML = `<div class="tr big"><span>Toplam</span><span>${fmtTL(t)}</span></div><div class="tr"><span class="muted">Adet başına</span><span>${adet ? fmtTL(t / adet) : '–'}</span></div>`;
      };
      $$('input', m.el).forEach((i) => { i.oninput = top; }); E('#tg-tk').onchange = top; top();
      E('#tg-ok').onclick = async (e) => {
        const tetik = E('#tg-tk').value;
        if (tetik === 'Tarih' && !E('#tg-d').value) return toast('Tarih seçin', 'err');
        const ortak = { yon: 'Ödeme', cin_siparis_id: c.id, tetik, gun_sonra: tetik === 'Tarih' ? 0 : (parseInt(E('#tg-g').value, 10) || 0), vade_tarihi: tetik === 'Tarih' ? E('#tg-d').value : null, para_birimi: 'TRY', maliyete_dahil: true, dagitim: 'Adet' };
        const rows = []; const kayit = {};
        $$('.tg', m.el).forEach((i) => { const v = parseNum(i.value); const [k, l] = TR_GIDER[+i.dataset.i]; if (v > 0) { rows.push({ ...ortak, kategori: k, aciklama: l, tutar: v, sira: sira + rows.length }); kayit[l] = v; } });
        const pk = parseNum(E('#tg-pk').value);
        if (pk > 0) { rows.push({ ...ortak, kategori: 'Paketleme', aciklama: `Paketleme ${fmtN(pk)} ₺/adet × ${fmtN(adet)}`, tutar: Math.round(pk * adet * 100) / 100, sira: sira + rows.length }); kayit.pk = pk; }
        if (!rows.length) return toast('En az bir tutar girin', 'err');
        try {
          await busy(e.currentTarget, () => api.insert('odeme_plani', rows));
          try { localStorage.setItem('ssc_trg', JSON.stringify(kayit)); } catch {}
          m.close(); cache.dirty('urunler'); toast(`${rows.length} gider eklendi`, 'ok'); render();
        } catch (err) { fail(err); }
      };
    }
  });
}

/* ------------------------------------------------------------------ */
/* CEK & PLATFORM: beklenen nakit girisleri (cekler, senetler, online   */
/* platform hakedisleri) ve aylik nakit akisi                           */
/* ------------------------------------------------------------------ */
const NAKIT_DURUM = ['Bekliyor', 'Tahsil edildi', 'Ciro edildi', 'Karşılıksız', 'İptal'];
const nakitBadge = (d) => `<span class="badge ${d === 'Bekliyor' ? 'b-orange' : d === 'Tahsil edildi' ? 'b-green' : d === 'Ciro edildi' ? 'b-blue' : 'b-red'}">${esc(d)}</span>`;
const nakitKalem = (n) => ({ ...n, _n: true, yon: 'Tahsilat', kategori: n.tur === 'Platform' ? 'Platform' : 'Çek', tutar_hesap: n.tutar });
const AY_AD = ['Ocak', 'Şubat', 'Mart', 'Nisan', 'Mayıs', 'Haziran', 'Temmuz', 'Ağustos', 'Eylül', 'Ekim', 'Kasım', 'Aralık'];

function nakitRow(n) {
  const yatti = n.durum === 'Bekliyor' && n.yatti_tarihi;
  const gec = n.durum === 'Bekliyor' && !yatti && n.vade < today();
  const kim = n.cari_unvan || n.kesideci;
  const baslik = n.tur === 'Platform' ? esc(n.kaynak || 'Platform') : n.cari_id ? `<a href="#/cari/${n.cari_id}">${esc(kim || n.tur)}</a>` : `${esc(kim || n.tur)}`;
  const alt = n.tur === 'Platform' ? [n.aciklama] : [n.belge_no ? `No ${n.belge_no}` : '', n.kaynak, n.aciklama];
  return `<div class="row" data-nid="${n.id}">
    <div class="main-col"><div class="t"><span class="badge ${n.tur === 'Platform' ? 'b-purple' : 'b-blue'}" style="margin-right:6px">${esc(n.tur)}</span>${baslik}</div>
      <div class="st">${alt.filter(Boolean).map((x) => `<span>${esc(x)}</span>`).join('')}${n.durum !== 'Bekliyor' ? nakitBadge(n.durum) : ''}${n.cari_hareket_id ? '<span class="badge">cariye işlendi</span>' : ''}${n.otomatik ? '<span class="badge b-green">otomatik</span>' : ''}${yatti ? `<span class="badge b-green">✓ hesaba yattı ${fmtD(n.yatti_tarihi)} · kasaya işlenmedi</span>` : ''}</div><div>${notIk('nakit_girisleri', n.id)}</div></div>
    <div class="end"><div class="amt">${fmtPB(n.tutar, n.para_birimi)}</div>
      <div class="tiny ${gec ? 'pos' : ''}">${n.durum === 'Tahsil edildi' ? `✓ ${fmtD(n.tahsil_tarihi)}` : n.durum === 'Ciro edildi' ? `ciro: ${esc(n.ciro_edilen || '')}` : `${gec ? 'GECİKTİ · ' : ''}vade ${fmtD(n.vade)}`}</div>
      ${n.durum === 'Bekliyor' ? `<button class="btn sm ${yatti ? 'green' : 'orange'}" data-nok="${n.id}" style="margin-top:6px">${yatti ? 'Kasaya işle' : n.tur === 'Platform' ? 'Yattı' : 'Tahsil edildi'}</button>` : ''}</div>
  </div>`;
}
function bindNakitRows(root, rows) {
  if (!root) return;
  $$('[data-nid]', root).forEach((el) => el.addEventListener('click', (e) => { if (e.target.closest('a')) return; const n = rows.find((x) => x.id === +el.dataset.nid); if (!n) return; if (e.target.closest('[data-nok]')) nakitDurum(n, 'Tahsil edildi'); else nakitForm(n); }));
}

/* Kasa: eldeki para (TL, dolar…) aciklamalariyla; nakit akisinin baslangici */
const kasaTL = (k) => num(k.tutar) * (k.para_birimi === 'TRY' ? 1 : num(k.kur) || guncelKur(k.para_birimi) || 0);
function kasaKart(kasa) {
  const top = kasa.reduce((a, k) => a + kasaTL(k), 0);
  const pbTop = {}; kasa.forEach((k) => { pbTop[k.para_birimi] = (pbTop[k.para_birimi] || 0) + num(k.tutar); });
  return `<div class="card"><h2 style="display:flex;justify-content:space-between;align-items:center;gap:12px">Kasa / eldeki para <span style="display:flex;gap:14px;text-transform:none;letter-spacing:0;font-size:14px">${kasa.length > 1 ? `<a href="#" id="ks-aktar" title="Hesaplar arası para aktar">⇄ Aktar</a>` : ''}<a href="#" id="ks-add">+ Ekle</a></span></h2>
    ${kasa.length ? `<div class="list" style="box-shadow:none;border:1px solid var(--line);margin:0 0 10px">${kasa.map((k) => `<div class="row" data-kid="${k.id}">
      <div class="main-col"><div class="t">${esc(k.ad)}</div><div class="st">${k.aciklama ? `<span>${esc(k.aciklama)}</span>` : ''}<span class="tiny">güncelleme ${fmtD(String(k.guncelleme).slice(0, 10))}</span></div></div>
      <div class="end"><div class="amt">${fmtPB(k.tutar, k.para_birimi)}</div>${k.para_birimi !== 'TRY' ? `<div class="tiny">≈ ${fmtTL(kasaTL(k))}${k.kur ? ` · kur ${fmtN(k.kur)}` : ''}</div>` : ''}</div></div>`).join('')}</div>
      <div class="totals"><div class="tr big"><span>Toplam (TL karşılığı)</span><span>${fmtTL(top)}</span></div>${Object.keys(pbTop).length > 1 ? `<div class="tr"><span class="muted">Para birimine göre</span><span>${Object.entries(pbTop).map(([pb, v]) => fmtPB(v, pb)).join(' · ')}</span></div>` : ''}</div>`
    : '<p class="small muted" style="margin:0">Kasadaki TL, dolar vb. paranızı girin; nakit akışı bu tutardan başlayarak hesaplanır.</p>'}</div>`;
}
function bindKasa(root, kasa) {
  $('#ks-add', root)?.addEventListener('click', (e) => { e.preventDefault(); kasaForm(null); });
  $('#ks-aktar', root)?.addEventListener('click', (e) => { e.preventDefault(); kasaAktar(kasa); });
  $$('[data-kid]', root).forEach((el) => el.onclick = () => kasaForm(kasa.find((k) => k.id === +el.dataset.kid)));
}
// Hesaplar arasi para aktarimi: gonderen hesaptan cikar, alan hesaba ekler (iki kasa hareketi, tek islem)
function kasaAktar(kasa, kaynakId) {
  const opt = (sec) => kasa.map((k) => `<option value="${k.id}" ${k.id === sec ? 'selected' : ''}>${esc(k.ad)} · ${fmtPB(k.tutar, k.para_birimi)}</option>`).join('');
  const k0 = kaynakId || kasa[0]?.id, h0 = kasa.find((k) => k.id !== k0)?.id;
  modal({
    title: 'Hesaplar arası para aktar',
    body: `<div class="grid2"><div class="field"><label>Gönderen hesap</label><select class="input" id="ta-k">${opt(k0)}</select></div>
        <div class="field"><label>Alan hesap</label><select class="input" id="ta-h">${opt(h0)}</select></div></div>
      <div class="grid2"><div class="field"><label>Tutar (<span id="ta-kpb"></span>)</label><input class="input" id="ta-t" inputmode="decimal" placeholder="0,00"></div>
        <div class="field"><label>Tarih</label><input class="input" type="date" id="ta-d" value="${today()}"></div></div>
      <div id="ta-dvz" hidden><div class="grid2"><div class="field"><label>Kur</label><input class="input" id="ta-kur" inputmode="decimal"></div>
        <div class="field"><label>Alan hesaba geçecek (<span id="ta-hpb"></span>)</label><input class="input" id="ta-ht" inputmode="decimal"></div></div>
        <p class="tiny" style="margin-top:-6px">Para birimleri farklı: kuru yazınca karşılığı hesaplanır, bankanın geçtiği tutarı doğrudan da yazabilirsiniz.</p></div>
      <div class="field"><label>Açıklama (isteğe bağlı)</label><input class="input" id="ta-a" placeholder="Örn. nakit bankaya yatırıldı, döviz bozduruldu"></div>
      <div id="ta-oz" class="card" style="background:var(--surface-2);box-shadow:none;margin:0"></div>`,
    foot: '<button class="btn" data-close>Vazgeç</button><button class="btn primary" id="ta-ok">Aktar</button>',
    onMount: (m) => {
      const $m = (q) => $(q, m.el), kb = () => kasa.find((k) => k.id === +$m('#ta-k').value), hb = () => kasa.find((k) => k.id === +$m('#ta-h').value);
      let htElle = false;
      const kurVar = (a, b) => { const tl = (pb) => (pb === 'TRY' ? 1 : guncelKur(pb) || 0); const x = tl(a), y = tl(b); return x && y ? x / y : 0; };
      const guncelle = (kurDegisti) => {
        const k = kb(), h = hb(), dvz = k.para_birimi !== h.para_birimi;
        $m('#ta-kpb').textContent = PB[k.para_birimi]; $m('#ta-hpb').textContent = PB[h.para_birimi]; $m('#ta-dvz').hidden = !dvz;
        const t = parseNum($m('#ta-t').value) || 0;
        if (dvz) {
          if (!$m('#ta-kur').value || kurDegisti === 'pb') { const r = kurVar(k.para_birimi, h.para_birimi); $m('#ta-kur').value = r ? fmtN(r >= 1 ? r : 1 / r) : ''; $m('#ta-kur').dataset.ters = r && r < 1 ? '1' : ''; }
          const kr = parseNum($m('#ta-kur').value) || 0, ters = $m('#ta-kur').dataset.ters === '1';
          if (!htElle && kr) $m('#ta-ht').value = t ? fmtN(Math.round((ters ? t / kr : t * kr) * 100) / 100) : '';
        }
        const ht = dvz ? parseNum($m('#ta-ht').value) || 0 : t;
        $m('#ta-oz').innerHTML = k.id === h.id ? '<span style="color:var(--red)">Gönderen ve alan hesap aynı olamaz.</span>'
          : `<div class="totals"><div class="tr"><span>${esc(k.ad)}</span><span>${fmtPB(k.tutar, k.para_birimi)} → <b>${fmtPB(num(k.tutar) - t, k.para_birimi)}</b></span></div>
             <div class="tr"><span>${esc(h.ad)}</span><span>${fmtPB(h.tutar, h.para_birimi)} → <b>${fmtPB(num(h.tutar) + ht, h.para_birimi)}</b></span></div></div>
             ${t > num(k.tutar) + 0.005 ? '<div class="tiny" style="color:var(--orange);margin-top:6px">Gönderen hesapta bu kadar para görünmüyor; aktarım yine yapılabilir, bakiye eksiye düşer.</div>' : ''}`;
      };
      $m('#ta-k').onchange = () => { htElle = false; if ($m('#ta-k').value === $m('#ta-h').value) { const d = kasa.find((k) => k.id !== +$m('#ta-k').value); if (d) $m('#ta-h').value = d.id; } guncelle('pb'); };
      $m('#ta-h').onchange = () => { htElle = false; guncelle('pb'); };
      $m('#ta-t').oninput = () => guncelle();
      $m('#ta-kur').oninput = () => { htElle = false; guncelle(); };
      $m('#ta-ht').oninput = () => { htElle = true; guncelle(); };
      guncelle('pb'); setTimeout(() => $m('#ta-t').focus(), 50);
      $m('#ta-ok').onclick = (e) => busy(e.currentTarget, async () => {
        const k = kb(), h = hb(), t = parseNum($m('#ta-t').value);
        if (k.id === h.id) throw new Error('Gönderen ve alan hesap aynı olamaz');
        if (!(t > 0)) throw new Error('Aktarılacak tutarı girin');
        const ht = k.para_birimi === h.para_birimi ? null : parseNum($m('#ta-ht').value);
        if (ht !== null && !(ht > 0)) throw new Error('Alan hesaba geçecek tutarı girin');
        await api.rpc('kasa_transfer', { p_kaynak: k.id, p_hedef: h.id, p_tutar: t, p_hedef_tutar: ht, p_tarih: $m('#ta-d').value || today(), p_aciklama: $m('#ta-a').value.trim() || null });
        m.close(); toast(`${fmtPB(t, k.para_birimi)} aktarıldı: ${k.ad} → ${h.ad}`, 'ok'); render();
      }).catch(fail);
    }
  });
}
function kasaForm(k) {
  modal({
    title: k ? 'Kasa kalemini güncelle' : 'Kasaya para ekle',
    body: `<div class="field"><label>Ad</label><input class="input" id="ks-ad" value="${esc(k?.ad || '')}" placeholder="Örn. Kasa TL, Kasa dolar, Ziraat hesabı"></div>
      ${dovizHtml('ks-dv', k?.para_birimi || 'TRY', k?.kur || '')}
      <p class="tiny" style="margin-top:-6px">Döviz için kur, toplamdaki TL karşılığı içindir; boşsa son kullanılan kur alınır.</p>
      <div class="field"><label>Tutar (<span id="ks-pbs">${PB[k?.para_birimi || 'TRY']}</span>)</label><input class="input" id="ks-t" inputmode="decimal" value="${k ? fmtN(k.tutar) : ''}"></div>
      <div class="field"><label>Açıklama</label><input class="input" id="ks-ac" value="${esc(k?.aciklama || '')}" placeholder="Örn. dükkandaki kasa, ofis kasası, nereden geldiği"></div>
      ${k ? `<p class="tiny" style="margin-top:-6px">Ödeme, tahsilat ve çek tahsilinde bu kasa seçilirse tutar kendiliğinden değişir. Buradan elle değiştirmek sayım düzeltmesi gibidir.</p>
        <div class="section-title" style="margin:10px 0 6px">Son hareketler</div><div id="ks-har"><div class="tiny">Yükleniyor…</div></div>` : ''}`,
    foot: `${k && isAdmin() ? `<button class="btn red" id="ks-del">${icon('trash')}</button>` : ''}${k ? '<button class="btn" id="ks-tr">⇄ Aktar</button>' : ''}<button class="btn" data-close>Vazgeç</button><button class="btn primary" id="ks-ok">Kaydet</button>`,
    onMount: (m) => {
      const dv = bindDoviz(m.el, 'ks-dv', () => { $('#ks-pbs', m.el).textContent = PB[dv.get().pb]; });
      $('#ks-tr', m.el)?.addEventListener('click', async () => { const tum = await api.get('kasa', 'select=*&order=sira.asc,id.asc').catch(() => []); if (tum.length < 2) return toast('Aktarım için en az iki hesap olmalı', 'err'); m.close(); kasaAktar(tum, k.id); });
      if (k) api.get('kasa_hareketleri', `select=*&kasa_id=eq.${k.id}&order=tarih.desc,id.desc&limit=30`).then(async (hs) => {
        // her hareketin kaynagi: cari hareket, odeme plani ya da cek
        const ids = hs.map((h) => h.id).join(','); const kay = {};
        if (ids) {
          const [ch, op, ng] = await Promise.all([
            api.get('cari_hareketler', `select=kasa_hareket_id,cari_id,siparis_id,islem,cariler(unvan)&kasa_hareket_id=in.(${ids})`).catch(() => []),
            api.get('v_odeme_takvimi', `select=kasa_hareket_id,siparis_id,cin_id,cin_siparis_id,cari_id,kategori,fis_no,cin_no,cin_kod,cari_unvan&kasa_hareket_id=in.(${ids})`).catch(() => []),
            api.get('v_nakit_girisleri', `select=kasa_hareket_id,cari_id,cari_unvan,kesideci,tur,belge_no&kasa_hareket_id=in.(${ids})`).catch(() => [])
          ]);
          op.forEach((p) => { const cid = p.cin_id || p.cin_siparis_id; kay[p.kasa_hareket_id] ||= cid && !p.siparis_id ? { h: `#/cin/${cid}`, t: `${p.kategori} · ${cinNo(p.cin_no, p.cin_kod)}` } : p.siparis_id ? { h: `#/siparis/${p.siparis_id}`, t: `Fiş ${p.fis_no || ''} · ${p.cari_unvan || ''}` } : p.cari_id ? { h: `#/cari/${p.cari_id}`, t: p.cari_unvan || p.kategori } : { h: '#/odemeler', t: p.kategori }; });
          ch.forEach((x) => { kay[x.kasa_hareket_id] ||= x.siparis_id ? { h: `#/siparis/${x.siparis_id}`, t: `${x.islem} · ${x.cariler?.unvan || ''}` } : { h: `#/cari/${x.cari_id}`, t: `${x.islem} · ${x.cariler?.unvan || ''}` }; });
          ng.forEach((n) => { kay[n.kasa_hareket_id] ||= n.cari_id ? { h: `#/cari/${n.cari_id}`, t: `${n.tur} · ${n.cari_unvan || n.kesideci || ''}` } : { h: '#/odemeler', t: `${n.tur} · ${n.kesideci || n.belge_no || ''}` }; });
        }
        if (!$('#ks-har', m.el)) return;
        $('#ks-har', m.el).innerHTML = hs.length ? `<div class="list" style="box-shadow:none;border:1px solid var(--line);margin:0">${hs.map((h) => `<div class="row" ${kay[h.id] ? `data-kh="${kay[h.id].h}"` : 'style="cursor:default"'}><div class="main-col"><div class="t" style="font-size:14px">${esc(h.aciklama || h.kaynak || '')}</div><div class="st">${fmtD(h.tarih)}${kay[h.id] ? `<span style="color:var(--accent)">${esc(kay[h.id].t)} ›</span>` : ''}</div><div>${notIk('kasa_hareketleri', h.id)}</div></div><div class="end"><div class="amt" style="color:${num(h.tutar) < 0 ? 'var(--red)' : 'var(--green)'}">${num(h.tutar) > 0 ? '+' : ''}${fmtPB(h.tutar, k.para_birimi)}</div>${h.kaynak === 'transfer' && h.transfer_grup ? `<button class="btn sm" data-tgeri="${h.transfer_grup}" style="margin-top:4px">Geri al</button>` : ''}</div></div>`).join('')}</div>` : '<div class="tiny">Henüz otomatik hareket yok.</div>';
        $$('[data-tgeri]', $('#ks-har', m.el)).forEach((b) => { b.onclick = async (ev) => {
          ev.stopPropagation();
          if (!await confirmBox('Aktarım geri alınsın mı?', 'İki hesaptaki hareket birlikte silinir, bakiyeler eski haline döner.', 'Geri al', true)) return;
          try { await api.rpc('kasa_transfer_geri_al', { p_grup: b.dataset.tgeri }); m.close(); toast('Aktarım geri alındı', 'ok'); render(); } catch (err) { fail(err); }
        }; });
        $$('[data-kh]', $('#ks-har', m.el)).forEach((el) => { el.onclick = () => { m.close(); go(el.dataset.kh); }; });
      }).catch(() => { $('#ks-har', m.el).innerHTML = ''; });
      $('#ks-ok', m.el).onclick = async (e) => {
        const ad = $('#ks-ad', m.el).value.trim(), t = parseNum($('#ks-t', m.el).value);
        if (!ad) return toast('Ad girin', 'err');
        if (isNaN(t)) return toast('Tutar girin', 'err');
        const d = dv.get();
        const row = { ad, para_birimi: d.pb, kur: d.pb !== 'TRY' && d.kur > 0 ? d.kur : null, tutar: t, aciklama: $('#ks-ac', m.el).value.trim() || null, guncelleme: new Date().toISOString() };
        if (row.kur) kurHatirla(d.pb, row.kur);
        try { await busy(e.currentTarget, () => (k ? api.update('kasa', `id=eq.${k.id}`, row) : api.insert('kasa', [row]))); m.close(); toast('Kaydedildi', 'ok'); render(); } catch (err) { fail(err); }
      };
      $('#ks-del', m.el)?.addEventListener('click', async () => {
        if (!await confirmBox('Silinsin mi?', `${esc(k.ad)} kasadan silinecek.`, 'Sil', true)) return;
        try { await api.del('kasa', `id=eq.${k.id}`); m.close(); toast('Silindi', 'ok'); render(); } catch (err) { fail(err); }
      });
    }
  });
}


/* ---------- Odemeler dokumu: donem sonu bakiyesine nasil ulasildigi (ekran, Excel, PDF) ---------- */
function nakitDokumHesap(items, kasa) {
  const bugun = today();
  const kasaTop = kasa.reduce((a, k) => a + kasaTL(k), 0);
  const kim = (p) => p.cari_unvan || p.fabrika_ad || p.kesideci || (p._n && p.tur === 'Platform' ? p.kaynak : '') || '';
  const belge = (p) => (p.fis_no ? `Fiş ${p.fis_no}` : p.cin_no ? cinNo(p.cin_no, p.cin_kod) : p.belge_no || '');
  const grup = (p) => (p._n ? (p.tur === 'Platform' ? `Platform · ${p.kaynak || ''}`.trim() : `${p.tur || 'Çek'} (portföy)`) : p.kategori === 'Müşteri' ? 'Müşteri taksitleri' : p.kategori || 'Diğer');
  const tarihli = items.filter((p) => p.vade).map((p) => ({ p, d: p.vade < bugun ? bugun : p.vade }))
    .sort((a, b) => a.d.localeCompare(b.d) || (a.p.yon === b.p.yon ? 0 : a.p.yon === 'Tahsilat' ? -1 : 1));
  let bak = kasaTop;
  const satir = tarihli.map(({ p, d }) => {
    const tl = tlTahmin(p), gir = p.yon === 'Tahsilat';
    bak += gir ? tl : -tl;
    return { tarih: d, vade: p.vade, gec: p.vade < bugun, yon: gir ? 'Girecek' : 'Çıkacak', grup: grup(p), kim: kim(p), aciklama: p.aciklama || '', belge: belge(p),
      pb: p.para_birimi || 'TRY', tutar: num(p.tutar_hesap), kur: (p.para_birimi || 'TRY') !== 'TRY' && num(p.tutar_hesap) ? Math.round(tl / num(p.tutar_hesap) * 10000) / 10000 : null,
      gir: gir ? tl : 0, cik: gir ? 0 : tl, kalan: bak };
  });
  const top = (yon) => { const o = {}; satir.filter((r) => r.yon === yon).forEach((r) => { const g = o[r.grup] ||= { n: 0, t: 0 }; g.n++; g.t += yon === 'Girecek' ? r.gir : r.cik; }); return Object.entries(o).sort((a, b) => b[1].t - a[1].t); };
  const tarihsiz = items.filter((p) => !p.vade).map((p) => ({ yon: p.yon === 'Tahsilat' ? 'Girecek' : 'Çıkacak', grup: grup(p), kim: kim(p), aciklama: p.aciklama || '', belge: belge(p), tl: tlTahmin(p) }));
  return { bugun, kasa, kasaTop, satir, girecek: top('Girecek'), cikacak: top('Çıkacak'), son: bak, sonTarih: satir.length ? satir[satir.length - 1].tarih : bugun, tarihsiz };
}
function nakitDokum(items, kasa) {
  const D = nakitDokumHesap(items, kasa);
  const tg = D.girecek.reduce((a, [, g]) => a + g.t, 0), tc = D.cikacak.reduce((a, [, g]) => a + g.t, 0);
  const sat = (l, v, cls = '', alt = '') => `<tr><td class="w">${l}${alt ? ` <span class="tiny">${alt}</span>` : ''}</td><td class="r ${cls}"><b>${v}</b></td></tr>`;
  modal({
    title: `Dönem sonu bakiyesi · ${fmtD(D.sonTarih)}`,
    body: `<p class="small muted" style="margin-top:0">Kasadaki paradan başlanır, vadesi gelecek tüm tahsilatlar eklenir, ödemeler düşülür. Vadesi geçmiş kalemler bugüne sayılır; döviz kalemler yaklaşık kurla.</p>
      <div class="table-wrap"><table class="tbl"><tbody>
        ${sat('Kasadaki para (başlangıç)', fmtTL(D.kasaTop), '', `${D.kasa.length} kalem`)}
        ${D.kasa.map((k) => `<tr><td class="w" style="padding-left:22px"><span class="tiny">${esc(k.ad)}</span></td><td class="r tiny">${fmtPB(k.tutar, k.para_birimi)}${k.para_birimi !== 'TRY' ? ` ≈ ${fmtTL(kasaTL(k))}` : ''}</td></tr>`).join('')}
        ${sat('+ Girecekler', '+' + fmtTL(tg), 'zero')}
        ${D.girecek.map(([g, o]) => `<tr class="click" data-grp="Girecek|${esc(g)}"><td class="w" style="padding-left:22px">${esc(g)} <span class="tiny">${o.n} kalem ›</span></td><td class="r zero">+${fmtTL(o.t)}</td></tr>`).join('')}
        ${sat('− Çıkacaklar', '−' + fmtTL(tc), 'pos')}
        ${D.cikacak.map(([g, o]) => `<tr class="click" data-grp="Çıkacak|${esc(g)}"><td class="w" style="padding-left:22px">${esc(g)} <span class="tiny">${o.n} kalem ›</span></td><td class="r pos">−${fmtTL(o.t)}</td></tr>`).join('')}
        <tr><td class="w" style="border-top:2px solid var(--text)"><b>= Dönem sonu (${fmtD(D.sonTarih)})</b></td><td class="r" style="border-top:2px solid var(--text)"><b style="font-size:18px;color:${D.son < 0 ? 'var(--red)' : 'var(--green)'}">${fmtTL(D.son)}</b></td></tr>
      </tbody></table></div>
      ${D.tarihsiz.length ? `<p class="tiny" style="margin:8px 0 0">Tarihi belli olmayan <b>${D.tarihsiz.length}</b> kalem hesaba katılmadı (girecek ${fmtTL(D.tarihsiz.filter((r) => r.yon === 'Girecek').reduce((a, r) => a + r.tl, 0))}, çıkacak ${fmtTL(D.tarihsiz.filter((r) => r.yon === 'Çıkacak').reduce((a, r) => a + r.tl, 0))}); dökümde ayrı listelenir.</p>` : ''}
      <p class="tiny" style="margin:8px 0 0">Her giriş ve çıkışın tek tek yazdığı, satır satır kalan bakiyeli döküm için Excel ya da PDF indirin.</p>`,
    foot: `<button class="btn" id="nd-xl">${icon('download')}Excel</button><button class="btn primary" id="nd-pdf">${icon('print')}PDF</button>`,
    onMount: (m) => {
      const ad = `Nakit-dokumu-${D.bugun}`;
      $$('[data-grp]', m.el).forEach((tr) => (tr.onclick = () => {
        const [yon, g] = tr.dataset.grp.split('|');
        const rs = D.satir.filter((r) => r.yon === yon && r.grup === g);
        const gir = yon === 'Girecek', top = rs.reduce((a, r) => a + (gir ? r.gir : r.cik), 0);
        modal({
          title: `${g} · ${rs.length} kalem`,
          body: `<div class="list" style="box-shadow:none;border:1px solid var(--line);margin:0">${rs.map((r) => `<div class="row" style="cursor:default">
              <div class="main-col"><div class="t" style="font-size:15px">${fmtD(r.vade)}${r.gec ? ' <span class="badge b-red">gecikmiş · bugüne sayıldı</span>' : ''}</div>
                <div class="st">${[r.kim, r.belge, r.aciklama].filter(Boolean).map(esc).join(' · ') || '–'}</div>
                ${r.pb !== 'TRY' ? `<div class="tiny">${fmtPB(r.tutar, r.pb)} × ${fmtN(r.kur)}</div>` : ''}</div>
              <div class="end"><div class="amt ${gir ? 'zero' : 'pos'}">${gir ? '+' : '−'}${fmtTL(gir ? r.gir : r.cik)}</div><div class="tiny">sonra kasada ${fmtTL(r.kalan)}</div></div></div>`).join('')}</div>
            <p class="tiny" style="margin:8px 4px 0">“Sonra kasada”: bu kalemden sonra kasada kalacak tahmini para. Bu listede görünmeyen diğer tahsilat ve ödemeler de (aynı tarihe kadar olanlar) hesaba katılır; bu yüzden iki satır arasındaki fark sadece bu kalem kadar olmayabilir.</p>
            <div class="totals" style="margin-top:10px"><div class="tr big"><span>Toplam</span><span>${gir ? '+' : '−'}${fmtTL(top)}</span></div></div>`,
        });
      }));
      const indir = async (blob, dosya, tip) => {
        const ios = /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
        try { const f = new File([blob], dosya, { type: tip }); if (ios && navigator.canShare && navigator.canShare({ files: [f] })) { await navigator.share({ files: [f], title: dosya }); return; } } catch (e) { if (e.name === 'AbortError') return; }
        const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = dosya; document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1500);
      };
      $('#nd-xl', m.el).onclick = (e) => busy(e.currentTarget, async () => {
        const r2 = (n) => Math.round(n * 100) / 100;
        const ozet = [{ Kalem: 'Kasadaki para (başlangıç)', Tutar: r2(D.kasaTop) }, ...D.kasa.map((k) => ({ Kalem: `   ${k.ad} (${k.para_birimi})`, Tutar: r2(kasaTL(k)) })),
          { Kalem: '+ Girecekler', Tutar: r2(tg) }, ...D.girecek.map(([g, o]) => ({ Kalem: `   ${g} (${o.n} kalem)`, Tutar: r2(o.t) })),
          { Kalem: '− Çıkacaklar', Tutar: r2(-tc) }, ...D.cikacak.map(([g, o]) => ({ Kalem: `   ${g} (${o.n} kalem)`, Tutar: r2(-o.t) })),
          { Kalem: `= Dönem sonu (${fmtD(D.sonTarih)})`, Tutar: r2(D.son) }];
        const detay = [{ Tarih: fmtD(D.bugun), 'Asıl vade': '', Yön: 'Başlangıç', Kategori: 'Kasa', 'Kimden / kime': '', Açıklama: 'Kasadaki para', Belge: '', 'Para birimi': 'TRY', 'Tutar (döviz)': '', Kur: '', 'Girecek (TL)': r2(D.kasaTop), 'Çıkacak (TL)': '', 'Kalan bakiye (TL)': r2(D.kasaTop) },
          ...D.satir.map((r) => ({ Tarih: fmtD(r.tarih), 'Asıl vade': r.gec ? `${fmtD(r.vade)} (gecikmiş)` : fmtD(r.vade), Yön: r.yon, Kategori: r.grup, 'Kimden / kime': r.kim, Açıklama: r.aciklama, Belge: r.belge, 'Para birimi': r.pb,
            'Tutar (döviz)': r.pb !== 'TRY' ? r2(r.tutar) : '', Kur: r.kur ?? '', 'Girecek (TL)': r.gir ? r2(r.gir) : '', 'Çıkacak (TL)': r.cik ? r2(r.cik) : '', 'Kalan bakiye (TL)': r2(r.kalan) }))];
        const gun = []; D.satir.forEach((r) => { const g = gun[gun.length - 1]; if (g && g._d === r.tarih) { g['Girecek (TL)'] = r2(g['Girecek (TL)'] + r.gir); g['Çıkacak (TL)'] = r2(g['Çıkacak (TL)'] + r.cik); g['Kalan bakiye (TL)'] = r2(r.kalan); } else gun.push({ _d: r.tarih, Tarih: fmtD(r.tarih), 'Girecek (TL)': r2(r.gir), 'Çıkacak (TL)': r2(r.cik), 'Kalan bakiye (TL)': r2(r.kalan) }); });
        gun.forEach((g) => delete g._d);
        const sheets = [{ name: 'Özet', rows: ozet }, { name: 'Detay', rows: detay }, { name: 'Günlük', rows: gun }];
        if (D.tarihsiz.length) sheets.push({ name: 'Tarihi belli değil', rows: D.tarihsiz.map((r) => ({ Yön: r.yon, Kategori: r.grup, 'Kimden / kime': r.kim, Açıklama: r.aciklama, Belge: r.belge, 'Tutar (TL)': r2(r.tl) })) });
        await indir(xlsxBlob(sheets), `${ad}.xlsx`, 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
      }).catch(fail);
      $('#nd-pdf', m.el).onclick = (e) => busy(e.currentTarget, async () => { await indir(canvasPdfSayfalar(nakitDokumSayfalar(D, tg, tc)), `${ad}.pdf`, 'application/pdf'); }).catch(fail);
    }
  });
}
function nakitDokumSayfalar(D, tg, tc) {
  const W = 1240, H = 1754, pad = 56, rowH = 44;
  const F = (w, sz) => `${w} ${sz}px -apple-system, "Segoe UI", Roboto, Helvetica, Arial, sans-serif`;
  const sayfalar = []; let cv, x, y;
  const kes = (t, w) => { t = String(t || ''); while (x.measureText(t).width > w && t.length > 3) t = t.slice(0, -2); return t; };
  const C = { tarih: pad, ac: pad + 150, gir: 790, cik: 975, kal: W - pad };
  { const o = document.createElement('canvas').getContext('2d'), rs = [{ gir: D.kasaTop, kalan: D.kasaTop }, ...D.satir];
    const k = kolonYerlestir(o, [
      { sag: C.gir, t: [['GİRECEK', F(700, 19)], ...rs.filter((r) => r.gir).map((r) => [fmtTL(r.gir), F(600, 20)])] },
      { sag: C.cik, t: [['ÇIKACAK', F(700, 19)], ...rs.filter((r) => r.cik).map((r) => [fmtTL(r.cik), F(600, 20)])] },
      { sag: C.kal, t: [['KALAN', F(700, 19)], ...rs.map((r) => [fmtTL(r.kalan), F(700, 20)])] }], 28);
    [C.gir, C.cik, C.kal] = k.sag; C.acW = Math.max(200, k.sol - C.ac); }
  const yeni = () => {
    cv = document.createElement('canvas'); cv.width = W; cv.height = H; x = cv.getContext('2d'); sayfalar.push(cv);
    x.fillStyle = '#fff'; x.fillRect(0, 0, W, H); x.textBaseline = 'middle';
    x.fillStyle = '#16213a'; x.fillRect(0, 0, W, 110); x.fillStyle = '#fff'; x.font = F(800, 38); x.fillText('Nakit Akışı Dökümü', pad, 55);
    x.textAlign = 'right'; x.font = F(600, 22); x.fillStyle = '#c9d2e6'; x.fillText(`${fmtD(D.bugun)} – ${fmtD(D.sonTarih)} · sayfa ${sayfalar.length}`, W - pad, 55); x.textAlign = 'left';
    y = 150;
  };
  const baslik = () => {
    x.fillStyle = '#f1f4f9'; x.fillRect(pad - 10, y - 24, W - 2 * pad + 20, 48); x.fillStyle = '#5b6578'; x.font = F(700, 19);
    x.fillText('TARİH', C.tarih, y); x.fillText('KALEM', C.ac, y); x.textAlign = 'right'; x.fillText('GİRECEK', C.gir, y); x.fillText('ÇIKACAK', C.cik, y); x.fillText('KALAN', C.kal, y); x.textAlign = 'left'; y += 46;
  };
  yeni();
  // ozet
  const oz = (l, v, kalin, girinti) => { x.fillStyle = kalin ? '#16213a' : '#3b4558'; x.font = F(kalin ? 800 : 500, kalin ? 26 : 22); x.fillText(kes(l, Math.min(700, W - 2 * pad - x.measureText(v).width - 40 - (girinti ? 30 : 0))), pad + (girinti ? 30 : 0), y); x.textAlign = 'right'; x.fillText(v, W - pad, y); x.textAlign = 'left'; y += kalin ? 40 : 32; };
  oz('Kasadaki para (başlangıç)', fmtTL(D.kasaTop), true);
  oz('+ Girecekler', '+' + fmtTL(tg), true); D.girecek.forEach(([g, o]) => oz(`${g} · ${o.n} kalem`, '+' + fmtTL(o.t), false, true));
  oz('− Çıkacaklar', '−' + fmtTL(tc), true); D.cikacak.forEach(([g, o]) => oz(`${g} · ${o.n} kalem`, '−' + fmtTL(o.t), false, true));
  x.strokeStyle = '#16213a'; x.lineWidth = 3; x.beginPath(); x.moveTo(pad, y - 14); x.lineTo(W - pad, y - 14); x.stroke(); y += 8;
  oz(`= Dönem sonu (${fmtD(D.sonTarih)})`, fmtTL(D.son), true);
  y += 24; baslik();
  const satirCiz = (r) => {
    if (y > H - 70) { yeni(); baslik(); }
    x.fillStyle = '#16213a'; x.font = F(500, 20); x.fillText(fmtD(r.tarih), C.tarih, y - 8);
    if (r.gec) { x.fillStyle = '#c0392b'; x.font = F(600, 15); x.fillText(`vade ${fmtD(r.vade)}`, C.tarih, y + 13); }
    x.fillStyle = '#16213a'; x.font = F(600, 20); x.fillText(kes([r.grup, r.kim].filter(Boolean).join(' · '), C.acW), C.ac, y - 8);
    const alt = [r.belge, r.aciklama, r.pb !== 'TRY' ? `${fmtPB(r.tutar, r.pb)} × ${fmtN(r.kur)}` : ''].filter(Boolean).join(' · ');
    if (alt) { x.fillStyle = '#7a8496'; x.font = F(500, 15); x.fillText(kes(alt, C.acW), C.ac, y + 13); }
    x.textAlign = 'right'; x.font = F(600, 20);
    if (r.gir) { x.fillStyle = '#1e8a4c'; x.fillText(fmtTL(r.gir), C.gir, y - 8); }
    if (r.cik) { x.fillStyle = '#c0392b'; x.fillText(fmtTL(r.cik), C.cik, y - 8); }
    x.fillStyle = r.kalan < 0 ? '#c0392b' : '#16213a'; x.font = F(700, 20); x.fillText(fmtTL(r.kalan), C.kal, y - 8); x.textAlign = 'left';
    x.strokeStyle = '#e3e7ef'; x.lineWidth = 1.5; x.beginPath(); x.moveTo(pad - 10, y + 24); x.lineTo(W - pad + 10, y + 24); x.stroke();
    y += rowH;
  };
  satirCiz({ tarih: D.bugun, vade: D.bugun, gec: false, grup: 'Başlangıç', kim: 'Kasadaki para', belge: '', aciklama: '', pb: 'TRY', gir: D.kasaTop, cik: 0, kalan: D.kasaTop });
  D.satir.forEach(satirCiz);
  if (D.tarihsiz.length) {
    if (y > H - 160) yeni(); y += 20; x.fillStyle = '#16213a'; x.font = F(800, 24); x.fillText('Tarihi belli olmayan kalemler (bakiyeye katılmadı)', pad, y); y += 40;
    D.tarihsiz.forEach((r) => { if (y > H - 60) yeni(); x.fillStyle = '#3b4558'; x.font = F(500, 19); x.fillText(kes(`${r.yon} · ${r.grup} · ${[r.kim, r.belge, r.aciklama].filter(Boolean).join(' · ')}`, Math.min(900, W - 2 * pad - x.measureText(fmtTL(r.tl)).width - 30)), pad, y); x.textAlign = 'right'; x.fillText(fmtTL(r.tl), W - pad, y); x.textAlign = 'left'; y += 34; });
  }
  return sayfalar;
}
// birden cok sayfali PDF (her sayfa bir canvas, A4)
function canvasPdfSayfalar(cvs) {
  const pw = 595.28, ph = 841.89;
  const obj = ['<< /Type /Catalog /Pages 2 0 R >>', ''];
  const kids = [];
  cvs.forEach((cv) => {
    const jpg = atob(cv.toDataURL('image/jpeg', 0.85).split(',')[1]);
    const n = obj.length + 1; // sayfa nesnesi no
    const icerik = `q ${pw} 0 0 ${ph} 0 0 cm /Im0 Do Q`;
    obj.push(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${pw} ${ph}] /Resources << /XObject << /Im0 ${n + 2} 0 R >> >> /Contents ${n + 1} 0 R >>`);
    obj.push(`<< /Length ${icerik.length} >>\nstream\n${icerik}\nendstream`);
    obj.push(`<< /Type /XObject /Subtype /Image /Width ${cv.width} /Height ${cv.height} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${jpg.length} >>\nstream\n${jpg}\nendstream`);
    kids.push(`${n} 0 R`);
  });
  obj[1] = `<< /Type /Pages /Kids [${kids.join(' ')}] /Count ${cvs.length} >>`;
  let s = '%PDF-1.4\n%\xE2\xE3\xCF\xD3\n'; const off = [];
  obj.forEach((o, i) => { off.push(s.length); s += `${i + 1} 0 obj\n${o}\nendobj\n`; });
  const xr = s.length;
  s += `xref\n0 ${obj.length + 1}\n0000000000 65535 f \n${off.map((o) => String(o).padStart(10, '0') + ' 00000 n \n').join('')}trailer\n<< /Size ${obj.length + 1} /Root 1 0 R >>\nstartxref\n${xr}\n%%EOF`;
  const b = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) b[i] = s.charCodeAt(i) & 255;
  return new Blob([b], { type: 'application/pdf' });
}

/* Gunluk nakit tablosu: kasa + gelecekler | odenecekler | kalan bakiye */
function gunlukNakit(items, kasaTop) {
  const bugun = today();
  const B = {};
  items.forEach((p) => { if (!p.vade) return; const d = p.vade < bugun ? bugun : p.vade; const o = B[d] ||= { g: 0, c: 0, gec: false }; if (p.vade < bugun) o.gec = true; if (p.yon === 'Tahsilat') o.g += tlTahmin(p); else o.c += tlTahmin(p); });
  const gunler = Object.keys(B).sort();
  if (!gunler.length) return '';
  const GUN = ['Paz', 'Pzt', 'Sal', 'Çar', 'Per', 'Cum', 'Cmt'];
  let bak = kasaTop, enDusuk = { v: kasaTop, d: bugun }, ilkEksi = null;
  const satir = gunler.map((d) => {
    const o = B[d]; bak += o.g - o.c;
    if (bak < enDusuk.v) enDusuk = { v: bak, d };
    if (bak < -0.005 && !ilkEksi) ilkEksi = { d, v: bak };
    return `<tr class="click" data-gd="${d}"><td class="w"><b>${fmtD(d)}</b> <span class="tiny">${GUN[new Date(d + 'T12:00:00').getDay()]}${d === bugun ? ' · bugün' : ''}${o.gec ? ' · gecikmişler dahil' : ''}</span></td>
      <td class="r zero" data-l="Girecek">${o.g ? '+' + fmtTL(o.g) : '–'}</td>
      <td class="r pos" data-l="Çıkacak">${o.c ? '−' + fmtTL(o.c) : '–'}</td>
      <td class="r" data-l="Kalan"><b style="color:${bak < -0.005 ? 'var(--red)' : 'var(--green)'}">${fmtTL(bak)}</b></td></tr>`;
  }).join('');
  return `<div class="card" style="padding-bottom:6px"><h2>Günlük nakit durumu <span class="tiny" style="text-transform:none;letter-spacing:0;font-weight:500">· kasadaki para + gelecekler − ödenecekler, gün gün</span></h2>
    <div class="kpis" style="margin-bottom:10px">
      <div class="kpi"><div class="l">Bugün kasada</div><div class="v num">${fmtTL(kasaTop)}</div></div>
      <div class="kpi ${enDusuk.v < 0 ? 'red' : 'green'}"><div class="l">En düşük bakiye</div><div class="v num">${fmtTL(enDusuk.v)}</div><div class="s">${fmtD(enDusuk.d)}</div></div>
      <div class="kpi ${ilkEksi ? 'orange' : 'green'}"><div class="l">${ilkEksi ? 'İlk eksiye düşüş' : 'Eksiye düşüş'}</div><div class="v num">${ilkEksi ? fmtD(ilkEksi.d) : 'Yok'}</div><div class="s">${ilkEksi ? fmtTL(ilkEksi.v) : 'tüm dönem artıda'}</div></div>
      <div class="kpi purple" id="gn-ds" style="cursor:pointer" title="Nasıl hesaplandı?"><div class="l">Dönem sonu ›</div><div class="v num">${fmtTL(bak)}</div><div class="s">${fmtD(gunler[gunler.length - 1])} · nasıl hesaplandı?</div></div>
    </div>
    <div class="chips" id="gn-gor" style="margin-bottom:8px">${[['takvim', 'Takvim'], ['liste', 'Liste']].map(([k, t]) => `<button class="chip ${gnGorunum() === k ? 'on' : ''}" data-gng="${k}">${t}</button>`).join('')}</div>
    <div id="gn-takvim" ${gnGorunum() === 'takvim' ? '' : 'hidden'}></div>
    <div class="table-wrap" id="gn-liste" style="max-height:520px;overflow:auto" ${gnGorunum() === 'liste' ? '' : 'hidden'}><table class="tbl stack" id="gn-tab"><thead><tr><th>Tarih</th><th class="r">Girecek (kasa + çek + platform + taksit)</th><th class="r">Çıkacak (ödemeler)</th><th class="r">Kalan bakiye</th></tr></thead>
      <tbody><tr><td class="w"><b>Başlangıç</b> <span class="tiny">kasadaki para</span></td><td class="r zero" data-l="Kasa">${fmtTL(kasaTop)}</td><td class="r" data-l="">–</td><td class="r" data-l="Kalan"><b>${fmtTL(kasaTop)}</b></td></tr>${satir}</tbody></table></div>
    <p class="tiny" style="margin:6px 2px">Bir güne / satıra dokununca o günün kalemleri hemen aşağıda gösterilir. Döviz kalemler yaklaşık kurla. Vadesi geçmiş kalemler bugüne sayılır.</p>
    <div id="gn-gun"></div></div>`;
}
// Gunluk nakit: takvim gorunumu (her gun: girecek, cikacak, gun sonu kalan bakiye)
const gnGorunum = () => (yerelAl('od_gn_gor', 'takvim') === 'liste' ? 'liste' : 'takvim');
function gnTakvimCiz(items, kasaTop, gunSec, gecmis = []) {
  const el = $('#gn-takvim'); if (!el) return;
  const bugun = today(), B = {}, G = {};
  // gecmis gunler: o gun gerceklesen (odenen / tahsil edilen) tutarlar; bugun icin de gosterilir
  gecmis.forEach((p) => { if (!p._gt || p._gt > bugun) return; const o = G[p._gt] ||= { g: 0, c: 0, n: 0 }; o.n++; if (p.yon === 'Tahsilat') o.g += tlTahmin(p); else o.c += tlTahmin(p); });
  const gecIlkAy = Object.keys(G).sort()[0]?.slice(0, 7) || bugun.slice(0, 7);
  items.forEach((p) => { if (!p.vade) return; const d = p.vade < bugun ? bugun : p.vade; const o = B[d] ||= { g: 0, c: 0, n: 0, gec: false }; o.n++; if (p.vade < bugun) o.gec = true; if (p.yon === 'Tahsilat') o.g += tlTahmin(p); else o.c += tlTahmin(p); });
  const gunler = Object.keys(B).sort();
  const ui = state.ui.odeme ||= {}; let ay = ui.gnAy || bugun.slice(0, 7);
  const [y, m] = ay.split('-').map(Number), ilk = new Date(y, m - 1, 1), bas = new Date(ilk); bas.setDate(1 - ((ilk.getDay() + 6) % 7));
  const iso = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  // gun sonu bakiye: kasa + o gune kadarki tum girecek - cikacaklar (bugunden itibaren)
  let bak = kasaTop, gi = 0; const bakiye = {};
  const kisa = (v) => { const a = Math.abs(v); return a >= 1e6 ? `${(a / 1e6).toLocaleString('tr-TR', { maximumFractionDigits: 2 })} mn` : a >= 1e3 ? `${(a / 1e3).toLocaleString('tr-TR', { maximumFractionDigits: a >= 1e5 ? 0 : 1 })} bin` : a.toLocaleString('tr-TR', { maximumFractionDigits: 0 }); };
  const hucre = [];
  let ayGel = 0, ayGit = 0, ayGelG = 0, ayGitG = 0;
  for (let i = 0; i < 42; i++) {
    const d = new Date(bas); d.setDate(bas.getDate() + i); const k = iso(d);
    while (gi < gunler.length && gunler[gi] <= k) { const o = B[gunler[gi]]; bak += o.g - o.c; gi++; }
    if (k >= bugun) bakiye[k] = bak;
    const o = B[k], go = G[k], diger = d.getMonth() !== m - 1;
    if (o && !diger) { ayGel += o.g; ayGit += o.c; }
    if (go && !diger && k < bugun) { ayGelG += go.g; ayGitG += go.c; }
    hucre.push(`<div class="gn-g ${diger ? 'diger' : ''} ${k === bugun ? 'bugun' : ''} ${k < bugun ? 'gecmis' : ''} ${o || go ? 'var' : ''} ${k === (ui.gnSec || bugun) ? 'sec' : ''}" data-gd="${k}">
      <div class="gn-no">${d.getDate()}</div>
      ${k < bugun && go ? `${go.g ? `<div class="gn-t gel gerc" title="Tahsil edilen ${fmtTL(go.g)}">✓+${kisa(go.g)}</div>` : ''}${go.c ? `<div class="gn-t git gerc" title="Ödenen ${fmtTL(go.c)}">✓−${kisa(go.c)}</div>` : ''}` : ''}
      ${o?.g ? `<div class="gn-t gel" title="Girecek ${fmtTL(o.g)}">+${kisa(o.g)}</div>` : ''}${o?.c ? `<div class="gn-t git" title="Çıkacak ${fmtTL(o.c)}">−${kisa(o.c)}</div>` : ''}
      ${k >= bugun && (o || d.getDay() === 0 || k === bugun) ? `<div class="gn-k ${bak < -0.005 ? 'eksi' : ''}" title="Gün sonu kalan ${fmtTL(bak)}">${bak < -0.005 ? '−' : ''}${kisa(bak)}</div>` : ''}
      ${o?.gec ? '<div class="gn-gec" title="Vadesi geçmiş kalemler dahil">!</div>' : ''}</div>`);
  }
  const ayAd = `${AY_AD[m - 1]} ${y}`;
  const ayBas = gunler.length ? gunler[0].slice(0, 7) : bugun.slice(0, 7), aySon = gunler.length ? gunler[gunler.length - 1].slice(0, 7) : bugun.slice(0, 7);
  const buAy = ay === bugun.slice(0, 7);
  el.innerHTML = `<div class="gn-ust"><div class="aj-seg sm aj-ay-sec"><button data-gna="-1" ${ay <= gecIlkAy ? 'disabled' : ''} title="Önceki ay">${icon('back')}</button><button data-gna="0" class="${buAy ? '' : 'aj-ay-diger'}" title="${buAy ? 'Bu ay' : 'Bugüne dön'}">${ayAd}${buAy ? '' : ' · bugüne dön'}</button><button data-gna="1" ${ay >= aySon ? 'disabled' : ''} title="Sonraki ay" style="transform:scaleX(-1)">${icon('back')}</button></div>
      <span class="tiny">${ay < bugun.slice(0, 7) ? 'Gerçekleşen' : 'Bu ay'} <span style="color:var(--green)">+${fmtTL(ay < bugun.slice(0, 7) ? ayGelG : ayGel)}</span> · <span style="color:var(--orange)">−${fmtTL(ay < bugun.slice(0, 7) ? ayGitG : ayGit)}</span>${ay === bugun.slice(0, 7) && (ayGelG || ayGitG) ? ` · <span title="Bu ay bugüne kadar gerçekleşen">gerçekleşen ✓+${fmtTL(ayGelG)} / −${fmtTL(ayGitG)}</span>` : ''}</span></div>
    <div class="gn-takvim"><div class="gn-bas">${['Pzt', 'Sal', 'Çar', 'Per', 'Cum', 'Cmt', 'Paz'].map((g) => `<div>${g}</div>`).join('')}</div><div class="gn-grid">${hucre.join('')}</div></div>
    <div class="gn-lej tiny"><span><i class="gel"></i>girecek</span><span><i class="git"></i>çıkacak</span><span>✓ geçmiş günlerde: ödenen / tahsil edilen</span><span><i class="kal"></i>gün sonu kalan bakiye (kasa dahil)</span>${ayBas < bugun.slice(0, 7) ? '' : ''}</div>`;
  el.onclick = (e) => {
    const a = e.target.closest('[data-gna]'); if (a) { const v = +a.dataset.gna; if (!v) { ui.gnAy = bugun.slice(0, 7); ui.gnSec = bugun; gunSec && gunSec(bugun); } else { const t = new Date(y, m - 1 + v, 1); ui.gnAy = `${t.getFullYear()}-${String(t.getMonth() + 1).padStart(2, '0')}`; } gnTakvimCiz(items, kasaTop, gunSec, gecmis); return; }
    const g = e.target.closest('[data-gd]'); if (!g) return;
    ui.gnSec = g.dataset.gd; $$('.gn-g.sec', el).forEach((x) => x.classList.remove('sec')); g.classList.add('sec');
    gunSec && gunSec(ui.gnSec, true);
  };
}

/* ------------------------------------------------------------------ */
/* Giderler: gider defteri + sabit giderler                             */
/* Giderler odeme_plani'nda tutulur (kaynak 'Gider'): odenmemisler Odemeler'de ve nakit akisinda gorunur, */
/* odenince secilen kasadan duser. Sabit giderler her ay icin otomatik odeme satiri uretir (6 ay ileri). */
/* ------------------------------------------------------------------ */
const GIDER_KAT = ['Kira', 'Maaş / SGK', 'Elektrik / su / doğalgaz', 'İnternet / telefon', 'Yakıt / araç', 'Yemek', 'Kargo / ambalaj', 'Reklam', 'Muhasebe', 'Banka / POS komisyonu', 'Vergi', 'Ofis / kırtasiye', 'Bakım / onarım', 'Diğer'];
const GIDER_OS = ['Nakit', 'Havale / EFT', 'Kredi kartı', 'Diğer'];
const GELIR_KAT = ['Kira geliri', 'Faiz / getiri', 'Komisyon', 'Hizmet geliri', 'Diğer'];
// Odemeler'deki genel kategori (veritabanindaki gider_plan_kategori ile ayni)
const giderPlanKat = (k) => (k === 'Kira' ? 'Kira' : ['Maaş / SGK', 'Maaş'].includes(k) ? 'Maaş' : ['Vergi', 'Vergi / SGK'].includes(k) ? 'Vergi / SGK'
  : ['Elektrik / su / doğalgaz', 'İnternet / telefon', 'Fatura / abonelik'].includes(k) ? 'Fatura / abonelik' : k === 'Kredi' ? 'Kredi' : 'Diğer');
// eski (gider defterinden once girilmis) kira/maas/vergi/fatura odemeleri de defterde gorunur
const GIDER_ESKI = { Kira: 'Kira', Maaş: 'Maaş / SGK', 'Vergi / SGK': 'Vergi', 'Fatura / abonelik': 'Elektrik / su / doğalgaz' };
const giderKat = (p) => p.gider_kategori || GIDER_ESKI[p.kategori] || p.kategori;
const giderTarih = (p) => (p.odendi ? p.odeme_tarihi || p.vade_tarihi : p.vade_tarihi);
// toplamlar (ozet, kategori, planlanan, sabit aylik) dovizli kalemlerde BUGUNUN TCMB kuruyla hesaplanir
const giderTL = (p) => Math.round(num(p.tutar) * (p.para_birimi === 'TRY' ? 1 : guncelKur(p.para_birimi) || num(p.odenen_kur || p.kur) || 1) * 100) / 100;
// dovizli kalemin altinda: bugunku karsiligi, odendiyse odeme gunu kuruyla karsiligi
const giderDvz = (p) => (p.para_birimi === 'TRY' ? '' : `<div class="tiny">≈ ${fmtTL(giderTL(p))} bugünkü kur${p.odendi && num(p.odenen_kur) ? ` · ödeme günü ${fmtK(p.odenen_kur)} → ${fmtTL(num(p.tutar) * num(p.odenen_kur))}` : ''}</div>`);
// belirli bir gunun TCMB doviz satis kuru (hafta sonu / tatilde onceki is gunu)
const tcmbGecmisOn = {};
async function tcmbGecmis(tarih, pb) {
  if (pb === 'TRY') return { kur: 1, kaynak_tarih: tarih };
  const k = `${tarih}|${pb}`; if (tcmbGecmisOn[k]) return tcmbGecmisOn[k];
  const r = await (await api.raw('functions/v1/tcmb-gecmis', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ tarih, pb }) })).json();
  if (!(num(r.kur) > 0)) throw new Error(r.hata || 'TCMB kuru alınamadı');
  if (tarih < today()) tcmbGecmisOn[k] = r;
  return r;
}
const GG_SEC = 'id,yon,kategori,gider_kategori,aciklama,tutar,para_birimi,kur,odenen_kur,vade_tarihi,odendi,odeme_tarihi,odeme_sekli,faturali,sabit_gider_id,kasa_hareket_id,kaynak,gider_link_id';
const giderSorgu = () => api.get('odeme_plani', `select=${GG_SEC}&yon=eq.${encodeURIComponent('Ödeme')}&gider_link_id=is.null&siparis_id=is.null&cin_siparis_id=is.null&cari_id=is.null&tetik=eq.Tarih&or=${encodeURIComponent('(kaynak.eq.Gider,kategori.in.("Kira","Maaş","Vergi / SGK","Fatura / abonelik"))')}&order=vade_tarihi.desc,id.desc&limit=5000`);
const gelirSorgu = () => api.get('odeme_plani', `select=${GG_SEC}&yon=eq.Tahsilat&kaynak=eq.Gelir&order=vade_tarihi.desc,id.desc&limit=5000`);

async function viewGiderler() {
  const ui = state.ui.gider ||= { tab: 'defter', ay: today().slice(0, 7) };
  const gelir = ui.tab === 'gelir';
  topbar('Gelir / Gider', { back: !wideScr(), actions: `<button class="tb-btn" id="gd-yeni">${icon('plus')}${ui.tab === 'sabit' ? 'Sabit kalem' : gelir ? 'Gelir ekle' : 'Gider ekle'}</button>` });
  const [liste, sabitler, gelirler0, gLinkler] = await Promise.all([gelir ? gelirSorgu() : giderSorgu(), api.get('sabit_giderler', 'select=*&order=aktif.desc,gun.asc,id.asc'), ui.tab === 'plan' ? gelirSorgu() : [],
    isAdmin() ? api.get('gider_linkleri', 'select=id,ad').catch(() => []) : []]);
  const kimAd = (p) => (p.gider_link_id ? gLinkler.find((x) => x.id === p.gider_link_id)?.ad || 'link' : '');
  const sa = sabitler.filter((s) => s.aktif).length;
  const sekme = `<div class="chips" id="gd-tab" style="margin-bottom:10px">${[['defter', 'Gider Defteri'], ['gelir', 'Gelir Defteri'], ['sabit', `Sabit Gelir / Gider${sa ? ` · ${sa}` : ''}`], ['plan', 'Planlanan'], ['ev', 'Gizem Ev Planlama']].map(([k, t]) => `<button class="chip ${ui.tab === k ? 'on' : ''}" data-t="${k}">${t}</button>`).join('')}</div>`;
  $('#gd-yeni').onclick = () => (ui.tab === 'sabit' ? sabitGiderForm(null, render) : giderForm(null, render, { gelir }));

  if (ui.tab === 'plan') {
    // odenmemis tum gider ve gelirler, ay ay (vadesi gecmisler bu aya sayilir)
    const b0 = today(), a0 = b0.slice(0, 7);
    const hepsi = [...liste, ...gelirler0].filter((p) => !p.odendi && p.vade_tarihi);
    const ay = (p) => (p.vade_tarihi < a0 + '-01' ? a0 : p.vade_tarihi.slice(0, 7));
    const aylar = [...new Set(hepsi.map(ay))].sort();
    const ayAd = (a) => `${AY_AD[+a.slice(5) - 1]} ${a.slice(0, 4)}`;
    const gTop = hepsi.filter((p) => p.yon !== 'Tahsilat').reduce((t, p) => t + giderTL(p), 0), lTop = hepsi.filter((p) => p.yon === 'Tahsilat').reduce((t, p) => t + giderTL(p), 0);
    const kalem = (p) => { const gl = p.yon === 'Tahsilat', gec = p.vade_tarihi < b0; return `<div class="row" data-pl="${p.id}">
      <div class="main-col"><div class="t">${esc(p.aciklama || giderKat(p))} <span class="badge">${esc(giderKat(p))}</span>${p.sabit_gider_id ? ' <span class="badge b-purple">Sabit</span>' : ''}</div>
        <div class="st"><span style="color:${gec ? 'var(--red)' : 'var(--text-2)'}">${gec ? 'Gecikti · ' : ''}${fmtD(p.vade_tarihi)}</span> · ${gl ? 'gelir' : 'gider'}</div></div>
      <div class="end"><div class="amt" style="color:${gl ? 'var(--green)' : 'var(--orange)'}">${gl ? '+' : '−'}${p.para_birimi !== 'TRY' ? fmtPB(p.tutar, p.para_birimi) : fmtTL(p.tutar)}</div>${giderDvz(p)}<button class="btn sm green" data-plo="${p.id}">${gl ? 'Tahsil edildi' : 'Ödendi'}</button></div></div>`; };
    $('#view').innerHTML = `${sekme}
      <div class="kpis">
        <div class="kpi orange"><div class="l">Planlanan gider</div><div class="v num">${fmtTL(gTop)}</div><div class="s">${hepsi.filter((p) => p.yon !== 'Tahsilat').length} kalem</div></div>
        <div class="kpi green"><div class="l">Planlanan gelir</div><div class="v num">${fmtTL(lTop)}</div><div class="s">${hepsi.filter((p) => p.yon === 'Tahsilat').length} kalem</div></div>
        <div class="kpi ${lTop - gTop >= 0 ? 'green' : 'red'}"><div class="l">Net</div><div class="v num">${fmtTL(lTop - gTop)}</div><div class="s">gelir − gider</div></div>
      </div>
      <p class="tiny" style="margin:0 4px 10px">Henüz ödenmemiş / tahsil edilmemiş tüm gelir ve giderler; sabit kalemler 6 ay ileriye kadar. Aynı kalemler Ödemeler’de ve aylık nakit akışında da görünür.</p>
      ${aylar.length ? aylar.map((a) => { const k = hepsi.filter((p) => ay(p) === a).sort((x, y) => String(x.vade_tarihi).localeCompare(String(y.vade_tarihi)));
        const g = k.filter((p) => p.yon !== 'Tahsilat').reduce((t, p) => t + giderTL(p), 0), l = k.filter((p) => p.yon === 'Tahsilat').reduce((t, p) => t + giderTL(p), 0);
        return `<div class="section-title">${ayAd(a)} <span class="tiny" style="text-transform:none;letter-spacing:0;font-weight:500">· gider ${fmtTL(g)}${l ? ` · gelir ${fmtTL(l)}` : ''}</span></div><div class="list">${k.map(kalem).join('')}</div>`; }).join('')
        : '<div class="card empty">Planlanan gelir ya da gider yok.</div>'}`;
    const bul = (id) => hepsi.find((p) => p.id === id);
    $$('#gd-tab .chip').forEach((b) => (b.onclick = () => { if (b.dataset.t === 'ev') return go('#/ev-planlama'); ui.tab = b.dataset.t; render(); }));
    $$('[data-pl]').forEach((r) => r.addEventListener('click', (e) => { if (e.target.closest('button')) return; giderForm(bul(+r.dataset.pl), render); }));
    $$('[data-plo]').forEach((b) => (b.onclick = () => giderForm(bul(+b.dataset.plo), render, { ode: true })));
    return;
  }

  if (ui.tab === 'sabit') {
    // her sabit kalemin bu ayki (ve gecikmis) odeme satiri: durum + Ödendi / Tahsil edildi dugmesi
    const ayB = today().slice(0, 8) + '01', ayS = (() => { const d = new Date(ayB + 'T12:00:00'); d.setMonth(d.getMonth() + 1); d.setDate(0); return d.toISOString().slice(0, 10); })();
    const buAy = await api.get('odeme_plani', `select=${GG_SEC}&sabit_gider_id=not.is.null&or=${encodeURIComponent(`(and(vade_tarihi.gte.${ayB},vade_tarihi.lte.${ayS}),and(odendi.is.false,vade_tarihi.lt.${ayB}))`)}&order=vade_tarihi.asc`).catch(() => []);
    const durumS = (s) => buAy.filter((p) => p.sabit_gider_id === s.id).map((p) => { const gl = p.yon === 'Tahsilat', gec = !p.odendi && p.vade_tarihi < today();
      return `<div class="st" style="margin-top:4px">${p.odendi ? `<span style="color:var(--green)">✓ ${fmtD(giderTarih(p))} ${gl ? 'tahsil edildi' : 'ödendi'}</span>` : `<span style="color:${gec ? 'var(--red)' : 'var(--orange)'}">${gec ? 'Gecikti · ' : ''}${fmtD(p.vade_tarihi)} ${gl ? 'tahsil edilecek' : 'ödenecek'}</span> <button class="btn sm green" data-sgo="${p.id}" style="margin-left:6px">${gl ? 'Tahsil edildi' : 'Ödendi'}</button>`}</div>`; }).join('');
    const ak = sabitler.filter((s) => s.aktif);
    const sTL = (s) => num(s.tutar) * (s.para_birimi && s.para_birimi !== 'TRY' ? guncelKur(s.para_birimi) || 1 : 1);
    const gid = ak.filter((s) => s.yon !== 'Tahsilat').reduce((a, s) => a + sTL(s), 0), gel = ak.filter((s) => s.yon === 'Tahsilat').reduce((a, s) => a + sTL(s), 0);
    const ek = (g) => ([1, 5, 8, 11, 12, 15, 18, 21, 22, 25, 28, 31].includes(g) ? 'i' : [3, 4, 13, 14, 23, 24].includes(g) ? 'ü' : [6, 16, 26].includes(g) ? 'sı' : [9, 10, 19, 20, 29, 30].includes(g) ? 'u' : 'si');
    const satirS = (s) => `<div class="row" data-sg="${s.id}" ${s.aktif ? '' : 'style="opacity:.55"'}>
        <div class="main-col"><div class="t">${esc(s.ad)} <span class="badge">${esc(s.kategori)}</span>${s.faturali ? ' <span class="badge b-blue">Faturalı</span>' : ''}${s.aktif ? '' : ' <span class="badge">Pasif</span>'}</div>
          <div class="st">Her ayın ${s.gun}’${ek(s.gun)} · ${fmtD(s.baslangic).slice(3)} başlangıç${s.bitis ? ` · ${fmtD(s.bitis)} bitiş` : ''}${s.aciklama ? ` · ${esc(s.aciklama)}` : ''}</div>${s.aktif ? durumS(s) : ''}</div>
        <div class="end"><div class="amt" style="color:${s.yon === 'Tahsilat' ? 'var(--green)' : 'var(--text)'}">${s.yon === 'Tahsilat' ? '+' : ''}${fmtPB(s.tutar, s.para_birimi || 'TRY')}</div><div class="tiny">aylık${s.para_birimi && s.para_birimi !== 'TRY' ? ` · ≈ ${fmtTL(sTL(s))}` : ''}</div></div></div>`;
    const gelirler = sabitler.filter((s) => s.yon === 'Tahsilat'), giderler = sabitler.filter((s) => s.yon !== 'Tahsilat');
    $('#view').innerHTML = `${sekme}
      <div class="card"><div class="kpis" style="margin:0">
        <div class="kpi green"><div class="l">Aylık sabit gelir</div><div class="v num">${fmtTL(gel)}</div><div class="s">${ak.filter((s) => s.yon === 'Tahsilat').length} kalem</div></div>
        <div class="kpi orange"><div class="l">Aylık sabit gider</div><div class="v num">${fmtTL(gid)}</div><div class="s">${ak.filter((s) => s.yon !== 'Tahsilat').length} kalem</div></div>
        <div class="kpi ${gel - gid >= 0 ? 'green' : 'red'}"><div class="l">Net (aylık)</div><div class="v num">${fmtTL(gel - gid)}</div><div class="s">sabit gelir − sabit gider</div></div></div>
      <p class="tiny" style="margin:10px 2px 0">Dövizli kalemler toplamlarda bugünkü TCMB kuruyla hesaplanır. Sabit gelir ve giderler önümüzdeki 6 ay için <b>Ödemeler</b>’e kendiliğinden eklenir ve aylık nakit akışında görünür; her ay yeni ay eklenir. Ödeyince / tahsil edince “ödendi” ya da “tahsil edildi” yapın, seçtiğiniz kasaya işlenir.</p></div>
      ${sabitler.length ? '' : '<div class="card empty">Henüz sabit kalem yok. Sağ üstteki “Sabit kalem” ile kira geliri, kira, maaş, internet gibi her ay tekrarlayan gelir ve giderlerinizi ekleyin.</div>'}
      ${gelirler.length ? `<div class="section-title">Sabit gelirler</div><div class="list">${gelirler.map(satirS).join('')}</div>` : ''}
      ${giderler.length ? `<div class="section-title">Sabit giderler</div><div class="list">${giderler.map(satirS).join('')}</div>` : ''}`;
    $$('#gd-tab .chip').forEach((b) => (b.onclick = () => { if (b.dataset.t === 'ev') return go('#/ev-planlama'); ui.tab = b.dataset.t; render(); }));
    $$('[data-sg]').forEach((r) => r.addEventListener('click', (e) => { if (e.target.closest('button')) return; sabitGiderForm(sabitler.find((s) => s.id === +r.dataset.sg), render); }));
    $$('[data-sgo]').forEach((b) => (b.onclick = () => giderForm(buAy.find((p) => p.id === +b.dataset.sgo), render, { ode: true })));
    return;
  }

  // ---- gider defteri / gelirler: sabit kalemler burada listelenmez (Sabit sekmesinde ve Planlanan'da) ----
  const sabitKalem = liste.filter((p) => p.sabit_gider_id);
  liste.splice(0, liste.length, ...liste.filter((p) => !p.sabit_gider_id));
  const bugun = today(), ay0 = bugun.slice(0, 7);
  const aylar = [...new Set([ay0, ...liste.map((p) => String(giderTarih(p) || '').slice(0, 7)).filter(Boolean)])].sort().reverse();
  if (!aylar.includes(ui.ay)) ui.ay = ay0;
  const ayAd = (a) => `${AY_AD[+a.slice(5) - 1]} ${a.slice(0, 4)}`;
  const onceki = (a) => { const d = new Date(a + '-15T12:00:00'); d.setMonth(d.getMonth() - 1); return d.toISOString().slice(0, 7); };
  const ayda = (a) => liste.filter((p) => String(giderTarih(p) || '').slice(0, 7) === a);
  const sec = ayda(ui.ay);
  // bu ay gorunurken vadesi gecmis odenmemisler de ust tarafta gosterilir
  const gecikmis = ui.ay === ay0 ? liste.filter((p) => !p.odendi && p.vade_tarihi && p.vade_tarihi < ay0 + '-01') : [];
  const odenen = sec.filter((p) => p.odendi), bekleyen = [...gecikmis, ...sec.filter((p) => !p.odendi)].sort((a, b) => String(a.vade_tarihi).localeCompare(String(b.vade_tarihi)));
  const top = (a) => a.reduce((t, p) => t + giderTL(p), 0);
  const odT = top(odenen), bkT = top(bekleyen), gecT = top(ayda(onceki(ui.ay)).filter((p) => p.odendi));
  const fark = gecT > 0 ? ((odT - gecT) / gecT) * 100 : null;
  const fatT = top(odenen.filter((p) => p.faturali));
  const kat = {}; [...odenen, ...sec.filter((p) => !p.odendi)].forEach((p) => { const k = giderKat(p); kat[k] = (kat[k] || 0) + giderTL(p); });
  const katS = Object.entries(kat).sort((a, b) => b[1] - a[1]), katMax = Math.max(1, ...katS.map((x) => x[1])), katTop = katS.reduce((a, x) => a + x[1], 0) || 1;
  const satir = (p) => {
    const gec = !p.odendi && p.vade_tarihi < bugun;
    return `<div class="row" data-gd="${p.id}">
      <div class="main-col"><div class="t">${esc(p.aciklama || giderKat(p))} <span class="badge">${esc(giderKat(p))}</span>${p.faturali ? ' <span class="badge b-blue">Faturalı</span>' : ''}${p.sabit_gider_id ? ' <span class="badge b-purple">Sabit</span>' : ''}</div>
        <div class="st">${kimAd(p) ? `<span class="badge b-orange" style="margin-right:4px">${esc(kimAd(p))} girdi</span>` : ''}${p.odendi ? `${fmtD(giderTarih(p))} ${gelir ? 'tahsil edildi' : 'ödendi'}${p.odeme_sekli ? ` · ${esc(p.odeme_sekli)}` : ''}${p.kasa_hareket_id ? (gelir ? ' · kasaya girdi' : ' · kasadan düştü') : ''}` : `<span style="color:${gec ? 'var(--red)' : 'var(--orange)'}">${gec ? 'Gecikti · ' : ''}Vade ${fmtD(p.vade_tarihi)}</span>`}</div></div>
      <div class="end"><div class="amt" style="color:${!p.odendi ? 'var(--orange)' : gelir ? 'var(--green)' : 'var(--text)'}">${gelir ? '+' : ''}${p.para_birimi !== 'TRY' ? fmtPB(p.tutar, p.para_birimi) : fmtTL(p.tutar)}</div>${giderDvz(p)}${p.odendi ? '' : `<button class="btn sm green" data-gode="${p.id}">${gelir ? 'Tahsil edildi' : 'Ödendi'}</button>`}</div></div>`;
  };
  $('#view').innerHTML = `${sekme}
    <div class="toolbar" style="margin-bottom:10px;gap:8px;flex-wrap:wrap"><select class="input" id="gd-ay" style="max-width:220px">${aylar.map((a) => `<option value="${a}" ${a === ui.ay ? 'selected' : ''}>${ayAd(a)}</option>`).join('')}</select></div>
    <div class="kpis">
      <div class="kpi ${gelir ? 'green' : ''}"><div class="l">${ayAd(ui.ay)} · ${gelir ? 'tahsil edilen' : 'ödenen'}</div><div class="v num">${fmtTL(odT)}</div><div class="s">${odenen.length} kalem</div></div>
      <div class="kpi orange"><div class="l">${gelir ? 'Tahsil edilecek' : 'Ödenecek'}${gecikmis.length ? ' (gecikmiş dahil)' : ''}</div><div class="v num">${fmtTL(bkT)}</div><div class="s">${bekleyen.length} kalem</div></div>
      <div class="kpi ${fark === null ? '' : (fark > 0) !== gelir ? 'red' : 'green'}"><div class="l">Geçen aya göre</div><div class="v num">${fark === null ? '–' : `${fark > 0 ? '+' : '−'}%${fmtN(Math.abs(Math.round(fark)))}`}</div><div class="s">${ayAd(onceki(ui.ay))}: ${fmtTL(gecT)}</div></div>
      ${gelir ? '' : `<div class="kpi purple"><div class="l">Faturalı / faturasız</div><div class="v num">${fmtTL(fatT)}</div><div class="s">faturasız ${fmtTL(odT - fatT)}</div></div>`}
    </div>
    ${(() => { const sk = sabitKalem.filter((p) => String(giderTarih(p) || '').slice(0, 7) === ui.ay); if (!sk.length) return '';
      const o = sk.filter((p) => p.odendi).reduce((t, p) => t + giderTL(p), 0), b = sk.filter((p) => !p.odendi).reduce((t, p) => t + giderTL(p), 0);
      return `<div class="card" style="padding:10px 14px;cursor:pointer" id="gd-sabitler"><span class="small">Sabit ${gelir ? 'gelirler' : 'giderler'} bu listede yok · ${ayAd(ui.ay)}: ${gelir ? 'tahsil edilen' : 'ödenen'} <b>${fmtTL(o)}</b>${b ? `, ${gelir ? 'tahsil edilecek' : 'ödenecek'} <b>${fmtTL(b)}</b>` : ''} · <a href="#" style="font-weight:600">Sabit sekmesinde gör ›</a></span></div>`; })()}
    ${katS.length ? `<div class="card"><h2>Kategoriye göre <span class="tiny" style="text-transform:none;letter-spacing:0;font-weight:500">· ${ayAd(ui.ay)}, ${gelir ? 'tahsil edilen + edilecek' : 'ödenen + ödenecek'}</span></h2>
      <div class="akis">${katS.map(([k, v]) => `<div class="ak-row"><div class="ak-ad">${esc(k)}</div><div class="ak-bar"><i class="${gelir ? 'g' : 'c'}" style="width:${(v / katMax) * 100}%"></i></div><div class="ak-n"><span class="tiny">%${fmtN(Math.round((v / katTop) * 100))}</span><b>${fmtTL(v)}</b></div></div>`).join('')}</div></div>` : ''}
    ${bekleyen.length ? `<div class="section-title">${gelir ? 'Tahsil edilecek' : 'Ödenecek'} <span class="tiny" style="text-transform:none;letter-spacing:0;font-weight:500">· ${fmtTL(bkT)}</span></div><div class="list">${bekleyen.map(satir).join('')}</div>` : ''}
    <div class="section-title">${gelir ? 'Tahsil edilen' : 'Ödenen'} <span class="tiny" style="text-transform:none;letter-spacing:0;font-weight:500">· ${fmtTL(odT)}</span></div>
    <div class="list">${odenen.length ? odenen.sort((a, b) => String(giderTarih(b)).localeCompare(String(giderTarih(a))) || b.id - a.id).map(satir).join('') : `<div class="empty">${ayAd(ui.ay)} için ${gelir ? 'tahsil edilmiş gelir yok. Sağ üstteki “Gelir ekle” ile girin; her ay tekrarlayan gelirleri “Sabit gelir / gider”den ekleyin.' : 'ödenmiş gider yok. Sağ üstteki “Gider ekle” ile girin.'}</div>`}</div>`;
  $$('#gd-tab .chip').forEach((b) => (b.onclick = () => { if (b.dataset.t === 'ev') return go('#/ev-planlama'); ui.tab = b.dataset.t; render(); }));
  $('#gd-ay').onchange = (e) => { ui.ay = e.target.value; render(); };
  $('#gd-sabitler')?.addEventListener('click', (e) => { e.preventDefault(); ui.tab = 'sabit'; render(); });
  $$('[data-gd]').forEach((r) => r.addEventListener('click', (e) => { if (e.target.closest('button')) return; giderForm(liste.find((p) => p.id === +r.dataset.gd), render, { gelir }); }));
  $$('[data-gode]').forEach((b) => (b.onclick = () => giderForm(liste.find((p) => p.id === +b.dataset.gode), render, { ode: true, gelir })));
}

/* Gider ekle / duzenle / ode */
async function giderForm(p, sonra, { ode = false, gelir = false } = {}) {
  if (p) gelir = p.yon === 'Tahsilat';
  const yeni = !p, odendi0 = !!p?.odendi;
  const k0 = p ? giderKat(p) : '';
  const katlar = [...new Set([...(gelir ? GELIR_KAT : GIDER_KAT), ...(k0 ? [k0] : [])])];
  const W = gelir ? { ad: 'Gelir', odendi: 'Tahsil edildi', odenecek: 'Tahsil edilecek', tarih: 'Tahsil tarihi', kasa: 'Para hangi kasaya / hesaba girdi?', yon: 'giris' } : { ad: 'Gider', odendi: 'Ödendi', odenecek: 'Ödenecek', tarih: 'Ödeme tarihi', kasa: 'Hangi kasadan / hesaptan ödendi?', yon: 'cikis' };
  let durum = yeni ? 'odendi' : odendi0 || ode ? 'odendi' : 'odenecek';
  let pb = p?.para_birimi || 'TRY', kurElle = !!(odendi0 && num(p.odenen_kur));
  const m = modal({
    title: yeni ? `${W.ad} ekle` : odendi0 ? W.ad : ode ? (gelir ? 'Geliri tahsil et' : 'Gideri öde') : `${W.odenecek} ${W.ad.toLocaleLowerCase('tr-TR')}`,
    body: `
      <div class="grid2">
        <div class="field"><label>Tutar</label><div style="display:flex;gap:6px"><input class="input" id="gf-t" inputmode="decimal" value="${p ? fmtN(p.tutar) : ''}" placeholder="0,00" style="flex:1;min-width:0"><select class="input" id="gf-pb" style="width:92px;flex:none">${['TRY', 'USD', 'EUR', 'GBP'].map((x) => `<option value="${x}" ${x === pb ? 'selected' : ''}>${x === 'TRY' ? 'TL' : x}</option>`).join('')}</select></div><div class="hint" id="gf-th"></div></div>
        <div class="field"><label id="gf-tl">${durum === 'odendi' ? W.tarih : 'Vade'}</label><input class="input" type="date" id="gf-d" value="${(durum === 'odendi' ? p?.odeme_tarihi || (ode ? today() : p?.vade_tarihi) : p?.vade_tarihi) || today()}"></div>
      </div>
      <div class="field"><label>Kategori</label><select class="input" id="gf-k">${['', ...katlar].map((k) => `<option value="${esc(k)}" ${k === k0 ? 'selected' : ''}>${k ? esc(k) : 'Seçin…'}</option>`).join('')}<option value="__yeni">+ Yeni kategori…</option></select>
        <input class="input" id="gf-ky" placeholder="Kategori adı" style="display:none;margin-top:6px"></div>
      <div class="field"><label>Açıklama</label><input class="input" id="gf-a" value="${esc(p?.aciklama || '')}" placeholder="${gelir ? 'Örn. Dükkan kirası – Ahmet Bey' : 'Örn. Kasım kirası, Opet yakıt, Meta reklam…'}"></div>
      <label class="check" style="margin:0 0 12px"><input type="checkbox" id="gf-f" ${p?.faturali ? 'checked' : ''}> <span>${gelir ? 'Faturalı (fatura kesildi)' : 'Faturalı (faturası / fişi var)'}</span></label>
      ${odendi0 ? '' : `<div class="field"><label>Durum</label><div class="seg" id="gf-s"><button type="button" data-v="odendi">${W.odendi}</button><button type="button" data-v="odenecek">${W.odenecek}</button></div>
        <div class="hint" id="gf-sh"></div></div>`}
      <div id="gf-od">
        <div class="field" id="gf-kf"><label id="gf-kl">Kur</label><input class="input" id="gf-kur" inputmode="decimal" value="${odendi0 && num(p.odenen_kur) ? fmtK(p.odenen_kur) : ''}"><div class="hint" id="gf-kh"></div></div>
        <div class="field"><label>${gelir ? 'Tahsil şekli' : 'Ödeme şekli'}</label><select class="input" id="gf-os">${GIDER_OS.map((o) => `<option ${o === (p?.odeme_sekli || 'Nakit') ? 'selected' : ''}>${o}</option>`).join('')}</select></div>
        ${odendi0 ? `<p class="tiny" style="margin:-4px 0 10px">${p.kasa_hareket_id ? `Bu ${gelir ? 'tahsilat kasaya girdi' : 'ödeme kasadan düştü'}; tutarı değiştirirseniz kasa hareketi de düzelir.` : 'Kasaya işlenmemiş.'}</p>` : kasaSecHtml('gf-ks', W.kasa)}
      </div>
      ${p?.sabit_gider_id ? '<p class="tiny" style="margin:0">Bu kalem sabit bir gelir / giderden geldi; burada yaptığınız değişiklik sadece bu ayı etkiler.</p>' : ''}`,
    foot: `${!yeni && isAdmin() ? `<button class="btn red" id="gf-sil">Sil</button>` : ''}${odendi0 ? `<button class="btn" id="gf-geri">${gelir ? 'Tahsilatı' : 'Ödemeyi'} geri al</button>` : ''}<span style="flex:1"></span><button class="btn" data-close>Vazgeç</button><button class="btn primary" id="gf-ok">Kaydet</button>`,
    onMount: () => {}
  });
  const el = m.el;
  const ks = odendi0 ? null : await kasaSecBind(el, 'gf-ks', W.yon);
  // doviz: odeme / tahsil gunu TCMB kuru otomatik gelir (degistirilebilir); odenmemiste bugunku kurla tahmini TL
  const kurIst = async () => {
    if (pb === 'TRY' || durum !== 'odendi' || kurElle) return dvzYaz();
    const t = $('#gf-d', el).value || today(), istenen = `${t}|${pb}`; kurIst.son = istenen;
    $('#gf-kh', el).textContent = 'TCMB kuru alınıyor…';
    try { const r = await tcmbGecmis(t, pb); if (kurIst.son !== istenen || kurElle) return; $('#gf-kur', el).value = fmtK(r.kur); $('#gf-kur', el).dataset.kt = r.kaynak_tarih; }
    catch (err) { $('#gf-kh', el).textContent = `${err.message}; kuru elle girin`; return; }
    dvzYaz();
  };
  const dvzYaz = () => {
    const t = parseNum($('#gf-t', el).value) || 0, d = pb !== 'TRY';
    $('#gf-kf', el).style.display = d && durum === 'odendi' ? '' : 'none';
    $('#gf-kl', el).textContent = `Kur (1 ${pb} = ? ₺) · ${gelir ? 'tahsil' : 'ödeme'} günü`;
    const k = parseNum($('#gf-kur', el).value) || 0, kt = $('#gf-kur', el).dataset.kt;
    $('#gf-kh', el).textContent = k > 0 ? `${kurElle ? 'Elle girilen kur' : `TCMB döviz satış${kt ? ` (${fmtD(kt)})` : ''}`} · ${t ? `= ${fmtTL(t * k)}` : ''}` : '';
    $('#gf-th', el).textContent = d && t && guncelKur(pb) ? `≈ ${fmtTL(t * guncelKur(pb))} (bugünkü kur ${fmtK(guncelKur(pb))})` : '';
  };
  $('#gf-pb', el).onchange = (e) => { pb = e.target.value; kurElle = false; $('#gf-kur', el).value = ''; kurIst(); };
  $('#gf-d', el).addEventListener('change', () => { if (!kurElle) kurIst(); });
  $('#gf-t', el).addEventListener('input', dvzYaz);
  $('#gf-kur', el).addEventListener('input', () => { kurElle = true; dvzYaz(); });
  const ciz = () => {
    kurIst();
    $$('#gf-s button', el).forEach((b) => b.classList.toggle('on', b.dataset.v === durum));
    $('#gf-od', el).style.display = durum === 'odendi' ? '' : 'none';
    $('#gf-tl', el).textContent = durum === 'odendi' ? W.tarih : 'Vade';
    if ($('#gf-sh', el)) $('#gf-sh', el).textContent = durum === 'odendi' ? (gelir ? 'Seçtiğiniz kasaya girer.' : 'Seçtiğiniz kasadan düşer, gider defterine ödenmiş olarak yazılır.') : `Ödemeler’e ve aylık nakit akışına eklenir; ${gelir ? 'tahsil edince “tahsil edildi”' : 'ödeyince “ödendi”'} yaparsınız.`;
  };
  $('#gf-s', el)?.addEventListener('click', (e) => { const b = e.target.closest('button'); if (!b) return; durum = b.dataset.v; ciz(); });
  $('#gf-k', el).onchange = (e) => { const y = e.target.value === '__yeni'; $('#gf-ky', el).style.display = y ? '' : 'none'; if (y) $('#gf-ky', el).focus(); };
  ciz();
  $('#gf-geri', el)?.addEventListener('click', async () => {
    if (!(await confirmBox(`${gelir ? 'Tahsilat' : 'Ödeme'} geri alınsın mı?`, `${W.ad} “${W.odenecek.toLocaleLowerCase('tr-TR')}” durumuna döner${p.kasa_hareket_id ? ', kasa hareketi de geri alınır' : ''}.`, 'Geri al'))) return;
    try { await api.update('odeme_plani', `id=eq.${p.id}`, { odendi: false, odeme_tarihi: null, odeme_sekli: null }); m.close(); toast('Ödeme geri alındı', 'ok'); sonra && sonra(); } catch (err) { fail(err); }
  });
  $('#gf-sil', el)?.addEventListener('click', async () => {
    if (!(await confirmBox(`${W.ad} silinsin mi?`, `${esc(p.aciklama || giderKat(p))} · ${fmtTL(p.tutar)} kalıcı olarak silinir${p.kasa_hareket_id ? '; kasa hareketi de geri alınır' : ''}.`, 'Sil', true))) return;
    try { await api.del('odeme_plani', `id=eq.${p.id}`); m.close(); toast('Silindi', 'ok'); sonra && sonra(); } catch (err) { fail(err); }
  });
  $('#gf-ok', el).onclick = (e) => busy(e.currentTarget, async () => {
    const tutar = Math.round(parseNum($('#gf-t', el).value) * 100) / 100;
    if (!(tutar > 0)) throw new Error('Tutarı girin');
    const dvz = pb !== 'TRY', kur = dvz ? Math.round(parseNum($('#gf-kur', el).value) * 10000) / 10000 : 1;
    if (dvz && durum === 'odendi' && !(kur > 0)) throw new Error(`${pb} kurunu girin`);
    const tl = Math.round(tutar * (durum === 'odendi' ? kur : 1) * 100) / 100, okur = dvz && durum === 'odendi' ? kur : null;
    let k = $('#gf-k', el).value; if (k === '__yeni') k = $('#gf-ky', el).value.trim();
    if (!k) throw new Error('Kategori seçin');
    const tarih = $('#gf-d', el).value || today(), ac = $('#gf-a', el).value.trim() || null, faturali = $('#gf-f', el).checked, os = $('#gf-os', el).value;
    const ortak = { kategori: gelir ? 'Diğer' : giderPlanKat(k), gider_kategori: k, aciklama: ac, faturali };
    const kasaAc = `${W.ad} · ${k}${ac ? ' · ' + ac : ''}`, isaret = gelir ? 1 : -1;
    if (yeni) {
      let khId = null;
      if (durum === 'odendi' && ks.kasa()) { khId = await kasaIsle(ks.kasa(), { tl, pb, tutar, tarih, aciklama: kasaAc, kaynak: gelir ? 'tahsilat' : 'gider', isaret }); ks.hatirla(); }
      await api.insert('odeme_plani', [{ yon: gelir ? 'Tahsilat' : 'Ödeme', ...ortak, tetik: 'Tarih', vade_tarihi: tarih, tutar, para_birimi: pb, kaynak: gelir ? 'Gelir' : 'Gider', odenen_kur: okur,
        odendi: durum === 'odendi', odeme_tarihi: durum === 'odendi' ? tarih : null, odeme_sekli: durum === 'odendi' ? os : null, kasa_hareket_id: khId }]);
    } else if (odendi0) {
      // odenmis kaydi duzelt: kasa hareketi de tutar/tarihle birlikte duzelir (TL kasada)
      await api.update('odeme_plani', `id=eq.${p.id}`, { ...ortak, tutar, para_birimi: pb, odenen_kur: okur, odeme_tarihi: tarih, odeme_sekli: os });
      if (p.kasa_hareket_id && (tutar !== num(p.tutar) || tarih !== p.odeme_tarihi || pb !== p.para_birimi || num(okur) !== num(p.odenen_kur))) {
        const [kh] = await api.get('kasa_hareketleri', `select=id,kasa(para_birimi)&id=eq.${p.kasa_hareket_id}`).catch(() => []);
        const kpb = kh?.kasa?.para_birimi || 'TRY';
        if (kh && (kpb === 'TRY' || kpb === pb)) await api.update('kasa_hareketleri', `id=eq.${kh.id}`, { tutar: isaret * (kpb === pb ? tutar : tl), tarih, aciklama: kasaAc });
      }
    } else if (durum === 'odendi') {
      let khId = null;
      if (ks.kasa()) { khId = await kasaIsle(ks.kasa(), { tl, pb, tutar, tarih, aciklama: kasaAc, kaynak: gelir ? 'tahsilat' : 'gider', isaret }); ks.hatirla(); }
      await api.update('odeme_plani', `id=eq.${p.id}`, { ...ortak, tutar, para_birimi: pb, odenen_kur: okur, odendi: true, odeme_tarihi: tarih, odeme_sekli: os, kasa_hareket_id: khId });
    } else {
      await api.update('odeme_plani', `id=eq.${p.id}`, { ...ortak, tutar, para_birimi: pb, vade_tarihi: tarih });
    }
    m.close(); toast(durum === 'odendi' && !odendi0 ? `${W.ad} ${W.odendi.toLocaleLowerCase('tr-TR')} olarak kaydedildi` : 'Kaydedildi', 'ok'); sonra && sonra();
  }).catch(fail);
}

/* Gider programi kullanicilari: baska biri kendi telefonundaki "GRADDE Gider" programina (harcama) kullanici adi + sifreyle girer,
   sadece gider girer. Kasa, cari ya da baska veri goremez. Secilen kasa varsa gider o kasadan duser (kisi gormez). */
const giderProgUrl = () => `${location.origin}${location.pathname.replace(/[^/]*$/, '')}harcama`;

/* GİZEM EV PLANLAMA PROGRAMI'nda (harcama) girilenler: ay ay, kategoriye ve kisiye gore. Isletme gider defterine karismaz. */
async function viewEvPlan() {
  const ui = state.ui.ev ||= { ay: today().slice(0, 7), kisi: null };
  ui.tab ||= 'harcama'; ui.liste ||= 'Yapılacak';
  topbar('Gizem Ev Planlama', { back: !wideScr(), actions: isAdmin() ? `<button class="tb-btn" id="ev-kul">${icon('users')}Kullanıcılar</button>` : '' });
  // Gelir / Gider menusunun bir sekmesi olarak gorunur
  const gdUst = `<div class="chips" id="gd-ust" style="margin-bottom:6px">${[['defter', 'Gider Defteri'], ['gelir', 'Gelir Defteri'], ['sabit', 'Sabit Gelir / Gider'], ['plan', 'Planlanan'], ['ev', 'Gizem Ev Planlama']].map(([k, t]) => `<button class="chip ${k === 'ev' ? 'on' : ''}" data-t="${k}">${t}</button>`).join('')}</div>`;
  const gdUstBagla = () => $$('#gd-ust .chip').forEach((b) => (b.onclick = () => { if (b.dataset.t === 'ev') return; (state.ui.gider ||= { tab: 'defter', ay: today().slice(0, 7) }).tab = b.dataset.t; go('#/giderler'); }));
  const evSekme = `${gdUst}<div class="chips" id="ev-tab" style="margin-bottom:10px">${[['harcama', 'Harcamalar'], ['ihtiyac', 'Ev İhtiyaçları']].map(([k, t]) => `<button class="chip ${ui.tab === k ? 'on' : ''}" data-t="${k}">${t}</button>`).join('')}</div>`;
  const sekmeBagla = () => { gdUstBagla(); $$('#ev-tab .chip').forEach((b) => (b.onclick = () => { ui.tab = b.dataset.t; render(); })); };
  if (ui.tab === 'ihtiyac') {
    // Yapılacaklar / Mutfak eksikleri / Ev eksikleri: GİZEM EV PLANLAMA PROGRAMI ile ortak listeler
    const LST = [['Yapılacak', 'Yapılacaklar'], ['Mutfak', 'Mutfak Eksikleri'], ['Ev', 'Ev Eksikleri']];
    const tum = await api.get('ev_ihtiyaclari', `select=*&or=${encodeURIComponent(`(tamam.is.false,tamam_zamani.gte.${new Date(Date.now() - 30 * 86400e3).toISOString()})`)}&order=olusturma.desc&limit=500`);
    $('#ev-kul')?.addEventListener('click', () => giderLinkleri());
    const acik = tum.filter((x) => x.liste === ui.liste && !x.tamam), biten = tum.filter((x) => x.liste === ui.liste && x.tamam);
    const tk = (iso) => fmtD(String(iso).slice(0, 10)).slice(0, 5);
    const satir = (x) => `<div class="row" style="cursor:default;gap:10px"><label style="display:flex;align-items:center;gap:12px;flex:1;min-width:0;cursor:pointer">
        <input type="checkbox" data-tm="${x.id}" ${x.tamam ? 'checked' : ''} style="width:20px;height:20px;flex:none;accent-color:var(--green)">
        <span class="main-col"><span class="t" style="display:block;${x.tamam ? 'text-decoration:line-through;color:var(--text-3)' : ''}">${esc(x.metin)}</span>
        <span class="st" style="display:block">${x.aciklama ? `${esc(x.aciklama)} · ` : ''}${esc(x.ekleyen || '')} · ${tk(x.olusturma)}${x.tamam && x.tamam_zamani ? ` · ✓ ${tk(x.tamam_zamani)}` : ''}</span></span></label>
        <button class="icon-btn" data-isil="${x.id}">${icon('trash')}</button></div>`;
    $('#view').innerHTML = `${evSekme}
      <div class="chips" id="ev-lst">${LST.map(([k, t]) => { const n = tum.filter((x) => x.liste === k && !x.tamam).length; return `<button class="chip ${k === ui.liste ? 'on' : ''}" data-l="${k}">${t}${n ? ` · ${n}` : ''}</button>`; }).join('')}</div>
      <div class="card" style="display:flex;gap:8px;align-items:center;padding:10px"><input class="input" id="ev-yeni" maxlength="200" placeholder="Listeye ekle…" style="flex:1;min-width:0"><button class="btn primary" id="ev-ekle">Ekle</button></div>
      <div class="list">${acik.length ? acik.map(satir).join('') : '<div class="empty">Liste boş.</div>'}</div>
      ${biten.length ? `<div class="section-title">Tamamlananlar <span class="tiny" style="text-transform:none;letter-spacing:0;font-weight:500">· son 30 gün</span></div><div class="list">${biten.map(satir).join('')}</div>` : ''}`;
    sekmeBagla();
    $('#ev-lst').onclick = (e) => { const b = e.target.closest('[data-l]'); if (!b) return; ui.liste = b.dataset.l; render(); };
    const ekle = () => busy($('#ev-ekle'), async () => { const v = $('#ev-yeni').value.trim(); if (!v) return; await api.insert('ev_ihtiyaclari', { liste: ui.liste, metin: v, ekleyen: state.profil?.ad || 'Yönetici' }); await render(); setTimeout(() => $('#ev-yeni')?.focus(), 50); }).catch(fail);
    $('#ev-ekle').onclick = ekle;
    $('#ev-yeni').addEventListener('keydown', (e) => { if (e.key === 'Enter') ekle(); });
    $$('[data-tm]').forEach((c) => (c.onchange = async () => { try { await api.update('ev_ihtiyaclari', `id=eq.${c.dataset.tm}`, { tamam: c.checked, tamam_zamani: c.checked ? new Date().toISOString() : null }); render(); } catch (err) { fail(err); } }));
    $$('[data-isil]').forEach((b) => (b.onclick = async () => { if (!(await confirmBox('Silinsin mi?', 'Bu madde listeden kalıcı olarak silinir.', 'Sil', true))) return; try { await api.del('ev_ihtiyaclari', `id=eq.${b.dataset.isil}`); render(); } catch (err) { fail(err); } }));
    return;
  }
  const [liste, kisiler] = await Promise.all([
    api.get('odeme_plani', `select=${GG_SEC},olusturma&gider_link_id=not.is.null&order=odeme_tarihi.desc,id.desc&limit=5000`),
    isAdmin() ? api.get('gider_linkleri', 'select=id,ad,aktif,kullanici&order=ad.asc').catch(() => []) : []
  ]);
  $('#ev-kul')?.addEventListener('click', () => giderLinkleri());
  const ad = (p) => kisiler.find((x) => x.id === p.gider_link_id)?.ad || '';
  const ay0 = today().slice(0, 7);
  const aylar = [...new Set([ay0, ...liste.map((p) => String(giderTarih(p) || '').slice(0, 7)).filter(Boolean)])].sort().reverse();
  if (!aylar.includes(ui.ay)) ui.ay = ay0;
  if (ui.kisi && !kisiler.some((x) => x.id === ui.kisi)) ui.kisi = null;
  const ayAd = (a) => `${AY_AD[+a.slice(5) - 1]} ${a.slice(0, 4)}`;
  const onceki = (a) => { const d = new Date(a + '-15T12:00:00'); d.setMonth(d.getMonth() - 1); return d.toISOString().slice(0, 7); };
  const suz = (a) => liste.filter((p) => String(giderTarih(p) || '').slice(0, 7) === a && (!ui.kisi || p.gider_link_id === ui.kisi));
  const sec = suz(ui.ay), top = sec.reduce((t, p) => t + giderTL(p), 0), gec = suz(onceki(ui.ay)).reduce((t, p) => t + giderTL(p), 0);
  const fark = gec > 0 ? ((top - gec) / gec) * 100 : null;
  const kat = {}; sec.forEach((p) => { const k = giderKat(p); kat[k] = (kat[k] || 0) + giderTL(p); });
  const katS = Object.entries(kat).sort((a, b) => b[1] - a[1]), katMax = Math.max(1, ...katS.map((x) => x[1]));
  const gun = {}; sec.forEach((p) => (gun[giderTarih(p)] ||= []).push(p));
  $('#view').innerHTML = `${evSekme}
    <div class="toolbar" style="margin-bottom:10px;gap:8px;flex-wrap:wrap">
      <select class="input" id="ev-ay" style="max-width:220px">${aylar.map((a) => `<option value="${a}" ${a === ui.ay ? 'selected' : ''}>${ayAd(a)}</option>`).join('')}</select>
      ${kisiler.length > 1 ? `<select class="input" id="ev-kisi" style="max-width:220px"><option value="">Herkes</option>${kisiler.map((x) => `<option value="${x.id}" ${x.id === ui.kisi ? 'selected' : ''}>${esc(x.ad)}</option>`).join('')}</select>` : ''}
    </div>
    <div class="kpis">
      <div class="kpi orange"><div class="l">${ayAd(ui.ay)} · harcama</div><div class="v num">${fmtTL(top)}</div><div class="s">${sec.length} kalem</div></div>
      <div class="kpi ${fark === null ? '' : fark > 0 ? 'red' : 'green'}"><div class="l">Geçen aya göre</div><div class="v num">${fark === null ? '–' : `${fark > 0 ? '+' : '−'}%${fmtN(Math.abs(Math.round(fark)))}`}</div><div class="s">${ayAd(onceki(ui.ay))}: ${fmtTL(gec)}</div></div>
    </div>
    ${katS.length ? `<div class="card"><h2>Kategoriye göre</h2><div class="akis">${katS.map(([k, v]) => `<div class="ak-row"><div class="ak-ad">${esc(k)}</div><div class="ak-bar"><i class="c" style="width:${(v / katMax) * 100}%"></i></div><div class="ak-n"><span class="tiny">%${fmtN(Math.round((v / (top || 1)) * 100))}</span><b>${fmtTL(v)}</b></div></div>`).join('')}</div></div>` : ''}
    ${Object.keys(gun).sort().reverse().map((d) => `<div class="section-title">${fmtD(d)} <span class="tiny" style="text-transform:none;letter-spacing:0;font-weight:500">· ${fmtTL(gun[d].reduce((t, p) => t + giderTL(p), 0))}</span></div>
      <div class="list">${gun[d].map((p) => `<div class="row" data-ev="${p.id}"><div class="main-col"><div class="t">${esc(p.aciklama || giderKat(p))} <span class="badge">${esc(giderKat(p))}</span>${p.faturali ? ' <span class="badge b-blue">Fişli</span>' : ''}</div>
        <div class="st">${ad(p) ? `${esc(ad(p))} · ` : ''}${esc(p.odeme_sekli || '')}${p.kasa_hareket_id ? ' · kasadan düştü' : ''}</div></div><div class="end"><div class="amt">${fmtTL(p.tutar)}</div></div></div>`).join('')}</div>`).join('')
      || `<div class="card empty">${ayAd(ui.ay)} için girilmiş harcama yok.${isAdmin() && !kisiler.length ? ' Sağ üstteki “Kullanıcılar”dan programı kullanacak kişiyi ekleyin.' : ''}</div>`}`;
  sekmeBagla();
  $('#ev-ay').onchange = (e) => { ui.ay = e.target.value; render(); };
  $('#ev-kisi')?.addEventListener('change', (e) => { ui.kisi = +e.target.value || null; render(); });
  $$('[data-ev]').forEach((r) => (r.onclick = () => giderForm(liste.find((p) => p.id === +r.dataset.ev), render)));
}
const rastSifre = () => { const h = 'abcdefghjkmnpqrstuvwxyz23456789'; return Array.from(crypto.getRandomValues(new Uint8Array(6)), (b) => h[b % h.length]).join(''); };
async function giderLinkleri() {
  const [linkler, kasalar, sayim] = await Promise.all([
    api.get('gider_linkleri', 'select=*&order=aktif.desc,olusturma.desc'),
    api.get('kasa', 'select=id,ad,para_birimi&order=sira.asc,id.asc').catch(() => []),
    api.get('odeme_plani', 'select=gider_link_id,tutar&gider_link_id=not.is.null&limit=5000').catch(() => [])
  ]);
  const tlKasa = kasalar.filter((k) => k.para_birimi === 'TRY');
  const firma = state.ayarlar?.firma_adi || '';
  const mesaj = (l, sifre) => `Merhaba ${l.ad},\nGİZEM EV PLANLAMA PROGRAMI’na buradan girebilirsiniz:\n${giderProgUrl()}\n\nKullanıcı adı: ${l.kullanici}\n${sifre ? `Şifre: ${sifre}` : 'Şifrenizi ayrıca ileteceğim.'}\n\nTelefonda açtıktan sonra Paylaş → “Ana Ekrana Ekle” ile uygulama gibi kullanabilirsiniz.`;
  const kurulum = (l, sifre) => modal({
    title: `${l.ad} · program bilgileri`,
    body: `<p class="small" style="margin:0 0 10px">Bu bilgileri ${esc(l.ad)}’a gönderin. ${sifre ? '<b>Şifre bir daha gösterilmez</b>; unutulursa yeni şifre belirlersiniz.' : ''}</p>
      <div class="card" style="margin:0 0 10px;white-space:pre-line;font-size:15px">${esc(mesaj(l, sifre))}</div>`,
    foot: `<button class="btn" data-close>Kapat</button><button class="btn" id="kr-kp">Kopyala</button><a class="btn green" target="_blank" rel="noopener" href="https://wa.me/?text=${encodeURIComponent(mesaj(l, sifre))}">WhatsApp ile gönder</a>`,
    onMount: (m) => { $('#kr-kp', m.el).onclick = async () => { try { await navigator.clipboard.writeText(mesaj(l, sifre)); toast('Kopyalandı', 'ok'); } catch { toast('Kopyalanamadı', 'err'); } }; }
  });
  const satir = (l) => {
    const g = sayim.filter((x) => x.gider_link_id === l.id), k = kasalar.find((x) => x.id === l.kasa_id);
    return `<div class="row" style="align-items:flex-start;gap:10px">
      <div class="main-col"><div class="t"><b>${esc(l.ad)}</b> ${l.kullanici ? `<span class="badge">${esc(l.kullanici)}</span>` : '<span class="badge b-orange">eski link</span>'} ${l.aktif ? '<span class="badge b-green">Açık</span>' : '<span class="badge b-red">Kapalı</span>'}</div>
        <div class="st">${k ? `${esc(k.ad)} kasasından düşer` : 'Kasaya işlenmez'} · ${g.length ? `${g.length} gider, ${fmtTL(g.reduce((a, x) => a + num(x.tutar), 0))}` : 'henüz giriş yok'}</div></div>
      <div class="btn-row" style="margin:0;justify-content:flex-end">
        ${g.length ? `<button class="btn sm" data-gor="${l.id}">Girişleri</button>` : ''}
        ${l.aktif && l.kullanici ? `<button class="btn sm" data-kur="${l.id}">Bilgileri gönder</button>` : ''}
        ${l.aktif ? `<button class="btn sm" data-sf="${l.id}">${l.kullanici ? 'Yeni şifre' : 'Kullanıcı adı / şifre ver'}</button>` : ''}
        <button class="btn sm" data-ac="${l.id}">${l.aktif ? 'Kapat' : 'Aç'}</button>${g.length ? '' : `<button class="btn sm red" data-sil="${l.id}">Sil</button>`}</div></div>`;
  };
  const sifreForm = (l) => modal({
    title: `${l.ad} · kullanıcı adı ve şifre`,
    body: `<div class="field"><label>Kullanıcı adı</label><input class="input" id="sf-k" autocapitalize="off" value="${esc(l.kullanici || l.ad.toLocaleLowerCase('tr-TR').replace(/[^a-z0-9çğıöşü]/g, ''))}"></div>
      <div class="field"><label>Yeni şifre</label><input class="input" id="sf-s" value="${rastSifre()}"><div class="hint">En az 4 karakter. Şifre değişince kişinin telefonundaki oturum kapanır, yeni şifreyle girer.</div></div>`,
    foot: '<button class="btn" data-close>Vazgeç</button><button class="btn primary" id="sf-ok">Kaydet</button>',
    onMount: (m) => { $('#sf-ok', m.el).onclick = (e) => busy(e.currentTarget, async () => {
      const k = $('#sf-k', m.el).value.trim(), s = $('#sf-s', m.el).value;
      await api.rpc('gider_kullanici_ayarla', { p_id: l.id, p_kullanici: k, p_sifre: s });
      m.close(); $('#modal-root').innerHTML = ''; kurulum({ ...l, kullanici: k.toLocaleLowerCase('tr-TR') }, s);
    }).catch(fail); }
  });
  modal({
    title: 'Program kullanıcıları',
    wide: true,
    body: `<p class="small" style="margin:0 0 12px"><b>GİZEM EV PLANLAMA PROGRAMI</b>’nı kullanacak kişiler. Kişi kendi telefonunda programa kullanıcı adı ve şifresiyle girer, <b>sadece harcama girer</b> ve kendi girdiklerini görür. Kasanızı, carilerinizi ya da işletmeye ait başka bir bilgiyi göremez. Girdikleri bu menüde (Gizem Ev Planlama) görünür; işletmenin gider defterine karışmaz.</p>
      <div class="card" style="margin:0 0 14px"><div class="grid2">
        <div class="field"><label>Kişinin adı</label><input class="input" id="gl-ad" placeholder="Örn. Ahmet"></div>
        <div class="field"><label>Kullanıcı adı</label><input class="input" id="gl-k" autocapitalize="off" placeholder="örn. ahmet"></div>
        <div class="field"><label>Şifre</label><input class="input" id="gl-s" value="${rastSifre()}"></div>
        <div class="field"><label>Giderler hangi kasadan düşsün?</label><select class="input" id="gl-ks"><option value="">Kasaya işleme</option>${tlKasa.map((k) => `<option value="${k.id}">${esc(k.ad)}</option>`).join('')}</select><div class="hint">Kişi kasayı görmez</div></div>
      </div><button class="btn primary" id="gl-yeni">Kullanıcı oluştur</button></div>
      <div class="list" id="gl-lst">${linkler.length ? linkler.map(satir).join('') : '<div class="empty">Henüz kullanıcı yok</div>'}</div>`,
    foot: '<button class="btn" data-close>Kapat</button>',
    onMount: (m) => {
      $('#gl-ad', m.el).addEventListener('input', (e) => { const k = $('#gl-k', m.el); if (!k.dataset.elle) k.value = e.target.value.toLocaleLowerCase('tr-TR').replace(/[^a-z0-9çğıöşü]/g, ''); });
      $('#gl-k', m.el).addEventListener('input', (e) => { e.target.dataset.elle = '1'; });
      $('#gl-yeni', m.el).onclick = (e) => busy(e.currentTarget, async () => {
        const ad = $('#gl-ad', m.el).value.trim(), k = $('#gl-k', m.el).value.trim(), s = $('#gl-s', m.el).value;
        if (!ad) throw new Error('Kişinin adını yazın'); if (!k) throw new Error('Kullanıcı adı girin'); if (s.length < 4) throw new Error('Şifre en az 4 karakter olmalı');
        const [l] = await api.insert('gider_linkleri', { ad, kasa_id: +$('#gl-ks', m.el).value || null });
        try { await api.rpc('gider_kullanici_ayarla', { p_id: l.id, p_kullanici: k, p_sifre: s }); }
        catch (err) { await api.del('gider_linkleri', `id=eq.${l.id}`).catch(() => {}); throw err; }
        m.close(); kurulum({ ...l, kullanici: k.toLocaleLowerCase('tr-TR') }, s);
      }).catch(fail);
      $('#gl-lst', m.el).addEventListener('click', async (e) => {
        const b = e.target.closest('button'); if (!b) return;
        const id = +(b.dataset.gor || b.dataset.kur || b.dataset.sf || b.dataset.ac || b.dataset.sil), l = linkler.find((x) => x.id === id); if (!l) return;
        if (b.dataset.gor) { m.close(); const ui = state.ui.ev ||= {}; ui.kisi = l.id; if (location.hash !== '#/ev-planlama') location.hash = '#/ev-planlama'; else render(); return; }
        if (b.dataset.kur) return kurulum(l, null);
        if (b.dataset.sf) return sifreForm(l);
        if (b.dataset.sil) {
          if (!(await confirmBox('Kullanıcı silinsin mi?', `${esc(l.ad)} kalıcı olarak silinir.`, 'Sil', true))) return;
          try { await api.del('gider_linkleri', `id=eq.${l.id}`); m.close(); giderLinkleri(); } catch (err) { fail(err); }
          return;
        }
        if (l.aktif && !(await confirmBox('Kullanıcı kapatılsın mı?', `${esc(l.ad)} programa artık giremez ve gider giremez. Daha önce girdikleri kalır.`, 'Kapat', true))) return;
        try { await api.update('gider_linkleri', `id=eq.${l.id}`, { aktif: !l.aktif }); m.close(); giderLinkleri(); } catch (err) { fail(err); }
      });
    }
  });
}

/* Sabit gider ekle / duzenle */
function sabitGiderForm(s, sonra) {
  let yon = s?.yon || 'Ödeme';
  const katSec = () => [...new Set([...(yon === 'Tahsilat' ? GELIR_KAT : GIDER_KAT), ...(s && s.yon === yon ? [s.kategori] : [])])].map((k) => `<option ${k === (s?.kategori || (yon === 'Tahsilat' ? 'Kira geliri' : 'Kira')) ? 'selected' : ''}>${esc(k)}</option>`).join('');
  const m = modal({
    title: s ? (yon === 'Tahsilat' ? 'Sabit gelir' : 'Sabit gider') : 'Sabit gelir / gider ekle',
    body: `
      ${s ? '' : `<div class="field"><label>Tür</label><div class="seg" id="sg-y"><button type="button" data-v="Ödeme" class="on">Gider</button><button type="button" data-v="Tahsilat">Gelir</button></div></div>`}
      <div class="field"><label>Adı</label><input class="input" id="sg-ad" value="${esc(s?.ad || '')}" placeholder="Örn. Depo kirası, Turkcell internet, dükkan kira geliri"></div>
      <div class="grid2">
        <div class="field"><label>Kategori</label><select class="input" id="sg-k">${katSec()}</select></div>
        <div class="field"><label>Aylık tutar</label><div style="display:flex;gap:6px"><input class="input" id="sg-t" inputmode="decimal" value="${s ? fmtN(s.tutar) : ''}" placeholder="0,00" style="flex:1;min-width:0"><select class="input" id="sg-pb" style="width:92px;flex:none">${['TRY', 'USD', 'EUR', 'GBP'].map((x) => `<option value="${x}" ${x === (s?.para_birimi || 'TRY') ? 'selected' : ''}>${x === 'TRY' ? 'TL' : x}</option>`).join('')}</select></div><div class="hint">Dövizde ödeme günü TCMB kuruyla TL’ye çevrilir</div></div>
      </div>
      <div class="grid2">
        <div class="field"><label>Her ayın kaçında?</label><select class="input" id="sg-g">${Array.from({ length: 31 }, (_, i) => i + 1).map((g) => `<option ${g === (s?.gun || 1) ? 'selected' : ''}>${g}</option>`).join('')}</select><div class="hint">Kısa aylarda ayın son günü</div></div>
        <div class="field"><label>Başlangıç</label><input class="input" type="month" id="sg-b" value="${(s?.baslangic || today()).slice(0, 7)}"></div>
      </div>
      <div class="grid2">
        <div class="field"><label>Bitiş <span class="tiny" style="font-weight:500">isteğe bağlı</span></label><input class="input" type="month" id="sg-bt" value="${s?.bitis ? s.bitis.slice(0, 7) : ''}"><div class="hint">Örn. sözleşme / kredi sonu</div></div>
        <div class="field"><label>Açıklama</label><input class="input" id="sg-a" value="${esc(s?.aciklama || '')}"></div>
      </div>
      <label class="check" style="margin:0 0 8px"><input type="checkbox" id="sg-f" ${s?.faturali ? 'checked' : ''}> <span>Faturalı</span></label>
      ${s ? `<label class="check" style="margin:0 0 8px"><input type="checkbox" id="sg-ak" ${s.aktif ? 'checked' : ''}> <span>Aktif (kapatınca ödenmemiş gelecek aylar Ödemeler’den kalkar)</span></label>` : ''}
      <p class="tiny" style="margin:4px 0 0">Önümüzdeki 6 ay Ödemeler’e ve nakit akışına eklenir. Tutarı değiştirirseniz ödenmemiş aylar da güncellenir; ödenmiş aylar değişmez.</p>`,
    foot: `${s && isAdmin() ? '<button class="btn red" id="sg-sil">Sil</button>' : ''}<span style="flex:1"></span><button class="btn" data-close>Vazgeç</button><button class="btn primary" id="sg-ok">Kaydet</button>`
  });
  const el = m.el;
  $('#sg-y', el)?.addEventListener('click', (e) => { const b = e.target.closest('button'); if (!b) return; yon = b.dataset.v; $$('#sg-y button', el).forEach((x) => x.classList.toggle('on', x === b)); $('#sg-k', el).innerHTML = katSec(); });
  $('#sg-sil', el)?.addEventListener('click', async () => {
    if (!(await confirmBox('Sabit kalem silinsin mi?', 'Ödenmemiş / tahsil edilmemiş gelecek ayları Ödemeler’den kalkar; geçmiş kayıtlar kalır.', 'Sil', true))) return;
    try { await api.del('sabit_giderler', `id=eq.${s.id}`); m.close(); toast('Silindi', 'ok'); sonra && sonra(); } catch (err) { fail(err); }
  });
  $('#sg-ok', el).onclick = (e) => busy(e.currentTarget, async () => {
    const ad = $('#sg-ad', el).value.trim(), tutar = Math.round(parseNum($('#sg-t', el).value) * 100) / 100;
    if (!ad) throw new Error('Adını yazın'); if (!(tutar > 0)) throw new Error('Tutarı girin');
    const b = $('#sg-b', el).value, bt = $('#sg-bt', el).value;
    const sonGun = (ym) => { const [y, mo] = ym.split('-').map(Number); return `${ym}-${String(new Date(y, mo, 0).getDate()).padStart(2, '0')}`; };
    const veri = { yon, ad, para_birimi: $('#sg-pb', el).value, kategori: $('#sg-k', el).value, tutar, gun: +$('#sg-g', el).value, baslangic: `${b || today().slice(0, 7)}-01`, bitis: bt ? sonGun(bt) : null, faturali: $('#sg-f', el).checked, aciklama: $('#sg-a', el).value.trim() || null };
    if (s) veri.aktif = $('#sg-ak', el).checked;
    if (veri.bitis && veri.bitis < veri.baslangic) throw new Error('Bitiş, başlangıçtan önce olamaz');
    if (s) await api.update('sabit_giderler', `id=eq.${s.id}`, veri); else await api.insert('sabit_giderler', [veri]);
    m.close(); toast(s ? 'Kaydedildi' : `Sabit ${yon === 'Tahsilat' ? 'gelir' : 'gider'} eklendi · gelecek aylar Ödemeler’e işlendi`, 'ok'); sonra && sonra();
  }).catch(fail);
}

/* Aylik nakit akisi: gelecek (cek, platform, musteri taksitleri) − odenecek; kasadan baslar */
function nakitAkisi(items, baslangic = 0) {
  const bugun = today();
  const ay0 = bugun.slice(0, 7);
  const aylar = []; { const d = new Date(bugun.slice(0, 8) + '01T12:00:00'); for (let i = 0; i < 6; i++) { aylar.push(d.toISOString().slice(0, 7)); d.setMonth(d.getMonth() + 1); } }
  const B = {}; const kova = (p) => (!p.vade ? null : p.vade < bugun ? 'gec' : aylar.includes(p.vade.slice(0, 7)) ? p.vade.slice(0, 7) : p.vade.slice(0, 7) > aylar[5] ? 'sonra' : ay0);
  items.forEach((p) => { const k = kova(p); if (!k) return; const o = B[k] ||= { g: 0, c: 0 }; if (p.yon === 'Tahsilat') o.g += tlTahmin(p); else o.c += tlTahmin(p); });
  const sira = ['gec', ...aylar, 'sonra'].filter((k) => B[k]);
  if (!sira.length) return '';
  const ad = (k) => (k === 'gec' ? 'Gecikmiş' : k === 'sonra' ? 'Daha sonra' : `${AY_AD[+k.slice(5) - 1]} ${k.slice(0, 4)}`);
  const max = Math.max(...sira.map((k) => Math.max(B[k].g, B[k].c)), 1);
  // her ayin sonundaki kumulatif (kasa + o aya kadarki net) bakiye
  let kum = baslangic; const K = {}; sira.forEach((k) => { kum += B[k].g - B[k].c; K[k] = kum; });
  const kmax = Math.max(...sira.map((k) => Math.abs(K[k])), 1);
  let mod = 'normal'; try { mod = localStorage.getItem('ak_mod') === 'kum' ? 'kum' : 'normal'; } catch { /* */ }
  const normal = sira.map((k) => { const o = B[k]; return `<div class="ak-row">
      <div class="ak-ad">${ad(k)}</div>
      <div class="ak-bar"><i class="g" style="width:${(o.g / max) * 100}%"></i><i class="c" style="width:${(o.c / max) * 100}%"></i></div>
      <div class="ak-n"><span class="zero">+${fmtTL(o.g)}</span><span class="pos">−${fmtTL(o.c)}</span><b class="${o.g - o.c >= 0 ? 'zero' : 'pos'}">${fmtTL(o.g - o.c)}</b></div>
    </div>`; }).join('');
  const kumul = sira.map((k) => { const o = B[k], v = K[k], bas = v - (o.g - o.c); return `<div class="ak-row ak-k">
      <div class="ak-ad">${ad(k)}</div>
      <div class="ak-bar"><i class="${v >= 0 ? 'g' : 'c'}" style="width:${(Math.abs(v) / kmax) * 100}%"></i></div>
      <div class="ak-n"><span class="ak-kv"><small>${k === 'gec' ? 'Başlangıç' : 'Ay başı'}</small>${fmtTL(bas)}</span><span class="ak-kv zero"><small>Girecek</small>+${fmtTL(o.g)}</span><span class="ak-kv pos"><small>Çıkacak</small>−${fmtTL(o.c)}</span><b class="ak-kv ${v >= 0 ? 'zero' : 'pos'}"><small>${k === 'gec' ? 'Kalan' : 'Ay sonu kalan'}</small>${fmtTL(v)}</b></div>
    </div>`; }).join('');
  return `<div class="card ak-kart" data-mod="${mod}"><h2>Aylık nakit akışı${baslangic ? ` <span class="tiny" style="text-transform:none;letter-spacing:0;font-weight:500">· kasadaki ${fmtTL(baslangic)} ile başlar</span>` : ''} <span class="tiny" style="text-transform:none;letter-spacing:0;font-weight:500">· döviz kalemler yaklaşık kurla</span></h2>
    <div class="seg ak-sec" style="max-width:280px;margin:0 0 12px"><button type="button" data-akmod="normal" class="${mod === 'normal' ? 'on' : ''}">Normal</button><button type="button" data-akmod="kum" class="${mod === 'kum' ? 'on' : ''}">Kümülatif</button></div>
    <div class="akis ak-normal">${normal}</div>
    <div class="akis ak-kum">${kumul}</div>
    <div class="tiny ak-normal" style="margin-top:8px"><span class="lg g"></span> gelecek (çek, platform, müşteri taksiti) &nbsp; <span class="lg c"></span> ödenecek (fabrika, vergi, çek, kira, diğer) · her ayın kendi girişi, çıkışı ve neti</div>
    <div class="tiny ak-kum" style="margin-top:8px"><span class="lg g"></span> artıda &nbsp; <span class="lg c"></span> eksiye düşüyor · ${baslangic ? 'kasadaki para + ' : ''}o aya kadarki tüm giriş ve çıkışlar, ay sonu bakiyesi</div></div>`;
}
// Aylik nakit akisi: Normal / Kumulatif secimi (secim bu cihazda hatirlanir)
document.addEventListener('click', (e) => {
  const b = e.target.closest('[data-akmod]'); if (!b) return;
  const kart = b.closest('.ak-kart'); if (!kart) return;
  kart.dataset.mod = b.dataset.akmod;
  $$('[data-akmod]', kart).forEach((x) => x.classList.toggle('on', x === b));
  try { localStorage.setItem('ak_mod', b.dataset.akmod); } catch { /* */ }
});

/* Cek / senet / platform odemesi ekle - duzenle - durum degistir */
async function nakitForm(n = null, tur0 = 'Çek') {
  let ayar, cariler, kaynaklar = [];
  try { [ayar, cariler] = await Promise.all([cache.ayarlar(), cache.cariler()]); kaynaklar = (await api.get('nakit_girisleri', 'select=kaynak,tur&kaynak=not.is.null&limit=2000')).map((x) => x); } catch (e) { return fail(e); }
  let tur = n?.tur || tur0;
  const plat = () => tur === 'Platform';
  const platformlar = [...new Set([...(ayar.platformlar || []), ...kaynaklar.filter((x) => x.tur === 'Platform').map((x) => x.kaynak)])];
  const bankalar = [...new Set(kaynaklar.filter((x) => x.tur !== 'Platform').map((x) => x.kaynak))];
  let cari = n?.cari_id ? cariler.find((c) => c.id === n.cari_id) : null;
  let tip = n?.fatura_tipi || 'GR';
  modal({
    title: n ? `${n.tur} · ${n.durum}` : plat() ? 'Platform ödemesi ekle' : 'Çek / senet ekle',
    body: `
      ${n ? '' : `<div class="field"><label>Tür</label><div class="seg" id="nk-tur">${['Çek', 'Senet', 'Platform', 'Diğer'].map((t) => `<button type="button" data-v="${t}">${t}</button>`).join('')}</div></div>`}
      <div id="nk-pl">
        <div class="field"><label>Platform</label><input class="input" id="nk-plat" list="nk-pl-l" value="${esc(plat() ? n?.kaynak || '' : '')}" placeholder="Hepsiburada, Koçtaş, Trendyol, PayTR…"><datalist id="nk-pl-l">${platformlar.map((x) => `<option value="${esc(x)}">`).join('')}</datalist></div>
      </div>
      <div id="nk-ck">
        <div class="field picker"><label>Cari (müşteri)</label><input class="input" id="nk-cari" autocomplete="off" placeholder="Cari ara… (isteğe bağlı)" value="${esc(cari?.unvan || '')}"></div>
        <div class="grid2"><div class="field"><label>Keşideci / borçlu</label><input class="input" id="nk-kes" value="${esc(n?.kesideci || '')}" placeholder="Çeki yazan kişi / firma"></div>
          <div class="field"><label>Banka</label><input class="input" id="nk-bnk" list="nk-bnk-l" value="${esc(!plat() ? n?.kaynak || '' : '')}"><datalist id="nk-bnk-l">${bankalar.map((x) => `<option value="${esc(x)}">`).join('')}</datalist></div></div>
        <div class="grid2"><div class="field"><label>Çek / senet no</label><input class="input" id="nk-no" value="${esc(n?.belge_no || '')}"></div>
          <div class="field"><label>Alış tarihi</label><input class="input" type="date" id="nk-al" value="${n?.alis_tarihi || today()}"></div></div>
      </div>
      <div class="grid2"><div class="field"><label id="nk-vl">${plat() ? 'Beklenen yatış tarihi' : 'Vade'}</label><input class="input" type="date" id="nk-v" value="${n?.vade || ''}"></div>
        <div class="field"><label>Tutar (<span id="nk-pbs">${PB[n?.para_birimi || 'TRY']}</span>)</label><input class="input" id="nk-t" inputmode="decimal" value="${n ? fmtN(n.tutar) : ''}"></div></div>
      ${dovizHtml('nk-dv', n?.para_birimi || 'TRY', n?.kur || '')}
      <div class="field"><label>Açıklama</label><input class="input" id="nk-ac" value="${esc(n?.aciklama || '')}" placeholder="${plat() ? 'Örn. 14–20 Ekim satışları hakedişi' : 'İsteğe bağlı'}"></div>
      <div id="nk-cr">${n?.cari_hareket_id ? '<p class="small muted">Bu çek alındığında cariye tahsilat olarak işlendi.</p>' : `
        <label class="check"><input type="checkbox" id="nk-isle"> Cariye tahsilat olarak işle (alış tarihinde)</label>
        <div class="field" id="nk-tipf" style="display:none;margin-top:6px"><label>Hangi hesaba?</label><div class="seg" id="nk-tip"><button type="button" data-v="R" class="r">R</button><button type="button" data-v="GR" class="gr">GR</button></div></div>
        <p class="tiny">Açılış bakiyesine zaten yansımış eski çekler için işaretlemeyin; yeni aldığınız çekte işaretlerseniz carinin bakiyesi düşer.</p>
        ${taksitHtml('nk-tk')}`}</div>
      ${n ? `<div class="section-title" style="margin:14px 0 8px">Durum</div>
        <div class="btn-row">${n.durum !== 'Tahsil edildi' ? `<button class="btn sm green" data-dz="Tahsil edildi">✓ ${n.tur === 'Platform' ? 'Hesaba yattı' : 'Tahsil edildi'}</button>` : ''}
          ${n.tur !== 'Platform' && n.durum !== 'Ciro edildi' ? '<button class="btn sm" data-dz="Ciro edildi">Ciro et</button>' : ''}
          ${n.tur !== 'Platform' && n.durum !== 'Karşılıksız' ? '<button class="btn sm red" data-dz="Karşılıksız">Karşılıksız</button>' : ''}
          ${n.durum !== 'Bekliyor' ? '<button class="btn sm" data-dz="Bekliyor">Bekliyor’a al</button>' : ''}</div>` : ''}`,
    foot: `${n && isAdmin() ? `<button class="btn red" id="nk-del">${icon('trash')}</button>` : ''}<button class="btn" data-close>Vazgeç</button>${n ? '' : '<button class="btn" id="nk-ok2">Kaydet + yeni</button>'}<button class="btn primary" id="nk-ok">Kaydet</button>`,
    onMount: (m) => {
      const E = (s) => $(s, m.el);
      const dv = bindDoviz(m.el, 'nk-dv', () => { E('#nk-pbs').textContent = PB[dv.get().pb]; });
      const vis = () => {
        $$('#nk-tur button', m.el).forEach((b) => b.classList.toggle('on', b.dataset.v === tur));
        E('#nk-pl').style.display = plat() ? '' : 'none';
        E('#nk-ck').style.display = plat() ? 'none' : '';
        E('#nk-cr').style.display = plat() || !cari ? 'none' : '';
        E('#nk-vl').textContent = plat() ? 'Beklenen yatış tarihi' : 'Vade';
        if (E('#nk-tipf')) { E('#nk-tipf').style.display = E('#nk-isle').checked ? '' : 'none'; $$('#nk-tip button', m.el).forEach((b) => b.classList.toggle('on', b.dataset.v === tip)); }
      };
      E('#nk-tur')?.addEventListener('click', (e) => { const b = e.target.closest('button'); if (b) { tur = b.dataset.v; vis(); } });
      E('#nk-isle')?.addEventListener('change', vis);
      E('#nk-tip')?.addEventListener('click', (e) => { const b = e.target.closest('button'); if (b) { tip = b.dataset.v; vis(); } });
      picker(E('#nk-cari'), { items: () => cariler.filter((x) => x.aktif), label: (x) => x.unvan, sub: (x) => `${esc(x.kod)} · R ${fmtTL(x.bakiye_r)} · GR ${fmtTL(x.bakiye_gr)}`,
        onPick: (x) => { cari = x; E('#nk-cari').value = x.unvan; if (!E('#nk-kes').value) E('#nk-kes').value = x.unvan; tip = num(x.bakiye_r) > num(x.bakiye_gr) ? 'R' : 'GR'; vis(); nkTk?.yukle(); } });
      E('#nk-cari').addEventListener('input', () => { if (!E('#nk-cari').value.trim()) { cari = null; vis(); } });
      // isaretlenirse musterinin acik taksitleri gosterilir; cek tutari onlara sayilir
      const nkTk = $('#nk-tk', m.el) ? taksitBind(m.el, 'nk-tk', () => (E('#nk-isle')?.checked && !plat() ? cari : null), () => { const t = parseNum(E('#nk-t').value); const d = dv.get ? dv.get() : { pb: 'TRY', kur: 1 }; return t > 0 ? t * (d.pb === 'TRY' ? 1 : num(d.kur) || 0) : 0; }) : null;
      if (nkTk) { E('#nk-isle')?.addEventListener('change', () => nkTk.yukle()); E('#nk-t')?.addEventListener('input', () => nkTk.ciz()); E('#nk-cari')?.addEventListener('change', () => nkTk.yukle()); }
      vis();
      const kaydet = async (btn, yeni) => {
        const t = parseNum(E('#nk-t').value);
        if (!(t > 0)) return toast('Tutar girin', 'err');
        if (!E('#nk-v').value) return toast(plat() ? 'Beklenen yatış tarihini seçin' : 'Vade tarihini seçin', 'err');
        const d = dv.check(); if (!d) return;
        if (plat() && !E('#nk-plat').value.trim()) return toast('Platformu yazın', 'err');
        const isle = !n && !plat() && cari && E('#nk-isle')?.checked;
        const row = {
          tur, kaynak: plat() ? E('#nk-plat').value.trim() : (E('#nk-bnk').value.trim() || null),
          belge_no: plat() ? null : (E('#nk-no').value.trim() || null), cari_id: plat() ? null : (cari?.id || null),
          kesideci: plat() ? null : (E('#nk-kes').value.trim() || null), alis_tarihi: plat() ? (n?.alis_tarihi || today()) : (E('#nk-al').value || today()),
          vade: E('#nk-v').value, tutar: t, para_birimi: d.pb, kur: d.pb === 'TRY' ? null : d.kur, aciklama: E('#nk-ac').value.trim() || null,
          fatura_tipi: isle ? tip : (n?.fatura_tipi || null)
        };
        try {
          await busy(btn, async () => {
            if (n) {
              await api.update('nakit_girisleri', `id=eq.${n.id}`, row);
              // cariye islenmis tahsilat varsa tutar / tarih / kur / belge onunla birlikte guncellenir
              if (n.cari_hareket_id && !plat()) await api.update('cari_hareketler', `id=eq.${n.cari_hareket_id}`, { tarih: row.alis_tarihi, alacak: Math.round(t * d.kur * 100) / 100, para_birimi: d.pb, kur: d.kur, doviz_tutar: d.pb === 'TRY' ? null : t, belge_no: [tur, row.belge_no].filter(Boolean).join(' ') || null });
              return;
            }
            const [r] = await api.insert('nakit_girisleri', [row]);
            if (isle) {
              const tlT = Math.round(t * d.kur * 100) / 100;
              const [h] = await api.insert('cari_hareketler', [{ tarih: row.alis_tarihi, cari_id: cari.id, islem: 'Tahsilat', fatura_tipi: tip, alacak: tlT, para_birimi: d.pb, kur: d.kur, doviz_tutar: d.pb === 'TRY' ? null : t, odeme_sekli: tur, belge_no: [tur, row.belge_no].filter(Boolean).join(' '), aciklama: `${tur} · vade ${fmtD(row.vade)}${row.kaynak ? ' · ' + row.kaynak : ''}` }]);
              if (h?.id) await api.update('nakit_girisleri', `id=eq.${r.id}`, { cari_hareket_id: h.id });
              if (h?.id && nkTk) await nkTk.uygula(h.id, row.alis_tarihi, tur);
            }
          });
          m.close(); cache.dirty('cariler'); toast('Kaydedildi', 'ok');
          if (yeni) nakitForm(null, tur); else render();
        } catch (err) { fail(err); }
      };
      E('#nk-ok').onclick = (e) => kaydet(e.currentTarget, false);
      E('#nk-ok2')?.addEventListener('click', (e) => kaydet(e.currentTarget, true));
      $$('[data-dz]', m.el).forEach((b) => b.onclick = () => { m.close(); nakitDurum(n, b.dataset.dz); });
      E('#nk-del')?.addEventListener('click', async () => {
        if (!await confirmBox('Silinsin mi?', n.cari_hareket_id ? 'Kayıt ve cariye işlenmiş tahsilatı birlikte silinecek (cari bakiyesi buna göre düzelir).' : 'Kayıt silinecek.', 'Sil', true)) return;
        try { await api.del('nakit_girisleri', `id=eq.${n.id}`); if (n.cari_hareket_id) { await api.del('cari_hareketler', `id=eq.${n.cari_hareket_id}`); cache.dirty('cariler'); } toast('Silindi', 'ok'); render(); } catch (err) { fail(err); }
      });
    }
  });
}

function nakitDurum(n, durum) {
  const ciro = durum === 'Ciro edildi', kars = durum === 'Karşılıksız', tah = durum === 'Tahsil edildi';
  const tl = Math.round(num(n.tutar) * (n.para_birimi === 'TRY' ? 1 : num(n.kur) || 1) * 100) / 100;
  modal({
    title: `${n.tur} · ${durum}`,
    body: `<p class="small muted" style="margin-top:0">${esc(n.cari_unvan || n.kesideci || n.kaynak || '')} · <b>${fmtPB(n.tutar, n.para_birimi)}</b> · vade ${fmtD(n.vade)}</p>
      ${tah || ciro ? `<div class="field"><label>${tah ? (n.tur === 'Platform' ? 'Hesaba yattığı tarih' : 'Tahsil tarihi') : 'Ciro tarihi'}</label><input class="input" type="date" id="nd-t" value="${(tah && n.yatti_tarihi) || today()}"></div>` : ''}
      ${ciro ? '<div class="field"><label>Kime ciro edildi?</label><input class="input" id="nd-k" placeholder="Örn. tedarikçi adı"></div>' : ''}
      ${kars && n.cari_id ? `<label class="check"><input type="checkbox" id="nd-b" checked> ${esc(n.cari_unvan || '')} carisine ${fmtTL(tl)} borç olarak geri yaz</label>` : ''}
      ${durum === 'Bekliyor' ? `<p class="small">Kayıt tekrar “bekliyor” durumuna alınacak.${n.kasa_hareket_id ? ' Kasaya işlenen tutar geri alınır.' : ''}</p>` : ''}
      ${tah ? kasaSecHtml('nd-ks', 'Para hangi kasaya / hesaba girdi?') : ''}
      ${(kars || durum === 'İptal') && n.kasa_hareket_id ? '<p class="small">Kasaya işlenen tutar geri alınır.</p>' : ''}`,
    foot: `<button class="btn" data-close>Vazgeç</button><button class="btn ${kars ? 'red' : 'primary'}" id="nd-ok">Kaydet</button>`,
    onMount: async (m) => {
      const ks = tah ? await kasaSecBind(m.el, 'nd-ks', 'giris') : null;
      $('#nd-ok', m.el).onclick = async (e) => {
        const patch = { durum, tahsil_tarihi: tah ? ($('#nd-t', m.el).value || today()) : null, ciro_edilen: ciro ? ($('#nd-k', m.el).value.trim() || null) : null };
        if (ciro && !patch.ciro_edilen) return toast('Kime ciro edildiğini yazın', 'err');
        if (ciro) patch.aciklama = [n.aciklama, `Ciro ${fmtD($('#nd-t', m.el).value || today())}`].filter(Boolean).join(' · ');
        try {
          await busy(e.currentTarget, async () => {
            await api.update('nakit_girisleri', `id=eq.${n.id}`, patch);
            if (tah && ks?.kasa() && !n.kasa_hareket_id) {
              const kh = await kasaIsle(ks.kasa(), { tl, pb: n.para_birimi, tutar: num(n.tutar), tarih: patch.tahsil_tarihi, aciklama: `${n.tur} tahsil · ${n.cari_unvan || n.kesideci || n.kaynak || ''}${n.belge_no ? ' · ' + n.belge_no : ''}`, kaynak: 'cek', isaret: 1 });
              if (kh) await api.update('nakit_girisleri', `id=eq.${n.id}`, { kasa_hareket_id: kh }); ks.hatirla();
            }
            if (kars && n.cari_id && $('#nd-b', m.el)?.checked) {
              await api.insert('cari_hareketler', [{ tarih: today(), cari_id: n.cari_id, islem: 'Düzeltme', fatura_tipi: n.fatura_tipi || 'GR', borc: tl, para_birimi: 'TRY', kur: 1, belge_no: [n.tur, n.belge_no].filter(Boolean).join(' '), aciklama: `Karşılıksız ${n.tur.toLocaleLowerCase('tr-TR')} · vade ${fmtD(n.vade)}` }]);
            }
          });
          m.close(); cache.dirty('cariler'); toast('Kaydedildi', 'ok'); render();
        } catch (err) { fail(err); }
      };
    }
  });
}

/* ------------------------------------------------------------------ */
/* Baslat                                                              */
/* ------------------------------------------------------------------ */
/* Yeni surum yayinlaninca acik uygulamayi kendiliginden yenile */
/* Satir ici onclick yerine tek dinleyici (siteye katı script guvenligi uygulanabilsin diye) */
function geriGit() { if (yigin.length > 1) history.back(); else go('#/', true); }
const DATA_FN = { cinKur: () => state.cinKurCtx && cinKurForm(state.cinKurCtx.c, state.cinKurCtx.kur), geriGit, render: () => render(), malAlisi: () => malAlisi(), tahsilat: () => tahsilat(), urunForm: () => urunForm(), stokDuzelt: () => stokDuzelt(), cariForm: () => cariForm() };
document.addEventListener('click', (e) => {
  const el = e.target.closest?.('[data-nav],[data-fn]'); if (!el) return;
  if (el.dataset.nav !== undefined) { e.preventDefault(); go(el.dataset.nav); return; }
  const f = DATA_FN[el.dataset.fn]; if (f) { e.preventDefault(); f(); }
});
/* ------------------------------------------------------------------ */
/* B2B BAYİ PORTALI: musteri kullanicilari ve portaldan gelen siparisler  */
/* Musteri bayi.html'e kendi kullanici adi + sifresiyle girer; neleri yapabilecegini burada secilen yetkiler belirler.
   Portaldan gelen siparis once "Onay bekliyor" talebidir (stok ve cariye dokunmaz); onaylaninca gercek siparis acilir. */
// Ayarlar > Odeme linki > Link alan adi (orn. gradde.netlify.app) tanimliysa bayi portali adresi de onunla verilir
const bayiUrl = () => {
  const ad = String(state.ayarlar?.odeme_link?.alan_adi || '').trim().replace(/^https?:\/\//i, '').replace(/\/.*$/, '');
  return ad ? `https://${ad}/bayi` : `${location.origin}${location.pathname.replace(/[^/]*$/, '')}bayi`;
};
const B2B_VARS = { siparis: true, oto_onay: false, tum_urunler: false, stok: true, siparislerim: true, ekstre_r: false, ekstre_gr: true, kart_odeme: false, odeme_tipi: 'GR', max_taksit: 1, fatura: 'GR' };
const B2B_YETKI = [
  ['Sipariş', [['siparis', 'Sipariş verebilsin', 'Sadece size özel fiyatı tanımlı ürünleri görür; fiyatları değiştiremez'], ['tum_urunler', 'Özel fiyatı olmayan ürünleri de liste fiyatıyla görsün', ''], ['stok', 'Stok durumunu görsün', 'Stokta / az stok / yok / yolda (adet gösterilmez)'], ['oto_onay', 'Siparişleri onay beklemeden işlensin', 'Risk limiti aşılırsa yine onayınıza düşer']]],
  ['Görüntüleme', [['siparislerim', 'Sipariş geçmişini görsün', 'Siparişleri, durumu (hazırlanıyor / sevk edildi), kalemleri'], ['ekstre_gr', 'Cari hareketlerini ve bakiyesini görsün', 'R ve GR hareketleri tek cari hesap olarak birlikte görünür (bakiye = R + GR); R/GR harfleri gösterilmez']]],
  ['Ödeme', [['kart_odeme', 'Kredi kartıyla ödeme yapabilsin', 'PayTR ile; ödeme otomatik cariye tahsilat olarak düşer']]]
];
const b2bYetkiOzet = (y) => {
  y = { ...B2B_VARS, ...(y || {}) };
  return [y.siparis && `Sipariş${y.oto_onay ? ' (onaysız)' : ''}`, y.siparislerim && 'Geçmiş', (y.ekstre_r || y.ekstre_gr) && 'Ekstre', y.kart_odeme && `Kart${y.max_taksit > 1 ? ` (${y.max_taksit} taksit)` : ''}`].filter(Boolean).join(' · ') || 'Yetki yok';
};
function b2bYetkiFormu(y) {
  y = { ...B2B_VARS, ...(y || {}) };
  y.ekstre_gr = !!(y.ekstre_r || y.ekstre_gr); // eski kayitlar: R ya da GR ekstresi aciksa tek "ekstre" yetkisi
  return `${B2B_YETKI.map(([g, l]) => `<div class="section-title" style="margin-top:10px">${g}</div><div class="card" style="margin:0 0 6px;padding:6px 12px">${l.map(([k, t, a]) => `<label class="check" style="display:flex;gap:10px;align-items:flex-start;padding:7px 0"><input type="checkbox" data-y="${k}" ${y[k] ? 'checked' : ''} style="margin-top:3px"><span><b style="font-weight:600">${t}</b>${a ? `<div class="tiny">${a}</div>` : ''}</span></label>`).join('')}
      ${g === 'Ödeme' ? `<div class="grid2" style="margin:6px 0"><div class="field"><label>En fazla taksit</label><select class="input" data-yv="max_taksit">${[1, 2, 3].map((n) => `<option value="${n}" ${+y.max_taksit === n ? 'selected' : ''}>${n === 1 ? 'Tek çekim' : `${n} taksit`}</option>`).join('')}</select></div></div>` : ''}</div>`).join('')}
    <p class="tiny" style="margin:8px 2px 0">Portaldan gelen siparişler <b>GR</b> sipariş olarak açılır, kartla ödemeler <b>GR</b> hesabına düşer. Müşteri cari hesabını, siparişlerini ve bakiyesini R ve GR birlikte tek hesap olarak görür; R/GR ile ilgili hiçbir şey görmez.</p>`;
}
const b2bYetkiOku = (el) => {
  const y = { ...B2B_VARS };
  $$('[data-y]', el).forEach((c) => { y[c.dataset.y] = c.checked; });
  $$('[data-yv]', el).forEach((s) => { y[s.dataset.yv] = s.dataset.yv === 'max_taksit' ? +s.value : s.value; });
  y.fatura = 'GR'; y.odeme_tipi = 'GR'; y.ekstre_r = false; // portal her zaman GR
  return y;
};
// Bayi portalinda bu carinin siparis verebilecegi urunler: yonetici tek tek secer (b2b_urun_secimi).
async function b2bUrunSecimi(c) {
  const [urunler, mf, secR] = await Promise.all([cache.urunler(), api.get('musteri_fiyatlari', `select=urun_id,fiyat,para_birimi&cari_id=eq.${c.id}`), api.get('b2b_urun_secimi', `select=*&cari_id=eq.${c.id}`)]);
  const M = Object.fromEntries(mf.map((x) => [x.urun_id, x]));
  const ls = urunler.filter((u) => u.aktif !== false);
  const ilk = secR[0];
  let aktif = ilk ? ilk.aktif : true;
  // ilk kez aciliyorsa: musteriye ozel fiyati olan urunler secili gelir (portalda bugun gorunenler)
  const sec = new Set(ilk ? (ilk.urunler || []).map(Number) : ls.filter((u) => num(M[u.id]?.fiyat) > 0).map((u) => u.id));
  const kats = [...new Set(ls.map((u) => u.kategori || '').filter(Boolean))].sort((a, b) => a.localeCompare(b, 'tr'));
  let ara = '', kat = '', sadeceSecili = false;
  const fiyatYazi = (u) => { const m = M[u.id]; return num(m?.fiyat) > 0 ? `<span class="badge b-green">özel ${fmtPB(m.fiyat, m.para_birimi || 'TRY')}</span>` : num(u.satis_fiyati) > 0 ? `<span class="badge">liste ${fmtTL(u.satis_fiyati)}</span>` : '<span class="badge b-orange">fiyatsız görünür</span>'; };
  const norm = (x) => String(x || '').toLocaleLowerCase('tr-TR');
  modal({
    title: `${c.unvan} · portalda görünecek ürünler`,
    wide: true,
    body: `<label class="check" style="display:flex;gap:10px;align-items:flex-start;margin:0 0 10px"><input type="checkbox" id="us-aktif" ${aktif ? 'checked' : ''} style="margin-top:3px"><span><b>Sadece seçtiğim ürünler görünsün</b><div class="tiny">Açıkken müşteri portalda yalnızca aşağıda işaretlediğiniz ürünleri görür ve sipariş verebilir. Fiyat: müşteriye özel fiyatı varsa o, yoksa ürünün liste (satış) fiyatı. İkisi de yoksa ürün portalda <b>fiyatsız</b> görünür; müşteri sipariş verebilir, fiyatını siz onay ekranında girersiniz. Kapalıyken eskisi gibi müşteriye özel fiyatı olan ürünler görünür.</div></span></label>
      <div id="us-govde">
      <div style="display:flex;gap:8px;flex-wrap:wrap;margin-bottom:8px"><input class="input" id="us-ara" placeholder="Ürün ara (ad, kod)" style="flex:1 1 200px">
        <select class="input" id="us-kat" style="flex:0 1 200px"><option value="">Tüm kategoriler</option>${kats.map((k) => `<option>${esc(k)}</option>`).join('')}</select></div>
      <div class="btn-row" style="margin:0 0 8px;align-items:center"><button class="btn sm" id="us-hepsi">Görünenleri seç</button><button class="btn sm" id="us-hic">Görünenleri kaldır</button><button class="btn sm" id="us-ozel">Özel fiyatlıları seç</button>
        <label class="check" style="margin-left:auto"><input type="checkbox" id="us-sec"> <span class="tiny">Sadece seçilenleri göster</span></label></div>
      <div class="tiny" id="us-say" style="margin-bottom:6px"></div>
      <div class="list" id="us-lst" style="max-height:52vh;overflow:auto"></div></div>`,
    foot: '<button class="btn" data-close>Vazgeç</button><button class="btn primary" id="us-ok">Kaydet</button>',
    onMount: (m) => {
      const gor = () => ls.filter((u) => (!kat || (u.kategori || '') === kat) && (!sadeceSecili || sec.has(u.id)) && (!ara || norm(`${u.ad} ${u.kod}`).includes(ara)));
      const ciz = () => {
        $('#us-govde', m.el).style.opacity = aktif ? '' : '.45';
        const g = gor();
        $('#us-say', m.el).innerHTML = `<b>${sec.size}</b> ürün seçili · listede ${g.length} ürün${(() => { const n2 = [...sec].filter((id) => { const u = ls.find((x) => x.id === id); return u && !(num(M[id]?.fiyat) > 0) && !(num(u.satis_fiyati) > 0); }).length; return n2 ? ` · <span style="color:var(--orange)">${n2} seçili ürün portalda fiyatsız görünür (fiyatı onayda girersiniz)</span>` : ''; })()}`;
        $('#us-lst', m.el).innerHTML = g.slice(0, 600).map((u) => `<label class="row" style="gap:10px;cursor:pointer;align-items:center"><input type="checkbox" data-u="${u.id}" ${sec.has(u.id) ? 'checked' : ''}>
          <div class="main-col"><div class="t">${esc(u.ad)}</div><div class="st">${esc([u.kod, u.kategori].filter(Boolean).join(' · '))}</div></div><div>${fiyatYazi(u)}</div></label>`).join('') + (g.length > 600 ? `<div class="empty">İlk 600 ürün gösteriliyor, aramayı daraltın</div>` : '') || '<div class="empty">Ürün bulunamadı</div>';
      };
      $('#us-lst', m.el).onchange = (e) => { const c2 = e.target.closest('[data-u]'); if (!c2) return; c2.checked ? sec.add(+c2.dataset.u) : sec.delete(+c2.dataset.u); ciz(); };
      $('#us-aktif', m.el).onchange = (e) => { aktif = e.target.checked; ciz(); };
      $('#us-ara', m.el).oninput = (e) => { ara = norm(e.target.value.trim()); ciz(); };
      $('#us-kat', m.el).onchange = (e) => { kat = e.target.value; ciz(); };
      $('#us-sec', m.el).onchange = (e) => { sadeceSecili = e.target.checked; ciz(); };
      $('#us-hepsi', m.el).onclick = () => { gor().forEach((u) => sec.add(u.id)); ciz(); };
      $('#us-hic', m.el).onclick = () => { gor().forEach((u) => sec.delete(u.id)); ciz(); };
      $('#us-ozel', m.el).onclick = () => { ls.forEach((u) => { if (num(M[u.id]?.fiyat) > 0) sec.add(u.id); }); ciz(); };
      $('#us-ok', m.el).onclick = (e) => busy(e.currentTarget, async () => {
        await api.insert('b2b_urun_secimi', [{ cari_id: c.id, aktif, urunler: [...sec], guncelleme: new Date().toISOString() }], { upsert: true, onConflict: 'cari_id' });
        toast(aktif ? `Portalda ${sec.size} ürün görünecek` : 'Ürün seçimi kapatıldı; özel fiyatlı ürünler görünür', 'ok'); m.close();
        const o = $('#bk-us-ozet'); if (o) o.textContent = aktif ? `Sadece seçilen ${sec.size} ürün görünüyor` : 'Seçim yapılmadı: müşteriye özel fiyatı olan ürünler görünüyor';
      }).catch(fail);
      ciz();
    }
  });
}
// Hassas bilgi gostermeden once kimlik dogrulama: bu cihazin parmak izi / Face ID'si (WebAuthn), yoksa program sifresi.
// Not: cihaz uzerinde bir onay adimidir; asil koruma sunucudaki yonetici kontroludur.
const b64u = (b) => btoa(String.fromCharCode(...new Uint8Array(b))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const unb64u = (s) => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));
// cihazda parmak izi / Face ID var mi: onceden ogrenilir (Safari dogrulamayi ancak dokunusun hemen ardindan acar)
let bioVar = null;
try { window.PublicKeyCredential?.isUserVerifyingPlatformAuthenticatorAvailable?.().then((v) => { bioVar = !!v; }, () => { bioVar = false; }); } catch { bioVar = false; }
async function kimlikDogrula(neden) {
  const u = api.session?.user || {}, anahtar = `ssc_bio_${u.id || ''}`;
  let bio = bioVar;
  if (bio === null) { try { bio = !!window.PublicKeyCredential && (await PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable()); } catch { bio = false; } }
  if (bio) {
    try {
      const challenge = crypto.getRandomValues(new Uint8Array(32));
      let id = null; try { id = localStorage.getItem(anahtar); } catch {}
      if (!id) { // bu cihazda ilk kullanim: parmak izi / Face ID kaydi (kayit sirasinda da dogrulama istenir)
        const c = await navigator.credentials.create({ publicKey: { challenge, rp: { name: 'Sipariş Stok Cari' },
          user: { id: new TextEncoder().encode(String(u.id || 'kullanici')), name: u.email || 'kullanici', displayName: u.user_metadata?.ad || u.email || 'Kullanıcı' },
          pubKeyCredParams: [{ type: 'public-key', alg: -7 }, { type: 'public-key', alg: -257 }],
          authenticatorSelection: { authenticatorAttachment: 'platform', userVerification: 'required', residentKey: 'discouraged' }, timeout: 60000 } });
        try { localStorage.setItem(anahtar, b64u(c.rawId)); } catch {}
        return true;
      }
      await navigator.credentials.get({ publicKey: { challenge, allowCredentials: [{ type: 'public-key', id: unb64u(id) }], userVerification: 'required', timeout: 60000 } });
      return true;
    } catch (e) { console.warn('biyometrik', e); /* iptal ya da kayit silinmis: program sifresiyle devam */ }
  }
  return new Promise((res) => modal({
    title: 'Kimliğinizi doğrulayın',
    body: `<p class="small" style="margin:0 0 10px">${esc(neden)} için ${bio ? 'parmak izi / Face ID doğrulanamadı; ' : ''}programa giriş şifrenizi yazın.</p>
      <div class="field"><label>Şifreniz (${esc(u.email || '')})</label><input class="input" type="password" id="kd-s" autocomplete="current-password"></div>`,
    foot: '<button class="btn" data-close>Vazgeç</button><button class="btn primary" id="kd-ok">Doğrula</button>',
    onClose: () => res(false),
    onMount: (m) => {
      const ok = () => busy($('#kd-ok', m.el), async () => {
        await api.auth('token?grant_type=password', { email: u.email, password: $('#kd-s', m.el).value }); // sadece dogrulama; oturum degismez
        res(true); m.close();
      }).catch(() => toast('Şifre hatalı', 'err'));
      $('#kd-ok', m.el).onclick = ok;
      $('#kd-s', m.el).addEventListener('keydown', (e) => { if (e.key === 'Enter') ok(); });
      setTimeout(() => $('#kd-s', m.el)?.focus(), 50);
    }
  }));
}
// Bayi portali kullanicisinin kayitli sifresi (yonetici). Cevrimdisi kuyruga / onbellege girmemesi icin dogrudan istek.
async function b2bSifreGetir(id) {
  if (!navigator.onLine) throw new Error('Şifreyi görmek için internet bağlantısı gerekli');
  if (api.session && api.session.expires_at - Date.now() < 60000) await api.refresh();
  const r = await fetch(`${CFG.url}/rest/v1/rpc/b2b_sifre_goster`, { method: 'POST', headers: { apikey: CFG.key, Authorization: `Bearer ${api.session?.access_token}`, 'Content-Type': 'application/json' }, body: JSON.stringify({ p_id: id }) });
  const j = await r.json().catch(() => null);
  if (!r.ok) throw new Error(j?.message || 'Şifre alınamadı');
  return j;
}
async function b2bKullanicilar(c) {
  if (!isAdmin()) return toast('Bayi portalı kullanıcılarını sadece yönetici düzenleyebilir', 'err');
  const lst = await api.get('b2b_kullanicilari', `select=id,cari_id,ad,kullanici,aktif,yetkiler,son_giris,olusturma&cari_id=eq.${c.id}&order=id.asc`);
  const mesaj = (u, sifre) => `Merhaba ${u.ad},\n${state.ayarlar?.firma_adi || 'Firmamızın'} bayi portalına buradan girebilirsiniz:\n${bayiUrl()}\n\nKullanıcı adı: ${u.kullanici}\n${sifre ? `Şifre: ${sifre}` : 'Şifrenizi ayrıca ileteceğim.'}\n\nPortaldan size özel fiyatlarla sipariş verebilir${u.yetkiler?.ekstre_r || u.yetkiler?.ekstre_gr ? ', cari hesabınızı görebilir' : ''}${u.yetkiler?.kart_odeme ? ', kartla ödeme yapabilir' : ''}siniz. Telefonda Paylaş → “Ana Ekrana Ekle” ile uygulama gibi kullanabilirsiniz. Şifrenizi portalda “Hesabım”dan değiştirebilirsiniz.`;
  const kurulum = (u, sifre) => modal({
    title: `${u.ad} · portal bilgileri`,
    body: `<p class="small" style="margin:0 0 10px">Bu bilgileri müşteriye gönderin.${sifre ? '' : ' Şifreyi mesaja eklemek için <b>Şifreyi göster</b>e basın (parmak izi / Face ID ister).'}</p>
      <div class="card" style="margin:0 0 10px;white-space:pre-line;font-size:15px">${esc(mesaj(u, sifre))}</div>`,
    foot: `<button class="btn" data-close>Kapat</button>${sifre ? '' : `<button class="btn" id="kr-sg">${icon('lock')}Şifreyi göster</button>`}<button class="btn" id="kr-kp">Kopyala</button><a class="btn green" target="_blank" rel="noopener" href="https://wa.me/${(c.telefon || '').replace(/\D/g, '').replace(/^0/, '90').replace(/^(5\d{9})$/, '90$1')}?text=${encodeURIComponent(mesaj(u, sifre))}">WhatsApp ile gönder</a>`,
    onMount: (m) => {
      $('#kr-kp', m.el).onclick = async () => { try { await navigator.clipboard.writeText(mesaj(u, sifre)); toast('Kopyalandı', 'ok'); } catch { toast('Kopyalanamadı', 'err'); } };
      $('#kr-sg', m.el)?.addEventListener('click', (e) => busy(e.currentTarget, async () => {
        if (!(await kimlikDogrula(`${u.ad} kullanıcısının şifresini görmek`))) return;
        const s = await b2bSifreGetir(u.id);
        if (!s) return toast('Bu kullanıcının şifresi kayıtlı değil (bu özellikten önce belirlendi ya da müşteri portalda değiştirdi). “Yeni şifre” ile belirleyin; sonra burada görünür.', 'err');
        m.close(); kurulum(u, s);
      }).catch(fail));
    }
  });
  const yeniden = () => { $('#modal-root').innerHTML = ''; document.body.style.overflow = ''; b2bKullanicilar(c); };
  const yetkiDuzenle = (u) => modal({
    title: `${u.ad} · yetkiler`,
    body: `<div class="field"><label>Kişinin adı</label><input class="input" id="yt-ad" value="${esc(u.ad)}"></div>${b2bYetkiFormu(u.yetkiler)}`,
    foot: '<button class="btn" data-close>Vazgeç</button><button class="btn primary" id="yt-ok">Kaydet</button>',
    onMount: (m) => { $('#yt-ok', m.el).onclick = (e) => busy(e.currentTarget, async () => {
      const ad = $('#yt-ad', m.el).value.trim(); if (!ad) throw new Error('Kişinin adını yazın');
      await api.req('PATCH', `b2b_kullanicilari?id=eq.${u.id}`, { body: { ad, yetkiler: b2bYetkiOku(m.el) }, prefer: 'return=minimal' });
      toast('Yetkiler kaydedildi', 'ok'); yeniden();
    }).catch(fail); }
  });
  const sifreForm = (u) => modal({
    title: `${u.ad} · kullanıcı adı ve şifre`,
    body: `<div class="field"><label>Kullanıcı adı</label><input class="input" id="sf-k" autocapitalize="off" value="${esc(u.kullanici || '')}"></div>
      <div class="field"><label>Yeni şifre</label><input class="input" id="sf-s" value="${rastSifre()}${rastSifre().slice(0, 2)}"><div class="hint">En az 6 karakter. Şifre değişince müşterinin açık oturumu kapanır, yeni şifreyle girer.</div></div>`,
    foot: '<button class="btn" data-close>Vazgeç</button><button class="btn primary" id="sf-ok">Kaydet</button>',
    onMount: (m) => { $('#sf-ok', m.el).onclick = (e) => busy(e.currentTarget, async () => {
      const k = $('#sf-k', m.el).value.trim(), s = $('#sf-s', m.el).value;
      await api.rpc('b2b_kullanici_ayarla', { p_id: u.id, p_kullanici: k, p_sifre: s });
      $('#modal-root').innerHTML = ''; kurulum({ ...u, kullanici: k.toLocaleLowerCase('tr-TR') }, s);
    }).catch(fail); }
  });
  const kAd = (s) => s.toLocaleLowerCase('tr-TR').replace(/ç/g, 'c').replace(/ğ/g, 'g').replace(/ı/g, 'i').replace(/ö/g, 'o').replace(/ş/g, 's').replace(/ü/g, 'u').replace(/[^a-z0-9]/g, '').slice(0, 20);
  modal({
    title: `${c.unvan} · Bayi portalı`,
    wide: true,
    body: `<p class="small" style="margin:0 0 12px">Müşteri <b>${esc(bayiUrl().replace(/^https?:\/\//, ''))}</b> adresinden kendi kullanıcı adı ve şifresiyle girer. <b>Sadece bu carinin</b> bilgilerini görür; neleri yapabileceğini aşağıdaki yetkilerle siz seçersiniz. Sipariş fiyatları bu carinin <b>müşteriye özel fiyatlarından</b> gelir, müşteri değiştiremez. Portaldan gelen siparişler onayınıza düşer (menü: Bayi portalı).</p>
      <div class="card" style="margin:0 0 14px;display:flex;align-items:center;gap:10px;flex-wrap:wrap;padding:10px 12px"><div style="flex:1 1 220px"><b>Sipariş verebileceği ürünler</b><div class="tiny" id="bk-us-ozet">yükleniyor…</div></div><button class="btn" id="bk-us">${icon('box')}Ürünleri seç</button></div>
      <div class="list" id="bk-lst" style="margin-bottom:14px">${lst.length ? lst.map((u) => `<div class="row" style="align-items:flex-start;gap:10px;cursor:default">
        <div class="main-col"><div class="t"><b>${esc(u.ad)}</b> ${u.kullanici ? `<span class="badge">${esc(u.kullanici)}</span>` : ''} ${u.aktif ? '<span class="badge b-green">Açık</span>' : '<span class="badge b-red">Kapalı</span>'}</div>
          <div class="st">${esc(b2bYetkiOzet(u.yetkiler))}</div><div class="tiny">${u.son_giris ? `Son giriş ${new Date(u.son_giris).toLocaleString('tr-TR', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' })}` : 'Henüz giriş yapmadı'}</div></div>
        <div class="btn-row" style="margin:0;justify-content:flex-end">
          <button class="btn sm" data-yt="${u.id}">Yetkiler</button>
          ${u.aktif ? `<button class="btn sm" data-kur="${u.id}">Bilgileri gönder</button><button class="btn sm" data-sf="${u.id}">Yeni şifre</button>` : ''}
          <button class="btn sm" data-ac="${u.id}">${u.aktif ? 'Kapat' : 'Aç'}</button><button class="btn sm red" data-sil="${u.id}">Sil</button></div></div>`).join('') : '<div class="empty">Bu cari için henüz portal kullanıcısı yok</div>'}</div>
      <div class="section-title">Yeni kullanıcı</div>
      <div class="card" style="margin:0" id="bk-form"><div class="grid2">
        <div class="field"><label>Kişinin adı</label><input class="input" id="bk-ad" placeholder="Örn. Ahmet Yılmaz" value="${lst.length ? '' : esc(c.yetkili || '')}"></div>
        <div class="field"><label>Kullanıcı adı</label><input class="input" id="bk-k" autocapitalize="off" value="${lst.length ? '' : esc(kAd(c.yetkili || c.unvan.split(' ')[0] || ''))}"></div>
        <div class="field"><label>Şifre</label><input class="input" id="bk-s" value="${rastSifre()}${rastSifre().slice(0, 2)}"></div></div>
        ${b2bYetkiFormu(null)}
        <button class="btn primary" id="bk-yeni" style="margin-top:8px">Kullanıcı oluştur</button></div>`,
    foot: '<button class="btn" data-close>Kapat</button>',
    onMount: (m) => {
      api.get('b2b_urun_secimi', `select=aktif,urunler&cari_id=eq.${c.id}`).then(([x]) => { const o = $('#bk-us-ozet', m.el); if (o) o.textContent = x?.aktif ? `Sadece seçilen ${x.urunler?.length || 0} ürün görünüyor` : 'Seçim yapılmadı: müşteriye özel fiyatı olan ürünler görünüyor'; }).catch(() => {});
      $('#bk-us', m.el).onclick = () => b2bUrunSecimi(c).catch(fail);
      $('#bk-ad', m.el).addEventListener('input', (e) => { const k = $('#bk-k', m.el); if (!k.dataset.elle) k.value = kAd(e.target.value); });
      $('#bk-k', m.el).addEventListener('input', (e) => { e.target.dataset.elle = '1'; });
      $('#bk-yeni', m.el).onclick = (e) => busy(e.currentTarget, async () => {
        const ad = $('#bk-ad', m.el).value.trim(), k = $('#bk-k', m.el).value.trim(), s = $('#bk-s', m.el).value;
        if (!ad) throw new Error('Kişinin adını yazın'); if (!k) throw new Error('Kullanıcı adı girin'); if (s.length < 6) throw new Error('Şifre en az 6 karakter olmalı');
        const [u] = await api.req('POST', 'b2b_kullanicilari?select=id,cari_id,ad,kullanici,aktif,yetkiler', { body: { cari_id: c.id, ad, yetkiler: b2bYetkiOku($('#bk-form', m.el)) }, prefer: 'return=representation' });
        try { await api.rpc('b2b_kullanici_ayarla', { p_id: u.id, p_kullanici: k, p_sifre: s }); }
        catch (err) { await api.req('DELETE', `b2b_kullanicilari?id=eq.${u.id}`, { prefer: 'return=minimal' }).catch(() => {}); throw err; }
        $('#modal-root').innerHTML = ''; kurulum({ ...u, kullanici: k.toLocaleLowerCase('tr-TR') }, s);
      }).catch(fail);
      $('#bk-lst', m.el).addEventListener('click', async (e) => {
        const b = e.target.closest('button'); if (!b) return;
        const id = +(b.dataset.yt || b.dataset.kur || b.dataset.sf || b.dataset.ac || b.dataset.sil), u = lst.find((x) => x.id === id); if (!u) return;
        if (b.dataset.yt) return yetkiDuzenle(u);
        if (b.dataset.kur) return kurulum(u, null);
        if (b.dataset.sf) return sifreForm(u);
        if (b.dataset.sil) {
          if (!(await confirmBox('Kullanıcı silinsin mi?', `${esc(u.ad)} portala bir daha giremez. Verdiği siparişler programda kalır.`, 'Sil', true))) return;
          try { await api.req('DELETE', `b2b_kullanicilari?id=eq.${u.id}`, { prefer: 'return=minimal' }); yeniden(); } catch (err) { fail(err); }
          return;
        }
        if (u.aktif && !(await confirmBox('Kullanıcı kapatılsın mı?', `${esc(u.ad)} portala artık giremez. İstediğiniz zaman tekrar açabilirsiniz.`, 'Kapat', true))) return;
        try { await api.req('PATCH', `b2b_kullanicilari?id=eq.${u.id}`, { body: { aktif: !u.aktif }, prefer: 'return=minimal' }); yeniden(); } catch (err) { fail(err); }
      });
    }
  });
}
// Portal siparisi: kalemleri goster, istenirse miktar / fiyat duzeltip onayla ya da reddet
async function b2bTalep(t, sonra) {
  const [c] = await api.get('v_cariler', `select=id,unvan,bakiye,risk_limiti,risk_toplam&id=eq.${t.cari_id}`);
  const urun = await cache.urunler().catch(() => []);
  const stokU = (id) => urun.find((u) => u.id === id);
  const bek = t.durum === 'Onay bekliyor';
  const kal = (t.kalemler || []).map((k) => ({ ...k }));
  const risk = c && c.risk_limiti !== null && num(c.risk_toplam) + num(t.genel_toplam) > num(c.risk_limiti);
  modal({
    title: `Bayi siparişi #${t.id} · ${c?.unvan || ''}`,
    wide: true,
    body: `<div style="margin-bottom:10px"><span class="badge ${{ 'Onay bekliyor': 'b-orange', Onaylandı: 'b-green', Reddedildi: 'b-red' }[t.durum] || ''}">${esc(t.durum)}</span> ${tipBadge(t.fatura_tipi)} ${t.gonderim_sekli ? `<span class="badge">${esc(t.gonderim_sekli)}</span>` : ''}
        <span class="tiny">· ${esc(t.kullanici_ad || '')} · ${new Date(t.olusturma).toLocaleString('tr-TR', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' })}</span></div>
      ${t.aciklama ? `<div class="card" style="padding:10px 14px;margin-bottom:10px"><b>Müşteri notu:</b> ${esc(t.aciklama)}</div>` : ''}
      ${t.red_nedeni ? `<div class="card" style="padding:10px 14px;margin-bottom:10px;border-left:4px solid var(--red)"><b>Ret nedeni:</b> ${esc(t.red_nedeni)}</div>` : ''}
      ${bek && risk ? riskAlarm(c, num(t.genel_toplam), 'BU SİPARİŞLE RİSK LİMİTİ AŞILIYOR') : ''}
      <div class="table-wrap"><table class="tbl"><thead><tr><th>Ürün</th><th class="r">Stok</th><th class="r">Miktar</th><th class="r">Birim fiyat (KDV hariç)</th><th class="r">Tutar</th></tr></thead>
        <tbody>${kal.map((k, i) => { const u = stokU(k.urun_id); return `<tr><td><a href="#/urun/${k.urun_id}"><b>${esc(k.ad)}</b></a><div class="tiny">${esc(k.kod || '')}${k.pb && k.pb !== 'TRY' ? ` · ${fmtPB(k.doviz_fiyat, k.pb)} × ${fmtN(k.kur)}` : ''}</div></td>
          <td class="r small ${u && num(u.sevk_sonrasi_stok) < num(k.miktar) ? 'neg' : ''}">${u ? fmtN(u.sevk_sonrasi_stok) : ''}</td>
          <td class="r">${bek ? `<input class="input" data-m="${i}" inputmode="decimal" value="${fmtN(k.miktar)}" style="width:80px;text-align:right">` : fmtN(k.miktar)}</td>
          <td class="r">${bek ? `<input class="input" data-f="${i}" inputmode="decimal" value="${k.birim_fiyat === null ? '' : fmtN(k.birim_fiyat)}" ${k.birim_fiyat === null ? 'placeholder="Fiyat girin" style="width:110px;text-align:right;border-color:var(--orange)"' : 'style="width:110px;text-align:right"'}>${k.birim_fiyat === null ? '<div class="tiny" style="color:var(--orange)">portalda fiyatsız</div>' : ''}` : fmtTL(k.birim_fiyat)}</td>
          <td class="r" data-tt="${i}">${fmtTL(num(k.miktar) * num(k.birim_fiyat))}</td></tr>`; }).join('')}</tbody></table></div>
      <div id="bt-top" class="small" style="text-align:right;margin-top:8px"></div>
      ${bek && kal.some((k) => k.birim_fiyat === null) ? '<div class="card" style="padding:10px 14px;margin:10px 0;border-left:4px solid var(--orange)"><b>Fiyatı olmayan ürün var.</b> Müşteri bu ürünleri portalda fiyatsız gördü; onaylamadan önce turuncu kutulara fiyat girin.<label class="check" style="display:flex;gap:8px;align-items:flex-start;margin-top:8px"><input type="checkbox" id="bt-mf" checked style="margin-top:3px"> <span class="small">Girdiğim fiyatları bu müşterinin <b>özel fiyatı</b> olarak kaydet (sonraki siparişlerde portalda bu fiyatla görünür)</span></label></div>' : ''}
      ${bek ? `<p class="tiny">Fiyatlar müşteriye özel fiyatlardan geldi. Burada değiştirirseniz sipariş yeni fiyatla açılır (müşterinin kayıtlı fiyatı değişmez). Onaylayınca sipariş “Beklemede” olarak açılır ve cariye işlenir; stoktan sevk edince düşer.</p>
        <div class="field"><label>Reddederseniz nedeni (müşteri görür)</label><input class="input" id="bt-red" placeholder="Örn. Ürün stokta yok, telefonla görüşelim"></div>` : ''}`,
    foot: bek ? '<button class="btn" data-close>Kapat</button><button class="btn red" id="bt-r">Reddet</button><button class="btn green" id="bt-ok">Onayla, siparişi aç</button>'
      : `<button class="btn" data-close>Kapat</button>${isAdmin() && ['Reddedildi', 'İptal'].includes(t.durum) ? `<button class="btn red" id="bt-sil">${icon('trash')}Kaydı sil</button>` : ''}${t.siparis_id ? `<button class="btn primary" id="bt-sip">Siparişi aç</button>` : ''}`,
    onMount: (m) => {
      const kdvO = t.fatura_tipi === 'R' ? num(t.kdv_orani) : 0;
      const top = () => { const a = kal.reduce((s, k) => s + Math.round(num(k.miktar) * num(k.birim_fiyat) * 100) / 100, 0); $('#bt-top', m.el).innerHTML = `Ara toplam <b>${fmtTL(a)}</b>${kdvO ? ` · KDV ${fmtTL(a * kdvO)}` : ''} · Genel toplam <b>${fmtTL(a + Math.round(a * kdvO * 100) / 100)}</b>`; };
      top();
      $$('[data-m],[data-f]', m.el).forEach((inp) => inp.addEventListener('input', () => {
        const i = +(inp.dataset.m ?? inp.dataset.f), alan = inp.dataset.m !== undefined ? 'miktar' : 'birim_fiyat';
        kal[i][alan] = alan === 'birim_fiyat' && t.kalemler[i].birim_fiyat === null && !inp.value.trim() ? null : parseNum(inp.value);
        $(`[data-tt="${i}"]`, m.el).textContent = fmtTL(num(kal[i].miktar) * num(kal[i].birim_fiyat)); top();
      }));
      $('#bt-sip', m.el)?.addEventListener('click', () => { m.close(); go(`#/siparis/${t.siparis_id}`); });
      // reddedilen / iptal edilen talep kaydi: tamamen silinir, musterinin portalindan da kalkar
      $('#bt-sil', m.el)?.addEventListener('click', (e) => busy(e.currentTarget, async () => {
        if (!(await confirmBox('Kayıt silinsin mi?', `Bayi siparişi #${t.id} (${t.durum.toLocaleLowerCase('tr-TR')}) kalıcı olarak silinir; müşterinin portalından da kalkar. Geri alınamaz.`, 'Sil', true))) return;
        await api.rpc('b2b_talep_sil', { p_id: t.id }).catch((er) => { throw /b2b_talep_sil|PGRST202|could not find/i.test(er.message) ? new Error('Silme özelliği veritabanında henüz etkin değil (b2b_talep_sil fonksiyonu eklenmeli).') : er; });
        m.close(); toast('Kayıt silindi', 'ok'); sonra && sonra();
      }).catch(fail));
      $('#bt-r', m.el)?.addEventListener('click', (e) => busy(e.currentTarget, async () => {
        if (!(await confirmBox('Sipariş reddedilsin mi?', 'Müşteri portalda “Reddedildi” olarak görür.', 'Reddet', true))) return;
        await api.rpc('b2b_talep_reddet', { p_id: t.id, p_neden: $('#bt-red', m.el).value });
        m.close(); toast('Reddedildi', 'ok'); sonra && sonra();
      }).catch(fail));
      $('#bt-ok', m.el)?.addEventListener('click', (e) => busy(e.currentTarget, async () => {
        const bos = kal.filter((k) => k.birim_fiyat === null);
        if (bos.length) throw new Error(`Fiyatı girilmemiş ürün var: ${bos.map((k) => k.ad).join(', ')}`);
        if (kal.some((k) => !(num(k.miktar) > 0) || !(num(k.birim_fiyat) >= 0))) throw new Error('Miktar ve fiyatları kontrol edin');
        const degisti = kal.some((k, i) => num(k.miktar) !== num(t.kalemler[i].miktar) || t.kalemler[i].birim_fiyat === null || num(k.birim_fiyat) !== num(t.kalemler[i].birim_fiyat));
        const r = await api.rpc('b2b_talep_onayla', { p_id: t.id, p_kalemler: degisti ? kal.map((k) => ({ urun_id: k.urun_id, miktar: num(k.miktar), birim_fiyat: num(k.birim_fiyat) })) : null });
        // fiyatsiz gelen urunlere girilen fiyatlar: istenirse musteriye ozel fiyat olarak kaydedilir (TL)
        const yeniMf = $('#bt-mf', m.el)?.checked ? kal.filter((k, i) => t.kalemler[i].birim_fiyat === null && num(k.birim_fiyat) > 0).map((k) => ({ cari_id: t.cari_id, urun_id: k.urun_id, fiyat: num(k.birim_fiyat), para_birimi: 'TRY', tarih: today() })) : [];
        if (yeniMf.length) await api.insert('musteri_fiyatlari', Object.values(Object.fromEntries(yeniMf.map((x) => [x.urun_id, x]))), { upsert: true, onConflict: 'cari_id,urun_id' }).catch((er) => toast(`Sipariş açıldı ama özel fiyatlar kaydedilemedi: ${er.message}`, 'err'));
        cache.dirty('cariler'); m.close(); toast(`Sipariş açıldı · Fiş ${r.fis_no}${yeniMf.length ? ` · ${yeniMf.length} özel fiyat kaydedildi` : ''}`, 'ok'); go(`#/siparis/${r.id}`);
      }).catch(fail));
    }
  });
}
async function viewB2B() {
  const ui = state.ui.b2b ||= { tab: 'bekleyen' };
  topbar('Bayi portalı', { back: !wideScr() });
  const [tal, kul] = await Promise.all([
    api.get('b2b_talepler', `select=*,cariler(unvan)${ui.tab === 'bekleyen' ? `&durum=eq.${encodeURIComponent('Onay bekliyor')}` : ''}&order=olusturma.desc&limit=300`),
    isAdmin() ? api.get('b2b_kullanicilari', 'select=id,cari_id,ad,kullanici,aktif,yetkiler,son_giris,cariler(unvan)&order=id.desc&limit=500').catch(() => []) : []
  ]);
  const zaman = (iso) => new Date(iso).toLocaleString('tr-TR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });
  const D = { 'Onay bekliyor': 'b-orange', Onaylandı: 'b-green', Reddedildi: 'b-red', 'İptal': '' };
  $('#view').innerHTML = `
    <div class="chips" id="b2-tab">${[['bekleyen', 'Onay bekleyenler'], ['tum', 'Tüm portal siparişleri'], ...(isAdmin() ? [['kul', `Kullanıcılar · ${kul.length}`]] : [])].map(([k, t]) => `<button class="chip ${ui.tab === k ? 'on' : ''}" data-t="${k}">${t}</button>`).join('')}</div>
    ${ui.tab === 'kul' ? `<p class="tiny" style="margin:0 4px 8px">Yeni kullanıcı açmak için cariye girin → <b>Bayi portalı</b>. Portal adresi: <b>${esc(bayiUrl())}</b></p>
      <div class="list">${kul.length ? kul.map((u) => `<div class="row" data-c="${u.cari_id}"><div class="main-col"><div class="t">${esc(u.cariler?.unvan || '')} · ${esc(u.ad)} <span class="badge">${esc(u.kullanici || '')}</span> ${u.aktif ? '' : '<span class="badge b-red">Kapalı</span>'}</div>
        <div class="st">${esc(b2bYetkiOzet(u.yetkiler))} · ${u.son_giris ? `son giriş ${zaman(u.son_giris)}` : 'henüz giriş yok'}</div></div></div>`).join('') : '<div class="empty">Henüz portal kullanıcısı yok. Bir cariye girip “Bayi portalı” düğmesiyle kullanıcı açın.</div>'}</div>`
    : `<div class="list" id="b2-l">${tal.length ? tal.map((t) => `<div class="row" data-id="${t.id}"><div class="main-col"><div class="t">${esc(t.cariler?.unvan || '')} <span class="badge ${D[t.durum] || ''}">${esc(t.durum)}</span> ${tipBadge(t.fatura_tipi)}</div>
        <div class="st">#${t.id} · ${zaman(t.olusturma)} · ${esc(t.kullanici_ad || '')} · ${(t.kalemler || []).length} kalem: ${esc((t.kalemler || []).slice(0, 3).map((k) => `${fmtN(k.miktar)} × ${k.ad}`).join(', '))}${t.aciklama ? ` · 📝 ${esc(t.aciklama.slice(0, 60))}` : ''}</div></div>
        <div class="end"><div class="amt">${fmtTL(t.genel_toplam)}</div></div></div>`).join('') : `<div class="empty">${ui.tab === 'bekleyen' ? 'Onay bekleyen portal siparişi yok.' : 'Henüz portal siparişi yok.'}</div>`}</div>`}`;
  $('#b2-tab').onclick = (e) => { const b = e.target.closest('[data-t]'); if (!b) return; ui.tab = b.dataset.t; render(); };
  $$('#b2-l [data-id]').forEach((r) => (r.onclick = () => b2bTalep(tal.find((t) => t.id === +r.dataset.id), render)));
  $$('[data-c]').forEach((r) => (r.onclick = () => go(`#/cari/${r.dataset.c}`)));
}

/* ------------------------------------------------------------------ */
/* NOTLAR & HATIRLATMALAR (ajanda) — her kullanicinin kendine ozel      */
/* Hizli ekleme dogal dille: "yarin 10:00 Ahmet Bey'i ara #arama !yuksek"*/
/* Hatirlatma zamani gelince cihazlara bildirim (cron: ajanda_hatirlat) */
/* ------------------------------------------------------------------ */
ICON.bell = '<path d="M18 8a6 6 0 0 0-12 0c0 7-3 9-3 9h18s-3-2-3-9"/><path d="M13.7 21a2 2 0 0 1-3.4 0"/>';
ICON.pin = '<path d="M12 17v5M9 3h6l-1 6 4 4H6l4-4z"/>';
ICON.tag = '<path d="M20.6 13.4 13.4 20.6a2 2 0 0 1-2.8 0L3 13V3h10l7.6 7.6a2 2 0 0 1 0 2.8z"/><circle cx="7.5" cy="7.5" r="1.5"/>';
ICON.note = '<path d="M14 3H6a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V9z"/><path d="M14 3v6h6M8 13h8M8 17h5"/>';
ICON.check = '<path d="M20 6 9 17l-5-5"/>';
ICON.sun = '<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/>';
ICON.archive = '<rect x="2" y="3" width="20" height="5" rx="1"/><path d="M4 8v11a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8M10 12h4"/>';
ICON.saat = '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>';
ICON.tekrar = '<path d="M17 2l4 4-4 4"/><path d="M3 11V9a3 3 0 0 1 3-3h15M7 22l-4-4 4-4"/><path d="M21 13v2a3 3 0 0 1-3 3H3"/>';
ICON.grid = '<rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><rect x="14" y="14" width="7" height="7" rx="1"/>';
ICON.geri = '<path d="M3 7v6h6"/><path d="M21 17a9 9 0 0 0-15-6.7L3 13"/>';
ICON.mic = '<rect x="9" y="2" width="6" height="12" rx="3"/><path d="M5 10a7 7 0 0 0 14 0M12 17v5M8 22h8"/>';
ICON.kalem = '<path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z"/>';
ICON.ek = '<path d="M21.4 11.1l-9.2 9.2a6 6 0 0 1-8.5-8.5l9.2-9.2a4 4 0 0 1 5.7 5.7l-9.2 9.2a2 2 0 0 1-2.8-2.8l8.5-8.5"/>';
ICON.resim = '<rect x="3" y="3" width="18" height="18" rx="2"/><circle cx="8.5" cy="8.5" r="1.5"/><path d="M21 15l-5-5L5 21"/>';
ICON.kutu = '<rect x="3" y="3" width="18" height="18" rx="4"/><path d="M8 12l3 3 5-6"/>';
ICON.link = '<path d="M10 13a5 5 0 0 0 7.5.5l3-3a5 5 0 0 0-7-7l-1.7 1.7"/><path d="M14 11a5 5 0 0 0-7.5-.5l-3 3a5 5 0 0 0 7 7l1.7-1.7"/>';
ICON.silgi = '<path d="M20 20H8l-5-5a2 2 0 0 1 0-2.8L13.2 2a2 2 0 0 1 2.8 0L21 7a2 2 0 0 1 0 2.8L11 20"/><path d="M6 11l7 7"/>';
ICON.takvim = '<rect x="3" y="4" width="18" height="18" rx="2"/><path d="M16 2v4M8 2v4M3 10h18M8 14h.01M12 14h.01M16 14h.01M8 18h.01M12 18h.01"/>';
ICON.madde = '<path d="M9 6h12M9 12h12M9 18h12"/><circle cx="4" cy="6" r="1"/><circle cx="4" cy="12" r="1"/><circle cx="4" cy="18" r="1"/>';
ICON.numara = '<path d="M10 6h11M10 12h11M10 18h11M4 6h1v4M4 10h2M6 18H4c0-1 2-2 2-3s-1-1.5-2-1"/>';
ICON.temizle = '<path d="M4 7V4h16v3M9 20h6M12 4v16"/><path d="M3 3l18 18"/>';
ICON.yukari = '<path d="M12 19V5M5 12l7-7 7 7"/>';
ICON.asagi = '<path d="M12 5v14M19 12l-7 7-7-7"/>';

let ajV2 = true; // veritabani v2 kurulumu (zengin metin, ekler, siralama) yapildi mi

/* Zengin metin: guvenli HTML (yalniz izin verilen etiketler; script, olay, stil vb. atilir) */
const AJ_IZINLI = new Set(['B', 'STRONG', 'I', 'EM', 'U', 'S', 'STRIKE', 'DEL', 'BR', 'P', 'DIV', 'H2', 'H3', 'UL', 'OL', 'LI', 'A', 'BLOCKQUOTE', 'SPAN']);
const AJ_AT = new Set(['SCRIPT', 'STYLE', 'IFRAME', 'OBJECT', 'EMBED', 'IMG', 'SVG', 'VIDEO', 'AUDIO', 'FORM', 'INPUT', 'BUTTON', 'TEXTAREA', 'SELECT', 'LINK', 'META', 'TEMPLATE', 'NOSCRIPT']);
function ajTemizle(html) {
  const kok = new DOMParser().parseFromString(`<div>${html || ''}</div>`, 'text/html').body.firstChild;
  const yeni = document.createElement('div');
  const gez = (kaynak, hedef) => {
    for (const n of [...kaynak.childNodes]) {
      if (n.nodeType === 3) { hedef.appendChild(document.createTextNode(n.textContent)); continue; }
      if (n.nodeType !== 1 || AJ_AT.has(n.tagName)) continue;
      if (!AJ_IZINLI.has(n.tagName)) { gez(n, hedef); continue; }
      const t = n.tagName, el = document.createElement(t === 'STRONG' ? 'b' : t === 'EM' ? 'i' : (t === 'STRIKE' || t === 'DEL') ? 's' : t === 'SPAN' ? 'span' : t.toLowerCase());
      if (t === 'A') { const h = (n.getAttribute('href') || '').trim(); if (/^(https?:|mailto:|tel:)/i.test(h)) { el.setAttribute('href', h); el.setAttribute('target', '_blank'); el.setAttribute('rel', 'noopener noreferrer'); } }
      if (t === 'UL' && n.classList.contains('aj-cl')) el.className = 'aj-cl';
      if (t === 'LI' && n.parentElement?.matches('ul.aj-cl')) el.setAttribute('data-ok', n.getAttribute('data-ok') === '1' ? '1' : '0');
      gez(n, el); hedef.appendChild(el);
    }
  };
  gez(kok, yeni);
  return yeni.innerHTML;
}
// eski (duz metin + ayri liste) notlari zengin metne cevir
const ajHtml = (x) => x.icerik_html || ((x.icerik ? esc(x.icerik).replace(/\n/g, '<br>') : '') + ((x.liste || []).length ? `<ul class="aj-cl">${x.liste.map((i) => `<li data-ok="${i.ok ? 1 : 0}">${esc(i.m)}</li>`).join('')}</ul>` : ''));
// zengin metinden: duz metin (arama, bildirim) ve onay kutulari (sayac)
function ajHtmlCoz(html) {
  const d = document.createElement('div'); d.innerHTML = html || '';
  const liste = [...d.querySelectorAll('ul.aj-cl > li')].map((li) => ({ m: li.textContent.trim(), ok: li.getAttribute('data-ok') === '1' })).filter((i) => i.m);
  d.querySelectorAll('br').forEach((b) => b.replaceWith('\n'));
  d.querySelectorAll('ul.aj-cl > li').forEach((li) => li.prepend(li.getAttribute('data-ok') === '1' ? '☑ ' : '☐ '));
  d.querySelectorAll('p, div, h2, h3, li, blockquote, ul, ol').forEach((b) => { if (b.previousSibling && b.tagName !== 'LI') b.before('\n'); b.append('\n'); });
  const metin = d.textContent.replace(/ /g, ' ').replace(/[ \t]+\n/g, '\n').replace(/\n{3,}/g, '\n\n').trim();
  return { metin, liste };
}
function ajHtmlKutu(html, i, ok) { const d = document.createElement('div'); d.innerHTML = html; const li = d.querySelectorAll('ul.aj-cl > li')[i]; if (li) li.setAttribute('data-ok', ok ? '1' : '0'); return d.innerHTML; }

/* Ekler: Supabase Storage "ajanda" kovasi, kullanici_id/ klasoru (yalniz sahibi erisir) */
async function ajDepo(method, yol, body, headers = {}) {
  if (!navigator.onLine) throw new Error('Dosya işlemleri için internet bağlantısı gerekli');
  if (api.session && api.session.expires_at - Date.now() < 60000) await api.refresh();
  const r = await fetch(`${CFG.url}/storage/v1/${yol}`, { method, headers: { apikey: CFG.key, Authorization: `Bearer ${api.session?.access_token}`, ...headers }, body });
  const t = await r.text(); let j = null; try { j = t ? JSON.parse(t) : null; } catch { j = null; }
  if (!r.ok) throw new Error(/bucket not found/i.test(t) ? 'Ekler için veritabanı güncellemesi (ajanda_v2.sql) henüz yapılmadı' : (j && (j.message || j.error)) || `Dosya hatası (${r.status})`);
  return j;
}
// buyuk fotograflari kucult (en uzun kenar 2000 px, JPEG)
async function ajResimKucult(f) {
  if (!/^image\/(jpeg|png|webp)$/.test(f.type) || f.size < 1.5e6) return f;
  try {
    const bmp = await createImageBitmap(f); const k = Math.min(1, 2000 / Math.max(bmp.width, bmp.height));
    const c = document.createElement('canvas'); c.width = Math.round(bmp.width * k); c.height = Math.round(bmp.height * k);
    c.getContext('2d').drawImage(bmp, 0, 0, c.width, c.height);
    const b = await new Promise((res) => c.toBlob(res, 'image/jpeg', 0.86));
    return b && b.size < f.size ? new File([b], (f.name || 'foto').replace(/\.\w+$/, '') + '.jpg', { type: 'image/jpeg' }) : f;
  } catch { return f; }
}
async function ajDosyaYukle(dosya, { ad, cizim = false } = {}) {
  const f = cizim ? dosya : await ajResimKucult(dosya);
  if (f.size > 25 * 1024 * 1024) throw new Error(`${ad || f.name}: dosya en fazla 25 MB olabilir`);
  const isim = ad || f.name || 'dosya';
  const temiz = isim.normalize('NFKD').replace(/[̀-ͯ]/g, '').replace(/[^\w.-]+/g, '_').slice(-80) || 'dosya';
  const yol = `${api.session?.user?.id}/${Date.now()}-${Math.random().toString(36).slice(2, 7)}-${temiz}`;
  await ajDepo('POST', `object/ajanda/${yol}`, f, { 'Content-Type': f.type || 'application/octet-stream', 'x-upsert': 'false', 'cache-control': '3600' });
  return { yol, ad: isim, tur: f.type || '', boyut: f.size, ...(cizim ? { cizim: true } : {}) };
}
const ajImza = new Map();
async function ajImzala(yollar) {
  const s = Date.now(), eksik = [...new Set(yollar)].filter((y) => !((ajImza.get(y)?.son || 0) > s + 120000));
  if (eksik.length) {
    const r = await ajDepo('POST', 'object/sign/ajanda', JSON.stringify({ expiresIn: 3600, paths: eksik }), { 'Content-Type': 'application/json' });
    (r || []).forEach((x) => { if (x.signedURL) ajImza.set(x.path, { url: `${CFG.url}/storage/v1${x.signedURL}`, son: s + 3600e3 }); });
  }
  return Object.fromEntries(yollar.map((y) => [y, ajImza.get(y)?.url || '']));
}
async function ajDosyaSil(yollar) { if (yollar?.length) await ajDepo('DELETE', 'object/ajanda', JSON.stringify({ prefixes: yollar }), { 'Content-Type': 'application/json' }).catch(() => {}); }
const ajResimMi = (e) => /^image\//.test(e.tur || '') || e.cizim;
const ajBoyut = (b) => (b >= 1048576 ? `${(b / 1048576).toFixed(1)} MB` : `${Math.max(1, Math.round(b / 1024))} KB`);
// sayfadaki <img data-ek="yol"> gorsellerini imzali adresle doldur
// Not kartlari: Keep gibi tasarim. CSS sutunlari (columns) az kartta sagi bos birakiyordu; kartlar soldan saga
// grid'e dizilir, her kartin yuksekligi kadar satir kaplamasi ResizeObserver ile ayarlanir (resim / duzenleme sonrasi da).
const ajMasRO = typeof ResizeObserver !== 'undefined' ? new ResizeObserver((es) => es.forEach((e) => ajMasSpan(e.target))) : null;
function ajMasSpan(k) {
  const c = k.parentElement; if (!c || !c.classList.contains('mas')) return;
  const g = parseFloat(getComputedStyle(c).getPropertyValue('--aj-g')) || 12;
  k.style.gridRowEnd = `span ${Math.max(1, Math.ceil((k.offsetHeight + g) / 2))}`;
}
function ajMasEkle(k) { if (k.nodeType === 1 && k.classList.contains('aj-kart')) { ajMasRO.observe(k); ajMasSpan(k); } }
function ajMasonry(kok) {
  if (!ajMasRO || !kok) return;
  const ls = kok.classList?.contains('aj-kartlar') ? [kok] : [...kok.querySelectorAll('.aj-kartlar')];
  const ust = kok.closest?.('.aj-kartlar'); if (ust) ls.push(ust);
  ls.forEach((c) => {
    if (!c.classList.contains('mas')) {
      c.classList.add('mas');
      new MutationObserver((ms) => ms.forEach((m) => m.addedNodes.forEach(ajMasEkle))).observe(c, { childList: true });
    }
    [...c.children].forEach(ajMasEkle);
  });
}
async function ajResimDoldur(kok) {
  ajMasonry(kok);
  const ls = [...(kok || document).querySelectorAll('img[data-ek]:not([src])')]; if (!ls.length) return;
  try { const u = await ajImzala(ls.map((i) => i.dataset.ek)); ls.forEach((i) => { if (u[i.dataset.ek]) i.src = u[i.dataset.ek]; }); } catch { /* sessiz */ }
}
// tam ekran gorsel
async function ajGoster(e, { duzenle } = {}) {
  const u = (await ajImzala([e.yol]))[e.yol]; if (!u) return toast('Dosya açılamadı', 'err');
  if (!ajResimMi(e)) { window.open(u, '_blank', 'noopener'); return; }
  const ov = document.createElement('div'); ov.className = 'aj-isik';
  ov.innerHTML = `<div class="aj-isik-ust"><span>${esc(e.ad)}</span>${duzenle ? `<button class="btn sm" data-dz>${icon('kalem')}Çizimi düzenle</button>` : ''}<a class="btn sm" href="${u}" target="_blank" rel="noopener" download="${esc(e.ad)}">${icon('download')}İndir</a><button class="btn sm" data-x>${icon('x')}Kapat</button></div><img src="${u}" alt="">`;
  document.body.appendChild(ov);
  const kapat = () => { ov.remove(); document.removeEventListener('keydown', k); }; const k = (ev) => { if (ev.key === 'Escape') kapat(); };
  document.addEventListener('keydown', k);
  ov.addEventListener('click', (ev) => { if (ev.target.closest('[data-x]') || ev.target === ov) kapat(); if (ev.target.closest('[data-dz]')) { kapat(); duzenle(); } });
}

/* Cizim tahtasi: parmak / kalem / fare. Promise -> PNG Blob (iptal: null) */
function ajCizim(arkaUrl) {
  return new Promise((sonuc) => {
    const ov = document.createElement('div'); ov.className = 'aj-cz';
    const RENK = ['#111827', '#2563eb', '#dc2626', '#16a34a', '#f59e0b', '#7c3aed'];
    ov.innerHTML = `<div class="aj-cz-ust">
        <div class="aj-cz-grup">${RENK.map((r, i) => `<button class="aj-cz-renk ${i ? '' : 'on'}" data-r="${r}" style="background:${r}" title="Renk"></button>`).join('')}</div>
        <div class="aj-cz-grup"><button class="aj-cz-btn on" data-k="3" title="İnce">●</button><button class="aj-cz-btn" data-k="6" title="Orta" style="font-size:18px">●</button><button class="aj-cz-btn" data-k="12" title="Kalın" style="font-size:24px">●</button></div>
        <div class="aj-cz-grup"><button class="aj-cz-btn" data-arac="fosfor" title="Fosforlu kalem">${icon('kalem')}</button><button class="aj-cz-btn" data-arac="silgi" title="Silgi">${icon('silgi')}</button><button class="aj-cz-btn" data-geri title="Geri al">${icon('geri')}</button><button class="aj-cz-btn" data-temiz title="Temizle">${icon('trash')}</button></div>
        <div class="aj-cz-grup" style="margin-left:auto"><button class="btn sm" data-iptal>Vazgeç</button><button class="btn sm primary" data-kaydet>Kaydet</button></div>
      </div><div class="aj-cz-alan"><canvas></canvas></div>`;
    document.body.appendChild(ov); document.body.style.overflow = 'hidden';
    const cv = $('canvas', ov), cx = cv.getContext('2d');
    let renk = RENK[0], kalin = 3, arac = 'kalem', ciz = false, noktalar = [], gecmis = [];
    const hazirla = (w, h) => { cv.width = w; cv.height = h; cx.fillStyle = '#fff'; cx.fillRect(0, 0, w, h); };
    const kaydetDurum = () => { gecmis.push(cx.getImageData(0, 0, cv.width, cv.height)); if (gecmis.length > 40) gecmis.shift(); };
    if (arkaUrl) { const img = new Image(); img.crossOrigin = 'anonymous'; img.onload = () => { hazirla(img.naturalWidth, img.naturalHeight); cx.drawImage(img, 0, 0); }; img.onerror = () => hazirla(1400, 1000); img.src = arkaUrl; hazirla(1400, 1000); }
    else { const dik = innerHeight > innerWidth; hazirla(dik ? 1000 : 1400, dik ? 1400 : 1000); }
    const nokta = (e) => { const r = cv.getBoundingClientRect(); return { x: (e.clientX - r.left) * cv.width / r.width, y: (e.clientY - r.top) * cv.height / r.height, p: e.pointerType === 'pen' ? Math.max(0.15, e.pressure || 0.5) : 0.5 }; };
    const stil = (p) => {
      const olcek = cv.width / cv.getBoundingClientRect().width;
      cx.lineCap = 'round'; cx.lineJoin = 'round'; cx.globalAlpha = arac === 'fosfor' ? 0.32 : 1;
      cx.strokeStyle = arac === 'silgi' ? '#fff' : renk;
      cx.lineWidth = (arac === 'silgi' ? kalin * 4 : arac === 'fosfor' ? kalin * 4 : kalin) * olcek * (0.5 + p);
    };
    cv.addEventListener('pointerdown', (e) => { e.preventDefault(); cv.setPointerCapture(e.pointerId); ciz = true; kaydetDurum(); noktalar = [nokta(e)]; const n = noktalar[0]; stil(n.p); cx.beginPath(); cx.moveTo(n.x, n.y); cx.lineTo(n.x + 0.1, n.y + 0.1); cx.stroke(); });
    cv.addEventListener('pointermove', (e) => {
      if (!ciz) return; e.preventDefault();
      const ls = e.getCoalescedEvents ? e.getCoalescedEvents() : [e];
      for (const ev of ls) {
        const n = nokta(ev); noktalar.push(n); const k = noktalar.length; if (k < 3) continue;
        const a = noktalar[k - 3], b = noktalar[k - 2], c = n; // yumusak cizgi (ikinci dereceden egri)
        stil(b.p); cx.beginPath(); cx.moveTo((a.x + b.x) / 2, (a.y + b.y) / 2); cx.quadraticCurveTo(b.x, b.y, (b.x + c.x) / 2, (b.y + c.y) / 2); cx.stroke();
      }
    });
    const bitir = () => { ciz = false; cx.globalAlpha = 1; };
    cv.addEventListener('pointerup', bitir); cv.addEventListener('pointercancel', bitir);
    const kapat = (blob) => { ov.remove(); if (!$('#modal-root .overlay')) document.body.style.overflow = ''; else document.body.style.overflow = 'hidden'; sonuc(blob); };
    ov.addEventListener('click', (e) => {
      const b = e.target.closest('button'); if (!b) return;
      if (b.dataset.r) { renk = b.dataset.r; if (arac === 'silgi') arac = 'kalem'; $$('[data-r]', ov).forEach((x) => x.classList.toggle('on', x === b)); $$('[data-arac]', ov).forEach((x) => x.classList.toggle('on', x.dataset.arac === arac)); }
      else if (b.dataset.k) { kalin = +b.dataset.k; $$('[data-k]', ov).forEach((x) => x.classList.toggle('on', x === b)); }
      else if (b.dataset.arac) { arac = arac === b.dataset.arac ? 'kalem' : b.dataset.arac; $$('[data-arac]', ov).forEach((x) => x.classList.toggle('on', x.dataset.arac === arac)); }
      else if (b.hasAttribute('data-geri')) { const g = gecmis.pop(); if (g) cx.putImageData(g, 0, 0); }
      else if (b.hasAttribute('data-temiz')) { kaydetDurum(); cx.globalAlpha = 1; cx.fillStyle = '#fff'; cx.fillRect(0, 0, cv.width, cv.height); }
      else if (b.hasAttribute('data-iptal')) { if (!gecmis.length || confirm('Çizim kaydedilmeden kapatılsın mı?')) kapat(null); }
      else if (b.hasAttribute('data-kaydet')) cv.toBlob((bl) => kapat(bl), 'image/png');
    });
  });
}

/* Sesle yazma (tarayici destekliyorsa). hedef(kesinMetin, araMetin) */
function ajSes(hedef, bitince) {
  const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (!SR) { toast('Bu tarayıcı sesle yazmayı desteklemiyor. Telefonda klavyedeki mikrofon tuşunu kullanabilirsiniz.', 'err'); return null; }
  const r = new SR(); r.lang = 'tr-TR'; r.interimResults = true; r.continuous = true;
  r.onresult = (e) => { let kesin = '', ara = ''; for (let i = e.resultIndex; i < e.results.length; i++) { const t = e.results[i][0].transcript; if (e.results[i].isFinal) kesin += t; else ara += t; } hedef(kesin, ara); };
  r.onerror = (e) => { if (!['aborted', 'no-speech'].includes(e.error)) toast(`Sesle yazma: ${e.error === 'not-allowed' ? 'mikrofon izni verilmedi' : e.error}`, 'err'); };
  r.onend = () => bitince && bitince();
  try { r.start(); } catch { return null; }
  return r;
}

const AJ_RENK = [['', 'Varsayılan'], ['sari', 'Sarı'], ['turuncu', 'Turuncu'], ['kirmizi', 'Kırmızı'], ['pembe', 'Pembe'], ['mor', 'Mor'], ['mavi', 'Mavi'], ['turkuaz', 'Turkuaz'], ['yesil', 'Yeşil'], ['gri', 'Gri']];
const AJ_TEKRAR = { gun: 'Her gün', hafta_ici: 'Hafta içi her gün', hafta: 'Her hafta', ay: 'Her ay', yil: 'Her yıl' };
const AJ_ONCE = [[0, 'Zamanında'], [5, '5 dk önce'], [15, '15 dk önce'], [30, '30 dk önce'], [60, '1 saat önce'], [120, '2 saat önce'], [1440, '1 gün önce']];
const AJ_ONCELIK = [[0, 'Yok'], [1, 'Düşük'], [2, 'Orta'], [3, 'Yüksek']];
const AJ_GUN = ['pazar', 'pazartesi', 'salı', 'çarşamba', 'perşembe', 'cuma', 'cumartesi'];
const AJ_GUN_KISA = ['Paz', 'Pzt', 'Sal', 'Çar', 'Per', 'Cum', 'Cmt'];
const AJ_AY = ['ocak', 'şubat', 'mart', 'nisan', 'mayıs', 'haziran', 'temmuz', 'ağustos', 'eylül', 'ekim', 'kasım', 'aralık'];
const AJ_AY_KISA = ['Oca', 'Şub', 'Mar', 'Nis', 'May', 'Haz', 'Tem', 'Ağu', 'Eyl', 'Eki', 'Kas', 'Ara'];

const ajGunBas = (d) => { const x = new Date(d); x.setHours(0, 0, 0, 0); return x; };
const ajGunFark = (d) => Math.round((ajGunBas(d) - ajGunBas(new Date())) / 864e5);
const ajSaatYaz = (d) => `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
// "Bugün 14:30", "Yarın 09:00", "Cuma 10:00", "5 Ara 10:00", "5 Ara 2027 10:00", "Dün 18:00"
function ajZaman(iso, { saat = true } = {}) {
  if (!iso) return '';
  const d = new Date(iso), f = ajGunFark(d), s = saat ? ' ' + ajSaatYaz(d) : '';
  if (f === 0) return 'Bugün' + s;
  if (f === 1) return 'Yarın' + s;
  if (f === -1) return 'Dün' + s;
  if (f > 1 && f < 7) return AJ_GUN[d.getDay()].replace(/^./, (c) => c.toLocaleUpperCase('tr-TR')) + s;
  return `${d.getDate()} ${AJ_AY_KISA[d.getMonth()]}${d.getFullYear() !== new Date().getFullYear() ? ' ' + d.getFullYear() : ''}${s}`;
}
const ajGunBaslik = (d) => { const f = ajGunFark(d); const t = `${d.getDate()} ${AJ_AY[d.getMonth()].replace(/^./, (c) => c.toLocaleUpperCase('tr-TR'))} ${AJ_GUN[d.getDay()].replace(/^./, (c) => c.toLocaleUpperCase('tr-TR'))}`; return f === 0 ? `Bugün · ${t}` : f === 1 ? `Yarın · ${t}` : t; };
// tekrarlayan hatirlatmanin bir sonraki zamani (simdiden sonraki ilk tekrar)
function ajSonraki(iso, tekrar) {
  const d = new Date(iso), simdi = Date.now();
  const ilerle = () => {
    if (tekrar === 'gun') d.setDate(d.getDate() + 1);
    else if (tekrar === 'hafta_ici') { do d.setDate(d.getDate() + 1); while (d.getDay() === 0 || d.getDay() === 6); }
    else if (tekrar === 'hafta') d.setDate(d.getDate() + 7);
    else if (tekrar === 'ay') { const g = d.getDate(); d.setDate(1); d.setMonth(d.getMonth() + 1); d.setDate(Math.min(g, new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate())); }
    else if (tekrar === 'yil') d.setFullYear(d.getFullYear() + 1);
  };
  let i = 0; do { ilerle(); i++; } while (d.getTime() <= simdi && i < 1000);
  return d.toISOString();
}

/* Dogal dil cozumleyici (Turkce). Metindeki tarih / saat / tekrar / #etiket / !oncelik ifadelerini ayiklar. */
function ajCoz(metin) {
  const orj = String(metin || ''), low = orj.toLocaleLowerCase('tr-TR');
  const sil = []; // [bas, son] cikarilacak araliklar
  const bul = (re) => { re.lastIndex = 0; const m = re.exec(low); if (m) sil.push([m.index, m.index + m[0].length]); return m; };
  const S = '(?:^|\\s)', B = '(?=$|[\\s,.;!?])';
  const r = { hatirlat: null, tekrar: null, etiketler: [], oncelik: 0, ozet: [] };
  // etiketler ve oncelik
  for (const m of low.matchAll(/(^|\s)#([\p{L}\p{N}_-]+)/gu)) { r.etiketler.push(orj.substr(m.index + m[1].length + 1, m[2].length)); sil.push([m.index + m[1].length, m.index + m[0].length]); }
  const op = bul(new RegExp(`${S}!(1|2|3|yüksek|yuksek|acil|önemli|orta|düşük|dusuk)${B}`, 'u'));
  if (op) r.oncelik = { 1: 1, 2: 2, 3: 3, yüksek: 3, yuksek: 3, acil: 3, önemli: 3, orta: 2, düşük: 1, dusuk: 1 }[op[1]];
  // tekrar
  let gunTekrar = null;
  const tk = bul(new RegExp(`${S}her\\s+(gün|hafta\\s*içi|hafta|ay|yıl|sene|${AJ_GUN.join('|')})${B}`, 'u'));
  if (tk) { const w = tk[1].replace(/\s+/g, ''); r.tekrar = w === 'gün' ? 'gun' : w === 'haftaiçi' ? 'hafta_ici' : w === 'hafta' ? 'hafta' : w === 'ay' ? 'ay' : (w === 'yıl' || w === 'sene') ? 'yil' : 'hafta'; if (AJ_GUN.includes(tk[1])) gunTekrar = AJ_GUN.indexOf(tk[1]); }
  // saat
  let saat = null, dk = 0;
  // "14:30" her zaman saat; "14.30" sadece "saat 14.30" ya da "14.30'da" ise (yoksa 5.12 gibi tarihle karisir)
  let m = bul(new RegExp(`${S}(?:saat\\s*)?([01]?\\d|2[0-3]):([0-5]\\d)(?:'?(?:da|de|ta|te))?${B}`, 'u'))
    || bul(new RegExp(`${S}saat\\s*([01]?\\d|2[0-3])\\.([0-5]\\d)(?:'?(?:da|de|ta|te))?${B}`, 'u'))
    || bul(new RegExp(`${S}([01]?\\d|2[0-3])\\.([0-5]\\d)'?(?:da|de|ta|te)${B}`, 'u'));
  if (m) { saat = +m[1]; dk = +m[2]; }
  else if ((m = bul(new RegExp(`${S}saat\\s*([01]?\\d|2[0-3])(?:'?(?:da|de|ta|te))?${B}`, 'u')))) saat = +m[1];
  else if ((m = bul(new RegExp(`${S}([01]?\\d|2[0-3])'?(?:da|de|ta|te)${B}`, 'u')))) saat = +m[1];
  const dilim = bul(new RegExp(`${S}(sabah|öğle(?:n|den sonra)?|ikindi|akşam(?:üstü)?|gece)${B}`, 'u'));
  if (dilim) { const v = dilim[1]; const def = v === 'sabah' ? 9 : v.startsWith('öğleden') ? 14 : v.startsWith('öğle') ? 12 : v === 'ikindi' ? 16 : v.startsWith('akşam') ? 18 : 21; if (saat === null) saat = def; else if (saat < 12 && (v.startsWith('akşam') || v === 'gece' || v.startsWith('öğleden') || v === 'ikindi')) saat += 12; }
  // tarih
  const simdi = new Date(); let gun = null; let goreli = null;
  if ((m = bul(new RegExp(`${S}(\\d+)\\s*(dakika|dk|saat|gün|hafta|ay)\\s+sonra${B}`, 'u')))) goreli = [+m[1], m[2]];
  else if ((m = bul(new RegExp(`${S}(yarım\\s+saat)\\s+sonra${B}`, 'u')))) goreli = [30, 'dk'];
  if (goreli) {
    const [n, b] = goreli, d = new Date(simdi);
    if (b === 'dakika' || b === 'dk') d.setMinutes(d.getMinutes() + n);
    else if (b === 'saat') d.setHours(d.getHours() + n);
    else { if (b === 'gün') d.setDate(d.getDate() + n); else if (b === 'hafta') d.setDate(d.getDate() + 7 * n); else d.setMonth(d.getMonth() + n); if (saat === null) { d.setHours(9, 0, 0, 0); } }
    if (b === 'dakika' || b === 'dk' || b === 'saat') { d.setSeconds(0, 0); r.hatirlat = d; }
    else gun = ajGunBas(d);
  }
  if (!r.hatirlat && !gun) {
    if (bul(new RegExp(`${S}bugün${B}`, 'u'))) gun = ajGunBas(simdi);
    else if (bul(new RegExp(`${S}(öbür\\s*gün|ertesi\\s*gün)${B}`, 'u'))) { gun = ajGunBas(simdi); gun.setDate(gun.getDate() + 2); }
    else if (bul(new RegExp(`${S}yarın${B}`, 'u'))) { gun = ajGunBas(simdi); gun.setDate(gun.getDate() + 1); }
    else if ((m = bul(new RegExp(`${S}(\\d{1,2})[./](\\d{1,2})(?:[./](\\d{2,4}))?${B}`, 'u')))) {
      let y = m[3] ? +m[3] : simdi.getFullYear(); if (y < 100) y += 2000;
      gun = new Date(y, +m[2] - 1, +m[1]); if (!m[3] && gun < ajGunBas(simdi)) gun.setFullYear(y + 1);
    } else if ((m = bul(new RegExp(`${S}(\\d{1,2})\\s+(${AJ_AY.join('|')})(?:\\s+(\\d{4}))?(?:'?(?:da|de|ta|te|a|e|ya|ye))?${B}`, 'u')))) {
      const y = m[3] ? +m[3] : simdi.getFullYear(); gun = new Date(y, AJ_AY.indexOf(m[2]), +m[1]); if (!m[3] && gun < ajGunBas(simdi)) gun.setFullYear(y + 1);
    } else if ((m = bul(new RegExp(`${S}(haftaya|gelecek\\s+hafta(?:ya)?)(?:\\s+(${AJ_GUN.join('|')})(?:\\s*günü)?)?${B}`, 'u')))) {
      gun = ajGunBas(simdi);
      if (m[2]) { const hedef = AJ_GUN.indexOf(m[2]); const pzt = new Date(gun); pzt.setDate(pzt.getDate() + ((8 - pzt.getDay()) % 7 || 7)); gun = new Date(pzt); gun.setDate(pzt.getDate() + ((hedef + 6) % 7)); }
      else if (m[1] === 'haftaya') gun.setDate(gun.getDate() + 7);
      else gun.setDate(gun.getDate() + ((8 - gun.getDay()) % 7 || 7)); // gelecek hafta = pazartesi
    } else if ((m = bul(new RegExp(`${S}(${AJ_GUN.join('|')})(?:\\s*günü|'?(?:ya|ye|a|e))?${B}`, 'u')))) {
      const hedef = AJ_GUN.indexOf(m[1]); gun = ajGunBas(simdi); let f = (hedef - gun.getDay() + 7) % 7;
      if (f === 0 && !(saat !== null && (saat > simdi.getHours() || (saat === simdi.getHours() && dk > simdi.getMinutes())))) f = 7;
      gun.setDate(gun.getDate() + f);
    }
  }
  if (gunTekrar !== null && !gun) { gun = ajGunBas(simdi); let f = (gunTekrar - gun.getDay() + 7) % 7; if (f === 0 && (saat === null || saat <= simdi.getHours())) f = 7; gun.setDate(gun.getDate() + f); }
  if (!r.hatirlat && (gun || saat !== null || r.tekrar)) {
    const d = gun ? new Date(gun) : ajGunBas(simdi);
    d.setHours(saat ?? 9, saat !== null ? dk : 0, 0, 0);
    if (!gun && d <= simdi) d.setDate(d.getDate() + 1); // sadece saat yazildi ve gecti: yarin
    if (r.tekrar === 'hafta_ici') while (d.getDay() === 0 || d.getDay() === 6) d.setDate(d.getDate() + 1);
    r.hatirlat = d;
  }
  // baslik: ayiklanan parcalar cikarilir
  // ic ice gecen araliklari birlestir ("her pazartesi" + "pazartesi"), sonra cikar
  sil.sort((a, b) => a[0] - b[0]); const bir = [];
  for (const [a, b] of sil) { const son = bir[bir.length - 1]; if (son && a <= son[1]) son[1] = Math.max(son[1], b); else bir.push([a, b]); }
  let t = ''; let k = 0; for (const [a, b] of bir) { t += orj.slice(k, a) + ' '; k = b; } t += orj.slice(k);
  r.baslik = t.replace(/\s+/g, ' ').replace(/^[\s,.;:-]+|[\s,;:-]+$/g, '').trim();
  if (r.hatirlat) r.ozet.push(`${icon('saat')}${ajZaman(r.hatirlat.toISOString())}`);
  if (r.tekrar) r.ozet.push(`${icon('tekrar')}${AJ_TEKRAR[r.tekrar]}`);
  if (r.oncelik) r.ozet.push(`<span class="aj-p${r.oncelik}">●</span> ${AJ_ONCELIK[r.oncelik][1]} öncelik`);
  r.etiketler.forEach((e) => r.ozet.push(`#${esc(e)}`));
  return r;
}

const ajAktif = (x) => !x.silindi && !x.arsiv;
const ajGec = (x) => x.hatirlat && !x.tamam && new Date(x.hatirlat) < new Date();
const ajBaslikYaz = (x) => (x.baslik || '').trim() || (x.icerik || '').trim().split('\n')[0].slice(0, 120) || (x.liste?.[0]?.m || '') || 'Başlıksız not';
const ajListeSay = (x) => { const l = Array.isArray(x.liste) ? x.liste : []; return l.length ? [l.filter((i) => i.ok).length, l.length] : null; };
// Muhasebe notlari: cariye bagli notlar + "Muhasebe" ya da bir muhasebe konusu etiketli notlar
const AJ_MUH_KONU = ['Tahsilat', 'Ödeme', 'Fatura', 'Vergi / SGK', 'Banka', 'Çek / Senet', 'Mutabakat', 'Personel'];
const ajMuhasebeMi = (x) => !!x.cari_id || (x.etiketler || []).some((e) => e === 'Muhasebe' || AJ_MUH_KONU.includes(e));
const AJ_GORUNUM = {
  notlar: { t: 'Notlar', i: 'note', f: (x) => ajAktif(x) },
  hatirlatma: { t: 'Hatırlatıcılar', i: 'bell', f: (x) => ajAktif(x) && !!x.hatirlat && !x.tamam },
  takvim: { t: 'Takvim', i: 'takvim', f: (x) => ajAktif(x) && !!x.hatirlat },
  muhasebe: { t: 'Muhasebe notları', i: 'cash', f: (x) => ajAktif(x) && ajMuhasebeMi(x) },
  arsiv: { t: 'Arşiv', i: 'archive', f: (x) => !x.silindi && x.arsiv },
  cop: { t: 'Çöp kutusu', i: 'trash', f: (x) => !!x.silindi },
  // ic kullanim (menude gorunmez): rozet ve ana sayfa
  bugun: { gizli: true, f: (x) => ajAktif(x) && !x.tamam && x.hatirlat && new Date(x.hatirlat) <= new Date(new Date().setHours(23, 59, 59, 999)) },
  planli: { gizli: true, f: (x) => ajAktif(x) && !x.tamam && !!x.hatirlat }
};

let AJ = null; // kullanicinin tum ajanda kayitlari (bu oturumda)
async function ajYukle(force) {
  if (!AJ || force) { AJ = await api.get('ajanda', 'select=*&order=guncelleme.desc&limit=5000'); if (AJ.length) ajV2 = 'ekler' in AJ[0]; }
  return AJ;
}
// kaydi sunucuda guncelle + yerel listede degistir
async function ajGuncelle(x, deg) {
  const yeni = { ...deg, guncelleme: new Date().toISOString() };
  if ('hatirlat' in deg && deg.hatirlat !== x.hatirlat) yeni.bildirildi = null;
  const eski = { ...x }; Object.assign(x, yeni);
  try { await api.update('ajanda', `id=eq.${x.id}`, yeni); }
  catch (e) { Object.assign(x, eski); throw e; }
  ajRozet(true);
}
async function ajEkle(row) {
  if (ajV2 && row.sira == null) row = { ...row, sira: Date.now() };
  const r = await api.req('POST', 'ajanda?select=*', { body: row, prefer: 'return=representation' });
  const x = Array.isArray(r) ? r[0] : null; // cevrimdisiyken kuyruga alinir
  if (x && AJ) AJ.unshift(x);
  ajRozet(true);
  return x;
}

// alt kisimda "Geri al" seridi
function ajGeriAl(mesaj, geri) {
  $('#aj-snack')?.remove();
  const el = document.createElement('div'); el.id = 'aj-snack'; el.className = 'aj-snack';
  el.innerHTML = `<span>${esc(mesaj)}</span>${geri ? `<button>${icon('geri')}Geri al</button>` : ''}`;
  document.body.appendChild(el);
  const t = setTimeout(() => el.remove(), 6000);
  el.querySelector('button')?.addEventListener('click', async () => { clearTimeout(t); el.remove(); try { await geri(); ajCiz(); } catch (e) { fail(e); } });
}
// kucuk acilir menu (ertele, renk, diger)
function ajMenu(btn, ogeler) {
  $('#aj-menu')?.remove();
  const el = document.createElement('div'); el.id = 'aj-menu'; el.className = 'aj-menu';
  el.innerHTML = ogeler.map((o, i) => (o === '-' ? '<hr>' : o.html ? `<div class="aj-menu-html">${o.html}</div>` : `<button data-i="${i}" class="${o.cls || ''}">${o.i ? icon(o.i) : ''}<span>${esc(o.t)}</span>${o.s ? `<small>${esc(o.s)}</small>` : ''}</button>`)).join('');
  document.body.appendChild(el);
  const r = btn.getBoundingClientRect(), w = el.offsetWidth, h = el.offsetHeight;
  el.style.left = `${Math.max(8, Math.min(r.right - w, innerWidth - w - 8))}px`;
  el.style.top = `${r.bottom + h + 8 > innerHeight ? Math.max(8, r.top - h - 4) : r.bottom + 4}px`;
  const kapat = () => { el.remove(); document.removeEventListener('mousedown', dis, true); document.removeEventListener('keydown', esc_); };
  const dis = (e) => { if (!el.contains(e.target)) kapat(); };
  const esc_ = (e) => { if (e.key === 'Escape') kapat(); };
  setTimeout(() => { document.addEventListener('mousedown', dis, true); document.addEventListener('keydown', esc_); }, 0);
  el.addEventListener('click', (e) => { const b = e.target.closest('[data-i]'); if (!b) return; kapat(); Promise.resolve(ogeler[+b.dataset.i].fn()).catch(fail); });
  return { el, kapat };
}
const ajErteleSec = () => {
  const s = new Date(), z = (f) => { const d = new Date(); f(d); d.setSeconds(0, 0); return d; };
  const ls = [
    ['15 dakika sonra', z((d) => d.setMinutes(d.getMinutes() + 15))],
    ['1 saat sonra', z((d) => d.setHours(d.getHours() + 1))],
    ['3 saat sonra', z((d) => d.setHours(d.getHours() + 3))]
  ];
  if (s.getHours() < 17) ls.push(['Bu akşam', z((d) => d.setHours(18, 0))]);
  ls.push(['Yarın sabah', z((d) => { d.setDate(d.getDate() + 1); d.setHours(9, 0); })]);
  ls.push(['Gelecek pazartesi', z((d) => { d.setDate(d.getDate() + ((8 - d.getDay()) % 7 || 7)); d.setHours(9, 0); })]);
  return ls;
};

async function ajTamamla(x) {
  if (!x.tamam && x.tekrar && x.hatirlat) {
    const eskiH = x.hatirlat, eskiL = x.liste;
    const sonraki = ajSonraki(x.hatirlat, x.tekrar);
    await ajGuncelle(x, { hatirlat: sonraki, liste: (x.liste || []).map((i) => ({ ...i, ok: false })) });
    ajGeriAl(`Tamamlandı · sonraki: ${ajZaman(sonraki)}`, () => ajGuncelle(x, { hatirlat: eskiH, liste: eskiL }));
  } else if (!x.tamam) {
    await ajGuncelle(x, { tamam: true, tamam_zaman: new Date().toISOString() });
    ajGeriAl('Tamamlandı', () => ajGuncelle(x, { tamam: false, tamam_zaman: null }));
  } else await ajGuncelle(x, { tamam: false, tamam_zaman: null });
}
async function ajCope(x) {
  await ajGuncelle(x, { silindi: new Date().toISOString() });
  ajGeriAl('Çöp kutusuna taşındı', () => ajGuncelle(x, { silindi: null }));
}
async function ajKopya(x) {
  const { id, olusturma, guncelleme, bildirildi, kullanici_id, islem_token, sira, ...r } = x;
  await ajEkle({ ...r, baslik: `${ajBaslikYaz(x)} (kopya)`, tamam: false, tamam_zaman: null, silindi: null, ...(ajV2 ? { ekler: [] } : {}) }); // ekler kopyalanmaz (dosyalar paylasilmasin)
  toast('Kopya oluşturuldu', 'ok');
}
function ajDigerMenu(btn, x) {
  const ls = x.silindi ? [
    { t: 'Geri yükle', i: 'geri', fn: async () => { await ajGuncelle(x, { silindi: null }); ajCiz(); } },
    { t: 'Kalıcı olarak sil', i: 'trash', cls: 'kirmizi', fn: async () => { if (!(await confirmBox('Kalıcı olarak silinsin mi?', 'Bu not geri getirilemez.', 'Sil', true))) return; await api.del('ajanda', `id=eq.${x.id}`); ajDosyaSil((x.ekler || []).map((e) => e.yol)); AJ = AJ.filter((y) => y.id !== x.id); ajCiz(); } }
  ] : [
    { t: 'Düzenle', i: 'edit', fn: () => ajDuzenle(x) },
    ...(ajV2 && state.ui.ajanda?._sira?.includes(x.id) ? [{ t: 'Yukarı taşı', i: 'yukari', fn: () => ajTasi(x, -1) }, { t: 'Aşağı taşı', i: 'asagi', fn: () => ajTasi(x, 1) }] : []),
    { t: x.sabit ? 'Sabitlemeyi kaldır' : 'En üste sabitle', i: 'pin', fn: async () => { await ajGuncelle(x, { sabit: !x.sabit }); ajCiz(); } },
    ...(x.hatirlat && !x.tamam ? [{ t: 'Ertele', i: 'saat', fn: () => ajErtele(btn, x) }] : []),
    { t: 'Renk', i: 'grid', fn: () => ajRenkMenu(btn, x) },
    { t: 'Kopya oluştur', i: 'note', fn: async () => { await ajKopya(x); ajCiz(); } },
    { t: x.arsiv ? 'Arşivden çıkar' : 'Arşivle', i: 'archive', fn: async () => { await ajGuncelle(x, { arsiv: !x.arsiv }); if (x.arsiv) ajGeriAl('Arşivlendi', () => ajGuncelle(x, { arsiv: false })); ajCiz(); } },
    '-',
    { t: 'Çöp kutusuna taşı', i: 'trash', cls: 'kirmizi', fn: async () => { await ajCope(x); ajCiz(); } }
  ];
  ajMenu(btn, ls);
}
// kart sirasinda bir yukari / asagi (dokunmatik ekranlar icin; masaustunde surukle-birak)
async function ajTasi(x, yon) {
  const ids = state.ui.ajanda?._sira || [], i = ids.indexOf(x.id), j = i + yon; if (i < 0 || j < 0 || j >= ids.length) return;
  const y = AJ.find((z) => z.id === ids[j]); if (!y) return;
  if (y.sabit !== x.sabit) return toast('Sabitlenmiş notlarla diğerleri arasında taşınamaz', 'err');
  const k = ids[j + yon] != null ? AJ.find((z) => z.id === ids[j + yon]) : null;
  await ajGuncelle(x, { sira: k && k.sabit === x.sabit ? (ajSira(y) + ajSira(k)) / 2 : ajSira(y) + (yon < 0 ? 1000 : -1000) }); ajCiz();
}
function ajErtele(btn, x) {
  ajMenu(btn, [...ajErteleSec().map(([t, d]) => ({ t, s: ajZaman(d.toISOString()), i: 'saat', fn: async () => { await ajGuncelle(x, { hatirlat: d.toISOString() }); toast(`Ertelendi: ${ajZaman(d.toISOString())}`, 'ok'); ajCiz(); } })), '-', { t: 'Tarih seç…', i: 'cal', fn: () => ajDuzenle(x, { odak: 'tarih' }) }]);
}
function ajRenkMenu(btn, x) {
  const m = ajMenu(btn, [{ html: `<div class="aj-renkler">${AJ_RENK.map(([k, t]) => `<button class="aj-renk aj-r-${k || 'yok'} ${(x.renk || '') === k ? 'on' : ''}" data-r="${k}" title="${t}"></button>`).join('')}</div>` }]);
  m.el.addEventListener('click', async (e) => { const b = e.target.closest('[data-r]'); if (!b) return; m.kapat(); try { await ajGuncelle(x, { renk: b.dataset.r || null }); ajCiz(); } catch (er) { fail(er); } });
}

ICON.yazi = '<path d="M3 19l5-14 5 14M5 14h6"/><path d="M15 19v-5a3 3 0 0 1 6 0v5M15 16.5h6"/>';
/* Not penceresi (Google Keep tarzi): notun renginde acilir, kapatinca kendiliginden kaydedilir (bos not kaydedilmez).
   Resimler ustte, altta simge cubugu: hatirlatici, renk, resim / dosya, cizim, onay kutulari, bicim, ses, etiket, arsiv, diger. */
async function ajDuzenle(x, { onay = null, odak = null, mod = null } = {}) {
  const yeni = !x;
  const d = x ? { ...x, etiketler: [...(x.etiketler || [])] } : { baslik: '', icerik: '', liste: [], renk: null, etiketler: [], sabit: false, oncelik: 0, hatirlat: null, once_dk: 0, tekrar: null, cari_id: null, ekler: [], arsiv: false, ...(onay || {}) };
  const ilkDosyalar = d.dosyalar || null; delete d.dosyalar;
  let ekler = (d.ekler || []).map((e) => ({ ...e }));
  const yeniYuklenen = [], silinecek = [], temizlik = []; let bitti = false, yukleniyor = 0;
  const cariler = await cache.cariler().catch(() => []);
  const yerel = (iso) => { if (!iso) return ['', '']; const t = new Date(iso); return [`${t.getFullYear()}-${String(t.getMonth() + 1).padStart(2, '0')}-${String(t.getDate()).padStart(2, '0')}`, ajSaatYaz(t)]; };
  const ilkHtml = mod === 'liste' ? '<ul class="aj-cl"><li data-ok="0"><br></li></ul>' : ajTemizle(ajHtml(d));
  const FMT = [['bold', 'B', 'Kalın (⌘B)', 'font-weight:800'], ['italic', 'I', 'İtalik (⌘I)', 'font-style:italic;font-family:Georgia,serif'], ['underline', 'U', 'Altı çizili (⌘U)', 'text-decoration:underline'], ['strikeThrough', 'S', 'Üstü çizili', 'text-decoration:line-through'], '|',
    ['h2', 'H1', 'Büyük başlık', 'font-weight:800'], ['h3', 'H2', 'Başlık', 'font-weight:700;font-size:13px'], '|', ['insertUnorderedList', icon('madde'), 'Madde işaretli liste'], ['insertOrderedList', icon('numara'), 'Numaralı liste'], ['link', icon('link'), 'Bağlantı'], ['removeFormat', icon('temizle'), 'Biçimi temizle']];
  const ALT = [['hatirlat', 'bell', 'Hatırlat'], ['renk', 'grid', 'Arka plan rengi'], ['dosya', 'resim', 'Resim / dosya ekle'], ['cizim', 'kalem', 'Çizim'], ['kutu', 'kutu', 'Onay kutularını göster / gizle'], ['bicim', 'yazi', 'Biçimlendirme'], ['ses', 'mic', 'Sesle yaz'], ['etiket', 'tag', 'Etiket'], ['cari', 'users', 'Cariye bağla'], ['arsiv', 'archive', d.arsiv ? 'Arşivden çıkar' : 'Arşivle'], ['diger', 'more', 'Diğer']];
  const ov = document.createElement('div'); ov.className = 'aj-kov';
  ov.innerHTML = `<div class="aj-keep aj-r-${d.renk || 'yok'}" role="dialog" aria-label="Not">
      <div class="aj-kgovde">
        <div class="aj-kresimler" id="ke-res"></div>
        <div class="aj-kust"><input class="aj-ed-bas" id="ke-bas" placeholder="Başlık" maxlength="300" autocomplete="off"><button class="icon-btn aj-kpin ${d.sabit ? 'on' : ''}" id="ke-pin" title="Sabitle">${icon('pin')}</button></div>
        <div class="aj-koneri" id="ke-oneri"></div>
        <div class="aj-tb" id="ke-tb" hidden>${FMT.map((t) => (t === '|' ? '<span class="aj-tb-ayr"></span>' : `<button type="button" data-c="${t[0]}" title="${esc(t[2])}" ${t[3] ? `style="${t[3]}"` : ''}>${t[1]}</button>`)).join('')}</div>
        <div class="aj-rt" id="ke-rt" contenteditable="true" data-ph="Not alın…" spellcheck="true">${ilkHtml}</div>
        <div class="aj-ekler" id="ke-dos"></div>
        <div class="aj-kchip" id="ke-chip"></div>
      </div>
      <div class="aj-kalt2"><div class="aj-kara" id="ke-ara">${ALT.map(([k, i, t]) => `<button class="icon-btn" data-a="${k}" title="${esc(t)}">${icon(i)}</button>`).join('')}</div>
        <span class="aj-kzaman">${x ? `Düzenlendi ${ajZaman(x.guncelleme)}` : ''}</span><button class="btn sm aj-kkapat" id="ke-kapat">Kapat</button></div>
      <input type="file" id="ke-file" multiple hidden>
    </div>`;
  document.body.appendChild(ov); document.body.style.overflow = 'hidden';
  const $k = (s) => $(s, ov), rt = $k('#ke-rt'), kart = $k('.aj-keep');
  $k('#ke-bas').value = d.baslik || '';
  // ---- zengin metin ----
  const blok = () => { const s = getSelection(); if (!s.rangeCount) return null; let n = s.anchorNode; if (n?.nodeType === 3) n = n.parentElement; return n && rt.contains(n) ? n : null; };
  const kutuDuzelt = () => { rt.querySelectorAll('ul.aj-cl > li').forEach((li) => { if (!li.hasAttribute('data-ok') || (li.getAttribute('data-ok') === '1' && !li.textContent.trim())) li.setAttribute('data-ok', '0'); }); rt.querySelectorAll('ul:not(.aj-cl) > li[data-ok]').forEach((li) => li.removeAttribute('data-ok')); };
  const imlecSona = (el) => { const r = document.createRange(); r.selectNodeContents(el); r.collapse(false); const s = getSelection(); s.removeAllRanges(); s.addRange(r); };
  // Keep: "Onay kutularini goster" tum notu listeye cevirir; "gizle" duz satirlara dondurur
  const kutuModu = () => {
    if (rt.querySelector('ul.aj-cl')) {
      rt.querySelectorAll('ul.aj-cl').forEach((u) => { const f = document.createDocumentFragment(); u.querySelectorAll(':scope > li').forEach((li) => { const dv = document.createElement('div'); dv.innerHTML = li.innerHTML || '<br>'; f.appendChild(dv); }); u.replaceWith(f); });
    } else {
      const satirlar = ajHtmlCoz(rt.innerHTML).metin.split('\n').map((t) => t.trim()).filter(Boolean);
      rt.innerHTML = `<ul class="aj-cl">${(satirlar.length ? satirlar : ['']).map((t) => `<li data-ok="0">${t ? esc(t) : '<br>'}</li>`).join('')}</ul>`;
    }
    rt.focus(); imlecSona(rt.lastElementChild?.querySelector('li:last-child') || rt); butonDurum();
  };
  const komut = (c) => {
    rt.focus();
    if (c === 'h2' || c === 'h3') { const b = blok()?.closest('h2,h3'); document.execCommand('formatBlock', false, b && b.tagName.toLowerCase() === c ? '<div>' : `<${c}>`); }
    else if (c === 'link') { const u = prompt('Bağlantı adresi (https://…)'); if (u) document.execCommand('createLink', false, /^(https?:|mailto:|tel:)/i.test(u) ? u : `https://${u}`); }
    else document.execCommand(c);
    kutuDuzelt(); tbDurum();
  };
  const tbDurum = () => { if (!blok()) { $$('#ke-tb button.on', ov).forEach((b) => b.classList.remove('on')); return; } ['bold', 'italic', 'underline', 'strikeThrough', 'insertUnorderedList', 'insertOrderedList'].forEach((c) => { const b = $k(`#ke-tb [data-c="${c}"]`); try { b?.classList.toggle('on', document.queryCommandState(c) && !(c === 'insertUnorderedList' && blok()?.closest('ul.aj-cl')) && !(c === 'strikeThrough' && blok()?.closest('ul.aj-cl > li[data-ok="1"]') && !blok()?.closest('s,strike'))); } catch { /* */ } }); const h = blok()?.closest('h2,h3'); $k('#ke-tb [data-c="h2"]').classList.toggle('on', h?.tagName === 'H2'); $k('#ke-tb [data-c="h3"]').classList.toggle('on', h?.tagName === 'H3'); };
  const butonDurum = () => { $k('[data-a="cari"]')?.classList.toggle('on', !!d.cari_id); $k('[data-a="kutu"]').classList.toggle('on', !!rt.querySelector('ul.aj-cl')); $k('[data-a="bicim"]').classList.toggle('on', !$k('#ke-tb').hidden); $k('[data-a="arsiv"]').classList.toggle('on', !!d.arsiv); };
  $k('#ke-tb').addEventListener('mousedown', (e) => { if (e.target.closest('button')) e.preventDefault(); });
  $k('#ke-tb').addEventListener('click', (e) => { const b = e.target.closest('[data-c]'); if (b) komut(b.dataset.c); });
  document.addEventListener('selectionchange', tbDurum); temizlik.push(() => document.removeEventListener('selectionchange', tbDurum));
  // onay kutusu: isaretlenen alta (isaretli ogeler), kaldirilan yukari tasinir
  // (Keep gibi) isaretlenen madde "isaretli ogeler"in en ustune gider; isareti kaldirilan isaretsizlerin sonuna doner
  const AJ_TUT = 20, AJ_KUTU = 48; // sol 0-20px: surukleme tutamagi (isaretsiz maddeler), 20-48px: onay kutusu
  const ilkIsaretli = (ul, haric) => [...ul.children].find((z) => z !== haric && z.getAttribute('data-ok') === '1') || null;
  const isaretBaslik = () => {
    rt.querySelectorAll('ul.aj-cl > li.aj-ilk-ok').forEach((li) => { li.classList.remove('aj-ilk-ok'); li.removeAttribute('data-say'); });
    rt.querySelectorAll('ul.aj-cl').forEach((ul) => { const ok = ul.querySelectorAll(':scope > li[data-ok="1"]'); if (ok.length) { ok[0].classList.add('aj-ilk-ok'); ok[0].setAttribute('data-say', ok.length); } });
  };
  const KAPALI = 'aj_isaretli_kapali';
  rt.classList.toggle('aj-ok-kapali', yerelAl(KAPALI, '') === '1');
  rt.addEventListener('click', (e) => {
    const li = e.target.closest('ul.aj-cl > li'); if (!li) return;
    const r = li.getBoundingClientRect(), x = e.clientX - r.left;
    if (li.classList.contains('aj-ilk-ok') && e.clientY < r.top) { // "N isaretli oge" basligi: ac / kapat
      e.preventDefault(); const k = rt.classList.toggle('aj-ok-kapali'); yerelYaz(KAPALI, k ? '1' : ''); return;
    }
    if (x < AJ_TUT || x >= AJ_KUTU) return;
    e.preventDefault(); const ok = li.getAttribute('data-ok') !== '1'; li.setAttribute('data-ok', ok ? '1' : '0');
    const ul = li.parentElement; ul.insertBefore(li, ilkIsaretli(ul, li));
    isaretBaslik();
  });
  // isaretsiz maddeleri soldaki tutamaktan surukleyip siralama (fare ve dokunmatik)
  let sur = null;
  const surBasla = (e, li) => {
    sur = { li, ul: li.parentElement }; li.classList.add('aj-surukleniyor'); rt.classList.add('aj-surukle');
    try { rt.blur(); getSelection().removeAllRanges(); } catch { /* */ }
  };
  const surTasi = (y) => {
    if (!sur) return; const { li, ul } = sur;
    const acik = [...ul.children].filter((z) => z !== li && z.getAttribute('data-ok') !== '1');
    const hedef = acik.find((z) => { const r = z.getBoundingClientRect(); return y < r.top + r.height / 2; });
    ul.insertBefore(li, hedef || ilkIsaretli(ul, li));
  };
  const surBitir = () => { if (!sur) return; sur.li.classList.remove('aj-surukleniyor'); rt.classList.remove('aj-surukle'); sur = null; isaretBaslik(); };
  const tutamakMi = (e, li) => li && li.getAttribute('data-ok') !== '1' && e.clientX - li.getBoundingClientRect().left < AJ_TUT;
  rt.addEventListener('pointerdown', (e) => {
    const li = e.target.closest('ul.aj-cl > li'); if (!tutamakMi(e, li)) return;
    e.preventDefault(); surBasla(e, li);
    const mv = (ev) => { ev.preventDefault(); surTasi(ev.clientY); }, up = () => { document.removeEventListener('pointermove', mv); document.removeEventListener('pointerup', up); document.removeEventListener('pointercancel', up); surBitir(); };
    document.addEventListener('pointermove', mv, { passive: false }); document.addEventListener('pointerup', up); document.addEventListener('pointercancel', up);
  });
  // dokunmatikte tutamaga basinca sayfa kaymasin
  rt.addEventListener('touchstart', (e) => { const t = e.touches[0], li = t && document.elementFromPoint(t.clientX, t.clientY)?.closest('ul.aj-cl > li'); if (li && rt.contains(li) && tutamakMi(t, li)) e.preventDefault(); }, { passive: false });
  rt.addEventListener('touchmove', (e) => { if (sur) { e.preventDefault(); surTasi(e.touches[0].clientY); } }, { passive: false });
  rt.addEventListener('input', () => isaretBaslik());
  setTimeout(isaretBaslik, 0);
  // satir basi kisayollari: "[] " onay kutusu, "- " madde, "1. " numara, "# " baslik
  rt.addEventListener('keyup', (e) => {
    if (e.key !== ' ') return;
    const s = getSelection(); if (!s.rangeCount) return; const n = s.anchorNode; if (n?.nodeType !== 3) return;
    const once = n.textContent.slice(0, s.anchorOffset).replace(/ /g, ' ');
    const b = n.parentElement.closest('li,div,p,h2,h3') || rt; const ilk = b === rt ? n === rt.firstChild || n.previousSibling?.nodeName === 'BR' : b.firstChild === n || b.textContent.replace(/ /g, ' ').startsWith(once);
    const kal = { '[] ': 'kutu', '[ ] ': 'kutu', '- ': 'insertUnorderedList', '* ': 'insertUnorderedList', '1. ': 'insertOrderedList', '# ': 'h2', '## ': 'h3' }[once];
    if (!kal || !ilk || b.closest?.('li')) return;
    for (let i = 0; i < once.length; i++) document.execCommand('delete');
    if (kal === 'kutu') { document.execCommand('insertUnorderedList'); const ul = blok()?.closest('ul'); if (ul) { ul.className = 'aj-cl'; kutuDuzelt(); } butonDurum(); } else komut(kal);
  });
  rt.addEventListener('input', kutuDuzelt);
  rt.addEventListener('keydown', (e) => { if (e.key === 'Tab') { e.preventDefault(); document.execCommand(e.shiftKey ? 'outdent' : 'indent'); } });
  rt.addEventListener('paste', (e) => {
    const fs = [...(e.clipboardData?.files || [])]; if (fs.length) { e.preventDefault(); dosyaEkle(fs); return; }
    const t = e.clipboardData?.getData('text/plain'); if (t != null) { e.preventDefault(); document.execCommand('insertText', false, t); }
  });
  kart.addEventListener('dragover', (e) => { if ([...(e.dataTransfer?.types || [])].includes('Files')) { e.preventDefault(); kart.classList.add('aj-birak'); } });
  kart.addEventListener('dragleave', (e) => { if (!kart.contains(e.relatedTarget)) kart.classList.remove('aj-birak'); });
  kart.addEventListener('drop', (e) => { const fs = [...(e.dataTransfer?.files || [])]; if (!fs.length) return; e.preventDefault(); kart.classList.remove('aj-birak'); dosyaEkle(fs); });
  // ---- dogal dil onerisi: baslikta "yarin 10:00" gibi bir zaman yazilirsa hatirlatici oner ----
  const oneri = () => {
    const r = ajCoz($k('#ke-bas').value), el = $k('#ke-oneri');
    if (!r.hatirlat || d.hatirlat) { el.innerHTML = ''; return; }
    el.innerHTML = `<button class="aj-chip aj-oneri" data-oneri>${icon('bell')}${ajZaman(r.hatirlat.toISOString())}${r.tekrar ? ` · ${AJ_TEKRAR[r.tekrar]}` : ''} hatırlatıcısı kurulsun mu?</button>`;
    $k('[data-oneri]').onclick = () => { d.hatirlat = r.hatirlat.toISOString(); d.tekrar = r.tekrar; if (r.oncelik) d.oncelik = r.oncelik; r.etiketler.forEach((t) => { if (!d.etiketler.includes(t)) d.etiketler.push(t); }); $k('#ke-bas').value = r.baslik; el.innerHTML = ''; chipCiz(); };
  };
  $k('#ke-bas').addEventListener('input', oneri);
  $k('#ke-bas').addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); rt.focus(); imlecSona(rt); } });
  // ---- ekler: resimler ustte, diger dosyalar altta ----
  const ekCiz = () => {
    const res = ekler.map((e, i) => [e, i]).filter(([e]) => ajResimMi(e)), dos = ekler.map((e, i) => [e, i]).filter(([e]) => !ajResimMi(e));
    $k('#ke-res').className = `aj-kresimler n${Math.min(res.length, 3)}`;
    $k('#ke-res').innerHTML = res.map(([e, i]) => `<div class="aj-kr" data-i="${i}"><img data-ek="${esc(e.yol)}" alt="">${e.cizim ? `<span class="aj-ek-et">${icon('kalem')}</span>` : ''}<button class="aj-ek-sil" data-sil title="Kaldır">${icon('trash')}</button></div>`).join('');
    $k('#ke-dos').innerHTML = dos.map(([e, i]) => `<div class="aj-ek dosya" data-i="${i}" title="${esc(e.ad)}">${icon('note')}<div><b>${esc(e.ad)}</b><small>${ajBoyut(e.boyut || 0)}</small></div><button class="aj-ek-sil" data-sil title="Kaldır">${icon('x')}</button></div>`).join('')
      + (yukleniyor ? `<div class="aj-ek yuk"><div class="spinner"></div><small>${yukleniyor} dosya yükleniyor…</small></div>` : '');
    ajResimDoldur(kart);
  };
  const ekTik = async (e) => {
    const k = e.target.closest('[data-i]'); if (!k) return; const i = +k.dataset.i, ek = ekler[i];
    if (e.target.closest('[data-sil]')) { if (!confirm(`“${ek.ad}” kaldırılsın mı?`)) return; ekler.splice(i, 1); if (yeniYuklenen.includes(ek.yol)) { ajDosyaSil([ek.yol]); yeniYuklenen.splice(yeniYuklenen.indexOf(ek.yol), 1); } else silinecek.push(ek.yol); ekCiz(); return; }
    ajGoster(ek, ek.cizim ? { duzenle: () => cizimAc(i) } : {}).catch(fail);
  };
  $k('#ke-res').addEventListener('click', ekTik); $k('#ke-dos').addEventListener('click', ekTik);
  const dosyaEkle = async (fs) => {
    if (!ajV2) return toast('Ekler için önce veritabanı güncellemesi (ajanda_v2.sql) yapılmalı', 'err');
    yukleniyor += fs.length; ekCiz();
    for (const f of fs) { try { const e = await ajDosyaYukle(f); ekler.push(e); yeniYuklenen.push(e.yol); } catch (er) { fail(er); } yukleniyor--; ekCiz(); }
  };
  $k('#ke-file').addEventListener('change', (e) => { const fs = [...e.target.files]; e.target.value = ''; if (fs.length) dosyaEkle(fs); });
  const cizimAc = async (i = null) => {
    if (!ajV2) return toast('Çizim için önce veritabanı güncellemesi (ajanda_v2.sql) yapılmalı', 'err');
    let arka = null;
    if (i !== null) { try { const u = (await ajImzala([ekler[i].yol]))[ekler[i].yol]; arka = URL.createObjectURL(await (await fetch(u)).blob()); } catch (er) { return fail(er); } }
    const blob = await ajCizim(arka); if (arka) URL.revokeObjectURL(arka);
    if (!blob) return;
    yukleniyor++; ekCiz();
    try {
      const e = await ajDosyaYukle(new File([blob], `cizim-${new Date().toISOString().slice(0, 16).replace(/[:T]/g, '-')}.png`, { type: 'image/png' }), { cizim: true });
      yeniYuklenen.push(e.yol);
      if (i !== null) { const eski = ekler[i]; ekler[i] = e; if (yeniYuklenen.includes(eski.yol)) ajDosyaSil([eski.yol]); else silinecek.push(eski.yol); } else ekler.unshift(e);
    } catch (er) { fail(er); }
    yukleniyor--; ekCiz();
  };
  // ---- sesle yazma ----
  let ses = null;
  const sesDur = () => { try { ses?.stop(); } catch { /* */ } ses = null; $k('[data-a="ses"]')?.classList.remove('kayit'); };
  temizlik.push(sesDur);
  const sesAc = () => {
    if (ses) return sesDur();
    rt.focus(); const s = getSelection(); if (!s.rangeCount || !rt.contains(s.anchorNode)) imlecSona(rt);
    ses = ajSes((kesin) => { if (kesin) { rt.focus(); document.execCommand('insertText', false, (/\S$/.test(rt.textContent) ? ' ' : '') + kesin.trim()); } }, sesDur);
    if (ses) { $k('[data-a="ses"]').classList.add('kayit'); toast('Dinliyorum… bitirmek için mikrofona tekrar basın', 'ok'); }
  };
  // ---- alt bilgiler: hatirlatici, etiket, cari, onem ----
  const chipCiz = () => {
    const c = d.cari_id ? cariler.find((y) => y.id === d.cari_id) : null;
    $k('#ke-chip').innerHTML = [
      d.hatirlat ? `<span class="aj-chip ${ajGec({ ...d, tamam: x?.tamam }) ? 'aj-gec' : ''} ${x?.tamam ? 'aj-ust' : ''}" data-ch="hatirlat">${icon('saat')}${ajZaman(d.hatirlat)}${d.tekrar ? ` ${icon('tekrar')}` : ''}${+d.once_dk ? ` <small>(${AJ_ONCE.find((o) => o[0] === +d.once_dk)?.[1] || ''})</small>` : ''}<button data-chx="hatirlat" title="Kaldır">${icon('x')}</button></span>` : '',
      +d.oncelik === 3 ? `<span class="aj-chip"><span class="aj-p3">●</span>Önemli<button data-chx="onem" title="Kaldır">${icon('x')}</button></span>` : '',
      c ? `<span class="aj-chip">${icon('users')}${esc(c.unvan)}<button data-chx="cari" title="Kaldır">${icon('x')}</button></span>` : '',
      ...d.etiketler.map((t, i) => `<span class="aj-chip">${esc(t)}<button data-chx="et" data-i="${i}" title="Kaldır">${icon('x')}</button></span>`)
    ].join('');
    oneri();
  };
  $k('#ke-chip').addEventListener('click', (e) => {
    const xb = e.target.closest('[data-chx]');
    if (xb) { const t = xb.dataset.chx; if (t === 'hatirlat') { d.hatirlat = null; d.tekrar = null; } else if (t === 'onem') d.oncelik = 0; else if (t === 'cari') d.cari_id = null; else d.etiketler.splice(+xb.dataset.i, 1); chipCiz(); return; }
    if (e.target.closest('[data-ch="hatirlat"]')) hatirlatMenu(e.target.closest('[data-ch]'));
  });
  const hatirlatMenu = (btn) => {
    const [tg, ts] = yerel(d.hatirlat);
    const m2 = ajMenu(btn, [
      { html: '<div class="aj-menu-bas">Hatırlatıcı</div>' },
      ...ajErteleSec().map(([t, z]) => ({ t, s: ajZaman(z.toISOString()), i: 'saat', fn: () => { d.hatirlat = z.toISOString(); chipCiz(); } })),
      '-',
      { html: `<div class="aj-hform"><div class="aj-ed-zaman"><input class="input" type="date" id="kh-t" value="${tg}"><input class="input" type="time" id="kh-s" value="${ts || '09:00'}"></div>
        <select class="input" id="kh-tk"><option value="">Tekrarlama</option>${Object.entries(AJ_TEKRAR).map(([k, t]) => `<option value="${k}" ${d.tekrar === k ? 'selected' : ''}>${t}</option>`).join('')}</select>
        <select class="input" id="kh-on">${AJ_ONCE.map(([k, t]) => `<option value="${k}" ${+d.once_dk === k ? 'selected' : ''}>Bildirim: ${t.toLocaleLowerCase('tr-TR')}</option>`).join('')}</select>
        <button class="btn sm primary" id="kh-ok">Tarih ve saati kaydet</button></div>` },
      ...(d.hatirlat ? ['-', { t: 'Hatırlatıcıyı kaldır', i: 'x', cls: 'kirmizi', fn: () => { d.hatirlat = null; d.tekrar = null; chipCiz(); } }] : [])
    ]);
    $('#kh-ok', m2.el).onclick = () => { const t = $('#kh-t', m2.el).value; if (!t) return toast('Tarih seçin', 'err'); d.hatirlat = new Date(`${t}T${$('#kh-s', m2.el).value || '09:00'}:00`).toISOString(); d.tekrar = $('#kh-tk', m2.el).value || null; d.once_dk = +$('#kh-on', m2.el).value || 0; m2.kapat(); chipCiz(); };
  };
  const renkMenu = (btn) => {
    const m2 = ajMenu(btn, [{ html: `<div class="aj-renkler">${AJ_RENK.map(([k, t]) => `<button class="aj-renk aj-r-${k || 'yok'} ${(d.renk || '') === k ? 'on' : ''}" data-r="${k}" title="${t}"></button>`).join('')}</div>` }]);
    m2.el.addEventListener('click', (e) => { const b = e.target.closest('[data-r]'); if (!b) return; d.renk = b.dataset.r || null; kart.className = `aj-keep aj-r-${d.renk || 'yok'}`; $$('[data-r]', m2.el).forEach((y) => y.classList.toggle('on', y === b)); });
  };
  const etiketMenu = (btn) => {
    const tum = [...new Set([...(AJ || []).filter((y) => !y.silindi).flatMap((y) => y.etiketler || []), ...d.etiketler])].sort((a, b) => a.localeCompare(b, 'tr'));
    const m2 = ajMenu(btn, [{ html: `<div class="aj-menu-bas">Not etiketi</div><input class="input" id="ket-yeni" placeholder="Etiket adı girin" style="margin:0 0 6px"><div class="aj-etsec" id="ket-ls">${tum.map((t) => `<label class="check"><input type="checkbox" value="${esc(t)}" ${d.etiketler.includes(t) ? 'checked' : ''}> <span>${esc(t)}</span></label>`).join('') || '<div class="tiny">Henüz etiket yok</div>'}</div>` }]);
    const inp = $('#ket-yeni', m2.el); setTimeout(() => inp.focus(), 30);
    inp.addEventListener('keydown', (e) => { if (e.key !== 'Enter') return; e.preventDefault(); const v = inp.value.replace(/^#/, '').trim(); if (v && !d.etiketler.some((t) => t.toLocaleLowerCase('tr-TR') === v.toLocaleLowerCase('tr-TR'))) d.etiketler.push(v); m2.kapat(); chipCiz(); });
    $('#ket-ls', m2.el).addEventListener('change', (e) => { const v = e.target.value; if (e.target.checked) { if (!d.etiketler.includes(v)) d.etiketler.push(v); } else d.etiketler = d.etiketler.filter((t) => t !== v); chipCiz(); });
  };
  const digerMenu = (btn) => ajMenu(btn, [
    ...(!yeni ? [{ t: 'Notu sil', i: 'trash', fn: async () => { bitti = true; kapatDom(); if (yeniYuklenen.length) ajDosyaSil(yeniYuklenen); await ajCope(x); ajCiz(); } }] : []),
    ...(!yeni ? [{ t: 'Kopya oluştur', i: 'note', fn: async () => { await kapat(); await ajKopya(AJ.find((y) => y.id === x.id) || x); ajCiz(); } }] : []),
    { t: +d.oncelik === 3 ? 'Önemli işaretini kaldır' : 'Önemli olarak işaretle', i: 'alert', fn: () => { d.oncelik = +d.oncelik === 3 ? 0 : 3; chipCiz(); } },
    { t: 'Cariye bağla…', i: 'users', fn: () => cariSec($k('[data-a="diger"]')) },
    { t: $k('#ke-tb').hidden ? 'Biçimlendirmeyi göster' : 'Biçimlendirmeyi gizle', i: 'yazi', fn: () => { $k('#ke-tb').hidden = !$k('#ke-tb').hidden; butonDurum(); } },
    ...(x?.tamam ? [{ t: 'Tamamlandı işaretini kaldır', i: 'geri', fn: () => { d._tamamGeri = true; toast('Kapatınca hatırlatıcı yeniden etkin olur', 'ok'); } }] : [])
  ]);
  const cariSec = (btn) => {
    const m2 = ajMenu(btn || $k('[data-a="cari"]') || $k('[data-a="diger"]'), [{ html: `<div class="aj-menu-bas">Cariye bağla</div><input class="input" id="kc-c" list="kc-cl" placeholder="Cari ara" value="${esc(d.cari_id ? cariler.find((y) => y.id === d.cari_id)?.unvan || '' : '')}"><datalist id="kc-cl">${cariler.filter((y) => y.aktif !== false).map((y) => `<option value="${esc(y.unvan)}">`).join('')}</datalist><button class="btn sm primary" id="kc-ok" style="margin-top:6px;width:100%">Bağla</button>` }]);
    const ok = () => { const v = $('#kc-c', m2.el).value.trim(), c = cariler.find((y) => y.unvan === v); if (v && !c) return toast('Listeden bir cari seçin', 'err'); d.cari_id = c?.id || null; m2.kapat(); chipCiz(); };
    $('#kc-ok', m2.el).onclick = ok; $('#kc-c', m2.el).addEventListener('keydown', (e) => { if (e.key === 'Enter') ok(); }); setTimeout(() => $('#kc-c', m2.el).focus(), 30);
  };
  $k('#ke-ara').addEventListener('mousedown', (e) => { if (e.target.closest('[data-a="kutu"],[data-a="ses"]')) e.preventDefault(); });
  $k('#ke-ara').addEventListener('click', (e) => {
    const b = e.target.closest('[data-a]'); if (!b) return; const a = b.dataset.a;
    if (a === 'hatirlat') hatirlatMenu(b); else if (a === 'renk') renkMenu(b); else if (a === 'dosya') $k('#ke-file').click(); else if (a === 'cizim') cizimAc().catch(fail);
    else if (a === 'kutu') kutuModu(); else if (a === 'bicim') { $k('#ke-tb').hidden = !$k('#ke-tb').hidden; butonDurum(); } else if (a === 'ses') sesAc(); else if (a === 'etiket') etiketMenu(b); else if (a === 'cari') cariSec(b);
    else if (a === 'arsiv') { d.arsiv = !d.arsiv; kapat().then(() => { if (!yeni && d.arsiv) ajGeriAl('Not arşivlendi', () => ajGuncelle(AJ.find((y) => y.id === x.id) || x, { arsiv: false })); }); }
    else if (a === 'diger') digerMenu(b);
  });
  $k('#ke-pin').onclick = () => { d.sabit = !d.sabit; $k('#ke-pin').classList.toggle('on', d.sabit); };
  // ---- kapat = kaydet ----
  const kapatDom = () => { ov.remove(); temizlik.forEach((f) => f()); document.removeEventListener('keydown', tus, true); if (!$('#modal-root .overlay') && !$('.aj-kov')) document.body.style.overflow = ''; };
  async function kapat() {
    if (bitti) return;
    if (yukleniyor) { toast('Dosyalar yükleniyor, birazdan kapatın', 'err'); return; }
    kutuDuzelt();
    const html = ajTemizle(rt.innerHTML), coz = ajHtmlCoz(html);
    const row = { baslik: $k('#ke-bas').value.trim() || null, icerik: coz.metin || null, liste: coz.liste, renk: d.renk || null, etiketler: d.etiketler, sabit: !!d.sabit, oncelik: +d.oncelik || 0,
      hatirlat: d.hatirlat || null, once_dk: +d.once_dk || 0, tekrar: d.hatirlat ? d.tekrar || null : null, cari_id: d.cari_id || null, arsiv: !!d.arsiv };
    if (ajV2) { row.icerik_html = coz.metin || coz.liste.length ? html : null; row.ekler = ekler; }
    const bos = !row.baslik && !row.icerik && !row.liste.length && !ekler.length;
    bitti = true;
    try {
      if (yeni) {
        if (bos) { if (yeniYuklenen.length) ajDosyaSil(yeniYuklenen); }
        else { await ajEkle(row); if (row.hatirlat) toast(`Hatırlatıcı kuruldu: ${ajZaman(row.hatirlat)}`, 'ok'); }
      } else {
        const tamamGeri = d._tamamGeri || (x.tamam && row.hatirlat && row.hatirlat !== x.hatirlat && new Date(row.hatirlat) > new Date());
        if (tamamGeri) { row.tamam = false; row.tamam_zaman = null; }
        const es = (v) => JSON.stringify(v ?? null);
        const eski = (k) => (k === 'icerik_html' ? x.icerik_html ?? (ajTemizle(ajHtml(x)) || null) : ['liste', 'etiketler', 'ekler'].includes(k) ? x[k] || [] : x[k] ?? null);
        const degisti = Object.keys(row).some((k) => es(row[k]) !== es(eski(k)));
        if (bos) { await ajCope(x); toast('Boş not çöp kutusuna taşındı', 'ok'); }
        else if (degisti) await ajGuncelle(x, row);
      }
      if (silinecek.length) ajDosyaSil(silinecek);
    } catch (e) { bitti = false; fail(e); return; }
    kapatDom(); ajCiz();
  }
  $k('#ke-kapat').onclick = () => kapat();
  ov.addEventListener('mousedown', (e) => { if (e.target === ov) ov._dis = true; });
  ov.addEventListener('click', (e) => { if (e.target === ov && ov._dis) kapat(); ov._dis = false; });
  const tus = (e) => {
    if (!document.body.contains(ov)) return;
    if (e.key === 'Escape' && !$('#aj-menu') && !$('.aj-isik') && !$('.aj-cz') && !$('#modal-root .overlay')) { e.preventDefault(); kapat(); }
    if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) { e.preventDefault(); kapat(); }
  };
  document.addEventListener('keydown', tus, true);
  // baslangic
  ekCiz(); chipCiz(); butonDurum();
  if (ilkDosyalar?.length) dosyaEkle(ilkDosyalar);
  setTimeout(() => {
    if (mod === 'cizim') cizimAc().catch(fail);
    else if (mod === 'ses') sesAc();
    else if (mod === 'liste') { rt.focus(); imlecSona(rt.querySelector('li')); }
    else if (odak === 'tarih') hatirlatMenu($k('[data-a="hatirlat"]'));
    else if (yeni) (d.baslik ? (rt.focus(), imlecSona(rt)) : $k('#ke-bas').focus());
  }, 60);
}

/* Etiketleri duzenle: yeniden adlandir / sil (tum notlarda) */
function ajEtiketDuzenle() {
  const tum = [...new Set((AJ || []).filter((y) => !y.silindi).flatMap((y) => y.etiketler || []))].sort((a, b) => a.localeCompare(b, 'tr'));
  if (!tum.length) return toast('Henüz etiket yok. Bir notu açıp etiket simgesinden ekleyin.', 'err');
  modal({
    title: 'Etiketleri düzenle',
    body: `<div class="aj-etd">${tum.map((t, i) => `<div class="aj-etd-s" data-i="${i}">${icon('tag')}<input class="input" value="${esc(t)}" data-eski="${esc(t)}"><button class="icon-btn" data-sil title="Etiketi sil">${icon('trash')}</button></div>`).join('')}</div><p class="tiny">Etiketi silmek notları silmez; sadece etiket notlardan kaldırılır.</p>`,
    foot: '<button class="btn" data-close>Vazgeç</button><button class="btn primary" id="etd-ok">Kaydet</button>',
    onMount: (m) => {
      $('.aj-etd', m.el).addEventListener('click', (e) => { const b = e.target.closest('[data-sil]'); if (!b) return; const s = b.closest('.aj-etd-s'); s.classList.toggle('silinecek'); $('input', s).disabled = s.classList.contains('silinecek'); });
      $('#etd-ok', m.el).onclick = (e) => busy(e.currentTarget, async () => {
        const deg = {}; $$('.aj-etd-s', m.el).forEach((s) => { const i = $('input', s), eski = i.dataset.eski, yeni2 = i.value.replace(/^#/, '').trim(); if (s.classList.contains('silinecek')) deg[eski] = null; else if (yeni2 && yeni2 !== eski) deg[eski] = yeni2; });
        const ls = AJ.filter((y) => (y.etiketler || []).some((t) => t in deg));
        for (const y of ls) { const et = [...new Set(y.etiketler.map((t) => (t in deg ? deg[t] : t)).filter(Boolean))]; await ajGuncelle(y, { etiketler: et }); }
        if (state.ui.ajanda?.et && state.ui.ajanda.et in deg) state.ui.ajanda.et = deg[state.ui.ajanda.et];
        m.close(); toast(ls.length ? `${ls.length} not güncellendi` : 'Değişiklik yok', 'ok'); ajCiz();
      }).catch(fail);
    }
  });
}

/* Ekran */
function ajSatir(x, { gunGoster = true } = {}) {
  const ls = ajListeSay(x), gec = ajGec(x), cari = x.cari_id ? state.cariler?.find((c) => c.id === x.cari_id) : null;
  const alt = [
    x.hatirlat ? `<span class="${gec ? 'aj-gec' : ajGunFark(x.hatirlat) === 0 ? 'aj-bugun' : ''}">${icon('saat')}${gunGoster ? ajZaman(x.hatirlat) : ajSaatYaz(new Date(x.hatirlat))}${x.once_dk ? ` <small>(${AJ_ONCE.find((o) => o[0] === +x.once_dk)?.[1] || ''})</small>` : ''}</span>` : '',
    x.tekrar ? `<span>${icon('tekrar')}${AJ_TEKRAR[x.tekrar]}</span>` : '',
    ls ? `<span>${icon('check')}${ls[0]}/${ls[1]}</span>` : '',
    (x.ekler || []).length ? `<span>${icon('ek')}${x.ekler.length}</span>` : '',
    cari ? `<a href="#/cari/${cari.id}" class="aj-cari" data-stop>${icon('users')}${esc(cari.unvan)}</a>` : '',
    ...(x.etiketler || []).map((e) => `<span class="aj-etk" data-et="${esc(e)}">#${esc(e)}</span>`),
    x.tamam && x.tamam_zaman ? `<span>${icon('check')}${ajZaman(x.tamam_zaman)}</span>` : ''
  ].filter(Boolean).join('');
  const ic = (x.baslik && x.icerik) ? x.icerik.trim().split('\n')[0].slice(0, 160) : '';
  return `<div class="aj-sat ${x.tamam ? 'tamam' : ''} ${gec ? 'gec' : ''} aj-r-${x.renk || 'yok'}" data-id="${x.id}">
    ${x.hatirlat || x.tamam ? `<button class="aj-cb aj-cbp${x.oncelik || 0}" data-tamam title="${x.tamam ? 'Geri al' : 'Tamamla'}">${icon('check')}</button>` : `<span class="aj-cb-bos" title="Not">${icon('note')}</span>`}
    <div class="aj-govde" data-ac><div class="aj-t">${x.sabit ? `<span class="aj-pin">${icon('pin')}</span>` : ''}${x.oncelik === 3 ? '<span class="aj-p3">!</span> ' : ''}${esc(ajBaslikYaz(x))}</div>
      ${ic ? `<div class="aj-ic1">${esc(ic)}</div>` : ''}${alt ? `<div class="aj-alt">${alt}</div>` : ''}</div>
    <div class="aj-eyl">${x.hatirlat && !x.tamam && !x.silindi ? `<button class="icon-btn" data-ertele title="Ertele">${icon('saat')}</button>` : ''}<button class="icon-btn" data-diger title="Diğer">${icon('more')}</button></div>
  </div>`;
}
function ajKart(x, { surukle = false } = {}) {
  const gec = ajGec(x), ekler = x.ekler || [], res = ekler.find(ajResimMi), digerEk = ekler.length - (res ? 1 : 0);
  const html = ajKartHtml(ajTemizle(ajHtml(x)));
  return `<div class="aj-kart aj-r-${x.renk || 'yok'} ${x.tamam ? 'tamam' : ''}" data-id="${x.id}" ${surukle ? 'draggable="true"' : ''}>
    ${res ? `<div class="aj-kres" data-ac><img data-ek="${esc(res.yol)}" alt="" loading="lazy">${ekler.filter(ajResimMi).length > 1 ? `<span>+${ekler.filter(ajResimMi).length - 1}</span>` : ''}</div>` : ''}
    <div data-ac>
      ${x.baslik ? `<div class="aj-kt">${esc(x.baslik)}</div>` : ''}
      ${html ? `<div class="aj-ki aj-rt-g">${html}</div>` : ''}
      ${!x.baslik && !html && !ekler.length ? '<div class="aj-ki tiny">Boş not</div>' : ''}
    </div>
    <div class="aj-kalt">
      ${x.hatirlat ? `<span class="aj-chip ${gec ? 'aj-gec' : ''} ${x.tamam ? 'aj-ust' : ''}">${icon('saat')}${ajZaman(x.hatirlat)}${x.tekrar ? ` ${icon('tekrar')}` : ''}</span>` : ''}
      ${x.oncelik === 3 ? `<span class="aj-chip"><span class="aj-p3">●</span>Önemli</span>` : ''}
      ${digerEk > 0 ? `<span class="aj-chip">${icon('ek')}${digerEk}</span>` : ''}
      ${x.cari_id && state.cariler ? (() => { const c = state.cariler.find((y) => y.id === x.cari_id); return c ? `<a class="aj-chip" href="#/cari/${c.id}" data-stop>${icon('users')}${esc(c.unvan)}</a>` : ''; })() : ''}
      ${(x.etiketler || []).map((e) => `<span class="aj-chip aj-etk" data-et="${esc(e)}">${esc(e)}</span>`).join('')}
    </div>
    <div class="aj-karac">
      ${x.silindi ? `<button class="icon-btn" data-geriyukle title="Geri yükle">${icon('geri')}</button>` : `<button class="icon-btn ${x.sabit ? 'on' : ''}" data-sabit title="${x.sabit ? 'Sabitlemeyi kaldır' : 'Sabitle'}">${icon('pin')}</button>
      <button class="icon-btn" data-hatirlat title="Hatırlatma">${icon('bell')}</button><button class="icon-btn" data-renk title="Renk">${icon('grid')}</button>
      <button class="icon-btn" data-arsiv title="${x.arsiv ? 'Arşivden çıkar' : 'Arşivle'}">${icon('archive')}</button>`}
      <button class="icon-btn" data-diger title="Diğer">${icon('more')}</button>
    </div>
  </div>`;
}
// kart: isaretli maddeler gizlenir, "+N isaretli oge" yazar (Keep)
function ajKartHtml(html) {
  if (!html.includes('aj-cl')) return html;
  const d = document.createElement('div'); d.innerHTML = html;
  d.querySelectorAll('ul.aj-cl').forEach((ul) => { const ok = ul.querySelectorAll(':scope > li[data-ok="1"]'); if (!ok.length) return; ok.forEach((li) => li.remove()); ul.insertAdjacentHTML('afterend', `<div class="aj-isaretli">+ ${ok.length} işaretli öğe</div>`); if (!ul.children.length) ul.remove(); });
  return d.innerHTML;
}
// kart uzerindeki onay kutusu: gorunen i. (isaretsiz) maddeyi isaretle ve isaretli ogelerin en ustune tasi
async function ajKartKutu(x, li) {
  const kart = li.closest('.aj-kart'), i = [...kart.querySelectorAll('ul.aj-cl > li')].indexOf(li); if (i < 0) return;
  const d = document.createElement('div'); d.innerHTML = ajTemizle(ajHtml(x));
  const hedef = d.querySelectorAll('ul.aj-cl > li[data-ok="0"]')[i]; if (!hedef) return;
  hedef.setAttribute('data-ok', '1'); hedef.parentElement.insertBefore(hedef, [...hedef.parentElement.children].find((z) => z !== hedef && z.getAttribute('data-ok') === '1') || null);
  li.classList.add('aj-kapan');
  const html = d.innerHTML, coz = ajHtmlCoz(html);
  await ajGuncelle(x, ajV2 ? { icerik_html: html, liste: coz.liste, icerik: coz.metin || null } : { liste: coz.liste });
  setTimeout(ajCiz, 160);
}
// elle siralama degeri (buyuk = ustte)
const ajSira = (x) => (x.sira ?? new Date(x.olusturma).getTime());

/* Takvim (aylik). Gune tikla: o gunun listesi; hatirlatmayi baska gune surukle: tarihi degisir (saat ayni kalir) */
function ajAdim(d, tekrar) {
  if (tekrar === 'gun') d.setDate(d.getDate() + 1);
  else if (tekrar === 'hafta_ici') { do d.setDate(d.getDate() + 1); while (d.getDay() === 0 || d.getDay() === 6); }
  else if (tekrar === 'hafta') d.setDate(d.getDate() + 7);
  else if (tekrar === 'ay') { const g = d.getDate(); d.setDate(1); d.setMonth(d.getMonth() + 1); d.setDate(Math.min(g, new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate())); }
  else d.setFullYear(d.getFullYear() + 1);
}
const ajGunAnahtar = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
// Notlar takviminde: sadece tahsil edilecek (portfoydeki) cek / senetler
let AJ_ODEME = null, AJ_ODEME_Z = 0;
async function ajOdemeYukle(force) {
  if (!force && AJ_ODEME && Date.now() - AJ_ODEME_Z < 120000) return;
  AJ_ODEME_Z = Date.now();
  try {
    const nakit = await api.get('v_nakit_girisleri', `select=*&durum=in.(Bekliyor,${encodeURIComponent('"Tahsil edildi"')})&tur=neq.Platform&order=vade.asc&limit=5000`);
    // tahsil edilmis (bankaya yatmis) cekler tahsil gununde, yesil tikli
    AJ_ODEME = nakit.filter((n) => n.vade).map((n) => (n.durum === 'Bekliyor' ? nakitKalem(n) : { ...nakitKalem(n), vade: n.tahsil_tarihi || n.yatti_tarihi || n.vade, _tahsil: true }));
  } catch { AJ_ODEME = AJ_ODEME || []; }
  if ($('#aj-takvim-od') || $('.aj-takvim')) ajIcerikCiz();
}
// takvim hucresi icin kisa tutar: 1,2 mn · 12,5 bin · 850
const ajKisa = (v) => { v = Math.abs(num(v)); return v >= 1e6 ? `${(v / 1e6).toLocaleString('tr-TR', { maximumFractionDigits: 1 })} mn` : v >= 1e3 ? `${(v / 1e3).toLocaleString('tr-TR', { maximumFractionDigits: v >= 1e5 ? 0 : 1 })} bin` : v.toLocaleString('tr-TR', { maximumFractionDigits: 0 }); };
const ajOdKim = (p) => p.cari_unvan || p.fabrika_ad || p.kesideci || p.kaynak || p.kategori || p.aciklama || (p.yon === 'Ödeme' ? 'Ödeme' : 'Tahsilat');
function ajTakvimHtml(ui, odemeli) {
  const ay = ui.ay ? new Date(ui.ay) : ajGunBas(new Date()); ay.setDate(1);
  const bas = new Date(ay); bas.setDate(1 - ((ay.getDay() + 6) % 7));
  const son = new Date(bas); son.setDate(son.getDate() + 42);
  const gm = new Map(), ekle = (k, v) => { if (!gm.has(k)) gm.set(k, []); gm.get(k).push(v); };
  // odemeler: gelecek (yesil) / gidecek (kirmizi), secime gore
  const og = ui.odGoster ||= (yerelAl('aj_tk_goster', 'cek,hatirlatma')).split(',');
  const om = new Map(), bugunK = ajGunAnahtar(new Date());
  if (odemeli && AJ_ODEME) AJ_ODEME.forEach((p) => {
    if (!og.includes('cek')) return;
    const k = String(p.vade).slice(0, 10); const d = new Date(`${k}T12:00:00`); if (d < bas || d >= son) return;
    if (!om.has(k)) om.set(k, []); om.get(k).push(p);
  });
  const hatGoster = !odemeli || og.includes('hatirlatma');
  (AJ || []).filter((x) => hatGoster && ajAktif(x) && x.hatirlat).forEach((x) => {
    const d = new Date(x.hatirlat); if (d >= bas && d < son) ekle(ajGunAnahtar(d), { x, d, sanal: false });
    if (x.tekrar && !x.tamam) { const t = new Date(x.hatirlat); let i = 0; ajAdim(t, x.tekrar); while (t < son && i++ < 400) { if (t >= bas) ekle(ajGunAnahtar(t), { x, d: new Date(t), sanal: true }); ajAdim(t, x.tekrar); } }
  });
  gm.forEach((v) => v.sort((a, b) => a.d - b.d));
  const bugun = ajGunAnahtar(new Date()), sec = ui.secGun || bugun;
  const hucre = [];
  for (let i = 0; i < 42; i++) {
    const d = new Date(bas); d.setDate(bas.getDate() + i); const k = ajGunAnahtar(d), ls = gm.get(k) || [];
    const od = om.get(k) || [], odGel = od.filter((p) => p.yon === 'Tahsilat'), odGit = od.filter((p) => p.yon !== 'Tahsilat');
    const tGel = odGel.filter((p) => !p._tahsil).reduce((a, p) => a + tlTahmin(p), 0), tGit = odGit.reduce((a, p) => a + tlTahmin(p), 0);
    const tTah = odGel.filter((p) => p._tahsil).reduce((a, p) => a + tlTahmin(p), 0);
    hucre.push(`<div class="aj-tg ${d.getMonth() !== ay.getMonth() ? 'diger' : ''} ${k === bugun ? 'bugun' : ''} ${k === sec ? 'sec' : ''}" data-gun="${k}">
      <div class="aj-tg-no">${d.getDate()}</div>
      ${tGel ? `<div class="aj-to gel ${k < bugunK ? 'gec' : ''}" title="Tahsil edilecek · ${fmtTL(tGel)}">+${ajKisa(tGel)}</div>` : ''}${tTah ? `<div class="aj-to gel tah" title="Tahsil edildi · ${fmtTL(tTah)}">✓+${ajKisa(tTah)}</div>` : ''}${tGit ? `<div class="aj-to git ${k < bugunK ? 'gec' : ''}" title="${odGit.length} ödeme · ${fmtTL(tGit)}">−${ajKisa(tGit)}</div>` : ''}
      ${ls.slice(0, 3).map(({ x, d: z, sanal }) => `<div class="aj-tp aj-r-${x.renk || 'yok'} ${x.tamam ? 'tamam' : ''} ${sanal ? 'sanal' : ''} ${!sanal && ajGec(x) ? 'gec' : ''}" ${sanal ? '' : `draggable="true" data-id="${x.id}"`} title="${esc(ajBaslikYaz(x))}">${sanal ? icon('tekrar') : ''}<b>${ajSaatYaz(z)}</b> ${esc(ajBaslikYaz(x))}</div>`).join('')}
      ${ls.length > 3 ? `<div class="aj-tp-daha">+${ls.length - 3} daha</div>` : ''}
      ${ls.length || od.length ? `<div class="aj-tg-nok">${odGel.length ? '<i class="aj-on-gel"></i>' : ''}${odGit.length ? '<i class="aj-on-git"></i>' : ''}${ls.slice(0, 3).map(({ x, sanal }) => `<i class="aj-r-${x.renk || 'yok'} ${sanal ? 'sanal' : ''}"></i>`).join('')}</div>` : ''}
    </div>`);
  }
  const secD = new Date(`${sec}T00:00:00`), secLs = gm.get(sec) || [];
  const ayAd = `${AJ_AY[ay.getMonth()].replace(/^./, (c) => c.toLocaleUpperCase('tr-TR'))} ${ay.getFullYear()}`;
  // odemeler: ay toplamlari, gecikenler, secili gunun listesi
  const ayK = `${ay.getFullYear()}-${String(ay.getMonth() + 1).padStart(2, '0')}`;
  const ayOd = (AJ_ODEME || []).filter((p) => String(p.vade).startsWith(ayK));
  const ayTah = ayOd.filter((p) => p._tahsil).reduce((a, p) => a + tlTahmin(p), 0);
  const ayGel = ayOd.filter((p) => p.yon === 'Tahsilat' && !p._tahsil).reduce((a, p) => a + tlTahmin(p), 0), ayGit = ayOd.filter((p) => p.yon !== 'Tahsilat').reduce((a, p) => a + tlTahmin(p), 0);
  const gecOd = (AJ_ODEME || []).filter((p) => !p._tahsil && String(p.vade) < bugunK);
  const secOd = (om.get(sec) || []).slice().sort((a, b) => (a.yon === 'Tahsilat' ? 0 : 1) - (b.yon === 'Tahsilat' ? 0 : 1) || tlTahmin(b) - tlTahmin(a));
  const odSatir = (p) => { const gel = p.yon === 'Tahsilat', pb = p.para_birimi && p.para_birimi !== 'TRY' && !p._n; return `<div class="aj-sat aj-od-sat" data-od-cari="${p.cari_id || ''}"><span class="aj-od-ik ${gel ? 'gel' : 'git'}">${gel ? '+' : '−'}</span><div class="aj-govde"><div class="aj-t">${esc(ajOdKim(p))}</div>
      <div class="aj-alt"><span>${esc(p._n ? `${p.tur || 'Çek'}${p.belge_no ? ` no ${p.belge_no}` : ''}${p.kaynak ? ` · ${p.kaynak}` : ''}` : `${gel ? 'Gelecek' : 'Gidecek'} · ${p.kategori || ''}`)}${p.cin_no ? ` · ${esc(cinNo(p.cin_no, p.cin_kod))}` : ''}${p.fis_no ? ` · Fiş ${p.fis_no}` : ''}</span>${p.aciklama && p.aciklama !== ajOdKim(p) ? `<span>${esc(p.aciklama)}</span>` : ''}${p.vade_kesin === false ? '<span class="tiny">tahmini tarih</span>' : ''}${p._tahsil ? '<span style="color:var(--green);font-weight:700">✓ tahsil edildi</span>' : String(p.vade) < bugunK ? '<span class="aj-gec">gecikti</span>' : ''}</div></div>
      <div class="aj-od-tutar ${gel ? 'gel' : 'git'}">${gel ? '+' : '−'}${fmtTL(tlTahmin(p))}${pb ? `<small>${fmtPB(p.tutar_hesap, p.para_birimi)}</small>` : ''}</div></div>`; };
  const odUst = odemeli ? `<div class="aj-od-ust" id="aj-takvim-od">
      <div class="chips" style="margin:0">${[['cek', 'Tahsil edilecek çekler', 'gel'], ['hatirlatma', 'Hatırlatıcılar', '']].map(([k, t, c]) => `<button class="chip ${og.includes(k) ? 'on' : ''} ${c ? `aj-chip-${c}` : ''}" data-odg="${k}">${og.includes(k) ? '✓ ' : ''}${t}</button>`).join('')}</div>
      ${AJ_ODEME ? `<div class="aj-od-oz"><span class="gel">Bu ay tahsil edilecek çek / senet <b>+${fmtTL(ayGel)}</b> · ${ayOd.filter((p) => !p._tahsil).length} adet</span>${ayTah ? `<span class="gel">tahsil edilen <b>✓ ${fmtTL(ayTah)}</b> · ${ayOd.filter((p) => p._tahsil).length} adet</span>` : ''}${gecOd.length ? `<a href="#/odemeler" class="aj-gec">${gecOd.length} vadesi geçmiş çek</a>` : ''}</div>` : '<div class="tiny">Çekler yükleniyor…</div>'}
    </div>` : '';
  const buAy = ay.getFullYear() === new Date().getFullYear() && ay.getMonth() === new Date().getMonth();
  return `<div class="aj-bas"><h2>Takvim</h2><div class="aj-seg sm aj-ay-sec"><button data-ay="-1" title="Önceki ay">${icon('back')}</button><button data-ay="0" class="${buAy ? '' : 'aj-ay-diger'}" title="${buAy ? 'Bu ay' : 'Bugüne dön'}">${ayAd}${buAy ? '' : ' · bugüne dön'}</button><button data-ay="1" title="Sonraki ay" style="transform:scaleX(-1)">${icon('back')}</button></div></div>
    ${odUst}
    <div class="aj-takvim"><div class="aj-tgun">${['Pzt', 'Sal', 'Çar', 'Per', 'Cum', 'Cmt', 'Paz'].map((g) => `<div>${g}</div>`).join('')}</div><div class="aj-tgrid">${hucre.join('')}</div></div>
    <div class="aj-grup">${esc(ajGunBaslik(secD))} <span>${secLs.length + secOd.length}</span><button class="btn sm" data-gune-ekle="${sec}">${icon('plus')}Bu güne ekle</button></div>
    ${secOd.length ? `<div class="aj-liste" style="margin-bottom:8px">${secOd.map(odSatir).join('')}</div>` : ''}
    ${secLs.length ? `<div class="aj-liste">${secLs.map(({ x, d: z, sanal }) => (sanal ? `<div class="aj-sat sanal" data-id="${x.id}"><span class="aj-cb-bos">${icon('tekrar')}</span><div class="aj-govde" data-ac><div class="aj-t">${esc(ajBaslikYaz(x))}</div><div class="aj-alt"><span>${icon('saat')}${ajSaatYaz(z)}</span><span>${icon('tekrar')}${AJ_TEKRAR[x.tekrar]} · tekrar eden</span></div></div></div>` : ajSatir(x, { gunGoster: false }))).join('')}</div>` : (secOd.length ? '' : `<div class="aj-bos" style="padding:22px"><span>Bu gün için ${odemeli ? 'çek ya da ' : ''}hatırlatma yok.</span></div>`)}
    <p class="tiny" style="margin:8px 4px">${odemeli ? 'Yeşil tutarlar o gün vadesi gelen, tahsil edilecek çek / senetler. Tahsil kaydı ve diğer ödemeler için Ödemeler ekranını kullanın. ' : ''}Hatırlatmayı başka bir güne sürükleyerek tarihini değiştirebilirsiniz (saat aynı kalır). Silik görünenler tekrar eden hatırlatmaların sonraki tarihleri.</p>`;
}

// "Muhasebe notlari" gorunumu: cari / konu filtresi, carilere gore gruplu kartlar
function ajMuhasebeHtml(ui, tum) {
  const cariler = state.cariler || [], cAd = (id) => cariler.find((c) => c.id === id);
  const mc = ui.mcari ? cAd(ui.mcari) : null, mk = ui.mkonu || '';
  let ls = tum.filter((x) => (!mc || x.cari_id === mc.id) && (!mk || (mk === 'Carisiz' ? !x.cari_id : (x.etiketler || []).includes(mk))));
  ls.sort((a, b) => (b.sabit - a.sabit) || (ajSira(b) - ajSira(a)));
  const konuSay = (k) => tum.filter((x) => (!mc || x.cari_id === mc.id) && (x.etiketler || []).includes(k)).length;
  const caris = new Set(tum.filter((x) => x.cari_id).map((x) => x.cari_id));
  const acikHat = tum.filter((x) => x.hatirlat && !x.tamam).length, gec = tum.filter(ajGec).length;
  const grup = new Map(); ls.forEach((x) => { const k = x.cari_id || 0; if (!grup.has(k)) grup.set(k, []); grup.get(k).push(x); });
  const sirali = [...grup.entries()].sort((a, b) => (!a[0]) - (!b[0]) || (cAd(a[0])?.unvan || '').localeCompare(cAd(b[0])?.unvan || '', 'tr'));
  const bak = (c) => { const v = num(c?.bakiye); return Math.abs(v) < 0.005 ? 'Hesap kapalı' : `${v > 0 ? 'Borçlu' : 'Alacaklı'} ${fmtTL(Math.abs(v))}`; };
  return `<div class="aj-bas"><h2>Muhasebe notları</h2><button class="btn sm primary" data-myeni>${icon('plus')}Muhasebe notu</button></div>
    <p class="tiny" style="margin:-4px 4px 10px">Cariye bağlı notlar ile “Muhasebe” ya da bir muhasebe konusu etiketi taşıyan notlar burada toplanır. Not açıkken alttaki <b>kişi simgesiyle (Cariye bağla)</b> cari seçebilirsiniz; cari sayfasında da o carinin notları görünür.</p>
    <div class="kpis" style="margin-bottom:10px"><div class="kpi"><div class="l">Muhasebe notu</div><div class="v num">${tum.length}</div><div class="s">${caris.size} cariye bağlı</div></div>
      <div class="kpi ${gec ? 'red' : 'orange'}"><div class="l">Açık hatırlatıcı</div><div class="v num">${acikHat}</div><div class="s">${gec ? `${gec} tanesi gecikti` : 'geciken yok'}</div></div></div>
    <div class="card" style="padding:10px;display:flex;gap:8px;align-items:center;flex-wrap:wrap;margin-bottom:8px">
      <input class="input" id="aj-mcari" list="aj-mcl" placeholder="Cariye göre süz (cari adı yazın)" value="${esc(mc?.unvan || '')}" style="flex:1;min-width:200px">
      <datalist id="aj-mcl">${cariler.filter((c) => caris.has(c.id) || c.aktif !== false).map((c) => `<option value="${esc(c.unvan)}">`).join('')}</datalist>
      ${mc ? `<a class="btn sm" href="#/cari/${mc.id}">${icon('users')}Cariyi aç</a><button class="btn sm" data-mcari-temizle>${icon('x')}Tüm cariler</button>` : ''}</div>
    <div class="chips" style="margin-bottom:10px">${[['', 'Tümü'], ...AJ_MUH_KONU.map((k) => [k, k]), ['Carisiz', 'Cariye bağlı olmayan']].map(([k, t]) => { const n = k && k !== 'Carisiz' ? konuSay(k) : null; return `<button class="chip ${mk === k ? 'on' : ''}" data-mk="${esc(k)}">${esc(t)}${n ? ` · ${n}` : ''}</button>`; }).join('')}</div>
    ${!ls.length ? `<div class="aj-bos">${icon('cash')}<b>${mc || mk ? 'Bu süzgece uyan muhasebe notu yok' : 'Muhasebe notları burada görünür'}</b><span>“Muhasebe notu” düğmesiyle yeni not açın; isterseniz bir cariye bağlayın ve konu etiketi (Tahsilat, Fatura, Vergi…) verin.</span></div>`
      : sirali.map(([k, v]) => { const c = k ? cAd(k) : null; return `<div class="aj-grup">${c ? `<a href="#/cari/${c.id}" data-stop>${esc(c.unvan)}</a>` : k ? 'Silinmiş cari' : 'Cariye bağlı olmayan'} <span>${v.length}</span>${c ? `<span class="tiny" style="margin-left:auto;font-weight:600;color:${num(c.bakiye) > 0.005 ? 'var(--orange)' : 'var(--text-2)'}">${bak(c)}</span><button class="btn sm" data-myeni="${c.id}" title="Bu cariye not ekle">${icon('plus')}</button>` : ''}</div>
        <div class="aj-kartlar">${v.map((x) => ajKart(x)).join('')}</div>`; }).join('')}`;
}
function ajCiz() { if ($('#aj-icerik')) ajIcerikCiz(); else if ($('#cd-ajanda') || $('#h-ajanda')) render(); } // cari / ana sayfada degisiklikten sonra sayfayi tazele
function ajIcerikCiz() {
  const ui = state.ui.ajanda, q = (ui.ara || '').trim().toLocaleLowerCase('tr-TR');
  const tum = AJ || [];
  if (!AJ_GORUNUM[ui.g] || AJ_GORUNUM[ui.g].gizli) { if (['bugun', 'planli'].includes(ui.g)) ui.hmod = 'gun'; ui.g = ['bugun', 'planli', 'takvim', 'oncelikli', 'tamam'].includes(ui.g) ? 'hatirlatma' : 'notlar'; }
  // yan menu (Keep): Notlar, Hatirlaticilar, etiketler, Etiketleri duzenle, Arsiv, Cop kutusu
  const bugunN = tum.filter(AJ_GORUNUM.bugun.f).length, gecN = tum.filter((x) => ajAktif(x) && ajGec(x)).length;
  const etler = {}; tum.filter((x) => !x.silindi).forEach((x) => (x.etiketler || []).forEach((e) => { etler[e] = (etler[e] || 0) + 1; }));
  const yl = (k) => { const g = AJ_GORUNUM[k]; return `<button class="aj-yl ${ui.g === k && !ui.et && !q ? 'on' : ''}" data-g="${k}">${icon(g.i)}<span>${g.t}</span>${k === 'hatirlatma' && bugunN ? `<b class="${gecN ? 'kirmizi' : 'mavi'}" title="bugün / geciken">${bugunN}</b>` : ''}</button>`; };
  $('#aj-yan').innerHTML = yl('notlar') + yl('hatirlatma') + yl('takvim') + yl('muhasebe')
    + Object.keys(etler).sort((a, b) => a.localeCompare(b, 'tr')).map((e) => `<button class="aj-yl ${ui.et === e && !q ? 'on' : ''}" data-et="${esc(e)}">${icon('tag')}<span>${esc(e)}</span><b>${etler[e]}</b></button>`).join('')
    + `<button class="aj-yl" data-etd>${icon('edit')}<span>Etiketleri düzenle</span></button><div class="aj-yayr"></div>` + yl('arsiv') + yl('cop');
  const hat = ui.g === 'hatirlatma' && !q && !ui.et, hmod = ui.hmod || 'kart';
  let ls, baslik;
  if (q) { ls = tum.filter((x) => !x.silindi && `${x.baslik || ''} ${x.icerik || ''} ${(x.etiketler || []).join(' ')} ${(x.ekler || []).map((e) => e.ad).join(' ')}`.toLocaleLowerCase('tr-TR').includes(q)); baslik = `“${esc(ui.ara.trim())}” için ${ls.length} sonuç`; }
  else if (ui.et) { ls = tum.filter((x) => ajAktif(x) && (x.etiketler || []).includes(ui.et)); baslik = esc(ui.et); }
  else if (hat) { ls = tum.filter((x) => ajAktif(x) && x.hatirlat && (ui.tamamGoster || !x.tamam)); baslik = 'Hatırlatıcılar'; }
  else { ls = tum.filter(AJ_GORUNUM[ui.g].f); baslik = AJ_GORUNUM[ui.g].t; }
  const satir = !hat && ui.duzen === 'liste';
  if (ui.g === 'cop' && !q && !ui.et) ls.sort((a, b) => new Date(b.silindi) - new Date(a.silindi));
  else if (hat) ls.sort((a, b) => (a.tamam - b.tamam) || new Date(a.hatirlat) - new Date(b.hatirlat));
  else ls.sort((a, b) => (b.sabit - a.sabit) || (ajSira(b) - ajSira(a)));
  const ust = `<div class="aj-bas"><h2>${baslik}</h2>
    ${hat ? `<label class="check tiny" style="margin:0"><input type="checkbox" id="aj-tgos" ${ui.tamamGoster ? 'checked' : ''}> <span>Tamamlananları göster</span></label>
      <div class="aj-seg sm" id="aj-hmod">${[['kart', 'grid', 'Kartlar'], ['gun', 'list', 'Gün gün'], ['takvim', 'takvim', 'Takvim']].map(([k, i, t]) => `<button class="${hmod === k ? 'on' : ''}" data-hm="${k}" title="${t}">${icon(i)}<span class="aj-seg-t">${t}</span></button>`).join('')}</div>` : ''}
    ${ui.g === 'cop' && !q && !ui.et && ls.length ? '<button class="btn sm red" id="aj-copbos">Çöpü boşalt</button>' : ''}
    ${!hat ? `<div class="aj-seg sm" id="aj-duzen"><button class="${ui.duzen !== 'liste' ? 'on' : ''}" data-d="kart" title="Kart görünümü">${icon('grid')}</button><button class="${ui.duzen === 'liste' ? 'on' : ''}" data-d="liste" title="Liste görünümü">${icon('list')}</button></div>` : ''}</div>
    ${ui.g === 'cop' && !q && !ui.et ? '<p class="tiny" style="margin:-4px 4px 10px">Çöp kutusundaki notlar 30 gün sonra kalıcı olarak silinir.</p>' : ''}`;
  let govde = '';
  if (ui.g === 'takvim' && !q && !ui.et) { $('#aj-icerik').innerHTML = ajTakvimHtml(ui, true); ajRozet(); ui._sira = null; ajOdemeYukle(); return; }
  if (ui.g === 'muhasebe' && !q && !ui.et) { $('#aj-icerik').innerHTML = ajMuhasebeHtml(ui, ls); ajResimDoldur($('#aj-icerik')); ajRozet(); ui._sira = null; return; }
  if (hat && hmod === 'takvim') govde = ajTakvimHtml(ui);
  else if (!ls.length) {
    const bos = q ? ['search', 'Eşleşen not yok', ''] : ui.et ? ['tag', 'Bu etiketle not yok', ''] : { notlar: ['note', 'Eklediğiniz notlar burada görünür', 'Yukarıdaki “Not alın…” alanına tıklayın.'], hatirlatma: ['bell', 'Hatırlatıcı içeren notlar burada görünür', 'Bir notu açıp alttaki zil simgesinden tarih ve saat seçin.'], arsiv: ['archive', 'Arşivlenen notlar burada görünür', ''], cop: ['trash', 'Çöp kutusunda not yok', ''] }[ui.g];
    govde = `<div class="aj-bos">${icon(bos[0])}<b>${bos[1]}</b><span>${bos[2]}</span></div>`;
  } else if (hat && hmod === 'gun') {
    const gruplar = []; const gec = ls.filter(ajGec), kalan = ls.filter((x) => !ajGec(x) && !x.tamam), bitti = ls.filter((x) => x.tamam);
    if (gec.length) gruplar.push(['Geciken', gec, true]);
    const gm = new Map(); kalan.forEach((x) => { const k = ajGunBas(x.hatirlat).getTime(); if (!gm.has(k)) gm.set(k, []); gm.get(k).push(x); });
    [...gm.entries()].sort((a, b) => a[0] - b[0]).forEach(([k, v]) => gruplar.push([ajGunBaslik(new Date(k)), v, false]));
    if (bitti.length) gruplar.push(['Tamamlananlar', bitti, false]);
    govde = gruplar.map(([t, v, kirmizi]) => `<div class="aj-grup ${kirmizi ? 'kirmizi' : ''}">${esc(t)} <span>${v.length}</span>${kirmizi && v.length > 1 ? '<button class="btn sm" data-hepsini-ertele>Hepsini yarına ertele</button>' : ''}</div><div class="aj-liste">${v.map((x) => ajSatir(x, { gunGoster: kirmizi || x.tamam })).join('')}</div>`).join('');
  } else if (hat) govde = `<div class="aj-kartlar">${ls.map((x) => ajKart(x)).join('')}</div>`;
  else if (satir) {
    const sab = ls.filter((x) => x.sabit), dig = ls.filter((x) => !x.sabit), iki = sab.length && dig.length && ui.g !== 'cop';
    govde = iki ? `<div class="aj-grup">Sabitlenenler</div><div class="aj-liste">${sab.map((x) => ajSatir(x)).join('')}</div><div class="aj-grup">Diğerleri</div><div class="aj-liste">${dig.map((x) => ajSatir(x)).join('')}</div>` : `<div class="aj-liste">${ls.map((x) => ajSatir(x)).join('')}</div>`;
  } else {
    const sab = ls.filter((x) => x.sabit), dig = ls.filter((x) => !x.sabit), iki = sab.length && dig.length && ui.g !== 'cop';
    const surukle = !q && ui.g !== 'cop' && ajV2 && window.matchMedia('(hover: hover)').matches, kk = (x) => ajKart(x, { surukle });
    govde = (iki ? `<div class="aj-grup">Sabitlenenler</div><div class="aj-kartlar">${sab.map(kk).join('')}</div><div class="aj-grup">Diğerleri</div>` : '') + `<div class="aj-kartlar">${(iki ? dig : ls).map(kk).join('')}</div>`;
  }
  ui._sira = !hat && !satir ? ls.map((x) => x.id) : null; // kartlarin gorunen sirasi (yukari / asagi tasi)
  $('#aj-icerik').innerHTML = ust + govde;
  ajResimDoldur($('#aj-icerik'));
  ajRozet();
}

async function viewAjanda(sorgu) {
  const ui = state.ui.ajanda ||= { g: AJ_GORUNUM[yerelAl('aj_gorunum', '')] && !AJ_GORUNUM[yerelAl('aj_gorunum', '')].gizli ? yerelAl('aj_gorunum', '') : 'notlar', hmod: yerelAl('aj_hmod', 'kart'), ara: '', et: null, duzen: 'kart' };
  topbar('Notlar & Hatırlatmalar', { back: !wideScr() });
  try { await Promise.all([ajYukle(true), cache.cariler().catch(() => [])]); }
  catch (e) { if (/ajanda|42P01|does not exist|schema cache/i.test(e.message || '')) { $('#view').innerHTML = '<div class="card empty">Notlar & Hatırlatmalar için veritabanı kurulumu henüz yapılmadı (ajanda.sql). Kurulum yapılınca bu sayfa açılır.</div>'; return; } throw e; }
  $('#view').innerHTML = `
    <div class="aj">
      <aside class="aj-yan" id="aj-yan"></aside>
      <section class="aj-ana">
        <div class="aj-alin" id="aj-alin" tabindex="0" role="button"><span>Not alın…</span>
          <div class="aj-alin-ara"><button class="icon-btn" data-yeni="liste" title="Yeni liste">${icon('kutu')}</button><button class="icon-btn" data-yeni="cizim" title="Çizimli yeni not">${icon('kalem')}</button><button class="icon-btn" data-yeni="resim" title="Resimli yeni not">${icon('resim')}</button><button class="icon-btn" data-yeni="ses" title="Sesle not">${icon('mic')}</button></div></div>
        <input type="file" id="aj-resim" accept="image/*" multiple hidden>
        <div class="aj-ara">${icon('search')}<input id="aj-ara" type="search" placeholder="Notlarda ara" value="${esc(ui.ara)}"></div>
        <div id="aj-bld"></div>
        <div id="aj-icerik"></div>
      </section>
    </div>`;
  if (!AJ.length) ajV2 = await api.get('ajanda', 'select=ekler&limit=1').then(() => true, () => false);
  ajIcerikCiz();
  if (!ajV2) $('#aj-bld').insertAdjacentHTML('beforebegin', `<div class="aj-ipucu">${icon('alert')}<span>Biçimli metin, fotoğraf / dosya ekleme, çizim ve sıralama için veritabanı güncellemesi (<b>ajanda_v2.sql</b>) gerekli. Supabase SQL Editor’da bir kez çalıştırın.</span></div>`);
  // bu cihaz bildirim almiyorsa ipucu
  (async () => { try { if (!('serviceWorker' in navigator) || !('PushManager' in window)) return; const reg = await navigator.serviceWorker.ready; if (!(await reg.pushManager.getSubscription()) && $('#aj-bld')) $('#aj-bld').innerHTML = `<div class="aj-ipucu">${icon('bell')}<span>Bu cihaz hatırlatma bildirimi almıyor. <a href="#/ayarlar">Ayarlar → Bildirimler</a>’den açın; program kapalıyken de zamanında bildirim gelir.</span></div>`; } catch {} })();
  // Keep: "Not alin…" -> not penceresi (etiket / hatirlatici ekranindaysa onlar hazir gelir)
  const yeniOnay = () => ({ ...(ui.et ? { etiketler: [ui.et] } : {}), ...(ui.g === 'hatirlatma' && !ui.et ? { hatirlat: ajErteleSec().find(([t]) => t === 'Yarın sabah')[1].toISOString() } : {}) });
  $('#aj-alin').addEventListener('click', (e) => {
    const b = e.target.closest('[data-yeni]');
    if (!b) return ajDuzenle(null, { onay: yeniOnay() });
    if (b.dataset.yeni === 'resim') return $('#aj-resim').click();
    ajDuzenle(null, { onay: yeniOnay(), mod: b.dataset.yeni });
  });
  $('#aj-alin').addEventListener('keydown', (e) => { if (e.key === 'Enter' && e.target.id === 'aj-alin') ajDuzenle(null, { onay: yeniOnay() }); });
  $('#aj-resim').addEventListener('change', (e) => { const fs = [...e.target.files]; e.target.value = ''; if (fs.length) ajDuzenle(null, { onay: { ...yeniOnay(), dosyalar: fs } }); });
  // arama
  $('#aj-ara').addEventListener('input', (e) => { ui.ara = e.target.value; ajIcerikCiz(); });
  // yan menu
  $('#aj-yan').addEventListener('click', (e) => { if (e.target.closest('[data-etd]')) return ajEtiketDuzenle(); const b = e.target.closest('[data-g],[data-et]'); if (!b) return; if (b.dataset.g) { ui.g = b.dataset.g; ui.et = null; try { localStorage.setItem('aj_gorunum', ui.g); } catch { /* */ } } else ui.et = b.dataset.et; ui.ara = ''; $('#aj-ara').value = ''; ajIcerikCiz(); if (!wideScr()) $('#aj-icerik').scrollIntoView({ behavior: 'smooth', block: 'start' }); });
  // icerik olaylari
  $('#aj-icerik').addEventListener('click', async (e) => {
    try {
      if (e.target.closest('[data-stop]')) return;
      if (e.target.closest('#aj-copbos')) { if (!(await confirmBox('Çöp kutusu boşaltılsın mı?', 'Çöp kutusundaki tüm notlar kalıcı olarak silinir.', 'Boşalt', true))) return; const sl = AJ.filter((x) => x.silindi), ids = sl.map((x) => x.id); if (ids.length) { await api.del('ajanda', `id=in.(${ids.join(',')})`); ajDosyaSil(sl.flatMap((x) => (x.ekler || []).map((e) => e.yol))); } AJ = AJ.filter((x) => !x.silindi); ajIcerikCiz(); return; }
      const d2 = e.target.closest('[data-d]'); if (d2) { ui.duzen = d2.dataset.d; ajIcerikCiz(); return; }
      const hm = e.target.closest('[data-hm]'); if (hm) { ui.hmod = hm.dataset.hm; try { localStorage.setItem('aj_hmod', ui.hmod); } catch { /* */ } ajIcerikCiz(); return; }
      if (e.target.closest('#aj-tgos')) { ui.tamamGoster = e.target.checked; ajIcerikCiz(); return; }
      if (e.target.closest('[data-hepsini-ertele]')) { const ls = AJ.filter((x) => ajAktif(x) && ajGec(x)); for (const x of ls) { const d = new Date(x.hatirlat), y = new Date(); y.setDate(y.getDate() + 1); y.setHours(d.getHours(), d.getMinutes(), 0, 0); await ajGuncelle(x, { hatirlat: y.toISOString() }); } toast(`${ls.length} hatırlatma yarına ertelendi`, 'ok'); ajIcerikCiz(); return; }
      const et = e.target.closest('[data-et]'); if (et && !e.target.closest('.aj-yan')) { ui.et = et.dataset.et; ui.ara = ''; $('#aj-ara').value = ''; ajIcerikCiz(); return; }
      const ay = e.target.closest('[data-ay]'); if (ay) { const t = ui.ay ? new Date(ui.ay) : new Date(); t.setDate(1); if (+ay.dataset.ay) t.setMonth(t.getMonth() + +ay.dataset.ay); else { t.setTime(Date.now()); ui.secGun = null; } ui.ay = t.toISOString(); ajIcerikCiz(); return; }
      const ge = e.target.closest('[data-gune-ekle]'); if (ge) { const d = new Date(`${ge.dataset.guneEkle}T09:00:00`); ajDuzenle(null, { onay: { hatirlat: d.toISOString() } }); return; }
      const my = e.target.closest('[data-myeni]'); if (my) { const cid = +my.dataset.myeni || ui.mcari || null; ajDuzenle(null, { onay: { cari_id: cid, etiketler: ui.mkonu && ui.mkonu !== 'Carisiz' ? [ui.mkonu] : ['Muhasebe'] } }); return; }
      const odg = e.target.closest('[data-odg]'); if (odg) { const k = odg.dataset.odg, a = ui.odGoster || []; ui.odGoster = a.includes(k) ? a.filter((z) => z !== k) : [...a, k]; yerelYaz('aj_tk_goster', ui.odGoster.join(',') || '-'); ajIcerikCiz(); return; }
      const ods = e.target.closest('.aj-od-sat'); if (ods) { if (ods.dataset.odCari) go(`#/cari/${ods.dataset.odCari}`); else go('#/odemeler'); return; }
      const mk = e.target.closest('[data-mk]'); if (mk) { ui.mkonu = mk.dataset.mk; ajIcerikCiz(); return; }
      if (e.target.closest('[data-mcari-temizle]')) { ui.mcari = null; ajIcerikCiz(); return; }
      const tp = e.target.closest('.aj-tp[data-id]'); if (tp) { const x = AJ.find((y) => y.id === +tp.dataset.id); if (x) ajDuzenle(x); return; }
      const tg = e.target.closest('[data-gun]'); if (tg) { ui.secGun = tg.dataset.gun; ajIcerikCiz(); return; }
      const kart = e.target.closest('[data-id]'); if (!kart) return;
      const x = AJ.find((y) => y.id === +kart.dataset.id); if (!x) return;
      const b = e.target.closest('button');
      const li = e.target.closest('.aj-kart ul.aj-cl > li'); if (li && e.clientX - li.getBoundingClientRect().left < 28) { await ajKartKutu(x, li); return; }
      if (kart.classList.contains('sanal')) { ajDuzenle(x); return; }
      if (b?.matches('[data-tamam]')) { kart.classList.add('aj-cikis'); await ajTamamla(x); setTimeout(ajIcerikCiz, 180); return; }
      if (b?.matches('[data-ertele]')) return ajErtele(b, x);
      if (b?.matches('[data-diger]')) return ajDigerMenu(b, x);
      if (b?.matches('[data-renk]')) return ajRenkMenu(b, x);
      if (b?.matches('[data-hatirlat]')) return ajErtele(b, x);
      if (b?.matches('[data-sabit]')) { await ajGuncelle(x, { sabit: !x.sabit }); ajIcerikCiz(); return; }
      if (b?.matches('[data-arsiv]')) { await ajGuncelle(x, { arsiv: !x.arsiv }); if (x.arsiv) ajGeriAl('Arşivlendi', () => ajGuncelle(x, { arsiv: false })); ajIcerikCiz(); return; }
      if (b?.matches('[data-geriyukle]')) { await ajGuncelle(x, { silindi: null }); ajIcerikCiz(); return; }
      if (e.target.closest('[data-ac]') || e.target === kart) ajDuzenle(x);
    } catch (er) { fail(er); }
  });
  $('#aj-icerik').addEventListener('change', (e) => {
    if (e.target.id !== 'aj-mcari') return;
    const v = e.target.value.trim(), c = (state.cariler || []).find((y) => y.unvan === v);
    if (v && !c) return toast('Listeden bir cari seçin', 'err');
    ui.mcari = c?.id || null; ajIcerikCiz();
  });
  // surukle-birak: kartlarin sirasi; takvimde hatirlatmayi baska gune tasi
  let surId = null;
  $('#aj-icerik').addEventListener('dragstart', (e) => { const k = e.target.closest('[draggable="true"][data-id]'); if (!k) return; surId = +k.dataset.id; e.dataTransfer.effectAllowed = 'move'; e.dataTransfer.setData('text/plain', String(surId)); setTimeout(() => k.classList.add('aj-sur'), 0); });
  $('#aj-icerik').addEventListener('dragend', () => { surId = null; $$('.aj-sur, .aj-hedef').forEach((x) => x.classList.remove('aj-sur', 'aj-hedef')); });
  $('#aj-icerik').addEventListener('dragover', (e) => { if (!surId) return; const h = e.target.closest('.aj-kart[data-id], .aj-tg[data-gun]'); if (!h || +h.dataset.id === surId) return; e.preventDefault(); $$('.aj-hedef').forEach((x) => x !== h && x.classList.remove('aj-hedef')); h.classList.add('aj-hedef'); });
  $('#aj-icerik').addEventListener('drop', async (e) => {
    if (!surId) return; e.preventDefault(); const x = AJ.find((y) => y.id === surId); surId = null; if (!x) return;
    try {
      const g = e.target.closest('.aj-tg[data-gun]');
      if (g) { const eski = new Date(x.hatirlat), d = new Date(`${g.dataset.gun}T00:00:00`); d.setHours(eski.getHours(), eski.getMinutes(), 0, 0); if (d.getTime() !== eski.getTime()) { await ajGuncelle(x, { hatirlat: d.toISOString() }); toast(`Taşındı: ${ajZaman(d.toISOString())}`, 'ok'); } ui.secGun = g.dataset.gun; ajIcerikCiz(); return; }
      const h = e.target.closest('.aj-kart[data-id]'); if (!h || +h.dataset.id === x.id) return ajIcerikCiz();
      const hx = AJ.find((y) => y.id === +h.dataset.id), kap = [...h.parentElement.querySelectorAll('.aj-kart[data-id]')].filter((k) => +k.dataset.id !== x.id);
      const i = kap.indexOf(h), onceki = i > 0 ? AJ.find((y) => y.id === +kap[i - 1].dataset.id) : null;
      const yeniSira = onceki ? (ajSira(onceki) + ajSira(hx)) / 2 : ajSira(hx) + 1000;
      await ajGuncelle(x, { sira: yeniSira, ...(x.sabit !== hx.sabit ? { sabit: hx.sabit } : {}) }); ajIcerikCiz();
    } catch (er) { fail(er); ajIcerikCiz(); }
  });
  // klavye: N ya da / ile hizli ekleme
  const kisayol = (e) => { if (!$('#aj-alin')) return document.removeEventListener('keydown', kisayol); if (/INPUT|TEXTAREA|SELECT/.test(document.activeElement?.tagName) || document.activeElement?.isContentEditable || $('#modal-root .overlay') || $('.aj-kov') || $('.aj-cz')) return; if (/^[nNcC]$/.test(e.key) && !e.metaKey && !e.ctrlKey && !$('.aj-kov')) { e.preventDefault(); ajDuzenle(null, { onay: yeniOnay() }); } else if (e.key === '/') { e.preventDefault(); $('#aj-ara').focus(); } };
  document.addEventListener('keydown', kisayol);
  // bildirimden acildi: #/ajanda?id=5
  const id = +(new URLSearchParams(sorgu || '').get('id') || 0);
  if (id) { const x = AJ.find((y) => y.id === id); if (x) ajDuzenle(x); history.replaceState(null, '', '#/ajanda'); }
}

// Menu rozeti: bugun + geciken hatirlatma sayisi (1 dk onbellek)
let ajRozetZ = 0, ajRozetN = 0;
async function ajRozet(zorla) {
  try {
    if (AJ && (zorla || $('#aj-icerik'))) ajRozetN = AJ.filter(AJ_GORUNUM.bugun.f).length;
    else if (Date.now() - ajRozetZ > 60000) { ajRozetZ = Date.now(); const s = new Date(); s.setHours(23, 59, 59, 999); ajRozetN = (await api.get('ajanda', `select=id&tamam=is.false&arsiv=is.false&silindi=is.null&hatirlat=lte.${s.toISOString()}&limit=500`)).length; }
    $$('a[href="#/ajanda"], .quick [data-nav="#/ajanda"]').forEach((a) => { let r = a.querySelector('.aj-rozet'); if (!ajRozetN) return r?.remove(); if (!r) { r = document.createElement('span'); r.className = 'aj-rozet'; a.appendChild(r); } r.textContent = ajRozetN; });
  } catch { /* rozet onemsiz */ }
}
// Ana sayfa: bugunku / geciken hatirlatmalar
async function ajandaAnaSayfa() {
  const el = $('#h-ajanda'); if (!el) return;
  try {
    const s = new Date(); s.setHours(23, 59, 59, 999);
    const ls = await api.get('ajanda', `select=*&tamam=is.false&arsiv=is.false&silindi=is.null&hatirlat=lte.${s.toISOString()}&order=hatirlat.asc&limit=50`);
    if (!ls.length || !$('#h-ajanda')) return;
    const gec = ls.filter(ajGec).length;
    el.innerHTML = `<div class="section-title">Bugünkü hatırlatmalarım <span class="tiny" style="text-transform:none;letter-spacing:0;font-weight:500">· ${ls.length}${gec ? ` · <span style="color:var(--red)">${gec} geciken</span>` : ''}</span> <a href="#/ajanda">Tümü</a></div>
      <div class="aj-liste" id="h-aj-l">${ls.slice(0, 6).map((x) => ajSatir(x)).join('')}</div>`;
    el.addEventListener('click', async (e) => {
      const kart = e.target.closest('[data-id]'); if (!kart || e.target.closest('[data-stop]')) return;
      const x = ls.find((y) => y.id === +kart.dataset.id); if (!x) return;
      if (e.target.closest('[data-tamam]')) { try { if (!AJ) AJ = ls; await ajTamamla(x); kart.classList.add('aj-cikis'); setTimeout(() => kart.remove(), 200); } catch (er) { fail(er); } return; }
      if (e.target.closest('[data-ertele]')) return ajErtele(e.target.closest('button'), x);
      if (e.target.closest('[data-diger]')) { if (!AJ) await ajYukle(); return ajDigerMenu(e.target.closest('button'), AJ.find((y) => y.id === x.id) || x); }
      go(`#/ajanda?id=${x.id}`);
    });
  } catch { /* tablo yoksa sessiz gec */ }
}

/* ---------- Grafikler: istenen veriyi ay ay, istenen kirilima gore (musteri, platform, urun, gider kategorisi...) ---------- */
const RG_AY = ['Oca', 'Şub', 'Mar', 'Nis', 'May', 'Haz', 'Tem', 'Ağu', 'Eyl', 'Eki', 'Kas', 'Ara'];
const RG_AY_UZUN = ['Ocak', 'Şubat', 'Mart', 'Nisan', 'Mayıs', 'Haziran', 'Temmuz', 'Ağustos', 'Eylül', 'Ekim', 'Kasım', 'Aralık'];
const RG_YOK = { yok: 'Toplam (kırılım yok)' };
const RG_VERI = {
  satis: { t: 'Satışlar', d: 'Siparişler, iptaller hariç', olcu: { top: ['Tutar (KDV dahil)', 'tl'], ara: ['Tutar (KDV hariç)', 'tl'], adet: ['Sipariş sayısı', 'adet'] },
    kir: { ...RG_YOK, cari: 'Müşteri', kanal: 'Kanal / platform', fatura: 'Fatura tipi (R / GR)', tip: 'Cari tipi (toptan / perakende)', sehir: 'Şehir', gonderim: 'Gönderim şekli' } },
  urun: { t: 'Ürün satışları', d: 'Sipariş kalemleri, iptaller hariç', olcu: { adet: ['Adet', 'adet'], tutar: ['Tutar (KDV hariç)', 'tl'] },
    kir: { ...RG_YOK, urun: 'Ürün', kategori: 'Ürün kategorisi', cari: 'Müşteri', kanal: 'Kanal / platform' } },
  platform: { t: 'Platform siparişleri', d: 'Pazaryeri siparişleri, iptaller hariç', olcu: { brut: ['Brüt satış', 'tl'], net: ['Net (kesintiler sonrası)', 'tl'], komisyon: ['Komisyon', 'tl'], kargo: ['Kargo kesintisi', 'tl'], adet: ['Sipariş sayısı', 'adet'], iade: ['İade adedi', 'adet'] },
    kir: { ...RG_YOK, platform: 'Platform', sehir: 'Şehir' } },
  tahsilat: { t: 'Tahsilatlar', d: 'Carilerden alınan ödemeler', olcu: { tutar: ['Tutar', 'tl'], adet: ['İşlem sayısı', 'adet'] },
    kir: { ...RG_YOK, cari: 'Müşteri', sekil: 'Ödeme şekli', fatura: 'Hesap (R / GR)' } },
  odeme: { t: 'Ödemeler / giderler', d: 'Yapılmış ödemeler, ödeme tarihine göre', olcu: { tutar: ['Tutar (TL)', 'tl'], adet: ['Ödeme sayısı', 'adet'] },
    kir: { ...RG_YOK, kategori: 'Kategori', gider: 'Gider kategorisi', fabrika: 'Fabrika', cari: 'Cari' } },
  alis: { t: 'Mal alışları', d: 'Stok girişleri (alış), maliyetle', olcu: { tutar: ['Tutar (maliyet)', 'tl'], adet: ['Adet', 'adet'] },
    kir: { ...RG_YOK, urun: 'Ürün', kategori: 'Ürün kategorisi', tedarikci: 'Tedarikçi' } }
};
const RG_HAZIR = [
  ['Müşterilere göre aylık satış', { veri: 'satis', olcu: 'top', kir: 'cari', tur: 'yigin', mod: 'en', n: 8 }],
  ['Platformlara göre aylık satış', { veri: 'platform', olcu: 'brut', kir: 'platform', tur: 'cizgi', mod: 'en', n: 8 }],
  ['Kanallara göre satış', { veri: 'satis', olcu: 'top', kir: 'kanal', tur: 'yigin', mod: 'en', n: 8 }],
  ['En çok satan ürünler (adet)', { veri: 'urun', olcu: 'adet', kir: 'urun', tur: 'cizgi', mod: 'en', n: 5 }],
  ['Kategorilere göre satış', { veri: 'urun', olcu: 'tutar', kir: 'kategori', tur: 'yigin', mod: 'en', n: 8 }],
  ['Platform komisyonları', { veri: 'platform', olcu: 'komisyon', kir: 'platform', tur: 'yigin', mod: 'en', n: 8 }],
  ['Gider kategorileri', { veri: 'odeme', olcu: 'tutar', kir: 'kategori', tur: 'yigin', mod: 'en', n: 8 }],
  ['Tahsilatlar (ödeme şekli)', { veri: 'tahsilat', olcu: 'tutar', kir: 'sekil', tur: 'yigin', mod: 'en', n: 8 }],
  ['Toplam aylık satış', { veri: 'satis', olcu: 'top', kir: 'yok', tur: 'sutun' }]
];
const rgYerelTarih = (iso) => { const d = new Date(iso); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
const rgKanal = (s) => (s.platform ? s.platform : s.cari_tip === 'Perakende' ? 'Perakende (doğrudan)' : 'Toptan');
const rgBuyuk = (t) => String(t || '').trim().toLocaleUpperCase('tr-TR');
const RG_ON = {}; // oturum onbellegi: kaynak -> satirlar
// her kaynak: [{ t: 'YYYY-MM-DD', o: { olcu: deger }, k: { kirilim: [anahtar, ad] } }]
async function rgYukle(veri, zorla) {
  if (RG_ON[veri] && !zorla) return RG_ON[veri];
  const E = encodeURIComponent;
  const sipGetir = () => api.get('v_siparisler', `select=id,tarih,cari_id,cari_unvan,cari_tip,sevk_sehri,gonderim_sekli,fatura_tipi,ara_toplam,genel_toplam,platform&durum=neq.${E('İptal')}&limit=20000`);
  let r = [];
  if (veri === 'satis') {
    r = (await sipGetir()).map((s) => ({ t: s.tarih, o: { top: num(s.genel_toplam), ara: num(s.ara_toplam), adet: 1 },
      k: { cari: [s.cari_id, s.cari_unvan || '—'], kanal: [rgKanal(s), rgKanal(s)], fatura: [s.fatura_tipi, s.fatura_tipi === 'R' ? 'Faturalı (R)' : 'Faturasız (GR)'], tip: [s.cari_tip || '—', s.cari_tip || '—'], sehir: [rgBuyuk(s.sevk_sehri) || '—', rgBuyuk(s.sevk_sehri) || '—'], gonderim: [s.gonderim_sekli || '—', s.gonderim_sekli || '—'] } }));
  } else if (veri === 'urun') {
    const [sp, kal] = await Promise.all([sipGetir(), api.get('siparis_kalemleri', 'select=siparis_id,miktar,tutar,urun_id,urunler(kod,ad,kategori)&limit=50000')]);
    const S = new Map(sp.map((s) => [s.id, s]));
    r = kal.filter((k) => S.has(k.siparis_id)).map((k) => { const s = S.get(k.siparis_id), kat = k.urunler?.kategori || 'Kategorisiz';
      return { t: s.tarih, o: { adet: num(k.miktar), tutar: num(k.tutar) }, k: { urun: [k.urun_id, k.urunler?.ad || '?'], kategori: [kat, kat], cari: [s.cari_id, s.cari_unvan || '—'], kanal: [rgKanal(s), rgKanal(s)] } }; });
  } else if (veri === 'platform') {
    r = (await api.get('v_platform_siparisler', `select=tarih,platform,sehir,brut,net,komisyon,kargo_kesinti,iade_adet,durum&durum=neq.${E('İptal')}&limit=20000`)).map((p) => ({ t: rgYerelTarih(p.tarih),
      o: { brut: num(p.brut), net: num(p.net), komisyon: num(p.komisyon), kargo: num(p.kargo_kesinti), adet: 1, iade: num(p.iade_adet) }, k: { platform: [p.platform || '—', p.platform || '—'], sehir: [rgBuyuk(p.sehir) || '—', rgBuyuk(p.sehir) || '—'] } }));
  } else if (veri === 'tahsilat') {
    r = (await api.get('cari_hareketler', 'select=tarih,alacak,odeme_sekli,fatura_tipi,cari_id,cariler(unvan)&islem=eq.Tahsilat&limit=50000')).map((h) => ({ t: h.tarih, o: { tutar: num(h.alacak), adet: 1 },
      k: { cari: [h.cari_id, h.cariler?.unvan || '—'], sekil: [h.odeme_sekli || 'Belirtilmemiş', h.odeme_sekli || 'Belirtilmemiş'], fatura: [h.fatura_tipi || '—', h.fatura_tipi === 'GR' ? 'Faturasız (GR)' : 'Faturalı (R)'] } }));
  } else if (veri === 'odeme') {
    r = (await api.get('v_odeme_takvimi', `select=odeme_tarihi,kategori,gider_kategori,fabrika_ad,cari_id,cari_unvan,tutar,tutar_tl,para_birimi,odenen_kur&yon=eq.${E('Ödeme')}&odendi=is.true&limit=20000`)).filter((p) => p.odeme_tarihi).map((p) => {
      const tl = num(p.tutar_tl) || (p.para_birimi && p.para_birimi !== 'TRY' ? num(p.tutar) * num(p.odenen_kur || 0) : num(p.tutar));
      return { t: p.odeme_tarihi, o: { tutar: tl, adet: 1 }, k: { kategori: [p.kategori || 'Diğer', p.kategori || 'Diğer'], gider: [p.gider_kategori || p.kategori || 'Diğer', p.gider_kategori || p.kategori || 'Diğer'], fabrika: [p.fabrika_ad || '—', p.fabrika_ad || '—'], cari: [p.cari_id || '—', p.cari_unvan || '—'] } };
    });
  } else if (veri === 'alis') {
    r = (await api.get('stok_hareketleri', `select=tarih,miktar,birim_maliyet,tedarikci,urun_id,urunler(ad,kategori)&tur=eq.${E('Giriş')}&islem=eq.${E('Alış')}&limit=50000`)).map((s) => { const kat = s.urunler?.kategori || 'Kategorisiz', ted = s.tedarikci || 'Belirtilmemiş';
      return { t: s.tarih, o: { tutar: num(s.miktar) * num(s.birim_maliyet), adet: num(s.miktar) }, k: { urun: [s.urun_id, s.urunler?.ad || '?'], kategori: [kat, kat], tedarikci: [ted, ted] } }; });
  }
  return (RG_ON[veri] = r.filter((x) => x.t));
}
// donem -> [ilkAy, sonAy] (YYYY-MM)
function rgDonem(ui, satirlar) {
  const b = today().slice(0, 7), ayEkle = (ym, n) => { const [y, m] = ym.split('-').map(Number); const d = new Date(y, m - 1 + n, 1); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`; };
  const ilkVeri = satirlar.reduce((a, x) => (x.t < a ? x.t : a), '9999').slice(0, 7);
  if (ui.donem === '6') return [ayEkle(b, -5), b];
  if (ui.donem === '12') return [ayEkle(b, -11), b];
  if (ui.donem === 'yil') return [`${b.slice(0, 4)}-01`, b];
  if (ui.donem === 'gecen') { const y = +b.slice(0, 4) - 1; return [`${y}-01`, `${y}-12`]; }
  if (ui.donem === 'ozel' && ui.bas && ui.bit) return ui.bas <= ui.bit ? [ui.bas, ui.bit] : [ui.bit, ui.bas];
  return [ilkVeri === '9999' ? b : ilkVeri, b]; // tum
}
const rgAylar = (a, b) => { const r = []; let [y, m] = a.split('-').map(Number); const [y2, m2] = b.split('-').map(Number); while ((y < y2 || (y === y2 && m <= m2)) && r.length < 240) { r.push(`${y}-${String(m).padStart(2, '0')}`); m++; if (m > 12) { m = 1; y++; } } return r; };
const rgAyAd = (ym, uzun) => `${(uzun ? RG_AY_UZUN : RG_AY)[+ym.slice(5) - 1]} ${uzun ? ym.slice(0, 4) : ym.slice(2, 4)}`;
const rgDeger = (v, birim, kisa) => {
  if (birim === 'adet') return fmtN(Math.round(v * 100) / 100);
  if (!kisa) return fmtTL(v);
  const a = Math.abs(v);
  return a >= 1e6 ? `${fmtN(Math.round(v / 1e5) / 10)} mn ₺` : a >= 1e3 ? `${fmtN(Math.round(v / 100) / 10)} bin ₺` : `${fmtN(Math.round(v))} ₺`;
};
// renk her zaman varliga bagli (siralamaya degil): ilk gorulen bos yuvayi alir, sonra hep onu kullanir
function rgRenkAta(ui, anahtarlar) {
  const m = (ui.renk ||= {}), kullan = new Set();
  anahtarlar.forEach((k) => { if (m[k] != null && !kullan.has(m[k])) kullan.add(m[k]); else delete m[k]; });
  anahtarlar.forEach((k) => { if (m[k] != null) return; for (let i = 0; i < 8; i++) if (!kullan.has(i)) { m[k] = i; kullan.add(i); return; } m[k] = 0; });
  return (k) => (k === '__diger' ? 'var(--rg-diger)' : `var(--rg${(m[k] ?? 0) + 1})`);
}
const rgYuvarlakUst = (x, y, w, h, r) => { if (h <= 0 || w <= 0) return ''; r = Math.min(r, w / 2, h); return `M${x},${y + h}V${y + r}Q${x},${y} ${x + r},${y}H${x + w - r}Q${x + w},${y} ${x + w},${y + r}V${y + h}Z`; };
function rgOlcek(maks) {
  if (!(maks > 0)) return { maks: 1, adim: 0.25 };
  const ham = maks / 4, us = Math.pow(10, Math.floor(Math.log10(ham))), f = ham / us;
  const adim = (f <= 1 ? 1 : f <= 2 ? 2 : f <= 2.5 ? 2.5 : f <= 5 ? 5 : 10) * us;
  return { maks: Math.ceil(maks / adim) * adim, adim };
}
// SVG grafik (cizgi / yigilmis sutun / yan yana sutun); fare ya da dokunmayla ay ay degerler
function rgCiz(kap, aylar, seriler, tur, birim, renk) {
  const W = Math.max(300, kap.clientWidth), dar = W < 640, H = dar ? 260 : 340;
  const etiketli = tur === 'cizgi' && seriler.length <= 4 && seriler.length > 1 && !dar; // 4 ve daha az cizgide sag uca dogrudan etiket
  const yigin = tur === 'yigin' || (tur === 'sutun' && seriler.length === 1);
  const toplamlar = aylar.map((a) => seriler.reduce((t, s) => t + (s.ay[a] || 0), 0));
  const enBuyuk = yigin ? Math.max(0, ...toplamlar) : Math.max(0, ...seriler.flatMap((s) => aylar.map((a) => s.ay[a] || 0)));
  const { maks, adim } = rgOlcek(enBuyuk);
  const yEt = []; for (let v = 0; v <= maks + adim / 2; v += adim) yEt.push(v);
  const solG = Math.max(...yEt.map((v) => rgDeger(v, birim, true).length)) * 6.6 + 14;
  const M = { s: solG, u: 12, a: 30, sg: etiketli ? 118 : 14 };
  const pw = W - M.s - M.sg, ph = H - M.u - M.a, n = aylar.length, bw = pw / n;
  const X = (i) => M.s + bw * (i + 0.5), Y = (v) => M.u + ph - (v / maks) * ph;
  const her = Math.ceil(n / Math.floor(pw / (dar ? 44 : 56))) || 1;
  let g = `<g class="rg-izgara">${yEt.map((v) => `<line x1="${M.s}" x2="${W - M.sg}" y1="${Y(v)}" y2="${Y(v)}"/><text x="${M.s - 8}" y="${Y(v) + 4}" text-anchor="end">${esc(rgDeger(v, birim, true))}</text>`).join('')}</g>`;
  g += `<g class="rg-xet">${aylar.map((a, i) => (i % her === 0 || i === n - 1 ? `<text x="${X(i)}" y="${H - 9}" text-anchor="middle">${rgAyAd(a)}</text>` : '')).join('')}</g>`;
  if (tur === 'cizgi') {
    seriler.forEach((s) => {
      const pts = aylar.map((a, i) => [X(i), Y(s.ay[a] || 0)]);
      g += `<path class="rg-cizgi" d="${pts.map((p, i) => `${i ? 'L' : 'M'}${p[0].toFixed(1)},${p[1].toFixed(1)}`).join('')}" stroke="${renk(s.k)}"/>`;
      if (n <= 18) g += pts.map((p) => `<circle class="rg-nokta" cx="${p[0].toFixed(1)}" cy="${p[1].toFixed(1)}" r="2.5" fill="${renk(s.k)}"/>`).join('');
    });
    if (etiketli) { // sag uc etiketleri, cakismasin diye aralanir
      const et = seriler.map((s) => ({ s, y: Y(s.ay[aylar[n - 1]] || 0) })).sort((a, b) => a.y - b.y);
      for (let i = 1; i < et.length; i++) if (et[i].y - et[i - 1].y < 15) et[i].y = et[i - 1].y + 15;
      g += et.map(({ s, y }) => `<text class="rg-uc" x="${X(n - 1) + 8}" y="${y + 4}">${esc(s.ad.length > 16 ? s.ad.slice(0, 15) + '…' : s.ad)}</text>`).join('');
    }
  } else if (yigin) {
    const gen = Math.min(bw * 0.62, 56);
    aylar.forEach((a, i) => {
      let alt = 0; const dolu = seriler.filter((s) => (s.ay[a] || 0) > 0); const son = dolu[dolu.length - 1];
      dolu.forEach((s) => {
        const v = s.ay[a], y0 = Y(alt), y1 = Y(alt + v), h = y0 - y1 - (s === son ? 0 : 2); alt += v; // dilimler arasi 2px bosluk
        if (h <= 0.4) return;
        g += s === son ? `<path d="${rgYuvarlakUst(X(i) - gen / 2, y1, gen, h, 4)}" fill="${renk(s.k)}"/>` : `<rect x="${X(i) - gen / 2}" y="${y1 + 2}" width="${gen}" height="${h}" fill="${renk(s.k)}"/>`;
      });
    });
  } else { // yan yana sutun
    const grupG = Math.min(bw * 0.8, 26 * seriler.length + 8), k = seriler.length, sg = Math.max(2, (grupG - 2 * (k - 1)) / k);
    aylar.forEach((a, i) => seriler.forEach((s, j) => { const v = s.ay[a] || 0; if (v <= 0) return; const x = X(i) - grupG / 2 + j * (sg + 2); g += `<path d="${rgYuvarlakUst(x, Y(v), sg, Y(0) - Y(v), 4)}" fill="${renk(s.k)}"/>`; }));
  }
  g += `<line class="rg-taban" x1="${M.s}" x2="${W - M.sg}" y1="${Y(0)}" y2="${Y(0)}"/>`;
  g += `<line class="rg-imlec" id="rg-imlec" x1="0" x2="0" y1="${M.u}" y2="${M.u + ph}" visibility="hidden"/><g id="rg-vurgu"></g>`;
  g += aylar.map((a, i) => `<rect class="rg-alan" data-i="${i}" x="${M.s + bw * i}" y="${M.u}" width="${bw}" height="${ph}"/>`).join('');
  kap.innerHTML = `<svg class="rg-svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" role="img" aria-label="Aylık grafik">${g}</svg><div class="rg-ipucu" id="rg-ipucu" hidden></div>`;
  // ipucu
  const svg = $('svg', kap), ip = $('#rg-ipucu', kap), imlec = $('#rg-imlec', kap), vurgu = $('#rg-vurgu', kap);
  const goster = (i, cx, cy) => {
    const a = aylar[i], ls = seriler.map((s) => ({ s, v: s.ay[a] || 0 })).sort((x, y) => y.v - x.v);
    ip.innerHTML = `<b>${rgAyAd(a, true)}</b>${ls.slice(0, 12).map(({ s, v }) => `<div><i style="background:${renk(s.k)}"></i><span>${esc(s.ad)}</span><b>${esc(rgDeger(v, birim))}</b></div>`).join('')}${ls.length > 12 ? `<div class="tiny">+${ls.length - 12} daha</div>` : ''}${seriler.length > 1 ? `<div class="rg-ip-top"><span>Toplam</span><b>${esc(rgDeger(toplamlar[i], birim))}</b></div>` : ''}`;
    ip.hidden = false;
    const kr = kap.getBoundingClientRect(), iw = ip.offsetWidth, ih = ip.offsetHeight;
    let lx = cx - kr.left + 14; if (lx + iw > kr.width) lx = cx - kr.left - iw - 14; if (lx < 0) lx = Math.max(0, (kr.width - iw) / 2);
    ip.style.left = `${lx}px`; ip.style.top = `${Math.max(0, Math.min(cy - kr.top - ih / 2, H - ih))}px`;
    if (tur === 'cizgi') { imlec.setAttribute('x1', X(i)); imlec.setAttribute('x2', X(i)); imlec.setAttribute('visibility', 'visible'); vurgu.innerHTML = seriler.map((s) => `<circle class="rg-vurgu" cx="${X(i)}" cy="${Y(s.ay[a] || 0)}" r="4.5" fill="${renk(s.k)}"/>`).join(''); }
    $$('.rg-alan', svg).forEach((r) => r.classList.toggle('on', +r.dataset.i === i));
  };
  const gizle = () => { ip.hidden = true; imlec.setAttribute('visibility', 'hidden'); vurgu.innerHTML = ''; $$('.rg-alan.on', svg).forEach((r) => r.classList.remove('on')); };
  svg.addEventListener('pointermove', (e) => { const r = e.target.closest('.rg-alan'); if (r) goster(+r.dataset.i, e.clientX, e.clientY); });
  svg.addEventListener('pointerdown', (e) => { const r = e.target.closest('.rg-alan'); if (r) goster(+r.dataset.i, e.clientX, e.clientY); });
  svg.addEventListener('pointerleave', (e) => { if (e.pointerType === 'mouse') gizle(); });
}

async function raporGrafik(el) {
  let kayitli = {}; try { kayitli = JSON.parse(localStorage.getItem('rg_ayar') || '{}'); } catch { kayitli = {}; }
  const ui = state.ui.rgrafik ||= { veri: 'satis', olcu: 'top', kir: 'cari', tur: 'yigin', mod: 'en', n: 8, donem: 'tum', secili: [], gizli: [], ara: '', ...kayitli };
  const sakla = () => { try { const { ara, renk, ...k } = ui; localStorage.setItem('rg_ayar', JSON.stringify(k)); } catch { /* */ } };
  el.innerHTML = `<div class="card rg-ayar">
      <h2 style="margin-bottom:10px">Grafikler <span class="tiny" style="font-weight:500;text-transform:none;letter-spacing:0">· istediğiniz veriyi ay ay, istediğiniz kırılımla</span></h2>
      <div class="rg-hazir" id="rg-hazir">${RG_HAZIR.map(([t], i) => `<button class="chip" data-h="${i}">${esc(t)}</button>`).join('')}</div>
      <div class="rg-alanlar">
        <div class="field"><label>Veri</label><select class="input" id="rg-veri">${Object.entries(RG_VERI).map(([k, v]) => `<option value="${k}" ${ui.veri === k ? 'selected' : ''}>${v.t}</option>`).join('')}</select></div>
        <div class="field"><label>Ölçü</label><select class="input" id="rg-olcu"></select></div>
        <div class="field"><label>Kırılım</label><select class="input" id="rg-kir"></select></div>
        <div class="field"><label>Dönem</label><select class="input" id="rg-donem">${[['6', 'Son 6 ay'], ['12', 'Son 12 ay'], ['yil', 'Bu yıl'], ['gecen', 'Geçen yıl'], ['tum', 'Tümü'], ['ozel', 'Özel aralık']].map(([k, t]) => `<option value="${k}" ${ui.donem === k ? 'selected' : ''}>${t}</option>`).join('')}</select></div>
        <div class="field rg-ozel" id="rg-ozel" ${ui.donem === 'ozel' ? '' : 'hidden'}><label>Aylar</label><div style="display:flex;gap:6px"><input class="input" type="month" id="rg-bas" value="${ui.bas || ''}"><input class="input" type="month" id="rg-bit" value="${ui.bit || ''}"></div></div>
      </div>
      <div class="rg-alt">
        <div class="seg" id="rg-tur">${[['cizgi', 'Çizgi'], ['yigin', 'Yığılmış sütun'], ['sutun', 'Yan yana sütun']].map(([k, t]) => `<button type="button" data-v="${k}" class="${ui.tur === k ? 'on' : ''}">${t}</button>`).join('')}</div>
        <div class="seg" id="rg-mod"></div>
        <button class="btn sm" id="rg-sec">Seç…</button>
        <button class="btn sm" id="rg-csv" style="margin-left:auto">${icon('download')}Excel (CSV)</button>
      </div>
      <p class="tiny" id="rg-acik" style="margin:8px 0 0"></p>
    </div>
    <div id="rg-out"><div class="loading"><div class="spinner"></div></div></div>`;
  let satirlar = [], son = null;
  const secenekleriYaz = () => {
    const v = RG_VERI[ui.veri];
    if (!v.olcu[ui.olcu]) ui.olcu = Object.keys(v.olcu)[0];
    if (!v.kir[ui.kir]) ui.kir = Object.keys(v.kir)[1] || 'yok';
    $('#rg-olcu').innerHTML = Object.entries(v.olcu).map(([k, [t]]) => `<option value="${k}" ${ui.olcu === k ? 'selected' : ''}>${t}</option>`).join('');
    $('#rg-kir').innerHTML = Object.entries(v.kir).map(([k, t]) => `<option value="${k}" ${ui.kir === k ? 'selected' : ''}>${t}</option>`).join('');
    $('#rg-acik').textContent = `${v.t}: ${v.d}.`;
  };
  const ciz = () => {
    const v = RG_VERI[ui.veri], [olcuAd, birim] = v.olcu[ui.olcu], kirAd = v.kir[ui.kir];
    const [ilk, sonAy] = rgDonem(ui, satirlar), aylar = rgAylar(ilk, sonAy), ayS = new Set(aylar);
    // toplama
    const S = new Map();
    satirlar.forEach((x) => {
      const a = x.t.slice(0, 7); if (!ayS.has(a)) return;
      const [k, ad] = ui.kir === 'yok' ? ['toplam', 'Toplam'] : x.k[ui.kir] || ['—', '—'], val = x.o[ui.olcu] || 0;
      const key = String(k ?? '—'); const s = S.get(key) || { k: key, ad: String(ad ?? '—'), ay: {}, top: 0 };
      s.ay[a] = (s.ay[a] || 0) + val; s.top += val; S.set(key, s);
    });
    const tum = [...S.values()].filter((s) => Math.abs(s.top) > 1e-9).sort((a, b) => b.top - a.top);
    // gosterilecek seriler: en buyuk N (+ Diger) ya da secilenler
    let seriler;
    if (ui.kir === 'yok') seriler = tum;
    else if (ui.mod === 'sec' && ui.secili.length) seriler = ui.secili.map((k) => tum.find((s) => s.k === k) || S.get(k)).filter(Boolean).slice(0, 8);
    else {
      seriler = tum.slice(0, ui.n); const kalan = tum.slice(ui.n);
      if (kalan.length) { const d = { k: '__diger', ad: `Diğer (${kalan.length})`, ay: {}, top: 0 }; kalan.forEach((s) => { aylar.forEach((a) => { if (s.ay[a]) d.ay[a] = (d.ay[a] || 0) + s.ay[a]; }); d.top += s.top; }); seriler.push(d); }
    }
    const renk = rgRenkAta(ui, seriler.filter((s) => s.k !== '__diger').map((s) => s.k));
    const gorunen = seriler.filter((s) => !ui.gizli.includes(s.k));
    const genelTop = seriler.reduce((t, s) => t + s.top, 0), ayTop = aylar.map((a) => seriler.reduce((t, s) => t + (s.ay[a] || 0), 0));
    const enIyi = ayTop.reduce((b, x, i) => (x > ayTop[b] ? i : b), 0), sonD = ayTop[ayTop.length - 1], onceD = ayTop[ayTop.length - 2];
    const degisim = aylar.length > 1 && onceD ? ((sonD - onceD) / Math.abs(onceD)) * 100 : null;
    son = { aylar, seriler, birim, olcuAd, kirAd, v, ayTop, genelTop };
    $('#rg-mod').innerHTML = ui.kir === 'yok' ? '' : [[5, 'İlk 5'], [8, 'İlk 8']].map(([k, t]) => `<button type="button" data-n="${k}" class="${ui.mod !== 'sec' && ui.n === k ? 'on' : ''}">${t}</button>`).join('') + `<button type="button" data-n="sec" class="${ui.mod === 'sec' ? 'on' : ''}">Seçtiklerim${ui.secili.length ? ` (${ui.secili.length})` : ''}</button>`;
    $('#rg-sec').hidden = ui.kir === 'yok';
    if (!tum.length) { $('#rg-out').innerHTML = `<div class="card empty">${esc(rgAyAd(aylar[0], true))} – ${esc(rgAyAd(aylar[aylar.length - 1], true))} arasında bu veri için kayıt yok.</div>`; return; }
    $('#rg-out').innerHTML = `
      <div class="kpis">
        ${kpi(`Toplam · ${esc(olcuAd.toLocaleLowerCase('tr-TR'))}`, esc(rgDeger(genelTop, birim)), `${aylar.length} ay${ui.kir !== 'yok' && ui.mod !== 'sec' ? ` · ${tum.length} ${esc(kirAd.toLocaleLowerCase('tr-TR'))}` : ''}`)}
        ${kpi('Aylık ortalama', esc(rgDeger(genelTop / aylar.length, birim)), 'seçili dönemde', 'purple')}
        ${kpi('En yüksek ay', esc(rgAyAd(aylar[enIyi], true)), esc(rgDeger(ayTop[enIyi], birim)), 'green')}
        ${kpi(`${esc(rgAyAd(aylar[aylar.length - 1], true))}${aylar[aylar.length - 1] === today().slice(0, 7) ? ' (sürüyor)' : ''}`, esc(rgDeger(sonD, birim)), degisim == null ? 'önceki ay yok' : `önceki aya göre ${degisim >= 0 ? '▲' : '▼'} %${fmtN(Math.abs(Math.round(degisim)))}`, degisim == null ? '' : degisim >= 0 ? 'green' : 'orange')}
      </div>
      <div class="card rg-kart">
        <div class="rg-baslik"><b>${esc(v.t)} · ${esc(olcuAd)}</b>${ui.kir !== 'yok' ? ` <span class="tiny">· ${esc(kirAd)} bazında</span>` : ''}</div>
        ${seriler.length > 1 ? `<div class="rg-lejant" id="rg-lejant">${seriler.map((s) => `<button class="${ui.gizli.includes(s.k) ? 'kapali' : ''}" data-s="${esc(s.k)}" title="Göster / gizle"><i style="background:${renk(s.k)}"></i><span>${esc(s.ad)}</span><small>${esc(rgDeger(s.top, birim, true))}</small></button>`).join('')}</div>` : ''}
        <div class="rg-alan-kap" id="rg-grafik"></div>
        <p class="tiny" style="margin:6px 2px 0">Aylara dokunun ya da fareyle üzerine gelin: o ayın değerleri görünür. Açıklamadaki bir öğeye tıklayınca grafikte gizlenir / gösterilir.</p>
      </div>
      <div class="card rg-tablo-kap"><div class="table-wrap"><table class="tbl rg-tablo"><thead><tr><th>${esc(ui.kir === 'yok' ? olcuAd : kirAd)}</th>${aylar.map((a) => `<th class="r">${rgAyAd(a)}</th>`).join('')}<th class="r">Toplam</th></tr></thead>
        <tbody>${seriler.map((s) => `<tr><td class="w">${s.k !== '__diger' && seriler.length > 1 ? `<i class="rg-kare" style="background:${renk(s.k)}"></i>` : ''}${ui.kir === 'cari' && s.k !== '__diger' && /^\d+$/.test(s.k) ? `<a href="#/cari/${s.k}">${esc(s.ad)}</a>` : ui.kir === 'urun' && s.k !== '__diger' && /^\d+$/.test(s.k) ? `<a href="#/urun/${s.k}">${esc(s.ad)}</a>` : esc(s.ad)}</td>${aylar.map((a) => `<td class="r">${s.ay[a] ? esc(rgDeger(s.ay[a], birim)) : '<span class="tiny">–</span>'}</td>`).join('')}<td class="r"><b>${esc(rgDeger(s.top, birim))}</b></td></tr>`).join('')}</tbody>
        ${seriler.length > 1 ? `<tfoot><tr><td><b>Toplam</b></td>${ayTop.map((t) => `<td class="r"><b>${esc(rgDeger(t, birim))}</b></td>`).join('')}<td class="r"><b>${esc(rgDeger(genelTop, birim))}</b></td></tr></tfoot>` : ''}</table></div></div>`;
    const grafigiCiz = () => { const k = $('#rg-grafik'); if (k) rgCiz(k, aylar, gorunen.length ? gorunen : seriler, ui.tur, birim, renk); };
    grafigiCiz();
    $('#rg-lejant')?.addEventListener('click', (e) => { const b = e.target.closest('[data-s]'); if (!b) return; const k = b.dataset.s; ui.gizli = ui.gizli.includes(k) ? ui.gizli.filter((x) => x !== k) : [...ui.gizli, k]; if (ui.gizli.length >= seriler.length) ui.gizli = []; sakla(); ciz(); });
    son.yeniden = grafigiCiz;
  };
  const yukle = async () => {
    $('#rg-out').innerHTML = '<div class="loading"><div class="spinner"></div></div>';
    try { satirlar = await rgYukle(ui.veri); } catch (e) { $('#rg-out').innerHTML = `<div class="card empty">Veri alınamadı: ${esc(e.message)}</div>`; return; }
    ciz();
  };
  const degis = (yeniVeri) => { ui.gizli = []; if (yeniVeri) { ui.secili = []; } sakla(); if (yeniVeri) { secenekleriYaz(); yukle(); } else ciz(); };
  secenekleriYaz();
  $('#rg-veri').onchange = (e) => { ui.veri = e.target.value; degis(true); };
  $('#rg-olcu').onchange = (e) => { ui.olcu = e.target.value; degis(); };
  $('#rg-kir').onchange = (e) => { ui.kir = e.target.value; ui.secili = []; ui.mod = 'en'; degis(); };
  $('#rg-donem').onchange = (e) => { ui.donem = e.target.value; $('#rg-ozel').hidden = ui.donem !== 'ozel'; if (ui.donem === 'ozel' && !ui.bas) { const [a, b] = rgDonem({ donem: '12' }, satirlar); ui.bas = a; ui.bit = b; $('#rg-bas').value = a; $('#rg-bit').value = b; } degis(); };
  $('#rg-bas').onchange = (e) => { ui.bas = e.target.value; degis(); }; $('#rg-bit').onchange = (e) => { ui.bit = e.target.value; degis(); };
  $('#rg-tur').onclick = (e) => { const b = e.target.closest('[data-v]'); if (!b) return; ui.tur = b.dataset.v; $$('#rg-tur button').forEach((x) => x.classList.toggle('on', x === b)); sakla(); son?.yeniden?.(); };
  $('#rg-mod').onclick = (e) => { const b = e.target.closest('[data-n]'); if (!b) return; if (b.dataset.n === 'sec') { if (!ui.secili.length) return secPencere(); ui.mod = 'sec'; } else { ui.mod = 'en'; ui.n = +b.dataset.n; } degis(); };
  $('#rg-hazir').onclick = (e) => { const b = e.target.closest('[data-h]'); if (!b) return; const [, h] = RG_HAZIR[+b.dataset.h]; const yeniVeri = h.veri !== ui.veri; Object.assign(ui, h, { secili: [], gizli: [] }); $('#rg-veri').value = ui.veri; $$('#rg-tur button').forEach((x) => x.classList.toggle('on', x.dataset.v === ui.tur)); secenekleriYaz(); sakla(); if (yeniVeri) yukle(); else ciz(); };
  // secim penceresi: grafikte gosterilecek musteri / urun / platform...
  const secPencere = () => {
    const v = RG_VERI[ui.veri], [ilk, sonAy] = rgDonem(ui, satirlar), ayS = new Set(rgAylar(ilk, sonAy)), T = new Map();
    satirlar.forEach((x) => { if (!ayS.has(x.t.slice(0, 7))) return; const [k, ad] = x.k[ui.kir] || ['—', '—']; const key = String(k ?? '—'); const o = T.get(key) || { k: key, ad: String(ad ?? '—'), top: 0 }; o.top += x.o[ui.olcu] || 0; T.set(key, o); });
    const ls = [...T.values()].sort((a, b) => b.top - a.top); let sec = new Set(ui.secili);
    modal({
      title: `${v.kir[ui.kir]} seç (en fazla 8)`,
      body: `<input class="input" id="rs-ara" placeholder="Ara…" style="margin-bottom:8px"><div class="tiny" id="rs-say" style="margin-bottom:6px"></div><div class="rg-secls" id="rs-ls"></div>`,
      foot: '<button class="btn" id="rs-temiz">Temizle</button><button class="btn" data-close>Vazgeç</button><button class="btn primary" id="rs-ok">Grafikte göster</button>',
      onMount: (m) => {
        const yaz = () => { const q = norm($('#rs-ara', m.el).value); $('#rs-say', m.el).textContent = `${sec.size} / 8 seçili · dönem toplamına göre sıralı`; $('#rs-ls', m.el).innerHTML = ls.filter((o) => !q || norm(o.ad).includes(q)).slice(0, 400).map((o) => `<label class="check"><input type="checkbox" value="${esc(o.k)}" ${sec.has(o.k) ? 'checked' : ''} ${!sec.has(o.k) && sec.size >= 8 ? 'disabled' : ''}> <span>${esc(o.ad)}</span><small>${esc(rgDeger(o.top, v.olcu[ui.olcu][1], true))}</small></label>`).join('') || '<div class="empty">Sonuç yok</div>'; };
        yaz();
        $('#rs-ara', m.el).oninput = yaz;
        $('#rs-ls', m.el).onchange = (e) => { const k = e.target.value; e.target.checked ? sec.add(k) : sec.delete(k); yaz(); };
        $('#rs-temiz', m.el).onclick = () => { sec = new Set(); yaz(); };
        $('#rs-ok', m.el).onclick = () => { ui.secili = [...sec]; ui.mod = ui.secili.length ? 'sec' : 'en'; m.close(); degis(); };
        setTimeout(() => $('#rs-ara', m.el).focus(), 50);
      }
    });
  };
  $('#rg-sec').onclick = secPencere;
  // Excel'de acilan CSV (Turkce: noktali virgul, ondalik virgul)
  $('#rg-csv').onclick = () => {
    if (!son) return;
    const sayi = (x) => String(Math.round(x * 100) / 100).replace('.', ',');
    const satir = (a) => a.map((c) => `"${String(c).replace(/"/g, '""')}"`).join(';');
    const tek = son.kirAd === RG_YOK.yok;
    const ls = [satir([tek ? son.olcuAd : son.kirAd, ...son.aylar.map((a) => rgAyAd(a, true)), 'Toplam']), ...son.seriler.map((s) => satir([tek ? son.olcuAd : s.ad, ...son.aylar.map((a) => sayi(s.ay[a] || 0)), sayi(s.top)])), ...(tek ? [] : [satir(['Toplam', ...son.ayTop.map(sayi), sayi(son.genelTop)])])];
    const blob = new Blob(['﻿' + ls.join('\r\n')], { type: 'text/csv;charset=utf-8' });
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = `grafik-${son.v.t}-${son.olcuAd}-${today()}.csv`.replace(/[ğĞ]/g, 'g').replace(/[üÜ]/g, 'u').replace(/[şŞ]/g, 's').replace(/[öÖ]/g, 'o').replace(/[çÇ]/g, 'c').replace(/[ıİ]/g, 'i').replace(/[^\w.-]+/g, '_'); /* bazi tarayicilar Turkce karakterli dosya adini reddeder */ document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  };
  // ekran boyutu degisince grafigi yeniden ciz
  let zz = 0; const boyut = () => { if (!$('#rg-grafik')) return removeEventListener('resize', boyut); clearTimeout(zz); zz = setTimeout(() => son?.yeniden?.(), 150); };
  addEventListener('resize', boyut);
  yukle();
}

const APP_V = '3.14';
/* Tarayicinin (Safari) daha once yazilanlari oneren otomatik doldurma kutucugu cikmasin: giris/sifre alanlari haric
   tum metin alanlarinda kapatilir (odaklanmadan once, cunku tarayici oneriyi odakta acar) */
const otoDoldurmaKapat = (el) => {
  if (!(el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement) || el.hasAttribute('autocomplete')) return;
  if (['password', 'email', 'hidden', 'checkbox', 'radio', 'file'].includes(el.type) || el.closest('form[data-oto]')) return;
  el.setAttribute('autocomplete', 'off'); el.setAttribute('autocorrect', 'off');
};
['pointerdown', 'focusin'].forEach((ev) => document.addEventListener(ev, (e) => otoDoldurmaKapat(e.target), true));
new MutationObserver((ms) => ms.forEach((m) => m.addedNodes.forEach((n) => { if (n.nodeType !== 1) return; otoDoldurmaKapat(n); n.querySelectorAll?.('input,textarea').forEach(otoDoldurmaKapat); }))).observe(document.documentElement, { childList: true, subtree: true });
// elle yenileme: yeni surum varsa uygulamayi yeniler, yoksa verileri bastan ceker
async function yenile(btn) {
  btn?.classList.add('donuyor');
  try {
    try { const reg = await navigator.serviceWorker?.getRegistration(); await reg?.update(); } catch {}
    const r = await fetch('version.txt?t=' + Date.now(), { cache: 'no-store' }).catch(() => null);
    const v = r && r.ok ? (await r.text()).trim() : '';
    if (v && v !== APP_V) { try { sessionStorage.setItem('ssc_yenilendi', v); } catch {} location.reload(); return; }
    Object.assign(state, { urunler: null, cariler: null, ayarlar: null });
    await render();
    toast('Güncellendi', 'ok');
  } catch (e) { fail(e); } finally { btn?.classList.remove('donuyor'); }
}
async function surumKontrol() {
  try {
    const r = await fetch('version.txt?t=' + Date.now(), { cache: 'no-store' });
    if (!r.ok) return;
    const v = (await r.text()).trim();
    if (!v || v === APP_V) return;
    let son = null; try { son = sessionStorage.getItem('ssc_yenilendi'); } catch {}
    if (son === v) return;
    if ($('#modal-root').children.length) { toast('Yeni sürüm hazır; pencereyi kapatıp sayfayı yenileyin'); return; }
    try { sessionStorage.setItem('ssc_yenilendi', v); } catch {}
    location.reload();
  } catch {}
}
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') surumKontrol(); });
setInterval(surumKontrol, 5 * 60 * 1000);
setTimeout(surumKontrol, 3000);

Object.assign(window, { go, render, malAlisi, tahsilat, acilisBakiye, urunForm, cariForm, stokDuzelt, fabrikaForm });
api.load();
render();
if ('serviceWorker' in navigator && location.protocol === 'https:') {
  window.addEventListener('load', () => navigator.serviceWorker.register('sw.js').catch(() => {}));
}
