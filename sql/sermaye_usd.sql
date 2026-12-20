-- 20.12.2026: Sermaye $ grafigi icin stok ve yoldaki ithalatin DOLAR maliyeti.
-- Stok: kalan her alis partisi, alis gunundeki TCMB USD kuruyla (birim_maliyet / kur) dolara cevrilir; kur degisince erimez.
-- Yoldaki ithalat: fabrikaya / masraflara dolarla odenenler dolar tutariyla (yuzdeli planlarda tutar_hesap), TL ya da diger dovizle odenenler odeme gunu USD kuruyla.
-- sermaye_gunluk.stok_usd, yolda_usd: saatlik kayitta ve geriye donuk hesapta doldurulur. ₺ grafigi ve toplamlar degismez.
alter table public.sermaye_gunluk add column if not exists stok_usd numeric, add column if not exists yolda_usd numeric;

create or replace function public.usd_kur_tarihte(p date) returns numeric language sql stable set search_path to '' as $$
  select coalesce((select t.kur from public.tcmb_kurlar t where t.pb = 'USD' and t.tarih <= p and t.kur > 0 order by t.tarih desc limit 1),
                  (select t.kur from public.tcmb_kurlar t where t.pb = 'USD' and t.kur > 0 order by t.tarih asc limit 1),
                  (select (a.doviz_kur->>'USD')::numeric from public.ayarlar a where a.id = 1));
$$;

create or replace function public.sermaye_usd_tarihte(p date)
 returns table(stok_usd numeric, yolda_usd numeric)
 language plpgsql stable set search_path to ''
as $function$
#variable_conflict use_column
declare
  v_yon text := coalesce((select maliyet_yontemi from public.ayarlar where id = 1), 'FIFO');
  r record; q numeric[]; c numeric[]; v_urun bigint := -1; v_son numeric; kalan numeric; al numeric; idx int; v_acik numeric := 0; v_gir numeric;
  v_deger numeric := 0; i int; v_k numeric; v_u numeric;
begin
  -- stok: sermaye_tarihte ile ayni parti oynatma, maliyetler alis gunu kuruyla USD
  for r in
    select h.urun_id, h.tur, h.miktar, h.birim_maliyet, h.tarih, h.para_birimi, h.doviz_maliyet, u.son_alis_fiyati
      from public.stok_hareketleri h join public.v_stok u on u.id = h.urun_id left join public.siparisler s on s.id = h.siparis_id
     where h.tarih <= p and coalesce(u.stok_takibi, true) and not (coalesce(s.durum, '') = 'İptal' and h.islem in ('Sevk', 'İade'))
     order by h.urun_id, h.tarih, (h.tur = 'Çıkış'), h.id
  loop
    if r.urun_id <> v_urun then
      if v_urun <> -1 then for i in 1 .. coalesce(array_length(q, 1), 0) loop v_deger := v_deger + q[i] * coalesce(c[i], v_son, 0); end loop; end if;
      v_urun := r.urun_id; q := '{}'; c := '{}'; v_acik := 0;
      v_son := case when r.son_alis_fiyati is not null then r.son_alis_fiyati / nullif(public.usd_kur_tarihte(r.tarih), 0) end;
    end if;
    if r.tur = 'Giriş' then
      v_u := case when coalesce(r.para_birimi, 'TRY') = 'USD' and r.doviz_maliyet is not null then r.doviz_maliyet
                  when r.birim_maliyet is not null then r.birim_maliyet / nullif(public.usd_kur_tarihte(r.tarih), 0) end;
      v_gir := r.miktar;
      if v_acik > 0 and v_gir > 0 then al := least(v_acik, v_gir); v_acik := v_acik - al; v_gir := v_gir - al; end if;
      if v_gir > 0 then q := q || v_gir; c := c || v_u; end if;
      if v_u is not null then v_son := v_u; end if;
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
  stok_usd := round(v_deger, 2);

  -- yoldaki ithalat: o gun teslim alinmamis siparislere o gune kadar odenenler; USD odemeler USD tutariyla, digerleri odeme gunu kuruyla
  select coalesce(sum(case when o.para_birimi = 'USD' then coalesce(o.tutar_hesap, o.tutar, o.tutar_tl / nullif(o.odenen_kur, 0)) else o.tutar_tl / nullif(public.usd_kur_tarihte(o.odeme_tarihi), 0) end), 0) into yolda_usd
    from public.v_odeme_takvimi o join public.cin_siparisler cs on cs.id = o.cin_siparis_id
   where o.odendi and o.odeme_tarihi <= p and cs.durum <> 'İptal' and o.yon = 'Ödeme'
     and not (cs.durum = 'Teslim Alındı' and coalesce(cs.teslim_tarihi, '-infinity'::date) <= p);
  yolda_usd := round(yolda_usd, 2);
  return next;
end $function$;

-- saatlik kayit da dolar maliyetlerini yazar
create or replace function public.sermaye_gunluk_kaydet()
 returns void language plpgsql security definer set search_path to ''
as $function$
declare o jsonb := public.sermaye_ozet(); v_stok numeric; v_yol numeric; v_al numeric; v_cek numeric; v_pl numeric; v_kasa numeric; v_borc numeric;
  v_gun date := (now() at time zone 'Europe/Istanbul')::date; u record;
begin
  v_stok := coalesce((o->'stok'->>'deger')::numeric, 0);
  select coalesce(sum((x->>'fabrika_tl')::numeric + (x->>'masraf_tl')::numeric), 0) into v_yol from jsonb_array_elements(o->'yolda') x;
  v_al := coalesce((o->'alacak'->>'toplam')::numeric, 0);
  select coalesce(sum((x->>'tl')::numeric), 0) into v_cek from jsonb_array_elements(o->'portfoy') x;
  select coalesce(sum((x->>'tl')::numeric), 0) into v_pl from (select jsonb_array_elements(o->'platform') x union all select jsonb_array_elements(o->'platform_teslim')) t;
  select coalesce(sum(k.tutar * case when k.para_birimi = 'TRY' then 1 else coalesce(nullif(k.kur, 0),
      (select t.kur from public.tcmb_kurlar t where t.pb = k.para_birimi order by t.tarih desc limit 1),
      (select (a.doviz_kur->>k.para_birimi)::numeric from public.ayarlar a where a.id = 1), 0) end), 0) into v_kasa from public.kasa k;
  v_borc := coalesce((o->'borc'->>'toplam')::numeric, 0);
  select * into u from public.sermaye_usd_tarihte(v_gun);
  insert into public.sermaye_gunluk as s (tarih, stok, yolda, alacak, cek, platform, kasa, borc, toplam, stok_usd, yolda_usd, guncelleme)
  values (v_gun, round(v_stok, 2), round(v_yol, 2), round(v_al, 2), round(v_cek, 2), round(v_pl, 2), round(v_kasa, 2), round(v_borc, 2),
          round(v_stok + v_yol + v_al + v_cek + v_pl + v_kasa, 2), u.stok_usd, u.yolda_usd, now())
  on conflict (tarih) do update set stok = excluded.stok, yolda = excluded.yolda, alacak = excluded.alacak, cek = excluded.cek, platform = excluded.platform,
    kasa = excluded.kasa, borc = excluded.borc, toplam = excluded.toplam, stok_usd = excluded.stok_usd, yolda_usd = excluded.yolda_usd, guncelleme = now();
end $function$;
