// Uygulama kabugunu onbellege alir: ikon ve dosyalar hizli acilir.
// Veriler (Supabase istekleri) asla onbellege alinmaz; her zaman canli gelir.
const CACHE = 'ssc-v207';
const SHELL = ['./', 'index.html', 'styles.css', 'app.js', 'config.js', 'ceviri-en.js', 'manifest.webmanifest', 'icons/icon-192-v4.png', 'icons/icon-512-v4.png', 'icons/apple-touch-icon-v4.png', 'icons/favicon-32-v4.png'];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(SHELL)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== self.location.origin) return; // veri istekleri dogrudan aga gider
  // Once ag (yeni surum hemen gelsin), ag yoksa onbellek
  e.respondWith(
    fetch(e.request).then((r) => { const copy = r.clone(); caches.open(CACHE).then((c) => c.put(e.request, copy)); return r; })
      .catch(() => caches.match(e.request).then((m) => m || caches.match('index.html')))
  );
});

// Anlik bildirimler (yeni platform siparisi, urun eslestirme, iade)
self.addEventListener('push', (e) => {
  let d = {}; try { d = e.data ? e.data.json() : {}; } catch { d = { metin: e.data && e.data.text() }; }
  const aj = d.veri && d.veri.ajanda; // hatirlatma: Tamamla / Ertele butonlari (iPhone butonlari gostermez; dokununca not acilir)
  e.waitUntil(self.registration.showNotification(d.baslik || 'Sipariş • Stok • Cari', {
    body: d.metin || '', icon: 'icons/icon-192-v4.png', badge: 'icons/favicon-32-v4.png', tag: d.etiket || undefined, renotify: !!d.etiket, data: { url: d.url || '#/', ajanda: aj || null },
    actions: aj ? [{ action: 'tamam', title: '✓ Tamamla' }, { action: 'ertele', title: '⏰ 10 dk ertele' }] : undefined,
    requireInteraction: !!aj
  }));
});
self.addEventListener('notificationclick', (e) => {
  e.notification.close();
  const aj = e.notification.data && e.notification.data.ajanda;
  if (aj && (e.action === 'tamam' || e.action === 'ertele')) {
    e.waitUntil(fetch(aj.url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ id: aj.id, token: aj.token, islem: e.action, dk: 10 }) })
      .then((r) => r.json().catch(() => ({})).then((j) => { if (!r.ok) throw new Error(j.hata || 'Hata'); return self.registration.showNotification(e.action === 'tamam' ? '✓ Tamamlandı' : '⏰ 10 dakika ertelendi', { body: e.notification.title.replace(/^(⏰|❗)\s*/, ''), icon: 'icons/icon-192-v4.png', badge: 'icons/favicon-32-v4.png', tag: 'ajanda-sonuc', silent: true }); }))
      .then(() => setTimeout(() => self.registration.getNotifications({ tag: 'ajanda-sonuc' }).then((ns) => ns.forEach((n) => n.close())), 4000))
      .catch(() => self.registration.showNotification('İşlem yapılamadı', { body: 'Notu açıp oradan deneyin.', icon: 'icons/icon-192-v4.png', data: { url: e.notification.data.url } })));
    return;
  }
  const hedef = new URL((e.notification.data && e.notification.data.url) || '#/', self.registration.scope).href;
  e.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((ws) => {
    for (const w of ws) { if (w.url.startsWith(self.registration.scope)) { w.navigate(hedef).catch(() => {}); return w.focus(); } }
    return self.clients.openWindow(hedef);
  }));
});
