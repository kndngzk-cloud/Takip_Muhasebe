// Musteri ekranlarinda (bayi portali, odeme sayfasi) olusan hatalari sunucuya bildirir (istemci_hatalari tablosu).
// Beklenmeyen hatalar (window.onerror, yakalanmamis promise) otomatik; bilinen islem hatalari window.HATA_BILDIR(kaynak, hata) ile.
// Ayni hata bir sayfa acilisinda bir kez gonderilir; en fazla 10 bildirim.
(() => {
  const FN = `${window.APP_CONFIG?.url || ''}/functions/v1/b2b`;
  const sayfa = /odeme/.test(location.pathname) ? 'odeme' : /bayi/.test(location.pathname) ? 'bayi' : location.pathname;
  const gonderilen = new Set(); let say = 0;
  window.HATA_BILDIR = (kaynak, e) => {
    try {
      const mesaj = String((e && (e.message || e.reason?.message)) || e || '').slice(0, 500);
      const anahtar = `${kaynak}|${mesaj}`;
      if (!FN || gonderilen.has(anahtar) || ++say > 10) return;
      gonderilen.add(anahtar);
      let t = null; try { t = localStorage.getItem('bayi_t'); } catch { /* */ }
      fetch(FN, { method: 'POST', keepalive: true, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({
        islem: 'hata', t, sayfa, kaynak: String(kaynak).slice(0, 100), mesaj, yigin: String(e?.stack || e?.reason?.stack || '').slice(0, 2000),
        adres: location.pathname + location.search }) }).catch(() => {});
    } catch { /* bildirim hatasi sayfayi bozmasin */ }
  };
  window.addEventListener('error', (ev) => { if (ev.message) window.HATA_BILDIR('window.onerror', ev.error || `${ev.message} @${ev.filename}:${ev.lineno}`); });
  window.addEventListener('unhandledrejection', (ev) => window.HATA_BILDIR('promise', ev.reason));
})();
