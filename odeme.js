// Musteri odeme sayfasi: odeme.html#<token>. Giris gerektirmez; islemler cari-odeme edge function'inda dogrulanir.
(() => {
  const FN = `${window.APP_CONFIG.url}/functions/v1/cari-odeme`;
  const token = (location.hash || '').replace(/^#/, '').trim();
  const $ = (s) => document.querySelector(s);
  const $$ = (s) => Array.from(document.querySelectorAll(s));
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const nf = new Intl.NumberFormat('tr-TR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const tl = (n) => `${nf.format(n)} TL`;
  const tarihYaz = (t) => { const [y, m, d] = String(t).slice(0, 10).split('-'); return d ? `${d}.${m}.${y}` : String(t); };
  const sayi = (s) => {
    s = String(s || '').replace(/[^\d.,]/g, '');
    if (s.includes(',')) s = s.replace(/\./g, '').replace(',', '.');
    else if ((s.match(/\./g) || []).length > 1 || /\.\d{3}$/.test(s)) s = s.replace(/\./g, '');
    return Number(s);
  };
  const kilit = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><rect x="4" y="11" width="16" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/></svg>';
  const tik = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/><path d="M8.5 12l2.5 2.5 4.5-5"/></svg>';
  const uyari = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/><path d="M12 8v5M12 16h.01"/></svg>';
  const cagir = async (body) => {
    let r;
    try { r = await fetch(FN, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ t: token, ...body }) }); }
    catch { throw new Error('Bağlantı kurulamadı. İnternetinizi kontrol edip tekrar deneyin.'); }
    const j = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(j.hata || 'Bir hata oluştu, lütfen tekrar deneyin.');
    return j;
  };
  const hataGoster = (m) => { $('#icerik').innerHTML = `<div class="bos">${uyari}${esc(m)}</div>`; };
  const altBilgi = (firma, il = {}) => {
    const web = String(il.web || '').trim(), href = web ? (/^https?:\/\//i.test(web) ? web : `https://${web}`) : '';
    const parca = [
      web ? `<a href="${esc(href)}" target="_blank" rel="noopener">${esc(web.replace(/^https?:\/\//i, '').replace(/\/$/, ''))}</a>` : '',
      il.telefon ? `<a href="tel:${esc(String(il.telefon).replace(/[^\d+]/g, ''))}">${esc(il.telefon)}</a>` : '',
      il.eposta ? `<a href="mailto:${esc(il.eposta)}">${esc(il.eposta)}</a>` : ''
    ].filter(Boolean);
    $('#alt').innerHTML = `${firma ? `<b>${esc(firma)}</b>` : ''}${parca.length ? `<div class="il">${parca.join('')}</div>` : ''}<div style="margin-top:6px">Ödemeler PayTR Ödeme ve Elektronik Para Kuruluşu altyapısıyla alınır.</div>`;
  };

  window.MAKBUZ_SUNUCU = async (no, pdf) => (await cagir({ islem: 'makbuz_pdf', no, pdf })).url;
  const makbuzIndir = (m, firma, unvan) => { try { window.MAKBUZ.goster(m, firma, unvan); } catch (e) { window.HATA_BILDIR?.('makbuz/modul', e); alert('Makbuz açılamadı. Sayfayı yenileyip tekrar deneyin.'); } };
  const zamanYaz = (iso) => (window.MAKBUZ ? window.MAKBUZ.zamanYaz(iso) : String(iso || '').slice(0, 16).replace('T', ' '));
  const indirIkon = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 4v11M7 10l5 5 5-5M5 20h14"/></svg>';

  /* ---------- odeme sonrasi: PayTR'den donuste son denemenin durumu ---------- */
  const BEK = `ol_bek_${token}`;
  const bekOku = () => { try { const v = JSON.parse(localStorage.getItem(BEK) || 'null'); return v && Date.now() - v.ts < 3 * 3600e3 ? v : null; } catch { return null; } };
  const bekYaz = (v) => { try { v ? localStorage.setItem(BEK, JSON.stringify(v)) : localStorage.removeItem(BEK); } catch { /* */ } };
  window.addEventListener('pageshow', (e) => { if (e.persisted) location.reload(); }); // geri tusuyla donuldugunde durumu yenile
  const basariKart = (m) => `<div class="bolum basari"><div class="basari-ust">${tik}<div><b>Ödemeniz alındı</b><span>${tl(m.tutar)} cari hesabınıza işlendi · Makbuz No ${esc(m.no ?? '')}</span></div></div>
    <button class="mk-btn" data-mk="son">${indirIkon}Makbuzu indir (PDF)</button></div>`;
  const durumIzle = (bek, firma, unvan, yer) => {
    let n = 0;
    const bak = async () => {
      let r; try { r = await cagir({ islem: 'durum', cb: bek.cb }); } catch { r = null; }
      if (r?.durum === 'Ödendi') { bekYaz(null); yer.innerHTML = basariKart(r.makbuz); yer.querySelector('[data-mk]').onclick = (e) => makbuzIndir(r.makbuz, r.firma || firma, r.unvan || unvan, e.currentTarget); return; }
      if (r?.durum === 'Yok') { bekYaz(null); yer.innerHTML = ''; return; }
      if (++n < 25) { yer.innerHTML = `<div class="bolum kontrol"><span class="donen"></span>Ödemeniz kontrol ediliyor…</div>`; setTimeout(bak, 4000); }
      else yer.innerHTML = `<div class="bolum kontrol">${uyari}<span>Son ödemeniz henüz onaylanmadı. Ödemeyi tamamladıysanız birkaç dakika sonra bu sayfayı yenileyin; tamamlamadıysanız aşağıdan yeniden ödeyebilirsiniz.</span></div>`;
    };
    bak();
  };

  if (!/^[a-f0-9]{32,64}$/.test(token)) { hataGoster('Ödeme linki eksik veya hatalı. Linki size gönderen firmayla iletişime geçin.'); altBilgi(''); return; }

  cagir({ islem: 'bilgi' }).then((b) => {
    if (b.firma) {
      $('#firma').textContent = b.firma; document.title = `${b.firma} · Güvenli Ödeme`;
    }
    altBilgi(b.firma, b.iletisim);
    const borc = b.bakiye !== null && b.bakiye !== undefined ? Number(b.bakiye) : null;
    const bek = Number(b.bekleyen?.toplam) || 0;
    const musteri = b.komisyon === 'Müşteri' && b.secenek?.length;
    // Cariden: musteri yazdigi tutari oder; cari hesabina secilen secenegin hizmet bedeli dusulmus tutar islenir
    const cariden = b.komisyon === 'Cariden' && b.secenek?.length;
    const secli = musteri || cariden;
    $('#icerik').innerHTML = `
      <div id="sonuc"></div>
      <div class="bolum">
        <div class="etiket">Ödeme yapan cari hesap</div>
        <div class="unvan">${esc(b.unvan)}</div>
        ${borc !== null ? `<div class="bakiye"><span>${b.grup ? esc(b.grup) + ' hesabı · ' : ''}${borc > 0.005 ? 'Güncel borç bakiyeniz' : borc < -0.005 ? 'Alacak bakiyeniz' : 'Güncel bakiyeniz'}</span><b>${tl(Math.abs(borc))}</b></div>` : ''}
        ${bek > 0.005 ? `<div class="bakiye bekleyen"><span>Sevk bekleyen sipariş tutarı</span><b>${tl(bek)}</b></div>
          <div class="bek-liste">${b.bekleyen.siparisler.map((x) => `<div><span>${x.fis ? `Sipariş no ${esc(x.fis)}` : 'Sipariş'}${x.tarih ? ` · ${esc(tarihYaz(x.tarih))}` : ''}</span><span>${tl(x.tutar)}</span></div>`).join('')}</div>
          <div class="not" style="margin-top:8px">Bu siparişler henüz sevk edilmediği için bakiyenize eklenmedi. Ön ödeme yapabilirsiniz; ödemeniz cari hesabınıza işlenir.</div>` : ''}
        ${b.aciklama ? `<div class="not">${esc(b.aciklama)}</div>` : ''}
      </div>
      <div class="bolum">
        <label class="b" for="tutar">Ödemek istediğiniz tutar</label>
        <div class="tutar"><input id="tutar" inputmode="decimal" autocomplete="off" placeholder="0,00"><span>TL</span></div>
        ${(borc !== null && borc > 0.005) || bek > 0.005 ? `<div class="hizli">${borc !== null && borc > 0.005 ? `<button type="button" data-hz="${borc}">Bakiyenin tamamı · ${tl(borc)}</button>` : ''}${bek > 0.005 ? `<button type="button" data-hz="${bek}">Sevk bekleyen · ${tl(bek)}</button>` : ''}${bek > 0.005 && borc > 0.005 ? `<button type="button" data-hz="${Math.round((borc + bek) * 100) / 100}">Bakiye + sevk bekleyen · ${tl(borc + bek)}</button>` : ''}</div>` : ''}
      </div>
      ${secli ? `<div class="bolum"><label class="b">Ödeme seçeneği</label><div class="secenekler" id="sec"></div>
        <div class="bilgi" style="margin-top:10px">${tik}<span>${b.komisyonsuz > 0 ? `${b.komisyonsuz === 1 ? 'Tek çekimde' : `${b.komisyonsuz} taksite kadar`} ek ücret yoktur.${b.secenek.some((x) => x.oran > 0) ? ` ${b.komisyonsuz === 1 ? 'Taksitli ödemelerde' : 'Daha fazla taksitte'} ${cariden ? 'seçeneğin hizmet bedeli, cari hesabınıza işlenecek tutardan düşülür.' : 'seçeneğin hizmet bedeli tutara eklenir.'}` : ''}` : cariden ? 'Kartınızdan yazdığınız tutar çekilir; seçtiğiniz seçeneğin hizmet bedeli düşülerek kalan tutar cari hesabınıza işlenir.' : 'Seçtiğiniz seçeneğin hizmet bedeli tutara eklenir; cari hesabınıza yazdığınız tutar işlenir.'}${b.secenek.length > 1 ? ' Ödeme sayfasında da aynı taksit sayısını seçin.' : ''}</span></div></div>`
        : `<div class="bolum"><div class="bilgi">${tik}<span>${b.max_taksit > 1 ? `Kartınız uygunsa ödeme sayfasında <b>${b.max_taksit} taksite kadar vade farksız</b> ödeyebilirsiniz.` : 'Ödeme tek çekim olarak alınır, ek ücret yoktur.'}</span></div></div>`}
      <div class="bolum">
        <div class="ozet" id="ozet"></div>
        <button class="ode" id="ode">${kilit}<span id="ode-y">Güvenle öde</span></button>
        <div class="hata" id="hata" hidden></div>
        <div class="yonlen">Kart bilgilerinizi gireceğiniz PayTR güvenli ödeme sayfasına yönlendirileceksiniz. Ödeme sonrası makbuzunuzu bu sayfadan indirebilirsiniz.</div>
      </div>
      ${b.odemeler?.length ? `<div class="bolum"><div class="etiket" style="margin-bottom:8px">Bu linkle yaptığınız ödemeler</div><div class="gecmis">
        ${b.odemeler.map((m, i) => `<div class="gs"><div><b>${tl(m.tutar)}</b><small>${esc(zamanYaz(m.zaman))} · Makbuz No ${esc(m.no ?? '')}</small></div><button class="mk-btn kucuk" data-mk="${i}">${indirIkon}Makbuz</button></div>`).join('')}</div></div>` : ''}`;
    $$('.gecmis [data-mk]').forEach((x) => (x.onclick = (e) => makbuzIndir(b.odemeler[+x.dataset.mk], b.firma, b.unvan, e.currentTarget)));
    const bekOd = bekOku(); if (bekOd) durumIzle(bekOd, b.firma, b.unvan, $('#sonuc'));
    const inp = $('#tutar'), btn = $('#ode'), hata = $('#hata');
    let secili = secli ? b.secenek[0].taksit : null;
    const hesap = () => {
      const t = Math.round(sayi(inp.value) * 100) / 100;
      const s = secli ? b.secenek.find((x) => x.taksit === secili) : null;
      if (cariden) { const cari = s && t > 0 ? Math.floor(t * (1 - s.oran / 100) * 100) / 100 : t; return { t, s, odenecek: t, cari }; }
      const odenecek = s && t > 0 ? Math.ceil((t / (1 - s.oran / 100)) * 100) / 100 : t;
      return { t, s, odenecek, cari: t };
    };
    const ciz = () => {
      const { t, s, odenecek, cari } = hesap();
      if (secli) {
        $('#sec').innerHTML = b.secenek.map((x) => {
          const o = t > 0 ? (cariden ? t : Math.ceil((t / (1 - x.oran / 100)) * 100) / 100) : 0;
          return `<label class="secenek"><input type="radio" name="sec" value="${x.taksit}" ${x.taksit === secili ? 'checked' : ''}>
            <span class="a"><b>${x.taksit === 1 ? 'Tek çekim' : `${x.taksit} taksit`}</b><small>${t > 0 ? (x.taksit > 1 ? `${x.taksit} × ${tl(o / x.taksit)}` : 'Peşin') : (x.oran > 0 ? `Hizmet bedeli %${nf.format(x.oran)}` : 'Ek ücret yok')}</small></span>
            <span class="t">${t > 0 ? (cariden ? `<small style="display:block;font-weight:500">hesaba</small>${tl(Math.floor(t * (1 - x.oran / 100) * 100) / 100)}` : tl(o)) : ''}</span></label>`;
        }).join('');
      }
      const ok = isFinite(t) && t >= 1;
      $('#ozet').innerHTML = !ok ? '' : cariden ? `
        <div><span class="sil">Kartınızdan çekilecek</span><span>${tl(t)}</span></div>
        ${s && s.oran > 0 ? `<div><span class="sil">Hizmet bedeli %${nf.format(s.oran)} (${s.taksit === 1 ? 'tek çekim' : s.taksit + ' taksit'})</span><span>−${tl(t - cari)}</span></div>` : ''}
        <div class="top"><span>Cari hesabınıza işlenecek</span><span>${tl(cari)}</span></div>` : `
        <div><span class="sil">Cari hesabınıza işlenecek</span><span>${tl(t)}</span></div>
        ${s && s.oran > 0 ? `<div><span class="sil">Hizmet bedeli (${s.taksit === 1 ? 'tek çekim' : s.taksit + ' taksit'})</span><span>${tl(odenecek - t)}</span></div>` : ''}
        <div class="top"><span>Kartınızdan çekilecek</span><span>${tl(odenecek)}</span></div>`;
      $('#ode-y').textContent = ok ? `${tl(odenecek)} güvenle öde` : 'Güvenle öde';
    };
    $('#sec')?.addEventListener('change', (e) => { if (e.target.name === 'sec') { secili = +e.target.value; ciz(); } });
    inp.addEventListener('input', ciz);
    $$('[data-hz]').forEach((x) => x.addEventListener('click', () => { inp.value = nf.format(Number(x.dataset.hz)); ciz(); inp.focus(); }));
    inp.addEventListener('keydown', (e) => { if (e.key === 'Enter') btn.click(); });
    ciz();
    btn.addEventListener('click', async () => {
      hata.hidden = true;
      const { t } = hesap();
      if (!isFinite(t) || t < 1) { hata.textContent = 'Lütfen ödemek istediğiniz tutarı girin (en az 1 TL).'; hata.hidden = false; inp.focus(); return; }
      btn.disabled = true; $('#ode-y').textContent = 'Güvenli ödeme sayfası açılıyor…';
      try { const r = await cagir({ islem: 'ode', tutar: t, taksit: secili }); if (r.cb) bekYaz({ cb: r.cb, ts: Date.now() }); location.href = r.url; }
      catch (e) { hata.textContent = e.message; hata.hidden = false; btn.disabled = false; ciz(); }
    });
  }).catch((e) => {
    // link kapatilmis olsa da son odemenin makbuzu alinabilsin
    const bek = bekOku();
    if (bek) { $('#icerik').innerHTML = '<div id="sonuc"></div>'; altBilgi(''); durumIzle(bek, '', '', $('#sonuc')); return; }
    hataGoster(e.message); altBilgi('');
  });
})();
