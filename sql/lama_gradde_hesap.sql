-- 09.12.2026: LAMA / GRADDE hesap gruplari (adim 1: alanlar, urun atamasi, bakiyeler)
-- Her carinin 4 bakiyesi olur: GRADDE-R, GRADDE-GR, LAMA-R, LAMA-GR. Fatura tek firmadan kesilir; ayrim sadece
-- urun gruplarini ayri hesapta gormek icindir. Grubu urun belirler (siparis kalemi), kayitta elle degistirilebilir.
-- Gecmis kayitlar oldugu gibi GRADDE sayilir. Pazaryeri siparisleri GRADDE'dir.

-- urun: hangi hesap grubuna yazilir
alter table public.urunler add column if not exists hesap_grubu text not null default 'GRADDE';
alter table public.urunler drop constraint if exists urunler_hesap_grubu_chk;
alter table public.urunler add constraint urunler_hesap_grubu_chk check (hesap_grubu in ('GRADDE','LAMA'));
-- LAMA: kesici takimlar (delici / panc, testereler)
update public.urunler set hesap_grubu = 'LAMA'
 where kategori in ('DELİCİ', '115-125 TESTERELER', '350-400 MAKİNE TESTERELERİ') and hesap_grubu <> 'LAMA';

-- siparis kalemi: urunden gelir, siparis icinde degistirilebilir
alter table public.siparis_kalemleri add column if not exists hesap_grubu text;
update public.siparis_kalemleri set hesap_grubu = 'GRADDE' where hesap_grubu is null;   -- gecmis: GRADDE
alter table public.siparis_kalemleri alter column hesap_grubu set not null;
alter table public.siparis_kalemleri drop constraint if exists siparis_kalemleri_hesap_grubu_chk;
alter table public.siparis_kalemleri add constraint siparis_kalemleri_hesap_grubu_chk check (hesap_grubu in ('GRADDE','LAMA'));

-- verilmezse urunun grubu yazilir (siparis_kaydet / siparis_guncelle / platform / b2b hic degismeden dogru grubu alir)
create or replace function public.tg_kalem_hesap_grubu() returns trigger
language plpgsql set search_path to '' as $$
begin
  if new.hesap_grubu is null then
    new.hesap_grubu := coalesce((select hesap_grubu from public.urunler where id = new.urun_id), 'GRADDE');
  end if;
  return new;
end $$;
drop trigger if exists kalem_hesap_grubu on public.siparis_kalemleri;
create trigger kalem_hesap_grubu before insert on public.siparis_kalemleri
  for each row execute function public.tg_kalem_hesap_grubu();

-- cari hareket: her hareket bir gruba yazilir (tahsilat, duzeltme, acilis... kayitta secilir / degistirilir)
alter table public.cari_hareketler add column if not exists hesap_grubu text not null default 'GRADDE';
alter table public.cari_hareketler drop constraint if exists cari_hareketler_hesap_grubu_chk;
alter table public.cari_hareketler add constraint cari_hareketler_hesap_grubu_chk check (hesap_grubu in ('GRADDE','LAMA'));

-- cek / senet girisi cariye tahsilat olarak islenir: hangi gruba (bos = GRADDE)
alter table public.nakit_girisleri add column if not exists hesap_grubu text;
alter table public.nakit_girisleri drop constraint if exists nakit_girisleri_hesap_grubu_chk;
alter table public.nakit_girisleri add constraint nakit_girisleri_hesap_grubu_chk check (hesap_grubu is null or hesap_grubu in ('GRADDE','LAMA'));

-- v_cariler: sona grup bakiyeleri eklendi (eski kolonlar aynen)
create or replace view public.v_cariler with (security_invoker = on) as
 SELECT c.id, c.kod, c.unvan, c.tip, c.yetkili, c.telefon, c.eposta, c.sehir, c.adres, c.vergi_no, c.aktif, c.notlar, c.olusturma,
    COALESCE(h.borc_r, 0::numeric) - COALESCE(h.alacak_r, 0::numeric) AS bakiye_r,
    COALESCE(h.borc_gr, 0::numeric) - COALESCE(h.alacak_gr, 0::numeric) AS bakiye_gr,
    COALESCE(h.borc, 0::numeric) AS toplam_borc,
    COALESCE(h.alacak, 0::numeric) AS toplam_odeme,
    COALESCE(h.borc, 0::numeric) - COALESCE(h.alacak, 0::numeric) AS bakiye,
    h.son_hareket,
        CASE
            WHEN (COALESCE(h.borc, 0::numeric) - COALESCE(h.alacak, 0::numeric)) > 0.005 THEN 'Borçlu'::text
            WHEN (COALESCE(h.borc, 0::numeric) - COALESCE(h.alacak, 0::numeric)) < '-0.005'::numeric THEN 'Alacaklı'::text
            ELSE 'Kapalı'::text
        END AS durum,
    COALESCE(h.bek_borc, 0::numeric) - COALESCE(h.bek_alacak, 0::numeric) AS sevk_bekleyen,
    COALESCE(h.bek_sayi, 0::bigint) AS sevk_bekleyen_sayi,
    c.risk_limiti,
    COALESCE(h.borc, 0::numeric) - COALESCE(h.alacak, 0::numeric) + (COALESCE(h.bek_borc, 0::numeric) - COALESCE(h.bek_alacak, 0::numeric)) AS risk_toplam,
    COALESCE(h.ith_tahsil, 0::numeric) AS ithalat_tahsil,
    COALESCE(ik.kalan, 0::numeric) AS ithalat_kalan,
    COALESCE(ik.sayi, 0::bigint) AS ithalat_kalan_sayi,
    c.aranacak_tarih, c.aranacak_not, c.vergi_dairesi, c.ilce,
    COALESCE(h.gr_gradde, 0::numeric) AS bakiye_gradde,
    COALESCE(h.gr_lama, 0::numeric) AS bakiye_lama,
    COALESCE(h.gr_gradde_r, 0::numeric) AS bakiye_gradde_r,
    COALESCE(h.gr_gradde_gr, 0::numeric) AS bakiye_gradde_gr,
    COALESCE(h.gr_lama_r, 0::numeric) AS bakiye_lama_r,
    COALESCE(h.gr_lama_gr, 0::numeric) AS bakiye_lama_gr
   FROM cariler c
     LEFT JOIN ( SELECT x.cari_id,
            sum(x.borc) FILTER (WHERE NOT x.bek) AS borc,
            sum(x.alacak) FILTER (WHERE NOT x.bek) AS alacak,
            sum(x.borc) FILTER (WHERE NOT x.bek AND x.fatura_tipi = 'R'::text) AS borc_r,
            sum(x.alacak) FILTER (WHERE NOT x.bek AND x.fatura_tipi = 'R'::text) AS alacak_r,
            sum(x.borc) FILTER (WHERE NOT x.bek AND x.fatura_tipi = 'GR'::text) AS borc_gr,
            sum(x.alacak) FILTER (WHERE NOT x.bek AND x.fatura_tipi = 'GR'::text) AS alacak_gr,
            sum(x.borc) FILTER (WHERE x.bek) AS bek_borc,
            sum(x.alacak) FILTER (WHERE x.bek) AS bek_alacak,
            count(DISTINCT x.siparis_id) FILTER (WHERE x.bek AND x.islem = 'Satış'::text) AS bek_sayi,
            sum(x.alacak - x.borc) FILTER (WHERE x.bek AND NOT x.otomatik) AS ith_tahsil,
            max(x.tarih) AS son_hareket,
            sum(x.borc - x.alacak) FILTER (WHERE NOT x.bek AND x.hesap_grubu = 'GRADDE') AS gr_gradde,
            sum(x.borc - x.alacak) FILTER (WHERE NOT x.bek AND x.hesap_grubu = 'LAMA') AS gr_lama,
            sum(x.borc - x.alacak) FILTER (WHERE NOT x.bek AND x.hesap_grubu = 'GRADDE' AND x.fatura_tipi = 'R') AS gr_gradde_r,
            sum(x.borc - x.alacak) FILTER (WHERE NOT x.bek AND x.hesap_grubu = 'GRADDE' AND x.fatura_tipi = 'GR') AS gr_gradde_gr,
            sum(x.borc - x.alacak) FILTER (WHERE NOT x.bek AND x.hesap_grubu = 'LAMA' AND x.fatura_tipi = 'R') AS gr_lama_r,
            sum(x.borc - x.alacak) FILTER (WHERE NOT x.bek AND x.hesap_grubu = 'LAMA' AND x.fatura_tipi = 'GR') AS gr_lama_gr
           FROM ( SELECT h_1.id, h_1.tarih, h_1.cari_id, h_1.islem, h_1.fatura_tipi, h_1.belge_no, h_1.matrah, h_1.kdv_tutari,
                    h_1.borc, h_1.alacak, h_1.odeme_sekli, h_1.aciklama, h_1.otomatik, h_1.siparis_id, h_1.olusturan, h_1.olusturma,
                    h_1.para_birimi, h_1.kur, h_1.doviz_tutar, h_1.kasa_hareket_id, h_1.kaynak, h_1.hesap_grubu,
                    h_1.siparis_id IS NOT NULL AND s.durum = 'Beklemede'::text AND (h_1.otomatik OR s.cin_siparis_id IS NOT NULL) AS bek
                   FROM cari_hareketler h_1
                     LEFT JOIN siparisler s ON s.id = h_1.siparis_id) x
          GROUP BY x.cari_id) h ON h.cari_id = c.id
     LEFT JOIN ( SELECT o.cari_id, sum(o.kalan) AS kalan, count(*) AS sayi
           FROM ( SELECT s.cari_id, s.id, sum(hh.borc - hh.alacak) AS kalan
                   FROM siparisler s
                     JOIN cari_hareketler hh ON hh.siparis_id = s.id
                  WHERE s.cin_siparis_id IS NOT NULL AND s.durum = 'Sevk Edildi'::text
                  GROUP BY s.cari_id, s.id) o
          WHERE o.kalan > 0.005
          GROUP BY o.cari_id) ik ON ik.cari_id = c.id;

-- v_cari_ekstre: sona hesap_grubu ve grup ici yuruyen bakiyeler eklendi
create or replace view public.v_cari_ekstre with (security_invoker = true) as
 SELECT h.id, h.tarih, h.cari_id, h.islem, h.fatura_tipi, h.belge_no, h.matrah, h.kdv_tutari, h.borc, h.alacak, h.odeme_sekli,
    h.aciklama, h.otomatik, h.siparis_id, h.olusturan, h.olusturma, h.para_birimi, h.kur, h.doviz_tutar,
    c.kod AS cari_kod, c.unvan AS cari_unvan,
    sum(CASE WHEN b.bek THEN 0::numeric ELSE h.borc - h.alacak END) OVER (PARTITION BY h.cari_id ORDER BY h.tarih, h.id) AS yuruyen_bakiye,
    sum(CASE WHEN b.bek THEN 0::numeric ELSE h.borc - h.alacak END) OVER (PARTITION BY h.cari_id, h.fatura_tipi ORDER BY h.tarih, h.id) AS yuruyen_bakiye_tip,
    b.bek AS sevk_bekliyor,
    b.bek AND s.cin_siparis_id IS NOT NULL AS ithalat_bekliyor,
    CASE WHEN s.cin_siparis_id IS NOT NULL THEN s.fis_no ELSE NULL::bigint END AS ithalat_fis,
    h.hesap_grubu,
    sum(CASE WHEN b.bek THEN 0::numeric ELSE h.borc - h.alacak END) OVER (PARTITION BY h.cari_id, h.hesap_grubu ORDER BY h.tarih, h.id) AS yuruyen_bakiye_grup,
    sum(CASE WHEN b.bek THEN 0::numeric ELSE h.borc - h.alacak END) OVER (PARTITION BY h.cari_id, h.hesap_grubu, h.fatura_tipi ORDER BY h.tarih, h.id) AS yuruyen_bakiye_grup_tip
   FROM cari_hareketler h
     JOIN cariler c ON c.id = h.cari_id
     LEFT JOIN siparisler s ON s.id = h.siparis_id
     CROSS JOIN LATERAL ( SELECT h.siparis_id IS NOT NULL AND COALESCE(s.durum, ''::text) = 'Beklemede'::text AND (h.otomatik OR s.cin_siparis_id IS NOT NULL) AS bek) b;
