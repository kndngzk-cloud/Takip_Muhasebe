// Kredi karti tahsilat makbuzu (PDF, tarayicida uretilir). Odeme sayfasi (odeme.js) ve bayi portali (bayi.js) ortak kullanir.
// window.MAKBUZ.indir(makbuz, firma, unvan, dugme) — makbuz: {no, zaman, tutar, toplam, taksit, kart, siparis}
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
    [['İşlem tarihi', zamanYaz(m.zaman)], ['Ödeme yöntemi', 'Kredi / banka kartı (PayTR)'], ['Kart', m.kart || ''], ['Taksit', Number(m.taksit) > 1 ? `${m.taksit} taksit` : 'Tek çekim'],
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
  const makbuzIndir = async (m, firma, unvan, btn) => {
    const eski = btn?.innerHTML; if (btn) { btn.disabled = true; btn.textContent = 'Hazırlanıyor…'; }
    try {
      const pdf = canvasPdf(await makbuzCanvas(m, firma, unvan)), ad = `Makbuz-${m.no || 'odeme'}.pdf`;
      const dosya = new File([pdf], ad, { type: 'application/pdf' });
      const mobil = /iPad|iPhone|iPod|Android/i.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
      if (mobil && navigator.canShare && navigator.canShare({ files: [dosya] })) { try { await navigator.share({ files: [dosya], title: ad }); return; } catch (e) { if (e.name === 'AbortError') return; } }
      const u = URL.createObjectURL(pdf), a = document.createElement('a'); a.href = u; a.download = ad; document.body.appendChild(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(u), 60000);
    } finally { if (btn) { btn.disabled = false; btn.innerHTML = eski; } }
  };
  window.MAKBUZ = { indir: makbuzIndir, zamanYaz };
})();
