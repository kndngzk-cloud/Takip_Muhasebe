// Kredi karti tahsilat makbuzu (PDF, tarayicida uretilir). Odeme sayfasi (odeme.js) ve bayi portali (bayi.js) ortak kullanir.
// window.MAKBUZ.goster(makbuz, firma, unvan) — makbuz: {no, zaman, tutar, toplam, taksit, kart, siparis} (indir = goster)
(() => {
  const nf = new Intl.NumberFormat('tr-TR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const tl = (n) => `${nf.format(n)} TL`;
  const yaziyla = (n) => {
    const B = ['', 'bir', 'iki', 'üç', 'dört', 'beş', 'altı', 'yedi', 'sekiz', 'dokuz'], O = ['', 'on', 'yirmi', 'otuz', 'kırk', 'elli', 'altmış', 'yetmiş', 'seksen', 'doksan'];
    const uc = (x) => { const y = Math.floor(x / 100), o = Math.floor((x % 100) / 10), b = x % 10; return (y ? (y > 1 ? B[y] : '') + 'yüz' : '') + O[o] + B[b]; };
    const yaz = (x) => { if (x === 0) return 'sıfır'; const K = ['', 'bin', 'milyon', 'milyar']; let s = '', i = 0; while (x > 0) { const g = x % 1000; if (g) s = (i === 1 && g === 1 ? '' : uc(g)) + K[i] + s; x = Math.floor(x / 1000); i++; } return s; };
    const tlk = Math.floor(Math.round(n * 100) / 100), kr = Math.round((n - tlk) * 100);
    return `${yaz(tlk)} Türk Lirası${kr ? ' ' + yaz(kr) + ' Kuruş' : ''}`;
  };
  const zamanYaz = (iso) => (iso ? new Date(iso).toLocaleString('tr-TR', { timeZone: 'Europe/Istanbul', day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' }) : '');
  let logo = null;
  const logoYukle = () => logo || (logo = new Promise((ok) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => ok(null); i.src = 'icons/lama.png'; }));
  const makbuzCanvas = async (m, firma, unvan) => {
    const W = 1240, pad = 80, H = 1754, cv = document.createElement('canvas'); cv.width = W; cv.height = H;
    const c = cv.getContext('2d'), F = (w, sz) => `${w} ${sz}px -apple-system, "Segoe UI", Roboto, Helvetica, Arial, sans-serif`;
    const kes = (t, w) => { t = String(t ?? ''); while (c.measureText(t).width > w && t.length > 3) t = t.slice(0, -2); return t; };
    c.fillStyle = '#fff'; c.fillRect(0, 0, W, H);
    c.fillStyle = '#0f1b33'; c.fillRect(0, 0, W, 170);
    const lg = await logoYukle(); let lx = pad;
    if (lg) { c.fillStyle = '#fff'; c.beginPath(); c.roundRect ? c.roundRect(pad, 35, 100, 100, 18) : c.rect(pad, 35, 100, 100); c.fill(); c.drawImage(lg, pad + 14, 49, 72, 72); lx = pad + 124; }
    c.textBaseline = 'middle'; c.fillStyle = '#fff'; c.font = F(800, 44); c.fillText(kes(firma || 'Firma', 560), lx, 70);
    c.font = F(500, 26); c.fillStyle = '#c9d2e6'; c.fillText('Kredi Kartı Tahsilat Makbuzu', lx, 120);
    c.textAlign = 'right'; c.fillStyle = '#fff'; c.font = F(800, 42); c.fillText(m.no ? `No ${m.no}` : '', W - pad, 70);
    c.font = F(600, 26); c.fillStyle = '#c9d2e6'; c.fillText(zamanYaz(m.zaman), W - pad, 120); c.textAlign = 'left';
    let y = 240;
    c.fillStyle = '#5b6578'; c.font = F(600, 24); c.fillText('ÖDEMEYİ YAPAN', pad, y);
    c.fillStyle = '#0f1b33'; c.font = F(800, 38); c.fillText(kes(unvan, W - 2 * pad), pad, y + 48);
    y = 400; c.fillStyle = '#f1f4f9'; c.fillRect(pad - 10, y - 55, W - 2 * pad + 20, 160);
    c.fillStyle = '#5b6578'; c.font = F(600, 24); c.fillText('CARİ HESABINIZA İŞLENEN TUTAR', pad + 10, y - 16);
    c.fillStyle = '#0b8a57'; c.font = F(800, 66); c.fillText(tl(m.tutar), pad + 10, y + 46);
    y = 590; c.fillStyle = '#5b6578'; c.font = F(500, 26); c.fillText(kes('Yalnız: ' + yaziyla(m.tutar), W - 2 * pad), pad, y);
    y = 670; c.fillStyle = '#0f1b33'; c.font = F(800, 26); c.fillText('İŞLEM BİLGİLERİ', pad, y); y += 22;
    c.strokeStyle = '#0f1b33'; c.lineWidth = 2; c.beginPath(); c.moveTo(pad, y); c.lineTo(W - pad, y); c.stroke(); y += 44;
    const fark = m.toplam - m.tutar > 0.005;
    [['İşlem tarihi', zamanYaz(m.zaman)], ['Ödeme yöntemi', 'Kredi / banka kartı (PayTR)'], ['Kart', m.kart || ''], ['Taksit', m.taksit === null || m.taksit === undefined || m.taksit === '' ? '' : Number(m.taksit) > 1 ? `${m.taksit} taksit` : 'Tek çekim'], // taksit henuz bilinmiyorsa (PayTR dokumu gelmeden) satir basilmaz
      ['Cari hesaba işlenen', tl(m.tutar)], ['Karttan çekilen', tl(m.toplam) + (fark ? `  (hizmet bedeli ${tl(m.toplam - m.tutar)} dahil)` : '')], ['PayTR sipariş no', m.siparis || ''], ['Makbuz no', m.no ? String(m.no) : '']]
      .filter(([, v]) => v).forEach(([k, v], i) => {
        if (i % 2 === 0) { c.fillStyle = '#f7f9fc'; c.fillRect(pad - 10, y - 26, W - 2 * pad + 20, 52); }
        c.fillStyle = '#5b6578'; c.font = F(600, 24); c.fillText(k, pad, y);
        c.fillStyle = '#0f1b33'; c.font = F(600, 26); c.fillText(kes(v, W - 2 * pad - 340), pad + 340, y); y += 52;
      });
    y += 30; c.fillStyle = '#7a8496'; c.font = F(500, 21);
    c.fillText(kes('Bu ödeme PayTR Ödeme ve Elektronik Para Kuruluşu aracılığıyla kart ile alınmış ve cari hesabınıza işlenmiştir.', W - 2 * pad), pad, y);
    c.fillText(kes('Bu belge bilgilendirme amaçlıdır, fatura yerine geçmez.', W - 2 * pad), pad, y + 34);
    const out = document.createElement('canvas'); out.width = W; out.height = Math.min(H, y + 110); out.getContext('2d').drawImage(cv, 0, 0); return out;
  };
  const canvasPdf = (cv, pw = 595.28) => {
    const jpg = atob(cv.toDataURL('image/jpeg', 0.92).split(',')[1]);
    pw = Math.round(pw * 100) / 100; const ph = Math.round(pw * cv.height / cv.width * 100) / 100;
    const icerik = `q ${pw} 0 0 ${ph} 0 0 cm /Im0 Do Q`;
    const obj = ['<< /Type /Catalog /Pages 2 0 R >>', '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
      `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${pw} ${ph}] /Resources << /XObject << /Im0 5 0 R >> >> /Contents 4 0 R >>`,
      `<< /Length ${icerik.length} >>\nstream\n${icerik}\nendstream`,
      `<< /Type /XObject /Subtype /Image /Width ${cv.width} /Height ${cv.height} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${jpg.length} >>\nstream\n${jpg}\nendstream`];
    let s = '%PDF-1.4\n%\xE2\xE3\xCF\xD3\n'; const off = [];
    obj.forEach((o, i) => { off.push(s.length); s += `${i + 1} 0 obj\n${o}\nendobj\n`; });
    const x = s.length;
    s += `xref\n0 ${obj.length + 1}\n0000000000 65535 f \n${off.map((o) => String(o).padStart(10, '0') + ' 00000 n \n').join('')}trailer\n<< /Size ${obj.length + 1} /Root 1 0 R >>\nstartxref\n${x}\n%%EOF`;
    const b = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) b[i] = s.charCodeAt(i) & 255;
    return new Blob([b], { type: 'application/pdf' });
  };
  // Makbuz penceresi: makbuz once ekranda hazirlanir (resim olarak gorunur), PDF dosyasi da onceden olusturulur.
  // iPhone Safari paylas/kaydet penceresini SADECE dokunustan hemen sonra acar; hazirlik (logo, cizim, PDF) uzun surerse
  // istegi sessizce reddeder. Bu yuzden "Paylaş / Kaydet" dugmesi hazir dosyayla, beklemeden calisir. Ayrica:
  //  - "PDF'i aç" gercek bir baglantidir (dokunulan sey baglantinin kendisi; her tarayicida acilir / indirilir)
  //  - resme basili tutarak Fotograflar'a kaydedilebilir
  //  - her hata pencerede yazilir (sessiz kalmaz) ve sunucuya bildirilir (window.HATA_BILDIR varsa)
  const E = (t, st = '', html = '') => { const d = document.createElement(t); if (st) d.style.cssText = st; if (html) d.innerHTML = html; return d; };
  const BTN = 'display:flex;align-items:center;justify-content:center;gap:8px;width:100%;padding:13px 14px;border-radius:12px;font:700 16px -apple-system,system-ui,sans-serif;text-decoration:none;cursor:pointer;border:1px solid #d5dbe6;background:#fff;color:#16213a;box-sizing:border-box';
  const bildir = (yer, e) => { try { window.HATA_BILDIR?.(`makbuz/${yer}`, e); } catch { /* */ } };
  function makbuzGoster(m, firma, unvan) {
    const ad = `Makbuz-${m.no || 'odeme'}.pdf`;
    const ov = E('div', 'position:fixed;inset:0;z-index:10000;background:rgba(10,15,30,.55);display:flex;align-items:flex-end;justify-content:center');
    const kutu = E('div', 'background:#fff;color:#16213a;width:100%;max-width:560px;max-height:94vh;overflow:auto;border-radius:18px 18px 0 0;padding:14px 16px calc(16px + env(safe-area-inset-bottom));box-sizing:border-box;font:15px -apple-system,system-ui,sans-serif');
    const bas = E('div', 'display:flex;align-items:center;gap:10px;margin-bottom:10px', `<b style="flex:1;font-size:18px">Makbuz${m.no ? ` No ${m.no}` : ''}</b>`);
    const kapat = E('button', 'border:0;background:#eef1f6;border-radius:10px;padding:8px 12px;font:600 15px -apple-system,system-ui,sans-serif;color:#16213a;cursor:pointer', 'Kapat');
    bas.appendChild(kapat);
    const govde = E('div', '', '<div style="padding:40px 0;text-align:center;color:#5b6578">Makbuz hazırlanıyor…</div>');
    kutu.append(bas, govde); ov.appendChild(kutu); document.body.appendChild(ov);
    let url = null;
    const kapa = () => { ov.remove(); if (url) setTimeout(() => URL.revokeObjectURL(url), 1000); };
    kapat.onclick = kapa; ov.addEventListener('click', (e) => { if (e.target === ov) kapa(); });
    (async () => {
      try {
        const cv = await makbuzCanvas(m, firma, unvan);
        const pdf = canvasPdf(cv), dosya = new File([pdf], ad, { type: 'application/pdf' });
        url = URL.createObjectURL(pdf);
        govde.innerHTML = '';
        const img = E('img', 'width:100%;display:block;border:1px solid #e3e7ef;border-radius:10px;margin-bottom:12px;-webkit-touch-callout:default');
        img.alt = 'Makbuz'; img.src = cv.toDataURL('image/png');
        const dugmeler = E('div', 'display:grid;gap:8px');
        // 1) gercek https baglanti (sayfa sunucuya kaydeder): her telefonda / uygulama ici tarayicida acilir
        if (window.MAKBUZ_SUNUCU && m.no) {
          const ind = E('a', BTN + ';background:#0f9d63;border-color:#0f9d63;color:#fff;opacity:.6;pointer-events:none', '⏳ PDF bağlantısı hazırlanıyor…');
          ind.target = '_blank'; ind.rel = 'noopener';
          dugmeler.appendChild(ind);
          (async () => {
            try {
              const buf = new Uint8Array(await pdf.arrayBuffer()); let s = '';
              for (let i = 0; i < buf.length; i += 0x8000) s += String.fromCharCode.apply(null, buf.subarray(i, i + 0x8000));
              const link = await window.MAKBUZ_SUNUCU(m.no, btoa(s));
              if (!link) throw new Error('bağlantı yok');
              ind.href = link; ind.style.opacity = '1'; ind.style.pointerEvents = 'auto'; ind.textContent = '⬇︎ PDF’i indir / aç';
            } catch (e) { bildir('sunucu', e); ind.remove(); }
          })();
        }
        const paylasVar = !!(navigator.canShare && (() => { try { return navigator.canShare({ files: [dosya] }); } catch { return false; } })());
        const msj = E('div', 'min-height:1em;margin-top:8px;font-size:13.5px;color:#d63a3a;font-weight:600');
        if (paylasVar) {
          const pb = E('button', BTN + (window.MAKBUZ_SUNUCU ? '' : ';background:#0f9d63;border-color:#0f9d63;color:#fff'), '⬆︎ Paylaş / Dosyalara kaydet');
          pb.onclick = () => {
            msj.textContent = '';
            // beklemeden (dokunusun icinde) cagrilir: dosya hazir
            navigator.share({ files: [dosya], title: ad }).catch((e) => {
              if (e && e.name === 'AbortError') return;
              bildir('paylas', e);
              msj.textContent = 'Paylaşım açılamadı. Aşağıdaki “PDF’i aç” ile açıp kaydedebilirsiniz.';
            });
          };
          dugmeler.appendChild(pb);
        }
        const ac = E('a', BTN + (paylasVar || window.MAKBUZ_SUNUCU ? '' : ';background:#0f9d63;border-color:#0f9d63;color:#fff'), '📄 PDF’i bu cihazda aç');
        ac.href = url; ac.target = '_blank'; ac.rel = 'noopener';
        if (!/iPad|iPhone|iPod/.test(navigator.userAgent)) ac.download = ad; // iPhone'da indirme yerine PDF goruntuleyicide acilir (oradan Paylas > Kaydet)
        dugmeler.appendChild(ac);
        govde.append(img, dugmeler, msj, E('p', 'margin:10px 2px 0;font-size:12.5px;color:#5b6578', 'Makbuz görseline basılı tutarak Fotoğraflar’a da kaydedebilirsiniz.'));
      } catch (e) {
        bildir('hazirla', e);
        govde.innerHTML = '<div style="padding:24px 4px;color:#d63a3a;font-weight:600">Makbuz hazırlanamadı. Sayfayı yenileyip tekrar deneyin; sorun sürerse firmamıza bildirin.</div>';
      }
    })();
  }
  // eski cagrilar icin (dugme parametresi artik kullanilmiyor)
  const makbuzIndir = (m, firma, unvan) => makbuzGoster(m, firma, unvan);
  window.MAKBUZ = { indir: makbuzIndir, goster: makbuzGoster, zamanYaz };
})();
