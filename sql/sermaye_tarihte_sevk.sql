-- 20.12.2026: sermaye_tarihte gecmis gunlerde siparisin O GUNKU durumunu kullanir (sevk_tarihi > gun ise sevk bekliyor sayilir).
-- Eskiden bugunku durum kullaniliyordu: sonradan sevk edilen siparisin satisi acildigi gunden itibaren alacakta, mali da stokta sayiliyordu (cift sayim).
-- Ardindan kaynak='hesap' gunleri yeniden hesaplandi.
CREATE OR REPLACE FUNCTION public.sermaye_tarihte(p date)
 RETURNS TABLE(stok numeric, yolda numeric, alacak numeric, cek numeric, platform numeric, kasa numeric, borc numeric)
 LANGUAGE plpgsql
 STABLE
 SET search_path TO ''
AS $function$
#variable_conflict use_column
declare
  v_yon text := coalesce((select maliyet_yontemi from public.ayarlar where id = 1), 'FIFO');
  r record; q numeric[]; c numeric[]; v_urun bigint := -1; v_son numeric; kalan numeric; al numeric; idx int; v_acik numeric := 0; v_gir numeric;
  v_deger numeric := 0; i int; kur_ayar jsonb := (select doviz_kur from public.ayarlar where id = 1);
begin
  for r in
    select h.urun_id, h.tur, h.miktar, h.birim_maliyet, u.son_alis_fiyati
      from public.stok_hareketleri h join public.v_stok u on u.id = h.urun_id left join public.siparisler s on s.id = h.siparis_id
     where h.tarih <= p and coalesce(u.stok_takibi, true) and not (coalesce(s.durum, '') = 'İptal' and h.islem in ('Sevk', 'İade'))
     order by h.urun_id, h.tarih, (h.tur = 'Çıkış'), h.id
  loop
    if r.urun_id <> v_urun then
      if v_urun <> -1 then for i in 1 .. coalesce(array_length(q, 1), 0) loop v_deger := v_deger + q[i] * coalesce(c[i], v_son, 0); end loop; end if;
      v_urun := r.urun_id; q := '{}'; c := '{}'; v_son := r.son_alis_fiyati; v_acik := 0;
    end if;
    if r.tur = 'Giriş' then
      v_gir := r.miktar;
      if v_acik > 0 and v_gir > 0 then al := least(v_acik, v_gir); v_acik := v_acik - al; v_gir := v_gir - al; end if;
      if v_gir > 0 then q := q || v_gir; c := c || r.birim_maliyet; end if;
      if r.birim_maliyet is not null then v_son := r.birim_maliyet; end if;
    else
      kalan := r.miktar;
      while kalan > 0 and coalesce(array_length(q, 1), 0) > 0 loop
        idx := case when v_yon = 'LIFO' then array_length(q, 1) else 1 end;
        al := least(kalan, q[idx]); q[idx] := q[idx] - al; kalan := kalan - al;
        if q[idx] <= 0 then q := q[1:idx-1] || q[idx+1:array_length(q,1)]; c := c[1:idx-1] || c[idx+1:array_length(c,1)]; end if;
      end loop;
      if kalan > 0 then v_acik := v_acik + kalan; end if;
    end if;
  end loop;
  if v_urun <> -1 then for i in 1 .. coalesce(array_length(q, 1), 0) loop v_deger := v_deger + q[i] * coalesce(c[i], v_son, 0); end loop; end if;
  stok := round(v_deger, 2);

  -- yoldaki ithalat: o gun teslim alinmamis siparislere o gune kadar odenenler
  select coalesce(sum(o.tutar_tl), 0) into yolda from public.v_odeme_takvimi o join public.cin_siparisler cs on cs.id = o.cin_siparis_id
   where o.odendi and o.odeme_tarihi <= p and cs.durum <> 'İptal' and o.yon = 'Ödeme'
     and not (cs.durum = 'Teslim Alındı' and coalesce(cs.teslim_tarihi, '-infinity'::date) <= p);

  -- cari bakiyeleri o gun itibariyla (ithalat avansi mahsup); v_cariler ile ayni kural, ama siparis durumu O GUNKU haliyle
  with x as (
    select h.cari_id, h.borc, h.alacak, h.otomatik,
           -- o gun itibariyla sevk edilmemis siparis (sonradan sevk edilenler dahil): satis cariye SEVK gununde yazilir
           ((h.siparis_id is not null) and (h.otomatik or s.cin_siparis_id is not null)
             and (s.durum in ('Beklemede', 'İptal') or coalesce(s.sevk_tarihi, 'infinity'::date) > p)) as bek
      from public.cari_hareketler h left join public.siparisler s on s.id = h.siparis_id where h.tarih <= p),
  b as (select cari_id, coalesce(sum(borc - alacak) filter (where not bek), 0) - coalesce(sum(alacak - borc) filter (where bek and not otomatik), 0) as net from x group by cari_id)
  select coalesce(sum(net) filter (where net > 0.005), 0), coalesce(-sum(net) filter (where net < -0.005), 0) into alacak, borc from b;

  -- cek / senet ve platform hakedisleri: o gun portfoyde / bekliyor olanlar
  select coalesce(sum(n.tutar * case when coalesce(n.para_birimi, 'TRY') = 'TRY' then 1 else coalesce(nullif(n.kur, 0), (kur_ayar->>n.para_birimi)::numeric, 1) end) filter (where coalesce(n.tur, 'Çek') <> 'Platform'), 0),
         coalesce(sum(n.tutar * case when coalesce(n.para_birimi, 'TRY') = 'TRY' then 1 else coalesce(nullif(n.kur, 0), (kur_ayar->>n.para_birimi)::numeric, 1) end) filter (where n.tur = 'Platform'), 0)
    into cek, platform
    from public.nakit_girisleri n
   where coalesce(n.alis_tarihi, n.olusturma::date) <= p
     and (n.durum = 'Bekliyor' or (n.durum = 'Tahsil edildi' and coalesce(n.tahsil_tarihi, n.yatti_tarihi, '-infinity'::date) > p));
  platform := platform + coalesce((select sum(coalesce(ps.net, ps.brut - coalesce(ps.komisyon, 0) - coalesce(ps.kargo_kesinti, ps.kargo_tahmin, 0)))
      from public.platform_siparisler ps
     where ps.durum = 'Aktarıldı' and (ps.tarih at time zone 'Europe/Istanbul')::date <= p and (ps.teslim_tarihi is null or ps.teslim_tarihi > p)
       and (ps.iade_durum is null or coalesce(ps.iade_tarihi, '-infinity'::date) > p)
       and ps.platform not in ('gradde.com.tr', 'eviyeshop.com', 'Koçtaş')), 0);

  -- kasa: bugunku bakiyeden o gunden sonraki hareketler geri alinir
  select coalesce(sum((k.tutar - coalesce((select sum(h.tutar) from public.kasa_hareketleri h where h.kasa_id = k.id and h.tarih > p), 0))
         * case when k.para_birimi = 'TRY' then 1 else coalesce(nullif(k.kur, 0), (select t.kur from public.tcmb_kurlar t where t.pb = k.para_birimi and t.tarih <= p order by t.tarih desc limit 1), (kur_ayar->>k.para_birimi)::numeric, 0) end), 0)
    into kasa from public.kasa k;
  yolda := round(yolda, 2); alacak := round(alacak, 2); borc := round(borc, 2); cek := round(cek, 2); platform := round(platform, 2); kasa := round(kasa, 2);
  return next;
end $function$
;
