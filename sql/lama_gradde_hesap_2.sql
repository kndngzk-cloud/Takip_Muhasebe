-- 09.12.2026: LAMA / GRADDE hesap gruplari (adim 2: karisik siparis bolme, ekstre, siparis kalemi grubu)
-- Supabase > SQL Editor > New query: bu metnin tamamini yapistirip Run deyin.
--
-- Siparisten otomatik gelen cari hareketler (Satis, Iptal, perakende otomatik tahsilat, kur farki) kalemlerin grubuna
-- gore tutar oraninda bolunur: kayit tek satir kalir, bakiye ve grup ekstresinde LAMA / GRADDE paylari ayri gorunur.
-- Elle girilen hareketler (tahsilat, duzeltme, acilis...) kendi hesap_grubu alanina yazilir. Pazaryeri siparisleri GRADDE.

-- 1) her hareketin grup paylari: (hareket_id, hesap_grubu, bas, son) -> pay = round(tutar*son) - round(tutar*bas), kurus kaybi olmaz
create or replace view public.v_cari_hareket_grup with (security_invoker = true) as
with sg as (
  select k.siparis_id, k.hesap_grubu, sum(k.tutar) as t
    from public.siparis_kalemleri k
   where not exists (select 1 from public.platform_siparisler p where p.siparis_id = k.siparis_id)
   group by k.siparis_id, k.hesap_grubu
  having sum(k.tutar) > 0
), so as (
  select siparis_id, hesap_grubu,
         coalesce(sum(t) over (partition by siparis_id order by hesap_grubu rows between unbounded preceding and 1 preceding), 0) / sum(t) over (partition by siparis_id) as bas,
         sum(t) over (partition by siparis_id order by hesap_grubu rows between unbounded preceding and current row) / sum(t) over (partition by siparis_id) as son
    from sg
)
select h.id as hareket_id, h.cari_id,
       coalesce(so.hesap_grubu, h.hesap_grubu) as hesap_grubu,
       coalesce(so.bas, 0::numeric) as bas,
       coalesce(so.son, 1::numeric) as son
  from public.cari_hareketler h
  left join so on h.otomatik and so.siparis_id = h.siparis_id;

-- 2) cari ekstresi: eski kolonlar aynen; hesap_grubu artik GRADDE / LAMA / KARMA (karisik siparis) gosterir
drop view if exists public.v_cari_ekstre_grup;
drop view if exists public.v_cari_ekstre;
create view public.v_cari_ekstre with (security_invoker = true) as
 SELECT h.id, h.tarih, h.cari_id, h.islem, h.fatura_tipi, h.belge_no, h.matrah, h.kdv_tutari, h.borc, h.alacak, h.odeme_sekli,
    h.aciklama, h.otomatik, h.siparis_id, h.olusturan, h.olusturma, h.para_birimi, h.kur, h.doviz_tutar,
    c.kod AS cari_kod, c.unvan AS cari_unvan,
    sum(CASE WHEN b.bek THEN 0::numeric ELSE h.borc - h.alacak END) OVER (PARTITION BY h.cari_id ORDER BY h.tarih, h.id) AS yuruyen_bakiye,
    sum(CASE WHEN b.bek THEN 0::numeric ELSE h.borc - h.alacak END) OVER (PARTITION BY h.cari_id, h.fatura_tipi ORDER BY h.tarih, h.id) AS yuruyen_bakiye_tip,
    b.bek AS sevk_bekliyor,
    b.bek AND s.cin_siparis_id IS NOT NULL AS ithalat_bekliyor,
    CASE WHEN s.cin_siparis_id IS NOT NULL THEN s.fis_no ELSE NULL::bigint END AS ithalat_fis,
    COALESCE(kg.g, h.hesap_grubu) AS hesap_grubu
   FROM cari_hareketler h
     JOIN cariler c ON c.id = h.cari_id
     LEFT JOIN siparisler s ON s.id = h.siparis_id
     CROSS JOIN LATERAL ( SELECT h.siparis_id IS NOT NULL AND COALESCE(s.durum, ''::text) = 'Beklemede'::text AND (h.otomatik OR s.cin_siparis_id IS NOT NULL) AS bek) b
     LEFT JOIN LATERAL ( SELECT CASE WHEN count(DISTINCT k.hesap_grubu) > 1 THEN 'KARMA' ELSE max(k.hesap_grubu) END AS g
           FROM siparis_kalemleri k
          WHERE h.otomatik AND k.siparis_id = h.siparis_id AND k.tutar > 0
            AND NOT EXISTS (SELECT 1 FROM platform_siparisler p WHERE p.siparis_id = h.siparis_id)) kg ON true;

-- 3) grup ekstresi: karisik siparis satiri iki gruba payiyla bolunur; yuruyen bakiye grup icinde
create view public.v_cari_ekstre_grup with (security_invoker = true) as
 SELECT x.*,
    sum(CASE WHEN x.sevk_bekliyor THEN 0::numeric ELSE x.borc - x.alacak END) OVER (PARTITION BY x.cari_id, x.hesap_grubu ORDER BY x.tarih, x.id) AS yuruyen_bakiye,
    sum(CASE WHEN x.sevk_bekliyor THEN 0::numeric ELSE x.borc - x.alacak END) OVER (PARTITION BY x.cari_id, x.hesap_grubu, x.fatura_tipi ORDER BY x.tarih, x.id) AS yuruyen_bakiye_tip
   FROM ( SELECT e.id, e.tarih, e.cari_id, e.islem, e.fatura_tipi, e.belge_no,
            round(e.matrah * g.son, 2) - round(e.matrah * g.bas, 2) AS matrah,
            round(e.kdv_tutari * g.son, 2) - round(e.kdv_tutari * g.bas, 2) AS kdv_tutari,
            round(e.borc * g.son, 2) - round(e.borc * g.bas, 2) AS borc,
            round(e.alacak * g.son, 2) - round(e.alacak * g.bas, 2) AS alacak,
            e.odeme_sekli, e.aciklama, e.otomatik, e.siparis_id, e.olusturan, e.olusturma, e.para_birimi, e.kur,
            round(e.doviz_tutar * g.son, 2) - round(e.doviz_tutar * g.bas, 2) AS doviz_tutar,
            e.cari_kod, e.cari_unvan, e.sevk_bekliyor, e.ithalat_bekliyor, e.ithalat_fis,
            g.hesap_grubu, (g.son - g.bas) < 0.99999 AS bolunmus, e.borc AS tum_borc, e.alacak AS tum_alacak
           FROM v_cari_ekstre e
             JOIN v_cari_hareket_grup g ON g.hareket_id = e.id) x;

-- 4) cari bakiyeleri: grup bakiyeleri bolunmus paylardan (eski kolonlar aynen)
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
    COALESCE(gb.gradde, 0::numeric) AS bakiye_gradde,
    COALESCE(gb.lama, 0::numeric) AS bakiye_lama,
    COALESCE(gb.gradde_r, 0::numeric) AS bakiye_gradde_r,
    COALESCE(gb.gradde_gr, 0::numeric) AS bakiye_gradde_gr,
    COALESCE(gb.lama_r, 0::numeric) AS bakiye_lama_r,
    COALESCE(gb.lama_gr, 0::numeric) AS bakiye_lama_gr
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
            max(x.tarih) AS son_hareket
           FROM ( SELECT h_1.id, h_1.tarih, h_1.cari_id, h_1.islem, h_1.fatura_tipi, h_1.borc, h_1.alacak, h_1.otomatik, h_1.siparis_id,
                    h_1.siparis_id IS NOT NULL AND s.durum = 'Beklemede'::text AND (h_1.otomatik OR s.cin_siparis_id IS NOT NULL) AS bek
                   FROM cari_hareketler h_1
                     LEFT JOIN siparisler s ON s.id = h_1.siparis_id) x
          GROUP BY x.cari_id) h ON h.cari_id = c.id
     LEFT JOIN ( SELECT e.cari_id,
            sum(e.borc - e.alacak) FILTER (WHERE e.hesap_grubu = 'GRADDE') AS gradde,
            sum(e.borc - e.alacak) FILTER (WHERE e.hesap_grubu = 'LAMA') AS lama,
            sum(e.borc - e.alacak) FILTER (WHERE e.hesap_grubu = 'GRADDE' AND e.fatura_tipi = 'R') AS gradde_r,
            sum(e.borc - e.alacak) FILTER (WHERE e.hesap_grubu = 'GRADDE' AND e.fatura_tipi = 'GR') AS gradde_gr,
            sum(e.borc - e.alacak) FILTER (WHERE e.hesap_grubu = 'LAMA' AND e.fatura_tipi = 'R') AS lama_r,
            sum(e.borc - e.alacak) FILTER (WHERE e.hesap_grubu = 'LAMA' AND e.fatura_tipi = 'GR') AS lama_gr
           FROM v_cari_ekstre_grup e
          WHERE NOT e.sevk_bekliyor
          GROUP BY e.cari_id) gb ON gb.cari_id = c.id
     LEFT JOIN ( SELECT o.cari_id, sum(o.kalan) AS kalan, count(*) AS sayi
           FROM ( SELECT s.cari_id, s.id, sum(hh.borc - hh.alacak) AS kalan
                   FROM siparisler s
                     JOIN cari_hareketler hh ON hh.siparis_id = s.id
                  WHERE s.cin_siparis_id IS NOT NULL AND s.durum = 'Sevk Edildi'::text
                  GROUP BY s.cari_id, s.id) o
          WHERE o.kalan > 0.005
          GROUP BY o.cari_id) ik ON ik.cari_id = c.id;

-- 5) siparis kaydet / duzenle: kalemde hesap_grubu verilirse o yazilir, verilmezse urunun grubu (tetikleyici)
CREATE OR REPLACE FUNCTION public.siparis_kaydet(p_cari_id bigint, p_kalemler jsonb, p_fatura_tipi text DEFAULT 'R'::text, p_gonderim_sekli text DEFAULT NULL::text, p_tarih date DEFAULT CURRENT_DATE, p_kdv_orani numeric DEFAULT NULL::numeric, p_aciklama text DEFAULT NULL::text, p_sevk_sehri text DEFAULT NULL::text, p_maliyet_yontemi text DEFAULT NULL::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
declare
  v_sip public.siparisler;
  v_cari public.cariler;
  v_kdv numeric;
  v_ara numeric;
  v_k jsonb;
  v_yon text;
begin
  if p_kalemler is null or jsonb_typeof(p_kalemler) <> 'array' or jsonb_array_length(p_kalemler) = 0 then
    raise exception 'Siparişe en az bir ürün ekleyin.';
  end if;
  if p_fatura_tipi not in ('R','GR') then raise exception 'Fatura tipi R veya GR olmalı.'; end if;
  v_yon := coalesce(p_maliyet_yontemi, (select maliyet_yontemi from public.ayarlar where id = 1), 'FIFO');
  if v_yon not in ('FIFO','LIFO') then raise exception 'Maliyet yöntemi FIFO veya LIFO olmalı.'; end if;
  select * into v_cari from public.cariler where id = p_cari_id;
  if not found then raise exception 'Cari bulunamadı.'; end if;

  v_kdv := case when p_fatura_tipi = 'R'
                then coalesce(p_kdv_orani, (select kdv_orani from public.ayarlar where id = 1), 0)
                else 0 end;

  insert into public.siparisler (tarih, cari_id, fatura_tipi, gonderim_sekli, sevk_sehri, kdv_orani, aciklama, maliyet_yontemi)
  values (coalesce(p_tarih, current_date), p_cari_id, p_fatura_tipi, nullif(trim(p_gonderim_sekli), ''),
          coalesce(nullif(trim(p_sevk_sehri), ''), v_cari.sehir), v_kdv, nullif(trim(p_aciklama), ''), v_yon)
  returning * into v_sip;

  for v_k in select * from jsonb_array_elements(p_kalemler) loop
    insert into public.siparis_kalemleri (siparis_id, urun_id, miktar, birim_fiyat, hesap_grubu)
    values (v_sip.id, (v_k->>'urun_id')::bigint, (v_k->>'miktar')::numeric,
            coalesce((v_k->>'birim_fiyat')::numeric,
                     (select fiyat from public.musteri_fiyatlari where cari_id = p_cari_id and urun_id = (v_k->>'urun_id')::bigint),
                     (select satis_fiyati from public.urunler where id = (v_k->>'urun_id')::bigint)),
            case when v_k->>'hesap_grubu' in ('GRADDE','LAMA') then v_k->>'hesap_grubu' end);
  end loop;

  select coalesce(sum(tutar), 0) into v_ara from public.siparis_kalemleri where siparis_id = v_sip.id;
  update public.siparisler
     set ara_toplam = v_ara, kdv_tutari = round(v_ara * v_kdv, 2), genel_toplam = v_ara + round(v_ara * v_kdv, 2)
   where id = v_sip.id returning * into v_sip;

  if v_sip.genel_toplam > 0 then
    insert into public.cari_hareketler (tarih, cari_id, islem, fatura_tipi, belge_no, matrah, kdv_tutari, borc, aciklama, siparis_id, otomatik)
    values (v_sip.tarih, v_sip.cari_id, 'Satış', v_sip.fatura_tipi, 'Fiş ' || v_sip.fis_no,
            v_sip.ara_toplam, v_sip.kdv_tutari, v_sip.genel_toplam, v_sip.aciklama, v_sip.id, true);
    if v_cari.tip = 'Perakende' then
      insert into public.cari_hareketler (tarih, cari_id, islem, fatura_tipi, belge_no, alacak, odeme_sekli, aciklama, siparis_id, otomatik)
      values (v_sip.tarih, v_sip.cari_id, 'Tahsilat', v_sip.fatura_tipi, 'Fiş ' || v_sip.fis_no,
              v_sip.genel_toplam, coalesce(v_sip.gonderim_sekli, 'Perakende'), 'Perakende satış - otomatik tahsilat', v_sip.id, true);
    end if;
  end if;

  return jsonb_build_object('id', v_sip.id, 'fis_no', v_sip.fis_no, 'genel_toplam', v_sip.genel_toplam);
end $function$;

CREATE OR REPLACE FUNCTION public.siparis_guncelle(p_siparis_id bigint, p_kalemler jsonb, p_fatura_tipi text, p_gonderim_sekli text DEFAULT NULL::text, p_tarih date DEFAULT NULL::date, p_kdv_orani numeric DEFAULT NULL::numeric, p_aciklama text DEFAULT NULL::text, p_sevk_sehri text DEFAULT NULL::text, p_maliyet_yontemi text DEFAULT NULL::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
declare
  v_sip public.siparisler;
  v_kdv numeric;
  v_ara numeric;
  v_k jsonb;
begin
  select * into v_sip from public.siparisler where id = p_siparis_id for update;
  if not found then raise exception 'Sipariş bulunamadı.'; end if;
  if v_sip.durum = 'İptal' then raise exception 'İptal edilmiş sipariş düzenlenemez.'; end if;
  if p_kalemler is null or jsonb_typeof(p_kalemler) <> 'array' or jsonb_array_length(p_kalemler) = 0 then
    raise exception 'Siparişte en az bir ürün olmalı.';
  end if;
  if p_fatura_tipi not in ('R','GR') then raise exception 'Fatura tipi R veya GR olmalı.'; end if;
  if coalesce(p_maliyet_yontemi, v_sip.maliyet_yontemi) not in ('FIFO','LIFO') then raise exception 'Maliyet yöntemi FIFO veya LIFO olmalı.'; end if;

  v_kdv := case when p_fatura_tipi = 'R'
                then coalesce(p_kdv_orani, (select kdv_orani from public.ayarlar where id = 1), 0) else 0 end;

  -- bu siparisin eski sevk cikislari ve kalemleri (sadece bu siparis)
  delete from public.stok_hareketleri where siparis_id = v_sip.id and islem = 'Sevk';
  delete from public.siparis_kalemleri where siparis_id = v_sip.id;

  for v_k in select * from jsonb_array_elements(p_kalemler) loop
    if coalesce((v_k->>'miktar')::numeric, 0) <= 0 then raise exception 'Miktar 0''dan büyük olmalı.'; end if;
    insert into public.siparis_kalemleri (siparis_id, urun_id, miktar, birim_fiyat, hesap_grubu)
    values (v_sip.id, (v_k->>'urun_id')::bigint, (v_k->>'miktar')::numeric, coalesce((v_k->>'birim_fiyat')::numeric, 0),
            case when v_k->>'hesap_grubu' in ('GRADDE','LAMA') then v_k->>'hesap_grubu' end);
  end loop;

  select coalesce(sum(tutar), 0) into v_ara from public.siparis_kalemleri where siparis_id = v_sip.id;
  update public.siparisler set
      tarih = coalesce(p_tarih, tarih),
      fatura_tipi = p_fatura_tipi,
      gonderim_sekli = nullif(trim(p_gonderim_sekli), ''),
      sevk_sehri = coalesce(nullif(trim(p_sevk_sehri), ''), sevk_sehri),
      aciklama = nullif(trim(p_aciklama), ''),
      maliyet_yontemi = coalesce(p_maliyet_yontemi, maliyet_yontemi),
      kdv_orani = v_kdv,
      ara_toplam = v_ara,
      kdv_tutari = round(v_ara * v_kdv, 2),
      genel_toplam = v_ara + round(v_ara * v_kdv, 2)
    where id = v_sip.id returning * into v_sip;

  if v_sip.durum = 'Sevk Edildi' then
    insert into public.stok_hareketleri (tarih, urun_id, tur, islem, miktar, belge_no, aciklama, siparis_id, kalem_id)
    select coalesce(v_sip.sevk_tarihi, v_sip.tarih), urun_id, 'Çıkış', 'Sevk', miktar, 'Fiş ' || v_sip.fis_no,
           coalesce(v_sip.gonderim_sekli, ''), v_sip.id, id
    from public.siparis_kalemleri where siparis_id = v_sip.id;
  end if;

  update public.cari_hareketler set
      tarih = v_sip.tarih, fatura_tipi = v_sip.fatura_tipi, matrah = v_sip.ara_toplam,
      kdv_tutari = v_sip.kdv_tutari, borc = v_sip.genel_toplam, aciklama = v_sip.aciklama
    where siparis_id = v_sip.id and islem = 'Satış' and otomatik;
  update public.cari_hareketler set
      tarih = v_sip.tarih, fatura_tipi = v_sip.fatura_tipi, alacak = v_sip.genel_toplam
    where siparis_id = v_sip.id and islem = 'Tahsilat' and otomatik;

  return jsonb_build_object('id', v_sip.id, 'fis_no', v_sip.fis_no, 'genel_toplam', v_sip.genel_toplam);
end $function$;

-- 6) v_stok: sona urunun hesap grubu eklendi (eski kolonlar aynen)
create or replace view public.v_stok with (security_invoker = true) as
 SELECT u.id, u.kod, u.ad, u.kategori, u.birim, u.satis_fiyati, u.min_stok, u.aktif, u.notlar, u.olusturma,
    COALESCE(h.giris, 0::numeric) AS toplam_giris,
    COALESCE(h.cikis, 0::numeric) AS toplam_cikis,
    COALESCE(h.giris, 0::numeric) - COALESCE(h.cikis, 0::numeric) AS real_stok,
    COALESCE(b.bekleyen, 0::numeric) AS bekleyen_siparis,
    COALESCE(h.giris, 0::numeric) - COALESCE(h.cikis, 0::numeric) - COALESCE(b.bek_stok, 0::numeric) AS sevk_sonrasi_stok,
    h.son_alis_fiyati,
        CASE
            WHEN NOT u.stok_takibi THEN 'Takipsiz'::text
            WHEN (COALESCE(h.giris, 0::numeric) - COALESCE(h.cikis, 0::numeric) - COALESCE(b.bek_stok, 0::numeric)) <= 0::numeric THEN 'TÜKENDİ'::text
            WHEN (COALESCE(h.giris, 0::numeric) - COALESCE(h.cikis, 0::numeric) - COALESCE(b.bek_stok, 0::numeric)) <= u.min_stok THEN 'KRİTİK'::text
            ELSE 'Yeterli'::text
        END AS durum,
    COALESCE(y.yolda, 0::numeric) AS yolda,
    COALESCE(h.giris, 0::numeric) - COALESCE(h.cikis, 0::numeric) - COALESCE(b.bekleyen, 0::numeric) + COALESCE(y.yolda, 0::numeric) AS yolda_dahil_stok,
    u.gumruk,
    u.stok_takibi,
    COALESCE(b.bek_yolda, 0::numeric) AS bekleyen_yolda,
    u.hesap_grubu
   FROM urunler u
     LEFT JOIN ( SELECT stok_hareketleri.urun_id,
            sum(stok_hareketleri.miktar) FILTER (WHERE stok_hareketleri.tur = 'Giriş'::text) AS giris,
            sum(stok_hareketleri.miktar) FILTER (WHERE stok_hareketleri.tur = 'Çıkış'::text) AS cikis,
            (array_agg(stok_hareketleri.birim_maliyet ORDER BY stok_hareketleri.tarih DESC, stok_hareketleri.id DESC) FILTER (WHERE stok_hareketleri.islem = 'Alış'::text AND stok_hareketleri.birim_maliyet IS NOT NULL))[1] AS son_alis_fiyati
           FROM stok_hareketleri
          GROUP BY stok_hareketleri.urun_id) h ON h.urun_id = u.id
     LEFT JOIN ( SELECT k.urun_id,
            sum(k.miktar) AS bekleyen,
            sum(k.miktar) FILTER (WHERE c.id IS NULL OR (c.durum = ANY (ARRAY['Teslim Alındı'::text, 'İptal'::text]))) AS bek_stok,
            sum(k.miktar) FILTER (WHERE c.id IS NOT NULL AND (c.durum <> ALL (ARRAY['Teslim Alındı'::text, 'İptal'::text]))) AS bek_yolda
           FROM siparis_kalemleri k
             JOIN siparisler s ON s.id = k.siparis_id
             LEFT JOIN cin_siparisler c ON c.id = s.cin_siparis_id
          WHERE s.durum = 'Beklemede'::text
          GROUP BY k.urun_id) b ON b.urun_id = u.id
     LEFT JOIN ( SELECT k.urun_id,
            sum(k.miktar - k.devreden) AS yolda
           FROM cin_kalemler k
             JOIN cin_siparisler c ON c.id = k.cin_siparis_id
          WHERE (c.durum <> ALL (ARRAY['Teslim Alındı'::text, 'İptal'::text])) AND COALESCE(cardinality(k.dahil_urun_ids), 0) = 0
          GROUP BY k.urun_id) y ON y.urun_id = u.id;
