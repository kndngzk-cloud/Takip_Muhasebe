-- Musteri makbuz PDF'leri (bayi portali / odeme sayfasi). Gizli depo; sadece sunucu (b2b, cari-odeme fonksiyonlari) yazar,
-- musteriye 30 gunluk imzali baglanti verilir. Yol: <cari_id>/Makbuz-<no>.pdf (her acilista uzerine yazilir).
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('makbuzlar', 'makbuzlar', false, 3145728, array['application/pdf'])
on conflict (id) do nothing;
