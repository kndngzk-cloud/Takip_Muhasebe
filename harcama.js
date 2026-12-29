// GİZEM EV PLANLAMA PROGRAMI: sadece harcama girilen ayri program (harcama.html). Kullanici adi + sifre ile girilir.
// Kasa, cari ya da baska veri gorulmez; tum islemler gider-gir edge function'indan gecer.
(() => {
  const FN = `${window.APP_CONFIG.url}/functions/v1/gider-gir`;
  const ANAHTAR = 'harcama_t';
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const nf = new Intl.NumberFormat('tr-TR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const tl = (n) => `${nf.format(n)} ₺`;
  const bugun = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Istanbul', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
  const fmtD = (d) => (d ? d.split('-').reverse().join('.') : '');
  const AY = ['Ocak', 'Şubat', 'Mart', 'Nisan', 'Mayıs', 'Haziran', 'Temmuz', 'Ağustos', 'Eylül', 'Ekim', 'Kasım', 'Aralık'];
  const sayi = (s) => { s = String(s || '').replace(/[^\d.,]/g, ''); if (s.includes(',')) s = s.replace(/\./g, '').replace(',', '.'); else if ((s.match(/\./g) || []).length > 1 || /\.\d{3}$/.test(s)) s = s.replace(/\./g, ''); return Number(s); };
  const IK = {
    plus: '<path d="M12 5v14M5 12h14"/>',
    list: '<path d="M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01"/>',
    cikis: '<path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/><path d="M16 17l5-5-5-5M21 12H9"/>',
    foto: '<path d="M4 8h3l2-3h6l2 3h3a1 1 0 0 1 1 1v10a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V9a1 1 0 0 1 1-1z"/><circle cx="12" cy="13.5" r="3.5"/>',
    ev: '<path d="M3 10.5 12 3l9 7.5V20a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z"/><path d="M9 12l2 2 4-4"/>'
  };
  const ik = (n) => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${IK[n]}</svg>`;
  // Oturum: localStorage + uzun omurlu cerez. iPhone / iPad zaman zaman localStorage'i bosaltabiliyor (19.12.2026: her acilista
  // kullanici adi isteniyordu); biri silinirse digerinden geri yuklenir. Tarayicidan kalici depolama da istenir.
  const cerezOku = () => { const m = document.cookie.match(new RegExp(`(?:^|; )${ANAHTAR}=([a-f0-9]{32})`)); return m ? m[1] : ''; };
  const cerezYaz = (t) => { try { document.cookie = t ? `${ANAHTAR}=${t}; Max-Age=34560000; Path=/; SameSite=Lax; Secure` : `${ANAHTAR}=; Max-Age=0; Path=/`; } catch { /* */ } };
  const tOku = () => {
    let t = ''; try { t = localStorage.getItem(ANAHTAR) || ''; } catch { /* */ }
    if (!t) { t = cerezOku(); if (t) try { localStorage.setItem(ANAHTAR, t); } catch { /* */ } }
    else if (!cerezOku()) cerezYaz(t);
    return t;
  };
  const tYaz = (t) => { try { t ? localStorage.setItem(ANAHTAR, t) : localStorage.removeItem(ANAHTAR); } catch { /* */ } cerezYaz(t); };
  try { navigator.storage?.persist?.(); } catch { /* */ }
  const cagir = async (body) => {
    let r;
    try { r = await fetch(FN, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }); }
    catch { throw new Error('Bağlantı kurulamadı. İnternetinizi kontrol edin.'); }
    const j = await r.json().catch(() => ({}));
    if (r.status === 404 || r.status === 410) { if (body.t) { tYaz(''); setTimeout(() => giris(j.hata), 0); } }
    if (!r.ok) throw new Error(j.hata || 'Bir hata oluştu, tekrar deneyin.');
    return j;
  };

  /* ---------- giris ---------- */
  function giris(mesaj = '') {
    document.title = 'GİZEM EV PLANLAMA PROGRAMI';
    $('#app').innerHTML = `<div class="hc-giris"><form class="card" id="g-f" action="#" method="post" autocomplete="on">
      <div class="hc-marka"><div class="hc-amblem"><img src="icons/gizem-192.png" alt=""></div><div><b>GİZEM EV PLANLAMA PROGRAMI</b><small>Kullanıcı adı ve şifrenizle girin</small></div></div>
      <div class="field"><label>Kullanıcı adı</label><input class="input" id="g-k" name="username" autocapitalize="off" autocorrect="off" autocomplete="username"></div>
      <div class="field"><label>Şifre</label><input class="input" id="g-s" name="password" type="password" autocomplete="current-password"></div>
      <button class="btn primary" id="g-ok" type="submit" style="width:100%;margin-top:4px">Giriş yap</button>
      <div class="hc-msj err" id="g-m">${esc(mesaj)}</div></form></div>`;
    const ok = async () => {
      const b = $('#g-ok'); b.disabled = true; b.textContent = 'Giriş yapılıyor…'; $('#g-m').textContent = '';
      try { const r = await cagir({ islem: 'giris', kullanici: $('#g-k').value, sifre: $('#g-s').value }); tYaz(r.t); ana(); }
      catch (e) { $('#g-m').textContent = e.message; b.disabled = false; b.textContent = 'Giriş yap'; }
    };
    $('#g-f').addEventListener('submit', (e) => { e.preventDefault(); ok(); });
  }

  /* ---------- ana ekran ---------- */
  let sekme = 'ihtiyac', bilgi = null, ay = bugun().slice(0, 7);
  async function ana() {
    const t = tOku(); if (!t) return giris();
    $('#app').innerHTML = `<div class="main"><header class="topbar"><div class="hc-ust" style="flex:1;min-width:0"><img src="icons/gizem-192.png" alt=""><h1 id="u-bas">Gizem Ev Planlama</h1></div><button class="tb-btn" id="u-cik">${ik('cikis')}Çıkış</button></header>
      <main class="view" id="view"><div class="loading"><div class="spinner"></div>Yükleniyor…</div></main></div>
      <nav class="bottomnav"><a data-s="ihtiyac">${ik('ev')}Ev İhtiyaçları</a><a data-s="ekle">${ik('plus')}Harcama Ekle</a><a data-s="liste">${ik('list')}Harcamalarım</a></nav>`;
    $('#u-cik').onclick = () => { if (confirm('Çıkış yapılsın mı?')) { tYaz(''); giris(); } };
    $$('.bottomnav a').forEach((a) => (a.onclick = () => { sekme = a.dataset.s; if (sekme === 'ihtiyac') ihtiyac = null; ciz(); }));
    try { bilgi = await cagir({ islem: 'bilgi', t }); } catch (e) { if (tOku()) $('#view').innerHTML = `<div class="card empty">${esc(e.message)}</div>`; return; }
    $('#u-bas').textContent = 'Gizem Ev Planlama';
    document.title = 'GİZEM EV PLANLAMA PROGRAMI';
    ciz();
  }
  const yenile = async () => { bilgi = await cagir({ islem: 'bilgi', t: tOku() }); };

  function ciz() {
    $$('.bottomnav a').forEach((a) => a.classList.toggle('active', a.dataset.s === sekme));
    if (sekme === 'ekle') return ekleCiz();
    if (sekme === 'ihtiyac') return ihtiyacCiz();
    listeCiz();
  }

  /* ---------- Ev ihtiyaclari: Yapılacaklar / Mutfak eksikleri / Ev eksikleri (ortak liste) ---------- */
  const LISTELER = [['Mutfak', 'Mutfak Eksikleri', 'Örn. Zeytinyağı, 2 kg un'], ['Yapılacak', 'Yapılacaklar', 'Örn. Kombi bakımı çağır'], ['Ev', 'Ev Eksikleri', 'Örn. Banyo paspası, ampul']];
  let ihtiyac = null, iSekme = 'Mutfak', ozel = [];
  const ihtiyacIslem = async (body) => { const r = await cagir({ ...body, t: tOku() }); ihtiyac = r.liste || []; ozel = r.listeler || []; };
  // Gorsel ekleme: telefonun kamerasi / galerisi (JPEG, PNG, HEIC, WEBP, GIF ...). Buyuk fotograflar cihazda kucultulur (en uzun kenar 1600 px).
  const GMAX = 15 * 1024 * 1024;
  async function gorselHazirla(f) {
    if (/gif|svg/i.test(f.type) || f.size < 400 * 1024) return f; // hareketli GIF / SVG ve kucuk dosyalar oldugu gibi
    try {
      const bmp = await createImageBitmap(f); const k = Math.min(1, 1600 / Math.max(bmp.width, bmp.height));
      const c = document.createElement('canvas'); c.width = Math.round(bmp.width * k); c.height = Math.round(bmp.height * k);
      c.getContext('2d').drawImage(bmp, 0, 0, c.width, c.height);
      const b = await new Promise((res) => c.toBlob(res, 'image/jpeg', 0.85));
      return b && b.size < f.size ? new File([b], (f.name || 'foto').replace(/\.\w+$/, '') + '.jpg', { type: 'image/jpeg' }) : f;
    } catch { return f; } // cozulemeyen bicim (or. bazi HEIC): orijinal yuklenir
  }
  const turBul = (f) => f.type || ({ heic: 'image/heic', heif: 'image/heif', webp: 'image/webp', png: 'image/png', gif: 'image/gif', avif: 'image/avif', bmp: 'image/bmp', tif: 'image/tiff', tiff: 'image/tiff', jpg: 'image/jpeg', jpeg: 'image/jpeg' })[(f.name || '').split('.').pop().toLowerCase()] || '';
  const b64 = (f) => new Promise((res, rej) => { const r = new FileReader(); r.onload = () => res(String(r.result).split(',')[1] || ''); r.onerror = () => rej(new Error('Görsel okunamadı.')); r.readAsDataURL(f); });
  async function gorselYukle(id, dosyalar) {
    for (const d of dosyalar) {
      const tur = turBul(d);
      if (!/^image\//.test(tur)) { alert(`${d.name || 'Dosya'}: sadece görsel eklenebilir.`); continue; }
      const f = await gorselHazirla(d);
      if (f.size > GMAX) { alert(`${d.name || 'Görsel'} çok büyük (en fazla 15 MB).`); continue; }
      await ihtiyacIslem({ islem: 'ihtiyac_gorsel_ekle', id, veri: await b64(f), tur: f.type || tur, ad: d.name || '' });
    }
  }
  const dosyaSec = () => new Promise((res) => {
    const i = document.createElement('input'); i.type = 'file'; i.accept = 'image/*,.heic,.heif'; i.multiple = true; i.style.display = 'none';
    i.onchange = () => { res([...(i.files || [])]); i.remove(); }; document.body.appendChild(i); i.click();
  });
  function gorselGoster(x, n) {
    const g = x.gorseller || []; if (!g.length) return;
    const kap = document.createElement('div');
    kap.style.cssText = 'position:fixed;inset:0;z-index:999;background:rgba(0,0,0,.88);display:flex;flex-direction:column;align-items:center;justify-content:center;padding:14px;gap:10px';
    const ciz2 = () => {
      const o = g[n];
      kap.innerHTML = `<div style="color:#fff;font-size:14px;text-align:center">${esc(x.metin)}${g.length > 1 ? ` · ${n + 1}/${g.length}` : ''}</div>
        <img src="${esc(o.url)}" alt="" style="max-width:100%;max-height:72vh;border-radius:10px;object-fit:contain;background:#222" onerror="this.replaceWith(Object.assign(document.createElement('div'),{textContent:'Bu görsel tarayıcıda önizlenemiyor; “Aç” ile indirebilirsiniz.',style:'color:#fff;padding:30px'}))">
        <div style="display:flex;gap:8px;flex-wrap:wrap;justify-content:center">
          ${g.length > 1 ? '<button class="btn" data-g="-1">‹ Önceki</button><button class="btn" data-g="1">Sonraki ›</button>' : ''}
          <a class="btn" href="${esc(o.url)}" target="_blank" rel="noopener">Aç</a>
          <button class="btn" data-gs style="color:var(--red)">Görseli sil</button>
          <button class="btn primary" data-gk>Kapat</button></div>`;
    };
    ciz2(); document.body.appendChild(kap);
    kap.onclick = async (e) => {
      if (e.target === kap || e.target.closest('[data-gk]')) return kap.remove();
      const y = e.target.closest('[data-g]'); if (y) { n = (n + +y.dataset.g + g.length) % g.length; return ciz2(); }
      if (e.target.closest('[data-gs]')) {
        if (!confirm('Bu görsel silinsin mi?')) return;
        try { await ihtiyacIslem({ islem: 'ihtiyac_gorsel_sil', id: x.id, yol: g[n].yol }); kap.remove(); ihtiyacCiz(); } catch (err) { alert(err.message); }
      }
    };
  }
  let bekleyen = []; // yeni maddeye eklenecek gorseller (Ekle'ye basinca yuklenir)
  async function ihtiyacCiz() {
    if (!ihtiyac) { $('#view').innerHTML = '<div class="loading"><div class="spinner"></div>Yükleniyor…</div>'; try { await ihtiyacIslem({ islem: 'ihtiyac_liste' }); } catch (e) { $('#view').innerHTML = `<div class="card empty">${esc(e.message)}</div>`; return; } }
    const TUM = [...LISTELER, ...ozel.map((a) => [a, a, 'Listeye ekle…'])];
    if (!TUM.some((x) => x[0] === iSekme)) iSekme = 'Mutfak';
    const [kod, baslik, ornek] = TUM.find((x) => x[0] === iSekme), ozelMi = ozel.includes(kod);
    const acik = ihtiyac.filter((x) => x.liste === kod && !x.tamam), biten = ihtiyac.filter((x) => x.liste === kod && x.tamam);
    const tarihK = (iso) => new Date(iso).toLocaleDateString('tr-TR', { day: '2-digit', month: '2-digit' });
    const satir = (x) => `<div class="row" style="cursor:default;gap:10px"><label style="display:flex;align-items:center;gap:12px;flex:1;min-width:0;cursor:pointer">
        <input type="checkbox" data-tm="${x.id}" ${x.tamam ? 'checked' : ''} style="width:22px;height:22px;flex:none;accent-color:var(--green)">
        <span class="main-col"><span class="t" style="display:block;${x.tamam ? 'text-decoration:line-through;color:var(--text-3)' : ''}">${esc(x.metin)}</span>
        <span class="st" style="display:block">${x.aciklama ? `${esc(x.aciklama)} · ` : ''}${esc(x.ekleyen || 'Yönetici')} · ${tarihK(x.olusturma)}${x.tamam && x.tamam_zamani ? ` · ✓ ${tarihK(x.tamam_zamani)}` : ''}</span></span></label>
        ${(x.gorseller || []).length ? `<span style="display:flex;gap:4px;flex:none">${x.gorseller.slice(0, 3).map((g, i) => `<img data-gg="${x.id}" data-gn="${i}" src="${esc(g.url)}" alt="" style="width:40px;height:40px;object-fit:cover;border-radius:8px;cursor:pointer;background:var(--surface-2,#eee)" onerror="this.removeAttribute('src');this.style.border='1px dashed var(--text-3)'">`).join('')}${x.gorseller.length > 3 ? `<button class="btn sm" data-gg="${x.id}" data-gn="3" style="min-width:0;padding:0 8px">+${x.gorseller.length - 3}</button>` : ''}</span>` : ''}
        <button class="btn sm" data-gek="${x.id}" title="Görsel ekle" style="min-width:0;padding:0 8px">${ik('foto')}</button>
        <button class="btn sm" data-isil="${x.id}" style="color:var(--red)">Sil</button></div>`;
    $('#view').innerHTML = `
      <div class="chips" id="i-tab" style="flex-wrap:wrap;overflow:visible">${TUM.map(([k, t]) => { const n = ihtiyac.filter((x) => x.liste === k && !x.tamam).length; return `<button class="chip ${k === iSekme ? 'on' : ''}" data-l="${esc(k)}">${esc(t)}${n ? ` · ${n}` : ''}</button>`; }).join('')}<button class="chip" id="i-yeni-l" style="border-style:dashed">+ Yeni liste</button></div>
      <div class="card" style="display:flex;gap:8px;align-items:center;padding:10px">
        <input class="input" id="i-yeni" placeholder="${esc(ornek)}" maxlength="200" style="flex:1;min-width:0">
        <button class="btn" id="i-foto" title="Görsel ekle" style="min-width:0;padding:0 10px">${ik('foto')}${bekleyen.length ? ` ${bekleyen.length}` : ''}</button>
        <button class="btn primary" id="i-ekle">Ekle</button></div>
      ${bekleyen.length ? `<div class="tiny" style="margin:-6px 4px 10px">${bekleyen.length} görsel seçildi, maddeyle birlikte eklenecek · <a href="#" id="i-foto-x">kaldır</a></div>` : ''}
      <div class="list">${acik.length ? acik.map(satir).join('') : `<div class="empty">${esc(baslik)} listesi boş.</div>`}</div>
      ${ozelMi ? `<div style="text-align:right;margin:-2px 2px 10px"><button class="btn sm" id="i-lsil" style="color:var(--red)">“${esc(kod)}” listesini sil</button></div>` : ''}
      ${biten.length ? `<div class="section-title">Tamamlananlar <span class="tiny" style="text-transform:none;letter-spacing:0;font-weight:500">· son 30 gün</span></div><div class="list">${biten.map(satir).join('')}</div>` : ''}`;
    $('#i-tab').onclick = (e) => { const b = e.target.closest('[data-l]'); if (!b) return; iSekme = b.dataset.l; ihtiyacCiz(); };
    $('#i-yeni-l').onclick = async (e) => {
      e.stopPropagation();
      const ad = (prompt('Yeni listenin adı (örn. Bahçe, Bebek, Tatil hazırlığı):') || '').trim().replace(/\s+/g, ' ');
      if (!ad) return;
      try { await ihtiyacIslem({ islem: 'ihtiyac_liste_ekle', ad }); iSekme = ozel.find((x) => x.toLocaleLowerCase('tr') === ad.slice(0, 40).toLocaleLowerCase('tr')) || iSekme; ihtiyacCiz(); setTimeout(() => $('#i-yeni')?.focus(), 50); } catch (err) { alert(err.message); }
    };
    if ($('#i-lsil')) $('#i-lsil').onclick = async () => {
      if (!confirm(`“${kod}” listesi ve içindeki tüm maddeler silinsin mi?`)) return;
      try { await ihtiyacIslem({ islem: 'ihtiyac_liste_sil', ad: kod }); iSekme = 'Mutfak'; ihtiyacCiz(); } catch (err) { alert(err.message); }
    };
    const ekle = async () => {
      const v = $('#i-yeni').value.trim(); if (!v) return $('#i-yeni').focus();
      $('#i-ekle').disabled = true;
      try {
        const r = await cagir({ islem: 'ihtiyac_ekle', liste: kod, metin: v, t: tOku() }); ihtiyac = r.liste || []; ozel = r.listeler || [];
        const fs = bekleyen; bekleyen = [];
        if (fs.length && r.yeni_id) { $('#i-ekle').textContent = 'Görsel yükleniyor…'; try { await gorselYukle(r.yeni_id, fs); } catch (e) { alert(e.message); } }
        ihtiyacCiz(); setTimeout(() => $('#i-yeni')?.focus(), 50);
      } catch (e) { alert(e.message); $('#i-ekle').disabled = false; }
    };
    $('#i-ekle').onclick = ekle;
    $('#i-foto').onclick = async () => { const v = $('#i-yeni').value; const fs = await dosyaSec(); if (!fs.length) return; bekleyen = [...bekleyen, ...fs].slice(0, 6); ihtiyacCiz(); $('#i-yeni').value = v; };
    if ($('#i-foto-x')) $('#i-foto-x').onclick = (e) => { e.preventDefault(); const v = $('#i-yeni').value; bekleyen = []; ihtiyacCiz(); $('#i-yeni').value = v; };
    $$('[data-gek]').forEach((b) => (b.onclick = async () => {
      const fs = await dosyaSec(); if (!fs.length) return;
      b.disabled = true; b.textContent = '…';
      try { await gorselYukle(+b.dataset.gek, fs); } catch (e) { alert(e.message); }
      ihtiyacCiz();
    }));
    $$('[data-gg]').forEach((m) => (m.onclick = (e) => { e.preventDefault(); e.stopPropagation(); const x = ihtiyac.find((y) => y.id === +m.dataset.gg); if (x) gorselGoster(x, +m.dataset.gn || 0); }));
    $('#i-yeni').addEventListener('keydown', (e) => { if (e.key === 'Enter') ekle(); });
    $$('[data-tm]').forEach((c) => (c.onchange = async () => { try { await ihtiyacIslem({ islem: 'ihtiyac_isaretle', id: +c.dataset.tm, tamam: c.checked }); ihtiyacCiz(); } catch (e) { alert(e.message); } }));
    $$('[data-isil]').forEach((b) => (b.onclick = async () => { if (!confirm('Silinsin mi?')) return; try { await ihtiyacIslem({ islem: 'ihtiyac_sil', id: +b.dataset.isil }); ihtiyacCiz(); } catch (e) { alert(e.message); } }));
  }

  function ekleCiz() {
    let kat = '', os = 'Nakit';
    const bugunT = bilgi.son.filter((x) => x.tarih === bugun()).reduce((a, x) => a + x.tutar, 0);
    $('#view').innerHTML = `
      <div class="card">
        <div class="field"><label>Tutar (₺)</label><input class="input hc-tutar" id="e-t" inputmode="decimal" placeholder="0,00" autocomplete="off"></div>
        <div class="field"><label>Kategori</label><div class="kats" id="e-k">${bilgi.kategoriler.map((k) => `<button type="button" data-k="${esc(k)}">${esc(k)}</button>`).join('')}</div></div>
        <div class="field"><label>Açıklama</label><input class="input" id="e-a" maxlength="200" placeholder="Örn. Migros market, elektrik faturası"></div>
        <div class="grid2">
          <div class="field"><label>Tarih</label><input class="input" type="date" id="e-d" value="${bugun()}" max="${bugun()}"></div>
          <div class="field"><label>Nasıl ödendi?</label><select class="input" id="e-o">${bilgi.odeme_sekilleri.map((o) => `<option>${esc(o)}</option>`).join('')}</select></div>
        </div>
        <label class="check" style="margin:2px 0 12px"><input type="checkbox" id="e-f"> <span>Faturası / fişi var</span></label>
        <button class="btn green" id="e-ok" style="width:100%;font-size:17px;padding:14px">Harcamayı kaydet</button>
        <div class="hc-msj" id="e-m"></div>
      </div>
      <p class="tiny" style="margin:0 4px">Bugün girdiğiniz: <b>${tl(bugunT)}</b>. Yanlış girişi 24 saat içinde “Harcamalarım”dan silebilirsiniz.</p>`;
    $('#e-k').onclick = (e) => { const b = e.target.closest('button'); if (!b) return; kat = b.dataset.k; $$('#e-k button').forEach((x) => x.classList.toggle('on', x === b)); };
    $('#e-o').onchange = (e) => { os = e.target.value; };
    $('#e-ok').onclick = async () => {
      const m = $('#e-m'), b = $('#e-ok'), tutar = Math.round(sayi($('#e-t').value) * 100) / 100;
      if (!(tutar > 0)) { m.className = 'hc-msj err'; m.textContent = 'Tutarı girin.'; $('#e-t').focus(); return; }
      if (!kat) { m.className = 'hc-msj err'; m.textContent = 'Kategori seçin.'; return; }
      b.disabled = true; b.textContent = 'Kaydediliyor…'; m.textContent = '';
      try {
        await cagir({ islem: 'ekle', t: tOku(), tutar, kategori: kat, aciklama: $('#e-a').value, tarih: $('#e-d').value, odeme_sekli: os, faturali: $('#e-f').checked });
        await yenile(); ekleCiz();
        const m2 = $('#e-m'); m2.className = 'hc-msj ok'; m2.textContent = `✓ ${tl(tutar)} · ${kat} kaydedildi`;
      } catch (e) { m.className = 'hc-msj err'; m.textContent = e.message; b.disabled = false; b.textContent = 'Harcamayı kaydet'; }
    };
  }

  function listeCiz() {
    const aylar = [...new Set([bugun().slice(0, 7), ...bilgi.son.map((x) => String(x.tarih).slice(0, 7))])].sort().reverse();
    if (!aylar.includes(ay)) ay = aylar[0];
    const k = bilgi.son.filter((x) => String(x.tarih).slice(0, 7) === ay);
    const top = k.reduce((a, x) => a + x.tutar, 0);
    const gun = {}; k.forEach((x) => (gun[x.tarih] ||= []).push(x));
    $('#view').innerHTML = `
      <div class="toolbar" style="margin-bottom:10px"><select class="input" id="l-ay" style="max-width:220px">${aylar.map((a) => `<option value="${a}" ${a === ay ? 'selected' : ''}>${AY[+a.slice(5) - 1]} ${a.slice(0, 4)}</option>`).join('')}</select></div>
      <div class="kpis"><div class="kpi orange"><div class="l">${AY[+ay.slice(5) - 1]} toplamı</div><div class="v num">${tl(top)}</div><div class="s">${k.length} harcama</div></div></div>
      ${Object.keys(gun).sort().reverse().map((d) => `<div class="section-title">${fmtD(d)} <span class="tiny" style="text-transform:none;letter-spacing:0;font-weight:500">· ${tl(gun[d].reduce((a, x) => a + x.tutar, 0))}</span></div>
        <div class="list">${gun[d].map((x) => `<div class="row" style="cursor:default"><div class="main-col"><div class="t">${esc(x.aciklama || x.kategori)} <span class="badge">${esc(x.kategori)}</span>${x.faturali ? ' <span class="badge b-blue">Faturalı</span>' : ''}</div><div class="st">${esc(x.odeme_sekli || '')}</div></div>
          <div class="end"><div class="amt">${tl(x.tutar)}</div>${x.silinebilir ? `<button class="btn sm red" data-sil="${x.id}">Sil</button>` : ''}</div></div>`).join('')}</div>`).join('') || '<div class="card empty">Bu ay girdiğiniz harcama yok.</div>'}`;
    $('#l-ay').onchange = (e) => { ay = e.target.value; listeCiz(); };
    $$('[data-sil]').forEach((b) => (b.onclick = async () => {
      if (!confirm('Bu harcama silinsin mi?')) return;
      b.disabled = true;
      try { await cagir({ islem: 'sil', t: tOku(), id: +b.dataset.sil }); await yenile(); listeCiz(); } catch (e) { alert(e.message); b.disabled = false; }
    }));
  }

  tOku() ? ana() : giris();
})();
