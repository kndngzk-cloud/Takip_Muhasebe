-- (TASLAK 02.12.2026: Supabase SQL Editor'den calistirilacak) Urune elle girilen birim maliyet (urunler.elle_maliyet, TL, KDV haric).
-- SADECE maliyeti bilinmeyen yerlerde kullanilir; FIFO / ithalat maliyeti varsa o gecerli:
--   * kar raporu: maliyeti bos partiden ya da stoktan fazla satilan (sonradan alisla eslesmeyen) birimler
--   * sermaye (stok degeri): maliyeti bos partiler (once son alis fiyati, o da yoksa elle maliyet)
--   * sevk edilmemis siparisin tahmini maliyeti: stok yetmezse / parti maliyetsizse (once son alis, sonra elle maliyet)
-- urun_maliyet_oto(urun): urun sayfasi ve formda gosterilecek otomatik maliyet (FIFO siradaki parti, son ithalat maliyeti, son alis)

alter table public.urunler add column if not exists elle_maliyet numeric check (elle_maliyet is null or elle_maliyet >= 0);

create or replace function public.urun_maliyet_oto(p_urun_id bigint) returns jsonb language plpgsql stable set search_path to '' as $$
declare
  v_yon text := coalesce((select maliyet_yontemi from public.ayarlar where id = 1), 'FIFO');
  h record; q numeric[] := '{}'; c numeric[] := '{}'; kalan numeric; al numeric; idx int; v_acik numeric := 0; v_gir numeric;
  v_fifo numeric; v_kalan numeric := 0; v_deger numeric := 0; v_bilinen numeric := 0; v_son numeric; i int; v_cm numeric;
  v_ith numeric; v_ith_kod text; v_ith_durum text;
begin
  for h in select sh.* from public.stok_hareketleri sh left join public.siparisler ss on ss.id = sh.siparis_id
           where sh.urun_id = p_urun_id and not (coalesce(ss.durum, '') = 'İptal' and sh.islem in ('Sevk', 'İade'))
           order by sh.tarih, (sh.tur = 'Çıkış'), sh.id loop
    if h.tur = 'Giriş' then
      v_cm := case when h.cin_kalem_id is not null and coalesce(h.para_birimi, 'TRY') <> 'TRY' and h.doviz_maliyet is not null
                   then round(h.doviz_maliyet * public.kur_tarih(h.para_birimi, current_date), 4) else h.birim_maliyet end;
      if v_cm is not null then v_son := v_cm; end if;
      v_gir := h.miktar;
      if v_acik > 0 then al := least(v_acik, v_gir); v_acik := v_acik - al; v_gir := v_gir - al; end if;
      if v_gir > 0 then q := q || v_gir; c := c || v_cm; end if;
    else
      kalan := h.miktar;
      while kalan > 0 and coalesce(array_length(q, 1), 0) > 0 loop
        idx := case when v_yon = 'LIFO' then array_length(q, 1) else 1 end;
        al := least(kalan, q[idx]); q[idx] := q[idx] - al; kalan := kalan - al;
        if q[idx] <= 0 then q := q[1:idx-1] || q[idx+1:array_length(q,1)]; c := c[1:idx-1] || c[idx+1:array_length(c,1)]; end if;
      end loop;
      if kalan > 0 then v_acik := v_acik + kalan; end if;
    end if;
  end loop;
  -- siradaki parti (yonteme gore ilk cikacak, maliyeti bilinen) ve kalan stogun ortalamasi
  for i in 1 .. coalesce(array_length(q, 1), 0) loop
    v_kalan := v_kalan + q[i];
    if c[i] is not null then v_deger := v_deger + q[i] * c[i]; v_bilinen := v_bilinen + q[i]; end if;
  end loop;
  if v_yon = 'LIFO' then
    for i in reverse coalesce(array_length(q, 1), 0) .. 1 loop if c[i] is not null then v_fifo := c[i]; exit; end if; end loop;
  else
    for i in 1 .. coalesce(array_length(q, 1), 0) loop if c[i] is not null then v_fifo := c[i]; exit; end if; end loop;
  end if;
  -- son ithalat (iptal edilmemis, en yeni) siparisindeki birim maliyet
  select m.birim_maliyet, coalesce(cs.kod, 'CN-' || cs.no), cs.durum into v_ith, v_ith_kod, v_ith_durum
    from public.cin_siparisler cs cross join lateral public.cin_maliyet(cs.id) m
   where cs.durum <> 'İptal' and m.urun_id = p_urun_id and not coalesce(m.dahil, false) and m.birim_maliyet is not null
     and exists (select 1 from public.cin_kalemler k where k.cin_siparis_id = cs.id and k.urun_id = p_urun_id)
   order by cs.tarih desc, cs.id desc limit 1;
  return jsonb_build_object('yontem', v_yon, 'parti', round(v_fifo, 4), 'stok', v_kalan,
    'ortalama', case when v_bilinen > 0 then round(v_deger / v_bilinen, 4) end,
    'son_alis', round(v_son, 4), 'ithalat', round(v_ith, 4), 'ithalat_kod', v_ith_kod, 'ithalat_durum', v_ith_durum,
    'elle', (select u.elle_maliyet from public.urunler u where u.id = p_urun_id));
end $$;
revoke execute on function public.urun_maliyet_oto(bigint) from anon, public;
grant execute on function public.urun_maliyet_oto(bigint) to authenticated;

-- kar raporu: maliyeti bilinmeyen birimler elle maliyetle doldurulur
do $$
declare d text := pg_get_functiondef('public.kar_raporu(date,date,text)'::regprocedure); y text;
begin
  y := replace(d, 'cr.unvan as s_cari, u.ad as u_ad', 'cr.unvan as s_cari, u.ad as u_ad, u.elle_maliyet as u_elle');
  y := replace(y, '''tip'', r.s_tip, ''yon'', v_yon,', '''tip'', r.s_tip, ''yon'', v_yon, ''elle'', r.u_elle,');
  y := replace(y, 'maliyet := round(o_mal[i], 2); kar := round(satis_tutari - o_mal[i], 2); maliyetsiz_miktar := o_eks[i];',
    'if o_eks[i] > 0 and (o_row[i]->>''elle'') is not null then
      o_mal[i] := o_mal[i] + o_eks[i] * (o_row[i]->>''elle'')::numeric; o_eks[i] := 0;
    end if;
    maliyet := round(o_mal[i], 2); kar := round(satis_tutari - o_mal[i], 2); maliyetsiz_miktar := o_eks[i];');
  if (length(y) - length(d)) < 150 or position('r.u_elle' in y) = 0 or position('o_row[i]->>''elle''' in y) = 0 then
    raise exception 'kar_raporu beklenen metni icermiyor';
  end if;
  execute y;
end $$;

-- sermaye: maliyetsiz partiler once son alis, o da yoksa elle maliyetle
do $$
declare d text := pg_get_functiondef('public.sermaye_ozet()'::regprocedure); y text;
begin
  y := replace(d, 'r record; q numeric[];', 'r record; v_elle numeric; q numeric[];');
  y := replace(y, 'select h.urun_id, h.tur, h.miktar, h.birim_maliyet, u.kod, u.ad, u.son_alis_fiyati',
                  'select h.urun_id, h.tur, h.miktar, h.birim_maliyet, u.kod, u.ad, u.son_alis_fiyati, uu.elle_maliyet');
  y := replace(y, 'join public.v_stok u on u.id = h.urun_id', 'join public.v_stok u on u.id = h.urun_id
      join public.urunler uu on uu.id = h.urun_id');
  y := replace(y, 'v_son := r.son_alis_fiyati; v_acik := 0;', 'v_son := r.son_alis_fiyati; v_elle := r.elle_maliyet; v_acik := 0;');
  y := replace(y, 'coalesce(c[i], v_son)', 'coalesce(c[i], v_son, v_elle)');
  if (length(y) - length(replace(y, 'coalesce(c[i], v_son, v_elle)', ''))) / length('coalesce(c[i], v_son, v_elle)') <> 4
     or position('uu.elle_maliyet' in y) = 0 or position('v_elle := r.elle_maliyet' in y) = 0 then
    raise exception 'sermaye_ozet beklenen metni icermiyor';
  end if;
  execute y;
end $$;

-- sevk edilmemis siparis tahmini: stok yetmezse / parti maliyetsizse son alis, o da yoksa elle maliyet
do $$
declare d text := pg_get_functiondef('public.siparis_maliyet(bigint)'::regprocedure); y text;
begin
  y := replace(d, 'if (kalan + v_e) > 0 and v_son is not null then',
    'v_son := coalesce(v_son, (select u.elle_maliyet from public.urunler u where u.id = k.urun_id));
    if (kalan + v_e) > 0 and v_son is not null then');
  if y = d then raise exception 'siparis_maliyet beklenen metni icermiyor'; end if;
  execute y;
end $$;
